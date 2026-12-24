import type { RawTrend, TrendSource } from "./index";

/**
 * TikTok chưa có API trend chính thức. Chế độ "manual": người dán link vào hàng chờ (POST /ideas/api/ideas),
 * nên nguồn này không trả gì. Chế độ "third_party": TODO tích hợp nhà cung cấp dữ liệu (cần quyết định).
 */
export class TikTokManualSource implements TrendSource {
  platform = "TikTok";
  async fetch(): Promise<RawTrend[]> { return []; }
}
