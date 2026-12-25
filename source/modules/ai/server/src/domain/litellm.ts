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
    // Không bật callback "prometheus": bản litellm OSS đang dùng lỗi PrometheusLogger.litellm_requests_metric
    // (tính năng này thuộc bản enterprise). Chi phí đã lấy từ header x-litellm-response-cost.
    litellm_settings: { drop_params: true },
    general_settings: { master_key: "os.environ/LITELLM_MASTER_KEY", database_url: "os.environ/DATABASE_URL" },
  });
}

/**
 * Đổi model gốc sang model tương đương trên OpenRouter (khi chỉ có key OpenRouter).
 * anthropic/claude-sonnet-5-5 -> openrouter/anthropic/claude-sonnet-5.5; openai/gpt-5.5 -> openrouter/openai/gpt-5.5;
 * gemini/gemini-2.5-flash -> openrouter/google/gemini-2.5-flash. Model đã là openrouter/... giữ nguyên.
 */
export function viaOpenRouter(model: string): string {
  const [vendor, ...rest] = model.split("/");
  const name = rest.join("/");
  if (!name || vendor === "openrouter") return model;
  if (vendor === "anthropic") return `openrouter/anthropic/${name.replace(/-(\d+)-(\d+)$/, "-$1.$2")}`;
  if (vendor === "openai") return `openrouter/openai/${name}`;
  if (vendor === "gemini") return `openrouter/google/${name}`;
  return model;
}
