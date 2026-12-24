// Nội dung video hướng dẫn: mỗi video là chuỗi slide { d (giây), kicker, title, lines, nodes, active }.

const TEAM = ["Bạn", "Đạo diễn", "Agent", "Critic", "Bảng chung"];
const PRE = ["Kịch bản", "Phong cách", "Thiết kế", "Lời đọc", "Storyboard", "Animatic"];
const POST = ["Dựng", "Picture lock", "Âm thanh", "Phụ đề", "QC"];
const REL = ["Bản xuất", "Đóng gói", "Đăng", "Số liệu", "Bộ nhớ"];

export const GUIDES = [
  {
    id: "overview", title: "Studio hoạt động thế nào", phase: null, summary: "Đạo diễn, đội agent và vai trò của bạn",
    slides: [
      { d: 5, kicker: "TỔNG QUAN", title: "Một studio, một đội agent, một Đạo diễn", lines: ["Mỗi ý tưởng thành một dự án có thư mục riêng", "Bạn là nhà sản xuất: chọn ý tưởng, đặt ngân sách, duyệt"], nodes: TEAM, active: 0, cat: true },
      { d: 6, kicker: "HUB-AND-SPOKE", title: "Mọi việc đi qua Đạo diễn", lines: ["Đạo diễn lập kế hoạch và giao việc bằng brief", "Agent không nhắn trực tiếp cho nhau", "Kết quả quay về Đạo diễn kèm report"], nodes: TEAM, active: 1 },
      { d: 6, kicker: "AGENT", title: "Mỗi agent một chuyên môn, một model", lines: ["Biên kịch, Thiết kế, Phân cảnh, Quay shot, Dựng…", "Mỗi agent có thể dùng provider khác nhau"], nodes: TEAM, active: 2 },
      { d: 5, kicker: "KIỂM ĐỊNH", title: "Critic chấm, không sửa", lines: ["Dùng model khác với agent tạo ra artifact", "Điểm thấp thì Đạo diễn trả lại kèm góp ý"], nodes: TEAM, active: 3 },
      { d: 5, kicker: "BẢNG CHUNG", title: "Mọi kết quả nằm trên bảng chung", lines: ["Agent đọc artifact đã duyệt thay vì truyền qua lại", "Tab Hoạt động hiện mọi lượt giao việc"], nodes: TEAM, active: 4 },
    ],
  },
  {
    id: "develop", title: "Phát triển: từ ý tưởng tới brief", phase: "develop", summary: "Chọn ý tưởng và khoá creative brief",
    slides: [
      { d: 5, kicker: "GIAI ĐOẠN 1", title: "Trinh sát tìm ý tưởng theo trend", lines: ["Quét YouTube, TikTok theo niche", "Chấm điểm và đưa vào Hàng chờ ý tưởng"], nodes: ["Trend", "Ý tưởng", "Bạn chọn", "Brief", "Khoá"], active: 1 },
      { d: 6, kicker: "CREATIVE BRIEF", title: "Brief là nguồn sự thật", lines: ["Khán giả, mục tiêu, thông điệp, hook, CTA, tông", "Mọi agent làm theo brief; Critic chấm theo brief"], nodes: ["Trend", "Ý tưởng", "Bạn chọn", "Brief", "Khoá"], active: 3 },
      { d: 5, kicker: "MỐC KHOÁ", title: "Khoá brief trước khi viết kịch bản", lines: ["Sau khi khoá, muốn sửa phải tạo đề xuất thay đổi"], nodes: ["Trend", "Ý tưởng", "Bạn chọn", "Brief", "Khoá"], active: 4 },
    ],
  },
  {
    id: "preprod", title: "Tiền kỳ: chốt mọi thứ trước khi quay", phase: "preprod", summary: "Kịch bản, thiết kế, lời đọc, storyboard, animatic",
    slides: [
      { d: 5, kicker: "GIAI ĐOẠN 2", title: "Sửa ở Tiền kỳ rẻ hơn nhiều", lines: ["Phần lớn chi phí nằm ở Sản xuất", "Nên chốt càng nhiều càng tốt ở đây"], nodes: PRE, active: -1 },
      { d: 5, kicker: "KỊCH BẢN", title: "Hook 3 giây đầu, thân, kết và CTA", lines: ["Bạn duyệt và khoá kịch bản"], nodes: PRE, active: 0 },
      { d: 6, kicker: "THIẾT KẾ", title: "Phong cách trước, rồi nhân vật và bối cảnh", lines: ["Chế độ ai: ảnh tham chiếu. Chế độ code: component có rig", "Đạo diễn tự duyệt dựa trên Critic"], nodes: PRE, active: 2, cat: true },
      { d: 5, kicker: "LỜI ĐỌC", title: "Thu tiếng trước khi làm hình", lines: ["Thời lượng shot và khẩu hình lấy từ lời đọc"], nodes: PRE, active: 3 },
      { d: 6, kicker: "ANIMATIC", title: "Animatic là chốt chặn chi phí", lines: ["Storyboard ghép theo lời đọc thành video thô", "Xem nhịp và độ dài trước khi tốn tiền quay", "Khoá timing: thời lượng từng shot cố định"], nodes: PRE, active: 5 },
    ],
  },
  {
    id: "production", title: "Sản xuất: shot, take và Critic", phase: "production", summary: "Mỗi shot là một việc, nhiều take, chọn take tốt nhất",
    slides: [
      { d: 5, kicker: "GIAI ĐOẠN 3", title: "Đơn vị làm việc là shot", lines: ["Mỗi shot có trạng thái, take và chi phí riêng"], nodes: ["Shot", "Take 1–3", "Critic", "Chọn take", "Duyệt"], active: 0, cat: true },
      { d: 6, kicker: "TAKE", title: "Mỗi shot tạo vài take", lines: ["Chế độ ai: model video (Kling, Veo…)", "Chế độ code: composition Remotion, sửa vài dòng là render lại"], nodes: ["Shot", "Take 1–3", "Critic", "Chọn take", "Duyệt"], active: 1 },
      { d: 6, kicker: "KIỂM ĐỊNH", title: "Critic chấm từng take", lines: ["Lệch mặt nhân vật, méo chân, sai thời lượng", "Hỏng nhiều lần thì Đạo diễn đổi provider"], nodes: ["Shot", "Take 1–3", "Critic", "Chọn take", "Duyệt"], active: 2 },
      { d: 5, kicker: "TAB SHOT", title: "Bạn vẫn đổi take hoặc yêu cầu làm lại", lines: ["Gõ góp ý dưới thẻ shot rồi bấm Làm lại"], nodes: ["Shot", "Take 1–3", "Critic", "Chọn take", "Duyệt"], active: 3 },
    ],
  },
  {
    id: "post", title: "Hậu kỳ: dựng, âm thanh, QC", phase: "post", summary: "Picture lock, mix, phụ đề và kiểm tra cuối",
    slides: [
      { d: 5, kicker: "GIAI ĐOẠN 4", title: "Dựng thay animatic bằng shot thật", lines: ["Dựng luôn bằng code (Remotion)"], nodes: POST, active: 0 },
      { d: 5, kicker: "PICTURE LOCK", title: "Khoá hình trước khi làm âm thanh", lines: ["Nhạc và sfx bám theo bản dựng đã khoá"], nodes: POST, active: 1 },
      { d: 5, kicker: "ÂM THANH", title: "Nhạc, sfx, mix ở -14 LUFS", lines: ["Chuẩn loudness cho mạng xã hội"], nodes: POST, active: 2 },
      { d: 6, kicker: "QC", title: "Kiểm tra kỹ thuật và nội dung", lines: ["Độ phân giải, âm lượng, khung hình lỗi", "Chính tả, bản quyền nhạc, nhãn nội dung AI", "Bạn duyệt cuối"], nodes: POST, active: 4 },
    ],
  },
  {
    id: "release", title: "Phát hành và bài học", phase: "release", summary: "Bản xuất, đóng gói, đăng và số liệu",
    slides: [
      { d: 5, kicker: "GIAI ĐOẠN 5", title: "Một bản dựng, nhiều bản xuất", lines: ["9:16, 16:9, 1:1 và các ngôn ngữ"], nodes: REL, active: 0 },
      { d: 5, kicker: "ĐÓNG GÓI", title: "Tiêu đề, mô tả, hashtag, thumbnail", lines: ["Kèm biến thể hook để thử"], nodes: REL, active: 1 },
      { d: 5, kicker: "ĐĂNG", title: "Không bao giờ tự đăng khi chưa bật", lines: ["Mốc Duyệt đăng luôn cần bạn"], nodes: REL, active: 2 },
      { d: 6, kicker: "BỘ NHỚ", title: "Số liệu 7 ngày thành bài học", lines: ["Ghi vào bộ nhớ studio", "Trinh sát và Biên kịch tra trước lần sau"], nodes: REL, active: 4, cat: true },
    ],
  },
  {
    id: "changes", title: "Mốc khoá và đề xuất thay đổi", phase: null, summary: "Sửa sau khi khoá mà không vỡ ngân sách",
    slides: [
      { d: 5, kicker: "MỐC KHOÁ", title: "8 mốc khoá trên thanh giai đoạn", lines: ["Brief, Kịch bản, Thiết kế, Timing, Shot, Picture lock, Duyệt cuối, Duyệt đăng"], nodes: ["Mở", "Chờ duyệt", "Đã khoá"], active: 1 },
      { d: 6, kicker: "MỨC TỰ CHỦ", title: "Người duyệt, Đạo diễn duyệt, hoặc tự động", lines: ["Mốc người duyệt: Đạo diễn dừng chờ bạn", "Mốc Đạo diễn duyệt: tự khoá nếu Critic đạt"], nodes: ["Mở", "Chờ duyệt", "Đã khoá"], active: 2 },
      { d: 6, kicker: "ĐỀ XUẤT THAY ĐỔI", title: "Nhắn Đạo diễn để sửa", lines: ["Đạo diễn tính phần bị ảnh hưởng và chi phí", "Bạn đồng ý thì mới giao việc"], nodes: ["Bạn nhắn", "Tính tác động", "Đồng ý", "Giao việc"], active: 1 },
    ],
  },
];

export const guideForPhase = (phase) => GUIDES.find((g) => g.phase === phase) ?? GUIDES[0];
