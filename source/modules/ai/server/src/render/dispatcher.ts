// render-dispatcher: render_jobs(queued) → chọn công cụ còn slot → K8s Job → theo dõi → lưu output vào MinIO → artifact.
import { makeLogger } from "@studio/common";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, storage } from "../deps";
import { artifacts, renderJobs, renderLogs, renderTools } from "../db/schema";
import { mediaPath, nextVersion } from "../media";
import { createJob, jobLogs, jobPhase } from "./k8s";
import { pickTool } from "./pick";

const log = makeLogger("ai-render");
const MAX_ATTEMPTS = 3;

export interface RenderInput { code: string; props?: Record<string, unknown>; durationInFrames?: number; fps?: number; width?: number; height?: number; still?: boolean }

const keys = (id: string) => ({ input: `renders/${id}/input.json`, output: `renders/${id}/output`, log: `renders/${id}/log.txt` });

async function dispatchQueued() {
  const queued = await db.select().from(renderJobs).where(eq(renderJobs.state, "queued")).orderBy(asc(renderJobs.createdAt)).limit(10);
  if (!queued.length) return;
  const tools = await db.select().from(renderTools).where(eq(renderTools.enabled, true));
  const busy = await db.select({ toolId: renderJobs.toolId, n: sql<number>`count(*)::int` }).from(renderJobs).where(eq(renderJobs.state, "running")).groupBy(renderJobs.toolId);
  const load = Object.fromEntries(busy.map((b) => [b.toolId ?? "", b.n]));
  for (const job of queued) {
    const tool = pickTool(tools, job.kind, load);
    if (!tool) continue;
    const claimed = await db.update(renderJobs).set({ state: "running", toolId: tool.id, attempts: job.attempts + 1 })
      .where(and(eq(renderJobs.id, job.id), eq(renderJobs.state, "queued"))).returning();
    if (!claimed.length) continue;
    load[tool.id] = (load[tool.id] ?? 0) + 1;
    const input = job.input as RenderInput;
    const k = keys(job.id);
    const ext = input.still ? "png" : "mp4";
    try {
      await storage.putJson(k.input, input);
      await createJob({
        jobId: `${job.id}-${job.attempts + 1}`, image: tool.image ?? undefined,
        cpu: tool.cpu, memory: tool.memory, gpu: tool.gpu, timeoutS: tool.timeoutS,
        env: {
          INPUT_URL: await storage.presignGet(k.input, tool.timeoutS + 600, true),
          OUTPUT_URL: await storage.presignPut(`${k.output}.${ext}`, tool.timeoutS + 600, input.still ? "image/png" : "video/mp4"),
          LOG_URL: await storage.presignPut(k.log, tool.timeoutS + 600, "text/plain"),
          OUTPUT_KIND: ext,
          ALLOWED_IMPORTS: tool.allowedImports.join(","),
        },
      });
      log.info({ job: job.id, tool: tool.id }, "render job created");
    } catch (e) {
      log.error({ err: e, job: job.id }, "tạo Job lỗi");
      await db.update(renderJobs).set({ state: job.attempts + 1 >= MAX_ATTEMPTS ? "failed" : "queued", error: String(e) }).where(eq(renderJobs.id, job.id));
    }
  }
}

async function watchRunning() {
  const running = await db.select().from(renderJobs).where(eq(renderJobs.state, "running")).limit(50);
  for (const job of running) {
    const k8sId = `${job.id}-${job.attempts}`;
    const phase = await jobPhase(k8sId);
    if (phase === "running") continue;
    const logs = await jobLogs(k8sId).catch(() => "");
    if (logs) await db.insert(renderLogs).values({ jobId: job.id, line: logs });
    const input = job.input as RenderInput;
    const ext = input.still ? "png" : "mp4";

    if (phase === "succeeded") {
      const s3Key = `${keys(job.id).output}.${ext}`;
      const version = await nextVersion(job.projectId, job.taskKind);
      const artifactId = `a_${job.id.slice(3)}`;
      await db.transaction(async (tx) => {
        await tx.insert(artifacts).values({ id: artifactId, projectId: job.projectId, taskKind: job.taskKind, kind: input.still ? "image" : "video", version, s3Key, content: { renderJobId: job.id, props: input.props ?? {} } }).onConflictDoNothing();
        await tx.update(renderJobs).set({ state: "done", output: { artifactId, s3Key, mediaPath: mediaPath(artifactId) } }).where(eq(renderJobs.id, job.id));
      });
      continue;
    }
    // Lỗi tsc/allowlist: trả về agent để sửa mã, không thử lại
    if (logs.includes("TYPECHECK_ERROR") || logs.includes("IMPORT_DENIED")) {
      await db.update(renderJobs).set({ state: "typecheck_error", error: logs.slice(-3000) }).where(eq(renderJobs.id, job.id));
      continue;
    }
    // Lỗi khác (OOM, timeout, node): thử lại ở công cụ khác
    const retry = job.attempts < MAX_ATTEMPTS;
    await db.update(renderJobs).set({ state: retry ? "queued" : "failed", error: (logs || phase).slice(-3000) }).where(eq(renderJobs.id, job.id));
  }
}

/** Đợi job render xong (gọi từ tool render_remotion trong activity). */
export async function waitRender(jobId: string, timeoutS: number, heartbeat?: () => void) {
  const until = Date.now() + timeoutS * 1000;
  while (Date.now() < until) {
    const [j] = await db.select().from(renderJobs).where(eq(renderJobs.id, jobId));
    if (j && ["done", "failed", "typecheck_error"].includes(j.state)) return j;
    heartbeat?.();
    await new Promise((r) => setTimeout(r, 3000));
  }
  await db.update(renderJobs).set({ state: "failed", error: "quá thời gian chờ" }).where(and(eq(renderJobs.id, jobId), inArray(renderJobs.state, ["queued", "running"])));
  throw new Error(`render ${jobId} quá thời gian`);
}

export function startDispatcher(intervalMs = 3000) {
  log.info("render-dispatcher started");
  void storage.ensureBucket().catch((e) => log.warn({ err: e }, "bucket"));
  return setInterval(() => {
    void dispatchQueued().then(watchRunning).catch((e) => log.error({ err: e }, "tick"));
  }, intervalMs);
}
