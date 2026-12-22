# AI Video Creator: kiến trúc phòng sản xuất nội dung video

Hệ thống sản xuất video bằng AI. Ý tưởng được lấy từ TikTok và YouTube, có người duyệt, rồi đi qua các bước viết kịch bản, tạo nhân vật, tạo bối cảnh, phân cảnh, render và dựng.

**Yêu cầu:**
- Mỗi ý tưởng là một **project** và có **thư mục riêng**.
- Mỗi bước có thể dùng **model khác nhau** (OpenRouter, Claude, ChatGPT, ...).
- Hệ thống được deploy lên **k3s** có sẵn và điều khiển qua **Rancher**.

---

## 1. Tổng quan

```
┌────────────────────────── Studio UI (Next.js) ──────────────────────────┐
│  Danh sách project · Duyệt ý tưởng · Sửa kịch bản · Xem storyboard ·    │
│  Chọn model cho từng bước · Xem tiến độ render                          │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ REST/WebSocket
                    ┌───────────▼───────────┐
                    │  Studio API (FastAPI) │──── Postgres (metadata, trạng thái)
                    └───────────┬───────────┘
                                │ start workflow / gửi tín hiệu duyệt
                    ┌───────────▼───────────┐
                    │  Temporal (orchestr.) │  ← pipeline bền vững, retry, chờ duyệt
                    └───────────┬───────────┘
          ┌─────────────────────┼──────────────────────────┐
   ┌──────▼──────┐      ┌───────▼───────┐          ┌───────▼────────┐
   │ LLM workers │      │ Media workers │          │ Render workers │
   │ (idea,script│      │ (image, TTS,  │          │ (FFmpeg/Remotion│
   │ storyboard) │      │ video-gen API)│          │  ComfyUI – GPU) │
   └──────┬──────┘      └───────┬───────┘          └───────┬────────┘
          │                     │                          │
   ┌──────▼─────────────────────▼──────┐                   │
   │  LiteLLM Proxy (cổng model chung) │                   │
   │  OpenRouter · Claude · OpenAI ·   │                   │
   │  Gemini · fal.ai/Replicate · ...  │                   │
   └───────────────────────────────────┘                   │
                    MinIO (S3) ◄──────── tất cả file ─────┘
                    projects/{project_id}/...
```

### Các quyết định chính

| Thành phần | Chọn | Lý do |
|---|---|---|
| Orchestration | **Temporal** | Mỗi project là một workflow sống lâu. Nó có thể dừng nhiều ngày để chờ người duyệt (signal), tự retry khi API lỗi, và cho chạy lại từ một bước bất kỳ. |
| Gọi model | **LiteLLM Proxy** | Cung cấp một endpoint chuẩn OpenAI cho mọi provider. Model của từng bước chỉ là một dòng cấu hình. Có sẵn theo dõi chi phí, rate limit và fallback. |
| Lưu file | **MinIO** (S3) | Mỗi project là một prefix riêng, đúng như "thư mục riêng". Có thể backup hoặc đồng bộ ra S3/R2. |
| Metadata | **Postgres** | Lưu project, trạng thái các bước, lịch sử duyệt, phiên bản output và chi phí. |
| Render | **K8s Job** trên GPU node, hoặc API ngoài | Chỉ tốn tài nguyên khi có job, các project không tranh nhau. |

> **Phương án MVP:** có thể dùng **n8n** thay cho Temporal và UI riêng. Tuy vậy, phần duyệt theo từng bước, sửa output rồi chạy lại một bước sẽ nhanh chóng vượt quá khả năng của n8n. Khuyến nghị đi thẳng với Temporal.

---

## 2. Pipeline và các cổng duyệt

```
[1] Tìm ý tưởng ──► 🧑 DUYỆT ──► tạo Project
[2] Kịch bản     ──► 🧑 duyệt/sửa
[3] Nhân vật     ──► 🧑 chọn bản ưng (character sheet)
[4] Bối cảnh     ──► 🧑 chọn
[5] Phân cảnh (storyboard + prompt từng shot) ──► 🧑 duyệt
[6] Lồng tiếng (TTS) + nhạc nền
[7] Tạo clip từng shot (image→video)  ──► 🧑 chọn/regenerate từng shot
[8] Dựng: ghép clip + voice + nhạc + phụ đề (FFmpeg/Remotion)
[9] QC + xuất bản nhiều tỉ lệ (9:16, 16:9) ──► 🧑 duyệt cuối
[10] (tuỳ chọn) Đăng lên TikTok/YouTube + thu số liệu → quay lại bước 1
```

Mỗi bước có thể cấu hình là `auto` hoặc `require_approval`. Ở mỗi cổng duyệt, người dùng có 3 lựa chọn:
- **Duyệt**: chuyển sang bước tiếp theo.
- **Sửa rồi duyệt**: lưu thành phiên bản mới.
- **Chạy lại**: kèm feedback, feedback này được đưa vào prompt.

### Nguồn ý tưởng

- **YouTube:** dùng YouTube Data API v3 chính thức (trending, search theo từ khoá, thống kê view).
- **TikTok:** API chính thức bị hạn chế (Research API chỉ dành cho mục đích nghiên cứu). Thực tế thường dùng TikTok Creative Center (trend) hoặc dịch vụ thu thập bên thứ ba như Apify. **Cần kiểm tra điều khoản sử dụng** trước khi chạy.
- **Cách hoạt động:** CronJob crawl theo niche → LLM chấm điểm, tóm tắt, gom cụm → đưa vào **hàng chờ ý tưởng** trên UI để người duyệt.

