# Kế hoạch triển khai G0 → G5

Gom việc từ các file `ke-hoach.md` của từng module thành một kế hoạch theo thời gian. File này là **nguồn chính về thứ tự và phụ thuộc**; chi tiết kỹ thuật của từng việc nằm ở tài liệu module.

| Mã module | Module | Tài liệu |
|---|---|---|
| `NT` | Hạ tầng chung | [nen-tang-chung.md](nen-tang-chung.md) |
| `YT` | 01 Ý tưởng | [01-y-tuong/](01-y-tuong/) |
| `PR` | 02 Project | [02-project/](02-project/) |
| `AI` | 03 AI provider và AI orchestration | [03-ai/](03-ai/) |

Mã việc: `G<giai đoạn>-<module>-<số>`, ví dụ `G1-AI-05`.

**Giả định nguồn lực:** 2 người toàn thời gian. **P1** nghiêng backend/AI (Temporal, agent, LiteLLM), **P2** nghiêng fullstack/hạ tầng (Helm, web, Project). Ước lượng tính bằng ngày công (nc) và chỉ là thứ tự độ lớn. Sức chứa: 5 nc mỗi người mỗi tuần.

---

## 1. Toàn cảnh

```
Tuần      1  2 | 3  4  5 | 6  7  8 | 9  10 11 12 | 13 14 | 15 →
G0 NT     ████ |         |         |             |       |
G1 AI          | ███████ |         |             |       |
G1 YT          | ███████ |         |             |       |
G2 AI          |         | ███████ |             |       |
G2 PR          |         | ███████ |             |       |
G3 AI          |         |      ░░ | ███████████ |       |      ░░ = làm sớm nếu rảnh (sandbox render)
G3 PR          |         |         |      ██████ |       |
G4 PR / AI     |         |         |             | █████ |
G5             |         |         |             |       | ████ liên tục
Mốc demo      D0         D1        D2            D3      D4
```

| Mốc | Tuần | Demo trên cluster dev |
|---|---|---|
| **D0** | cuối tuần 2 | Đăng nhập vào `virture-studio.vodka.bid`, thấy shell và trang Hướng dẫn; module "hello" chạy đủ web → api → DB → sự kiện |
| **D1** | cuối tuần 5 | Bấm Quét ngay → YouTube thật → Trinh sát (model thật) chấm điểm → ý tưởng vào hàng chờ; xem lượt chạy và chi phí ở `/ai` |
| **D2** | cuối tuần 8 | Duyệt ý tưởng → dự án → Đạo diễn viết brief, kịch bản, storyboard chữ; duyệt mốc, chat với Đạo diễn |
| **D3** | cuối tuần 12 | Dự án đi tới bản dựng cuối: nhân vật, lời đọc, animatic, shot (ai và code), dựng |
| **D4** | cuối tuần 14 | Gói đăng → đăng lên kênh thử (private) → số liệu → bài học xuất hiện ở bộ nhớ và Trinh sát dùng lần sau |

### Sức chứa so với khối lượng

| Giai đoạn | Tuần | Sức chứa mỗi người | P1 | P2 | Đánh giá |
|---|---|---|---|---|---|
| G0 | 2 | 10 nc | 9 | 12 | P2 quá 2 nc → chuyển G0-NT-09 (dashboard) cho P1; vẫn không còn dự phòng |
| G1 | 3 | 15 nc | 17 | 16.5 | **Cả hai quá tải** → dời G1-AI-07 (trang Lượt chạy) sang G2, hoặc kéo G1 thành 3,5 tuần |
| G2 | 3 | 15 nc | 12.5 | 17 | P2 quá 2 nc → dời G2-AI-05 (trang Agent) sang G3 |
| G3 | 4 | 20 nc | 14.5 | 12 | Còn dư → làm G3-AI-02 sớm, đỡ cho G2 |
| G4 | 2 | 10 nc | 6.5 | 8.5 | Còn dư → dùng sửa lỗi tích lũy, đăng ký OAuth |

