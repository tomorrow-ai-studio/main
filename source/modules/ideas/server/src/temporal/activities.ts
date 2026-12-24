// Activity của ideas-worker. Toàn bộ I/O (DB, bus, nguồn trend, S3) nằm ở đây; workflow chỉ điều phối.
import { randomUUID } from "node:crypto";
import { enqueue, outboxEvent } from "@studio/common";
import type { ScoutOutput } from "@studio/contracts";
import { and, eq, inArray, lt } from "drizzle-orm";
import { db, storage } from "../deps";
import { ideaRefs, ideas, niches, scanConfig, scans } from "../db/schema";
import { emptyTrendReason, isExpired, selectIdeas } from "../domain/scan";
import { TikTokManualSource, YouTubeSource, type RawTrend, type TrendSource } from "../sources";
import { config } from "../config";

export async function startScan(scanId: string, trigger: "schedule" | "manual") {
  await db.insert(scans).values({ id: scanId, trigger, state: "fetching" }).onConflictDoNothing();
  const [cfg] = await db.select().from(scanConfig).where(eq(scanConfig.id, 1));
  const ns = await db.select().from(niches).where(eq(niches.enabled, true));
  return { cfg: cfg ?? null, niches: ns.map((n) => ({ name: n.name, keywords: n.keywords })) };
}

export async function fetchTrends(platforms: string[], ns: { name: string; keywords: string[] }[], limit: number): Promise<RawTrend[]> {
  const sources: TrendSource[] = [new YouTubeSource(config.YOUTUBE_API_KEY), new TikTokManualSource()];
  const out: RawTrend[] = [];
  for (const s of sources.filter((x) => platforms.includes(x.platform)))
    for (const n of ns) out.push(...(await s.fetch(n, limit)));
  return out;
}

/** Ghi dữ liệu thô vào bucket ideas, trả URL ký sẵn cho agent scout. */
export async function storeRaw(scanId: string, raw: RawTrend[]): Promise<string> {
  await db.update(scans).set({ state: "scoring", rawCount: raw.length }).where(eq(scans.id, scanId));
  const key = `scans/${scanId}/raw.json`;
  await storage.putJson(key, raw);
  // URL nội bộ cluster cho agent scout của module AI (không đưa credential sang module khác)
  return storage.presignGet(key, 86_400, true);
}

export async function requestScout(scanId: string, rawUrl: string, ns: string[], minScore: number, maxItems: number) {
  const jobId = `scout_${scanId}`;
  await db.transaction(async (tx) => {
    await tx.update(scans).set({ agentJobId: jobId }).where(eq(scans.id, scanId));
    await enqueue(tx, outboxEvent("ideas", "AgentJobRequested.v1", {
      jobId, agent: "scout", replyTo: "ideas", budgetUsd: config.SCOUT_BUDGET_USD,
      input: { rawUrl, niches: ns, minScore, maxItems, locale: "vi-VN" },
      correlation: { scanId },
    }, { subject: jobId }));
  });
  return jobId;
}

export async function saveIdeas(scanId: string, output: ScoutOutput, minScore: number, maxPerScan: number) {
  const existing = await db.select({ title: ideas.title, embedding: ideas.embedding }).from(ideas);
  const chosen = selectIdeas(output.ideas, existing, { minScore, maxPerScan });
  await db.transaction(async (tx) => {
    for (const x of chosen) {
      const id = `i_${randomUUID().slice(0, 8)}`;
      await tx.insert(ideas).values({
        id, title: x.title, platform: x.platform, source: "scout", score: x.score, scoreReason: x.scoreReason,
        tags: x.tags, scanId, embedding: x.embedding ?? null,
      });
      if (x.refs.length) await tx.insert(ideaRefs).values(x.refs.slice(0, 3).map((r) => ({ ideaId: id, url: r.url, title: r.title, views: r.views })));
    }
    await tx.update(scans).set({ state: "done", added: chosen.length, finishedAt: new Date() }).where(eq(scans.id, scanId));
  });
  return chosen.length;
}

/** Gọi khi fetchTrends rỗng: ghi lý do cụ thể (thiếu khoá, nguồn chưa có...). */
export async function failEmptyScan(scanId: string, platforms: string[], nicheCount: number) {
  await failScan(scanId, emptyTrendReason({ platforms, nicheCount, hasYouTubeKey: !!config.YOUTUBE_API_KEY }));
}

export async function failScan(scanId: string, error: string) {
  await db.update(scans).set({ state: "failed", error, finishedAt: new Date() }).where(eq(scans.id, scanId));
}

export async function expireIdeas() {
  const [cfg] = await db.select().from(scanConfig).where(eq(scanConfig.id, 1));
  const days = cfg?.expireDays ?? 14;
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const old = await db.select().from(ideas).where(and(eq(ideas.status, "pending"), lt(ideas.foundAt, cutoff)));
  const due = old.filter((i) => isExpired(i.foundAt, days));
  if (!due.length) return 0;
  await db.transaction(async (tx) => {
    await tx.update(ideas).set({ status: "expired", rejectReason: "expired" }).where(inArray(ideas.id, due.map((i) => i.id)));
    for (const i of due) await enqueue(tx, outboxEvent("ideas", "IdeaRejected.v1", { ideaId: i.id, title: i.title, reason: "expired" }, { subject: i.id }));
  });
  return due.length;
}
