// Danh mục AI model provider (bản mock). Bản thật đọc từ Studio API:
// provider LLM đi qua LiteLLM (key nằm trong LiteLLM), provider ảnh/video/giọng nói
// được worker-media gọi trực tiếp (key nằm trong Secret studio-llm-keys).
// Giá chỉ để minh hoạ; bản thật lấy giá từ LiteLLM.

export const CAPABILITIES = {
  text: "Văn bản (LLM)",
  image: "Ảnh",
  video: "Video",
  voice: "Giọng nói",
};

export const UNIT = { text: "/1M tok", image: "/ảnh", video: "/giây", voice: "/1K ký tự" };

export const GATEWAY = {
  litellm: "Đi qua LiteLLM",
  direct: "worker-media gọi trực tiếp",
};

const m = (id, name, cap, price, enabled = true) => ({ id, name, cap, price, enabled });

export const PROVIDERS = [
  {
    id: "anthropic", name: "Anthropic", logo: "A", gateway: "litellm", needsKey: true, custom: false,
    enabled: true, status: "connected", keyHint: "4f2a", baseUrl: "", latency: 340, checkedAt: "09:05", lastError: null,
    spend: 3.12, limit: 50,
    models: [
      m("anthropic/claude-opus-5-5", "Claude Opus 5.5", "text", "$15 / $75"),
      m("anthropic/claude-sonnet-5-5", "Claude Sonnet 5.5", "text", "$3 / $15"),
      m("anthropic/claude-haiku-5-5", "Claude Haiku 5.5", "text", "$1 / $5", false),
    ],
  },
  {
    id: "openai", name: "OpenAI", logo: "G", gateway: "litellm", needsKey: true, custom: false,
    enabled: true, status: "connected", keyHint: "9c1e", baseUrl: "", latency: 410, checkedAt: "09:05", lastError: null,
    spend: 1.06, limit: 30,
    models: [
      m("openai/gpt-5", "GPT-5", "text", "$1.25 / $10"),
      m("openai/gpt-5-mini", "GPT-5 mini", "text", "$0.25 / $2"),
      m("openai/gpt-image-1", "GPT Image 1", "image", "$0.04", false),
    ],
  },
  {
    id: "openrouter", name: "OpenRouter", logo: "OR", gateway: "litellm", needsKey: true, custom: false,
    enabled: true, status: "connected", keyHint: "77ab", baseUrl: "", latency: 520, checkedAt: "08:50", lastError: null,
    spend: 0.42, limit: 20,
    models: [
      m("openrouter/google/gemini-2.5-flash", "Gemini 2.5 Flash", "text", "$0.30 / $2.50"),
      m("openrouter/deepseek/deepseek-chat-v3", "DeepSeek V3", "text", "$0.27 / $1.10", false),
    ],
  },
  {
    id: "gemini", name: "Google Gemini", logo: "GM", gateway: "litellm", needsKey: true, custom: false,
    enabled: true, status: "missing", keyHint: "", baseUrl: "", latency: null, checkedAt: null, lastError: null,
    spend: 0, limit: 20,
    models: [
      m("gemini/gemini-2.5-pro", "Gemini 2.5 Pro", "text", "$1.25 / $10"),
      m("gemini/gemini-2.5-flash", "Gemini 2.5 Flash", "text", "$0.30 / $2.50"),
    ],
  },
  {
    id: "fal", name: "fal.ai", logo: "fal", gateway: "direct", needsKey: true, custom: false,
    enabled: true, status: "connected", keyHint: "d03b", baseUrl: "", latency: 280, checkedAt: "09:02", lastError: null,
    spend: 4.76, limit: 40,
    models: [
      m("fal/flux-kontext", "FLUX.1 Kontext", "image", "$0.04"),
      m("fal/flux-pro", "FLUX.1 Pro", "image", "$0.05"),
    ],
  },
  {
    id: "kling", name: "Kling", logo: "K", gateway: "direct", needsKey: true, custom: false,
    enabled: true, status: "connected", keyHint: "a812", baseUrl: "", latency: 690, checkedAt: "08:44", lastError: null,
    spend: 3.9, limit: 60,
    models: [
      m("kling/v2-1", "Kling 2.1", "video", "$0.28"),
      m("kling/v2-1-master", "Kling 2.1 Master", "video", "$0.56", false),
    ],
  },
  {
    id: "runway", name: "Runway", logo: "R", gateway: "direct", needsKey: true, custom: false,
    enabled: true, status: "missing", keyHint: "", baseUrl: "", latency: null, checkedAt: null, lastError: null,
    spend: 0, limit: 40,
    models: [m("runway/gen-4", "Gen-4", "video", "$0.25")],
  },
  {
    id: "vertex", name: "Google Veo (Vertex AI)", logo: "V", gateway: "direct", needsKey: true, custom: false,
    enabled: true, status: "error", keyHint: "51d0", baseUrl: "", latency: null, checkedAt: "07:58",
    lastError: "401 Unauthorized: API key đã hết hạn", simulateError: "401 Unauthorized: API key đã hết hạn",
    spend: 1.2, limit: 40,
    models: [m("vertex/veo-3", "Veo 3", "video", "$0.40")],
  },
  {
    id: "elevenlabs", name: "ElevenLabs", logo: "11", gateway: "direct", needsKey: true, custom: false,
    enabled: true, status: "connected", keyHint: "e6f9", baseUrl: "", latency: 230, checkedAt: "09:01", lastError: null,
    spend: 0.4, limit: 15,
    models: [
      m("elevenlabs/multilingual-v2", "Multilingual v2", "voice", "$0.30"),
      m("elevenlabs/flash-v2-5", "Flash v2.5", "voice", "$0.15"),
    ],
  },
  {
    id: "comfyui", name: "ComfyUI tự host", logo: "C", gateway: "direct", needsKey: false, custom: true,
    enabled: false, status: "unverified", keyHint: "", baseUrl: "http://comfyui.studio-render:8188", latency: null, checkedAt: null, lastError: null,
    spend: 0, limit: 0,
    models: [
      m("comfyui/wan-2-2", "Wan 2.2 (GPU nội bộ)", "video", "$0"),
      m("comfyui/flux-dev", "FLUX.1 dev (GPU nội bộ)", "image", "$0"),
    ],
  },
];

