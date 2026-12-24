// Mô hình Project: giai đoạn → mốc khoá → task (docs/thiet-ke-project.md). Bản mock, chưa nối API.

export const PHASES = [
  { key: "develop", label: "Phát triển" },
  { key: "preprod", label: "Tiền kỳ" },
  { key: "production", label: "Sản xuất" },
  { key: "post", label: "Hậu kỳ" },
  { key: "release", label: "Phát hành" },
];

// Mốc khoá: đóng khi mọi task trong `tasks` xong. Mức tự chủ mặc định theo README mục 4.
export const MILESTONES = [
  { key: "brief_lock", label: "Brief", phase: "develop", tasks: ["brief"], autonomy: "human" },
  { key: "script_lock", label: "Kịch bản", phase: "preprod", tasks: ["script"], autonomy: "human" },
  { key: "design_lock", label: "Thiết kế", phase: "preprod", tasks: ["style", "characters", "scenes"], autonomy: "director" },
  { key: "timing_lock", label: "Timing", phase: "preprod", tasks: ["voice", "storyboard", "animatic"], autonomy: "human" },
  { key: "shots_approved", label: "Shot", phase: "production", tasks: ["shots"], autonomy: "director" },
  { key: "picture_lock", label: "Picture lock", phase: "post", tasks: ["edit"], autonomy: "director" },
  { key: "final_approval", label: "Duyệt cuối", phase: "post", tasks: ["sound", "subtitles", "qc"], autonomy: "human" },
  { key: "publish_approval", label: "Duyệt đăng", phase: "release", tasks: ["renditions", "packaging"], autonomy: "human" },
];

export const AUTONOMY_LABEL = { human: "Người duyệt", director: "Đạo diễn duyệt", auto: "Tự động" };

export const AGENTS = {
  director: "Đạo diễn",
  scout: "Trinh sát",
  screenwriter: "Biên kịch",
  character: "Thiết kế nhân vật",
  scene: "Thiết kế bối cảnh",
  storyboard: "Phân cảnh",
  audio: "Âm thanh",
  cinematographer: "Quay shot",
  editor: "Dựng",
  critic: "Kiểm định",
  publisher: "Phát hành",
};

// stepKey: khoá của bước trong Cài đặt → Model mặc định (data.js STEPS), dùng để lấy model, cách làm và màu.
// deps: "m:<mốc>" = chờ mốc đó khoá; còn lại là kind của task khác.
export const TASK_KINDS = [
  { kind: "brief", label: "Creative brief", phase: "develop", agent: "director", stepKey: "idea", deps: [] },
  { kind: "script", label: "Kịch bản", phase: "preprod", agent: "screenwriter", stepKey: "script", deps: ["m:brief_lock"] },
  { kind: "style", label: "Phong cách", phase: "preprod", agent: "scene", stepKey: "scene", deps: ["m:script_lock"] },
  { kind: "characters", label: "Nhân vật", phase: "preprod", agent: "character", stepKey: "character", deps: ["style"] },
  { kind: "scenes", label: "Bối cảnh", phase: "preprod", agent: "scene", stepKey: "scene", deps: ["style"] },
  { kind: "voice", label: "Lời đọc (VO)", phase: "preprod", agent: "audio", stepKey: "audio", deps: ["m:script_lock"] },
  { kind: "storyboard", label: "Storyboard", phase: "preprod", agent: "storyboard", stepKey: "storyboard", deps: ["m:design_lock", "voice"] },
  { kind: "animatic", label: "Animatic", phase: "preprod", agent: "editor", stepKey: "edit", deps: ["storyboard"] },
  { kind: "shots", label: "Quay shot", phase: "production", agent: "cinematographer", stepKey: "shots", deps: ["m:timing_lock"] },
  { kind: "edit", label: "Dựng", phase: "post", agent: "editor", stepKey: "edit", deps: ["m:shots_approved"] },
  { kind: "sound", label: "Nhạc, sfx, mix", phase: "post", agent: "audio", stepKey: "audio", deps: ["m:picture_lock"] },
  { kind: "subtitles", label: "Phụ đề", phase: "post", agent: "editor", stepKey: "edit", deps: ["m:picture_lock"] },
  { kind: "qc", label: "QC", phase: "post", agent: "critic", stepKey: "output", deps: ["sound", "subtitles"] },
  { kind: "renditions", label: "Bản xuất", phase: "release", agent: "editor", stepKey: "edit", deps: ["m:final_approval"] },
  { kind: "packaging", label: "Đóng gói", phase: "release", agent: "publisher", stepKey: "output", deps: ["m:final_approval"] },
  { kind: "publish", label: "Đăng bài", phase: "release", agent: "publisher", stepKey: "output", deps: ["m:publish_approval"] },
  { kind: "metrics", label: "Số liệu 7 ngày", phase: "release", agent: "publisher", stepKey: "output", deps: ["publish"] },
];