Với 2 người, lộ trình 14 tuần **không có dự phòng** ở G0–G2. Thực tế nên tính **16–17 tuần** tới D4, hoặc thêm người thứ ba cho phần web (các trang chuyển từ mock) trong G1–G2.

### Đường găng

```
G0-NT-01 → G0-NT-06 → G0-NT-07 → G1-AI-01 → G1-AI-04 → G1-AI-05 → G2-AI-01 → G2-AI-02
        → G3-AI-03 (agent hình, cần G3-AI-01 media + G3-AI-02 render) → G4-PR-01 → G4-PR-02 → G4-PR-03 → G4-AI-02
```

Runtime agent (`G1-AI-04`) và Đạo diễn (`G2-AI-01`) nằm trên đường găng: trễ ở đây kéo trễ mọi giai đoạn sau. Giao P1 làm, không chia nhỏ cho nhiều người.

### Cách làm song song mà không chờ nhau

| Chờ | Dùng tạm |
|---|---|
| Ý tưởng chờ agent Trinh sát thật | **Agent giả**: consumer trả `AgentJobCompleted` cố định (`G1-YT-07` làm trước bằng bản giả) |
| Project chờ Đạo diễn thật | **Đạo diễn giả**: phát sự kiện theo kịch bản cố định, giống mô phỏng trong mock (`G2-PR-03`) |
| Agent chờ provider thật | **LiteLLM giả**: server trả lời cố định, dùng cả trong CI |
| Project chờ media thật | Ảnh/video mẫu tĩnh trong bucket AI, phục vụ qua `/ai/media` |

Mọi bản giả nói đúng **schema sự kiện trong `contracts/`**, nên thay bằng bản thật không cần sửa module bên kia. Vì vậy `contracts/` cho từng giai đoạn phải chốt ở **ngày đầu** giai đoạn đó.

---

## 2. G0 Nền móng (tuần 1–2)

**Mục tiêu:** khung chạy được cho mọi module; không có nghiệp vụ.

**Cần chốt trước khi bắt đầu:** registry image; một hay nhiều cluster CNPG; đăng nhập (oauth2-proxy hay Authentik); hạ tầng chung dùng chung hay tách theo môi trường. (README mục 9, câu 1–4)

| Mã | Việc | Người | nc | Phụ thuộc |
|---|---|---|---|---|
| G0-NT-01 | Monorepo: workspace npm, pyproject cho libs, cấu trúc `modules/`, `contracts/`, `platform/` | P2 | 1 | — |
| G0-NT-02 | Chart `platform/helm/infra`: NATS, Temporal (dời từ `studio-infra`), MinIO ghim tag | P2 | 3 | 01 |
| G0-NT-03 | Chart `platform/helm/edge`: oauth2-proxy, Ingress cloudflare-tunnel, host đúng quy ước | P2 | 2 | 01 |
| G0-NT-04 | Shell + `<studio-shell>` + trang Hướng dẫn từ mock | P2 | 2 | 03, 05 |
| G0-NT-05 | `@studio/design-system` React + Lucide; chuyển `ModelPicker`, `VideoPlayer` | P2 | 3 | 01 |
| G0-NT-06 | `@studio/common`: CloudEvents, NATS, outbox, inbox, log, trace | P1 | 4 | 01 |
| G0-NT-07 | Mẫu module + module "hello" đi đủ đường | P1 | 2 | 02, 03, 06 |
| G0-NT-08 | CI (lọc theo đường dẫn) + Fleet bundle cho hello | P1 | 2 | 07 |
| G0-NT-09 | Dashboard Grafana chung, cảnh báo consumer chậm | P2 | 1 | 07 |
| G0-NT-10 | Bộ `contracts/events/` cho G1: `AgentJobRequested`, `AgentJobCompleted`, `AgentJobFailed`, `IdeaApproved`, `IdeaRejected`, `ModelCatalogChanged`, `CostRecorded` | P1 | 1 | 01 |

