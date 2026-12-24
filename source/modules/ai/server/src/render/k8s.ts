// Tạo và theo dõi K8s Job render. Pod render không có credential: chỉ nhận URL ký sẵn (đọc input, ghi output/log).
import { BatchV1Api, CoreV1Api, KubeConfig, type V1Job } from "@kubernetes/client-node";
import { config } from "../config";

let api: { batch: BatchV1Api; core: CoreV1Api } | undefined;
function k8s() {
  if (api) return api;
  const kc = new KubeConfig();
  kc.loadFromDefault(); // trong cluster: ServiceAccount ai (Role ai-render)
  api = { batch: kc.makeApiClient(BatchV1Api), core: kc.makeApiClient(CoreV1Api) };
  return api;
}

export interface RenderSpec {
  jobId: string;
  image?: string;
  cpu: string; memory: string; gpu: number; timeoutS: number;
  env: Record<string, string>;
}

export const jobName = (jobId: string) => `render-${jobId.replace(/[^a-z0-9-]/gi, "-").toLowerCase()}`;

export function buildJob(s: RenderSpec): V1Job {
  const limits: Record<string, string> = { cpu: s.cpu, memory: s.memory };
  if (s.gpu > 0) limits["nvidia.com/gpu"] = String(s.gpu);
  return {
    apiVersion: "batch/v1",
    kind: "Job",
    metadata: { name: jobName(s.jobId), labels: { "app.kubernetes.io/name": "ai", "app.kubernetes.io/component": "render-job", "studio.render": "sandbox", "studio.render/job": s.jobId } },
    spec: {
      backoffLimit: 0,
      activeDeadlineSeconds: s.timeoutS,
      ttlSecondsAfterFinished: 3600,
      template: {
        metadata: { labels: { "studio.render": "sandbox", "studio.render/job": s.jobId } },
        spec: {
          restartPolicy: "Never",
          automountServiceAccountToken: false,
          imagePullSecrets: [{ name: process.env.RENDER_PULL_SECRET ?? "ghcr-pull" }],
          enableServiceLinks: false,
          securityContext: { runAsNonRoot: true, runAsUser: 1000, fsGroup: 1000, seccompProfile: { type: "RuntimeDefault" } },
          containers: [{
            name: "render",
            image: s.image ?? config.RENDER_IMAGE,
            env: Object.entries(s.env).map(([name, value]) => ({ name, value })),
            resources: { requests: { cpu: s.cpu, memory: s.memory }, limits },
            securityContext: { allowPrivilegeEscalation: false, capabilities: { drop: ["ALL"] } },
          }],
        },
      },
    },
  };
}

export async function createJob(s: RenderSpec) {
  await k8s().batch.createNamespacedJob({ namespace: config.RENDER_NAMESPACE, body: buildJob(s) });
}

export type JobPhase = "running" | "succeeded" | "failed" | "missing";

export async function jobPhase(jobId: string): Promise<JobPhase> {
  try {
    const j = await k8s().batch.readNamespacedJobStatus({ name: jobName(jobId), namespace: config.RENDER_NAMESPACE });
    if ((j.status?.succeeded ?? 0) > 0) return "succeeded";
    if ((j.status?.failed ?? 0) > 0 || j.status?.conditions?.some((c) => c.type === "Failed" && c.status === "True")) return "failed";
    return "running";
  } catch {
    return "missing";
  }
}

/** 4000 ký tự cuối của log pod (lỗi tsc, lỗi render). */
export async function jobLogs(jobId: string): Promise<string> {
  const pods = await k8s().core.listNamespacedPod({ namespace: config.RENDER_NAMESPACE, labelSelector: `studio.render/job=${jobId}` });
  const pod = pods.items[0]?.metadata?.name;
  if (!pod) return "";
  const log = await k8s().core.readNamespacedPodLog({ name: pod, namespace: config.RENDER_NAMESPACE, tailLines: 200 });
  return String(log).slice(-4000);
}
