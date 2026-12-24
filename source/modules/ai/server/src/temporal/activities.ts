// Activity của module AI: mọi I/O (DB, LiteLLM, outbox) nằm ở đây.
import { randomUUID } from "node:crypto";
import { enqueue, outboxEvent } from "@studio/common";
import { AGENT_JOB_SCHEMAS, MILESTONES, type AgentJobName, type EventData, type EventType, type MilestoneKey, type TaskKind } from "@studio/contracts";
import { Context } from "@temporalio/activity";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { runAgent } from "../agent-loop";
import { config } from "../config";
import { db, storage } from "../deps";
import { mediaPath } from "../media";
import { previewText } from "../domain/preview";

const MIME: Record<string, string> = { mp4: "video/mp4", png: "image/png", jpg: "image/jpeg", mp3: "audio/mpeg", wav: "audio/wav" };
import { TASK_OUTPUTS, referencedMedia } from "../domain/task-outputs";
import * as t from "../db/schema";
import { AgentRegistry } from "../domain/registry";
import type { PlanTask } from "../domain/planner";
import { untrusted } from "../llm";

let registry: AgentRegistry | undefined;
const reg = () => (registry ??= AgentRegistry.fromDir(config.AGENTS_DIR));

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Phát sự kiện theo project kèm version tăng dần (Project dùng để bỏ sự kiện cũ). */
async function emit<T extends EventType>(tx: Tx, projectId: string, type: T, data: EventData<T>) {
  const [p] = await tx.update(t.productions).set({ eventSeq: sql`${t.productions.eventSeq} + 1` })
    .where(eq(t.productions.projectId, projectId)).returning({ seq: t.productions.eventSeq });
  await enqueue(tx, outboxEvent("ai", type, data, { subject: projectId, version: p?.seq }));
}

// ---------------- AgentJob ----------------
export async function runAgentJob(req: EventData<"AgentJobRequested.v1">): Promise<{ output?: unknown; costUsd: number; error?: string }> {
  await db.insert(t.agentJobs).values({ jobId: req.jobId, agent: req.agent, replyTo: req.replyTo, input: req.input, state: "running" })
    .onConflictDoUpdate({ target: t.agentJobs.jobId, set: { state: "running" } });
  const contract = AGENT_JOB_SCHEMAS[req.agent as AgentJobName];
  if (!contract) return { costUsd: 0, error: `agent ${req.agent} không nhận AgentJob` };
  const input = contract.input.parse(req.input);
  // Dữ liệu trend (raw_url, URL ký sẵn của bucket ideas) là nội dung web: tải về và bọc vùng không tin cậy.
  let raw = "";
  if ("rawUrl" in input && /^https?:/.test(input.rawUrl)) {
    const res = await fetch(input.rawUrl);
    raw = res.ok ? (await res.text()).slice(0, 120_000) : "";
  }
  const { rawUrl: _drop, ...params } = input as Record<string, unknown>;
  const task = [
    `Tham số: ${JSON.stringify(params)}`,
    raw ? `Dữ liệu trend thô:\n${untrusted("trend-data", raw)}` : "",
    "Trả về JSON đúng output schema.",
  ].filter(Boolean).join("\n");
  try {
    const r = await runAgent(reg(), req.agent, task, { outputSchema: contract.output, virtualKey: `job:${req.jobId}`, ctx: { jobId: req.jobId }, maxUsd: req.budgetUsd });
    return { output: r.output, costUsd: r.costUsd };
  } catch (e) {
    return { costUsd: 0, error: String(e) };
  }
}

export async function finishAgentJob(req: EventData<"AgentJobRequested.v1">, r: { output?: unknown; costUsd: number; error?: string }) {
  await db.transaction(async (tx) => {
    await tx.update(t.agentJobs).set({ state: r.error ? "failed" : "done", output: r.output ?? null, costUsd: r.costUsd, error: r.error ?? null })
      .where(eq(t.agentJobs.jobId, req.jobId));
    await tx.insert(t.costEntries).values({ virtualKey: `job:${req.jobId}`, module: req.replyTo, agent: req.agent, usd: r.costUsd });
    if (r.error) await enqueue(tx, outboxEvent("ai", "AgentJobFailed.v1", { jobId: req.jobId, agent: req.agent, replyTo: req.replyTo, error: r.error, costUsd: r.costUsd }, { subject: req.jobId }));
    else await enqueue(tx, outboxEvent("ai", "AgentJobCompleted.v1", { jobId: req.jobId, agent: req.agent, replyTo: req.replyTo, output: r.output, costUsd: r.costUsd, runUrl: `/ai/runs/${req.jobId}` }, { subject: req.jobId }));
  });
}