export const TASK_STATE = {
  todo: { label: "Chưa tới", badge: "draft" },
  running: { label: "Đang chạy", badge: "running" },
  done: { label: "Xong", badge: "approved" },
  returned: { label: "Bị trả lại", badge: "failed" },
  failed: { label: "Lỗi", badge: "failed" },
};

// Cách làm theo task: bước Dựng (animatic, edit, phụ đề, bản xuất) luôn là code
export const TASK_ENGINES = { characters: ["ai", "code"], scenes: ["ai", "code"], shots: ["ai", "code"] };
export const CODE_ONLY = ["animatic", "edit", "subtitles", "renditions"];
export const taskKind = (kind) => TASK_KINDS.find((t) => t.kind === kind);
export const milestone = (key) => MILESTONES.find((m) => m.key === key);
export const milestoneOfTask = (kind) => MILESTONES.find((m) => m.tasks.includes(kind));
export const phaseLabel = (key) => PHASES.find((p) => p.key === key)?.label ?? key;

export const projectCost = (p) =>
  p.tasks.reduce((s, t) => s + t.cost, 0) + (p.changes ?? []).filter((c) => c.state === "accepted").reduce((s, c) => s + c.estUsd, 0);
export const reservedCost = (p) => p.tasks.filter((t) => t.state === "running").reduce((s, t) => s + t.budget, 0);

export function projectStatus(p) {
  if (p.status === "cancelled") return "cancelled";
  if (MILESTONES.some((m) => p.milestones[m.key].state === "awaiting")) return "awaiting";
  if (p.tasks.every((t) => t.state === "done")) return "approved";
  if (p.tasks.some((t) => t.state === "running")) return "running";
  return "draft";
}

// Giai đoạn hiện tại = giai đoạn của mốc đầu tiên chưa khoá
export function currentPhase(p) {
  const m = MILESTONES.find((x) => p.milestones[x.key].state !== "locked");
  return m ? m.phase : "release";
}

export function phaseState(p, phase) {
  const ms = MILESTONES.filter((m) => m.phase === phase);
  const ts = p.tasks.filter((t) => taskKind(t.kind).phase === phase);
  if (ts.every((t) => t.state === "done") && ms.every((m) => p.milestones[m.key].state === "locked")) return "done";
  if (ms.some((m) => p.milestones[m.key].state === "awaiting")) return "awaiting";
  if (ts.some((t) => t.state !== "todo")) return "active";
  return "todo";
}

export const depsMet = (p, task) =>
  taskKind(task.kind).deps.every((d) =>
    d.startsWith("m:") ? p.milestones[d.slice(2)].state === "locked" : p.tasks.find((t) => t.kind === d)?.state === "done",
  );

// Ước tính chi phí giai đoạn kế tiếp, hiện trong hộp duyệt trước khi khoá
export function nextPhaseEstimate(p, msKey) {
  if (msKey === "timing_lock") return { label: `Sản xuất: ${p.shots.length} shot × 3 take`, usd: p.shots.length * 1.2 };
  if (msKey === "script_lock") return { label: "Thiết kế + lời đọc + storyboard", usd: 3.1 };
  if (msKey === "brief_lock") return { label: "Kịch bản (tối đa 3 phiên bản)", usd: 0.6 };
  if (msKey === "final_approval") return { label: "Bản xuất + đóng gói", usd: 0.5 };
  return null;
}

// ---------------- Dữ liệu mẫu ----------------

const SHOT_DESCS = [
  "Toàn cảnh chợ hoa lúc chiều, đèn lồng đung đưa",
  "Mèo cam bước vào khung, nhìn quanh tò mò",
  "Cận mặt mèo, đèn đỏ phản chiếu trong mắt",
  "Mèo nhảy lên quầy bánh chưng",
  "Góc thấp nhìn lên cổng chợ",
  "Mèo ôm cành đào chạy về nhà",
  "Mèo nằm dưới gốc mai, nắng xiên qua lá",
  "Kết cảnh: đèn lồng bật sáng",
  "Quầy bánh chưng, khói bay nhẹ",
];

export function makeShots(durationS, hue, state = "todo") {
  const count = Math.max(3, Math.round(durationS / 5.5));
  const base = durationS / count;
  return Array.from({ length: count }, (_, i) => {
    const h = (hue + i * 28) % 360;
    const done = state === "approved";
    return {
      no: String(i + 1).padStart(2, "0"),
      desc: SHOT_DESCS[i % SHOT_DESCS.length],
      durationS: Number((base + ((i % 3) - 1) * 0.6).toFixed(1)),
      hue: h,
      bg: `linear-gradient(180deg, hsl(${h} 40% 18%), hsl(${(h + 30) % 360} 70% 52%))`,
      tint: `hsl(${h} 45% 32%)`,
      state,
      takes: done ? [8, 7, 9].map((score, k) => ({ id: `t${k + 1}`, score, cost: 0.4 })) : [],
      selected: done ? 2 : null,
      flag: null,
    };
  });
}

