# 03 AI provider và AI orchestration

Module trả lời câu hỏi **ai (agent, model, công cụ) làm ra từng thứ và tốn bao nhiêu**. Kiến trúc agent gốc ở [README dự án](../../../README.md) mục 2–6. Nguyên tắc chung ở [README](../README.md).

| File | Nội dung |
|---|---|
| [ha-tang.md](ha-tang.md) | Thành phần trên k8s, sandbox render |
| [du-lieu-api.md](du-lieu-api.md) | Dữ liệu, hợp đồng job, runtime Đạo diễn, sự kiện |
| [ke-hoach.md](ke-hoach.md) | Kế hoạch code theo lớp và kiểm thử |

## Mục đích

Một nơi duy nhất cho mọi việc máy làm. Module nghiệp vụ chỉ nói **muốn gì** (qua sự kiện); module AI quyết định **ai làm, bằng model nào, công cụ nào**, và báo lại kết quả, chi phí.

## Phạm vi: 5 phần bên trong

| Phần | Việc | Từ mock / README |
|---|---|---|
| **A. AI provider** | Provider, API key, kiểm tra kết nối, danh mục model theo loại (chữ, ảnh, video, giọng), model mặc định và dự phòng theo bước; proxy chuẩn OpenAI (LiteLLM) và cổng media bất đồng bộ (video, ảnh, TTS) | Cài đặt → AI model provider, Model mặc định |
| **B. Orchestration** | Đạo diễn (một workflow cho mỗi dự án), đội agent, tool registry có phân quyền, brief/report, Critic, mốc khoá theo mức tự chủ, đề xuất thay đổi; job một lần (`AgentJob`) cho Trinh sát và Phát hành | README mục 2–5 |
| **C. Công cụ vẽ** | Instance Remotion / Motion Canvas / SVG, hàng đợi render, sandbox chạy code do agent viết | Cài đặt → Công cụ vẽ, README mục 2.1 |
| **D. Bộ nhớ studio** | Bài học, phong cách, số liệu video cũ (pgvector), agent tra trước khi làm | README mục 6 |
| **E. Chi phí** | Virtual key theo module/dự án/agent, ngân sách ba tầng, chặn cứng, báo cáo | README mục 8 |

| Không làm |
|---|
| Giữ dữ liệu gốc của ý tưởng, dự án, bài đăng (chỉ nhận qua sự kiện) |
| Quyết định thay người ở mốc `human`, đăng bài |
| Giao diện quản lý dự án (Project) hay hàng chờ ý tưởng (Ý tưởng) |

Agent không tách thành service riêng: mỗi agent là `agents/<id>.yaml` + prompt, cùng runtime.

## Giao diện (`/ai/*`)

| Route | Nội dung |
|---|---|
| `/ai/providers`, `/ai/providers/:id` | Provider, key (chỉ hiện 4 ký tự cuối), base URL, kiểm tra kết nối, model |
| `/ai/defaults` | Cách làm + model chính + dự phòng theo bước |
| `/ai/agents`, `/ai/agents/:id` | Danh sách agent, model, tool được phép, giới hạn, prompt (có phiên bản), bộ eval |
| `/ai/runs`, `/ai/runs/:task_id` | Lượt chạy: brief, từng lượt gọi model và tool, phản hồi, chi phí, cây "vì sao Đạo diễn quyết định" |
| `/ai/tools`, `/ai/tools/:id` | Công cụ vẽ: instance, render thử, hàng đợi, job gần đây |
| `/ai/memory` | Bộ nhớ studio: tìm kiếm, sửa, xoá bài học |
| `/ai/costs` | Chi phí theo module, dự án, agent, provider; ngân sách tháng |
| `/ai/media/:artifact_id` | Trả media (ảnh, video, sheet) cho trang Project, kiểm tra quyền |

## Câu hỏi mở

- Prompt và `agents/*.yaml` sửa qua git (cần deploy) hay trên UI (phiên bản trong DB)? Đề xuất: nguồn trong git, UI cho phép bản nháp và thử eval rồi tạo PR.
- Ngân sách cấp studio theo tháng: chặn cứng ở LiteLLM và cảnh báo sớm ở Đạo diễn (hỏi người khi tới 80%)?
- Render video dài trên CPU có đủ nhanh, hay cần chia khung song song nhiều Job? Có GPU node chưa?
- Module này lớn. Nếu sau này cần, phần C (công cụ vẽ) tách được thành module riêng mà không đổi hợp đồng với Ý tưởng và Project.
