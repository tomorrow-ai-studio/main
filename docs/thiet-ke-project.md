# Thiết kế lại Project

Tài liệu này đối chiếu quy trình làm video thực tế với thiết kế hiện tại (README + `studio-ui/`), rồi đề xuất mô hình Project mới: dữ liệu, trạng thái và giao diện.

---

## 1. Quy trình làm video thực tế

Một studio làm video ngắn (animation, explainer, short-form) thường đi qua 4 giai đoạn. Phần lớn chi phí nằm ở giai đoạn Sản xuất, nên nguyên tắc chung là **chốt càng nhiều càng tốt ở Tiền kỳ**, vì sửa ở giai đoạn sau đắt hơn nhiều.

| Giai đoạn | Khâu | Đầu ra | Mốc khoá |
|---|---|---|---|
| **0. Phát triển** | Ý tưởng, nghiên cứu đối tượng và trend | Idea, số liệu tham khảo | Chọn ý tưởng |
| | **Creative brief**: khán giả, mục tiêu, thông điệp, hook, CTA, tông, độ dài, nền tảng | `brief.md` | **Brief lock** |
| **1. Tiền kỳ** | Kịch bản: hook 0–3 giây, thân, kết + CTA, lời thoại | `script.vN.md` | **Script lock** |
| | Định hình phong cách (look & feel): moodboard, style frame, bảng màu, font | `style.json`, style frames | Style lock |
| | Thiết kế nhân vật (character sheet / model sheet), bối cảnh, đạo cụ | `characters/`, `scenes/` | Design lock |
| | Voice-over tạm hoặc chính thức (với video ngắn, **thu tiếng trước** để timing theo lời) | `vo.wav` + timing từng câu | VO lock |
| | Storyboard: shot list, góc máy, chuyển động, thời lượng | `storyboard.json` | |
| | **Animatic**: ghép khung storyboard theo VO và nhạc tạm thành video thô | `animatic.mp4` | **Timing lock** |
| **2. Sản xuất** | Làm từng shot (sinh bằng model hoặc render code), nhiều take, chọn take | `shots/shot_n/take_k` | Duyệt từng shot |
| **3. Hậu kỳ** | Dựng (thay animatic bằng shot thật), **picture lock** | `timeline.json` | **Picture lock** |
| | Âm thanh: nhạc, sfx, mix, chuẩn hoá loudness (-14 LUFS cho mạng xã hội) | `mix.wav` | |
| | Màu, chữ trên hình, phụ đề, logo | `.srt`, overlay | |
| | **QC**: kỹ thuật (độ phân giải, fps, âm lượng, khung hình lỗi) + nội dung (chính tả, bản quyền nhạc, chính sách nền tảng, nhãn nội dung AI) | `qc.json` | Duyệt cuối |
| **4. Phát hành** | Đóng gói: tiêu đề, mô tả, hashtag, thumbnail, biến thể hook | `package.json` | |
| | Xuất nhiều phiên bản (9:16, 16:9, 1:1, ngôn ngữ khác) | `09_output/` | |
| | Đăng, đo số liệu 24h/7 ngày, rút bài học | `publish.json`, metrics | |

Những điều quan trọng từ thực tế:

1. **Animatic là chốt chặn chi phí.** Xem được nhịp, độ dài, hook trước khi tốn tiền tạo video. Hầu hết lỗi "video dài 70 giây trong khi cần 45 giây" phải bị bắt ở đây.
2. **Âm thanh đi trước hình** với video có lời thoại: thời lượng shot lấy từ VO, khẩu hình (chế độ `code`) cũng cần file VO.
3. **Đơn vị làm việc ở Sản xuất là shot**, không phải "bước". Mỗi shot có trạng thái, take, chi phí và lần làm lại riêng.
4. **Khoá (lock) và tác động khi sửa.** Sửa kịch bản sau Timing lock thì storyboard, VO và các shot liên quan đều bị ảnh hưởng. Người cần thấy trước chi phí trước khi quyết định.
5. **Phiên bản xuất là việc riêng.** Một bản dựng gốc, nhiều bản xuất theo tỉ lệ, ngôn ngữ, biến thể hook.

---

## 2. So với thiết kế hiện tại