**Tổng:** P1 ≈ 9 nc, P2 ≈ 12 nc.

**Xong khi (D0):** xem bảng mốc demo ở mục 1. Thêm: xoá pod NATS giữa chừng, sự kiện của hello không mất và không xử lý trùng.

**Rủi ro:**

| Rủi ro | Xử lý |
|---|---|
| Fleet không nhận chart ngoài bundle | Mỗi module một bundle chứa chart của nó (đã chọn sẵn) |
| Chưa có registry | Tạm build bằng podman và đẩy vào registry trong cluster |
| Cloudflare Tunnel với oauth2-proxy và SSE | Thử SSE qua tunnel ngay trong G0-NT-03 (annotation `disable-chunked-encoding` có thể ảnh hưởng) |

---

## 3. G1 AI lõi + Ý tưởng (tuần 3–5)

**Mục tiêu:** vòng đầu tiên có AI thật: trend → Trinh sát → hàng chờ → duyệt.

**Cần chốt:** key provider dùng cho dev (ít nhất OpenRouter); quota YouTube Data API và số niche; prompt và agent sửa qua git hay UI (03 AI câu hỏi mở).

| Mã | Việc | Người | nc | Phụ thuộc |
|---|---|---|---|---|
| G1-AI-01 | Khung module AI, chart, `pg-ai`, LiteLLM ghim tag | P1 | 1 | G0 |
| G1-AI-02 | Provider, key (ghi Secret), kiểm tra kết nối, model, sinh cấu hình LiteLLM | P1 | 3 | 01 |
| G1-AI-03 | Model mặc định, `ModelCatalogChanged`; web provider + mặc định từ mock | P2 | 3 | 02 |
| G1-AI-04 | Runtime agent: vòng lặp tool, tool registry, `agents/*.yaml`, prompt có phiên bản | P1 | 4 | 01 |
| G1-AI-05 | `AgentJobWorkflow` + hợp đồng; agent `scout` | P1 | 3 | 02, 04 |
| G1-AI-06 | Virtual key, `cost_entries`, `CostRecorded`, trang chi phí đơn giản | P1 | 2 | 02 |
| G1-AI-07 | Trang Lượt chạy | P2 | 2 | 04 |
| G1-YT-01 | Khung module Ý tưởng, chart, `pg-ideas` | P2 | 1 | G0 |
| G1-YT-02 | Dữ liệu + migration Drizzle, API ý tưởng, thêm tay | P2 | 2 | 01 |
| G1-YT-03 | Web hàng chờ + chi tiết từ mock | P2 | 3 | 02, G0-NT-05 |
| G1-YT-04 | Duyệt → outbox → `IdeaApproved` | P2 | 1 | 02 |
| G1-YT-05 | Cài đặt quét + Temporal Schedule | P2 | 2 | 02 |
| G1-YT-06 | `TrendSource` YouTube, `ScanWorkflow` tới bước dữ liệu thô | P1 | 2 | 05 |
| G1-YT-07 | Gửi/nhận `AgentJob` với `scout` (bản giả trước, bản thật khi xong G1-AI-05) | P1 | 1 | 06, G1-AI-05 |
| G1-YT-08 | Khử trùng, lọc, tự loại quá hạn | P2 | 2 | 07 |
| G1-YT-09 | Fragment `pending-count` | P2 | 0.5 | 03 |
| G1-NT-01 | `contracts/` cho G2 (`ProductionStarted`, `PlanUpdated`, `TaskUpdated`, `ArtifactPublished`, `Milestone*`, chat, `ChangeRequest*`, `ProductionCommand`, `ProjectLinked`) | P1 | 1 | — |

**Tổng:** P1 ≈ 17 nc, P2 ≈ 16.5 nc.

