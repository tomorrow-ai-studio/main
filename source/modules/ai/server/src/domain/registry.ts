// Registry agent từ agents/*.yaml. Quyền dùng tool được kiểm tra trong code, không dựa vào prompt.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";

export const AgentDef = z.object({
  id: z.string(),
  role: z.string(),
  model: z.string(),
  /** Critic phải dùng provider khác agent tạo ra sản phẩm */
  provider: z.string(),
  tools: z.array(z.string()).default([]),
  limits: z.object({ maxSteps: z.number().int().default(12), maxUsd: z.number().default(1), timeoutS: z.number().int().default(600) }).default({}),
  prompt: z.object({ file: z.string(), version: z.string() }),
  /** Chỉ có ở agent dùng được qua AgentJob */
  jobContract: z.string().optional(),
});
export type AgentDef = z.infer<typeof AgentDef>;

export class AgentRegistry {
  private map = new Map<string, AgentDef>();
  constructor(defs: AgentDef[]) { for (const d of defs) this.map.set(d.id, d); }

  static fromDir(dir: string) {
    const defs = readdirSync(dir).filter((f) => f.endsWith(".yaml")).map((f) => AgentDef.parse(parse(readFileSync(join(dir, f), "utf8"))));
    return new AgentRegistry(defs);
  }

  get(id: string) {
    const d = this.map.get(id);
    if (!d) throw new Error(`agent không tồn tại: ${id}`);
    return d;
  }

  all() { return [...this.map.values()]; }

  assertTool(agentId: string, tool: string) {
    if (!this.get(agentId).tools.includes(tool)) throw new ToolDenied(agentId, tool);
  }

  /** Chọn critic khác provider với agent tạo. */
  criticFor(authorId: string) {
    const author = this.get(authorId);
    const c = this.all().find((d) => d.role === "critic" && d.provider !== author.provider);
    if (!c) throw new Error(`không có critic khác provider với ${authorId}`);
    return c;
  }
}

export class ToolDenied extends Error {
  constructor(public agent: string, public tool: string) { super(`${agent} không được dùng tool ${tool}`); }
}
