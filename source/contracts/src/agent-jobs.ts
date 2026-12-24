// Hợp đồng input/output của các AgentJob (docs/trien-khai/03-ai/du-lieu-api.md).
import { z } from "zod";

export const ScoutInput = z.object({
  rawUrl: z.string(),
  niches: z.array(z.string()),
  minScore: z.number().min(0).max(100),
  maxItems: z.number().int().positive(),
  locale: z.string().default("vi-VN"),
});
export const ScoutIdea = z.object({
  title: z.string(),
  platform: z.string(),
  tags: z.array(z.string()),
  score: z.number().min(0).max(100),
  scoreReason: z.string(),
  refs: z.array(z.object({ url: z.string(), title: z.string().optional(), views: z.number().optional() })),
  embedding: z.array(z.number()).optional(),
});
export const ScoutOutput = z.object({ ideas: z.array(ScoutIdea) });

export const PublisherInput = z.object({
  projectId: z.string(),
  title: z.string(),
  brief: z.record(z.string()),
  script: z.string().optional(),
  platforms: z.array(z.string()),
  language: z.string(),
});
export const PublisherOutput = z.object({
  title: z.string(),
  description: z.string(),
  hashtags: z.array(z.string()),
  hookVariants: z.array(z.string()),
});

export const AGENT_JOB_SCHEMAS = {
  scout: { input: ScoutInput, output: ScoutOutput },
  publisher: { input: PublisherInput, output: PublisherOutput },
} as const;
export type AgentJobName = keyof typeof AGENT_JOB_SCHEMAS;
export type ScoutOutput = z.infer<typeof ScoutOutput>;
export type ScoutInput = z.infer<typeof ScoutInput>;
