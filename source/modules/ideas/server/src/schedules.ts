// Đồng bộ scan_config → Temporal Schedule "ideas-scan" và "ideas-expire".
import type { Client } from "@temporalio/client";
import { toCron, type ScheduleCfg } from "./domain/schedule";
import { TASK_QUEUE } from "./config";

export async function syncScanSchedule(client: Client, cfg: ScheduleCfg, timezone = "Asia/Ho_Chi_Minh") {
  const cron = toCron(cfg);
  const handle = client.schedule.getHandle("ideas-scan");
  const exists = await handle.describe().then(() => true, () => false);
  if (!cron) { if (exists) await handle.pause("tắt lịch quét"); return; }
  const spec = { cronExpressions: cron, timezone };
  const action = { type: "startWorkflow" as const, workflowType: "ScanWorkflow", args: ["schedule"], taskQueue: TASK_QUEUE };
  if (exists) {
    await handle.update((prev) => ({ ...prev, spec, action }));
    await handle.unpause();
  } else {
    await client.schedule.create({ scheduleId: "ideas-scan", spec, action });
  }
}

export async function ensureExpireSchedule(client: Client) {
  await client.schedule.create({
    scheduleId: "ideas-expire",
    spec: { cronExpressions: ["0 3 * * *"] },
    action: { type: "startWorkflow", workflowType: "ExpireWorkflow", args: [], taskQueue: TASK_QUEUE },
  }).catch(() => undefined); // đã có
}
