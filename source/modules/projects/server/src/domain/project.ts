// Logic thuần của Project: tạo từ ý tưởng, xếp hàng chạy song song, kiểm tra duyệt.
import { MILESTONES, type Autonomy, type Brief, type MilestoneKey } from "@studio/contracts";

export function slugify(s: string) {
  return s.toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "project";
}

/** Brief nháp từ ý tưởng; người sửa trước khi khoá brief_lock. */
export function draftBrief(idea: { title: string; note?: string; tags: string[] }): Brief {
  return {
    audience: idea.tags.length ? `Người quan tâm ${idea.tags.join(", ")}` : "",
    goal: "Tăng lượt xem và theo dõi",
    keyMessage: idea.title,
    hook: "",
    cta: "Theo dõi để xem phần tiếp theo",
    tone: "",
    mustAvoid: idea.note ?? "",
  };
}

export function defaultAutonomy(): Record<MilestoneKey, Autonomy> {
  return Object.fromEntries(MILESTONES.map((m) => [m.key, m.autonomy])) as Record<MilestoneKey, Autonomy>;
}

/** Chọn các dự án queued được bắt đầu (FIFO) khi còn chỗ. */
export function pickToStart(all: { id: string; status: string; createdAt: Date }[], maxParallel: number) {
  const running = all.filter((p) => p.status === "producing").length;
  const free = Math.max(0, maxParallel - running);
  return all.filter((p) => p.status === "queued").sort((a, b) => +a.createdAt - +b.createdAt).slice(0, free).map((p) => p.id);
}

/** Chỉ duyệt/trả lại được mốc đang chờ người. */
export function canDecide(state: "open" | "awaiting" | "locked") {
  return state === "awaiting";
}

/** Sự kiện có version nhỏ hơn hoặc bằng bản đã áp dụng thì bỏ qua (giao lại / lệch thứ tự). */
export function isNewer(applied: number | undefined, incoming: number | undefined) {
  if (incoming === undefined) return true;
  return applied === undefined || incoming > applied;
}
