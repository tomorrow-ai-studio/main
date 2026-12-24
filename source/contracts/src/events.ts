// Schema các sự kiện giữa module (docs/trien-khai/README.md mục 5).
// Tên đầy đủ có phiên bản: "<Tên>.v<n>". Thay đổi phá ngược phải tạo phiên bản mới.
import { z } from "zod";
import { MILESTONE_KEYS, TASK_KINDS } from "./vocabulary";

const id = z.string().min(1);
const usd = z.number().nonnegative();
const taskKind = z.enum(TASK_KINDS);
const milestoneKey = z.enum(MILESTONE_KEYS);
const autonomy = z.enum(["human", "director", "auto"]);
const engine = z.enum(["ai", "code"]);

export const Format = z.object({
  ratio: z.enum(["9:16", "16:9", "1:1"]),
  durationS: z.number().positive(),
  platforms: z.array(z.string()),
  languages: z.array(z.string()),
});

export const Brief = z.object({
  audience: z.string().default(""),
  goal: z.string().default(""),
  keyMessage: z.string().default(""),
  hook: z.string().default(""),
  cta: z.string().default(""),
  tone: z.string().default(""),
  mustAvoid: z.string().default(""),
});
export type Brief = z.infer<typeof Brief>;

// ---------------- AgentJob ----------------
export const AgentJobRequested = z.object({
  jobId: id,
  agent: z.string(),
  replyTo: z.enum(["ideas", "projects"]),
  input: z.unknown(),
  budgetUsd: usd,
  deadline: z.string().datetime().optional(),
  correlation: z.record(z.string()).optional(),
});
export const AgentJobCompleted = z.object({ jobId: id, agent: z.string(), replyTo: z.enum(["ideas", "projects"]), output: z.unknown(), costUsd: usd, runUrl: z.string() });
export const AgentJobFailed = z.object({ jobId: id, agent: z.string(), replyTo: z.enum(["ideas", "projects"]), error: z.string(), costUsd: usd });

// ---------------- Ý tưởng ----------------
const IdeaRef = z.object({ url: z.string(), title: z.string().optional(), views: z.number().optional() });
export const IdeaApproved = z.object({
  ideaId: id,
  title: z.string(),
  platform: z.string(),
  tags: z.array(z.string()),
  note: z.string().default(""),
  score: z.number().nullable(),
  refs: z.array(IdeaRef).max(3),
});
export const IdeaRejected = z.object({ ideaId: id, title: z.string(), reason: z.string() });
export const ProjectLinked = z.object({ ideaId: id, projectId: id });

// ---------------- Sản xuất ----------------
export const ProductionStarted = z.object({
  projectId: id,
  title: z.string(),
  brief: Brief,
  format: Format,
  budgetCapUsd: usd,
  autonomy: z.record(milestoneKey, autonomy).default({}),
  engines: z.record(z.string(), engine).default({}),
});

const PlanTask = z.object({
  kind: taskKind,
  assignee: z.string(),
  state: z.enum(["todo", "running", "done", "returned", "failed"]),
  attempts: z.number().int(),
  engine,
  model: z.string().nullable(),
  costUsd: usd,
});
export const PlanUpdated = z.object({ projectId: id, tasks: z.array(PlanTask) });
export const TaskUpdated = z.object({ projectId: id, task: PlanTask });

export const ArtifactPublished = z.object({
  projectId: id,
  artifactId: id,
  taskKind,
  kind: z.string(),
  version: z.number().int(),
  mediaPath: z.string().nullable(),
  criticScore: z.number().nullable(),
  meta: z.record(z.unknown()).default({}),
});

export const MilestoneReady = z.object({ projectId: id, milestone: milestoneKey, criticScore: z.number().nullable(), estimateNextUsd: usd.nullable() });
export const MilestoneAutoLocked = z.object({ projectId: id, milestone: milestoneKey, criticScore: z.number().nullable() });
export const MilestoneApproved = z.object({ projectId: id, milestone: milestoneKey, by: z.string(), editedContent: z.string().optional() });
export const MilestoneReturned = z.object({ projectId: id, milestone: milestoneKey, by: z.string(), feedback: z.string() });

export const HumanMessagePosted = z.object({ projectId: id, messageId: id, by: z.string(), text: z.string() });
export const DirectorMessagePosted = z.object({ projectId: id, messageId: id, text: z.string() });

export const ChangeRequestProposed = z.object({
  projectId: id,
  changeId: id,
  text: z.string(),
  affects: z.array(z.string()),
  estUsd: usd,
  reopens: z.array(milestoneKey),
});
export const ChangeRequestDecided = z.object({ projectId: id, changeId: id, accept: z.boolean(), by: z.string() });

