# 03 AI: kế hoạch code và kiểm thử

Thuộc module [03 AI provider và AI orchestration](README.md). Thứ tự, phụ thuộc và người làm ở [lo-trinh.md](../lo-trinh.md). Module xây theo lớp, mỗi lớp mở khoá một giai đoạn của module khác.

## G1 – Lõi: provider + runtime agent + AgentJob (3 tuần)

| # | Việc | Phần | Kiểm chứng |
|---|---|---|---|
| G1-AI-01 | Khung module, chart, `pg-ai`, LiteLLM ghim tag | A | `/ai/healthz` |
| G1-AI-02 | Provider, key (ghi Secret), kiểm tra kết nối, model, sinh cấu hình LiteLLM và reload | A | Thêm key OpenRouter trên UI, gọi thử được |
| G1-AI-03 | Model mặc định theo bước, `ModelCatalogChanged`; web provider + mặc định (từ mock) | A | Đổi mặc định, sự kiện phát đi |
| G1-AI-04 | Runtime agent: vòng lặp tool mỏng, tool registry, `agents/*.yaml`, prompt có phiên bản | B | Test với LiteLLM giả |
| G1-AI-05 | `AgentJobWorkflow` + hợp đồng, agent `scout` | B | Ý tưởng gửi job → nhận ý tưởng có điểm |
| G1-AI-06 | Virtual key, `cost_entries`, `CostRecorded` | E | Chi phí job scout hiện ở `/ai/costs` |
| G1-AI-07 | Trang Lượt chạy (đọc từ Temporal + DB) | B | Xem được prompt, phản hồi của lần quét |

## G2 – Đạo diễn phần chữ (3 tuần, cùng 02 Project)

| # | Việc | Kiểm chứng |
|---|---|---|
| G2-AI-01 | `DirectorWorkflow`: kế hoạch 17 task, phụ thuộc, mốc theo mức tự chủ, signal từ Project | Dừng ở mốc `human`, chạy tiếp khi duyệt |
| G2-AI-02 | Agent: Đạo diễn, Biên kịch, Phân cảnh, Critic (chữ) | Brief → kịch bản → storyboard trên dev |
| G2-AI-03 | Chat Đạo diễn, đề xuất thay đổi (tính tác động theo đồ thị phụ thuộc) | Nhắn trên Project → Đạo diễn trả lời |
| G2-AI-04 | Ngân sách: chặn cứng ở LiteLLM, hỏi người ở 80% | Test vượt ngân sách |
| G2-AI-05 | Trang Agent: xem/sửa nháp prompt, chạy eval | Eval Biên kịch với 5 brief mẫu |

## G3 – Media và công cụ vẽ (3–4 tuần)

| # | Việc | Phần |
|---|---|---|
| G3-AI-01 | `media-worker`: fal (ảnh), Kling/Veo/Runway (video), ElevenLabs (TTS) | A |
| G3-AI-02 | Image `studio-ai-render-runner`, namespace sandbox, `render-dispatcher`, trang Công cụ vẽ (từ mock) | C |
| G3-AI-03 | Agent Thiết kế nhân vật/bối cảnh (`ai` + `code`), Âm thanh, Quay shot, Dựng; animatic | B |
| G3-AI-04 | Critic đa phương thức (trích khung hình) | B |
| G3-AI-05 | `/ai/media/{id}` cho trang Project | tất cả |

## G4 – Bộ nhớ và Phát hành (2 tuần)

| # | Việc | Phần |
|---|---|---|
| G4-AI-01 | Agent `publisher` (gói đăng) qua `AgentJob` | B |
| G4-AI-02 | `MetricsCollected` → agent rút bài học → `lessons` (pgvector); tool `search_memory` cho Trinh sát, Biên kịch, Đạo diễn | D |
| G4-AI-03 | Trang Bộ nhớ | D |

## Kiểm thử

- **Workflow**: Temporal test environment (time-skipping) cho duyệt, trả lại, vượt ngân sách, task lỗi 3 lần, huỷ, provider hỏng chuyển dự phòng.
- **Replay**: lịch sử workflow từ dev phải replay được sau khi đổi code.
- **Hợp đồng**: input/output mọi `AgentJob` và mọi sự kiện khớp schema.
- **Provider giả**: server trả lời giả để CI không tốn tiền; key không bao giờ xuất hiện trong log, response, sự kiện.
- **Sandbox**: bộ code độc hại mẫu (import `fs`, `child_process`, gọi mạng, vòng lặp vô hạn) phải bị chặn ở typecheck, NetworkPolicy hoặc deadline.
- **Eval agent**: chạy thủ công trước khi đổi prompt hoặc model của Biên kịch, Critic, Trinh sát.
