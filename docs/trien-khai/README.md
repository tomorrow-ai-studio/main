# Kế hoạch triển khai code: Studio theo kiến trúc SCS

Kế hoạch chuyển từ bản mock (`studio-ui/`) sang hệ thống chạy thật trên k3s. Yêu cầu:

- Mỗi module chạy trên Kubernetes dưới dạng **Self-Contained System (SCS)**.
- Dự án chia thành **3 module**:

| Module | Trả lời câu hỏi | Tài liệu |
|---|---|---|
| **01 Ý tưởng** | Làm video gì? | [01-y-tuong/](01-y-tuong/) |
| **02 Project** | Video này đang ở đâu, ai duyệt, đăng ở đâu, kết quả ra sao? | [02-project/](02-project/) |
| **03 AI provider và AI orchestration** | Ai (agent, model, công cụ) làm ra từng thứ, tốn bao nhiêu? | [03-ai/](03-ai/) |

Kế hoạch triển khai theo giai đoạn: [lo-trinh.md](lo-trinh.md).

Hạ tầng dùng chung (Postgres operator, NATS, Temporal, MinIO, ingress, đăng nhập, shell giao diện) **không phải module**: xem [nen-tang-chung.md](nen-tang-chung.md).

Mỗi thư mục module gồm: `README.md` (mục đích, phạm vi, giao diện, câu hỏi mở), `ha-tang.md` (thành phần trên k8s), `du-lieu-api.md` (dữ liệu, API, sự kiện), `ke-hoach.md` (kế hoạch code, kiểm thử).

Tài liệu liên quan: kiến trúc agent ở [README gốc](../../README.md), thiết kế trang dự án ở [thiet-ke-project.md](../thiet-ke-project.md), design system ở [design-system/](../../design-system/).

---

## 1. Nguyên tắc chia module

**Tách nghiệp vụ khỏi AI.** Hai module nghiệp vụ (Ý tưởng, Project) giữ dữ liệu và quyết định của con người. Module AI giữ mọi thứ liên quan tới việc máy làm: provider, model, agent, Đạo diễn, công cụ vẽ, bộ nhớ, chi phí.

| | Ý tưởng | Project | AI provider và AI orchestration |
|---|---|---|---|
| Sở hữu | Ý tưởng, nguồn trend, lịch quét, niche | Dự án, brief, mốc khoá và quyết định duyệt, ngân sách, bản xuất, bài đăng, số liệu | Provider, key, model, agent, prompt, Đạo diễn và các lượt chạy, task, artifact làm việc, công cụ vẽ, bộ nhớ studio, chi phí |
| Không làm | Gọi model, chấm điểm bằng AI | Gọi model, giao việc cho agent, render | Quyết định thay người ở mốc `human`, đăng bài, giữ dữ liệu ý tưởng/dự án gốc |
| Nhờ AI | Chấm điểm, gom cụm trend (agent Trinh sát) | Toàn bộ sản xuất (Đạo diễn + đội agent), soạn gói đăng (agent Phát hành), rút bài học | |

Hệ quả: đổi provider, thêm agent, đổi prompt, thêm công cụ vẽ chỉ chạm module AI. Đổi quy trình duyệt, giao diện dự án, cách đăng bài chỉ chạm Project.

### Quy tắc SCS áp dụng

| # | Quy tắc | Cụ thể |
|---|---|---|
| 1 | Mỗi module có đủ UI, logic, dữ liệu | Frontend, API, worker, database, bucket riêng |
| 2 | Không chia sẻ database hay bucket | Mỗi module một cluster CNPG (hoặc database + user riêng), một bucket |
| 3 | Giữa các module **chỉ dùng sự kiện** | NATS JetStream, CloudEvents. Không gọi API của nhau từ backend |
| 4 | Ghép UI bằng link, fragment và media | Thanh điều hướng chung từ shell; module khác hiện bằng link, fragment HTML hoặc URL media |
| 5 | Một module hỏng không kéo module khác | AI hỏng: vẫn xem, duyệt ý tưởng, xem dự án, đăng bài đã có. Project hỏng: Trinh sát vẫn quét |
| 6 | Triển khai độc lập | Mỗi module một Helm chart, namespace, pipeline CI, phiên bản |
| 7 | Hợp đồng là sự kiện đã công bố | Schema ở `contracts/events/`, có phiên bản, không phá ngược |

Phương án đã cân nhắc:

