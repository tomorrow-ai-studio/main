// Hai kiểu model tạo ảnh qua LiteLLM:
//  - "images": API ảnh kiểu OpenAI (/v1/images/generations, trả b64_json/url): openai/gpt-image-*.
//  - "chat":   model chat có đầu ra ảnh (Gemini "flash-image"/nano-banana, qua OpenRouter hoặc Gemini):
//              /v1/chat/completions với modalities ["image","text"], ảnh nằm ở message.images[].image_url.url (data URI).

export type ImageApi = "images" | "chat";

export function imageApi(model: string): ImageApi {
  return model.startsWith("openai/") || model.startsWith("openrouter/openai/gpt-image") ? "images" : "chat";
}

/** Tách data URI (data:image/jpeg;base64,...) thành buffer và mime. */
export function parseDataUri(uri: string): { mime: string; data: Buffer } {
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(uri);
  if (!m) throw new Error("ảnh trả về không phải data URI base64");
  return { mime: m[1]!, data: Buffer.from(m[2]!, "base64") };
}

export const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