export const ProductionCommand = z.discriminatedUnion("command", [
  z.object({ projectId: id, command: z.literal("select_take"), shotNo: z.string(), take: z.number().int() }),
  z.object({ projectId: id, command: z.literal("redo_shot"), shotNo: z.string(), feedback: z.string() }),
  z.object({ projectId: id, command: z.literal("set_task"), task: taskKind, engine: engine.optional(), model: z.string().optional(), tool: z.string().optional() }),
  z.object({ projectId: id, command: z.literal("cancel") }),
]);

export const ProductionCompleted = z.object({
  projectId: id,
  renditions: z.array(z.object({ ratio: z.string(), language: z.string(), downloadUrl: z.string() })),
});

export const MetricsCollected = z.object({
  projectId: id,
  postId: id,
  platform: z.string(),
  at: z.enum(["24h", "7d"]),
  views: z.number(),
  watchTimeS: z.number().optional(),
  retention: z.number().optional(),
  likes: z.number().optional(),
  comments: z.number().optional(),
  shares: z.number().optional(),
});

export const CostRecorded = z.object({ module: z.enum(["ideas", "projects", "ai"]), projectId: z.string().nullable(), agent: z.string().nullable(), usd, periodStart: z.string(), periodEnd: z.string() });

export const ModelCatalogChanged = z.object({
  models: z.array(z.object({ id: z.string(), name: z.string(), cap: z.enum(["text", "image", "video", "voice"]), provider: z.string() })),
  defaults: z.record(z.string(), z.object({ engine, model: z.string().nullable(), fallback: z.string().nullable() })),
});

/** Bảng tra: tên sự kiện có phiên bản → schema payload. */
export const EVENT_SCHEMAS = {
  "AgentJobRequested.v1": AgentJobRequested,
  "AgentJobCompleted.v1": AgentJobCompleted,
  "AgentJobFailed.v1": AgentJobFailed,
  "IdeaApproved.v1": IdeaApproved,
  "IdeaRejected.v1": IdeaRejected,
  "ProjectLinked.v1": ProjectLinked,
  "ProductionStarted.v1": ProductionStarted,
  "PlanUpdated.v1": PlanUpdated,
  "TaskUpdated.v1": TaskUpdated,
  "ArtifactPublished.v1": ArtifactPublished,
  "MilestoneReady.v1": MilestoneReady,
  "MilestoneAutoLocked.v1": MilestoneAutoLocked,
  "MilestoneApproved.v1": MilestoneApproved,
  "MilestoneReturned.v1": MilestoneReturned,
  "HumanMessagePosted.v1": HumanMessagePosted,
  "DirectorMessagePosted.v1": DirectorMessagePosted,
  "ChangeRequestProposed.v1": ChangeRequestProposed,
  "ChangeRequestDecided.v1": ChangeRequestDecided,
  "ProductionCommand.v1": ProductionCommand,
  "ProductionCompleted.v1": ProductionCompleted,
  "MetricsCollected.v1": MetricsCollected,
  "CostRecorded.v1": CostRecorded,
  "ModelCatalogChanged.v1": ModelCatalogChanged,
} as const;

export type EventType = keyof typeof EVENT_SCHEMAS;
export type EventData<T extends EventType> = z.infer<(typeof EVENT_SCHEMAS)[T]>;

/** Module được phép phát từng sự kiện; bus từ chối phát sai chủ. */
export const EVENT_OWNERS: Record<EventType, readonly ("ideas" | "projects" | "ai")[]> = {
  "AgentJobRequested.v1": ["ideas", "projects"],
  "AgentJobCompleted.v1": ["ai"],
  "AgentJobFailed.v1": ["ai"],
  "IdeaApproved.v1": ["ideas"],
  "IdeaRejected.v1": ["ideas"],
  "ProjectLinked.v1": ["projects"],
  "ProductionStarted.v1": ["projects"],
  "PlanUpdated.v1": ["ai"],
  "TaskUpdated.v1": ["ai"],
  "ArtifactPublished.v1": ["ai"],
  "MilestoneReady.v1": ["ai"],
  "MilestoneAutoLocked.v1": ["ai"],
  "MilestoneApproved.v1": ["projects"],
  "MilestoneReturned.v1": ["projects"],
  "HumanMessagePosted.v1": ["projects"],
  "DirectorMessagePosted.v1": ["ai"],
  "ChangeRequestProposed.v1": ["ai"],
  "ChangeRequestDecided.v1": ["projects"],
  "ProductionCommand.v1": ["projects"],
  "ProductionCompleted.v1": ["ai"],
  "MetricsCollected.v1": ["projects"],
  "CostRecorded.v1": ["ai"],
  "ModelCatalogChanged.v1": ["ai"],
};

export function parseEventData<T extends EventType>(type: T, data: unknown): EventData<T> {
  return EVENT_SCHEMAS[type].parse(data) as EventData<T>;
}
