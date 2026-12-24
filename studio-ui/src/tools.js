// Instance công cụ vẽ/render cho chế độ "code" (bản mock). Bản thật: worker-render đăng ký instance
// và gửi heartbeat; Studio API lưu cấu hình. Code do LLM viết chỉ chạy trong các instance này.

export const TOOL_TYPES = {
  remotion: "Remotion",
  "motion-canvas": "Motion Canvas",
  resvg: "SVG still (resvg)",
};

export const RUNTIMES = {
  "k8s-job": "K8s Job trong cluster",
  server: "Server render riêng",
};

export const TOOL_STATE = {
  online: { badge: "approved", label: "Sẵn sàng" },
  busy: { badge: "running", label: "Đang render" },
  unchecked: { badge: "awaiting", label: "Chưa kiểm tra" },
  error: { badge: "failed", label: "Lỗi" },
  disabled: { badge: "draft", label: "Đã tắt" },
};

export const toolState = (t) => (!t.enabled ? "disabled" : t.status === "online" && t.running > 0 ? "busy" : t.status);
export const isToolUsable = (t) => t.enabled && (t.status === "online" || t.status === "unchecked");

const BASE_PACKAGES = ["react", "remotion", "@remotion/shapes", "@remotion/paths", "@remotion/noise", "@studio/rig"];

export const TOOLS = [
  {
    id: "remotion-k8s", name: "Remotion · cluster", type: "remotion", runtime: "k8s-job", endpoint: "",
    nodeSelector: "", gpu: false, concurrency: 4, cpu: "2", memory: "4Gi", timeoutMin: 20,
    enabled: true, status: "online", running: 1, queued: 2, renderMs: 2400, checkedAt: "10:40", lastError: null,
    packages: BASE_PACKAGES,
  },
  {
    id: "remotion-gpu", name: "Remotion · lab-pc GPU", type: "remotion", runtime: "k8s-job", endpoint: "",
    nodeSelector: "kubernetes.io/hostname=lab-pc", gpu: true, concurrency: 2, cpu: "4", memory: "8Gi", timeoutMin: 30,
    enabled: true, status: "error", running: 0, queued: 0, renderMs: null, checkedAt: "09:15",
    lastError: "Không có node khớp nodeSelector (lab-pc đang tắt)", simulateError: "Không có node khớp nodeSelector (lab-pc đang tắt)",
    packages: [...BASE_PACKAGES, "@remotion/three"],
  },
  {
    id: "resvg", name: "Ảnh tĩnh nhanh (sheet nhân vật)", type: "resvg", runtime: "k8s-job", endpoint: "",
    nodeSelector: "", gpu: false, concurrency: 8, cpu: "500m", memory: "512Mi", timeoutMin: 2,
    enabled: true, status: "online", running: 0, queued: 0, renderMs: 180, checkedAt: "10:38", lastError: null,
    packages: ["react", "@studio/rig"],
  },
  {
    id: "motion-canvas", name: "Motion Canvas · thử nghiệm", type: "motion-canvas", runtime: "server", endpoint: "http://motion-canvas.studio-render:9000",
    nodeSelector: "", gpu: false, concurrency: 1, cpu: "2", memory: "2Gi", timeoutMin: 20,
    enabled: false, status: "unchecked", running: 0, queued: 0, renderMs: null, checkedAt: null, lastError: null,
    packages: ["@motion-canvas/core", "@motion-canvas/2d"],
  },
];
