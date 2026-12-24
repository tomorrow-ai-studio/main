# 01 Ý tưởng

Module trả lời câu hỏi **làm video gì**. Nguyên tắc chung ở [README](../README.md).

| File | Nội dung |
|---|---|
| [ha-tang.md](ha-tang.md) | Thành phần trên k8s |
| [du-lieu-api.md](du-lieu-api.md) | Dữ liệu, API, sự kiện, luồng quét |
| [ke-hoach.md](ke-hoach.md) | Kế hoạch code và kiểm thử |

## Mục đích

Thu thập trend theo lịch, nhờ module AI biến trend thành ý tưởng có điểm, đưa vào hàng chờ cho người duyệt. Khi người duyệt, báo cho Project tạo dự án.

## Phạm vi

| Có | Không |
|---|---|
| Lấy dữ liệu trend thô: YouTube Data API, nguồn TikTok (adapter, xem dưới) | Gọi model, chấm điểm bằng AI (nhờ agent Trinh sát ở [03 AI](../03-ai/)) |
| Lịch quét, quét ngay, nền tảng, niche, bộ lọc điểm, số tối đa, tự loại quá hạn | Cấu hình model và prompt của Trinh sát (ở 03 AI → Agent) |
| Hàng chờ: duyệt, loại, khôi phục, thêm tay | Tạo dự án, brief (ở [02 Project](../02-project/)) |
| Khử trùng ý tưởng mới với ý tưởng cũ | Bộ nhớ studio, số liệu bài đã đăng (ở 03 AI; Trinh sát tự tra khi chấm) |

### Nguồn TikTok

TikTok không có API chính thức cho dùng thương mại (Research API chỉ cấp cho học thuật). Lấy dữ liệu qua một interface `TrendSource` có nhiều cách triển khai, chọn trong cài đặt:

| Cách | Mô tả | Mặc định |
|---|---|---|
| `manual` | Người dán hashtag hoặc link; module không tự quét TikTok | Có |
| `third_party` | Dịch vụ bên thứ ba (Apify, EnsembleData, TikAPI…), key giữ trong Secret của module, NetworkPolicy mở riêng tới domain đó | Không, cần chủ dự án chấp nhận rủi ro điều khoản |
| `research_api` | Để sẵn nếu được cấp quyền | Không |

YouTube dùng `youtube_api` (Data API v3, chính thức).

## Giao diện (`/ideas/*`)

Chuyển từ mock `studio-ui/src/pages/Ideas.jsx`, `Scout.jsx`:

| Route | Nội dung |
|---|---|
| `/ideas/` | Hàng chờ (Chờ duyệt / Đã duyệt / Đã loại), lọc, tìm; dải lần quét gần nhất / tới / phạm vi; nút Quét ngay, Thêm ý tưởng, Lịch quét |
| `/ideas/:id` | Nguồn, số liệu, video tham khảo, điểm và lý do chấm, Duyệt / Loại, link sang dự án khi đã có |
| `/ideas/settings` | Lịch quét, nguồn (YouTube, TikTok + cách lấy), niche, bộ lọc. Link "Model và prompt của Trinh sát" sang `/ai/agents/scout` |
| `/ideas/fragments/pending-count` | Fragment cho thanh bên |

## Câu hỏi mở

- Quota YouTube Data API (mặc định 10.000 đơn vị/ngày, `search.list` tốn 100): bao nhiêu niche × tần suất là đủ?
- TikTok dùng cách nào? Nếu `third_party`, ngân sách tháng bao nhiêu?
- Một cấu hình quét cho cả studio, hay nhiều cấu hình theo kênh?
