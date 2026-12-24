# 03 AI: thành phần trên k8s

Thuộc module [03 AI provider và AI orchestration](README.md). Hạ tầng chung ở [nen-tang-chung.md](../nen-tang-chung.md).

## Namespace `scs-ai`

| Thành phần | Phần | Loại | Việc |
|---|---|---|---|
| `ai-web` | tất cả | Deployment nginx | SPA dưới `/ai/` |
| `ai-api` | tất cả | Deployment Node/Fastify, 2 replica | REST cho web, `/ai/media/*`, consumer sự kiện, outbox relay, sinh cấu hình LiteLLM |
| `litellm` | A | Deployment 2 replica, ghim tag | Proxy chuẩn OpenAI, virtual key, ngân sách, log chi phí |
| `media-worker` | A | Deployment, Temporal queue `media` | Gọi provider ảnh, video, TTS (tạo job + poll lâu), tải kết quả vào bucket |
| `director-worker` | B | Deployment, queue `director` | `DirectorWorkflow` mỗi dự án |
| `agent-worker` | B | Deployment, queue `agents`, KEDA scale theo hàng đợi (G5) | `AgentTaskWorkflow`, `AgentJobWorkflow`, tool nhẹ |
| `render-dispatcher` | C | Deployment 1 replica (leader election) | Chọn instance, tạo K8s Job trong `scs-ai-sandbox`, theo dõi |
| `pg-ai` | tất cả | CNPG, pgvector | Provider, model, agent, lượt chạy, task, artifact, công cụ vẽ, bộ nhớ, chi phí; database riêng `litellm` |
| Bucket `ai` | B, C | MinIO | `workspace/{project_id}/…` (artifact làm việc theo cấu trúc thư mục ở thiet-ke-project.md mục 3.3), `jobs/…`, `renders/…` |

Temporal namespace `ai`. Kết quả gọi model nằm trong lịch sử Temporal: replay không gọi lại, không tốn tiền.

## Namespace `scs-ai-sandbox`

Chạy code do agent viết (component React/SVG, composition Remotion):

| Biện pháp | Cấu hình |
|---|---|
| Không mạng | NetworkPolicy chặn mọi egress trừ MinIO (tải input, đẩy output qua URL ký sẵn) |
| Quyền tối thiểu | Không root, `readOnlyRootFilesystem`, chỉ ghi `/out`, `/tmp` (emptyDir), không mount ServiceAccount token |
| Giới hạn | `ResourceQuota`, `LimitRange`, `activeDeadlineSeconds` theo instance |
| Chặn import lạ | Runner chạy `tsc --noEmit` với allowlist (`react`, `remotion`, `@remotion/*`, thư viện component studio) trước khi render |
| GPU (tuỳ chọn) | `nodeSelector gpu=true` + toleration |

Image `studio-ai-render-runner`: Node, Chromium, Remotion, thư viện component studio. `render-dispatcher` chỉ có quyền tạo/xem/xoá Job trong namespace này.

## Bí mật

| Secret | Ai đọc |
|---|---|
| `ai-provider-keys` | `litellm`, `media-worker`. `ai-api` ghi khi người sửa key trên UI (ServiceAccount chỉ quyền trên Secret này); DB chỉ giữ 4 ký tự cuối |
| `ai-litellm-master` | `ai-api` (tạo virtual key) |

`director-worker`, `agent-worker` chỉ dùng virtual key LiteLLM, không thấy key provider.

## NetworkPolicy

| Hướng | Cho phép |
|---|---|
| Vào | `platform-edge` → `ai-web`, `ai-api` |
| Ra internet | Chỉ `litellm`, `media-worker` (provider). Các thành phần khác không ra internet |
| Nội bộ | workers → `litellm`, NATS, Temporal, `pg-ai`, MinIO; `render-dispatcher` → Kubernetes API |

## Tài nguyên ước tính (dev)

| Thành phần | CPU / RAM |
|---|---|
| ai-web | 10m / 32Mi |
| ai-api | 200m / 384Mi |
| litellm | 200m / 512Mi |
| director-worker, agent-worker, media-worker | 100–300m / 256–512Mi mỗi cái |
| render-dispatcher | 50m / 128Mi |
| Job render | 1–2 CPU / 2–4Gi mỗi job |
| pg-ai | 200m / 512Mi |
