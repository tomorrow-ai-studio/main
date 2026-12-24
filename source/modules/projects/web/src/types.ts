// Kiểu dữ liệu theo API /projects/api (modules/projects/server/src/routes.ts).
import type { MilestoneKey } from "./vocab";

export interface Format { ratio: "9:16" | "16:9" | "1:1"; durationS: number; platforms: string[]; languages: string[] }
export interface Project {
  id: string; slug: string; title: string; ideaId: string | null; format: Format; budgetCap: number;
  autonomy: Partial<Record<MilestoneKey, "human" | "director" | "auto">>; status: "queued" | "producing" | "releasing" | "done" | "cancelled";
  createdAt: string; startedAt: string | null;
}
export interface Brief { audience: string; goal: string; keyMessage: string; hook: string; cta: string; tone: string; mustAvoid: string; version?: number; locked?: boolean }
export interface Milestone { key: MilestoneKey; state: "open" | "awaiting" | "locked"; decidedBy: "human" | "director" | null; decidedAt: string | null; criticScore: number | null; estimateNextUsd: number | null }
export interface PlanTask { kind: string; assignee: string; state: string; attempts: number; engine: "ai" | "code"; model: string | null; costUsd: number }
export interface Artifact { artifactId: string; taskKind: string; kind: string; version: number; mediaPath: string | null; criticScore: number | null; meta: Record<string, unknown> }
export interface Take { take: number; artifactId: string; mediaPath: string | null }
export interface Shot { shotNo: string; durationS: number | null; takes: Take[]; selectedTake: number | null }
export interface Message { id: string; author: "human" | "director"; byUser: string | null; text: string; at: string }
export interface Change { id: string; text: string; affects: string[]; estUsd: number; reopens: string[]; decision: "accept" | "reject" | null }

export interface Detail {
  project: Project; brief: Brief | undefined; milestones: Milestone[]; tasks: PlanTask[]; artifacts: Artifact[];
  shots: Shot[]; messages: Message[]; changes: Change[]; spentUsd: number;
}

export interface Package { title: string; description: string; hashtags: string[]; hookVariants: string[]; thumbnailKey?: string | null; approvedBy?: string | null }
export interface Post { id: string; platform: string; accountId: string; externalId: string | null; url: string | null; scheduledAt: string | null; publishedAt: string | null }
export interface MetricRow { postId: string; at: "24h" | "7d"; views: number; watchTime: number | null; retention: number | null; likes: number | null; comments: number | null; shares: number | null }
export interface Release {
  release: { renditions: { ratio: string; language: string; s3Key: string; url?: string }[]; state: string } | null;
  package: Package | null; posts: Post[]; metrics: MetricRow[];
}

export interface PlatformCfg { platform: "youtube" | "tiktok"; clientId: string; hasSecret: boolean; redirectUri: string; enabled: boolean }
export interface Account { id: string; platform: string; channelName: string; scopes: string[]; connectedAt?: string | null; expiresAt?: string | null }