**Xong khi (D1):** xem bảng mốc demo ở mục 1. Thêm: tắt module AI thì lần quét chuyển `failed` sau timeout, hàng chờ vẫn dùng được.

**Rủi ro:**

| Rủi ro | Xử lý |
|---|---|
| Quota YouTube hết khi thử nhiều | VCR trong CI; dev dùng 1–2 niche |
| Runtime agent tự viết mất nhiều thời gian hơn dự kiến | Giữ thật mỏng: chỉ chat completions + tool calling chuẩn OpenAI, không streaming, không framework |
| Chấm điểm kém | Bộ eval nhỏ cho `scout` (10 cụm trend mẫu, điểm mong đợi) trước khi tối ưu prompt |

---

## 4. G2 Project + Đạo diễn phần chữ (tuần 6–8)

**Mục tiêu:** dự án chạy từ ý tưởng tới storyboard chữ, con người duyệt mốc và chat với Đạo diễn.

**Cần chốt:** có "sửa rồi duyệt" kịch bản trên UI không; giới hạn số dự án song song; mức tự chủ mặc định theo mốc (lấy theo README gốc mục 4).

| Mã | Việc | Người | nc | Phụ thuộc |
|---|---|---|---|---|
| G2-PR-01 | Khung module Project, chart, `pg-projects`, consumer `IdeaApproved` | P2 | 1.5 | G1-YT-04 |
| G2-PR-02 | Dữ liệu gốc: dự án, brief, mốc, quyết định; tạo dự án tay | P2 | 2 | 01 |
| G2-PR-03 | `ProductionStarted` + bản sao từ sự kiện AI; **Đạo diễn giả** | P2 | 3 | 02, G1-NT-01 |
| G2-PR-04 | Web: danh sách, chi tiết, thanh giai đoạn, hộp duyệt, tab Tổng quan / Brief / Kịch bản / Hoạt động / Chi phí | P2 | 4 | 03 |
| G2-PR-05 | SSE | P2 | 1.5 | 03 |
| G2-PR-06 | Chat Đạo diễn, đề xuất thay đổi, `ProductionCommand` (UI + sự kiện) | P2 | 2 | 04 |
| G2-PR-07 | Hàng chờ dự án (giới hạn song song), ngân sách từ `CostRecorded` | P2 | 1 | 03 |
| G2-AI-01 | `DirectorWorkflow`: kế hoạch 17 task, phụ thuộc, mốc theo mức tự chủ, signal từ Project | P1 | 5 | G1-AI-04, G1-AI-05 |
| G2-AI-02 | Agent Đạo diễn, Biên kịch, Phân cảnh, Critic (chữ) | P1 | 4 | 01 |
| G2-AI-03 | Đạo diễn trả lời chat, đề xuất thay đổi (tác động theo đồ thị phụ thuộc) | P1 | 2 | 01 |
| G2-AI-04 | Ngân sách: chặn cứng ở LiteLLM, hỏi người ở 80% | P1 | 1 | 01, G1-AI-06 |
| G2-AI-05 | Trang Agent: xem/sửa nháp prompt, chạy eval | P2 | 2 | G1-AI-04 |
| G2-NT-01 | `contracts/` cho G3 (artifact media, `ProductionCompleted`) | P1 | 0.5 | — |

**Tổng:** P1 ≈ 12.5 nc, P2 ≈ 17 nc. Nếu P2 quá tải, dời G2-AI-05 sang G3.

**Xong khi (D2):** xem bảng mốc demo ở mục 1. Thêm: tắt module AI giữa chừng, duyệt mốc trên Project vẫn ghi nhận, bật lại thì Đạo diễn nhận đủ quyết định.

**Rủi ro:**

