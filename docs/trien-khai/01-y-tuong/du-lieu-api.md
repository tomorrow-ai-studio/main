# 01 Ý tưởng: dữ liệu, API và sự kiện

Thuộc module [01 Ý tưởng](README.md). Danh sách sự kiện toàn hệ thống ở [README](../README.md) mục 5.

## Dữ liệu (`pg-ideas`)

| Bảng | Cột chính |
|---|---|
| `ideas` | id, title, platform, source, status (pending, approved, rejected, expired), score, score_reason, tags[], note, manual, found_at, scan_id, project_id, embedding |
| `idea_refs` | idea_id, url, title, views, growth_pct, published_at |
| `scans` | id, trigger (schedule, manual), state (fetching, scoring, done, failed), started_at, finished_at, raw_count, added, agent_job_id, error |
| `scan_config` | enabled, frequency, time, weekday, platforms[], tiktok_mode, min_score, max_per_scan, expire_days |
| `niches` | id, name, keywords[], enabled |
| `outbox`, `inbox` | từ `@studio/common` |

## API (chỉ cho `ideas-web`)

```
GET    /ideas/api/ideas?status=&platform=&q=
GET    /ideas/api/ideas/{id}
POST   /ideas/api/ideas                      # thêm tay
POST   /ideas/api/ideas/{id}/approve         # → IdeaApproved
POST   /ideas/api/ideas/{id}/reject          # body: lý do → IdeaRejected
POST   /ideas/api/ideas/{id}/restore
GET    /ideas/api/scans?limit=
POST   /ideas/api/scans                      # quét ngay
GET    /ideas/api/settings
PUT    /ideas/api/settings                   # cập nhật Temporal Schedule
CRUD   /ideas/api/niches
```

## Luồng quét

```
ScanWorkflow(trigger)                                     ideas-worker
  ├─ đọc scan_config + niches đang bật
  ├─ với mỗi (nền tảng × niche): activity fetch_trends    TrendSource: youtube_api | tiktok(manual/third_party)
  ├─ ghi dữ liệu thô vào bucket ideas, scans.state = scoring
  ├─ publish AgentJobRequested { agent: "scout", job_id, input: { raw_url (URL ký sẵn), niches, min_score, max_items } }
  ├─ chờ signal agent_job_done (ideas-api chuyển từ AgentJobCompleted/Failed), timeout 30 phút
  ├─ khử trùng với ý tưởng cũ (embedding trả về trong kết quả), lọc min_score, cắt max_per_scan
  └─ ghi ideas, scans.state = done
ExpireWorkflow (Schedule hằng ngày): pending quá expire_days → expired → IdeaRejected(reason: expired)
```

Module AI hỏng thì lần quét dừng ở `scoring` và hết hạn sau 30 phút (`failed`); hàng chờ và duyệt vẫn hoạt động.

## Sự kiện

### Phát

| Sự kiện | Khi | Payload chính |
|---|---|---|
| `AgentJobRequested.v1` | Lần quét có dữ liệu thô | `agent: scout`, `job_id`, `reply_to: ideas`, `input` như trên, `budget_usd` |
| `IdeaApproved.v1` | Người duyệt | idea_id, title, platform, tags, note, score, top 3 video tham khảo, số liệu trend. Đủ để Project không cần hỏi lại |
| `IdeaRejected.v1` | Người loại hoặc quá hạn | idea_id, title, reason |

### Nhận

| Sự kiện | Xử lý |
|---|---|
| `AgentJobCompleted` (reply_to `ideas`) | Signal `ScanWorkflow`. Kết quả: danh sách `{ title, platform, tags, score, score_reason, refs[], embedding }` |
| `AgentJobFailed` | Signal lỗi, `scans.state = failed` |
| `ProjectLinked` | Gắn `project_id` vào ý tưởng |

## Hợp đồng job `scout` (định nghĩa ở 03 AI)

```jsonc
// input
{ "raw_url": "https://…/ideas/scans/s_123.json?X-Amz-…", "niches": ["Thú cưng", "Tết"], "min_score": 65, "max_items": 3, "locale": "vi-VN" }
// output
{ "ideas": [ { "title": "…", "platform": "TikTok", "tags": ["…"], "score": 84, "score_reason": "…", "refs": [ { "url": "…", "views": 820000 } ], "embedding": [0.01, …] } ] }
```
