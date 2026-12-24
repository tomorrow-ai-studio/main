# 02 Project

Module trả lời câu hỏi **video này đang ở đâu, ai duyệt, đăng ở đâu, kết quả ra sao**. Thiết kế nghiệp vụ và giao diện ở [thiet-ke-project.md](../../thiet-ke-project.md). Nguyên tắc chung ở [README](../README.md).

| File | Nội dung |
|---|---|
| [ha-tang.md](ha-tang.md) | Thành phần trên k8s |
| [du-lieu-api.md](du-lieu-api.md) | Dữ liệu, API, sự kiện, luồng phát hành |
| [ke-hoach.md](ke-hoach.md) | Kế hoạch code và kiểm thử |

## Mục đích

Là nơi con người quản lý dự án: xem tiến độ, duyệt các mốc khoá, nói chuyện với Đạo diễn, giữ ngân sách, nhận bản xuất, đăng bài và theo dõi kết quả. Việc sản xuất thật do module [03 AI](../03-ai/) làm; Project gửi yêu cầu và quyết định của người, nhận lại trạng thái qua sự kiện.

## Phạm vi

| Có | Không |
|---|---|
| Dự án: tạo từ ý tưởng hoặc tạo tay, định dạng, nền tảng, ngôn ngữ, ngân sách, mức tự chủ theo mốc | Chạy Đạo diễn, agent, gọi model, render (03 AI) |
| Brief (nguồn sự thật, khoá ở mốc Brief) | Prompt, model, công cụ vẽ (03 AI) |
| Quyết định của người: duyệt, trả lại, sửa rồi duyệt, đồng ý/bỏ đề xuất thay đổi, chọn take, yêu cầu làm lại | Quyết định ở mốc `director`/`auto` (Đạo diễn tự làm, Project chỉ ghi nhận) |
| Bản sao để hiển thị: kế hoạch, task, artifact, shot, tin nhắn Đạo diễn, chi phí (dựng từ sự kiện của AI) | File làm việc của agent (ở bucket AI; Project chỉ hiện qua URL media) |
| Phát hành: bản xuất (chép về bucket Project), gói đăng (duyệt/sửa), tài khoản nền tảng, đăng bài, lịch đăng | Soạn gói đăng (agent Phát hành ở 03 AI) |
| Thu số liệu 24h/7 ngày, gửi cho AI | Rút bài học, bộ nhớ studio (03 AI) |

## Giao diện (`/projects/*`)

Chuyển từ mock `Projects.jsx`, `project/Tabs.jsx`:

| Route | Nội dung |
|---|---|
| `/projects/` | Danh sách, lọc Chờ tôi / Đang chạy / Xong / Đã huỷ, nút Tạo dự án |
| `/projects/:id` | Thanh giai đoạn, hộp duyệt mốc, khung chat Đạo diễn, các tab |
| `/projects/:id/overview` | Bảng việc theo giai đoạn (bản sao từ AI); đổi cách làm/model của task chưa chạy → `ProductionCommand` |
| `/projects/:id/brief`, `/script`, `/design`, `/shots`, `/audio` | Hiện artifact qua URL `/ai/media/...`; chọn take, làm lại shot |
| `/projects/:id/release` | Bản xuất, QC, gói đăng, nút Đăng / Lên lịch, kết quả sau đăng |
| `/projects/:id/activity`, `/cost` | Dòng hoạt động, chi phí; mỗi task có link "Xem lượt chạy" sang `/ai/runs/<task_id>` |
| `/projects/settings/accounts` | Kết nối tài khoản YouTube, TikTok |
| `/projects/fragments/awaiting-count` | Fragment cho thanh bên |

Cập nhật thời gian thực bằng **Server-Sent Events** (`/projects/api/projects/{id}/stream`): đi qua Cloudflare Tunnel ổn hơn WebSocket.

## Câu hỏi mở

- Người có sửa trực tiếp kịch bản trên UI ("sửa rồi duyệt")? Nếu có, Project gửi nội dung sửa trong `MilestoneApproved` và AI lưu thành phiên bản mới.
- Giới hạn số dự án sản xuất song song đặt ở đâu? Đề xuất: Project giữ hàng chờ dự án, chỉ gửi `ProductionStarted` khi số dự án đang chạy dưới mức cấu hình.
- Nhãn nội dung AI khi đăng (YouTube, TikTok) có luôn bật? Đề xuất: luôn bật.
