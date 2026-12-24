# 03 AI: dữ liệu, hợp đồng và sự kiện

Thuộc module [03 AI provider và AI orchestration](README.md). Danh sách sự kiện toàn hệ thống ở [README](../README.md) mục 5.

## Dữ liệu (`pg-ai`)

| Phần | Bảng |
|---|---|
| A. Provider | `providers` (tên, base_url, key_hint, enabled, status, last_error, spend_limit), `models` (id, provider, cap, giá, enabled), `step_defaults` (bước, engine, model, fallback, tool) |
| B. Orchestration | `productions` (project_id, brief snapshot, format, budget, autonomy, trạng thái), `tasks` (kind, assignee, state, attempts, budget, cost, engine, model, tool, depends_on, brief, report), `artifacts` (kind, version, s3_key, status, critic_score), `reviews`, `messages` (chat với Đạo diễn), `change_requests`, `agent_jobs` (job_id, agent, reply_to, input, output, state), `agents` (id, model, tools, limits, prompt_version), `prompts` (agent, version, nội dung) |
| C. Công cụ vẽ | `render_tools` (loại, runtime, endpoint, concurrency, cpu, memory, gpu, timeout, allowed_imports, enabled, status), `render_jobs` (tool, task_id, kind, state, input, output, cpu_s, gpu_s, error), `render_logs` |
| D. Bộ nhớ | `lessons` (topic, text, source, tags, embedding), `metrics_seen` (project_id, số liệu từ `MetricsCollected`), `preferences` (từ `IdeaRejected`, quyết định duyệt) |
| E. Chi phí | `cost_entries` (virtual_key, module, project_id, agent, task_id, provider, usd, at), `budgets` (cấp studio/tháng) |
| Chung | `outbox`, `inbox` |

## Hai kiểu việc

| | `AgentJob` (một lần) | `Production` (dài, có Đạo diễn) |
|---|---|---|
| Ai yêu cầu | Ý tưởng (`scout`), Project (`publisher`) | Project (`ProductionStarted`) |
| Chạy | `AgentJobWorkflow`: một agent, vòng lặp tool, trả output theo schema | `DirectorWorkflow`: Đạo diễn lập kế hoạch, giao `AgentTaskWorkflow`, chờ người |
| Kết thúc | `AgentJobCompleted` / `AgentJobFailed` | `ProductionCompleted` (hoặc huỷ) |

### Hợp đồng `AgentJob`

```jsonc
// AgentJobRequested
{ "job_id": "j_01", "agent": "scout", "reply_to": "ideas", "input": { … }, "budget_usd": 0.5, "deadline": "2026-12-25T10:00:00Z" }
// AgentJobCompleted
{ "job_id": "j_01", "agent": "scout", "output": { … }, "cost_usd": 0.12, "run_url": "/ai/runs/j_01" }
```

Mỗi agent dùng được qua `AgentJob` khai báo `input_schema` và `output_schema` trong `agents/<id>.yaml`; runtime kiểm tra cả hai. Schema công bố ở `contracts/agent-jobs/<agent>.v<n>.json`. Hiện có: `scout` (xem [01 Ý tưởng](../01-y-tuong/du-lieu-api.md)), `publisher` (gói đăng), sau này `lesson_extractor`.

## Runtime Đạo diễn

