// Vòng lặp agent mỏng: gọi mô hình, thực thi tool được phép, dừng khi có kết quả hợp schema hoặc chạm giới hạn.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ZodTypeAny } from "zod";
import { config } from "./config";
import type { AgentDef, AgentRegistry } from "./domain/registry";
import { chat, type ChatMessage, type ToolSpec } from "./llm";
import { TOOLS, type ToolContext } from "./tools";

export interface AgentRun<T> { output: T; costUsd: number; steps: number }

export class BudgetExceeded extends Error {}

export async function runAgent<T>(reg: AgentRegistry, agentId: string, task: string, opts: {
  outputSchema?: ZodTypeAny; virtualKey: string; ctx: ToolContext; model?: string | null; maxUsd?: number;
}): Promise<AgentRun<T>> {
  const def: AgentDef = reg.get(agentId);
  const system = readFileSync(join(config.PROMPTS_DIR, def.prompt.file), "utf8");
  const tools: ToolSpec[] = def.tools.filter((t) => TOOLS[t]).map((t) => TOOLS[t]!.spec);
  const messages: ChatMessage[] = [{ role: "system", content: system }, { role: "user", content: task }];
  const maxUsd = opts.maxUsd ?? def.limits.maxUsd;
  let cost = 0;

  for (let step = 1; step <= def.limits.maxSteps; step++) {
    const r = await chat({ model: opts.model ?? def.model, messages, tools, json: !!opts.outputSchema, virtualKey: opts.virtualKey, tags: { agent: agentId } });
    cost += r.costUsd;
    if (cost > maxUsd) throw new BudgetExceeded(`${agentId} vượt ngân sách ${maxUsd} USD`);
    messages.push(r.message);

    if (r.message.tool_calls?.length) {
      for (const call of r.message.tool_calls) {
        reg.assertTool(agentId, call.function.name); // chặn tool ngoài danh sách cho phép
        const result = await TOOLS[call.function.name]!.run(JSON.parse(call.function.arguments || "{}"), opts.ctx);
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result).slice(0, 20_000) });
      }
      continue;
    }

    if (!opts.outputSchema) return { output: r.message.content as T, costUsd: cost, steps: step };
    const parsed = opts.outputSchema.safeParse(safeJson(r.message.content));
    if (parsed.success) return { output: parsed.data as T, costUsd: cost, steps: step };
    messages.push({ role: "user", content: `Kết quả chưa đúng schema: ${parsed.error.message.slice(0, 1500)}. Trả lại JSON hợp lệ.` });
  }
  throw new Error(`${agentId} hết ${def.limits.maxSteps} bước mà chưa có kết quả`);
}

function safeJson(s: string) {
  try { return JSON.parse(s.replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { return null; }
}
