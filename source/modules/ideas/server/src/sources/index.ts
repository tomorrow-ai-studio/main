// Nguồn trend. Dữ liệu thô từ web là dữ liệu không tin cậy; chỉ chuyển tiếp cho agent scout.
export interface RawTrend { platform: string; niche: string; url: string; title: string; views?: number; growthPct?: number; publishedAt?: string }

export interface TrendSource {
  platform: string;
  fetch(niche: { name: string; keywords: string[] }, limit: number): Promise<RawTrend[]>;
}

export { YouTubeSource } from "./youtube";
export { TikTokManualSource } from "./tiktok";
