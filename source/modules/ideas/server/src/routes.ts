// API cho ideas-web: /ideas/api/*
import { randomUUID } from "node:crypto";
import { currentUser, enqueue, outboxEvent } from "@studio/common";
import type { Client } from "@temporalio/client";
import { and, desc, eq, ilike, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { TASK_QUEUE } from "./config";
import { db } from "./deps";
import { ideaRefs, ideas, niches, scanConfig, scans } from "./db/schema";
import { nextScan } from "./domain/schedule";
import { syncScanSchedule } from "./schedules";

const NewIdea = z.object({
  title: z.string().min(1), platform: z.string().default("TikTok"), tags: z.array(z.string()).default([]),
  note: z.string().default(""), refs: z.array(z.object({ url: z.string().url(), title: z.string().optional() })).max(3).default([]),
});
const Settings = z.object({
  enabled: z.boolean(), frequency: z.enum(["daily", "twice", "weekly", "manual"]), time: z.string().regex(/^\d{2}:\d{2}$/),
  weekday: z.number().int().min(0).max(6), platforms: z.array(z.string()), tiktokMode: z.enum(["manual", "third_party"]),
  minScore: z.number().int().min(0).max(100), maxPerScan: z.number().int().min(1).max(50), expireDays: z.number().int().min(1),
});
const Niche = z.object({ name: z.string().min(1), keywords: z.array(z.string()).default([]), enabled: z.boolean().default(true) });

export function registerRoutes(app: FastifyInstance, temporal: Client | null) {
  const p = "/ideas/api";

  app.get(`${p}/ideas`, async (req) => {
    const q = z.object({ status: z.string().optional(), platform: z.string().optional(), q: z.string().optional() }).parse(req.query);
    const where: SQL[] = [];
    if (q.status) where.push(eq(ideas.status, q.status as "pending"));
    if (q.platform) where.push(eq(ideas.platform, q.platform));
    if (q.q) where.push(ilike(ideas.title, `%${q.q}%`));
    return db.select({ id: ideas.id, title: ideas.title, platform: ideas.platform, status: ideas.status, score: ideas.score, tags: ideas.tags, manual: ideas.manual, foundAt: ideas.foundAt, projectId: ideas.projectId })
      .from(ideas).where(where.length ? and(...where) : undefined).orderBy(desc(ideas.foundAt)).limit(200);
  });

  app.get(`${p}/ideas/:id`, async (req, reply) => {
    const { id } = req.params as { id: string };
    const [idea] = await db.select().from(ideas).where(eq(ideas.id, id));
    if (!idea) return reply.code(404).send({ error: "not_found" });
    const refs = await db.select().from(ideaRefs).where(eq(ideaRefs.ideaId, id));
    return { ...idea, embedding: undefined, refs };
  });

  app.post(`${p}/ideas`, async (req, reply) => {
    const b = NewIdea.parse(req.body);
    const id = `i_${randomUUID().slice(0, 8)}`;
    await db.transaction(async (tx) => {
      await tx.insert(ideas).values({ id, title: b.title, platform: b.platform, tags: b.tags, note: b.note, manual: true, source: "manual" });
      if (b.refs.length) await tx.insert(ideaRefs).values(b.refs.map((r) => ({ ideaId: id, url: r.url, title: r.title })));
    });
    return reply.code(201).send({ id });
  });

  app.post(`${p}/ideas/:id/approve`, async (req, reply) => {
    const { id } = req.params as { id: string };
    const ok = await db.transaction(async (tx) => {
      const [idea] = await tx.update(ideas).set({ status: "approved" }).where(and(eq(ideas.id, id), eq(ideas.status, "pending"))).returning();
      if (!idea) return false;
      const refs = await tx.select().from(ideaRefs).where(eq(ideaRefs.ideaId, id));
      await enqueue(tx, outboxEvent("ideas", "IdeaApproved.v1", {
        ideaId: id, title: idea.title, platform: idea.platform, tags: idea.tags, note: idea.note, score: idea.score,
        refs: refs.slice(0, 3).map((r) => ({ url: r.url, title: r.title ?? undefined, views: r.views ?? undefined })),
      }, { subject: id }));
      return true;
    });
    return ok ? { ok, by: currentUser(req) } : reply.code(409).send({ error: "not_pending" });
  });

  app.post(`${p}/ideas/:id/reject`, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reason } = z.object({ reason: z.string().default("") }).parse(req.body ?? {});
    const ok = await db.transaction(async (tx) => {
      const [idea] = await tx.update(ideas).set({ status: "rejected", rejectReason: reason }).where(and(eq(ideas.id, id), eq(ideas.status, "pending"))).returning();
      if (!idea) return false;
      await enqueue(tx, outboxEvent("ideas", "IdeaRejected.v1", { ideaId: id, title: idea.title, reason }, { subject: id }));
      return true;
    });
    return ok ? { ok } : reply.code(409).send({ error: "not_pending" });
  });

  app.post(`${p}/ideas/:id/restore`, async (req, reply) => {
    const { id } = req.params as { id: string };
    const r = await db.update(ideas).set({ status: "pending", rejectReason: null, foundAt: new Date() })
      .where(and(eq(ideas.id, id), eq(ideas.status, "rejected"))).returning({ id: ideas.id });
    return r.length ? { ok: true } : reply.code(409).send({ error: "not_rejected" });
  });

  app.get(`${p}/scans`, async (req) => {
    const { limit } = z.object({ limit: z.coerce.number().default(20) }).parse(req.query);
    const [cfg] = await db.select().from(scanConfig).where(eq(scanConfig.id, 1));
    const rows = await db.select().from(scans).orderBy(desc(scans.startedAt)).limit(limit);
    return { scans: rows, next: cfg ? nextScan(cfg) : null };
  });

  app.post(`${p}/scans`, async (_req, reply) => {
    if (!temporal) return reply.code(503).send({ error: "temporal_unavailable" });
    const id = `scan_${Date.now()}`;
    await temporal.workflow.start("ScanWorkflow", { workflowId: id, taskQueue: TASK_QUEUE, args: ["manual"] });
    return reply.code(202).send({ id });
  });

  app.get(`${p}/settings`, async () => {
    const [cfg] = await db.select().from(scanConfig).where(eq(scanConfig.id, 1));
    return cfg ?? (await db.insert(scanConfig).values({ id: 1 }).returning())[0];
  });

  app.put(`${p}/settings`, async (req) => {
    const s = Settings.parse(req.body);
    const [cfg] = await db.insert(scanConfig).values({ id: 1, ...s }).onConflictDoUpdate({ target: scanConfig.id, set: s }).returning();
    if (temporal) await syncScanSchedule(temporal, s);
    return { ...cfg, next: nextScan(s) };
  });

  app.get(`${p}/niches`, async () => db.select().from(niches));
  app.post(`${p}/niches`, async (req, reply) => {
    const n = Niche.parse(req.body);
    const [row] = await db.insert(niches).values({ id: `n_${randomUUID().slice(0, 8)}`, ...n }).returning();
    return reply.code(201).send(row);
  });
  app.put(`${p}/niches/:id`, async (req) => {
    const { id } = req.params as { id: string };
    const [row] = await db.update(niches).set(Niche.parse(req.body)).where(eq(niches.id, id)).returning();
    return row;
  });
  app.delete(`${p}/niches/:id`, async (req) => {
    const { id } = req.params as { id: string };
    await db.delete(niches).where(eq(niches.id, id));
    return { ok: true };
  });
}
