import { describe, expect, it } from "vitest";
import { nextScan, toCron } from "../src/domain/schedule";
import { emptyTrendReason, selectIdeas } from "../src/domain/scan";

describe("lịch quét", () => {
  const base = { enabled: true, time: "06:00", weekday: 1 } as const;
  it("cron", () => {
    expect(toCron({ ...base, frequency: "daily" })).toEqual(["0 6 * * *"]);
    expect(toCron({ ...base, frequency: "twice" })).toEqual(["0 6 * * *", "0 18 * * *"]);
    expect(toCron({ ...base, frequency: "manual" })).toBeNull();
  });
  it("lần tới", () => {
    const now = new Date(2026, 11, 25, 7, 0); // thứ Sáu 07:00
    expect(nextScan({ ...base, frequency: "daily" }, now)?.getDate()).toBe(26);
    expect(nextScan({ ...base, frequency: "twice" }, now)?.getHours()).toBe(18);
    const w = nextScan({ ...base, frequency: "weekly" }, now)!;
    expect(w.getDay()).toBe(1);
  });
});

describe("chọn ý tưởng", () => {
  const mk = (title: string, score: number, embedding?: number[]) => ({ title, platform: "TikTok", tags: [], score, scoreReason: "", refs: [], embedding });
  it("lọc điểm, khử trùng, cắt", () => {
    const got = selectIdeas(
      [mk("Mèo nấu ăn", 90, [1, 0]), mk("meo nau an!", 85), mk("Chó bơi", 50), mk("Gần giống", 80, [0.99, 0.01]), mk("Khác", 70, [0, 1]), mk("Thêm", 65)],
      [{ title: "Cũ" }],
      { minScore: 60, maxPerScan: 2 },
    );
    expect(got.map((x) => x.title)).toEqual(["Mèo nấu ăn", "Khác"]);
  });
});

describe("emptyTrendReason", () => {
  it("báo không có ngách", () => {
    expect(emptyTrendReason({ platforms: ["YouTube"], nicheCount: 0, hasYouTubeKey: true })).toMatch(/ngách/);
  });
  it("báo thiếu YouTube key và TikTok chưa có nguồn", () => {
    const r = emptyTrendReason({ platforms: ["YouTube", "TikTok"], nicheCount: 1, hasYouTubeKey: false });
    expect(r).toMatch(/YOUTUBE_API_KEY/);
    expect(r).toMatch(/TikTok/);
  });
  it("có key nhưng không có kết quả", () => {
    expect(emptyTrendReason({ platforms: ["YouTube"], nicheCount: 2, hasYouTubeKey: true })).toMatch(/không trả video/);
  });
});
