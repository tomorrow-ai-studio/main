// Bộ đánh giá agent: evals/<agent>.yaml. Mỗi case: chạy agent thật qua LiteLLM, kiểm tra schema + assert (code),
// rồi nhờ critic khác provider chấm theo rubric. Đạt khi mọi assert đúng và điểm ≥ passScore.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { Brief, PublisherOutput, ScoutOutput } from "@studio/contracts";
import { parse } from "yaml";
import { z, type ZodTypeAny } from "zod";
import { runAgent } from "./agent-loop";
import { config } from "./config";
import { TASK_OUTPUTS } from "./domain/task-outputs";
import type { AgentRegistry } from "./domain/registry";

export const EVAL_SCHEMAS: Record<string, ZodTypeAny> = {
  brief: Brief,
  director_chat: z.object({ reply: z.string(), change: z.object({ text: z.string(), affects: z.array(z.string()), estUsd: z.number(), reopens: z.array(z.string()) }).nullable() }),
  script: TASK_OUTPUTS.script!, style: TASK_OUTPUTS.style!, characters: TASK_OUTPUTS.characters!, voice: TASK_OUTPUTS.voice!,
  storyboard: TASK_OUTPUTS.storyboard!, subtitles: TASK_OUTPUTS.subtitles!,
  code_only: z.object({ code: z.string() }),
  critique: z.object({ score: z.number().min(0).max(10), notes: z.string() }),
  scout: ScoutOutput, publisher: PublisherOutput,
};

export interface Assert {
  path?: string; sumOf?: string;
  minLength?: number; maxLength?: number; includes?: string[]; excludes?: string[]; matches?: string;
  notNull?: boolean; isNull?: boolean; between?: [number, number]; min?: number; max?: number;
  minItems?: number; maxItems?: number; eachMatches?: string; eachMin?: { field: string; min: number };
  jsonIncludes?: string[]; jsonExcludes?: string[]; allUrlsIn?: string[];
}
export interface EvalCase { name: string; task: string; schema: string; asserts: Assert[]; rubric: string }
export interface EvalSuite { agent: string; passScore: number; cases: EvalCase[] }

/** Lấy giá trị theo đường dẫn "a.0.b"; "scenes.durationS" trên mảng trả mảng giá trị. */
export function pick(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((v, k) => {
    if (v == null) return undefined;
    if (Array.isArray(v) && !/^\d+$/.test(k)) return v.map((x) => (x as Record<string, unknown>)?.[k]);
    return (v as Record<string, unknown>)[k];
  }, obj);
}

/** Trả danh sách lỗi (rỗng = đạt). Thuần, có test. */
export function checkAsserts(out: unknown, asserts: Assert[]): string[] {
  const errs: string[] = [];
  const json = JSON.stringify(out ?? null).toLowerCase();
  for (const a of asserts) {
    const label = a.path ?? a.sumOf ?? "output";
    const v = a.sumOf ? (pick(out, a.sumOf) as number[] | undefined)?.reduce((s, x) => s + Number(x), 0) : a.path ? pick(out, a.path) : out;
    const s = typeof v === "string" ? v : JSON.stringify(v ?? "");
    const fail = (m: string) => errs.push(`${label}: ${m}`);
    if (a.notNull && v == null) fail("không được null");
    if (a.isNull && v != null) fail("phải null");
    if (a.minLength !== undefined && s.length < a.minLength) fail(`ngắn hơn ${a.minLength}`);
    if (a.maxLength !== undefined && s.length > a.maxLength) fail(`dài hơn ${a.maxLength}`);
    for (const x of a.includes ?? []) if (!s.toLowerCase().includes(x.toLowerCase())) fail(`thiếu "${x}"`);
    for (const x of a.excludes ?? []) if (s.includes(x)) fail(`không được có "${x}"`);
    if (a.matches && !new RegExp(a.matches).test(s)) fail(`không khớp /${a.matches}/`);
    const n = Number(v);
    if (a.between && !(n >= a.between[0] && n <= a.between[1])) fail(`${n} ngoài [${a.between.join(", ")}]`);
    if (a.min !== undefined && !(n >= a.min)) fail(`${n} < ${a.min}`);
    if (a.max !== undefined && !(n <= a.max)) fail(`${n} > ${a.max}`);
    const arr = Array.isArray(v) ? v : [];
    if (a.minItems !== undefined && arr.length < a.minItems) fail(`ít hơn ${a.minItems} phần tử`);
    if (a.maxItems !== undefined && arr.length > a.maxItems) fail(`nhiều hơn ${a.maxItems} phần tử`);
    if (a.eachMatches) for (const x of arr) if (!new RegExp(a.eachMatches).test(String(x))) fail(`"${x}" không khớp /${a.eachMatches}/`);
    if (a.eachMin) for (const x of arr) if (Number((x as Record<string, unknown>)[a.eachMin.field]) < a.eachMin.min) fail(`${a.eachMin.field} < ${a.eachMin.min}`);
    for (const x of a.jsonIncludes ?? []) if (!json.includes(x.toLowerCase())) fail(`kết quả thiếu "${x}"`);
    for (const x of a.jsonExcludes ?? []) if (json.includes(x.toLowerCase())) fail(`kết quả có "${x}"`);
    if (a.allUrlsIn) {
      const urls = JSON.stringify(out).match(/https?:\/\/[^"\s]+/g) ?? [];
      for (const u of urls) if (!a.allUrlsIn.includes(u)) fail(`URL bịa: ${u}`);
    }
  }
  return errs;
}

export function loadSuite(agent: string): EvalSuite | null {
  const f = join(config.AGENTS_DIR, "../evals", `${agent}.yaml`);
  return existsSync(f) ? (parse(readFileSync(f, "utf8")) as EvalSuite) : null;
}

export async function runEval(reg: AgentRegistry, agentId: string) {
  const suite = loadSuite(agentId);
  if (!suite) return { passed: 0, total: 0, costUsd: 0, cases: [] as unknown[] };
  const judge = reg.criticFor(agentId);
  let cost = 0;
  const cases = [];
  for (const c of suite.cases) {
    const vk = `eval:${agentId}`;
    try {
      const r = await runAgent<unknown>(reg, agentId, c.task, { outputSchema: EVAL_SCHEMAS[c.schema], virtualKey: vk, ctx: {} });
      cost += r.costUsd;
      const errs = checkAsserts(r.output, c.asserts);
      const j = await runAgent<{ score: number; notes: string }>(reg, judge.id,
        `Chấm kết quả của agent "${agentId}" cho bài kiểm tra sau (0–10).\nĐề bài:\n${c.task}\n\nTiêu chí: ${c.rubric}\n\nKết quả:\n${JSON.stringify(r.output, null, 2)}`,
        { outputSchema: EVAL_SCHEMAS.critique, virtualKey: vk, ctx: {} });
      cost += j.costUsd;
      cases.push({ name: c.name, pass: errs.length === 0 && j.output.score >= suite.passScore, score: j.output.score, notes: [...errs, j.output.notes].join("\n"), output: r.output });
    } catch (e) {
      cases.push({ name: c.name, pass: false, score: 0, notes: `lỗi chạy: ${(e as Error).message}` });
    }
  }
  return { passed: cases.filter((x) => x.pass).length, total: cases.length, costUsd: cost, judge: judge.id, cases };
}
