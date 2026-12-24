# Hạ tầng chung

Không phải module và không chứa nghiệp vụ. Phục vụ cả ba module [Ý tưởng](01-y-tuong/), [Project](02-project/), [AI](03-ai/). Nguyên tắc chung ở [README](README.md).

## Thành phần

| Namespace | Thành phần | Ghi chú |
|---|---|---|
| `platform-infra` | `cnpg-operator` | Đã có fleet bundle `_platform/cnpg-operator`. Mỗi module tự khai báo cluster CNPG của mình |
| | `nats` (JetStream) | 3 replica (dev 1), PVC Longhorn. Stream `studio`, subject `studio.<module>.*` |
| | `temporal` | Chart 1.10.0 (dời từ `studio-infra`), DB riêng. Mỗi module một Temporal namespace: `ideas`, `projects`, `ai` |
| | `minio` | Ghim tag. Mỗi module một bucket + user + policy chỉ bucket đó |
| `platform-edge` | `oauth2-proxy` | Ingress gốc (class `cloudflare-tunnel`, annotation `disable-chunked-encoding`) → oauth2-proxy → upstream theo đường dẫn |
| | `shell` | nginx, trang `/`, `/guide/*`, CSS design system, web component `<studio-shell>` |
| `monitoring` | Rancher Monitoring, Loki | Dashboard: sức khoẻ module, độ trễ consumer NATS, hàng đợi Temporal |

Controller Cloudflare Tunnel không hỗ trợ auth-url, nên oauth2-proxy đứng làm cổng cho mọi đường dẫn.

## Thư viện và mẫu

- **`@studio/design-system`** (React): bọc `tokens.css`, `components.css` thành `Button`, `Badge`, `Card`, `Tabs`, `Table`, `Field`, `Switch`, `Segmented`, `Progress`, `Empty`, `Gate`; chuyển `ModelPicker` (nhận dữ liệu qua props), `VideoPlayer` từ mock; icon Lucide.
- **`source/libs/common`** (`@studio/common`, TypeScript): CloudEvents, publish NATS, **outbox** và **inbox** (bảng Drizzle dùng chung cấu trúc), cấu hình (zod), log JSON (pino), Fastify có `/healthz` `/readyz` `/metrics`, đọc người dùng từ header oauth2-proxy, URL ký sẵn S3. Chỉ tiện ích kỹ thuật. Hợp đồng sự kiện ở `source/contracts` (`@studio/contracts`).
- **`libs/ts-studio-web`**: khởi tạo SPA dưới base path, nhúng shell, fetch xử lý 401.
- **Mẫu module** (`platform/templates/module`): sinh `web/`, `api/`, `worker/`, `helm/` (Deployment, CNPG Cluster, NetworkPolicy, ServiceMonitor, Sealed Secret), workflow CI.

## CI/CD

GitHub Actions lọc theo đường dẫn (`modules/ideas/**` chỉ build Ý tưởng; `libs/`, `contracts/` đổi thì build lại các module dùng). Build image, đẩy registry, cập nhật tag trong values môi trường, Fleet đồng bộ. Mỗi module một `fleet.yaml` trong thư mục chart.

## Kế hoạch (G0, khoảng 2 tuần)

Thứ tự, phụ thuộc và người làm ở [lo-trinh.md](lo-trinh.md).

| # | Việc | Kiểm chứng |
|---|---|---|
| G0-NT-01 | Monorepo, workspace npm, pyproject cho libs | Cài đặt chạy được |
| G0-NT-02 | Chart `platform/helm/infra`: NATS, Temporal, MinIO ghim tag | Temporal UI, `nats stream ls` trong cluster |
| G0-NT-03 | Chart `platform/helm/edge`: oauth2-proxy, Ingress | Mở `virture-studio.vodka.bid` phải đăng nhập |
| G0-NT-04 | Shell + trang Hướng dẫn từ mock | Menu hiện, video hướng dẫn phát được |
| G0-NT-05 | `@studio/design-system` React + Lucide | Trang preview dùng component React |
| G0-NT-06 | `@studio/common`: outbox, inbox, NATS, log, trace | Test tích hợp với NATS thật |
| G0-NT-07 | Mẫu module + module "hello" | Web → api → DB → sự kiện → worker nhận đúng 1 lần |
| G0-NT-08 | CI + Fleet cho hello | Push → dev cập nhật |
| G0-NT-09 | Dashboard Grafana chung | Thấy độ trễ consumer của hello |

## Kiểm thử

- Smoke test sau deploy: `/healthz` mọi module qua ingress.
- Xoá pod NATS hoặc pod module giữa chừng: sự kiện không mất (outbox), không xử lý trùng (inbox).

## Câu hỏi mở

- Ai giữ khoá Sealed Secrets và cách khôi phục khi mất cluster?
- Có cần OpenTelemetry collector + Tempo ngay từ G0?
