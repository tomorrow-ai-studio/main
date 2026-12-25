// Danh mục model mặc định (thuần, không I/O) để seed dùng và test kiểm tra.

// Giá USD / 1 triệu token (in/out) để ước chi phí; chi phí thật lấy từ LiteLLM.
export const MODELS = [
  { id: "anthropic/claude-opus-5-5", providerId: "anthropic", name: "Claude Opus 5.5", cap: "text", priceIn: 15, priceOut: 75 },
  { id: "anthropic/claude-sonnet-5-5", providerId: "anthropic", name: "Claude Sonnet 5.5", cap: "text", priceIn: 3, priceOut: 15 },
  { id: "anthropic/claude-haiku-5-5", providerId: "anthropic", name: "Claude Haiku 5.5", cap: "text", priceIn: 1, priceOut: 5 },
  { id: "openai/gpt-5.4-mini", providerId: "openai", name: "GPT-5.4 mini", cap: "text", priceIn: 0.75, priceOut: 4.5 },
  { id: "openai/gpt-5.5", providerId: "openai", name: "GPT-5.5", cap: "text", priceIn: 5, priceOut: 30 },
  { id: "openai/gpt-image-2", providerId: "openai", name: "GPT Image 2", cap: "image", priceIn: null, priceOut: null },
  // Ảnh Gemini qua OpenRouter (gói free của Gemini không có hạn mức ảnh). Khoảng 0,07 / 0,03 USD mỗi ảnh.
  { id: "openrouter/google/gemini-3.1-flash-image", providerId: "openrouter", name: "Gemini 3.1 Flash Image (OpenRouter)", cap: "image", priceIn: null, priceOut: null },
  { id: "openrouter/google/gemini-3.1-flash-lite-image", providerId: "openrouter", name: "Gemini 3.1 Flash Lite Image (OpenRouter)", cap: "image", priceIn: null, priceOut: null },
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
  "openai/gpt-image-1": "openai/gpt-image-2",
  "openrouter/openai/gpt-5": "openrouter/openai/gpt-5.5",
  "openrouter/openai/gpt-5-mini": "openrouter/openai/gpt-5.4-mini",
};