| Phương án | Lý do không chọn |
|---|---|
| Đạo diễn và agent nằm trong Project | Project phải giữ key, model, công cụ vẽ, prompt: trộn nghiệp vụ với hạ tầng AI. Agent Trinh sát lại nằm ở Ý tưởng: hai nơi chạy agent, hai bộ runtime |
| Tách Render, Model Gateway, Publishing thành module riêng | Quá nhiều module cho một đội nhỏ; Render và Gateway chỉ phục vụ agent, nên thuộc AI; Phát hành là giai đoạn cuối của dự án |
| Mỗi agent một service | Agent chỉ là cấu hình + prompt cùng một runtime; tách ra thành hàng chục service gọi nhau |

---

## 2. Luồng chính

```
                 ┌──────────────┐  AgentJobRequested(scout)   ┌─────────────────────────────┐
 YouTube/TikTok ─►  01 Ý TƯỞNG   ├────────────────────────────►                             │
   (dữ liệu thô) │              ◄────────────────────────────┤                             │
                 └──────┬───────┘  AgentJobCompleted(ý tưởng)│                             │
                        │ IdeaApproved                       │   03 AI PROVIDER VÀ         │
                        ▼                                    │      AI ORCHESTRATION       │
                 ┌──────────────┐  ProductionStarted         │                             │
     🧑 duyệt ───►  02 PROJECT   ├────────────────────────────►  Đạo diễn ─► agent ─► model │
     chat, đăng  │              │  MilestoneApproved, Human…  │            └─► công cụ vẽ   │
                 │              ◄────────────────────────────┤  bộ nhớ studio, chi phí     │
                 │              │  TaskUpdated, Artifact…,    │                             │
                 │              │  MilestoneReady, Director…  │                             │
                 └──────┬───────┘                             └─────────────────────────────┘
                        │ MetricsCollected ───────────────────────────► (bộ nhớ studio)
                        ▼
                 YouTube / TikTok (đăng bài)
```

1. **Ý tưởng** tự lấy dữ liệu trend thô theo lịch (không cần AI), gửi cho AI chấm điểm và gom cụm, nhận lại ý tưởng, đưa vào hàng chờ.
2. Người duyệt → `IdeaApproved` → **Project** tạo dự án → `ProductionStarted` → **AI** khởi động Đạo diễn cho dự án.
3. Đạo diễn giao việc trong module AI. Trạng thái task, artifact, câu hỏi và tin nhắn của Đạo diễn đi về Project qua sự kiện; Project dựng giao diện từ bản sao đó.
4. Người duyệt mốc, chat, chọn take trên giao diện Project → sự kiện về AI → Đạo diễn xử lý.
5. Xong sản xuất → `ProductionCompleted` (kèm bản xuất) → Project nhờ AI soạn gói đăng, người duyệt, Project đăng bài, thu số liệu → `MetricsCollected` → AI ghi vào bộ nhớ studio.

---

## 3. Bản đồ trên Kubernetes

```
host: virture-studio.vodka.bid (Cloudflare Tunnel) → oauth2-proxy → theo đường dẫn
 ├─ /            → platform-edge/shell        thanh bên, trang Hướng dẫn
 ├─ /ideas/*     → scs-ideas/ideas-web
 ├─ /projects/*  → scs-projects/projects-web
 └─ /ai/*        → scs-ai/ai-web              provider, model mặc định, agent, công cụ vẽ, bộ nhớ, chi phí

Namespace          Thành phần
platform-infra     cnpg-operator, nats, temporal, minio                      (nen-tang-chung.md)
platform-edge      oauth2-proxy, shell
scs-ideas          ideas-web, ideas-api, ideas-worker, pg-ideas
scs-projects       projects-web, projects-api, projects-worker, pg-projects
scs-ai             ai-web, ai-api, director-worker, agent-worker, media-worker,
                   render-dispatcher, litellm, pg-ai (pgvector)
scs-ai-sandbox     Job render-* do agent viết code (không egress, chỉ MinIO)
```

Mỗi môi trường thêm hậu tố (`scs-ideas-dev`…). Một host duy nhất chia theo đường dẫn vì chứng chỉ Cloudflare chỉ phủ subdomain một cấp (`*.vodka.bid`).

**Quy ước chung**: Node 22 + TypeScript, Fastify + Drizzle ORM (drizzle-kit sinh migration) + Temporal TypeScript SDK + zod cho backend; React 18 + Vite + `@studio/design-system` cho frontend; image `ghcr.io/<org>/studio-<module>-<thành phần>`; mỗi module một chart trong `modules/<tên>/helm/`; `/healthz`, `/readyz`, `/metrics`; Sealed Secrets; NetworkPolicy mặc định chặn.

---

## 4. Ghép giao diện

