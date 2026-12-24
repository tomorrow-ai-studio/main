// Từ vựng sản xuất dùng chung giữa Project và AI (docs/thiet-ke-project.md mục 3).
// Chỉ là tên gọi và cấu trúc kế hoạch mặc định; logic điều phối nằm ở module AI.

export const PHASES = ["develop", "preprod", "production", "post", "release"] as const;
export type Phase = (typeof PHASES)[number];

export type Autonomy = "human" | "director" | "auto";

export const MILESTONES = [
  { key: "brief_lock", label: "Brief", phase: "develop", tasks: ["brief"], autonomy: "human" },
  { key: "script_lock", label: "Kịch bản", phase: "preprod", tasks: ["script"], autonomy: "human" },
  { key: "design_lock", label: "Thiết kế", phase: "preprod", tasks: ["style", "characters", "scenes"], autonomy: "director" },
  { key: "timing_lock", label: "Timing", phase: "preprod", tasks: ["voice", "storyboard", "animatic"], autonomy: "human" },
  { key: "shots_approved", label: "Shot", phase: "production", tasks: ["shots"], autonomy: "director" },
  { key: "picture_lock", label: "Picture lock", phase: "post", tasks: ["edit"], autonomy: "director" },
  { key: "final_approval", label: "Duyệt cuối", phase: "post", tasks: ["sound", "subtitles", "qc"], autonomy: "human" },
  { key: "publish_approval", label: "Duyệt đăng", phase: "release", tasks: ["renditions", "packaging"], autonomy: "human" },
] as const satisfies readonly { key: string; label: string; phase: Phase; tasks: readonly string[]; autonomy: Autonomy }[];
export type MilestoneKey = (typeof MILESTONES)[number]["key"];
export const MILESTONE_KEYS = MILESTONES.map((m) => m.key) as [MilestoneKey, ...MilestoneKey[]];

export const TASK_KINDS = [
  "brief", "script", "style", "characters", "scenes", "voice", "storyboard", "animatic",
  "shots", "edit", "sound", "subtitles", "qc", "renditions", "packaging", "publish", "metrics",
] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export type Engine = "ai" | "code";
export type TaskState = "todo" | "running" | "done" | "returned" | "failed";
export type MilestoneState = "open" | "awaiting" | "locked";