| Rủi ro | Xử lý |
|---|---|
| Đạo diễn ra quyết định khó đoán, tốn tiền | Kế hoạch mặc định cố định (17 task); Đạo diễn chỉ được thêm, bớt task ngoài mốc khoá; `max_turns`, ngân sách task |
| Workflow không tất định khi đổi code | Replay test với lịch sử từ dev trong CI ngay từ G2 |
| Bản sao ở Project lệch với AI | Sự kiện mang số phiên bản; Project bỏ sự kiện cũ hơn; có lệnh dựng lại bản sao từ stream |

---

## 5. G3 Hình và render (tuần 9–12)

**Mục tiêu:** sản xuất đủ hình và tiếng tới bản dựng cuối, cả chế độ `ai` và `code`.

**Cần chốt:** có GPU node chưa; provider video chính (Kling, Veo hay Runway) và ngân sách thử; tốc độ render CPU có chấp nhận được không (thử ở G3-AI-02).

| Mã | Việc | Người | nc | Phụ thuộc |
|---|---|---|---|---|
| G3-AI-01 | `media-worker`: fal (ảnh), Kling/Veo/Runway (video), ElevenLabs (TTS) | P1 | 4 | G1-AI-02 |
| G3-AI-02 | Image render runner, namespace sandbox, `render-dispatcher`, trang Công cụ vẽ từ mock | P2 | 6 | G0 (làm sớm từ tuần 8 nếu rảnh) |
| G3-AI-03 | Agent Thiết kế nhân vật/bối cảnh (`ai` + `code`), Âm thanh, Quay shot, Dựng; animatic | P1 | 8 | 01, 02, G2-AI-01 |
| G3-AI-04 | Critic đa phương thức (trích khung hình) | P1 | 2 | 03 |
| G3-AI-05 | `/ai/media/{id}` cho trang Project | P2 | 1 | G2-AI-01 |
| G3-PR-01 | Tab Thiết kế, Shot, Âm thanh hiện media thật | P2 | 3 | G3-AI-05 |
| G3-PR-02 | Chọn take, làm lại shot qua `ProductionCommand` | P2 | 1 | 01 |
| G3-PR-03 | Hộp duyệt mốc Timing phát animatic thật | P2 | 1 | G3-AI-03 |
| G3-NT-01 | `contracts/` cho G4 (`MetricsCollected`, job `publisher`) | P1 | 0.5 | — |

**Tổng:** P1 ≈ 14.5 nc, P2 ≈ 12 nc (G3-AI-02 lớn nhất).

**Xong khi (D3):** xem bảng mốc demo ở mục 1. Thêm: bộ code độc hại mẫu bị chặn trong sandbox; tắt một instance render giữa chừng thì job chuyển sang instance khác.

**Rủi ro:**

| Rủi ro | Xử lý |
|---|---|
| Nhân vật lệch mặt giữa các shot (`ai`) | Ưu tiên chế độ `code` cho dự án đầu; `ai` dùng ảnh tham chiếu + Critic |
| Chi phí video vượt dự kiến | Ngân sách thử riêng; mặc định 1 take/shot ở dev |
| Render Remotion trên CPU chậm | Đo ở tuần đầu G3; nếu chậm, chia khung song song nhiều Job hoặc dùng GPU |

---

## 6. G4 Phát hành và học (tuần 13–14)

**Mục tiêu:** khép vòng: đăng bài, đo kết quả, bài học quay lại Trinh sát và Biên kịch.

**Cần chốt:** kênh thử và tài khoản; nhãn nội dung AI luôn bật; TikTok có làm trong G4 không.

| Mã | Việc | Người | nc | Phụ thuộc |
|---|---|---|---|---|
| G4-AI-01 | Agent `publisher` (gói đăng) qua `AgentJob` | P1 | 2 | G1-AI-05 |
| G4-PR-01 | `ReleaseWorkflow`: chép bản xuất, nhờ `publisher`, duyệt/sửa gói đăng | P2 | 3 | G4-AI-01, G3-AI-03 |
| G4-PR-02 | OAuth YouTube, đăng chế độ private | P2 | 2 | 01 |
| G4-PR-03 | `MetricsWorkflow` + `MetricsCollected` | P2 | 1.5 | 02 |
| G4-AI-02 | Rút bài học → `lessons` (pgvector); tool `search_memory` cho Trinh sát, Biên kịch, Đạo diễn | P1 | 3 | G4-PR-03 |
| G4-AI-03 | Trang Bộ nhớ | P1 | 1.5 | 02 |
| G4-PR-04 | TikTok Content Posting API, lịch đăng (nếu chốt làm) | P2 | 2 | 02 |

