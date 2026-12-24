// pg-ai (docs/trien-khai/03-ai/du-lieu-api.md). Phần A–E.
import type { Autonomy, Brief, MilestoneKey } from "@studio/contracts";
import { boolean, doublePrecision, integer, jsonb, pgTable, primaryKey, real, serial, text, timestamp, vector } from "drizzle-orm/pg-core";
export { outbox, inbox } from "@studio/common";

const ts = (n: string) => timestamp(n, { withTimezone: true });

// ---------- A. Provider ----------
export const providers = pgTable("providers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull(), // openai, anthropic, gemini, elevenlabs, fal, …
  baseUrl: text("base_url"),
  /** Chỉ 4 ký tự cuối để hiển thị; key thật nằm trong Secret của LiteLLM */
  keyHint: text("key_hint"),
  secretRef: text("secret_ref").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  status: text("status").$type<"ok" | "error" | "unknown">().notNull().default("unknown"),
  lastError: text("last_error"),
  spendLimitUsd: doublePrecision("spend_limit_usd"),
});

export const models = pgTable("models", {
  id: text("id").primaryKey(), // ví dụ anthropic/claude-sonnet-5-5
  providerId: text("provider_id").notNull().references(() => providers.id),
  name: text("name").notNull(),
  cap: text("cap").$type<"text" | "image" | "video" | "voice">().notNull(),
  priceIn: doublePrecision("price_in"),
  priceOut: doublePrecision("price_out"),
  enabled: boolean("enabled").notNull().default(true),
});

export const stepDefaults = pgTable("step_defaults", {
  step: text("step").primaryKey(), // TaskKind
  engine: text("engine").$type<"ai" | "code">().notNull().default("ai"),
  model: text("model"),
  fallback: text("fallback"),
  tool: text("tool"),
});

// ---------- B. Orchestration ----------
export const productions = pgTable("productions", {
  projectId: text("project_id").primaryKey(),
  title: text("title").notNull(),
  brief: jsonb("brief").$type<Brief>().notNull(),
  format: jsonb("format").notNull(),
  budgetUsd: doublePrecision("budget_usd").notNull(),
  autonomy: jsonb("autonomy").$type<Partial<Record<MilestoneKey, Autonomy>>>().notNull(),
  milestones: jsonb("milestones").$type<Partial<Record<MilestoneKey, "open" | "awaiting" | "locked">>>().notNull().default({}),
  state: text("state").$type<"running" | "waiting" | "done" | "cancelled" | "failed">().notNull().default("running"),
  /** Bộ đếm version cho sự kiện phát ra theo project */
  eventSeq: integer("event_seq").notNull().default(0),
  createdAt: ts("created_at").defaultNow().notNull(),
});

export const tasks = pgTable("tasks", {
  projectId: text("project_id").notNull(),
  kind: text("kind").notNull(),
  assignee: text("assignee").notNull(),
  state: text("state").$type<"todo" | "running" | "done" | "returned" | "failed">().notNull().default("todo"),
  attempts: integer("attempts").notNull().default(0),
  budgetUsd: doublePrecision("budget_usd"),
  costUsd: doublePrecision("cost_usd").notNull().default(0),
  engine: text("engine").$type<"ai" | "code">().notNull(),
  model: text("model"),
  tool: text("tool"),
  dependsOn: text("depends_on").array().notNull().default([]),
  brief: text("brief"),
  report: text("report"),
}, (t) => [primaryKey({ columns: [t.projectId, t.kind] })]);

export const artifacts = pgTable("artifacts", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  taskKind: text("task_kind").notNull(),
  kind: text("kind").notNull(),
  version: integer("version").notNull(),
  s3Key: text("s3_key"),
  content: jsonb("content"),
  status: text("status").$type<"draft" | "accepted" | "rejected">().notNull().default("draft"),
  criticScore: real("critic_score"),
  createdAt: ts("created_at").defaultNow().notNull(),
});

export const reviews = pgTable("reviews", {
  id: serial("id").primaryKey(),
  artifactId: text("artifact_id").notNull(),
  reviewer: text("reviewer").notNull(),
  score: real("score").notNull(),
  notes: text("notes"),
  at: ts("at").defaultNow().notNull(),
});