// ---------------- Production ----------------
export async function initProduction(s: EventData<"ProductionStarted.v1">, plan: PlanTask[]) {
  await db.transaction(async (tx) => {
    await tx.insert(t.productions).values({ projectId: s.projectId, title: s.title, brief: s.brief, format: s.format, budgetUsd: s.budgetCapUsd, autonomy: s.autonomy })
      .onConflictDoNothing();
    for (const x of plan) await tx.insert(t.tasks).values({ projectId: s.projectId, ...x }).onConflictDoNothing();
    await emit(tx, s.projectId, "PlanUpdated.v1", { projectId: s.projectId, tasks: plan });
  });
}

export async function saveTask(projectId: string, task: PlanTask) {
  await db.transaction(async (tx) => {
    await tx.update(t.tasks).set(task).where(and(eq(t.tasks.projectId, projectId), eq(t.tasks.kind, task.kind)));
    await emit(tx, projectId, "TaskUpdated.v1", { projectId, task });
  });
}

/** Chạy một task bằng agent được giao; lưu artifact và phát ArtifactPublished. */
export async function runTask(projectId: string, kind: TaskKind, assignee: string, model: string | null, feedback?: string): Promise<{ artifactId: string; costUsd: number }> {
  const [prod] = await db.select().from(t.productions).where(eq(t.productions.projectId, projectId));
  if (!prod) throw new Error(`không có production ${projectId}`);
  const actx = Context.current();
  const workflowId = actx.info.workflowExecution?.workflowId ?? `task-${projectId}-${kind}`;
  const [def] = await db.select().from(t.stepDefaults).where(eq(t.stepDefaults.step, kind));
  const fmt = prod.format as { ratio?: string };
  const prefs = await db.select({ text: t.preferences.text }).from(t.preferences).orderBy(desc(t.preferences.at)).limit(8);
  const task = [
    `Dự án: ${prod.title}`, `Brief: ${JSON.stringify(prod.brief)}`, `Định dạng: ${JSON.stringify(prod.format)}`,
    `Việc của bạn: ${kind}`, def?.engine === "code" ? "Engine: code (dựng bằng render_remotion, không dùng model video)." : "",
    feedback ? `Phản hồi của người duyệt, phải sửa theo: ${feedback}` : "",
    prefs.length ? `Sở thích đã ghi nhận của studio:\n- ${prefs.map((p) => p.text).join("\n- ")}` : "",
    "Đọc sản phẩm các bước trước bằng read_artifact khi cần. Trả về JSON đúng output schema.",
  ].filter(Boolean).join("\n");
  let toolCost = 0;
  const started = new Date();
  const r = await runAgent<unknown>(reg(), assignee, task, {
    outputSchema: TASK_OUTPUTS[kind], virtualKey: `production:${projectId}`, model,
    ctx: { projectId, taskKind: kind, workflowId, ratio: fmt.ratio, imageModel: def?.model, heartbeat: () => actx.heartbeat(), addCost: (u) => { toolCost += u; } },
  });
  const costUsd = r.costUsd + toolCost;
  const artifactId = `a_${randomUUID().slice(0, 8)}`;
  const refs = referencedMedia(r.output);
  await db.transaction(async (tx) => {
    const [v] = await tx.select({ n: sql<number>`count(*)::int` }).from(t.artifacts).where(and(eq(t.artifacts.projectId, projectId), eq(t.artifacts.taskKind, kind)));
    const version = (v?.n ?? 0) + 1;
    await tx.insert(t.artifacts).values({ id: artifactId, projectId, taskKind: kind, kind: "document", version, content: r.output as object });
    await tx.insert(t.costEntries).values({ virtualKey: `production:${projectId}`, module: "projects", projectId, agent: assignee, taskKind: kind, usd: costUsd });
    // Media sinh ra trong lần chạy này (ảnh, video render) → phát kèm đường dẫn /ai/media/<id>
    const media = await tx.select().from(t.artifacts).where(and(eq(t.artifacts.projectId, projectId), eq(t.artifacts.taskKind, kind), gte(t.artifacts.createdAt, started)));
    const takes = kind === "shots" ? new Map(((r.output as { takes: { shotNo: string; take: number; artifactId: string }[] }).takes).map((x) => [x.artifactId, x])) : new Map();
    for (const m of media.filter((x) => x.s3Key && (refs.includes(x.id) || kind !== "shots"))) {
      const tk = takes.get(m.id);
      await emit(tx, projectId, "ArtifactPublished.v1", {
        projectId, artifactId: m.id, taskKind: kind, kind: tk ? "take" : m.kind, version: m.version, mediaPath: mediaPath(m.id), criticScore: null,
        meta: { mime: MIME[m.s3Key!.split(".").pop() ?? ""] ?? "application/octet-stream", ...(tk ? { shotNo: tk.shotNo, take: tk.take } : {}), ...((m.content as object) ?? {}) },
      });
    }
    await emit(tx, projectId, "ArtifactPublished.v1", { projectId, artifactId, taskKind: kind, kind: "document", version, mediaPath: null, criticScore: null, meta: { output: r.output, text: previewText(kind, r.output) } });
  });
  return { artifactId, costUsd };
}

