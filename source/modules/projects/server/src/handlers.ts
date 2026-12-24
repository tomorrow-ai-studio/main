// Sự kiện projects nhận: IdeaApproved (tạo dự án), sự kiện từ AI (cập nhật bản sao), AgentJob của publisher.
import { randomUUID } from "node:crypto";
import { type EventBus, PgInbox, enqueue, idempotent, outboxEvent } from "@studio/common";
import { MILESTONES, PublisherOutput, parseEventData, type StudioEvent } from "@studio/contracts";
import type { Client } from "@temporalio/client";
import { and, eq, sql } from "drizzle-orm";
import { config, TASK_QUEUE } from "./config";
import { db, log } from "./deps";
import * as t from "./db/schema";
import { defaultAutonomy, draftBrief, isNewer, slugify } from "./domain/project";
import { startQueued } from "./production";
import { notify } from "./sse";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Ghi nhận version mới cho luồng bản sao; trả false nếu sự kiện cũ hơn bản đã áp dụng. */
async function bumpVersion(tx: Tx, projectId: string, stream: string, version?: number) {
  const pv = t.projectionVersions;
  const [cur] = await tx.select().from(pv).where(and(eq(pv.projectId, projectId), eq(pv.stream, stream)));
  if (!isNewer(cur?.version, version)) return false;
  if (version !== undefined)
    await tx.insert(pv).values({ projectId, stream, version }).onConflictDoUpdate({ target: [pv.projectId, pv.stream], set: { version } });
  return true;
}

export async function onIdeaApproved(ev: StudioEvent) {
  const d = parseEventData("IdeaApproved.v1", ev.data);
  const id = `p_${randomUUID().slice(0, 8)}`;
  await db.transaction(async (tx) => {
    const exists = await tx.select({ id: t.projects.id }).from(t.projects).where(eq(t.projects.ideaId, d.ideaId));
    if (exists.length) return;
    await tx.insert(t.projects).values({
      id, slug: `${slugify(d.title)}-${id.slice(2, 6)}`, title: d.title, ideaId: d.ideaId, ideaSnapshot: d,
      format: { ratio: "9:16", durationS: 45, platforms: [d.platform], languages: ["vi"] },
      budgetCap: config.DEFAULT_BUDGET_USD, autonomy: defaultAutonomy(),
    });
    await tx.insert(t.briefs).values({ projectId: id, version: 1, ...draftBrief(d) });
    await tx.insert(t.milestones).values(MILESTONES.map((m) => ({ projectId: id, key: m.key })));
    await enqueue(tx, outboxEvent("projects", "ProjectLinked.v1", { ideaId: d.ideaId, projectId: id }, { subject: d.ideaId }));
  });
  await startQueued();
}

