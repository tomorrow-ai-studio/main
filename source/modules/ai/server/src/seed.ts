// Dữ liệu mặc định khi DB trống: provider, model thật, model mặc định theo bước, công cụ render. Không ghi đè cấu hình đã sửa trên UI.
import { TASK_KINDS } from "@studio/contracts";
import { eq, inArray } from "drizzle-orm";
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
  { id: "openai/gpt-5.4-mini", providerId: "openai", name: "GPT-5.4 mini", cap: "text", priceIn: 0.75, priceOut: 4.5 },
  { id: "openai/gpt-5.5", providerId: "openai", name: "GPT-5.5", cap: "text", priceIn: 5, priceOut: 30 },
  { id: "openai/gpt-image-2", providerId: "openai", name: "GPT Image 2", cap: "image", priceIn: null, priceOut: null },
  { id: "openai/gpt-4o-mini-tts", providerId: "openai", name: "GPT-4o mini TTS", cap: "voice", priceIn: null, priceOut: null },
  // Flash trước Pro: nút Test của provider gọi model text đầu tiên đang bật (rẻ hơn).
  { id: "gemini/gemini-3.8-flash", providerId: "gemini", name: "Gemini 3.8 Flash", cap: "text", priceIn: 0.825, priceOut: 4.125 },
  { id: "gemini/gemini-3.1-pro-preview", providerId: "gemini", name: "Gemini 3.1 Pro (preview)", cap: "text", priceIn: 2, priceOut: 12 },
  // Slug theo openrouter.ai/models; giá xấp xỉ giá gốc của hãng.
  { id: "openrouter/anthropic/claude-opus-5.5", providerId: "openrouter", name: "Claude Opus 5.5 (OpenRouter)", cap: "text", priceIn: 15, priceOut: 75 },
  { id: "openrouter/anthropic/claude-sonnet-5.5", providerId: "openrouter", name: "Claude Sonnet 5.5 (OpenRouter)", cap: "text", priceIn: 3, priceOut: 15 },
  { id: "openrouter/anthropic/claude-haiku-5.5", providerId: "openrouter", name: "Claude Haiku 5.5 (OpenRouter)", cap: "text", priceIn: 1, priceOut: 5 },
  { id: "openrouter/openai/gpt-5.5", providerId: "openrouter", name: "GPT-5.5 (OpenRouter)", cap: "text", priceIn: 5, priceOut: 30 },
  { id: "openrouter/openai/gpt-5.4-mini", providerId: "openrouter", name: "GPT-5.4 mini (OpenRouter)", cap: "text", priceIn: 0.75, priceOut: 4.5 },
  // google/gemini-2.5-flash đã bị OpenRouter gỡ (12/2026)
  { id: "openrouter/google/gemini-3.8-flash", providerId: "openrouter", name: "Gemini 3.8 Flash (OpenRouter)", cap: "text", priceIn: 0.825, priceOut: 4.125 },
] as const;

/**
 * Model hãng đã gỡ (12/2026: Google đóng dòng 2.5 với người dùng mới; OpenAI ngừng gpt-5, gpt-5-mini, gpt-image-1).
 * Seed tắt chúng trên DB cũ và chuyển model mặc định của các bước sang model thay thế (nếu có).
 */
export const RETIRED_MODELS: Record<string, string | null> = {
  "gemini/gemini-2.5-pro": null,
  "gemini/gemini-2.5-flash": null,
  "openrouter/google/gemini-2.5-flash": null,
  "openai/gpt-5": "openai/gpt-5.5",
  "openai/gpt-5-mini": "openai/gpt-5.4-mini",
  "openai/gpt-image-2": "openai/gpt-image-2",
  "openrouter/openai/gpt-5": "openrouter/openai/gpt-5.5",
  "openrouter/openai/gpt-5-mini": "openrouter/openai/gpt-5.4-mini",
};

const DEFAULT_MODEL: Record<string, string | null> = {
  characters: "openai/gpt-image-2", scenes: "openai/gpt-image-2", style: "openai/gpt-image-2", storyboard: "openai/gpt-image-2",
  voice: "openai/gpt-4o-mini-tts",
};

export async function seed() {
  await db.insert(providers).values(PROVIDERS.map((p) => ({ ...p, enabled: true }))).onConflictDoNothing();
  await db.insert(models).values(MODELS.map((m) => ({ ...m, enabled: true }))).onConflictDoNothing();
  await db.update(models).set({ enabled: false }).where(inArray(models.id, Object.keys(RETIRED_MODELS)));
  for (const [old, next] of Object.entries(RETIRED_MODELS))
    if (next) await db.update(stepDefaults).set({ model: next }).where(eq(stepDefaults.model, old));
  await db.insert(stepDefaults).values(TASK_KINDS.map((k) => ({
    step: k, engine: (CODE_ONLY.includes(k) || k === "shots" ? "code" : "ai") as "ai" | "code",
    model: DEFAULT_MODEL[k] ?? null, fallback: null, tool: CODE_ONLY.includes(k) || k === "shots" ? "remotion-k8s" : null,
  }))).onConflictDoNothing();
  await db.insert(renderTools).values({
    id: "remotion-k8s", kind: "remotion", runtime: "k8s-job", concurrency: 2, cpu: "2", memory: "4Gi", gpu: 0, timeoutS: 1200,
    allowedImports: ["@remotion/shapes", "@remotion/transitions", "@remotion/google-fonts"], enabled: true,
  }).onConflictDoNothing();
}
