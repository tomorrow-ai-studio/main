import { enqueue, outboxEvent } from "@studio/common";
import type { EventData } from "@studio/contracts";
import { desc, eq } from "drizzle-orm";
import { config } from "../config";
import { db, storage } from "../deps";
import { ApplicationFailure, Context } from "@temporalio/activity";
import { PUBLISHERS, accessToken } from "../publish";
import * as t from "../db/schema";

type Completed = EventData<"ProductionCompleted.v1">;

export async function copyRenditions(d: Completed) {
  const renditions = [];
  for (const r of d.renditions) {
    const s3Key = `releases/${d.projectId}/${r.ratio.replace(":", "x")}-${r.language}.mp4`;
    await storage.putFromUrl(s3Key, r.downloadUrl, "video/mp4");
    renditions.push({ ratio: r.ratio, language: r.language, s3Key });
  }
  await db.insert(t.releases).values({ projectId: d.projectId, renditions, state: "packaging" })
    .onConflictDoUpdate({ target: t.releases.projectId, set: { renditions, state: "packaging" } });
}

export async function requestPublisher(projectId: string) {
  const [p] = await db.select().from(t.projects).where(eq(t.projects.id, projectId));
  if (!p) throw new Error(`không có project ${projectId}`);
  const [b] = await db.select().from(t.briefs).where(eq(t.briefs.projectId, projectId)).orderBy(desc(t.briefs.version)).limit(1);
  const brief = b ? { audience: b.audience, goal: b.goal, keyMessage: b.keyMessage, hook: b.hook, cta: b.cta, tone: b.tone } : {};
  await db.transaction(async (tx) => {
    await enqueue(tx, outboxEvent("projects", "AgentJobRequested.v1", {
      jobId: `publisher_${projectId}`, agent: "publisher", replyTo: "projects", budgetUsd: config.PUBLISHER_BUDGET_USD,
      input: { projectId, title: p.title, brief, platforms: p.format.platforms, language: p.format.languages[0] ?? "vi" },
    }, { subject: projectId }));
  });
}

export async function savePackage(projectId: string, pkg: { title: string; description: string; hashtags: string[]; hookVariants: string[] }) {
  await db.insert(t.packages).values({ projectId, ...pkg }).onConflictDoUpdate({ target: t.packages.projectId, set: pkg });
  await db.update(t.releases).set({ state: "ready" }).where(eq(t.releases.projectId, projectId));
}

export async function uploadPost(projectId: string, accountId: string, privacy: "public" | "unlisted" | "private" = "public"): Promise<string> {
  const { account, token } = await accessToken(accountId);
  const [rel] = await db.select().from(t.releases).where(eq(t.releases.projectId, projectId));
  const [pkg] = await db.select().from(t.packages).where(eq(t.packages.projectId, projectId));
  const [proj] = await db.select().from(t.projects).where(eq(t.projects.id, projectId));
  if (!rel?.renditions.length) throw ApplicationFailure.nonRetryable("chưa có bản xuất");
  // TikTok/Shorts ưu tiên 9:16, YouTube thường ưu tiên 16:9; cùng ngôn ngữ đầu tiên của dự án
  const prefer = account.platform === "tiktok" ? "9:16" : (proj?.format.ratio ?? "16:9");
  const lang = proj?.format.languages[0];
  const r = rel.renditions.find((x) => x.ratio === prefer && x.language === lang) ?? rel.renditions.find((x) => x.ratio === prefer) ?? rel.renditions[0]!;
  const id = `post_${projectId}_${accountId}`;
  const [done] = await db.select().from(t.posts).where(eq(t.posts.id, id));
  if (done?.externalId) return id; // activity chạy lại sau khi đã upload: không đăng trùng

  const head = await storage.getStream(r.s3Key);
  head.stream.destroy();
  const meta = { title: pkg?.title ?? proj?.title ?? "Video", description: pkg?.description ?? "", hashtags: pkg?.hashtags ?? [], privacy };
  const pub = PUBLISHERS[account.platform];
  let res = await pub.upload(token, { size: head.length ?? 0, stream: async () => (await storage.getStream(r.s3Key)).stream }, meta);
  // TikTok xử lý bất đồng bộ: hỏi trạng thái tới khi xong (tối đa ~10 phút)
  for (let i = 0; res.status === "processing" && pub.status && i < 60; i++) {
    Context.current().heartbeat(i);
    await new Promise((ok) => setTimeout(ok, 10_000));
    res = await pub.status(token, res.externalId);
  }
  await db.insert(t.posts).values({ id, projectId, platform: account.platform, accountId, externalId: res.externalId, url: res.url, publishedAt: new Date() })
    .onConflictDoUpdate({ target: t.posts.id, set: { externalId: res.externalId, url: res.url, publishedAt: new Date() } });
  return id;
}

export async function finishRelease(projectId: string) {
  await db.update(t.releases).set({ state: "published" }).where(eq(t.releases.projectId, projectId));
  await db.update(t.projects).set({ status: "done" }).where(eq(t.projects.id, projectId));
}

export async function collectMetrics(postId: string, at: "24h" | "7d") {
  const [post] = await db.select().from(t.posts).where(eq(t.posts.id, postId));
  if (!post) return;
  if (!post.externalId) return;
  const { account, token } = await accessToken(post.accountId);
  const st = await PUBLISHERS[account.platform].stats(token, post.externalId);
  const m = { views: st.views, likes: st.likes, comments: st.comments, shares: st.shares, watchTime: st.watchTimeS };
  await db.transaction(async (tx) => {
    await tx.insert(t.metrics).values({ postId, at, ...m }).onConflictDoUpdate({ target: [t.metrics.postId, t.metrics.at], set: m });
    await enqueue(tx, outboxEvent("projects", "MetricsCollected.v1", { projectId: post.projectId, postId, platform: post.platform, at, views: m.views, likes: m.likes, comments: m.comments, shares: m.shares, watchTimeS: m.watchTime }, { subject: post.projectId }));
  });
}
