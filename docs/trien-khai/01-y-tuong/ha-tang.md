# 01 Ý tưởng: thành phần trên k8s

Thuộc module [01 Ý tưởng](README.md). Hạ tầng chung ở [nen-tang-chung.md](../nen-tang-chung.md).

## Namespace `scs-ideas`

| Thành phần | Loại | Việc |
|---|---|---|
| `ideas-web` | Deployment nginx | SPA tĩnh dưới `/ideas/` |
| `ideas-api` | Deployment Node/Fastify, 2 replica | REST cho web, consumer sự kiện, outbox relay (một replica giữ khoá) |
| `ideas-worker` | Deployment, Temporal worker (namespace Temporal `ideas`) | `ScanWorkflow`, `ExpireWorkflow`, activity gọi YouTube API và nguồn TikTok |
| `pg-ideas` | CNPG Cluster (dev 1, prod 2 instance), pgvector | Dữ liệu module |
| Bucket `ideas` | MinIO | Dữ liệu thô mỗi lần quét (JSON), thumbnail tham khảo |

- Lịch quét là **Temporal Schedule** (đổi được từ UI, xem lịch sử, chống chạy chồng), không dùng CronJob.
- Secret: `ideas-sources` (YouTube API key, key dịch vụ TikTok nếu bật). Không có key provider model nào ở đây.

## NetworkPolicy

| Hướng | Cho phép |
|---|---|
| Vào | `platform-edge` → `ideas-web`, `ideas-api` |
| Ra | `ideas-*` → NATS, Temporal, `pg-ideas`, MinIO; `ideas-worker` → `www.googleapis.com` và domain dịch vụ TikTok (nếu bật) |

## Tài nguyên ước tính (dev)

| Thành phần | CPU / RAM |
|---|---|
| ideas-web | 10m / 32Mi |
| ideas-api | 100m / 256Mi |
| ideas-worker | 100m / 256Mi |
| pg-ideas | 100m / 256Mi |