export const defaultBrief = (title) => ({
  audience: "",
  goal: "",
  keyMessage: title,
  hook: "",
  cta: "",
  tone: "",
  mustAvoid: "Nhạc có bản quyền",
});

const DONE_COST = { brief: 0.05, script: 0.38, style: 0.3, characters: 0.96, scenes: 1.2, voice: 0.12, storyboard: 0.14, animatic: 0.02, shots: 9.6, edit: 0.3, sound: 0.25, subtitles: 0.04, qc: 0.1, renditions: 0.2, packaging: 0.06, publish: 0, metrics: 0.02 };
export const taskBudget = (kind) => Number(((DONE_COST[kind] ?? 0.1) * 1.4).toFixed(2));
export const taskDoneCost = (kind) => DONE_COST[kind] ?? 0.1;

const T = (kind, state = "todo", extra = {}) => ({
  id: kind, kind, state, attempts: state === "todo" ? 0 : 1, cost: state === "done" ? DONE_COST[kind] : 0, budget: taskBudget(kind),
  engine: CODE_ONLY.includes(kind) ? "code" : "ai", model: null, tool: null, ...extra,
});

// Tạo đủ task từ mẫu; `given` ghi đè trạng thái từng task
export const buildTasks = (given = {}, defaults = () => ({})) =>
  TASK_KINDS.map((k) => (given[k.kind] ? { ...T(k.kind), ...defaults(k), ...given[k.kind] } : { ...T(k.kind), ...defaults(k) }));

const ms = (given = {}) => Object.fromEntries(MILESTONES.map((m) => [m.key, { state: "open", lockedAt: null, by: null, critic: null, ...given[m.key] }]));
const locked = (by = "human") => ({ state: "locked", lockedAt: "09:00", by });
const D = (kind, model, extra = {}) => ({ state: "done", cost: DONE_COST[kind], attempts: 1, model, ...extra });

const dirMsg = (t, text) => ({ who: "director", t, text });
const meMsg = (t, text) => ({ who: "human", t, text });
const act = (t, agent, text) => ({ t, agent, text });

