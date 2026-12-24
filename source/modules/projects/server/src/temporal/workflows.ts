import { ParentClosePolicy, condition, defineSignal, proxyActivities, setHandler, sleep, startChild } from "@temporalio/workflow";
import type { EventData } from "@studio/contracts";
import type * as acts from "./activities";

const a = proxyActivities<typeof acts>({ startToCloseTimeout: "10 minutes", retry: { maximumAttempts: 5 } });
const upload = proxyActivities<typeof acts>({ startToCloseTimeout: "60 minutes", heartbeatTimeout: "2 minutes", retry: { maximumAttempts: 3 } });

type Pkg = { title: string; description: string; hashtags: string[]; hookVariants: string[] };
type Approval = { accountIds: string[]; scheduledAt?: string; privacy?: "public" | "unlisted" | "private"; by: string };
export const publisherDone = defineSignal<[{ ok: boolean; output?: Pkg; error?: string }]>("publisher_done");
export const publishApproved = defineSignal<[Approval]>("publish_approved");

export async function ReleaseWorkflow(d: EventData<"ProductionCompleted.v1">): Promise<void> {
  let pkg: { ok: boolean; output?: Pkg } | undefined;
  let approval: Approval | undefined;
  setHandler(publisherDone, (r) => { pkg = r; });
  setHandler(publishApproved, (r) => { approval = r; });

  await a.copyRenditions(d);
  await a.requestPublisher(d.projectId);
  // Publisher lỗi hoặc quá hạn: người tự viết gói đăng trên UI rồi bấm Đăng.
  if ((await condition(() => pkg !== undefined, "30 minutes")) && pkg?.ok && pkg.output) await a.savePackage(d.projectId, pkg.output);

  await condition(() => approval !== undefined); // đăng luôn cần người
  const ok = approval!;
  if (ok.scheduledAt) {
    const wait = new Date(ok.scheduledAt).getTime() - Date.now();
    if (wait > 0) await sleep(wait);
  }
  for (const acc of ok.accountIds) {
    const postId = await upload.uploadPost(d.projectId, acc, ok.privacy);
    await startChild(MetricsWorkflow, { workflowId: `metrics-${postId}`, args: [postId], parentClosePolicy: ParentClosePolicy.ABANDON });
  }
  await a.finishRelease(d.projectId);
}

export async function MetricsWorkflow(postId: string): Promise<void> {
  await sleep("24 hours");
  await a.collectMetrics(postId, "24h");
  await sleep("6 days");
  await a.collectMetrics(postId, "7d");
}
