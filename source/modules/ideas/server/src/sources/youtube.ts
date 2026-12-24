import type { RawTrend, TrendSource } from "./index";

/** YouTube Data API v3: search theo từ khoá, sắp theo lượt xem, trong 7 ngày. */
export class YouTubeSource implements TrendSource {
  platform = "YouTube";
  constructor(private apiKey: string | undefined, private region = "VN") {}

  async fetch(niche: { name: string; keywords: string[] }, limit: number): Promise<RawTrend[]> {
    if (!this.apiKey) return []; // TODO: báo cấu hình thiếu lên scans.error
    const after = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const q = new URLSearchParams({
      part: "snippet", type: "video", order: "viewCount", maxResults: String(Math.min(limit, 50)),
      q: niche.keywords.join(" | ") || niche.name, publishedAfter: after, regionCode: this.region, key: this.apiKey,
    });
    const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${q}`);
    if (!res.ok) throw new Error(`YouTube ${res.status}`);
    const body = (await res.json()) as { items: { id: { videoId: string }; snippet: { title: string; publishedAt: string } }[] };
    // TODO: gọi videos?part=statistics để lấy views và tính growth_pct
    return body.items.map((it) => ({
      platform: this.platform, niche: niche.name, url: `https://www.youtube.com/watch?v=${it.id.videoId}`,
      title: it.snippet.title, publishedAt: it.snippet.publishedAt,
    }));
  }
}
