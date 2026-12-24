// Nhãn hiển thị cho từ vựng sản xuất (khớp @studio/contracts vocabulary; không import trực tiếp vì gói đó dùng node:crypto).
import type { Status } from "@studio/web";

export const PHASES = [
  { key: "develop", label: "Phát triển" },
  { key: "preprod", label: "Tiền kỳ" },
  { key: "production", label: "Sản xuất" },
  { key: "post", label: "Hậu kỳ" },
  { key: "release", label: "Phát hành" },
] as const;
export type Phase = (typeof PHASES)[number]["key"];

export const MILESTONES = [
  { key: "brief_lock", label: "Brief", phase: "develop", tasks: ["brief"] },
  { key: "script_lock", label: "Kịch bản", phase: "preprod", tasks: ["script"] },
  { key: "design_lock", label: "Thiết kế", phase: "preprod", tasks: ["style", "characters", "scenes"] },
  { key: "timing_lock", label: "Timing", phase: "preprod", tasks: ["voice", "storyboard", "animatic"] },
  { key: "shots_approved", label: "Shot", phase: "production", tasks: ["shots"] },
  { key: "picture_lock", label: "Picture lock", phase: "post", tasks: ["edit"] },
  { key: "final_approval", label: "Duyệt cuối", phase: "post", tasks: ["sound", "subtitles", "qc"] },
  { key: "publish_approval", label: "Duyệt đăng", phase: "release", tasks: ["renditions", "packaging"] },
] as const satisfies readonly { key: string; label: string; phase: Phase; tasks: readonly string[] }[];
export type MilestoneKey = (typeof MILESTONES)[number]["key"];

export const TASKS: Record<string, { label: string; phase: Phase; step: string }> = {
  brief: { label: "Creative brief", phase: "develop", step: "idea" },
  script: { label: "Kịch bản", phase: "preprod", step: "script" },
  style: { label: "Phong cách", phase: "preprod", step: "scene" },
  characters: { label: "Nhân vật", phase: "preprod", step: "character" },
  scenes: { label: "Bối cảnh", phase: "preprod", step: "scene" },
  voice: { label: "Lời đọc (VO)", phase: "preprod", step: "audio" },
  storyboard: { label: "Storyboard", phase: "preprod", step: "storyboard" },
  animatic: { label: "Animatic", phase: "preprod", step: "edit" },
  shots: { label: "Quay shot", phase: "production", step: "shots" },
  edit: { label: "Dựng", phase: "post", step: "edit" },
  sound: { label: "Nhạc, sfx, mix", phase: "post", step: "audio" },
  subtitles: { label: "Phụ đề", phase: "post", step: "edit" },
  qc: { label: "QC", phase: "post", step: "output" },
  renditions: { label: "Bản xuất", phase: "release", step: "edit" },
  packaging: { label: "Đóng gói", phase: "release", step: "output" },
  publish: { label: "Đăng bài", phase: "release", step: "output" },
  metrics: { label: "Số liệu 7 ngày", phase: "release", step: "output" },
};
export const taskLabel = (k: string) => TASKS[k]?.label ?? k;

export const AGENTS: Record<string, string> = {
  director: "Đạo diễn", screenwriter: "Biên kịch", scene: "Thiết kế bối cảnh", character: "Thiết kế nhân vật", audio: "Âm thanh",
  storyboard: "Storyboard", cinematographer: "Quay phim", editor: "Dựng phim", critic: "Critic", publisher: "Phát hành",
};

export const TASK_STATE: Record<string, { label: string; badge: Status }> = {
  todo: { label: "Chưa tới", badge: "draft" },
  running: { label: "Đang làm", badge: "running" },
  done: { label: "Xong", badge: "approved" },
  returned: { label: "Làm lại", badge: "awaiting" },
  failed: { label: "Lỗi", badge: "failed" },
};

export const PROJECT_STATUS: Record<string, { label: string; badge: Status }> = {
  queued: { label: "Đang xếp hàng", badge: "draft" },
  producing: { label: "Đang sản xuất", badge: "running" },
  releasing: { label: "Đang phát hành", badge: "rendering" },
  done: { label: "Xong", badge: "approved" },
  cancelled: { label: "Đã huỷ", badge: "cancelled" },
};
