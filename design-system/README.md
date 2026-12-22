# Studio design system

Design system cho giao diện **AI Video Studio**, gồm các màn hình: hàng chờ ý tưởng, project, các cổng duyệt từng bước, chọn model và theo dõi render.

Ý tưởng chủ đạo là **phòng dựng phim**:
- Nền graphite trung tính.
- **Khung xem video luôn tối**, để đánh giá đúng màu của cảnh quay.
- Chỉ một màu nhấn là đỏ đèn REC (`tally`), dùng cho hành động chính và trạng thái đang render.
- Mỗi bước pipeline có một **màu track** riêng, giống màu track trong phần mềm dựng.

Mở [index.html](index.html) để xem toàn bộ token và component chạy thật (`npm run preview` → http://localhost:4173).

```
design-system/
├── tokens/tokens.json     # NGUỒN DUY NHẤT của mọi giá trị
├── scripts/build.mjs      # sinh dist/ + kiểm tra tương phản WCAG
├── dist/                  # AUTO-GENERATED - không sửa tay
│   ├── tokens.css         # CSS variables --ds-*, theme sáng/tối
│   ├── tailwind.css       # @theme cho Tailwind v4
│   ├── tokens.ts          # object có kiểu cho JS / Remotion
│   └── tokens.json        # giá trị đã resolve
├── css/components.css     # component class .ds-*
└── index.html             # trang preview / tài liệu sống
```

## Quy trình sửa token

1. Sửa `tokens/tokens.json`.
2. Chạy `npm run build`. Script kiểm tra 17 cặp màu × 2 theme theo WCAG AA (chữ ≥ 4.5, focus ring ≥ 3) và **dừng nếu có cặp không đạt**.
3. Commit cả `tokens.json` lẫn `dist/`.

Khi thêm một cặp chữ/nền mới, thêm nó vào `contrast.pairs` trong `tokens.json` để script kiểm tra luôn cặp đó.

## Dùng trong Next.js (Tailwind v4)

```css
/* apps/web/app/globals.css */
@import "tailwindcss";
@import "@studio/design-system/tokens.css";
@import "@studio/design-system/tailwind.css";
@import "@studio/design-system/components.css";
```

```tsx
// app/layout.tsx: font qua next/font, gán vào biến mà tokens dùng
import { Be_Vietnam_Pro, JetBrains_Mono } from "next/font/google";
const sans = Be_Vietnam_Pro({ subsets: ["vietnamese", "latin"], weight: ["400", "500", "600", "700"] });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"] });

<html lang="vi" data-theme="dark" style={{ "--ds-font-sans": sans.style.fontFamily, "--ds-font-mono": mono.style.fontFamily }}>
  <body className="ds-root">…</body>
</html>
```

Có hai cách viết, dùng song song được:
- **Class component:** `<span className="ds-badge" data-status="awaiting">Chờ duyệt</span>`
- **Utility Tailwind** cho layout: `bg-surface text-fg-muted border-border rounded-md aspect-vertical font-mono`.

  Lưu ý: token `text*` được đổi tên thành `fg*` để tránh class kiểu `text-text-muted`.

**Trong Remotion** (overlay, phụ đề, intro thương hiệu), import `tokens` từ `@studio/design-system/tokens` để lấy giá trị hex đã resolve.

## Theme

| Cách đặt | Kết quả |
|---|---|
| `<html data-theme="dark">` | Tối. **Mặc định khuyến nghị** cho app dựng |
| `<html data-theme="light">` | Sáng |
| Không đặt | Theo hệ điều hành (`prefers-color-scheme`) |
| `data-theme` trên một phần tử con | Theme cục bộ, ví dụ preview sáng trong trang tối |

## Token, theo vai trò

Luôn dùng **token ngữ nghĩa**. Primitive như `--ds-tally-500` chỉ dành cho minh hoạ.

| Nhóm | Token | Dùng cho |
|---|---|---|
| Nền | `bg`, `surface`, `surface-2`, `surface-inset` | Trang → panel/card → vùng phụ/hover → track progress |
| Khung hình | `viewer` | Nền mọi khung ảnh/video. Tối ở cả hai theme |
| Viền | `border`, `border-strong` | Phân tách, viền input |
| Chữ | `text`, `text-muted`, `text-subtle` | Nội dung, phụ, gợi ý |
| Nhấn | `accent`, `accent-hover`, `accent-soft`, `accent-text`, `text-on-accent` | **Một** hành động chính mỗi vùng. Trạng thái render |
| Tương tác | `link`, `focus` | Link, focus ring |
| Trạng thái | `status-{draft,running,awaiting,approved,rendering,failed}-{bg,fg}` | Badge, cổng duyệt, stepper |
| Bước | `step-{idea,script,character,scene,storyboard,audio,shots,edit,output}` | Chấm, vạch, viền trái. **Không đặt chữ lên màu này** |

Các nhóm khác: `font-*`, `space-*` (lưới 4px), `radius-{xs,sm,md,lg,xl,pill}`, `shadow-{sm,md,lg}`, `duration-*`, `ease-*`, `z-*`, `aspect-{vertical,landscape,square,portrait}`, `layout-*`.

## Ánh xạ trạng thái workflow → UI

Temporal và API chỉ cần trả về một trong các giá trị dưới đây. Màu và chữ hiển thị do UI quyết định.

| Trạng thái backend | `data-status` | Nhãn | Ghi chú |
|---|---|---|---|
| `pending`, `draft` | `draft` | Nháp | |
| `running` (LLM/API) | `running` | Đang chạy | chấm nhấp nháy |
| `awaiting_approval` | `awaiting` | Chờ duyệt | Hiện `.ds-gate`. Đếm số bước chờ ở sidebar |
| `approved`, `completed` | `approved` | Đã duyệt | |
| `rendering` (render job) | `rendering` | Đang render | Dùng kèm `.ds-rec` |
| `failed`, `rejected` | `failed` | Lỗi / Bị loại | Có biểu tượng ◆, không chỉ dựa vào màu |

Trong `.ds-pipeline`, mỗi `li` có `data-state="done|current|awaiting|failed|todo"`. Với trạng thái `current`, đặt `style="--progress: 40%"` để vẽ thanh tiến độ của bước.

## Component

| Class | Mô tả | Biến thể / thuộc tính |
|---|---|---|
| `.ds-btn` | Nút | `--primary` `--secondary` `--ghost` `--approve` `--danger`, `--sm` `--lg` `--icon` |
| `.ds-field` `.ds-label` `.ds-input` `.ds-select` `.ds-textarea` `.ds-help` | Form | `data-invalid` trên `.ds-field`, `.ds-textarea--prompt` (mono) |
| `.ds-segmented` | Chọn 1 trong vài lựa chọn (tỉ lệ, chế độ duyệt) | `aria-pressed` |
| `.ds-badge` | Trạng thái | `data-status` |
| `.ds-step` | Nhãn bước có chấm màu | `data-step` |
| `.ds-rec` | Đèn REC nhấp nháy | Chỉ khi thực sự đang generate/render |
| `.ds-card` `.ds-card__body` `.ds-card__title` `.ds-card__meta` | Card project/ý tưởng | `--interactive` |
| `.ds-frame` `.ds-frame__tc` `.ds-frame__tag` | Khung ảnh/video đúng tỉ lệ, kèm timecode | `data-aspect="vertical|landscape|square|portrait"` |
| `.ds-pipeline` | Stepper 9 bước | `li[data-step][data-state]` |
| `.ds-gate` `__head` `__body` `__actions` | Cổng duyệt | Luôn đủ 3 hành động: **Duyệt · Sửa rồi duyệt · Chạy lại với góp ý** |
| `.ds-model` `__logo` `__name` `__id` `__cost` | Dòng chọn model | `role="radio"` + `aria-checked` |
| `.ds-shot` `.ds-takes` | Card shot storyboard và chọn take | `--_c` để đổi màu viền trái, `aria-pressed` trên take |
| `.ds-progress` | Tiến độ | `--value: 62%`, `--running`, `--indeterminate` |
| `.ds-tabs` | Tab | `role="tab"` + `aria-selected` |
| `.ds-table-wrap` `.ds-table` | Bảng (chi phí, log) | `td.num` căn phải, chữ mono |
| `.ds-toast` `.ds-empty` `.ds-kbd` `.ds-avatar` `.ds-divider` | Tiện ích | |
| `.ds-timecode` `.ds-mono` | Số liệu | Số rộng đều (`tabular-nums`) |

## Quy tắc

**Bố cục**
- Mỗi vùng chỉ có **một** nút `--primary`. Riêng cổng duyệt dùng `--approve` làm hành động chính.
- Ảnh và video luôn nằm trong `.ds-frame` với `data-aspect` đúng định dạng đầu ra. Không crop sai tỉ lệ ở storyboard.
- Ở màn hình rộng, panel duyệt hoặc chọn model nằm bên phải (`--ds-layout-panel: 380px`). Dưới 820px, panel xuống dưới.

**Số liệu**
- Chi phí, timecode, ID và tên model luôn dùng chữ mono.
- Chi phí ghi kèm đơn vị: `$0.14`, `$3 / $15 /1M tok`.

**Tiếng Việt**
- Nhãn viết hoa chữ đầu câu, không viết HOA toàn bộ. Ngoại lệ là nhãn kỹ thuật như `SHOT 03`, `REC`.
- Nút dùng động từ ngắn: *Duyệt*, *Chạy lại*, *Xuất bản*, *Huỷ project*. Không dùng *OK* hay *Submit*.
- Trạng thái dùng cụm ngắn: *Chờ duyệt*, *Đang render*, *Lỗi*.
- Thông báo nói rõ chuyện gì đang diễn ra và bước tiếp theo, ví dụ: *Đã duyệt kịch bản v2. Đang tạo nhân vật bằng fal/flux-kontext…*

**Truy cập**
- Mọi tổ hợp chữ/nền đều được script build kiểm tra.
- Trạng thái không chỉ dựa vào màu: luôn có chữ, và trạng thái lỗi có thêm hình ◆.
- Vùng bấm tối thiểu 44px trên thiết bị cảm ứng (`pointer: coarse`).
- Mọi animation tắt khi người dùng bật `prefers-reduced-motion`.

## Việc tiếp theo

- **React wrapper:** khi dựng `apps/web`, bọc các class trên thành component `<Button>`, `<Badge>`, `<ApprovalGate>`, `<Pipeline>`, `<ShotCard>`, `<ModelPicker>`. Component chỉ ánh xạ props sang class và `data-*`, không thêm style riêng.
- **Icon:** chưa chọn bộ icon. Gợi ý Lucide (nét 1.5px, cỡ 16 và 20).
- **Figma:** có thể đẩy token sang Figma Variables khi đội có designer.
