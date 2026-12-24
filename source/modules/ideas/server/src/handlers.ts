// Sự kiện ideas nhận: ProjectLinked, AgentJobCompleted/Failed (reply_to = ideas).
import { type EventBus, PgInbox, idempotent } from "@studio/common";
import { parseEventData, type StudioEvent } from "@studio/contracts";
import { ScoutOutput } from "@studio/contracts";
import type { Client } from "@temporalio/client";
import { eq } from "drizzle-orm";
import { db, log } from "./deps";
import { ideas, scans } from "./db/schema";

export async function onProjectLinked(ev: StudioEvent) {
  const d = parseEventData("ProjectLinked.v1", ev.data);
  await db.update(ideas).set({ projectId: d.projectId }).where(eq(ideas.id, d.ideaId));
}

export async function onAgentJob(ev: StudioEvent, temporal: Client | null) {
  const done = ev.type === "AgentJobCompleted.v1";
  const d = done ? parseEventData("AgentJobCompleted.v1", ev.data) : parseEventData("AgentJobFailed.v1", ev.data);
  if (d.replyTo !== "ideas" || d.agent !== "scout") return;
  const [scan] = await db.select().from(scans).where(eq(scans.agentJobId, d.jobId));
  if (!scan || !temporal) return log.warn({ jobId: d.jobId }, "không tìm thấy lần quét cho job");
  const payload = "runUrl" in d ? { ok: true, output: ScoutOutput.parse(d.output) } : { ok: false, error: d.error };
  await temporal.workflow.getHandle(scan.id).signal("agent_job_done", payload);
}

export async function subscribeAll(bus: EventBus, temporal: Client | null) {
  const inbox = new PgInbox(db);
  await bus.subscribe("ideas-projects", ["ProjectLinked.v1"], idempotent(inbox, onProjectLinked));
  await bus.subscribe("ideas-ai", ["AgentJobCompleted.v1", "AgentJobFailed.v1"], idempotent(inbox, (e) => onAgentJob(e, temporal)));
}
