// pg-projects (docs/trien-khai/02-project/du-lieu-api.md)
import type { Autonomy, MilestoneKey } from "@studio/contracts";
import { boolean, doublePrecision, integer, jsonb, pgEnum, pgTable, primaryKey, real, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
export { outbox, inbox } from "@studio/common";

const ts = (n: string) => timestamp(n, { withTimezone: true });

export const projectStatus = pgEnum("project_status", ["queued", "producing", "releasing", "done", "cancelled"]);
export const milestoneState = pgEnum("milestone_state", ["open", "awaiting", "locked"]);

// ---------- Dữ liệu gốc ----------
export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  ideaId: text("idea_id").unique(),
  ideaSnapshot: jsonb("idea_snapshot"),
  format: jsonb("format").$type<{ ratio: "9:16" | "16:9" | "1:1"; durationS: number; platforms: string[]; languages: string[] }>().notNull(),
  budgetCap: doublePrecision("budget_cap").notNull(),
  autonomy: jsonb("autonomy").$type<Partial<Record<MilestoneKey, Autonomy>>>().notNull().default({}),
  engines: jsonb("engines").$type<Record<string, "ai" | "code">>().notNull().default({}),
  status: projectStatus("status").notNull().default("queued"),
  createdAt: ts("created_at").defaultNow().notNull(),
  startedAt: ts("started_at"),
});

export const briefs = pgTable("briefs", {
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  audience: text("audience").notNull().default(""),
  goal: text("goal").notNull().default(""),
  keyMessage: text("key_message").notNull().default(""),
  hook: text("hook").notNull().default(""),
  cta: text("cta").notNull().default(""),
  tone: text("tone").notNull().default(""),
  mustAvoid: text("must_avoid").notNull().default(""),
  locked: boolean("locked").notNull().default(false),
}, (t) => [primaryKey({ columns: [t.projectId, t.version] })]);

export const milestones = pgTable("milestones", {
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  key: text("key").$type<MilestoneKey>().notNull(),
  state: milestoneState("state").notNull().default("open"),
  decidedBy: text("decided_by").$type<"human" | "director">(),
  decidedAt: ts("decided_at"),
  criticScore: real("critic_score"),
  estimateNextUsd: doublePrecision("estimate_next_usd"),
}, (t) => [primaryKey({ columns: [t.projectId, t.key] })]);

export const decisions = pgTable("decisions", {
  id: serial("id").primaryKey(),
  projectId: text("project_id").notNull(),
  milestoneKey: text("milestone_key"),
  changeId: text("change_id"),
  action: text("action").$type<"approve" | "return" | "edit_approve" | "accept" | "reject">().notNull(),
  feedback: text("feedback"),
  byUser: text("by_user").notNull(),
  at: ts("at").defaultNow().notNull(),
});

export const releases = pgTable("releases", {
  projectId: text("project_id").primaryKey(),
  renditions: jsonb("renditions").$type<{ ratio: string; language: string; s3Key: string }[]>().notNull().default([]),
  state: text("state").$type<"copying" | "packaging" | "ready" | "published">().notNull().default("copying"),
});

