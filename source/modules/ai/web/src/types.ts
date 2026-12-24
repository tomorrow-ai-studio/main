// Kiểu dữ liệu theo API /ai/api (modules/ai/server/src/routes.ts).
export type Cap = "text" | "image" | "video" | "voice";
export interface Provider {
  id: string; name: string; kind: string; baseUrl: string | null; keyHint: string | null; secretRef: string;
  enabled: boolean; status: "ok" | "error" | "unknown"; lastError: string | null; spendLimitUsd: number | null;
}
export interface Model { id: string; providerId: string; name: string; cap: Cap; priceIn: number | null; priceOut: number | null; enabled: boolean }
export interface StepDefault { step: string; engine: "ai" | "code"; model: string | null; fallback: string | null; tool: string | null }
export interface AgentDef {
  id: string; role: string; model: string; provider: string; tools: string[];
  limits: { maxSteps: number; maxUsd: number; timeoutS: number }; prompt: { file: string; version: string }; jobContract?: string;
}
export interface EvalResult { passed: number; total: number; cases: { name: string; pass: boolean; score?: number | null; notes?: string | null }[] }
export interface TaskRun { projectId: string; kind: string; assignee: string; state: string; attempts: number; costUsd: number; engine: string; model: string | null; report: string | null }
export interface JobRun { jobId: string; agent: string; replyTo: string; state: string; costUsd: number; error: string | null; createdAt: string; input?: unknown; output?: unknown }
export interface RenderTool {
  id: string; kind: string; runtime: "k8s-job" | "http"; endpoint: string | null; image: string | null; concurrency: number;
  cpu: string; memory: string; gpu: number; timeoutS: number; allowedImports: string[]; enabled: boolean; status: string;
}
export interface RenderJob { id: string; toolId: string | null; projectId: string; taskKind: string; kind: string; state: string; attempts: number; cpuS: number | null; error: string | null; createdAt: string }
export interface Lesson { id: string; topic: string; text: string; source: string; tags: string[] }
export interface CostRow { key: string | null; usd: number }

export const CAPS: Record<Cap, string> = { text: "Văn bản", image: "Ảnh", video: "Video", voice: "Giọng đọc" };
export const PROVIDER_KINDS = ["anthropic", "openai", "gemini", "vertex_ai", "bedrock", "fal_ai", "elevenlabs", "openrouter", "ollama", "openai_compatible"];

export const TASK_KINDS: [string, string][] = [
  ["brief", "Creative brief"], ["script", "Kịch bản"], ["style", "Phong cách"], ["characters", "Nhân vật"], ["scenes", "Bối cảnh"],
  ["voice", "Lời đọc (VO)"], ["storyboard", "Storyboard"], ["animatic", "Animatic"], ["shots", "Quay shot"], ["edit", "Dựng"],
  ["sound", "Nhạc, sfx, mix"], ["subtitles", "Phụ đề"], ["qc", "QC"], ["renditions", "Bản xuất"], ["packaging", "Đóng gói"],
  ["publish", "Đăng bài"], ["metrics", "Số liệu 7 ngày"],
];
/** Loại model hợp với từng bước (khi engine = ai). */
export const STEP_CAP: Record<string, Cap> = { characters: "image", scenes: "image", style: "image", shots: "video", voice: "voice", sound: "voice" };
export const CODE_ONLY = ["animatic", "edit", "subtitles", "renditions"];
