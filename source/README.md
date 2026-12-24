# source/: mã nguồn Studio

Có 3 module SCS: Ý tưởng, Project, và AI provider & orchestration. Tất cả viết bằng Node 22 + TypeScript và quản lý bằng npm workspaces. Thiết kế nằm ở [docs/trien-khai](../docs/trien-khai/README.md).

```
contracts/            @studio/contracts: sự kiện (zod, CloudEvents, "<Tên>.v1"), AgentJob scout/publisher, từ vựng mốc/task
libs/common/          @studio/common: EventBus (NATS JetStream | Memory), outbox/inbox (Drizzle), Fastify, log, config
libs/web/             @studio/web: api(), SSE, link giữa module
modules/<m>/server/   api.ts (HTTP + nhận sự kiện + relay outbox), worker.ts (Temporal), migrate.ts
                      db/schema.ts, domain/ (logic thuần, có test), routes.ts, handlers.ts, temporal/
modules/<m>/web/      Vite + React, chạy dưới /<m>/
modules/<m>/helm/     chart của module (dùng thư viện platform/helm/scs-lib)
modules/ai/server/    thêm agents/*.yaml, prompts/*.md, render/ (dispatcher), llm.ts, agent-loop.ts, tools.ts
platform/helm/        scs-lib (library), infra (NATS, Temporal, MinIO), edge (oauth2-proxy, Ingress, shell)
platform/shell/       <studio-shell>: thanh điều hướng chung
```

## Lệnh

```bash
npm install            # .npmrc đặt legacy-peer-deps (npm 8 cài lệch peer của drizzle/temporal)
npm run typecheck
npm test               # vitest: contracts, outbox/inbox, logic thuần của 3 module
npm run build:web
npm run db:generate    # drizzle-kit → modules/<m>/server/drizzle/*.sql
```

Chạy local một module (cần Postgres; `NATS_URL=memory` thì không cần NATS):

```bash
cd modules/ideas/server
DATABASE_URL=postgres://… PORT=8081 npm run migrate && npm run dev:api
npm run dev:worker     # cần Temporal (temporal server start-dev)
cd ../web && npm run dev   # http://localhost:5181/ideas/
```

## Quy tắc

- Module chỉ phát sự kiện qua outbox: dùng `enqueue(tx, outboxEvent(...))` trong cùng transaction với thay đổi dữ liệu. Module chỉ nhận qua `idempotent(inbox, handler)`.
- `EVENT_OWNERS` quy định module nào được phát sự kiện nào. Bus từ chối nếu phát sai chủ.
- Không module nào đọc DB của module khác. Muốn hiển thị dữ liệu của module khác thì giữ bản sao dựng từ sự kiện (ví dụ `plan_tasks` của Project), hoặc dùng link `/ai/media/<id>`.
- Không đặt key provider trong code hay log. Key nằm trong Secret của LiteLLM; `providers.secret_ref` chỉ là tên tham chiếu.
- Quyền tool của agent được kiểm tra trong code (`AgentRegistry.assertTool`). Critic luôn khác provider với agent tạo ra sản phẩm.

## Đã có

- **Media (MinIO):** bucket `ideas` (trend thô), `projects` (bản xuất đã chép), `ai` (ảnh, giọng, video render, artifact), mỗi module một access key riêng. Ảnh qua LiteLLM `/v1/images/generations` (mặc định `openai/gpt-image-1`), giọng qua `/v1/audio/speech` (`openai/gpt-4o-mini-tts`). `/ai/media/<id>` stream từ MinIO qua ai-api, có Range để tua video; MinIO không mở ra ngoài.
- **Render thật:** tool `render_remotion` → `render_jobs` → render-dispatcher tạo K8s Job (`modules/ai/render-runner`: kiểm tra import, chạy tsc, render Remotion) → output lên MinIO qua URL ký sẵn. Lỗi biên dịch trả về cho agent tự sửa; lỗi khác thì thử lại tối đa 3 lần.
- **Đăng bài:** YouTube dùng SDK `googleapis` (OAuth2, `videos.insert` resumable, khai báo `containsSyntheticMedia`, thống kê qua `videos.list`). TikTok dùng Content Posting API v2 qua REST (không có SDK Node chính thức): OAuth v2, `creator_info`, upload theo chunk, hỏi trạng thái, `video/query`. Client ID/secret nhập trên UI, mã hoá AES-256-GCM; token tự làm mới.
- **Agent:** 12 agent dùng model thật (Anthropic Claude 5.5, OpenAI GPT-5, Gemini 2.5), có prompt đầy đủ trong `prompts/`, output schema riêng cho từng loại task và bộ eval trong `evals/`. Nút "Chạy eval" chạy thật: kiểm tra assert bằng code, rồi critic khác provider chấm theo rubric.
- **Provider:** key nhập trên UI được ghi vào Secret `ai-provider-keys`; DB chỉ giữ 4 ký tự cuối. ConfigMap LiteLLM được sinh lại và litellm khởi động lại tự động.
- **Triển khai:** namespace `virture-studio`, host `virture-studio.vodka.bid`, image `ghcr.io/tomorrow-ai-studio/*` (CI ở `.github/workflows/studio-images.yml`), Postgres `ghcr.io/cloudnative-pg/postgresql:17.5-standard-bookworm` (có pgvector).

## Còn lại

- Chưa chạy đầu-cuối trên cluster. Cần đẩy image lên ghcr, tạo OAuth app GitHub cho oauth2-proxy, rồi chạy `create-secrets.sh` và `deploy.sh`.
- Ứng dụng YouTube chưa được Google verify và ứng dụng TikTok chưa qua audit: video chỉ đăng được ở chế độ riêng tư cho tới khi được duyệt.
- Watch time/retention của YouTube cần thêm scope YouTube Analytics. Tìm bộ nhớ theo embedding chưa làm (hiện tìm bằng ILIKE).
- Phiên bản chart công khai (nats, temporal, minio, cnpg, oauth2-proxy) và tag LiteLLM cần kiểm tra lại trước khi deploy thật.
