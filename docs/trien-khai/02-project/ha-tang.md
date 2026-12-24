# 02 Project: thành phần trên k8s

Thuộc module [02 Project](README.md). Hạ tầng chung ở [nen-tang-chung.md](../nen-tang-chung.md).

## Namespace `scs-projects`

| Thành phần | Loại | Việc |
|---|---|---|
| `projects-web` | Deployment nginx | SPA dưới `/projects/` |
| `projects-api` | Deployment Node/Fastify, 2 replica | REST + SSE, consumer sự kiện từ AI và Ý tưởng, outbox relay, OAuth callback nền tảng |
| `projects-worker` | Deployment, Temporal worker (namespace `projects`) | `ReleaseWorkflow` (chép bản xuất, chờ duyệt, đăng), `MetricsWorkflow` (hẹn 24h, 7 ngày), hàng chờ dự án |
| `pg-projects` | CNPG Cluster | Dữ liệu module |
| Bucket `projects` | MinIO | Bản xuất cuối, thumbnail đã duyệt, bản chép phục vụ đăng bài |

- SSE: `projects-api` nghe NATS và đẩy tới trình duyệt; nhiều replica thì mỗi replica tự subscribe (không cần sticky session vì mỗi kết nối SSE gắn với một replica trong suốt phiên).
- Secret: `projects-platform-oauth` (client id/secret YouTube, TikTok), khoá mã hoá token tài khoản. Không có key provider model.

## NetworkPolicy

| Hướng | Cho phép |
|---|---|
| Vào | `platform-edge` → `projects-web`, `projects-api` |
| Ra | NATS, Temporal, `pg-projects`, MinIO; `projects-worker` → API YouTube, TikTok (đăng bài, số liệu); MinIO tải bản xuất từ bucket AI qua URL ký sẵn có trong sự kiện |

## Tài nguyên ước tính (dev)

| Thành phần | CPU / RAM |
|---|---|
| projects-web | 10m / 32Mi |
| projects-api | 200m / 384Mi |
| projects-worker | 100m / 256Mi |
| pg-projects | 100m / 256Mi |
