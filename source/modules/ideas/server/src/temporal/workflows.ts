// Workflow của module Ý tưởng (chạy trong sandbox Temporal: không I/O trực tiếp).
import { condition, defineSignal, proxyActivities, setHandler, workflowInfo } from "@temporalio/workflow";
import type * as acts from "./activities";
import type { ScoutOutput } from "@studio/contracts";

const a = proxyActivities<typeof acts>({ startToCloseTimeout: "5 minutes", retry: { maximumAttempts: 5 } });

export interface AgentJobResult { ok: boolean; output?: ScoutOutput; error?: string }
export const agentJobDone = defineSignal<[AgentJobResult]>("agent_job_done");

export async function ScanWorkflow(trigger: "schedule" | "manual", timeoutMin = 30): Promise<number> {
  const scanId = workflowInfo().workflowId;
  let result: AgentJobResult | undefined;
  setHandler(agentJobDone, (r) => { result = r; });

  const { cfg, niches } = await a.startScan(scanId, trigger);
  if (!cfg) { await a.failScan(scanId, "chưa có scan_config"); return 0; }
  const raw = await a.fetchTrends(cfg.platforms, niches, 25);
  // Không có trend thì dừng ngay: gọi scout với danh sách rỗng chỉ tốn tiền model.
  if (raw.length === 0) { await a.failEmptyScan(scanId, cfg.platforms, niches.length); return 0; }
  const rawUrl = await a.storeRaw(scanId, raw);
  await a.requestScout(scanId, rawUrl, niches.map((n) => n.name), cfg.minScore, cfg.maxPerScan * 2);

  const got = await condition(() => result !== undefined, `${timeoutMin} minutes`);
  if (!got || !result) { await a.failScan(scanId, "scout quá hạn"); return 0; }
  if (!result.ok || !result.output) { await a.failScan(scanId, result.error ?? "scout lỗi"); return 0; }
  return a.saveIdeas(scanId, result.output, cfg.minScore, cfg.maxPerScan);
}

export async function ExpireWorkflow(): Promise<number> {
  return a.expireIdeas();
}