export async function onAiEvent(ev: StudioEvent, temporal: Client | null) {
  const pid = (ev.data as { projectId?: string }).projectId;
  switch (ev.type) {
    case "PlanUpdated.v1": {
      const d = parseEventData("PlanUpdated.v1", ev.data);
      await db.transaction(async (tx) => {
        if (!(await bumpVersion(tx, d.projectId, "plan", ev.version))) return;
        await tx.delete(t.planTasks).where(eq(t.planTasks.projectId, d.projectId));
        if (d.tasks.length) await tx.insert(t.planTasks).values(d.tasks.map((x) => ({ projectId: d.projectId, ...x })));
      });
      break;
    }
    case "TaskUpdated.v1": {
      const d = parseEventData("TaskUpdated.v1", ev.data);
      await db.transaction(async (tx) => {
        if (!(await bumpVersion(tx, d.projectId, `task:${d.task.kind}`, ev.version))) return;
        await tx.insert(t.planTasks).values({ projectId: d.projectId, ...d.task })
          .onConflictDoUpdate({ target: [t.planTasks.projectId, t.planTasks.kind], set: d.task });
      });
      break;
    }
    case "ArtifactPublished.v1": {
      const d = parseEventData("ArtifactPublished.v1", ev.data);
      await db.transaction(async (tx) => {
        await tx.insert(t.artifactsView).values(d).onConflictDoNothing();
        if (d.kind === "take") {
          const shotNo = String(d.meta.shotNo ?? "?");
          const take = { take: Number(d.meta.take ?? d.version), artifactId: d.artifactId, mediaPath: d.mediaPath };
          await tx.insert(t.shotsView).values({ projectId: d.projectId, shotNo, durationS: Number(d.meta.durationS ?? 0) || null, takes: [take] })
            .onConflictDoUpdate({
              target: [t.shotsView.projectId, t.shotsView.shotNo],
              set: { takes: sql`${t.shotsView.takes} || ${JSON.stringify([take])}::jsonb` },
            });
        }
      });
      break;
    }
    case "MilestoneReady.v1": {
      const d = parseEventData("MilestoneReady.v1", ev.data);
      await db.update(t.milestones).set({ state: "awaiting", criticScore: d.criticScore, estimateNextUsd: d.estimateNextUsd })
        .where(and(eq(t.milestones.projectId, d.projectId), eq(t.milestones.key, d.milestone)));
      break;
    }
    case "MilestoneAutoLocked.v1": {
      const d = parseEventData("MilestoneAutoLocked.v1", ev.data);
      await db.update(t.milestones).set({ state: "locked", decidedBy: "director", decidedAt: new Date(), criticScore: d.criticScore })
        .where(and(eq(t.milestones.projectId, d.projectId), eq(t.milestones.key, d.milestone)));
      break;
    }
    case "DirectorMessagePosted.v1": {
      const d = parseEventData("DirectorMessagePosted.v1", ev.data);
      await db.insert(t.messages).values({ id: d.messageId, projectId: d.projectId, author: "director", text: d.text }).onConflictDoNothing();
      break;
    }
    case "ChangeRequestProposed.v1": {
      const d = parseEventData("ChangeRequestProposed.v1", ev.data);
      await db.insert(t.changeRequests)
        .values({ id: d.changeId, projectId: d.projectId, text: d.text, affects: d.affects, estUsd: d.estUsd, reopens: d.reopens })
        .onConflictDoNothing();
      break;
    }
    case "CostRecorded.v1": {
      const d = parseEventData("CostRecorded.v1", ev.data);
      await db.insert(t.costEntries).values({ projectId: d.projectId, agent: d.agent, usd: d.usd, periodStart: new Date(d.periodStart), periodEnd: new Date(d.periodEnd) });
      break;
    }
    case "ModelCatalogChanged.v1": {
      const catalog = parseEventData("ModelCatalogChanged.v1", ev.data);
      await db.insert(t.modelCatalog).values({ id: 1, catalog }).onConflictDoUpdate({ target: t.modelCatalog.id, set: { catalog, updatedAt: new Date() } });
      return;
    }
    case "ProductionCompleted.v1": {
      const d = parseEventData("ProductionCompleted.v1", ev.data);
      await db.update(t.projects).set({ status: "releasing" }).where(eq(t.projects.id, d.projectId));
      if (temporal)
        await temporal.workflow.start("ReleaseWorkflow", { workflowId: `release-${d.projectId}`, taskQueue: TASK_QUEUE, args: [d] })
          .catch((e) => log.warn({ err: e }, "ReleaseWorkflow đã chạy"));
      await startQueued();
      break;
    }
  }
  if (pid) notify(pid, ev.type.split(".v")[0]!);
}

export async function onPublisherJob(ev: StudioEvent, temporal: Client | null) {
  const d = ev.type === "AgentJobCompleted.v1" ? parseEventData("AgentJobCompleted.v1", ev.data) : parseEventData("AgentJobFailed.v1", ev.data);
  if (d.replyTo !== "projects" || d.agent !== "publisher" || !temporal) return;
  const projectId = d.jobId.replace(/^publisher_/, "");
  const payload = "runUrl" in d ? { ok: true, output: PublisherOutput.parse(d.output) } : { ok: false, error: d.error };
  await temporal.workflow.getHandle(`release-${projectId}`).signal("publisher_done", payload);
}

export async function subscribeAll(bus: EventBus, temporal: Client | null) {
  const inbox = new PgInbox(db);
  await bus.subscribe("projects-ideas", ["IdeaApproved.v1"], idempotent(inbox, onIdeaApproved));
  await bus.subscribe("projects-ai", [
    "PlanUpdated.v1", "TaskUpdated.v1", "ArtifactPublished.v1", "MilestoneReady.v1", "MilestoneAutoLocked.v1",
    "DirectorMessagePosted.v1", "ChangeRequestProposed.v1", "CostRecorded.v1", "ModelCatalogChanged.v1", "ProductionCompleted.v1",
  ], idempotent(inbox, (e) => onAiEvent(e, temporal)));
  await bus.subscribe("projects-jobs", ["AgentJobCompleted.v1", "AgentJobFailed.v1"], idempotent(inbox, (e) => onPublisherJob(e, temporal)));
}
