// Đồng bộ cấu hình LiteLLM trong cluster:
//  - key provider nhập trên UI → Secret ai-provider-keys (key = envName(secretRef)); DB chỉ giữ keyHint 4 ký tự cuối
//  - bảng providers/models → ConfigMap ai-litellm-config (config.yaml) → rollout lại Deployment litellm
import { CoreV1Api, AppsV1Api, KubeConfig, PatchStrategy, setHeaderOptions } from "@kubernetes/client-node";

// client-node 2.x bỏ qua header truyền kiểu cũ; phải dùng middleware setHeaderOptions.
const mergePatch = () => setHeaderOptions("Content-Type", PatchStrategy.MergePatch);
import { config } from "./config";
import { db, log } from "./deps";
import { models, providers } from "./db/schema";
import { envName, litellmConfig } from "./domain/litellm";

let clients: { core: CoreV1Api; apps: AppsV1Api } | undefined;
function k8s() {
  if (clients) return clients;
  const kc = new KubeConfig();
  kc.loadFromDefault();
  clients = { core: kc.makeApiClient(CoreV1Api), apps: kc.makeApiClient(AppsV1Api) };
  return clients;
}
const ns = () => config.RENDER_NAMESPACE;

export const keyHint = (key: string) => `…${key.slice(-4)}`;

/** Ghi key vào Secret. Không bao giờ log hay trả key ra ngoài. */
export async function storeProviderKey(secretRef: string, apiKey: string) {
  const name = config.PROVIDER_SECRET;
  const data = { [envName(secretRef)]: Buffer.from(apiKey).toString("base64") };
  try {
    await k8s().core.readNamespacedSecret({ name, namespace: ns() });
    await k8s().core.patchNamespacedSecret({ name, namespace: ns(), body: { data } }, mergePatch());
  } catch {
    await k8s().core.createNamespacedSecret({ namespace: ns(), body: { metadata: { name }, type: "Opaque", data } });
  }
}

export async function syncLitellm() {
  const yaml = litellmConfig(await db.select().from(providers), await db.select().from(models));
  const name = config.LITELLM_CONFIGMAP;
  try {
    await k8s().core.readNamespacedConfigMap({ name, namespace: ns() });
    await k8s().core.replaceNamespacedConfigMap({ name, namespace: ns(), body: { metadata: { name }, data: { "config.yaml": yaml } } });
  } catch {
    await k8s().core.createNamespacedConfigMap({ namespace: ns(), body: { metadata: { name }, data: { "config.yaml": yaml } } });
  }
  // Đổi annotation để Deployment litellm khởi động lại với config mới
  await k8s().apps.patchNamespacedDeployment(
    { name: "litellm", namespace: ns(), body: { spec: { template: { metadata: { annotations: { "studio/config-at": new Date().toISOString() } } } } } },
    mergePatch(),
  ).catch((e) => log.warn({ err: String(e) }, "không rollout được litellm"));
}

/** Kiểm tra provider: gọi một model text của provider qua LiteLLM với 1 token. */
export async function testProvider(modelId: string) {
  const res = await fetch(`${config.LITELLM_URL}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${config.LITELLM_KEY}` },
    body: JSON.stringify({ model: modelId, messages: [{ role: "user", content: "ping" }], max_tokens: 1 }),
  });
  return { ok: res.ok, status: res.status, error: res.ok ? null : (await res.text()).slice(0, 300) };
}
