// Sinh config.yaml cho LiteLLM từ bảng providers/models. Key không bao giờ nằm trong file: chỉ tham chiếu biến môi trường.
import { stringify } from "yaml";

export interface ProviderRow { id: string; kind: string; baseUrl: string | null; secretRef: string; enabled: boolean }
export interface ModelRow { id: string; providerId: string; enabled: boolean }

export function envName(secretRef: string) {
  return secretRef.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
}

export function litellmConfig(providers: ProviderRow[], models: ModelRow[]) {
  const byId = new Map(providers.filter((p) => p.enabled).map((p) => [p.id, p]));
  const model_list = models.filter((m) => m.enabled && byId.has(m.providerId)).map((m) => {
    const p = byId.get(m.providerId)!;
    const name = m.id.includes("/") ? m.id.split("/").slice(1).join("/") : m.id;
    return {
      model_name: m.id,
      litellm_params: { model: `${p.kind}/${name}`, api_key: `os.environ/${envName(p.secretRef)}`, ...(p.baseUrl ? { api_base: p.baseUrl } : {}) },
    };
  });
  return stringify({
    model_list,
    litellm_settings: { drop_params: true, success_callback: ["prometheus"] },
    general_settings: { master_key: "os.environ/LITELLM_MASTER_KEY", database_url: "os.environ/DATABASE_URL" },
  });
}
