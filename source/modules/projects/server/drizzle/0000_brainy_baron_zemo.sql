CREATE TYPE "public"."milestone_state" AS ENUM('open', 'awaiting', 'locked');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('queued', 'producing', 'releasing', 'done', 'cancelled');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"platform" text NOT NULL,
	"external_id" text NOT NULL,
	"channel_name" text NOT NULL,
	"access_token_enc" text,
	"refresh_token_enc" text,
	"expires_at" timestamp with time zone,
	"scopes" text[] DEFAULT '{}' NOT NULL,
	"connected_by" text,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "artifacts_view" (
	"artifact_id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"task_kind" text NOT NULL,
	"kind" text NOT NULL,
	"version" integer NOT NULL,
	"media_path" text,
	"critic_score" real,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "briefs" (
	"project_id" text NOT NULL,
	"version" integer NOT NULL,
	"audience" text DEFAULT '' NOT NULL,
	"goal" text DEFAULT '' NOT NULL,
	"key_message" text DEFAULT '' NOT NULL,
	"hook" text DEFAULT '' NOT NULL,
	"cta" text DEFAULT '' NOT NULL,
	"tone" text DEFAULT '' NOT NULL,
	"must_avoid" text DEFAULT '' NOT NULL,
	"locked" boolean DEFAULT false NOT NULL,
	CONSTRAINT "briefs_project_id_version_pk" PRIMARY KEY("project_id","version")
);
--> statement-breakpoint
CREATE TABLE "change_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"text" text NOT NULL,
	"affects" text[] DEFAULT '{}' NOT NULL,
	"est_usd" double precision NOT NULL,
	"reopens" text[] DEFAULT '{}' NOT NULL,
	"decision" text
);
--> statement-breakpoint
CREATE TABLE "cost_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" text,
	"agent" text,
	"usd" double precision NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "decisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"milestone_key" text,
	"change_id" text,
	"action" text NOT NULL,
	"feedback" text,
	"by_user" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inbox" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"author" text NOT NULL,
	"by_user" text,
	"text" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "metrics" (
	"post_id" text NOT NULL,
	"at" text NOT NULL,
	"views" integer NOT NULL,
	"watch_time" double precision,
	"retention" real,
	"likes" integer,
	"comments" integer,
	"shares" integer,
	CONSTRAINT "metrics_post_id_at_pk" PRIMARY KEY("post_id","at")
);
--> statement-breakpoint
CREATE TABLE "milestones" (
	"project_id" text NOT NULL,
	"key" text NOT NULL,
	"state" "milestone_state" DEFAULT 'open' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"critic_score" real,
	"estimate_next_usd" double precision,
	CONSTRAINT "milestones_project_id_key_pk" PRIMARY KEY("project_id","key")
);
--> statement-breakpoint
CREATE TABLE "model_catalog" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"catalog" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oauth_states" (
	"state" text PRIMARY KEY NOT NULL,
	"platform" text NOT NULL,
	"by_user" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outbox" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"event" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text
);
--> statement-breakpoint
CREATE TABLE "packages" (
	"project_id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"hashtags" text[] DEFAULT '{}' NOT NULL,
	"thumbnail_key" text,
	"hook_variants" text[] DEFAULT '{}' NOT NULL,
	"approved_by" text
);
--> statement-breakpoint
CREATE TABLE "plan_tasks" (
	"project_id" text NOT NULL,
	"kind" text NOT NULL,
	"assignee" text NOT NULL,
	"state" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"engine" text NOT NULL,
	"model" text,
	"cost_usd" double precision DEFAULT 0 NOT NULL,
	CONSTRAINT "plan_tasks_project_id_kind_pk" PRIMARY KEY("project_id","kind")
);
--> statement-breakpoint
CREATE TABLE "platform_apps" (
	"platform" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"client_secret_enc" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "posts" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"platform" text NOT NULL,
	"account_id" text NOT NULL,
	"external_id" text,
	"url" text,
	"scheduled_at" timestamp with time zone,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "projection_versions" (
	"project_id" text NOT NULL,
	"stream" text NOT NULL,
	"version" integer NOT NULL,
	CONSTRAINT "projection_versions_project_id_stream_pk" PRIMARY KEY("project_id","stream")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"idea_id" text,
	"idea_snapshot" jsonb,
	"format" jsonb NOT NULL,
	"budget_cap" double precision NOT NULL,
	"autonomy" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"engines" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "project_status" DEFAULT 'queued' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	CONSTRAINT "projects_slug_unique" UNIQUE("slug"),
	CONSTRAINT "projects_idea_id_unique" UNIQUE("idea_id")
);
--> statement-breakpoint
CREATE TABLE "releases" (
	"project_id" text PRIMARY KEY NOT NULL,
	"renditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"state" text DEFAULT 'copying' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shots_view" (
	"project_id" text NOT NULL,
	"shot_no" text NOT NULL,
	"duration_s" real,
	"takes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"selected_take" integer,
	CONSTRAINT "shots_view_project_id_shot_no_pk" PRIMARY KEY("project_id","shot_no")
);
--> statement-breakpoint
ALTER TABLE "briefs" ADD CONSTRAINT "briefs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_platform_external" ON "accounts" USING btree ("platform","external_id");