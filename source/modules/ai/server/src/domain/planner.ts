// Kế hoạch sản xuất mặc định và luật điều phối của Đạo diễn (thuần, không I/O).
// Chuyển từ mock studio-ui/src/project.js (depsMet) và store.jsx (settleMilestones).
import { MILESTONES, type Autonomy, type Engine, type MilestoneKey, type MilestoneState, type TaskKind, type TaskState } from "@studio/contracts/vocabulary";

export interface TaskSpec { kind: TaskKind; label: string; agent: string; deps: string[] }

/** deps: "m:<mốc>" = chờ mốc khoá; còn lại là kind của task khác. */
export const TASK_PLAN: TaskSpec[] = [
  { kind: "brief", label: "Creative brief", agent: "director", deps: [] },
  { kind: "script", label: "Kịch bản", agent: "screenwriter", deps: ["m:brief_lock"] },
  { kind: "style", label: "Phong cách", agent: "scene", deps: ["m:script_lock"] },
  { kind: "characters", label: "Nhân vật", agent: "character", deps: ["style"] },
  { kind: "scenes", label: "Bối cảnh", agent: "scene", deps: ["style"] },
  { kind: "voice", label: "Lời đọc (VO)", agent: "audio", deps: ["m:script_lock"] },
  { kind: "storyboard", label: "Storyboard", agent: "storyboard", deps: ["m:design_lock", "voice"] },
  { kind: "animatic", label: "Animatic", agent: "editor", deps: ["storyboard"] },
  { kind: "shots", label: "Quay shot", agent: "cinematographer", deps: ["m:timing_lock"] },
  { kind: "edit", label: "Dựng", agent: "editor", deps: ["m:shots_approved"] },
  { kind: "sound", label: "Nhạc, sfx, mix", agent: "audio", deps: ["m:picture_lock"] },
  { kind: "subtitles", label: "Phụ đề", agent: "editor", deps: ["m:picture_lock"] },
  { kind: "qc", label: "QC", agent: "critic", deps: ["sound", "subtitles"] },
  { kind: "renditions", label: "Bản xuất", agent: "editor", deps: ["m:final_approval"] },
  { kind: "packaging", label: "Đóng gói", agent: "publisher", deps: ["m:final_approval"] },
  { kind: "publish", label: "Đăng bài", agent: "publisher", deps: ["m:publish_approval"] },
  { kind: "metrics", label: "Số liệu 7 ngày", agent: "publisher", deps: ["publish"] },
];

/** Bước chỉ chạy bằng code (Remotion/ffmpeg), không có lựa chọn AI. */
export const CODE_ONLY: TaskKind[] = ["animatic", "edit", "subtitles", "renditions"];

/** Đăng bài và số liệu do module Project làm; AI không giao các task này. */
export const OWNED_BY_PROJECTS: TaskKind[] = ["publish", "metrics"];

export interface PlanTask { kind: TaskKind; assignee: string; state: TaskState; attempts: number; engine: Engine; model: string | null; costUsd: number }
export interface Plan { tasks: PlanTask[]; milestones: Record<MilestoneKey, MilestoneState> }

export function defaultPlan(engines: Partial<Record<string, Engine>> = {}, models: Partial<Record<string, string | null>> = {}): Plan {
  return {
    tasks: TASK_PLAN.filter((t) => !OWNED_BY_PROJECTS.includes(t.kind)).map((t) => ({
      kind: t.kind, assignee: t.agent, state: "todo", attempts: 0, costUsd: 0,
      engine: CODE_ONLY.includes(t.kind) ? "code" : (engines[t.kind] ?? "ai"),
      model: models[t.kind] ?? null,
    })),
    milestones: Object.fromEntries(MILESTONES.map((m) => [m.key, "open"])) as Record<MilestoneKey, MilestoneState>,
  };
}

const spec = (k: TaskKind) => TASK_PLAN.find((t) => t.kind === k)!;

export function depsMet(plan: Plan, kind: TaskKind) {
  return spec(kind).deps.every((d) =>
    d.startsWith("m:") ? plan.milestones[d.slice(2) as MilestoneKey] === "locked"
      : (plan.tasks.find((t) => t.kind === d)?.state ?? "done") === "done", // task do Project sở hữu coi như không chặn
  );
}

/** Các task được giao ngay (đủ đầu vào, chưa chạy). */
export function readyTasks(plan: Plan): TaskKind[] {
  return plan.tasks.filter((t) => (t.state === "todo" || t.state === "returned") && depsMet(plan, t.kind)).map((t) => t.kind);
}

export type MilestoneAction =
  | { type: "ask_human"; milestone: MilestoneKey }
  | { type: "auto_lock"; milestone: MilestoneKey }
  | { type: "escalate"; milestone: MilestoneKey; reason: string };

export interface Guard { criticScore: number | null; spentUsd: number; budgetUsd: number; returns: number }

/**
 * Mốc đang mở mà mọi task đã xong → quyết định theo mức tự chủ.
 * Luật an toàn: vượt 80% ngân sách, trả lại quá 3 lần, hoặc Critic < 5 → luôn hỏi người.
 */
export function settleMilestones(plan: Plan, autonomy: Partial<Record<MilestoneKey, Autonomy>>, guard: (m: MilestoneKey) => Guard): MilestoneAction[] {
  const out: MilestoneAction[] = [];
  for (const m of MILESTONES) {
    if (plan.milestones[m.key] !== "open") continue;
    if (!m.tasks.every((k) => plan.tasks.find((t) => t.kind === k)?.state === "done")) continue;
    const mode = autonomy[m.key] ?? m.autonomy;
    const g = guard(m.key);
    const reason = g.spentUsd > 0.8 * g.budgetUsd ? "vượt 80% ngân sách"
      : g.returns > 3 ? "bị trả lại quá 3 lần"
      : g.criticScore !== null && g.criticScore < 5 ? `Critic chấm ${g.criticScore}/10`
      : null;
    if (mode === "human") out.push({ type: "ask_human", milestone: m.key });
    else if (reason) out.push({ type: "escalate", milestone: m.key, reason });
    else out.push({ type: "auto_lock", milestone: m.key });
  }
  return out;
}

/** Mốc bị mở lại khi chấp nhận một yêu cầu thay đổi: các task thuộc mốc đó và sau nó về todo. */
export function reopen(plan: Plan, milestones: MilestoneKey[]): Plan {
  const idx = Math.min(...milestones.map((k) => MILESTONES.findIndex((m) => m.key === k)));
  if (!Number.isFinite(idx)) return plan;
  const keys = MILESTONES.slice(idx).map((m) => m.key);
  const kinds = new Set(MILESTONES.slice(idx).flatMap((m) => m.tasks as readonly string[]));
  return {
    milestones: { ...plan.milestones, ...Object.fromEntries(keys.map((k) => [k, "open"])) },
    tasks: plan.tasks.map((t) => (kinds.has(t.kind) ? { ...t, state: "todo" } : t)),
  };
}

export const isComplete = (plan: Plan) => plan.milestones.final_approval === "locked" && plan.tasks.find((t) => t.kind === "renditions")?.state === "done";
