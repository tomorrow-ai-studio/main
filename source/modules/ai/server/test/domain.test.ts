import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { defaultPlan, depsMet, isComplete, readyTasks, reopen, settleMilestones, type Plan } from "../src/domain/planner";
import { AgentRegistry, ToolDenied } from "../src/domain/registry";
import { envName, litellmConfig, viaOpenRouter } from "../src/domain/litellm";
import { pickTool } from "../src/render/pick";

const done = (p: Plan, ...kinds: string[]): Plan => ({ ...p, tasks: p.tasks.map((t) => (kinds.includes(t.kind) ? { ...t, state: "done" } : t)) });
const guard = () => ({ criticScore: 8, spentUsd: 1, budgetUsd: 15, returns: 0 });

describe("planner", () => {
  it("kế hoạch mặc định không gồm việc của Project", () => {
    const p = defaultPlan();
    expect(p.tasks.map((t) => t.kind)).not.toContain("publish");
    expect(p.tasks.find((t) => t.kind === "edit")?.engine).toBe("code");
    expect(readyTasks(p)).toEqual(["brief"]);
  });

  it("task chờ mốc khoá", () => {
    let p = done(defaultPlan(), "brief");
    expect(depsMet(p, "script")).toBe(false);
    p = { ...p, milestones: { ...p.milestones, brief_lock: "locked" } };
    expect(readyTasks(p)).toEqual(["script"]);
  });

  it("mốc human → hỏi người; director → tự khoá; luật an toàn", () => {
    const p = done(defaultPlan(), "brief", "style", "characters", "scenes");
    expect(settleMilestones(p, {}, guard)).toEqual([
      { type: "ask_human", milestone: "brief_lock" },
      { type: "auto_lock", milestone: "design_lock" },
    ]);
    const low = settleMilestones(p, {}, () => ({ ...guard(), criticScore: 4 }));
    expect(low[1]).toMatchObject({ type: "escalate", milestone: "design_lock" });
    const auto = settleMilestones(p, { brief_lock: "auto" }, () => ({ ...guard(), spentUsd: 13 }));
    expect(auto[0]).toMatchObject({ type: "escalate", reason: "vượt 80% ngân sách" });
  });

  it("mở lại mốc khi chấp nhận thay đổi", () => {
    let p = done(defaultPlan(), "brief", "script", "style");
    p = { ...p, milestones: { ...p.milestones, brief_lock: "locked", script_lock: "locked", design_lock: "locked" } };
    const r = reopen(p, ["script_lock"]);
    expect(r.milestones.brief_lock).toBe("locked");
    expect(r.milestones.design_lock).toBe("open");
    expect(r.tasks.find((t) => t.kind === "script")?.state).toBe("todo");
    expect(r.tasks.find((t) => t.kind === "brief")?.state).toBe("done");
    expect(isComplete(r)).toBe(false);
  });
});

describe("registry", () => {
  const reg = AgentRegistry.fromDir(fileURLToPath(new URL("../agents", import.meta.url)));
  it("kiểm tra quyền tool trong code", () => {
    expect(() => reg.assertTool("scout", "render_remotion")).toThrow(ToolDenied);
    expect(() => reg.assertTool("editor", "render_remotion")).not.toThrow();
  });
  it("critic khác provider", () => {
    expect(reg.criticFor("screenwriter").provider).not.toBe("anthropic");
    expect(reg.criticFor("audio").provider).not.toBe("openai");
  });
  it("agent dùng qua AgentJob có contract", () => {
    expect(reg.get("scout").jobContract).toBe("scout.v1");
    expect(reg.get("publisher").jobContract).toBe("publisher.v1");
  });
});

describe("litellm config", () => {
  it("không chứa key, chỉ tham chiếu env", () => {
    const y = litellmConfig(
      [{ id: "p1", kind: "anthropic", baseUrl: null, secretRef: "anthropic-key", enabled: true }, { id: "p2", kind: "openai", baseUrl: null, secretRef: "x", enabled: false }],
      [{ id: "anthropic/claude-sonnet-5-5", providerId: "p1", enabled: true }, { id: "openai/gpt-5", providerId: "p2", enabled: true }],
    );
    const c = parse(y);
    expect(c.model_list).toHaveLength(1);
    expect(c.model_list[0].litellm_params).toEqual({ model: "anthropic/claude-sonnet-5-5", api_key: "os.environ/ANTHROPIC_KEY" });
    expect(envName("anthropic-key")).toBe("ANTHROPIC_KEY");
  });
  it("openrouter giữ nguyên <hãng>/<model> sau tiền tố", () => {
    const c = parse(litellmConfig(
      [{ id: "openrouter", kind: "openrouter", baseUrl: null, secretRef: "openrouter", enabled: true }],
      [{ id: "openrouter/anthropic/claude-sonnet-5.5", providerId: "openrouter", enabled: true }],
    ));
    expect(c.model_list[0]).toEqual({ model_name: "openrouter/anthropic/claude-sonnet-5.5",
      litellm_params: { model: "openrouter/anthropic/claude-sonnet-5.5", api_key: "os.environ/OPENROUTER" } });
  });
});

describe("viaOpenRouter", () => {
  it("đổi model gốc sang slug OpenRouter", () => {
    expect(viaOpenRouter("anthropic/claude-sonnet-5-5")).toBe("openrouter/anthropic/claude-sonnet-5.5");
    expect(viaOpenRouter("openai/gpt-5-mini")).toBe("openrouter/openai/gpt-5-mini");
    expect(viaOpenRouter("gemini/gemini-2.5-flash")).toBe("openrouter/google/gemini-2.5-flash");
    expect(viaOpenRouter("openrouter/openai/gpt-5")).toBe("openrouter/openai/gpt-5");
  });
});

describe("render", () => {
  it("chọn công cụ còn slot, rảnh nhất", () => {
    const tools = [
      { id: "a", kind: "remotion", enabled: true, concurrency: 2 },
      { id: "b", kind: "remotion", enabled: true, concurrency: 4 },
      { id: "c", kind: "remotion", enabled: false, concurrency: 9 },
    ];
    expect(pickTool(tools, "remotion", { a: 1, b: 1 })?.id).toBe("b");
    expect(pickTool(tools, "remotion", { a: 2, b: 4 })).toBeUndefined();
    expect(pickTool(tools, "ffmpeg", {})).toBeUndefined();
  });
});

describe("catalog", () => {
  it("model retired không còn trong MODELS, model thay thế phải có trong MODELS", async () => {
    const { MODELS, RETIRED_MODELS } = await import("../src/domain/catalog");
    const ids = new Set(MODELS.map((m) => m.id));
    for (const [old, next] of Object.entries(RETIRED_MODELS)) {
      expect(ids.has(old as never)).toBe(false);
      expect(next).not.toBe(old);
      if (next) expect(ids.has(next as never)).toBe(true);
    }
  });
});

describe("image", () => {
  it("chọn API theo model", async () => {
    const { imageApi } = await import("../src/domain/image");
    expect(imageApi("openai/gpt-image-2")).toBe("images");
    expect(imageApi("openrouter/google/gemini-3.1-flash-image")).toBe("chat");
  });
  it("tách data URI", async () => {
    const { parseDataUri } = await import("../src/domain/image");
    const r = parseDataUri(`data:image/jpeg;base64,${Buffer.from("abc").toString("base64")}`);
    expect(r.mime).toBe("image/jpeg");
    expect(r.data.toString()).toBe("abc");
    expect(() => parseDataUri("https://x/y.png")).toThrow();
  });
});
