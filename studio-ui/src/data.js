// Dữ liệu mẫu và các hàm tiện ích dùng chung (bản mock, chưa nối API).

export const STEPS = [
  { key: "idea", label: "Ý tưởng" },
  { key: "script", label: "Kịch bản" },
  { key: "character", label: "Nhân vật" },
  { key: "scene", label: "Bối cảnh" },
  { key: "storyboard", label: "Phân cảnh" },
  { key: "audio", label: "Âm thanh" },
  { key: "shots", label: "Quay shot" },
  { key: "edit", label: "Dựng" },
  { key: "output", label: "Xuất bản" },
];

// Loại model mỗi bước cần; null = bước không gọi model AI
export const STEP_CAPABILITY = {
  idea: "text",
  script: "text",
  character: "image",
  scene: "image",
  storyboard: "text",
  audio: "voice",
  shots: "video",
  edit: null,
  output: "text",
};

// Cách làm của từng bước: "ai" = model ảnh/video sinh hình, "code" = LLM viết component React/SVG, Remotion render.
// Bước không có ở đây chỉ có một cách là "ai".
export const STEP_ENGINES = {
  character: ["ai", "code"],
  scene: ["ai", "code"],
  shots: ["ai", "code"],
  edit: ["code"],
};
export const ENGINE_LABEL = { ai: "Model AI", code: "Code (Remotion)" };
export const defaultEngine = (key) => STEP_ENGINES[key]?.[0] ?? "ai";
export const stepEngine = (key, step) => step?.engine ?? defaultEngine(key);
// Chế độ code cần một LLM viết code, nên loại model là "text"
export const stepCap = (key, engine) => (engine === "code" ? "text" : STEP_CAPABILITY[key]);

export const PLATFORMS = ["TikTok", "YouTube"];

export const stepLabel = (key) => STEPS.find((s) => s.key === key)?.label ?? key;
export const nowTime = () => new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
export const IDEAS = [
  { id: "i1", title: "Cách gói bánh chưng không bị bở", platform: "TikTok", source: "#bánhchưng", views: "1.2M", growth: "+320%/tuần", score: 87, status: "pending", tags: ["Ẩm thực", "Tết"], note: "", projectId: null },
  { id: "i2", title: "Review tai nghe dưới 1 triệu", platform: "YouTube", source: "Tech trending", views: "480K", growth: "+45%/tuần", score: 72, status: "pending", tags: ["Công nghệ"], note: "", projectId: null },
  { id: "i3", title: "Lịch sử đồng hồ quả lắc", platform: "YouTube", source: "Lịch sử Việt", views: "210K", growth: "+60%/tuần", score: 80, status: "approved", tags: ["Lịch sử"], note: "Hợp format 60 giây", projectId: "prj_0121" },
  { id: "i4", title: "Mèo cam đi chợ Tết", platform: "TikTok", source: "#mèoTết", views: "3.4M", growth: "+500%/tuần", score: 92, status: "approved", tags: ["Thú cưng", "Tết"], note: "", projectId: "prj_0142" },
  { id: "i5", title: "Trò chơi dân gian ngày Tết", platform: "TikTok", source: "#tếtxưa", views: "90K", growth: "+12%/tuần", score: 55, status: "rejected", tags: ["Văn hoá"], note: "Trend đã cũ", projectId: null },
  { id: "i6", title: "Đếm ngược 5 giây trước giao thừa", platform: "TikTok", source: "#giaothừa", views: "600K", growth: "+150%/tuần", score: 78, status: "pending", tags: ["Tết"], note: "", projectId: null },
];

// Ý tưởng mẫu mà nút "Quét ngay" lần lượt thêm vào (mô phỏng Trinh sát)
export const SCAN_POOL = [
  { title: "Mèo cam học gói bánh tét", platform: "TikTok", source: "#mèocam", views: "820K", growth: "+210%/tuần", score: 84, tags: ["Thú cưng", "Tết"] },
  { title: "3 món ăn sáng 5 phút cho học sinh", platform: "YouTube", source: "Ẩm thực nhanh", views: "350K", growth: "+70%/tuần", score: 76, tags: ["Ẩm thực"] },
  { title: "Vì sao pháo hoa có nhiều màu", platform: "YouTube", source: "Khoa học vui", views: "190K", growth: "+95%/tuần", score: 81, tags: ["Khoa học", "Tết"] },
  { title: "Lì xì bằng QR có nên không?", platform: "TikTok", source: "#lìxì", views: "1.1M", growth: "+400%/tuần", score: 88, tags: ["Tết", "Xu hướng"] },
  { title: "Dọn nhà đón Tết trong 60 giây", platform: "TikTok", source: "#dọnnhà", views: "540K", growth: "+130%/tuần", score: 73, tags: ["Đời sống", "Tết"] },
  { title: "Lịch sử chiếc áo dài", platform: "YouTube", source: "Lịch sử Việt", views: "260K", growth: "+40%/tuần", score: 69, tags: ["Lịch sử", "Văn hoá"] },
];
