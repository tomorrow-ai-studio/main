# 02 Project: dữ liệu, API và sự kiện

Thuộc module [02 Project](README.md). Danh sách sự kiện toàn hệ thống ở [README](../README.md) mục 5.

## Dữ liệu (`pg-projects`)

**Dữ liệu gốc** (Project sở hữu):

| Bảng | Cột chính |
|---|---|
| `projects` | id, slug, title, idea_id, idea_snapshot (jsonb), format (ratio, duration, platforms, languages), budget_cap, autonomy (jsonb theo mốc), engines, status (queued, producing, releasing, done, cancelled) |
| `briefs` | project_id, version, audience, goal, key_message, hook, cta, tone, must_avoid, locked |
| `milestones` | project_id, key, state (open, awaiting, locked), decided_by (human, director), decided_at, critic_score, estimate_next_usd |
| `decisions` | project_id, milestone_key hoặc change_id, action (approve, return, edit_approve, accept, reject), feedback, by_user, at |
| `releases` | project_id, renditions (ratio, language, s3_key), state |
| `packages` | project_id, title, description, hashtags, thumbnail_key, hook_variants, approved_by |
| `posts` | project_id, platform, account_id, external_id, url, scheduled_at, published_at |
| `metrics` | post_id, at (24h, 7d), views, watch_time, retention, likes, comments, shares |
| `accounts` | platform, channel_name, token (mã hoá), scopes |

**Bản sao từ AI** (chỉ để hiển thị, dựng lại được từ sự kiện):

| Bảng | Nguồn |
|---|---|
| `plan_tasks` | `PlanUpdated`, `TaskUpdated`: kind, assignee, state, attempts, engine, model, cost_usd |
| `artifacts_view` | `ArtifactPublished`: artifact_id, kind, version, media_path (`/ai/media/<id>`), critic_score |
| `shots_view` | `ArtifactPublished` loại shot/take: thời lượng, take, take đã chọn |
| `messages` | `DirectorMessagePosted` + tin của người |
| `change_requests` | `ChangeRequestProposed` + quyết định |
| `cost_entries` | `CostRecorded` |
| `model_catalog` | `ModelCatalogChanged` |

## API (chỉ cho `projects-web`)

```
GET  /projects/api/projects?filter=
POST /projects/api/projects                                 # tạo tay
GET  /projects/api/projects/{id}                            # gốc + bản sao
GET  /projects/api/projects/{id}/stream                     # SSE
PUT  /projects/api/projects/{id}/brief
POST /projects/api/projects/{id}/milestones/{key}/approve   # → MilestoneApproved
POST /projects/api/projects/{id}/milestones/{key}/return    # body: feedback → MilestoneReturned
POST /projects/api/projects/{id}/messages                   # → HumanMessagePosted
POST /projects/api/projects/{id}/changes/{cid}/decide       # → ChangeRequestDecided
POST /projects/api/projects/{id}/commands                   # → ProductionCommand (select_take, redo_shot, set_task, cancel)
GET  /projects/api/projects/{id}/release
PUT  /projects/api/projects/{id}/release/package
POST /projects/api/projects/{id}/release/publish            # body: account, thời điểm
CRUD /projects/api/accounts
```

## Luồng

```
IdeaApproved ─► tạo project (queued), brief nháp từ ý tưởng, phát ProjectLinked
   └─ khi còn chỗ chạy song song: status = producing, phát ProductionStarted

AI ─► PlanUpdated / TaskUpdated / ArtifactPublished / CostRecorded ─► cập nhật bản sao ─► SSE
AI ─► MilestoneReady ─► milestones.state = awaiting ─► hộp duyệt trên UI
Người duyệt ─► decisions + milestones.locked ─► MilestoneApproved ─► AI chạy tiếp
AI ─► MilestoneAutoLocked ─► milestones.locked (decided_by director)

AI ─► ProductionCompleted ─► ReleaseWorkflow
   ├─ chép bản xuất về bucket projects (URL ký sẵn trong sự kiện)
   ├─ AgentJobRequested { agent: "publisher", input: brief, kịch bản, bản xuất, nền tảng }
   ├─ nhận AgentJobCompleted → packages (chờ người duyệt/sửa)
   ├─ chờ người bấm Đăng (luôn cần người, trừ khi bật rõ)
   ├─ upload YouTube / TikTok → posts
   └─ MetricsWorkflow: 24h → metrics → MetricsCollected; 7 ngày → metrics → MetricsCollected
```

Module AI hỏng: UI vẫn hiện bản sao cuối cùng, duyệt mốc vẫn ghi nhận (sự kiện nằm trong outbox, AI nhận khi hoạt động lại), đăng bài và thu số liệu cho dự án đã xong vẫn chạy.

## Sự kiện

### Phát

| Sự kiện | Khi |
|---|---|
| `ProjectLinked` | Tạo dự án từ ý tưởng |
| `ProductionStarted` | Dự án bắt đầu sản xuất: project_id, brief, format, budget_cap, autonomy, engines |
| `MilestoneApproved` / `MilestoneReturned` | Người quyết định ở mốc `human` (kèm nội dung sửa nếu "sửa rồi duyệt") |
| `HumanMessagePosted` | Người nhắn Đạo diễn |
| `ChangeRequestDecided` | Người đồng ý/bỏ đề xuất |
| `ProductionCommand` | `select_take`, `redo_shot` (kèm góp ý), `set_task` (engine, model, tool), `cancel` |
| `AgentJobRequested` | Nhờ agent Phát hành soạn gói đăng |
| `MetricsCollected` | Có số liệu 24h, 7 ngày |

### Nhận

| Sự kiện | Xử lý |
|---|---|
| `IdeaApproved` | Tạo dự án |
| `PlanUpdated`, `TaskUpdated`, `ArtifactPublished`, `DirectorMessagePosted`, `ChangeRequestProposed`, `CostRecorded`, `ModelCatalogChanged` | Cập nhật bản sao, đẩy SSE |
| `MilestoneReady`, `MilestoneAutoLocked` | Cập nhật mốc |
| `ProductionCompleted` | Khởi động `ReleaseWorkflow` |
| `AgentJobCompleted` / `Failed` (reply_to `projects`) | Gói đăng |