- **Shell** (hạ tầng chung) phục vụ `/` và web component `<studio-shell>` (thanh bên). Mỗi module nhúng nó vào SPA của mình.
- **Mỗi module là một SPA** dưới đường dẫn riêng. Chuyển module là chuyển trang thật.
- **Fragment**: số "Chờ duyệt" trên thanh bên lấy từ `/ideas/fragments/pending-count`, `/projects/fragments/awaiting-count`.
- **Media**: ảnh, video, sheet nhân vật do AI tạo hiện trong trang Project bằng URL `/ai/media/<artifact_id>` (đi qua đăng nhập, AI kiểm tra quyền). Trình duyệt tải trực tiếp, backend Project không gọi AI.
- **Link sâu**: trang dự án có link "Xem lượt chạy" sang `/ai/runs/<task_id>` để xem prompt, phản hồi, chi phí, lý do Đạo diễn quyết định.

Từ mock `studio-ui/`:

| Trang mock | Module |
|---|---|
| Hàng chờ ý tưởng, chi tiết ý tưởng, Cài đặt → Trinh sát (lịch, nguồn, niche, lọc) | 01 Ý tưởng |
| Dự án, chi tiết dự án (thanh giai đoạn, hộp duyệt, 9 tab, khung chat Đạo diễn), phát hành | 02 Project |
| Cài đặt → AI model provider, Model mặc định, Công cụ vẽ; trang Agent, Lượt chạy, Bộ nhớ, Chi phí (mới) | 03 AI |
| Thanh bên, Hướng dẫn, trình phát video code | Shell + design system |

---

## 5. Sự kiện giữa các module

CloudEvents 1.0, JSON Schema ở `contracts/events/`, subject `studio.<module>.<sự kiện>`. Bên phát dùng **outbox**, bên nhận dùng **inbox** (idempotent theo `id`). Chi tiết payload ở `du-lieu-api.md` của từng module.

| Sự kiện | Từ → Tới | Ý nghĩa |
|---|---|---|
| `AgentJobRequested` | Ý tưởng, Project → AI | Nhờ một agent làm một việc một lần (Trinh sát chấm trend, Phát hành soạn gói đăng) |
| `AgentJobCompleted` / `AgentJobFailed` | AI → bên yêu cầu | Kết quả có cấu trúc theo schema của job |
| `IdeaApproved` | Ý tưởng → Project | Tạo dự án |
| `IdeaRejected` | Ý tưởng → AI | Tín hiệu sở thích cho bộ nhớ |
| `ProjectLinked` | Project → Ý tưởng | Gắn `project_id` vào ý tưởng |
| `ProductionStarted` | Project → AI | Brief, định dạng, ngân sách, mức tự chủ; AI khởi động Đạo diễn |
| `PlanUpdated`, `TaskUpdated` | AI → Project | Kế hoạch, trạng thái task, chi phí task |
| `ArtifactPublished` | AI → Project | Artifact mới (loại, phiên bản, URL media, điểm Critic) |
| `MilestoneReady` | AI → Project | Mốc `human` sẵn sàng chờ duyệt (điểm Critic, chi phí dự kiến giai đoạn sau) |
| `MilestoneAutoLocked` | AI → Project | Đạo diễn tự khoá mốc `director` |
| `MilestoneApproved` / `MilestoneReturned` | Project → AI | Người duyệt hoặc trả lại kèm góp ý |
| `HumanMessagePosted` / `DirectorMessagePosted` | Project ↔ AI | Chat với Đạo diễn |
| `ChangeRequestProposed` / `ChangeRequestDecided` | AI ↔ Project | Đề xuất thay đổi và quyết định của người |
| `ProductionCommand` | Project → AI | Lệnh từ UI: chọn take, làm lại shot, đổi cách làm/model của task chưa chạy, huỷ |
| `ProductionCompleted` | AI → Project | Bản xuất cuối (URL tải để Project chép về) |
| `MetricsCollected` | Project → AI | Số liệu 24h/7 ngày, AI rút bài học |
| `CostRecorded` | AI → Project | Chi phí theo dự án, để Project hiện ngân sách |
| `ModelCatalogChanged` | AI → Project | Danh sách model dùng được, để UI Project hiện bộ chọn model cho task |

Không có gọi API đồng bộ giữa backend các module.

---

> **Triển khai hiện tại (2026-12):** mọi thành phần (hạ tầng, 3 module, cổng vào) cài chung namespace `virture-studio`, host `virture-studio.vodka.bid`. Ranh giới SCS giữ bằng chart riêng, Postgres riêng (CNPG, ảnh `standard` có pgvector), bucket MinIO + access key riêng, Temporal namespace riêng và NetworkPolicy theo nhãn `app.kubernetes.io/name`. Pod render chạy cùng namespace với nhãn `studio.render=sandbox` (không token, chỉ ra MinIO). Image: `ghcr.io/tomorrow-ai-studio/studio-*`. Lệnh: `source/platform/scripts/create-secrets.sh` rồi `deploy.sh`.

