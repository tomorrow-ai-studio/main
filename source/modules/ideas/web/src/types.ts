// Kiểu dữ liệu theo API /ideas/api (modules/ideas/server/src/routes.ts).
export type IdeaStatus = "pending" | "approved" | "rejected" | "expired";

export interface IdeaRow {
  id: string; title: string; platform: string; status: IdeaStatus; score: number | null;
  tags: string[]; manual: boolean; foundAt: string; projectId: string | null;
}
export interface IdeaRef { id: number; url: string; title: string | null; views: number | null; growthPct: number | null; publishedAt: string | null }
export interface Idea extends IdeaRow {
  source: string; scoreReason: string | null; note: string; scanId: string | null; rejectReason: string | null; refs: IdeaRef[];
}

export interface Scan {
  id: string; trigger: "schedule" | "manual"; state: "fetching" | "scoring" | "done" | "failed";
  startedAt: string; finishedAt: string | null; rawCount: number; added: number; error: string | null;
}
export interface Scans { scans: Scan[]; next: string | null }

export type Frequency = "daily" | "twice" | "weekly" | "manual";
export interface Settings {
  enabled: boolean; frequency: Frequency; time: string; weekday: number; platforms: string[];
  tiktokMode: "manual" | "third_party"; minScore: number; maxPerScan: number; expireDays: number;
}
export interface Niche { id: string; name: string; keywords: string[]; enabled: boolean }

export const PLATFORMS = ["TikTok", "YouTube"];
export const FREQ: [Frequency, string][] = [["daily", "Mỗi ngày"], ["twice", "2 lần mỗi ngày"], ["weekly", "Mỗi tuần"], ["manual", "Chỉ khi bấm Quét ngay"]];
export const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"]; // getDay(): 0 = CN
export const SCAN_STATE: Record<Scan["state"], string> = { fetching: "đang lấy trend", scoring: "Trinh sát đang chấm", done: "xong", failed: "lỗi" };