export const DEFAULTS = {
  idea: { engine: "ai", model: "openrouter/google/gemini-2.5-flash", fallback: "" },
  script: { engine: "ai", model: "anthropic/claude-sonnet-5-5", fallback: "openai/gpt-5" },
  character: { engine: "ai", model: "fal/flux-kontext", fallback: "" },
  scene: { engine: "ai", model: "fal/flux-pro", fallback: "fal/flux-kontext" },
  storyboard: { engine: "ai", model: "openai/gpt-5", fallback: "anthropic/claude-sonnet-5-5" },
  audio: { engine: "ai", model: "elevenlabs/multilingual-v2", fallback: "" },
  shots: { engine: "ai", model: "kling/v2-1", fallback: "runway/gen-4" },
  edit: { engine: "code", model: "anthropic/claude-sonnet-5-5", fallback: "openai/gpt-5", tool: "remotion-k8s" },
  output: { engine: "ai", model: "openai/gpt-5", fallback: "" },
};

// Trạng thái hiển thị: tắt thì luôn là "disabled"
export const providerState = (p) => (p.enabled ? p.status : "disabled");

export const PROVIDER_STATE = {
  connected: { badge: "approved", label: "Đã kết nối" },
  unverified: { badge: "awaiting", label: "Chưa kiểm tra" },
  error: { badge: "failed", label: "Lỗi kết nối" },
  missing: { badge: "draft", label: "Chưa có API key" },
  disabled: { badge: "draft", label: "Đã tắt" },
};

// Provider dùng được: đang bật, đã có key (hoặc không cần key) và không lỗi
export const isUsable = (p) => p.enabled && (p.status === "connected" || p.status === "unverified");

export const usableModels = (providers, cap) =>
  providers.filter(isUsable).flatMap((p) => p.models.filter((x) => x.enabled && x.cap === cap).map((x) => ({ ...x, provider: p })));

export const findModel = (providers, id) => {
  for (const p of providers) {
    const x = p.models.find((mm) => mm.id === id);
    if (x) return { ...x, provider: p };
  }
  return null;
};

export const slugify = (s) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "provider";
