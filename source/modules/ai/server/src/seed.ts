// Dữ liệu mặc định khi DB trống: provider, model thật, model mặc định theo bước, công cụ render. Không ghi đè cấu hình đã sửa trên UI.
import { TASK_KINDS } from "@studio/contracts";
import { inArray } from "drizzle-orm";
import { db } from "./deps";
import { models, providers, renderTools, stepDefaults } from "./db/schema";
import { CODE_ONLY } from "./domain/planner";

export const PROVIDERS = [
  { id: "anthropic", name: "Anthropic", kind: "anthropic", secretRef: "anthropic" },
  { id: "openai", name: "OpenAI", kind: "openai", secretRef: "openai" },
  { id: "gemini", name: "Google Gemini", kind: "gemini", secretRef: "gemini" },
  // OpenRouter: một key gọi được model của nhiều hãng (id dạng openrouter/<hãng>/<model>).
  { id: "openrouter", name: "OpenRouter", kind: "openrouter", secretRef: "openrouter" },
];

// Giá USD / 1 triệu token (in/out) để ước chi phí; chi phí thật lấy từ LiteLLM.
export const MODELS = [
  { id: "anthropic/claude-opus-5-5", providerId: "anthropic", name: "Claude Opus 5.5", cap: "text", priceIn: 15, priceOut: 75 },
  { id: "anthropic/claude-sonnet-5-5", providerId: "anthropic", name: "Claude Sonnet 5.5", cap: "text", priceIn: 3, priceOut: 15 },
  { id: "anthropic/claude-haiku-5-5", providerId: "anthropic", name: "Claude Haiku 5.5", cap: "text", priceIn: 1, priceOut: 5 },
  { id: "openai/gpt-5", providerId: "openai", name: "GPT-5", cap: "text", priceIn: 1.25, priceOut: 10 },
  { id: "openai/gpt-5-mini", providerId: "openai", name: "GPT-5 mini", cap: "text", priceIn: 0.25, priceOut: 2 },
  { id: "openai/gpt-image-1", providerId: "openai", name: "GPT Image 1", cap: "image", priceIn: null, priceOut: null },
  { id: "openai/gpt-4o-mini-tts", providerId: "openai", name: "GPT-4o mini TTS", cap: "voice", priceIn: null, priceOut: null },
  // Flash trước Pro: nút Test của provider gọi model text đầu tiên đang bật (rẻ hơn).
  { id: "gemini/gemini-3.8-flash", providerId: "gemini", name: "Gemini 3.8 Flash", cap: "text", priceIn: 0.825, priceOut: 4.125 },
  { id: "gemini/gemini-3.1-pro-preview", providerId: "gemini", name: "Gemini 3.1 Pro (preview)", cap: "text", priceIn: 2, priceOut: 12 },
  // Slug theo openrouter.ai/models; giá xấp xỉ giá gốc của hãng.
  { id: "openrouter/anthropic/claude-opus-5.5", providerId: "openrouter", name: "Claude Opus 5.5 (OpenRouter)", cap: "text", priceIn: 15, priceOut: 75 },
  { id: "openrouter/anthropic/claude-sonnet-5.5", providerId: "openrouter", name: "Claude Sonnet 5.5 (OpenRouter)", cap: "text", priceIn: 3, priceOut: 15 },
  { id: "openrouter/anthropic/claude-haiku-5.5", providerId: "openrouter", name: "Claude Haiku 5.5 (OpenRouter)", cap: "text", priceIn: 1, priceOut: 5 },
  { id: "openrouter/openai/gpt-5", providerId: "openrouter", name: "GPT-5 (OpenRouter)", cap: "text", priceIn: 1.25, priceOut: 10 },
  { id: "openrouter/openai/gpt-5-mini", providerId: "openrouter", name: "GPT-5 mini (OpenRouter)", cap: "text", priceIn: 0.25, priceOut: 2 },
  // google/gemini-2.5-flash đã bị OpenRouter gỡ (12/2026)
  { id: "openrouter/google/gemini-3.8-flash", providerId: "openrouter", name: "Gemini 3.8 Flash (OpenRouter)", cap: "text", priceIn: 0.825, priceOut: 4.125 },
] as const;

/** Model hãng đã gỡ (12/2026: Google đóng dòng 2.5 với người dùng mới). Seed tắt chúng trên DB cũ. */
export const RETIRED_MODELS = ["gemini/gemini-2.5-pro", "gemini/gemini-2.5-flash", "openrouter/google/gemini-2.5-flash"];

const DEFAULT_MODEL: Record<string, string | null> = {
  characters: "openai/gpt-image-1", scenes: "openai/gpt-image-1", style: "openai/gpt-image-1", storyboard: "openai/gpt-image-1",
  voice: "openai/gpt-4o-mini-tts",
};

export async function seed() {
  await db.insert(providers).values(PROVIDERS.map((p) => ({ ...p, enabled: true }))).onConflictDoNothing();
  await db.insert(models).values(MODELS.map((m) => ({ ...m, enabled: true }))).onConflictDoNothing();
  await db.update(models).set({ enabled: false }).where(inArray(models.id, RETIRED_MODELS));
  await db.insert(stepDefaults).values(TASK_KINDS.map((k) => ({
    step: k, engine: (CODE_ONLY.includes(k) || k === "shots" ? "code" : "ai") as "ai" | "code",
    model: DEFAULT_MODEL[k] ?? null, fallback: null, tool: CODE_ONLY.includes(k) || k === "shots" ? "remotion-k8s" : null,
  }))).onConflictDoNothing();
  await db.insert(renderTools).values({
    id: "remotion-k8s", kind: "remotion", runtime: "k8s-job", concurrency: 2, cpu: "2", memory: "4Gi", gpu: 0, timeoutS: 1200,
    allowedImports: ["@remotion/shapes", "@remotion/transitions", "@remotion/google-fonts"], enabled: true,
  }).onConflictDoNothing();
}
