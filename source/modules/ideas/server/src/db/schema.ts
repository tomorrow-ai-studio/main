// pg-ideas (docs/trien-khai/01-y-tuong/du-lieu-api.md)
import { boolean, doublePrecision, integer, jsonb, pgEnum, pgTable, real, text, timestamp, vector, serial } from "drizzle-orm/pg-core";
export { outbox, inbox } from "@studio/common";

export const ideaStatus = pgEnum("idea_status", ["pending", "approved", "rejected", "expired"]);
export const scanTrigger = pgEnum("scan_trigger", ["schedule", "manual"]);
export const scanState = pgEnum("scan_state", ["fetching", "scoring", "done", "failed"]);

export const ideas = pgTable("ideas", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  platform: text("platform").notNull(),
  source: text("source").notNull().default("manual"),
  status: ideaStatus("status").notNull().default("pending"),
  score: real("score"),
  scoreReason: text("score_reason"),
  tags: text("tags").array().notNull().default([]),
  note: text("note").notNull().default(""),
  manual: boolean("manual").notNull().default(false),
  foundAt: timestamp("found_at", { withTimezone: true }).defaultNow().notNull(),
  scanId: text("scan_id"),
  projectId: text("project_id"),
  rejectReason: text("reject_reason"),
  embedding: vector("embedding", { dimensions: 1536 }),
});

export const ideaRefs = pgTable("idea_refs", {
  id: serial("id").primaryKey(),
  ideaId: text("idea_id").notNull().references(() => ideas.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  title: text("title"),
  views: integer("views"),
  growthPct: doublePrecision("growth_pct"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
});

export const scans = pgTable("scans", {
  id: text("id").primaryKey(),
  trigger: scanTrigger("trigger").notNull(),
  state: scanState("state").notNull().default("fetching"),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  rawCount: integer("raw_count").notNull().default(0),
  added: integer("added").notNull().default(0),
  agentJobId: text("agent_job_id"),
  error: text("error"),
});

/** Một dòng duy nhất (id = 1). */
export const scanConfig = pgTable("scan_config", {
  id: integer("id").primaryKey().default(1),
  enabled: boolean("enabled").notNull().default(true),
  frequency: text("frequency").$type<"daily" | "twice" | "weekly" | "manual">().notNull().default("daily"),
  time: text("time").notNull().default("06:00"),
  weekday: integer("weekday").notNull().default(1),
  platforms: text("platforms").array().notNull().default(["YouTube", "TikTok"]),
  tiktokMode: text("tiktok_mode").$type<"manual" | "third_party">().notNull().default("manual"),
  minScore: integer("min_score").notNull().default(60),
  maxPerScan: integer("max_per_scan").notNull().default(10),
  expireDays: integer("expire_days").notNull().default(14),
  extra: jsonb("extra").notNull().default({}),
});

export const niches = pgTable("niches", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  keywords: text("keywords").array().notNull().default([]),
  enabled: boolean("enabled").notNull().default(true),
});