export const packages = pgTable("packages", {
  projectId: text("project_id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  hashtags: text("hashtags").array().notNull().default([]),
  thumbnailKey: text("thumbnail_key"),
  hookVariants: text("hook_variants").array().notNull().default([]),
  approvedBy: text("approved_by"),
});

/** App OAuth của nền tảng, cấu hình trên UI (Cài đặt → Tài khoản đăng bài). Secret mã hoá AES-GCM. */
export const platformApps = pgTable("platform_apps", {
  platform: text("platform").$type<"youtube" | "tiktok">().primaryKey(),
  clientId: text("client_id").notNull(),
  clientSecretEnc: text("client_secret_enc"),
  enabled: boolean("enabled").notNull().default(true),
  updatedAt: ts("updated_at").defaultNow().notNull(),
});

export const oauthStates = pgTable("oauth_states", {
  state: text("state").primaryKey(),
  platform: text("platform").notNull(),
  byUser: text("by_user").notNull(),
  createdAt: ts("created_at").defaultNow().notNull(),
});

export const accounts = pgTable("accounts", {
  id: text("id").primaryKey(),
  platform: text("platform").$type<"youtube" | "tiktok">().notNull(),
  /** channel id (YouTube) / open_id (TikTok) */
  externalId: text("external_id").notNull(),
  channelName: text("channel_name").notNull(),
  /** Mã hoá AES-GCM bằng ACCOUNTS_KEY; không bao giờ trả ra API */
  accessTokenEnc: text("access_token_enc"),
  refreshTokenEnc: text("refresh_token_enc"),
  expiresAt: ts("expires_at"),
  scopes: text("scopes").array().notNull().default([]),
  connectedBy: text("connected_by"),
  connectedAt: ts("connected_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("accounts_platform_external").on(t.platform, t.externalId)]);

export const posts = pgTable("posts", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  platform: text("platform").notNull(),
  accountId: text("account_id").notNull(),
  externalId: text("external_id"),
  url: text("url"),
  scheduledAt: ts("scheduled_at"),
  publishedAt: ts("published_at"),
});

export const metrics = pgTable("metrics", {
  postId: text("post_id").notNull(),
  at: text("at").$type<"24h" | "7d">().notNull(),
  views: integer("views").notNull(),
  watchTime: doublePrecision("watch_time"),
  retention: real("retention"),
  likes: integer("likes"),
  comments: integer("comments"),
  shares: integer("shares"),
}, (t) => [primaryKey({ columns: [t.postId, t.at] })]);

// ---------- Bản sao từ AI (dựng lại được từ sự kiện) ----------
/** Phiên bản sự kiện đã áp dụng theo (project, luồng): bỏ qua sự kiện cũ hơn. */
export const projectionVersions = pgTable("projection_versions", {
  projectId: text("project_id").notNull(),
  stream: text("stream").notNull(),
  version: integer("version").notNull(),
}, (t) => [primaryKey({ columns: [t.projectId, t.stream] })]);

export const planTasks = pgTable("plan_tasks", {
  projectId: text("project_id").notNull(),
  kind: text("kind").notNull(),
  assignee: text("assignee").notNull(),
  state: text("state").notNull(),
  attempts: integer("attempts").notNull().default(0),
  engine: text("engine").notNull(),
  model: text("model"),
  costUsd: doublePrecision("cost_usd").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.projectId, t.kind] })]);

export const artifactsView = pgTable("artifacts_view", {
  artifactId: text("artifact_id").primaryKey(),
  projectId: text("project_id").notNull(),
  taskKind: text("task_kind").notNull(),
  kind: text("kind").notNull(),
  version: integer("version").notNull(),
  mediaPath: text("media_path"),
  criticScore: real("critic_score"),
  meta: jsonb("meta").notNull().default({}),
});

export const shotsView = pgTable("shots_view", {
  projectId: text("project_id").notNull(),
  shotNo: text("shot_no").notNull(),
  durationS: real("duration_s"),
  takes: jsonb("takes").$type<{ take: number; artifactId: string; mediaPath: string | null }[]>().notNull().default([]),
  selectedTake: integer("selected_take"),
}, (t) => [primaryKey({ columns: [t.projectId, t.shotNo] })]);

export const messages = pgTable("messages", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  author: text("author").$type<"human" | "director">().notNull(),
  byUser: text("by_user"),
  text: text("text").notNull(),
  at: ts("at").defaultNow().notNull(),
});

export const changeRequests = pgTable("change_requests", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  text: text("text").notNull(),
  affects: text("affects").array().notNull().default([]),
  estUsd: doublePrecision("est_usd").notNull(),
  reopens: text("reopens").array().notNull().default([]),
  decision: text("decision").$type<"accept" | "reject">(),
});

export const costEntries = pgTable("cost_entries", {
  id: serial("id").primaryKey(),
  projectId: text("project_id"),
  agent: text("agent"),
  usd: doublePrecision("usd").notNull(),
  periodStart: ts("period_start").notNull(),
  periodEnd: ts("period_end").notNull(),
});

export const modelCatalog = pgTable("model_catalog", {
  id: integer("id").primaryKey().default(1),
  catalog: jsonb("catalog").notNull(),
  updatedAt: ts("updated_at").defaultNow().notNull(),
});
