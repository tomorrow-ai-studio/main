import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { referencedMedia, TASK_OUTPUTS } from "../src/domain/task-outputs";
import { previewText } from "../src/domain/preview";
import { buildJob } from "../src/render/k8s";
import { checkAsserts, EVAL_SCHEMAS, pick, type EvalSuite } from "../src/evals";
import { AgentRegistry } from "../src/domain/registry";

const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));

describe("evals", () => {
  it("assert", () => {
    const out = { scenes: [{ durationS: 3 }, { durationS: 4 }], hook: "Mèo hất nồi", change: null, tags: ["#a", "b"], refs: [{ url: "https://x/1" }] };
    expect(pick(out, "scenes.durationS")).toEqual([3, 4]);
    expect(checkAsserts(out, [{ sumOf: "scenes.durationS", between: [6, 8] }, { path: "hook", includes: ["nồi"] }, { path: "change", isNull: true }])).toEqual([]);
    expect(checkAsserts(out, [{ path: "tags", eachMatches: "^#" }])).toHaveLength(1);
    expect(checkAsserts(out, [{ allUrlsIn: ["https://x/2"] }])[0]).toMatch(/URL bịa/);
  });

  it("mọi bộ eval hợp lệ: agent tồn tại, schema có, có critic khác provider", () => {
    const reg = AgentRegistry.fromDir(dir("../agents"));
    for (const f of readdirSync(dir("../evals"))) {
      const s = parse(readFileSync(dir(`../evals/${f}`), "utf8")) as EvalSuite;
      expect(reg.get(s.agent).id).toBe(s.agent);
      expect(reg.criticFor(s.agent).provider).not.toBe(reg.get(s.agent).provider);
      for (const c of s.cases) expect(EVAL_SCHEMAS[c.schema], `${f}:${c.name}`).toBeDefined();
    }
  });

  it("mọi agent có prompt và model provider/model", () => {
    const reg = AgentRegistry.fromDir(dir("../agents"));
    for (const a of reg.all()) {
      expect(readFileSync(dir(`../prompts/${a.prompt.file}`), "utf8").length).toBeGreaterThan(500);
      expect(a.model.startsWith(`${a.provider}/`)).toBe(true);
    }
  });
});

describe("media", () => {
  it("output tham chiếu media", () => {
    expect(referencedMedia({ takes: [{ artifactId: "a_1f2e" }, { artifactId: "a_9" }], x: "abc" }).sort()).toEqual(["a_1f2e", "a_9"]);
    expect(TASK_OUTPUTS.shots!.safeParse({ takes: [{ shotNo: "1A", take: 1, artifactId: "a_12ab", selfScore: 8 }] }).success).toBe(true);
    expect(TASK_OUTPUTS.shots!.safeParse({ takes: [{ shotNo: "1A", take: 1, artifactId: "bịa", selfScore: 8 }] }).success).toBe(false);
  });
  it("preview kịch bản", () => {
    expect(previewText("script", { title: "T", hook: "H", scenes: [{ no: 1, durationS: 2, visual: "V", vo: "O" }], cta: "C" })).toContain("[1] (2s) V");
  });
  it("Job render bị khoá quyền", () => {
    const j = buildJob({ jobId: "rj_AB12-1", cpu: "2", memory: "4Gi", gpu: 0, timeoutS: 600, env: { INPUT_URL: "u" } });
    const spec = j.spec!.template.spec!;
    expect(j.metadata!.name).toBe("render-rj-ab12-1");
    expect(spec.automountServiceAccountToken).toBe(false);
    expect(spec.securityContext!.runAsNonRoot).toBe(true);
    expect(j.spec!.template.metadata!.labels!["studio.render"]).toBe("sandbox");
    expect(j.spec!.activeDeadlineSeconds).toBe(600);
  });
});