export const PROJECTS = [
  {
    id: "prj_0142", ideaId: "i4", title: "Mèo cam đi chợ Tết", status: "active",
    format: { ratio: "9:16", durationS: 45, platforms: ["TikTok", "Shorts"], languages: ["Tiếng Việt"] },
    budget: { capUsd: 20 },
    brief: { audience: "Người xem 18–30 thích thú cưng, mùa Tết", goal: "Tăng follow kênh", keyMessage: "Tết là về nhà", hook: "Mèo cam tự đi chợ Tết?", cta: "Follow để xem tập sau", tone: "ấm áp, hài nhẹ", mustAvoid: "Nhạc có bản quyền" },
    milestones: ms({ brief_lock: locked(), script_lock: locked(), design_lock: { ...locked("director"), critic: 8 }, timing_lock: { state: "awaiting", critic: 8 } }),
    tasks: buildTasks({
      brief: D("brief", "anthropic/claude-opus-5-5"),
      script: D("script", "anthropic/claude-sonnet-5-5", { attempts: 2, cost: 0.38 }),
      style: D("style", "fal/flux-pro"),
      characters: D("characters", "fal/flux-kontext", { attempts: 2 }),
      scenes: D("scenes", "fal/flux-kontext"),
      voice: D("voice", "elevenlabs/multilingual-v2"),
      storyboard: D("storyboard", "openai/gpt-5"),
      animatic: D("animatic", "anthropic/claude-sonnet-5-5", { tool: "remotion-k8s" }),
      shots: { model: "kling/v2-1" },
    }),
    shots: makeShots(45, 280),
    chat: [
      dirMsg("09:40", "Animatic v1 xong: 45,2 giây. Critic chấm 8/10, shot 06 hơi dài so với nhịp. Nếu bạn duyệt, mình giao 8 shot cho Quay shot bằng Kling, dự kiến khoảng $9.60."),
    ],
    changes: [],
    activity: [
      act("09:10", "director", 'Tạo project từ ý tưởng "Mèo cam đi chợ Tết", lập kế hoạch 17 task'),
      act("09:12", "director", "Bạn đã khoá Brief"),
      act("09:20", "screenwriter", "Kịch bản v2 xong; bạn đã khoá Kịch bản"),
      act("09:31", "critic", "Thiết kế: 8/10, Đạo diễn tự duyệt và khoá Thiết kế"),
      act("09:40", "editor", "Animatic v1 xong, chờ bạn duyệt"),
    ],
  },
  {
    id: "prj_0150", ideaId: null, title: "Mèo cam dạy bé đếm số", status: "active",
    format: { ratio: "9:16", durationS: 40, platforms: ["TikTok", "Shorts"], languages: ["Tiếng Việt"] },
    budget: { capUsd: 5 },
    brief: { audience: "Bé 3–6 tuổi và phụ huynh", goal: "Giáo dục", keyMessage: "Đếm từ 1 đến 10", hook: "Mèo cam đếm sai rồi!", cta: "Đếm cùng mèo nhé", tone: "vui, chậm, rõ", mustAvoid: "Chữ nhỏ, chớp sáng" },
    milestones: ms({ brief_lock: locked(), script_lock: locked(), design_lock: locked(), timing_lock: locked() }),
    tasks: buildTasks({
      brief: D("brief", "anthropic/claude-opus-5-5"),
      script: D("script", "anthropic/claude-sonnet-5-5"),
      style: D("style", "anthropic/claude-sonnet-5-5", { engine: "code" }),
      characters: D("characters", "anthropic/claude-sonnet-5-5", { engine: "code", tool: "remotion-k8s", cost: 0.34 }),
      scenes: D("scenes", "anthropic/claude-sonnet-5-5", { engine: "code", tool: "remotion-k8s", cost: 0.18 }),
      voice: D("voice", "elevenlabs/multilingual-v2"),
      storyboard: D("storyboard", "openai/gpt-5"),
      animatic: D("animatic", "anthropic/claude-sonnet-5-5", { tool: "remotion-k8s" }),
      shots: { state: "running", attempts: 1, cost: 0.4, engine: "code", tool: "remotion-k8s", model: "anthropic/claude-sonnet-5-5", progress: 48 },
    }),
    shots: makeShots(40, 30).map((s, i) => (i < 3 ? { ...s, state: "approved", takes: [{ id: "t1", score: 9, cost: 0.05 }], selected: 0 } : s)),
    chat: [dirMsg("10:41", "Đang render shot bằng Remotion: 3/7 shot đã qua Critic.")],
    changes: [],
    activity: [
      act("10:02", "director", "Tạo project thủ công, chế độ code cho Nhân vật, Bối cảnh, Quay shot"),
      act("10:20", "character", "Character.tsx đã được duyệt (4 tư thế × 3 biểu cảm)"),
      act("10:41", "cinematographer", "Bắt đầu render shot bằng Remotion"),
    ],
  },
  {
    id: "prj_0121", ideaId: "i3", title: "Lịch sử đồng hồ quả lắc", status: "active",
    format: { ratio: "16:9", durationS: 58, platforms: ["YouTube Shorts"], languages: ["Tiếng Việt", "English"] },
    budget: { capUsd: 15 },
    brief: { audience: "Người thích lịch sử, kiến thức", goal: "Tăng thời gian xem", keyMessage: "Con lắc đổi cách loài người đo thời gian", hook: "1 phát hiện trong nhà thờ đổi cả thế giới", cta: "Xem tập về đồng hồ nguyên tử", tone: "điềm tĩnh, tò mò", mustAvoid: "Sai niên đại" },
    milestones: ms({ brief_lock: locked(), script_lock: locked(), design_lock: locked(), timing_lock: locked(), shots_approved: locked("director"), picture_lock: locked("director"), final_approval: { state: "awaiting", critic: 9 } }),
    tasks: buildTasks({
      brief: D("brief", "anthropic/claude-opus-5-5"), script: D("script", "anthropic/claude-sonnet-5-5"), style: D("style", "fal/flux-pro"),
      characters: D("characters", "fal/flux-kontext"), scenes: D("scenes", "fal/flux-kontext"), voice: D("voice", "elevenlabs/multilingual-v2"),
      storyboard: D("storyboard", "openai/gpt-5"), animatic: D("animatic", "anthropic/claude-sonnet-5-5"), shots: D("shots", "kling/v2-1", { cost: 6.4 }),
      edit: D("edit", "anthropic/claude-sonnet-5-5"), sound: D("sound", "elevenlabs/multilingual-v2"), subtitles: D("subtitles", "anthropic/claude-sonnet-5-5"), qc: D("qc", "gemini/gemini-2.5-pro"),
    }),
    shots: makeShots(58, 200, "approved"),
    chat: [dirMsg("08:55", "QC đạt 11/12 mục. Mục còn lại: loudness -12,8 LUFS, mình đề xuất hạ về -14 trước khi xuất.")],
    changes: [],
    activity: [act("07:30", "director", 'Tạo project từ ý tưởng "Lịch sử đồng hồ quả lắc"'), act("08:55", "critic", "QC xong: 11/12 mục đạt")],
  },
];