| Vấn đề | Hiện tại | Đề xuất |
|---|---|---|
| Mô hình | UI là pipeline cố định 9 bước, mỗi bước một trạng thái. README thì mô tả Đạo diễn tự lập kế hoạch | Project gồm **giai đoạn → mốc khoá → task**. Pipeline chỉ là kế hoạch mặc định Đạo diễn sinh ra |
| Brief | Không có, đi thẳng từ Ý tưởng sang Kịch bản | Thêm **Creative brief** làm đầu vào cho mọi agent và tiêu chí cho Critic |
| Phong cách | `style.json` có trong thư mục nhưng không phải một bước | Bước **Phong cách** có duyệt, chạy trước Nhân vật/Bối cảnh |
| Âm thanh | Chạy song song với Quay shot | Tách: **VO** ở Tiền kỳ (trước storyboard/animatic), **nhạc + mix** ở Hậu kỳ |
| Animatic | Không có | Thêm, là mốc duyệt của người, mặc định `human` |
| Shot | Chỉ là danh sách thẻ trong tab Phân cảnh | Shot là thực thể chính của Sản xuất: trạng thái, take, Critic, chi phí riêng |
| QC | Critic chấm từng artifact, không có kiểm tra tổng | Thêm **QC** cuối: kỹ thuật + nội dung + chính sách |
| Đóng gói | "Xuất bản" gộp chung xuất file và đăng | Tách **Xuất bản (renditions)** và **Đóng gói + Đăng** |
| Thay đổi sau khi khoá | Chỉ có "chạy lại bước" | **Change request**: hiện các artifact bị ảnh hưởng + ước tính chi phí trước khi đồng ý |
| Đạo diễn | UI chưa có chat, dòng hoạt động, bảng việc theo agent | Có trong trang Project (mục 4) |

---

## 3. Mô hình dữ liệu

### 3.1 Giai đoạn và mốc

```yaml
# Kế hoạch mặc định; Đạo diễn có thể bỏ hoặc thêm task, nhưng không bỏ mốc khoá
phases:
  develop:     [brief]                                     # mốc: brief_lock
  preprod:     [script, style, characters, scenes, voice, storyboard, animatic]
               # mốc: script_lock (sau script), design_lock (sau style+characters+scenes), timing_lock (sau animatic)
  production:  [shot × N]                                  # mốc: shots_approved
  post:        [edit, music_sfx, mix, subtitles, qc]       # mốc: picture_lock (sau edit), final_approval (sau qc)
  release:     [renditions, packaging, publish, metrics]   # mốc: publish_approval
```

Thứ tự phụ thuộc mặc định:

```
brief ─► script ─► style ─┬─► characters ─┐
            │             └─► scenes ─────┤
            └─► voice (VO) ───────────────┴─► storyboard ─► animatic ══ TIMING LOCK
                                                                │
                                              shot_01 … shot_N (song song)
                                                                │
                              edit ══ PICTURE LOCK ─► music_sfx ─► mix ─► subtitles ─► qc ══ DUYỆT CUỐI
                                                                │
                                          renditions + packaging ─► publish ─► metrics (24h, 7 ngày)
```

### 3.2 Thực thể

```ts
type Project = {
  id: string; slug: string; title: string;
  ideaId?: string;
  brief: Brief;                       // nguồn sự thật cho mọi agent
  format: { ratio: "9:16" | "16:9" | "1:1"; durationS: number; platforms: string[]; languages: string[] };
  budget: { capUsd: number; spentUsd: number; reservedUsd: number };  // reserved = đã chia cho task đang chạy
  autonomy: Record<MilestoneKey, "human" | "director" | "auto">;
  engines: Partial<Record<"characters" | "scenes" | "shots", "ai" | "code">>;
  phase: PhaseKey;                    // giai đoạn hiện tại (suy ra từ mốc)
  milestones: Milestone[];
  status: "active" | "waiting_human" | "paused" | "done" | "cancelled";
};

type Brief = {
  audience: string; goal: string; keyMessage: string;
  hook: string; cta: string; tone: string[];
  mustHave: string[]; mustAvoid: string[];   // vd. "không dùng nhạc có bản quyền"
  references: string[];                       // artifact_id hoặc URL
};

type Milestone = {
  key: "brief_lock" | "script_lock" | "design_lock" | "timing_lock" | "shots_approved"
     | "picture_lock" | "final_approval" | "publish_approval";
  state: "open" | "awaiting" | "locked";
  lockedAt?: string; lockedBy?: "human" | "director";
  artifacts: string[];                // phiên bản được khoá
};

type Task = {                         // việc Đạo diễn giao (README 3.2)
  id: string; projectId: string; phase: PhaseKey;
  kind: "brief" | "script" | "style" | "character" | "scene" | "voice" | "storyboard" | "animatic"
      | "shot" | "edit" | "music_sfx" | "mix" | "subtitles" | "qc" | "rendition" | "packaging" | "publish";
  assignee: AgentId; engine?: "ai" | "code"; model?: string; tool?: string;
  dependsOn: string[];
  state: "todo" | "running" | "in_review" | "returned" | "done" | "blocked" | "failed";
  attempts: number; budgetUsd: number; costUsd: number;
  output: string[];                   // artifact_id
};

type Shot = {
  no: string; sceneId: string; characters: string[];
  startS: number; durationS: number;  // lấy từ animatic, khoá ở timing_lock
  description: string; camera: string; prompt?: string;
  takes: Take[]; selectedTake?: string;
  state: "todo" | "generating" | "in_review" | "approved" | "redo";
};

type Take = { id: string; engine: "ai" | "code"; model: string; costUsd: number;
              critic?: { score: number; issues: string[] }; media: string };

type ChangeRequest = {                // sửa sau khi đã khoá
  id: string; from: "human" | "director"; text: string;
  target: string;                     // artifact bị sửa
  impact: { artifacts: string[]; tasks: string[]; estUsd: number; reopens: MilestoneKey[] };
  state: "proposed" | "accepted" | "rejected";
};
```

