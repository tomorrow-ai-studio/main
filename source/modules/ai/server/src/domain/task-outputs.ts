// Output schema cho từng loại task. Agent phải trả JSON đúng schema; runtime kiểm tra (agent-loop) trước khi lưu artifact.
import { Brief, PublisherOutput, type TaskKind } from "@studio/contracts";
import { z } from "zod";

const media = z.string().regex(/^a_[a-z0-9]+$/i, "artifactId dạng a_xxxx do tool trả về");

export const TASK_OUTPUTS: Partial<Record<TaskKind, z.ZodTypeAny>> = {
  brief: Brief,
  script: z.object({
    title: z.string(),
    hook: z.string().describe("câu/khung hình 3 giây đầu"),
    scenes: z.array(z.object({ no: z.number().int(), durationS: z.number().positive(), visual: z.string(), vo: z.string(), onScreenText: z.string().default("") })).min(1),
    cta: z.string(),
    totalDurationS: z.number().positive(),
  }),
  style: z.object({ palette: z.array(z.string()).min(3), lighting: z.string(), lens: z.string(), styleNotes: z.string(), negative: z.string(), referenceImages: z.array(media).default([]) }),
  characters: z.object({ items: z.array(z.object({ name: z.string(), description: z.string(), consistencyPrompt: z.string(), sheet: media.optional() })).min(1) }),
  scenes: z.object({ items: z.array(z.object({ name: z.string(), description: z.string(), consistencyPrompt: z.string(), image: media.optional() })).min(1) }),
  voice: z.object({ voice: z.string(), lines: z.array(z.object({ sceneNo: z.number().int(), text: z.string(), durationS: z.number().positive(), emotion: z.string().default("") })), audio: media.optional() }),
  storyboard: z.object({
    shots: z.array(z.object({ no: z.string(), sceneNo: z.number().int(), durationS: z.number().positive(), camera: z.string(), motion: z.string(), description: z.string(), frame: media.optional() })).min(1),
  }),
  animatic: z.object({ video: media, notes: z.string().default("") }),
  shots: z.object({ takes: z.array(z.object({ shotNo: z.string(), take: z.number().int().positive(), artifactId: media, selfScore: z.number().min(0).max(10) })).min(1) }),
  edit: z.object({ video: media, timeline: z.array(z.object({ shotNo: z.string(), take: z.number().int(), inS: z.number(), outS: z.number() })), notes: z.string().default("") }),
  sound: z.object({ music: z.string(), sfx: z.array(z.string()), mixNotes: z.string(), audio: media.optional() }),
  subtitles: z.object({ language: z.string(), srt: z.string().min(10) }),
  qc: z.object({ pass: z.boolean(), issues: z.array(z.object({ severity: z.enum(["blocker", "major", "minor"]), where: z.string(), problem: z.string(), fix: z.string() })) }),
  renditions: z.object({ renditions: z.array(z.object({ ratio: z.string(), language: z.string(), artifactId: media })).min(1) }),
  packaging: PublisherOutput,
};

/** Các artifactId media mà output tham chiếu (để phát ArtifactPublished kèm đường dẫn xem). */
export function referencedMedia(output: unknown): string[] {
  const out = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === "string" && /^a_[a-z0-9]+$/i.test(v)) out.add(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(output);
  return [...out];
}
