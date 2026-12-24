// Hậu xử lý kết quả scout: lọc điểm, khử trùng bằng embedding, cắt số lượng.
import type { ScoutOutput } from "@studio/contracts";

type ScoutIdea = ScoutOutput["ideas"][number];

export function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { dot += a[i]! * b[i]!; na += a[i]! ** 2; nb += b[i]! ** 2; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export interface Existing { title: string; embedding?: number[] | null }

export function selectIdeas(found: ScoutIdea[], existing: Existing[], opts: { minScore: number; maxPerScan: number; dupThreshold?: number }) {
  const th = opts.dupThreshold ?? 0.92;
  const kept: ScoutIdea[] = [];
  const isDup = (x: ScoutIdea, pool: Existing[]) =>
    pool.some((e) => norm(e.title) === norm(x.title) || (x.embedding && e.embedding && cosine(x.embedding, e.embedding) >= th));
  for (const x of [...found].sort((a, b) => b.score - a.score)) {
    if (x.score < opts.minScore) continue;
    if (isDup(x, existing) || isDup(x, kept)) continue;
    kept.push(x);
    if (kept.length >= opts.maxPerScan) break;
  }
  return kept;
}

export function isExpired(foundAt: Date, expireDays: number, now = new Date()) {
  return now.getTime() - foundAt.getTime() > expireDays * 86_400_000;
}

/** Lý do một lượt quét không thu được trend nào, để báo rõ cho người dùng thay vì gọi scout với danh sách rỗng. */
export function emptyTrendReason(o: { platforms: string[]; nicheCount: number; hasYouTubeKey: boolean }): string {
  if (o.nicheCount === 0) return "Không có ngách nào đang bật: hãy bật ít nhất một ngách.";
  if (o.platforms.length === 0) return "Chưa chọn nền tảng nào trong cấu hình quét.";
  const why: string[] = [];
  if (o.platforms.includes("YouTube"))
    why.push(o.hasYouTubeKey ? "YouTube không trả video nào cho từ khoá của các ngách trong 7 ngày qua" : "thiếu YOUTUBE_API_KEY (secret ideas-env)");
  if (o.platforms.includes("TikTok")) why.push("TikTok chưa có nguồn dữ liệu trend (chưa tích hợp nhà cung cấp)");
  return `Không thu được dữ liệu trend: ${why.join("; ")}.`;
}