**Tổng:** P1 ≈ 6.5 nc, P2 ≈ 8.5 nc. Thời gian còn lại dùng sửa lỗi tích lũy từ G1–G3.

**Xong khi (D4):** xem bảng mốc demo ở mục 1.

**Rủi ro:** xét duyệt OAuth của Google/TikTok cho app có thể mất nhiều ngày. Gửi đăng ký ngay từ G3.

---

## 7. G5 Hoàn thiện (từ tuần 15, liên tục)

Không có hạn chốt; xếp theo ưu tiên sau D4.

| Mã | Việc | Module | Phụ thuộc |
|---|---|---|---|
| G5-YT-01 | Nguồn TikTok `manual` (dán hashtag/link, Trinh sát chấm) | YT | G1 |
| G5-YT-02 | Nguồn TikTok `third_party` (nếu chủ dự án chấp nhận rủi ro điều khoản) | YT | 01 |
| G5-AI-01 | Dashboard chi phí theo agent/dự án/provider, cảnh báo ngân sách tháng | AI | G1-AI-06 |
| G5-NT-01 | KEDA scale `agent-worker`, `media-worker` theo độ dài hàng đợi Temporal | NT, AI | G2 |
| G5-NT-02 | GPU node, ComfyUI hoặc model tự host (nếu cần) | NT, AI | G3 |
| G5-NT-03 | Kiểm thử tải: 5 dự án song song, 20 job render | tất cả | G4 |
| G5-NT-04 | OpenTelemetry collector + Tempo, cây trace xuyên module | NT | G0 |
| G5-AI-02 | Thêm agent mới (dịch, thumbnail, A/B tiêu đề) | AI | G4 |
| G5-PR-01 | Môi trường staging, prod; sao lưu CNPG, khôi phục thử | NT, PR | G4 |

---

## 8. Quyết định theo thời điểm

| Trước | Quyết định | Ảnh hưởng nếu trễ |
|---|---|---|
| G0 | Registry; CNPG riêng hay chung; đăng nhập; hạ tầng theo môi trường | Chặn toàn bộ G0 |
| G1 | Key provider dev; quota YouTube, số niche; prompt qua git hay UI | Chặn G1-AI-02, G1-YT-06 |
| G2 | "Sửa rồi duyệt"; giới hạn dự án song song; mức tự chủ mặc định | Đổi giao diện hộp duyệt và `DirectorWorkflow` |
| G3 | GPU; provider video chính; ngân sách thử | Chặn G3-AI-01, có thể đổi cách render |
| G3 (sớm) | Đăng ký OAuth YouTube/TikTok | Trễ G4 vài ngày tới vài tuần |
| G4 | Kênh thử; nhãn AI; TikTok trong G4 hay G5 | Chặn G4-PR-02, G4-PR-04 |
| G5 | Nguồn TikTok `third_party` | Chỉ ảnh hưởng G5-YT-02 |

## 9. Cách theo dõi

- Mỗi mã việc là một issue (GitHub hoặc công cụ đội dùng), nhãn `G1`, `AI`…; phụ thuộc ghi trong issue.
- Cuối mỗi giai đoạn: demo theo mục "Xong khi", ghi lại những gì chưa đạt, cập nhật file này.
- Khi đổi phạm vi một việc, sửa ở `ke-hoach.md` của module và cập nhật mã, phụ thuộc ở đây.
