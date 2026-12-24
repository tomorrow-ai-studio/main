// API cho ai-web (/ai/api/*) và /ai/media/:id cho trình duyệt.
import { randomUUID } from "node:crypto";
import { currentUser, enqueue, outboxEvent } from "@studio/common";
import { TASK_KINDS } from "@studio/contracts";
import { and, desc, eq, ilike, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db, storage } from "./deps";
import * as t from "./db/schema";
import type { AgentRegistry } from "./domain/registry";
import { runEval } from "./evals";
import { keyHint, storeProviderKey, syncLitellm, testProvider } from "./litellm-sync";

const Provider = z.object({ name: z.string(), kind: z.string(), baseUrl: z.string().url().nullable().default(null), secretRef: z.string(), keyHint: z.string().max(8).optional(), enabled: z.boolean().default(true), spendLimitUsd: z.number().nullable().default(null), apiKey: z.string().min(8).optional() });
const Model = z.object({ id: z.string(), providerId: z.string(), name: z.string(), cap: z.enum(["text", "image", "video", "voice"]), priceIn: z.number().nullable().default(null), priceOut: z.number().nullable().default(null), enabled: z.boolean().default(true) });
const Default = z.object({ step: z.enum(TASK_KINDS), engine: z.enum(["ai", "code"]), model: z.string().nullable(), fallback: z.string().nullable(), tool: z.string().nullable() });
const Tool = z.object({ kind: z.string(), runtime: z.enum(["k8s-job", "http"]), endpoint: z.string().nullable().default(null), image: z.string().nullable().default(null), concurrency: z.number().int().min(1).default(2), cpu: z.string().default("2"), memory: z.string().default("4Gi"), gpu: z.number().int().default(0), timeoutS: z.number().int().default(900), allowedImports: z.array(z.string()).default([]), enabled: z.boolean().default(true) });

/** Phát ModelCatalogChanged sau mỗi thay đổi provider/model/default để Project cập nhật bản sao. */
async function publishCatalog() {
  await db.transaction(async (tx) => {
    const ms = await tx.select({ id: t.models.id, name: t.models.name, cap: t.models.cap, provider: t.models.providerId }).from(t.models).where(eq(t.models.enabled, true));
    const ds = await tx.select().from(t.stepDefaults);
    await enqueue(tx, outboxEvent("ai", "ModelCatalogChanged.v1", {
      models: ms, defaults: Object.fromEntries(ds.map((d) => [d.step, { engine: d.engine, model: d.model, fallback: d.fallback }])),
    }));
  });
  await syncLitellm().catch((e) => console.warn("sync litellm:", String(e)));
}

/** Tách apiKey khỏi body: key đi vào Secret, DB chỉ giữ gợi ý 4 ký tự cuối. */
async function withKey(body: unknown) {
  const { apiKey, ...p } = Provider.parse(body);
  if (apiKey) { await storeProviderKey(p.secretRef, apiKey); p.keyHint = keyHint(apiKey); }
  return p;
}

