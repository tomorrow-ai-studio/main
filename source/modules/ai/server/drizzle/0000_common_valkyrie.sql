CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE TABLE "agent_jobs" (
	"job_id" text PRIMARY KEY NOT NULL,
	"agent" text NOT NULL,
	"reply_to" text NOT NULL,
	"input" jsonb NOT NULL,
	"output" jsonb,
	"state" text DEFAULT 'queued' NOT NULL,
	"cost_usd" double precision DEFAULT 0 NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" text PRIMARY KEY NOT NULL,
	"model" text NOT NULL,
	"tools" text[] DEFAULT '{}' NOT NULL,
	"limits" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"prompt_version" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "artifacts" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"task_kind" text NOT NULL,
	"kind" text NOT NULL,
	"version" integer NOT NULL,
	"s3_key" text,
	"content" jsonb,
	"status" text DEFAULT 'draft' NOT NULL,
	"critic_score" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "budgets" (
	"month" text PRIMARY KEY NOT NULL,
	"cap_usd" double precision NOT NULL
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
	"virtual_key" text NOT NULL,
	"module" text NOT NULL,
	"project_id" text,
	"agent" text,
	"task_kind" text,
	"provider" text,
	"usd" double precision NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inbox" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" text PRIMARY KEY NOT NULL,
	"topic" text NOT NULL,
	"text" text NOT NULL,
	"source" text NOT NULL,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"embedding" vector(1536),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"author" text NOT NULL,
	"text" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "metrics_seen" (
	"project_id" text NOT NULL,
	"post_id" text NOT NULL,
	"at" text NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "metrics_seen_post_id_at_pk" PRIMARY KEY("post_id","at")
);
--> statement-breakpoint
CREATE TABLE "models" (
	"id" text PRIMARY KEY NOT NULL,
	"provider_id" text NOT NULL,
	"name" text NOT NULL,
	"cap" text NOT NULL,
	"price_in" double precision,
	"price_out" double precision,
	"enabled" boolean DEFAULT true NOT NULL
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
CREATE TABLE "preferences" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"text" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "productions" (
	"project_id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"brief" jsonb NOT NULL,
	"format" jsonb NOT NULL,
	"budget_usd" double precision NOT NULL,
	"autonomy" jsonb NOT NULL,
	"milestones" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"state" text DEFAULT 'running' NOT NULL,
	"event_seq" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prompts" (
	"agent" text NOT NULL,
	"version" text NOT NULL,
	"content" text NOT NULL,
	CONSTRAINT "prompts_agent_version_pk" PRIMARY KEY("agent","version")
);
--> statement-breakpoint
CREATE TABLE "providers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"base_url" text,
	"key_hint" text,
	"secret_ref" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'unknown' NOT NULL,
	"last_error" text,
	"spend_limit_usd" double precision
);
--> statement-breakpoint
CREATE TABLE "render_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"tool_id" text,
	"project_id" text NOT NULL,
	"task_kind" text NOT NULL,
	"workflow_id" text NOT NULL,
	"kind" text NOT NULL,
	"state" text DEFAULT 'queued' NOT NULL,
	"input" jsonb NOT NULL,
	"output" jsonb,
	"attempts" integer DEFAULT 0 NOT NULL,
	"cpu_s" double precision,
	"gpu_s" double precision,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "render_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"line" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "render_tools" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"runtime" text NOT NULL,
	"endpoint" text,
	"image" text,
	"concurrency" integer DEFAULT 2 NOT NULL,
	"cpu" text DEFAULT '2' NOT NULL,
	"memory" text DEFAULT '4Gi' NOT NULL,
	"gpu" integer DEFAULT 0 NOT NULL,
	"timeout_s" integer DEFAULT 900 NOT NULL,
	"allowed_imports" text[] DEFAULT '{}' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'unknown' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"artifact_id" text NOT NULL,
	"reviewer" text NOT NULL,
	"score" real NOT NULL,
	"notes" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "step_defaults" (
	"step" text PRIMARY KEY NOT NULL,
	"engine" text DEFAULT 'ai' NOT NULL,
	"model" text,
	"fallback" text,
	"tool" text
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"project_id" text NOT NULL,
	"kind" text NOT NULL,
	"assignee" text NOT NULL,
	"state" text DEFAULT 'todo' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"budget_usd" double precision,
	"cost_usd" double precision DEFAULT 0 NOT NULL,
	"engine" text NOT NULL,
	"model" text,
	"tool" text,
	"depends_on" text[] DEFAULT '{}' NOT NULL,
	"brief" text,
	"report" text,
	CONSTRAINT "tasks_project_id_kind_pk" PRIMARY KEY("project_id","kind")
);
--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."providers"("id") ON DELETE no action ON UPDATE no action;