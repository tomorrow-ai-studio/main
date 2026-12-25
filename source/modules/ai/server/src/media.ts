// Media của module AI: tạo ảnh qua LiteLLM, lưu mọi file vào bucket "ai" (MinIO), ghi artifact.
// Key trong bucket: projects/<project_id>/<task_kind>/<artifact_id>.<ext>  |  jobs/<job_id>/…  |  renders/<render_job_id>/…
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { config } from "./config";
import { db, storage } from "./deps";
import { artifacts } from "./db/schema";
import { EXT, imageApi, parseDataUri } from "./domain/image";

export const mediaPath = (artifactId: string) => `/ai/media/${artifactId}`;

const SIZES: Record<string, string> = { "9:16": "1024x1536", "16:9": "1536x1024", "1:1": "1024x1024" };

export interface SavedArtifact { artifactId: string; s3Key: string; mediaPath: string; version: number }

/** Lưu một file vào bucket và tạo artifact (version tăng theo project + task). */
export async function saveArtifact(opts: {
  projectId: string; taskKind: string; kind: string; body: Buffer; contentType: string; ext: string; meta?: Record<string, unknown>;
}): Promise<SavedArtifact> {
  const artifactId = `a_${randomUUID().slice(0, 8)}`;
  const s3Key = `projects/${opts.projectId}/${opts.taskKind}/${artifactId}.${opts.ext}`;
  await storage.put(s3Key, opts.body, opts.contentType);
  const version = await nextVersion(opts.projectId, opts.taskKind);
  await db.insert(artifacts).values({ id: artifactId, projectId: opts.projectId, taskKind: opts.taskKind, kind: opts.kind, version, s3Key, content: opts.meta ?? {} });
  return { artifactId, s3Key, mediaPath: mediaPath(artifactId), version };
}

export async function nextVersion(projectId: string, taskKind: string) {
  const [v] = await db.select({ n: sql<number>`count(*)::int` }).from(artifacts).where(and(eq(artifacts.projectId, projectId), eq(artifacts.taskKind, taskKind)));
  return (v?.n ?? 0) + 1;
}

/** Tạo ảnh qua LiteLLM. Model OpenAI dùng /v1/images/generations; model Gemini (chat có đầu ra ảnh) dùng chat completions. */
export async function generateImage(opts: { prompt: string; ratio?: string; model?: string; virtualKey: string; projectId: string; taskKind: string }) {
  const model = opts.model ?? config.IMAGE_MODEL;
  const ratio = opts.ratio ?? "9:16";
  const meta = { user: opts.virtualKey, metadata: { tags: [opts.virtualKey, `task:${opts.taskKind}`] } };
  const chatApi = imageApi(model) === "chat";
  const res = await fetch(`${config.LITELLM_URL}/v1/${chatApi ? "chat/completions" : "images/generations"}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${config.LITELLM_KEY}` },
    body: JSON.stringify(chatApi
      ? { model, messages: [{ role: "user", content: opts.prompt }], modalities: ["image", "text"], image_config: { aspect_ratio: ratio }, ...meta }
      : { model, prompt: opts.prompt, n: 1, size: SIZES[ratio] ?? "1024x1024", ...meta }),
  });
  if (!res.ok) throw new Error(`tạo ảnh lỗi ${res.status}: ${(await res.text()).slice(0, 300)}`);
  let buf: Buffer; let mime = "image/png";
  if (chatApi) {
    const body = (await res.json()) as { choices: { message: { content?: string | null; images?: { image_url: { url: string } }[] } }[] };
    const url = body.choices[0]?.message.images?.[0]?.image_url.url;
    if (!url) throw new Error(`model không trả ảnh: ${(body.choices[0]?.message.content ?? "").slice(0, 200)}`);
    ({ data: buf, mime } = parseDataUri(url));
  } else {
    const body = (await res.json()) as { data: { b64_json?: string; url?: string }[] };
    const d = body.data[0];
    if (!d) throw new Error("provider không trả ảnh");
    buf = d.b64_json ? Buffer.from(d.b64_json, "base64") : Buffer.from(await (await fetch(d.url!)).arrayBuffer());
  }
  const cost = Number(res.headers.get("x-litellm-response-cost") ?? 0) || 0;
  const saved = await saveArtifact({ projectId: opts.projectId, taskKind: opts.taskKind, kind: "image", body: buf, contentType: mime, ext: EXT[mime] ?? "png", meta: { prompt: opts.prompt, model } });
  return { ...saved, costUsd: cost };
}

/** Đọc lời thoại thành giọng nói qua LiteLLM (/v1/audio/speech, OpenAI-compatible), lưu mp3. */
export async function generateSpeech(opts: { text: string; voice?: string; model?: string; virtualKey: string; projectId: string; taskKind: string }) {
  const res = await fetch(`${config.LITELLM_URL}/v1/audio/speech`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${config.LITELLM_KEY}` },
    body: JSON.stringify({ model: opts.model ?? config.TTS_MODEL, input: opts.text, voice: opts.voice ?? "alloy", response_format: "mp3", user: opts.virtualKey }),
  });
  if (!res.ok) throw new Error(`TTS lỗi ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const cost = Number(res.headers.get("x-litellm-response-cost") ?? 0) || 0;
  const saved = await saveArtifact({ projectId: opts.projectId, taskKind: opts.taskKind, kind: "audio", body: buf, contentType: "audio/mpeg", ext: "mp3", meta: { text: opts.text, voice: opts.voice } });
  return { ...saved, costUsd: cost };
}