Quy tắc:

- Mốc `locked` thì artifact bên trong chỉ đọc. Muốn sửa phải tạo `ChangeRequest`; Đạo diễn tính `impact` bằng cách đi theo đồ thị phụ thuộc, rồi hỏi người nếu `estUsd` vượt ngưỡng hoặc làm mở lại mốc `human`.
- `budget.reservedUsd` giúp chặn việc giao task mới khi tổng đã dùng + đã chia vượt mức trần.
- Thời lượng mỗi shot lấy từ animatic. Shot có thời lượng lệch quá ±0,5 giây so với animatic sẽ bị Critic đánh lỗi.

### 3.3 Thư mục (cập nhật README mục 7)

```
projects/{id}-{slug}/
├── project.yaml          # format, ngân sách, autonomy, engines
├── brief.md              # mới
├── plan.md
├── 01_idea/
├── 02_script/
├── 03_style/             # mới: style.json, style frames, moodboard
├── 04_characters/{name}/
├── 05_scenes/{scene}/
├── 06_voice/             # mới: vo.vN.wav, timing.json (tách từ audio)
├── 07_storyboard/        # storyboard.json + animatic.mp4
├── 08_shots/shot_{n}/
├── 09_edit/              # timeline.json, .srt
├── 10_sound/             # nhạc, sfx, mix.wav
├── 11_qc/                # qc.json
├── 12_output/            # renditions + package.json (tiêu đề, mô tả, thumbnail)
├── changes/              # change request
├── reviews/
└── logs/
```

---

## 4. Giao diện trang Project

