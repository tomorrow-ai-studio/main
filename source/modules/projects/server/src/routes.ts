// API cho projects-web: /projects/api/*
import { randomUUID } from "node:crypto";
import { currentUser, enqueue, outboxEvent } from "@studio/common";
import { Brief, Format, MILESTONE_KEYS, ProductionCommand, type MilestoneKey } from "@studio/contracts";
import type { Client } from "@temporalio/client";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { config } from "./config";
import { db, storage } from "./deps";
import * as t from "./db/schema";
import { canDecide, defaultAutonomy, slugify } from "./domain/project";
import { startQueued } from "./production";
import { attach, notify } from "./sse";
import { finishConnect, listPlatforms, savePlatform, startConnect } from "./publish";

const NewProject = z.object({ title: z.string().min(1), format: Format, budgetCapUsd: z.number().positive().optional(), brief: Brief.partial().default({}) });
const Package = z.object({ title: z.string(), description: z.string(), hashtags: z.array(z.string()), hookVariants: z.array(z.string()).default([]) });
const Platform = z.enum(["youtube", "tiktok"]);
const PlatformApp = z.object({ clientId: z.string().min(3), clientSecret: z.string().min(3).optional(), enabled: z.boolean().default(true) });
const Decide = z.object({ feedback: z.string().default(""), editedContent: z.string().optional() });

const pid = (req: FastifyRequest) => (req.params as { id: string }).id;