```
DirectorWorkflow(project_id)                          queue director
  ├─ lập kế hoạch mặc định 17 task (thiet-ke-project.md mục 3.1), phát PlanUpdated
  ├─ lặp:
  │    giao mọi task đủ đầu vào → child AgentTaskWorkflow (queue agents)
  │        ├─ activity llm_call → litellm (virtual key production:{project_id})
  │        ├─ activity tool:<tên>    (đọc bảng, tra bộ nhớ, image_generate → media-worker, render_* → render-dispatcher)
  │        └─ phát TaskUpdated, ArtifactPublished
  │    nhờ Critic chấm (agent khác provider với agent tạo)
  │    mốc đủ task:
  │        mức human    → phát MilestoneReady, chờ signal milestone_approved / milestone_returned
  │        mức director → Critic đạt thì khoá, phát MilestoneAutoLocked
  │    signal human_message → Đạo diễn trả lời (DirectorMessagePosted), có thể phát ChangeRequestProposed
  │    signal production_command → chọn take, làm lại shot, đổi engine/model task chưa chạy, huỷ
  │    vượt 80% ngân sách / trả lại quá 3 lần / Critic < 5 → hỏi người (DirectorMessagePosted + MilestoneReady)
  ├─ xong: ProductionCompleted (URL ký sẵn tới bản xuất), viết bài học vào bộ nhớ
  └─ continue-as-new khi lịch sử dài
```

- `ai-api` nhận sự kiện từ Project và chuyển thành **signal** cho workflow tương ứng.
- Tool registry kiểm tra quyền theo `agents/*.yaml` trong code, không dựa vào prompt.
- Nội dung lấy từ web (dữ liệu trend) chỉ là dữ liệu: bọc trong vùng "không tin cậy" khi đưa vào prompt.

## Render

```
tool render_* trong AgentTaskWorkflow
  → ghi render_jobs(queued) → render-dispatcher chọn instance còn slot, đang bật
  → K8s Job: tải input (URL ký sẵn) → tsc allowlist → remotion render → đẩy output
  → xong: signal về workflow; lỗi typecheck: trả lỗi biên dịch để agent sửa; lỗi khác: thử instance khác, quá N lần → báo lỗi
```

Render nằm trong module nên không cần sự kiện giữa module; dispatcher và workflow giao tiếp qua Temporal (signal) và DB của module.

## API (cho `ai-web` và trình duyệt)

```
CRUD /ai/api/providers ; POST /ai/api/providers/{id}/test
CRUD /ai/api/models ; GET|PUT /ai/api/defaults
GET  /ai/api/agents ; GET|PUT /ai/api/agents/{id} ; POST /ai/api/agents/{id}/eval
GET  /ai/api/runs?project=&agent= ; GET /ai/api/runs/{task_id}
CRUD /ai/api/tools ; POST /ai/api/tools/{id}/test ; GET /ai/api/render-jobs
GET  /ai/api/memory?q= ; PUT|DELETE /ai/api/memory/{id}
GET  /ai/api/costs?group_by=
GET  /ai/media/{artifact_id}            # trình duyệt từ trang Project; kiểm tra người dùng đã đăng nhập
```

LiteLLM (`litellm.scs-ai:4000`) chỉ dùng nội bộ module, không mở cho module khác.

## Sự kiện

### Nhận

| Sự kiện | Xử lý |
|---|---|
| `AgentJobRequested` | Khởi động `AgentJobWorkflow` |
| `ProductionStarted` | Tạo `productions`, virtual key `production:{id}` với ngân sách dự án, khởi động `DirectorWorkflow` |
| `MilestoneApproved`, `MilestoneReturned`, `HumanMessagePosted`, `ChangeRequestDecided`, `ProductionCommand` | Signal tới `DirectorWorkflow` |
| `MetricsCollected` | Lưu `metrics_seen`, chạy agent rút bài học → `lessons` |
| `IdeaRejected` | Lưu `preferences` |

### Phát

| Sự kiện | Khi |
|---|---|
| `AgentJobCompleted` / `AgentJobFailed` | Job một lần xong |
| `PlanUpdated`, `TaskUpdated`, `ArtifactPublished` | Trong sản xuất |
| `MilestoneReady`, `MilestoneAutoLocked` | Mốc đủ task |
| `DirectorMessagePosted`, `ChangeRequestProposed` | Đạo diễn nói hoặc đề xuất |
| `ProductionCompleted` | Bản xuất cuối sẵn sàng |
| `CostRecorded` | Gộp theo phút, theo dự án |
| `ModelCatalogChanged` | Đổi provider, model, mặc định |