/** Critic chấm điểm (provider khác agent tạo). Trả điểm 0–10. */
export async function critique(projectId: string, artifactId: string, authorAgent: string): Promise<number> {
  const critic = reg().criticFor(authorAgent);
  const [a] = await db.select().from(t.artifacts).where(eq(t.artifacts.id, artifactId));
  const { z } = await import("zod");
  const r = await runAgent<{ score: number; notes: string }>(reg(), critic.id, `Chấm sản phẩm sau (0–10):\n${JSON.stringify(a?.content)}`, {
    outputSchema: z.object({ score: z.number().min(0).max(10), notes: z.string() }), virtualKey: `production:${projectId}`, ctx: { projectId },
  });
  await db.insert(t.reviews).values({ artifactId, reviewer: critic.id, score: r.output.score, notes: r.output.notes });
  await db.update(t.artifacts).set({ criticScore: r.output.score }).where(eq(t.artifacts.id, artifactId));
  return r.output.score;
}

export async function spentUsd(projectId: string) {
  const [r] = await db.select({ s: sql<number>`coalesce(sum(${t.costEntries.usd}),0)::float` }).from(t.costEntries).where(eq(t.costEntries.projectId, projectId));
  return r?.s ?? 0;
}

export async function milestoneEvent(projectId: string, kind: "ready" | "auto_locked", milestone: MilestoneKey, criticScore: number | null) {
  await db.transaction(async (tx) => {
    if (kind === "ready") await emit(tx, projectId, "MilestoneReady.v1", { projectId, milestone, criticScore, estimateNextUsd: null });
    else await emit(tx, projectId, "MilestoneAutoLocked.v1", { projectId, milestone, criticScore });
  });
}

export async function directorSay(projectId: string, text: string) {
  await db.transaction(async (tx) => {
    const messageId = `dm_${randomUUID().slice(0, 8)}`;
    await tx.insert(t.messages).values({ id: messageId, projectId, author: "director", text });
    await emit(tx, projectId, "DirectorMessagePosted.v1", { projectId, messageId, text });
  });
}

/** Đạo diễn trả lời tin nhắn người. Nếu tin yêu cầu sửa phần đã khoá → đề xuất ChangeRequest. */
export async function directorReply(projectId: string, text: string) {
  await db.insert(t.messages).values({ id: `hm_${randomUUID().slice(0, 8)}`, projectId, author: "human", text }).onConflictDoNothing();
  const { z } = await import("zod");
  const out = z.object({
    reply: z.string(),
    change: z.object({ text: z.string(), affects: z.array(z.string()), estUsd: z.number(), reopens: z.array(z.enum(MILESTONES.map((m) => m.key) as [MilestoneKey, ...MilestoneKey[]])) }).nullable(),
  });
  const r = await runAgent<{ reply: string; change: null | { text: string; affects: string[]; estUsd: number; reopens: MilestoneKey[] } }>(
    reg(), "director", `Người dùng nhắn: ${text}\nTrả JSON { reply, change }.`, { outputSchema: out, virtualKey: `production:${projectId}`, ctx: { projectId } },
  );
  await directorSay(projectId, r.output.reply);
  if (r.output.change) {
    const changeId = `cr_${randomUUID().slice(0, 8)}`;
    await db.transaction(async (tx) => {
      await tx.insert(t.changeRequests).values({ id: changeId, projectId, ...r.output.change! });
      await emit(tx, projectId, "ChangeRequestProposed.v1", { projectId, changeId, ...r.output.change! });
    });
  }
}

export async function completeProduction(projectId: string) {
  await db.transaction(async (tx) => {
    await tx.update(t.productions).set({ state: "done" }).where(eq(t.productions.projectId, projectId));
    // Bản xuất: output mới nhất của task renditions → URL ký sẵn (nội bộ cluster, 24h) để Project chép về bucket của mình
    const [doc] = await tx.select().from(t.artifacts).where(and(eq(t.artifacts.projectId, projectId), eq(t.artifacts.taskKind, "renditions"), eq(t.artifacts.kind, "document"))).orderBy(desc(t.artifacts.version)).limit(1);
    const list = ((doc?.content as { renditions?: { ratio: string; language: string; artifactId: string }[] } | null)?.renditions) ?? [];
    const renditions = [];
    for (const x of list) {
      const [a] = await tx.select().from(t.artifacts).where(eq(t.artifacts.id, x.artifactId));
      if (a?.s3Key) renditions.push({ ratio: x.ratio, language: x.language, downloadUrl: await storage.presignGet(a.s3Key, 86_400, true) });
    }
    await emit(tx, projectId, "ProductionCompleted.v1", { projectId, renditions });
  });
}

export async function setProductionState(projectId: string, state: "running" | "waiting" | "cancelled" | "failed") {
  await db.update(t.productions).set({ state }).where(eq(t.productions.projectId, projectId));
}