export function registerRoutes(app: FastifyInstance, temporal: Client | null) {
  const p = "/projects/api";

  app.get(`${p}/projects`, async (req) => {
    const { filter } = z.object({ filter: z.enum(["active", "done", "all"]).default("all") }).parse(req.query);
    const where = filter === "active" ? inArray(t.projects.status, ["queued", "producing", "releasing"])
      : filter === "done" ? inArray(t.projects.status, ["done", "cancelled"]) : undefined;
    return db.select().from(t.projects).where(where).orderBy(desc(t.projects.createdAt));
  });

  app.post(`${p}/projects`, async (req, reply) => {
    const b = NewProject.parse(req.body);
    const id = `p_${randomUUID().slice(0, 8)}`;
    await db.transaction(async (tx) => {
      await tx.insert(t.projects).values({
        id, slug: `${slugify(b.title)}-${id.slice(2, 6)}`, title: b.title, format: b.format,
        budgetCap: b.budgetCapUsd ?? config.DEFAULT_BUDGET_USD, autonomy: defaultAutonomy(),
      });
      await tx.insert(t.briefs).values({ projectId: id, version: 1, ...b.brief });
      await tx.insert(t.milestones).values(MILESTONE_KEYS.map((key) => ({ projectId: id, key })));
    });
    await startQueued();
    return reply.code(201).send({ id });
  });

  app.get(`${p}/projects/:id`, async (req, reply) => {
    const id = pid(req);
    const [project] = await db.select().from(t.projects).where(eq(t.projects.id, id));
    if (!project) return reply.code(404).send({ error: "not_found" });
    const [brief] = await db.select().from(t.briefs).where(eq(t.briefs.projectId, id)).orderBy(desc(t.briefs.version)).limit(1);
    const [ms, tasks, artifacts, shots, msgs, changes, costs] = await Promise.all([
      db.select().from(t.milestones).where(eq(t.milestones.projectId, id)),
      db.select().from(t.planTasks).where(eq(t.planTasks.projectId, id)),
      db.select().from(t.artifactsView).where(eq(t.artifactsView.projectId, id)),
      db.select().from(t.shotsView).where(eq(t.shotsView.projectId, id)).orderBy(asc(t.shotsView.shotNo)),
      db.select().from(t.messages).where(eq(t.messages.projectId, id)).orderBy(asc(t.messages.at)),
      db.select().from(t.changeRequests).where(eq(t.changeRequests.projectId, id)),
      db.select().from(t.costEntries).where(eq(t.costEntries.projectId, id)),
    ]);
    return { project, brief, milestones: ms, tasks, artifacts, shots, messages: msgs, changes, spentUsd: costs.reduce((s, c) => s + c.usd, 0) };
  });

  app.get(`${p}/projects/:id/stream`, async (req, reply) => attach(pid(req), reply));

  app.put(`${p}/projects/:id/brief`, async (req, reply) => {
    const id = pid(req);
    const b = Brief.parse(req.body);
    const [cur] = await db.select().from(t.briefs).where(eq(t.briefs.projectId, id)).orderBy(desc(t.briefs.version)).limit(1);
    if (cur?.locked) return reply.code(409).send({ error: "brief_locked", hint: "gửi yêu cầu thay đổi qua chat Đạo diễn" });
    await db.insert(t.briefs).values({ projectId: id, version: (cur?.version ?? 0) + 1, ...b });
    return { ok: true };
  });

  const decide = (action: "approve" | "return") => async (req: FastifyRequest, reply: FastifyReply) => {
    const { id, key } = req.params as { id: string; key: MilestoneKey };
    const body = Decide.parse(req.body ?? {});
    if (action === "return" && !body.feedback) return reply.code(400).send({ error: "feedback_required" });
    const by = currentUser(req);
    const where = and(eq(t.milestones.projectId, id), eq(t.milestones.key, key));
    const ok = await db.transaction(async (tx) => {
      const [m] = await tx.select().from(t.milestones).where(where);
      if (!m || !canDecide(m.state)) return false;
      await tx.insert(t.decisions).values({
        projectId: id, milestoneKey: key, byUser: by, feedback: body.feedback || null,
        action: action === "return" ? "return" : body.editedContent ? "edit_approve" : "approve",
      });
      if (action === "approve") {
        await tx.update(t.milestones).set({ state: "locked", decidedBy: "human", decidedAt: new Date() }).where(where);
        if (key === "brief_lock") await tx.update(t.briefs).set({ locked: true }).where(eq(t.briefs.projectId, id));
        await enqueue(tx, outboxEvent("projects", "MilestoneApproved.v1", { projectId: id, milestone: key, by, editedContent: body.editedContent }, { subject: id }));
      } else {
        await tx.update(t.milestones).set({ state: "open" }).where(where);
        await enqueue(tx, outboxEvent("projects", "MilestoneReturned.v1", { projectId: id, milestone: key, by, feedback: body.feedback }, { subject: id }));
      }
      return true;
    });
    if (!ok) return reply.code(409).send({ error: "not_awaiting" });
    notify(id, "milestone");
    return { ok };
  };
  app.post(`${p}/projects/:id/milestones/:key/approve`, decide("approve"));
  app.post(`${p}/projects/:id/milestones/:key/return`, decide("return"));

  app.post(`${p}/projects/:id/messages`, async (req, reply) => {
    const id = pid(req);
    const { text } = z.object({ text: z.string().min(1) }).parse(req.body);
    const by = currentUser(req);
    const messageId = `m_${randomUUID().slice(0, 8)}`;
    await db.transaction(async (tx) => {
      await tx.insert(t.messages).values({ id: messageId, projectId: id, author: "human", byUser: by, text });
      await enqueue(tx, outboxEvent("projects", "HumanMessagePosted.v1", { projectId: id, messageId, by, text }, { subject: id }));
    });
    notify(id, "message");
    return reply.code(201).send({ id: messageId });
  });

  app.post(`${p}/projects/:id/changes/:cid/decide`, async (req, reply) => {
    const { id, cid } = req.params as { id: string; cid: string };
    const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
    const by = currentUser(req);
    const ok = await db.transaction(async (tx) => {
      const [c] = await tx.update(t.changeRequests).set({ decision: accept ? "accept" : "reject" })
        .where(and(eq(t.changeRequests.id, cid), eq(t.changeRequests.projectId, id))).returning();
      if (!c) return false;
      await tx.insert(t.decisions).values({ projectId: id, changeId: cid, action: accept ? "accept" : "reject", byUser: by });
      await enqueue(tx, outboxEvent("projects", "ChangeRequestDecided.v1", { projectId: id, changeId: cid, accept, by }, { subject: id }));
      return true;
    });
    return ok ? { ok } : reply.code(404).send({ error: "not_found" });
  });

  app.post(`${p}/projects/:id/commands`, async (req) => {
    const id = pid(req);
    const cmd = ProductionCommand.parse({ ...(req.body as object), projectId: id });
    await db.transaction(async (tx) => {
      if (cmd.command === "cancel") await tx.update(t.projects).set({ status: "cancelled" }).where(eq(t.projects.id, id));
      if (cmd.command === "select_take")
        await tx.update(t.shotsView).set({ selectedTake: cmd.take }).where(and(eq(t.shotsView.projectId, id), eq(t.shotsView.shotNo, cmd.shotNo)));
      await enqueue(tx, outboxEvent("projects", "ProductionCommand.v1", cmd, { subject: id }));
    });
    if (cmd.command === "cancel") await startQueued();
    return { ok: true };
  });

  app.get(`${p}/projects/:id/release`, async (req) => {
    const id = pid(req);
    const [release] = await db.select().from(t.releases).where(eq(t.releases.projectId, id));
    const [pkg] = await db.select().from(t.packages).where(eq(t.packages.projectId, id));
    const ps = await db.select().from(t.posts).where(eq(t.posts.projectId, id));
    const ms = ps.length ? await db.select().from(t.metrics).where(inArray(t.metrics.postId, ps.map((x) => x.id))) : [];
    const renditions = (release?.renditions ?? []).map((r, i) => ({ ...r, url: `/projects/api/projects/${id}/renditions/${i}` }));
    return { release: release ? { ...release, renditions } : null, package: pkg ?? null, posts: ps, metrics: ms };
  });

  // Tải bản xuất từ bucket projects (MinIO không mở ra ngoài; stream qua API, hỗ trợ Range)
  app.get(`${p}/projects/:id/renditions/:i`, async (req, reply) => {
    const { id, i } = req.params as { id: string; i: string };
    const [rel] = await db.select().from(t.releases).where(eq(t.releases.projectId, id));
    const r = rel?.renditions[Number(i)];
    if (!r) return reply.code(404).send({ error: "not_found" });
    const range = typeof req.headers.range === "string" ? req.headers.range : undefined;
    const obj = await storage.getStream(r.s3Key, range);
    reply.type("video/mp4").header("accept-ranges", "bytes").header("content-disposition", `inline; filename="${id}-${r.ratio.replace(":", "x")}-${r.language}.mp4"`);
    if (obj.length !== undefined) reply.header("content-length", obj.length);
    if (range && obj.contentRange) reply.code(206).header("content-range", obj.contentRange);
    return reply.send(obj.stream);
  });

  // Danh mục model (bản sao từ ModelCatalogChanged) cho bộ chọn model của task
  app.get(`${p}/models`, async () => {
    const [c] = await db.select().from(t.modelCatalog).where(eq(t.modelCatalog.id, 1));
    return (c?.catalog as object) ?? { models: [], defaults: {} };
  });

  app.put(`${p}/projects/:id/release/package`, async (req) => {
    const id = pid(req);
    const b = { ...Package.parse(req.body), approvedBy: currentUser(req) };
    await db.insert(t.packages).values({ projectId: id, ...b }).onConflictDoUpdate({ target: t.packages.projectId, set: b });
    return { ok: true };
  });

  app.post(`${p}/projects/:id/release/publish`, async (req, reply) => {
    const id = pid(req);
    const b = z.object({ accountIds: z.array(z.string()).min(1), scheduledAt: z.string().datetime().optional(), privacy: z.enum(["public", "unlisted", "private"]).default("public") }).parse(req.body);
    if (!temporal) return reply.code(503).send({ error: "temporal_unavailable" });
    await temporal.workflow.getHandle(`release-${id}`).signal("publish_approved", { ...b, by: currentUser(req) });
    return reply.code(202).send({ ok: true });
  });

  // ---------- Kết nối nền tảng (Cài đặt → Tài khoản đăng bài) ----------
  app.get(`${p}/platforms`, async () => listPlatforms());
  app.put(`${p}/platforms/:platform`, async (req) => {
    const platform = Platform.parse((req.params as { platform: string }).platform);
    await savePlatform(platform, PlatformApp.parse(req.body));
    return { ok: true };
  });

  app.get(`${p}/accounts`, async () =>
    db.select({ id: t.accounts.id, platform: t.accounts.platform, channelName: t.accounts.channelName, scopes: t.accounts.scopes, connectedAt: t.accounts.connectedAt, expiresAt: t.accounts.expiresAt }).from(t.accounts));
  app.post(`${p}/accounts/connect/:platform`, async (req, reply) => {
    const platform = Platform.parse((req.params as { platform: string }).platform);
    try { return { authUrl: await startConnect(platform, currentUser(req)) }; }
    catch (e) { return reply.code(400).send({ error: (e as Error).message }); }
  });
  // Nền tảng chuyển trình duyệt về đây (vẫn đi qua oauth2-proxy nên phiên đăng nhập studio còn hiệu lực)
  app.get(`${p}/oauth/:platform/callback`, async (req, reply) => {
    const platform = Platform.parse((req.params as { platform: string }).platform);
    const q = req.query as { code?: string; state?: string; error?: string; error_description?: string };
    const back = (params: Record<string, string>) => reply.redirect(`/projects/settings/accounts?${new URLSearchParams(params)}`);
    if (q.error || !q.code || !q.state) return back({ error: q.error_description ?? q.error ?? "thiếu code" });
    try { const prof = await finishConnect(platform, q.code, q.state); return back({ connected: platform, channel: prof.channelName }); }
    catch (e) { req.log.warn({ err: String(e) }, "oauth"); return back({ error: (e as Error).message }); }
  });
  app.delete(`${p}/accounts/:id`, async (req) => {
    await db.delete(t.accounts).where(eq(t.accounts.id, pid(req)));
    return { ok: true };
  });
}
