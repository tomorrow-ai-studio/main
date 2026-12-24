# 02 Project: kế hoạch code và kiểm thử

Thuộc module [02 Project](README.md). Thứ tự, phụ thuộc và người làm ở [lo-trinh.md](../lo-trinh.md).

## G2 – Dự án và Đạo diễn phần chữ (3 tuần, cùng 03 AI)

| # | Việc | Kiểm chứng |
|---|---|---|
| G2-PR-01 | Khung module, chart, `pg-projects`, consumer `IdeaApproved` | Duyệt ý tưởng → dự án xuất hiện |
| G2-PR-02 | Dữ liệu gốc: dự án, brief, mốc, quyết định; tạo dự án tay | Test API |
| G2-PR-03 | `ProductionStarted` + bản sao từ `PlanUpdated`, `TaskUpdated`, `ArtifactPublished` | Bảng việc cập nhật khi AI chạy |
| G2-PR-04 | Web: danh sách, chi tiết, thanh giai đoạn, hộp duyệt, tab Tổng quan / Brief / Kịch bản / Hoạt động / Chi phí (từ mock) | Duyệt mốc trên dev |
| G2-PR-05 | SSE | Trạng thái đổi không cần tải lại |
| G2-PR-06 | Chat Đạo diễn, đề xuất thay đổi, `ProductionCommand` | Nhắn → Đạo diễn trả lời → đề xuất → đồng ý |
| G2-PR-07 | Hàng chờ dự án (giới hạn song song), ngân sách hiển thị từ `CostRecorded` | Tạo 3 dự án khi giới hạn 2 → 1 dự án chờ |

Khi 03 AI chưa có Đạo diễn, dùng **Đạo diễn giả** (consumer phát sự kiện theo kịch bản cố định, giống mô phỏng trong mock) để làm giao diện.

## G3 – Media

| # | Việc |
|---|---|
| G3-PR-01 | Tab Thiết kế, Shot, Âm thanh hiện media qua `/ai/media/<id>` (thay trình phát vẽ bằng code của mock) |
| G3-PR-02 | Chọn take, làm lại shot qua `ProductionCommand` |
| G3-PR-03 | Hộp duyệt mốc Timing phát animatic thật |

## G4 – Phát hành

| # | Việc | Kiểm chứng |
|---|---|---|
| G4-PR-01 | `ReleaseWorkflow`: chép bản xuất, nhờ agent Phát hành, duyệt/sửa gói đăng | Gói đăng hiện để sửa |
| G4-PR-02 | Kết nối tài khoản YouTube (OAuth), đăng ở chế độ private trước | Video lên kênh thử |
| G4-PR-03 | `MetricsWorkflow` + `MetricsCollected` (dev: rút ngắn thời gian) | AI nhận số liệu |
| G4-PR-04 | TikTok Content Posting API (sau khi kiểm tra điều khoản), lịch đăng | |

## Kiểm thử

- Unit: chuyển trạng thái mốc, quy tắc ai được quyết định mốc nào, tính ngân sách.
- Hợp đồng: mọi sự kiện phát/nhận khớp schema `contracts/`.
- Dựng lại bản sao: xoá bảng bản sao, phát lại sự kiện từ stream NATS → giao diện như cũ.
- Hỏng phụ thuộc: tắt module AI → duyệt mốc vẫn ghi nhận, AI bật lại thì nhận đủ quyết định.
- Không đăng được khi chưa có người bấm Đăng (test workflow).
