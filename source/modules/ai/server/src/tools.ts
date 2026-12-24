// Tool mà agent được gọi. Agent chỉ dùng tool có trong agents/<id>.yaml (kiểm tra ở agent-loop).
import { randomUUID } from "node:crypto";
import { desc, eq, ilike } from "drizzle-orm";
import { db } from "./deps";
import { artifacts, lessons, renderJobs } from "./db/schema";
import type { ToolSpec } from "./llm";
import { generateImage, generateSpeech } from "./media";
import { waitRender } from "./render/dispatcher";

export interface ToolContext {
  projectId?: string; taskKind?: string; workflowId?: string; jobId?: string; ratio?: string;
  /** model ảnh theo step_defaults của task (nếu có) */
  imageModel?: string | null;
  heartbeat?: () => void;
  /** cộng dồn chi phí tool (ảnh) vào chi phí task */
  addCost?: (usd: number) => void;
}
export interface Tool { spec: ToolSpec; run(args: Record<string, unknown>, ctx: ToolContext): Promise<unknown> }

const fn = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []): ToolSpec =>
  ({ type: "function", function: { name, description, parameters: { type: "object", properties, required } } });

export const TOOLS: Record<string, Tool> = {
  read_artifact: {
    spec: fn("read_artifact", "Đọc sản phẩm mới nhất của một bước trong dự án (kịch bản, storyboard, thiết kế…)", { taskKind: { type: "string" } }, ["taskKind"]),
    async run(args, ctx) {
      if (!ctx.projectId) return { error: "không có dự án" };
      const rows = await db.select().from(artifacts).where(eq(artifacts.projectId, ctx.projectId)).orderBy(desc(artifacts.version));
      const hits = rows.filter((r) => r.taskKind === args.taskKind);
      if (!hits.length) return null;
      return hits.slice(0, 6).map((r) => ({ id: r.id, kind: r.kind, version: r.version, content: r.content, media: r.s3Key ? `/ai/media/${r.id}` : null }));
    },
  },
  search_memory: {
    spec: fn("search_memory", "Tra bài học đã lưu từ các dự án trước", { q: { type: "string" } }, ["q"]),
    async run(args) {
      // TODO: tìm theo embedding (pgvector) khi có model embedding
      return db.select({ topic: lessons.topic, text: lessons.text }).from(lessons).where(ilike(lessons.text, `%${String(args.q)}%`)).limit(5);
    },
  },
  image_generate: {
    spec: fn("image_generate", "Tạo một ảnh từ mô tả chi tiết (tiếng Anh cho kết quả tốt nhất). Trả artifactId và đường dẫn xem.", {
      prompt: { type: "string", description: "Mô tả ảnh: chủ thể, bố cục, ánh sáng, phong cách, màu" },
      ratio: { type: "string", enum: ["9:16", "16:9", "1:1"] },
    }, ["prompt"]),
    async run(args, ctx) {
      if (!ctx.projectId) return { error: "không có dự án" };
      const r = await generateImage({
        prompt: String(args.prompt), ratio: (args.ratio as string) ?? ctx.ratio, model: ctx.imageModel ?? undefined,
        virtualKey: `production:${ctx.projectId}`, projectId: ctx.projectId, taskKind: ctx.taskKind ?? "misc",
      });
      ctx.addCost?.(r.costUsd);
      return { artifactId: r.artifactId, media: r.mediaPath };
    },
  },
  tts_generate: {
    spec: fn("tts_generate", "Đọc một đoạn lời thành file giọng nói mp3. Trả artifactId audio.", {
      text: { type: "string" }, voice: { type: "string", description: "alloy | ash | coral | echo | fable | nova | onyx | sage | shimmer" },
      instructions: { type: "string", description: "cảm xúc, tốc độ, giọng vùng miền" },
    }, ["text"]),
    async run(args, ctx) {
      if (!ctx.projectId) return { error: "không có dự án" };
      const r = await generateSpeech({ text: String(args.text), voice: args.voice as string | undefined, virtualKey: `production:${ctx.projectId}`, projectId: ctx.projectId, taskKind: ctx.taskKind ?? "voice" });
      ctx.addCost?.(r.costUsd);
      return { artifactId: r.artifactId, media: r.mediaPath };
    },
  },
  render_remotion: {
    spec: fn("render_remotion", "Render mã Remotion trong sandbox. code là file TSX export default một component React; chỉ import remotion, @remotion/* và react. Trả artifactId video/ảnh, hoặc lỗi biên dịch để sửa.", {
      code: { type: "string" },
      props: { type: "object" },
      durationInFrames: { type: "number" }, fps: { type: "number" },
      width: { type: "number" }, height: { type: "number" },
      still: { type: "boolean", description: "true: chỉ xuất frame đầu ra PNG" },
    }, ["code"]),
    async run(args, ctx) {
      if (!ctx.projectId || !ctx.workflowId) return { error: "thiếu ngữ cảnh" };
      const id = `rj_${randomUUID().slice(0, 8)}`;
      const [w, h] = ctx.ratio === "16:9" ? [1920, 1080] : ctx.ratio === "1:1" ? [1080, 1080] : [1080, 1920];
      await db.insert(renderJobs).values({
        id, projectId: ctx.projectId, taskKind: ctx.taskKind ?? "misc", workflowId: ctx.workflowId, kind: "remotion",
        input: { fps: 30, durationInFrames: 150, width: w, height: h, ...args },
      });
      const j = await waitRender(id, 1800, ctx.heartbeat);
      if (j.state === "done") return j.output;
      if (j.state === "typecheck_error") return { error: "Lỗi biên dịch, sửa mã rồi gọi lại", details: j.error };
      return { error: "Render lỗi", details: j.error };
    },
  },
};