### 4.1 Bố cục

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ ← Dự án   Mèo cam đi chợ Tết      9:16 · 45s · TikTok, Shorts    $5.2/$20  ● │
│ ┌ Phát triển ✓ ┬ Tiền kỳ ● ──────────────────┬ Sản xuất ┬ Hậu kỳ ┬ Phát hành ┐│
│ │ Brief 🔒     │ Script 🔒 Design 🔒 Timing ⏳│          │        │           ││
│ └──────────────┴─────────────────────────────┴──────────┴────────┴───────────┘│
├────────────────────────────────────────────────────┬────────────────────────┤
│ ⏳ CẦN BẠN DUYỆT: Animatic (45.2s / mục tiêu 45s)  │ 🎬 Đạo diễn            │
│ [video animatic]   Critic 8/10: hook rõ, shot 6     │ ────────────────────── │
│                    hơi dài                          │ Đạo diễn: Animatic     │
│ [Duyệt & khoá timing] [Trả lại + góp ý] [Sửa]      │ xong, dự kiến quay 8   │
├────────────────────────────────────────────────────┤ shot ≈ $9.6 bằng Kling │
│ Tab: Tổng quan · Brief · Kịch bản · Thiết kế ·     │                        │
│      Shot · Âm thanh · Xuất bản · Hoạt động · Chi phí│ Bạn: shot 6 cắt còn 3s │
│                                                     │                        │
│ (nội dung tab)                                      │ [nhắn Đạo diễn…]       │
└────────────────────────────────────────────────────┴────────────────────────┘
```

- **Thanh giai đoạn** thay cho `Pipeline` 9 ô: 5 giai đoạn, mỗi giai đoạn hiện các mốc khoá (🔒 đã khoá, ⏳ chờ duyệt, ○ chưa tới). Bấm vào một giai đoạn để lọc tab Tổng quan.
- **Hộp duyệt** luôn nằm trên cùng khi có mốc `awaiting`. Có ba hành động như README mục 4 (duyệt, sửa rồi duyệt, trả lại), kèm điểm Critic và, với mốc trước Sản xuất, **ước tính chi phí giai đoạn tiếp theo**.
- **Khung Đạo diễn** cố định bên phải: chat + câu hỏi đang chờ. Thay khối "cách làm / model" hiện tại (phần đó chuyển vào tab Tổng quan, theo từng task).

### 4.2 Các tab

| Tab | Nội dung |
|---|---|
| **Tổng quan** | Bảng việc theo giai đoạn: mỗi task một dòng (agent, trạng thái, lần thử, model/engine, chi phí). Chỉnh engine/model của task chưa chạy tại đây |
| **Brief** | Form brief; sau `brief_lock` thành chỉ đọc, nút "Đề xuất thay đổi" |
| **Kịch bản** | Các phiên bản, so sánh v1/v2, thời lượng đọc ước tính theo từng đoạn |
| **Thiết kế** | Style guide, character sheet, bối cảnh; ảnh hoặc `sheet.png` của component code |
| **Shot** | Lưới shot theo timeline (dải thời gian phía trên). Mỗi thẻ: take đã chọn, số take, điểm Critic, trạng thái. Mở thẻ: so sánh take, chọn take, yêu cầu làm lại kèm góp ý, đổi engine/model cho riêng shot |
| **Âm thanh** | VO (dạng sóng + câu thoại), nhạc, sfx, chỉ số loudness |
| **Xuất bản** | Danh sách rendition, kết quả QC (đạt/lỗi từng mục), gói đăng bài (tiêu đề, mô tả, thumbnail, biến thể hook), số liệu sau đăng |
| **Hoạt động** | Dòng "Đạo diễn → Quay shot: làm lại shot 4", có lọc theo agent; mở ra brief/report |
| **Chi phí** | Theo giai đoạn, agent, shot; đã dùng / đã chia / còn lại |

### 4.3 Danh sách dự án

Thẻ dự án hiện: giai đoạn hiện tại + mốc đang chờ (thay "3/9 bước"), việc cần người làm (badge "Chờ bạn duyệt Animatic"), chi phí / ngân sách. Thêm bộ lọc: **Chờ tôi** · Đang chạy · Xong · Đã huỷ.

---

## 5. Thay đổi trong code `studio-ui/`

1. `data.js`: thay `STEPS` bằng `PHASES` + `TASK_KINDS` + `MILESTONES`; dữ liệu mẫu theo `Project`/`Task`/`Shot` mới. `STEP_ENGINES` → `TASK_ENGINES` (character, scene, shot, edit).
2. `store.jsx`: `runStep/approveStep` → `runTask`, `approveMilestone`, `returnMilestone`, `proposeChange`, `acceptChange`; mô phỏng Đạo diễn mở task khi phụ thuộc đã xong.
3. `components.jsx`: `Pipeline` → `PhaseBar`; thêm `DirectorPanel`, `ActivityFeed`, `TaskTable`, `ShotTimeline`, `ChangeImpact`. `ApprovalGate` thêm điểm Critic và chi phí dự kiến.
4. `pages/Projects.jsx`: bố cục mục 4; tách từng tab thành file trong `pages/project/`.
5. Cài đặt → Model mặc định: đổi danh sách bước theo `TASK_KINDS`, thêm mục mức tự chủ theo mốc.
6. Design system: thêm màu và biểu tượng cho từng agent và trạng thái mốc (đã nằm trong "Việc còn mở" của CLAUDE.md).

README mục 3.1 (kế hoạch mặc định) và mục 7 (thư mục) cần cập nhật theo tài liệu này; README thuộc root nên cần `sudo` để sửa.

## 6. Câu hỏi cần chốt

- Có bắt buộc animatic với mọi project, hay cho phép bỏ qua với video không lời thoại / dưới 15 giây?
- Mức trần change request được Đạo diễn tự đồng ý (ví dụ ≤ $1 và không mở lại mốc `human`)?
- Đa ngôn ngữ: làm VO + phụ đề riêng theo ngôn ngữ trong cùng project, hay mỗi ngôn ngữ một project con?
