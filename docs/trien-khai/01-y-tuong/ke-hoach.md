# 01 Ý tưởng: kế hoạch code và kiểm thử

Thuộc module [01 Ý tưởng](README.md). Thứ tự, phụ thuộc và người làm ở [lo-trinh.md](../lo-trinh.md).

## G1 (3 tuần, song song với AI lõi)

| # | Việc | Kiểm chứng |
|---|---|---|
| G1-YT-01 | Sinh khung từ mẫu module, chart, `pg-ideas` | `/ideas/healthz` qua ingress |
| G1-YT-02 | Model dữ liệu + migration Drizzle, API ý tưởng, thêm tay | Test API |
| G1-YT-03 | Web: hàng chờ + chi tiết (chuyển từ mock, dùng `@studio/design-system`) | Duyệt, loại, thêm tay trên dev |
| G1-YT-04 | Duyệt → outbox → `IdeaApproved` | Consumer thử nhận đúng 1 lần kể cả khi restart api |
| G1-YT-05 | Cài đặt quét + Temporal Schedule | Đổi lịch trên UI, Schedule trong Temporal UI đổi theo |
| G1-YT-06 | `TrendSource` YouTube, `ScanWorkflow` tới bước ghi dữ liệu thô | Quét ngay ra file thô trong bucket |
| G1-YT-07 | `AgentJobRequested` / `AgentJobCompleted` với agent `scout` (cần G1-AI-05) | Quét ngay trả về ý tưởng thật có điểm |
| G1-YT-08 | Khử trùng, lọc, tự loại quá hạn | Test với dữ liệu mẫu |
| G1-YT-09 | Fragment `pending-count` | Thanh bên hiện số |

Trong lúc 03 AI chưa xong, dùng **agent giả** (một consumer nhỏ trả kết quả cố định) để làm G1-YT-07.

## G5

| # | Việc |
|---|---|
| G5-YT-01 | `TrendSource` TikTok `manual` (dán hashtag/link, Trinh sát chấm) |
| G5-YT-02 | `third_party` nếu chủ dự án đồng ý |

## Kiểm thử

- Unit: lọc, khử trùng, tính lần quét tới, chuyển trạng thái scan.
- Hợp đồng: payload `IdeaApproved`, `AgentJobRequested` khớp schema trong `contracts/`.
- Tích hợp: YouTube API bằng bản ghi (VCR) để không tốn quota trong CI.
- Hỏng phụ thuộc: tắt module AI → quét chuyển `failed` sau timeout, hàng chờ vẫn dùng được.
