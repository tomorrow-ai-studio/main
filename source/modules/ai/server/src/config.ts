import { loadConfig } from "@studio/common";
import { z } from "zod";

export const config = loadConfig({
  /** LiteLLM nội bộ module: http://litellm:4000 */
  LITELLM_URL: z.string().default("http://localhost:4000"),
  /** "openrouter": gọi mọi model text qua OpenRouter (khi chưa có key Anthropic/OpenAI/Gemini). Trống = gọi thẳng provider. */
  LLM_VIA: z.enum(["", "openrouter"]).default(""),
  /** Master key LiteLLM (Secret). Không log. */
  LITELLM_KEY: z.string().default(""),
  AGENTS_DIR: z.string().default(new URL("../agents", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")),
  PROMPTS_DIR: z.string().default(new URL("../prompts", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")),
  /** Namespace chạy K8s Job render (pod nhãn studio.render=sandbox, NetworkPolicy chỉ cho ra MinIO) */
  RENDER_NAMESPACE: z.string().default("virture-studio"),
  RENDER_IMAGE: z.string().default("ghcr.io/tomorrow-ai-studio/studio-render-runner:0.1.0"),
  /** Model tạo ảnh mặc định (qua LiteLLM /v1/images/generations) */
  IMAGE_MODEL: z.string().default("openai/gpt-image-2"),
  /** Model đọc lời (qua LiteLLM /v1/audio/speech) */
  TTS_MODEL: z.string().default("openai/gpt-4o-mini-tts"),
  /** Tên ConfigMap/Secret LiteLLM mà ai-api ghi */
  LITELLM_CONFIGMAP: z.string().default("ai-litellm-config"),
  PROVIDER_SECRET: z.string().default("ai-provider-keys"),
  MEDIA_URL_TTL_S: z.coerce.number().default(900),
});

export const QUEUES = { director: "director", agents: "agents", render: "render" } as const;