## 6. Cấu trúc repo

Mã nguồn nằm trong `source/` (npm workspaces, xem [source/README.md](../../source/README.md)):

```
ai-video-creator/
├── design-system/            # đã có; thêm gói React @studio/design-system
├── source/
│   ├── contracts/            # @studio/contracts: schema zod của sự kiện và AgentJob, có phiên bản
│   ├── libs/common/          # @studio/common: bus NATS, outbox, inbox, Fastify, log, config (chỉ tiện ích kỹ thuật)
│   ├── libs/web/             # @studio/web: fetch API, SSE, link giữa module
│   ├── platform/             # helm/{scs-lib,infra,edge}, shell
│   └── modules/
│       ├── ideas/{server,web,helm}/       # server: api + worker cùng một image
│       ├── projects/{server,web,helm}/
│       └── ai/{server,web,helm}/          # server có agents/, prompts/, render dispatcher
├── studio-ui/                # mock, giữ làm tham chiếu
├── infra/helm/               # chart cũ, chuyển dần
└── docs/trien-khai/
```

---

## 7. Lộ trình

Kế hoạch chi tiết (mã việc, phụ thuộc, người làm, tuần, tiêu chí xong, quyết định cần chốt): [lo-trinh.md](lo-trinh.md).

| Giai đoạn | Ước | Kết quả chạy được trên dev | Module |
|---|---|---|---|
| **G0 Nền móng** | 2 tuần | NATS, Temporal, CNPG, MinIO, oauth2-proxy, shell, CI; module "hello" đi đủ đường web → api → DB → sự kiện | Hạ tầng chung |
| **G1 AI lõi + Ý tưởng** | 3 tuần | AI: provider, LiteLLM, model mặc định, runtime agent, hợp đồng `AgentJob`, agent Trinh sát. Ý tưởng: quét YouTube thật, hàng chờ, duyệt | 03, 01 |
| **G2 Project + Đạo diễn (chữ)** | 3 tuần | Project: dự án, brief, mốc khoá, chat, giao diện chi tiết. AI: Đạo diễn, Biên kịch, Phân cảnh, Critic chữ | 02, 03 |
| **G3 Hình và render** | 3–4 tuần | AI: provider ảnh/video/giọng, công cụ vẽ, sandbox render, các agent hình. Project: tab Thiết kế, Shot, Âm thanh với media thật | 03, 02 |
| **G4 Phát hành và học** | 2 tuần | Project: gói đăng, đăng bài, số liệu. AI: agent Phát hành, bộ nhớ studio, bài học quay về Trinh sát và Biên kịch | 02, 03 |
| **G5 Hoàn thiện** | liên tục | Nguồn TikTok, dashboard chi phí, KEDA, GPU, kiểm thử tải | tất cả |

Module AI xuất hiện ở mọi giai đoạn vì nó là nơi làm việc của mọi agent. Nó được xây theo lớp: lõi (G1) → Đạo diễn (G2) → media và render (G3) → bộ nhớ (G4).

---

## 8. Việc tồn đọng từ hiện trạng

- Values chart cũ còn `traefik`, `letsencrypt-prod`, host `studio-dev.vodka.bid`: chuyển sang `cloudflare-tunnel`, bỏ `tls`, host `virture-studio.vodka.bid` (G0).
- `fleet.yaml` trỏ chart ra ngoài bundle: mỗi module một bundle chứa chart của nó (G0).
- Ghim tag MinIO, LiteLLM. Bật pgvector cho `pg-ai` (và `pg-ideas` nếu khử trùng ý tưởng bằng embedding).
- Design system: React wrapper + bộ icon Lucide (G0).
- Chọn registry image (G0).

## 9. Câu hỏi mở

1. Registry: GHCR hay tự host (Harbor, Zot)?
2. Mỗi module một cluster CNPG hay một cluster nhiều database?
3. Hạ tầng chung dùng chung giữa các môi trường hay tách?
4. Đăng nhập: oauth2-proxy (Google/GitHub) hay Authentik? Có phân quyền theo vai trò?
5. Module AI lớn (gateway, runtime, render, bộ nhớ). Chấp nhận một module ở giai đoạn đầu, sau này nếu cần có thể tách render thành module riêng mà không đổi hợp đồng với Ý tưởng và Project.