export function registerRoutes(app: FastifyInstance, registry: AgentRegistry) {
  const p = "/ai/api";
  const id = (req: { params: unknown }) => (req.params as { id: string }).id;

  // A. Provider / model / mặc định
  app.get(`${p}/providers`, async () => db.select().from(t.providers));
  app.post(`${p}/providers`, async (req, reply) => {
    const [row] = await db.insert(t.providers).values({ id: `pv_${randomUUID().slice(0, 6)}`, ...(await withKey(req.body)) }).returning();
    await publishCatalog();
    return reply.code(201).send(row);
  });
  app.put(`${p}/providers/:id`, async (req) => {
    const [row] = await db.update(t.providers).set(await withKey(req.body)).where(eq(t.providers.id, id(req))).returning();
    await publishCatalog();
    return row;
  });
  app.delete(`${p}/providers/:id`, async (req) => { await db.update(t.providers).set({ enabled: false }).where(eq(t.providers.id, id(req))); await publishCatalog(); return { ok: true }; });
  app.post(`${p}/providers/:id/test`, async (req, reply) => {
    const [m] = await db.select().from(t.models).where(and(eq(t.models.providerId, id(req)), eq(t.models.cap, "text"), eq(t.models.enabled, true))).limit(1);
    if (!m) return reply.code(400).send({ error: "provider chưa có model text đang bật" });
    const t0 = Date.now();
    const r = { ...(await testProvider(m.id)), latencyMs: Date.now() - t0 };
    await db.update(t.providers).set({ status: r.ok ? "ok" : "error", lastError: r.error }).where(eq(t.providers.id, id(req)));
    return r;
  });

  app.get(`${p}/models`, async () => db.select().from(t.models));
  app.post(`${p}/models`, async (req, reply) => { const [row] = await db.insert(t.models).values(Model.parse(req.body)).returning(); await publishCatalog(); return reply.code(201).send(row); });
  app.put(`${p}/models/:id`, async (req) => { const [row] = await db.update(t.models).set(Model.parse(req.body)).where(eq(t.models.id, id(req))).returning(); await publishCatalog(); return row; });
  app.delete(`${p}/models/:id`, async (req) => { await db.update(t.models).set({ enabled: false }).where(eq(t.models.id, id(req))); await publishCatalog(); return { ok: true }; });

  app.get(`${p}/defaults`, async () => db.select().from(t.stepDefaults));
  app.put(`${p}/defaults`, async (req) => {
    const rows = z.array(Default).parse(req.body);
    for (const r of rows) await db.insert(t.stepDefaults).values(r).onConflictDoUpdate({ target: t.stepDefaults.step, set: r });
    await publishCatalog();
    return { ok: true };
  });

  // B. Agent / run
  app.get(`${p}/agents`, async () => registry.all());
  app.get(`${p}/agents/:id`, async (req) => registry.get(id(req)));
  app.put(`${p}/agents/:id`, async (_req, reply) => reply.code(501).send({ error: "agent khai báo trong git (agents/*.yaml); sửa qua PR" }));
  // Chạy thật qua LiteLLM (tốn phí): mỗi case = 1 lần agent + 1 lần critic chấm
  app.post(`${p}/agents/:id/eval`, async (req) => runEval(registry, id(req)));

  app.get(`${p}/runs`, async (req) => {
    const q = z.object({ project: z.string().optional(), agent: z.string().optional() }).parse(req.query);
    const tasks = await db.select().from(t.tasks).where(and(q.project ? eq(t.tasks.projectId, q.project) : undefined, q.agent ? eq(t.tasks.assignee, q.agent) : undefined)).limit(200);
    const jobs = q.project ? [] : await db.select().from(t.agentJobs).where(q.agent ? eq(t.agentJobs.agent, q.agent) : undefined).orderBy(desc(t.agentJobs.createdAt)).limit(100);
    return { tasks, jobs };
  });
  app.get(`${p}/runs/:id`, async (req, reply) => {
    const [job] = await db.select().from(t.agentJobs).where(eq(t.agentJobs.jobId, id(req)));
    return job ?? reply.code(404).send({ error: "not_found" }); // TODO: chi tiết run của task (bước, tool call)
  });

  // C. Công cụ vẽ
  app.get(`${p}/tools`, async () => db.select().from(t.renderTools));
  app.post(`${p}/tools`, async (req, reply) => reply.code(201).send((await db.insert(t.renderTools).values({ id: `rt_${randomUUID().slice(0, 6)}`, ...Tool.parse(req.body) }).returning())[0]));
  app.put(`${p}/tools/:id`, async (req) => (await db.update(t.renderTools).set(Tool.parse(req.body)).where(eq(t.renderTools.id, id(req))).returning())[0]);
  app.delete(`${p}/tools/:id`, async (req) => { await db.update(t.renderTools).set({ enabled: false }).where(eq(t.renderTools.id, id(req))); return { ok: true }; });
  app.post(`${p}/tools/:id/test`, async () => ({ ok: false, todo: "render mẫu hello-world" }));
  app.get(`${p}/render-jobs`, async () => db.select().from(t.renderJobs).orderBy(desc(t.renderJobs.createdAt)).limit(100));

  // D. Bộ nhớ
  app.get(`${p}/memory`, async (req) => {
    const { q } = z.object({ q: z.string().optional() }).parse(req.query);
    return db.select({ id: t.lessons.id, topic: t.lessons.topic, text: t.lessons.text, source: t.lessons.source, tags: t.lessons.tags }).from(t.lessons)
      .where(q ? ilike(t.lessons.text, `%${q}%`) : undefined).orderBy(desc(t.lessons.createdAt)).limit(100);
  });
  app.put(`${p}/memory/:id`, async (req) => {
    const b = z.object({ topic: z.string(), text: z.string(), tags: z.array(z.string()).default([]) }).parse(req.body);
    await db.update(t.lessons).set({ ...b, embedding: null }).where(eq(t.lessons.id, id(req))); // TODO: tính lại embedding
    return { ok: true };
  });
  app.delete(`${p}/memory/:id`, async (req) => { await db.delete(t.lessons).where(eq(t.lessons.id, id(req))); return { ok: true }; });

  // E. Chi phí
  app.get(`${p}/costs`, async (req) => {
    const { group_by } = z.object({ group_by: z.enum(["module", "project", "agent", "provider", "day"]).default("module") }).parse(req.query);
    const col = { module: t.costEntries.module, project: t.costEntries.projectId, agent: t.costEntries.agent, provider: t.costEntries.provider, day: sql<string>`to_char(${t.costEntries.at}, 'YYYY-MM-DD')` }[group_by];
    return db.select({ key: col, usd: sql<number>`sum(${t.costEntries.usd})::float` }).from(t.costEntries).groupBy(col);
  });

  // Media cho trình duyệt: oauth2-proxy đã xác thực; ai-api stream từ MinIO (hỗ trợ Range để tua video).
  // MinIO không mở ra ngoài nên không dùng redirect tới URL ký sẵn.
  app.get("/ai/media/:id", async (req, reply) => {
    const [a] = await db.select().from(t.artifacts).where(eq(t.artifacts.id, id(req)));
    if (!a?.s3Key) return reply.code(404).send({ error: "not_found" });
    req.log.debug({ user: currentUser(req), artifact: a.id }, "media");
    const range = typeof req.headers.range === "string" ? req.headers.range : undefined;
    const obj = await storage.getStream(a.s3Key, range);
    reply.header("accept-ranges", "bytes").header("cache-control", "private, max-age=3600");
    if (obj.contentType) reply.type(obj.contentType);
    if (obj.length !== undefined) reply.header("content-length", obj.length);
    if (range && obj.contentRange) reply.code(206).header("content-range", obj.contentRange);
    if ((req.query as { download?: string }).download) reply.header("content-disposition", `attachment; filename="${a.id}.${a.s3Key.split(".").pop()}"`);
    return reply.send(obj.stream);
  });
}