---

## 3. Cấu trúc thư mục mỗi project

```
projects/{project_id}-{slug}/
├── project.yaml            # cấu hình: niche, tỉ lệ, độ dài, model từng bước
├── 01_idea/                # nguồn tham khảo, link, phân tích trend, idea.md
├── 02_script/              # script.v1.md, script.v2.md ... (giữ phiên bản)
├── 03_characters/{name}/   # character sheet, ảnh tham chiếu, (LoRA nếu có)
├── 04_scenes/{scene}/      # ảnh bối cảnh, mô tả
├── 05_storyboard/          # storyboard.json (shot list + prompt), thumbnail
├── 06_audio/               # voice từng shot, nhạc nền, sfx
├── 07_shots/shot_{n}/      # các take được generate, take đã chọn
├── 08_edit/                # timeline.json, phụ đề .srt
├── 09_output/              # final_9x16.mp4, final_16x9.mp4, thumbnail
└── logs/                   # prompt + response + chi phí từng lần gọi
```

Phiên bản file theo quy ước `{bước}.v{n}`. Bảng `artifacts` trong Postgres trỏ tới đường dẫn S3 kèm phiên bản và trạng thái duyệt.

---

## 4. Chọn model cho từng bước

Cấu hình mặc định đặt trong `pipeline.yaml`; mỗi project có thể ghi đè trong `project.yaml`:

```yaml
steps:
  idea_scoring:  { model: openrouter/google/gemini-2.5-flash, approval: true }
  script:        { model: anthropic/claude-sonnet-5-5, approval: true, temperature: 0.8 }
  character:     { llm: anthropic/claude-sonnet-5-5, image: fal/flux-kontext, approval: true }
  scene:         { image: fal/flux-pro, approval: true }
  storyboard:    { model: openai/gpt-5, approval: true }
  tts:           { provider: elevenlabs, voice_id: "..." }
  shot_video:    { provider: kling, fallback: [runway, veo], approval: per_shot }
  edit:          { engine: remotion }
```

- **Model văn bản** đi qua LiteLLM. Muốn đổi model thì chỉ sửa chuỗi tên, không phải sửa code.
- **Model ảnh/video** chưa có chuẩn chung. Viết một lớp adapter nhỏ (`ImageProvider`, `VideoProvider`) với các hàm `generate()` và `poll()`. Mỗi provider (fal.ai, Replicate, Kling, Runway, Veo, ComfyUI tự host) là một plugin.
- **Giữ nhân vật đồng nhất** là phần khó nhất. Ở bước 3, lưu ảnh tham chiếu cố định, rồi các bước sau luôn truyền ảnh này vào: dùng Flux Kontext, IP-Adapter hoặc tính năng reference của Kling/Runway. Với nhân vật dùng lâu dài thì train LoRA.

---

## 5. Triển khai lên k3s + Rancher

### Namespace

```
studio-app     : ui, api, workers (Deployment, scale theo HPA/KEDA)
studio-infra   : postgres (CloudNativePG), temporal, minio, redis, litellm
studio-render  : K8s Job render (nodeSelector: gpu=true, có toleration)
monitoring     : Rancher Monitoring (Prometheus/Grafana) + Loki
```

### Điểm cần lưu ý

- **GitOps bằng Rancher Fleet**, vì nó có sẵn trong Rancher. Repo `studio-deploy/` chứa Helm chart; khi push, Fleet tự đồng bộ lên cluster. Rancher UI dùng để xem, scale và xem log.
- **Secrets:** API key của OpenRouter, Anthropic, OpenAI, ElevenLabs... lưu bằng Sealed Secrets hoặc External Secrets. Chỉ LiteLLM giữ key, worker không giữ.
- **Ingress:** Traefik có sẵn trong k3s, dùng kèm cert-manager. Bảo vệ UI bằng OAuth2 Proxy hoặc Authentik.
- **Lưu trữ:** Longhorn hoặc local-path cho Postgres và MinIO. Video tốn dung lượng nhanh, nên đặt lifecycle rule để xoá các take không được chọn sau N ngày.
- **GPU (nếu tự host ComfyUI/Wan/LTX):** cài NVIDIA device plugin, gắn taint cho GPU node. Dùng KEDA để scale worker theo độ dài hàng đợi Temporal.
- **Giới hạn chi phí:** đặt ngân sách cho từng project qua budget của LiteLLM, kèm cảnh báo trên Grafana.

---

## 6. Lộ trình

| Giai đoạn | Nội dung |
|---|---|
| **P1 (2–3 tuần)** | Postgres, MinIO, LiteLLM, Temporal trên k3s. Làm các bước 1, 2, 5 (chỉ văn bản) và UI duyệt cơ bản. |
| **P2** | Bước 3, 4 (ảnh) cùng cơ chế giữ nhân vật đồng nhất. TTS. |
| **P3** | Tạo video từng shot qua API ngoài, dựng bằng Remotion/FFmpeg, xuất bản. |
| **P4** | GPU tự host (ComfyUI), tự đăng bài, đưa số liệu trở lại bước tìm ý tưởng, dashboard chi phí. |
