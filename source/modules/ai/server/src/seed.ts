// Dữ liệu mặc định khi DB trống: provider, model thật, model mặc định theo bước, công cụ render. Không ghi đè cấu hình đã sửa trên UI.
import { TASK_KINDS } from "@studio/contracts";
import { eq, inArray } from "drizzle-orm";
import { db } from "./deps";
import { models, providers, renderTools, stepDefaults } from "./db/schema";
import { CODE_ONLY } from "./domain/planner";
import { MODELS, RETIRED_MODELS } from "./domain/catalog";

export { MODELS, RETIRED_MODELS };

export const PROVIDERS = [
  { id: "anthropic", name: "Anthropic", kind: "anthropic", secretRef: "anthropic" },
  { id: "openai", name: "OpenAI", kind: "openai", secretRef: "openai" },
  { id: "gemini", name: "Google Gemini", kind: "gemini", secretRef: "gemini" },
  // OpenRouter: một key gọi được model của nhiều hãng (id dạng openrouter/<hãng>/<model>).
  { id: "openrouter", name: "OpenRouter", kind: "openrouter", secretRef: "openrouter" },
];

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