export const messages = pgTable("messages", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  author: text("author").$type<"human" | "director">().notNull(),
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

export const agentJobs = pgTable("agent_jobs", {
  jobId: text("job_id").primaryKey(),
  agent: text("agent").notNull(),
  replyTo: text("reply_to").notNull(),
  input: jsonb("input").notNull(),
  output: jsonb("output"),
  state: text("state").$type<"queued" | "running" | "done" | "failed">().notNull().default("queued"),
  costUsd: doublePrecision("cost_usd").notNull().default(0),
  error: text("error"),
  createdAt: ts("created_at").defaultNow().notNull(),
});

/** Bản ghi đã nạp từ agents/*.yaml (nguồn thật là file trong git). */
export const agents = pgTable("agents", {
  id: text("id").primaryKey(),
  model: text("model").notNull(),
  tools: text("tools").array().notNull().default([]),
  limits: jsonb("limits").notNull().default({}),
  promptVersion: text("prompt_version").notNull(),
});

export const prompts = pgTable("prompts", {
  agent: text("agent").notNull(),
  version: text("version").notNull(),
  content: text("content").notNull(),
}, (t) => [primaryKey({ columns: [t.agent, t.version] })]);

// ---------- C. Công cụ vẽ ----------
export const renderTools = pgTable("render_tools", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull(), // remotion, ffmpeg, comfyui…
  runtime: text("runtime").$type<"k8s-job" | "http">().notNull(),
  endpoint: text("endpoint"),
  image: text("image"),
  concurrency: integer("concurrency").notNull().default(2),
  cpu: text("cpu").notNull().default("2"),
  memory: text("memory").notNull().default("4Gi"),
  gpu: integer("gpu").notNull().default(0),
  timeoutS: integer("timeout_s").notNull().default(900),
  allowedImports: text("allowed_imports").array().notNull().default([]),
  enabled: boolean("enabled").notNull().default(true),
  status: text("status").notNull().default("unknown"),
});

export const renderJobs = pgTable("render_jobs", {
  id: text("id").primaryKey(),
  toolId: text("tool_id"),
  projectId: text("project_id").notNull(),
  taskKind: text("task_kind").notNull(),
  workflowId: text("workflow_id").notNull(),
  kind: text("kind").notNull(),
  state: text("state").$type<"queued" | "running" | "done" | "failed" | "typecheck_error">().notNull().default("queued"),
  input: jsonb("input").notNull(),
  output: jsonb("output"),
  attempts: integer("attempts").notNull().default(0),
  cpuS: doublePrecision("cpu_s"),
  gpuS: doublePrecision("gpu_s"),
  error: text("error"),
  createdAt: ts("created_at").defaultNow().notNull(),
});

export const renderLogs = pgTable("render_logs", {
  id: serial("id").primaryKey(),
  jobId: text("job_id").notNull(),
  line: text("line").notNull(),
  at: ts("at").defaultNow().notNull(),
});

// ---------- D. Bộ nhớ ----------
export const lessons = pgTable("lessons", {
  id: text("id").primaryKey(),
  topic: text("topic").notNull(),
  text: text("text").notNull(),
  source: text("source").notNull(),
  tags: text("tags").array().notNull().default([]),
  embedding: vector("embedding", { dimensions: 1536 }),
  createdAt: ts("created_at").defaultNow().notNull(),
});

export const metricsSeen = pgTable("metrics_seen", {
  projectId: text("project_id").notNull(),
  postId: text("post_id").notNull(),
  at: text("at").notNull(),
  data: jsonb("data").notNull(),
}, (t) => [primaryKey({ columns: [t.postId, t.at] })]);

export const preferences = pgTable("preferences", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(), // IdeaRejected, MilestoneReturned…
  text: text("text").notNull(),
  at: ts("at").defaultNow().notNull(),
});

// ---------- E. Chi phí ----------
export const costEntries = pgTable("cost_entries", {
  id: serial("id").primaryKey(),
  virtualKey: text("virtual_key").notNull(), // production:{project_id} | job:{job_id}
  module: text("module").notNull(),
  projectId: text("project_id"),
  agent: text("agent"),
  taskKind: text("task_kind"),
  provider: text("provider"),
  usd: doublePrecision("usd").notNull(),
  at: ts("at").defaultNow().notNull(),
});

export const budgets = pgTable("budgets", {
  month: text("month").primaryKey(), // 2026-12
  capUsd: doublePrecision("cap_usd").notNull(),
});
