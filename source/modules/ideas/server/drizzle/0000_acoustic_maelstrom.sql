CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE TYPE "public"."idea_status" AS ENUM('pending', 'approved', 'rejected', 'expired');--> statement-breakpoint
CREATE TYPE "public"."scan_state" AS ENUM('fetching', 'scoring', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."scan_trigger" AS ENUM('schedule', 'manual');--> statement-breakpoint
CREATE TABLE "idea_refs" (
	"id" serial PRIMARY KEY NOT NULL,
	"idea_id" text NOT NULL,
	"url" text NOT NULL,
	"title" text,
	"views" integer,
	"growth_pct" double precision,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ideas" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"platform" text NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"status" "idea_status" DEFAULT 'pending' NOT NULL,
	"score" real,
	"score_reason" text,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"manual" boolean DEFAULT false NOT NULL,
	"found_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scan_id" text,
	"project_id" text,
	"reject_reason" text,
	"embedding" vector(1536)
);
--> statement-breakpoint
CREATE TABLE "inbox" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "niches" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"keywords" text[] DEFAULT '{}' NOT NULL,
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
CREATE TABLE "scan_config" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"frequency" text DEFAULT 'daily' NOT NULL,
	"time" text DEFAULT '06:00' NOT NULL,
	"weekday" integer DEFAULT 1 NOT NULL,
	"platforms" text[] DEFAULT '{"YouTube","TikTok"}' NOT NULL,
	"tiktok_mode" text DEFAULT 'manual' NOT NULL,
	"min_score" integer DEFAULT 60 NOT NULL,
	"max_per_scan" integer DEFAULT 10 NOT NULL,
	"expire_days" integer DEFAULT 14 NOT NULL,
	"extra" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scans" (
	"id" text PRIMARY KEY NOT NULL,
	"trigger" "scan_trigger" NOT NULL,
	"state" "scan_state" DEFAULT 'fetching' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"raw_count" integer DEFAULT 0 NOT NULL,
	"added" integer DEFAULT 0 NOT NULL,
	"agent_job_id" text,
	"error" text
);
--> statement-breakpoint
ALTER TABLE "idea_refs" ADD CONSTRAINT "idea_refs_idea_id_ideas_id_fk" FOREIGN KEY ("idea_id") REFERENCES "public"."ideas"("id") ON DELETE cascade ON UPDATE no action;