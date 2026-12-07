const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, ShadingType, PageBreak, Header, Footer, PageNumber, BorderStyle, LevelFormat,
} = require("docx");

const FONT = "Arial";
const PRIMARY = "1F4E79";
const ACCENT = "C00000";

// ---------- helpers ----------
const runs = (text, opts = {}) => {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return parts.map((p) =>
    p.startsWith("**")
      ? new TextRun({ text: p.slice(2, -2), bold: true, ...opts })
      : new TextRun({ text: p, ...opts })
  );
};
const P = (text, opts = {}) => new Paragraph({ children: runs(text), spacing: { after: 120 }, ...opts });
const H1 = (text, breakBefore = true) => new Paragraph({ text, heading: HeadingLevel.HEADING_1, pageBreakBefore: breakBefore });
const H2 = (text) => new Paragraph({ text, heading: HeadingLevel.HEADING_2 });
const H3 = (text) => new Paragraph({ text, heading: HeadingLevel.HEADING_3 });
const B = (text, level = 0) => new Paragraph({ children: runs(text), bullet: { level }, spacing: { after: 60 } });
const N = (text, ref = "num") => new Paragraph({ children: runs(text), numbering: { reference: ref, level: 0 }, spacing: { after: 60 } });
const bullets = (arr) => arr.map((t) => (Array.isArray(t) ? B(t[0], 1) : B(t)));
const NOTE = (text, color = "FFF4CE") =>
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [new TableRow({ children: [new TableCell({
      shading: { fill: color, type: ShadingType.CLEAR, color: "auto" },
      margins: { top: 100, bottom: 100, left: 150, right: 150 },
      children: [new Paragraph({ children: runs(text) })],
    })] })],
  });
const SP = () => new Paragraph({ text: "" });

const cell = (text, { header = false, fill, bold = false, align, textColor } = {}) =>
  new TableCell({
    shading: fill || header ? { fill: fill || PRIMARY, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 90, right: 90 },
    children: [new Paragraph({
      alignment: align,
      children: runs(String(text), {
        bold: header || bold,
        color: header ? "FFFFFF" : textColor,
        size: 18,
      }),
    })],
  });

const T = (headers, rows, { fills, darkFills = [] } = {}) =>
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ tableHeader: true, children: headers.map((h) => cell(h, { header: true })) }),
      ...rows.map((r, i) => new TableRow({
        children: r.map((c, j) => {
          const isColored = fills && fills[i] && j === 0;
          const fill = isColored ? fills[i] : (i % 2 ? "F2F6FA" : undefined);
          const textColor = isColored && darkFills.includes(fills[i]) ? "FFFFFF" : undefined;
          return cell(c, { fill, textColor, bold: isColored });
        }),
      })),
    ],
  });

// ---------- dữ liệu bàn cờ thật 32 ô (BENRIKIDS / VIJAGO - Vì Một Việt Nam Thịnh Vượng) ----------
const GROUP = {
  "Xanh lá": "2E9E5B",
  "Đỏ cam": "E04F2E",
  "Vàng": "F4C430",
  "Xanh dương": "2D74DA",
  "Tím": "8E44AD",
  "Xanh ngọc": "1ABC9C",
  "Hồng đậm": "D81B60",
  "Nâu": "8D5524",
};
const DARK_FILLS = ["2E9E5B", "E04F2E", "2D74DA", "8E44AD", "1ABC9C", "D81B60", "8D5524", "1F4E79"];

// [ô, tên, nhóm, mua1Tang, camCo, [t1, t2, t3, t4]]
const props = [
  [2, "Thanh Hóa", "Xanh lá", "6 Tỷ", "3 Tỷ", ["1.2 Tỷ", "1.5 Tỷ", "1.8 Tỷ", "2.1 Tỷ"]],
  [4, "Đà Nẵng", "Xanh lá", "7 Tỷ", "3.5 Tỷ", ["1.4 Tỷ", "1.8 Tỷ", "2.1 Tỷ", "2.5 Tỷ"]],
  [6, "Lạng Sơn", "Đỏ cam", "3 Tỷ", "1.5 Tỷ", ["600 Triệu", "800 Triệu", "900 Triệu", "1.1 Tỷ"]],
  [7, "Đà Lạt", "Đỏ cam", "5 Tỷ", "2.5 Tỷ", ["1 Tỷ", "1.3 Tỷ", "1.5 Tỷ", "1.8 Tỷ"]],
  [8, "Thủ Đô Hà Nội", "Đỏ cam", "10 Tỷ", "5 Tỷ", ["2 Tỷ", "2.5 Tỷ", "3 Tỷ", "3.5 Tỷ"]],
  [10, "Nha Trang", "Vàng", "5 Tỷ", "2.5 Tỷ", ["1 Tỷ", "1.3 Tỷ", "1.5 Tỷ", "1.8 Tỷ"]],
  [11, "T.T. Huế", "Vàng", "6 Tỷ", "3 Tỷ", ["1.2 Tỷ", "1.5 Tỷ", "1.8 Tỷ", "2.1 Tỷ"]],
  [12, "Hội An", "Vàng", "5 Tỷ", "2.5 Tỷ", ["1 Tỷ", "1.3 Tỷ", "1.5 Tỷ", "1.8 Tỷ"]],
  [14, "Tây Ninh", "Xanh dương", "3 Tỷ", "1.5 Tỷ", ["600 Triệu", "800 Triệu", "900 Triệu", "1.1 Tỷ"]],
  [15, "Điện Biên", "Xanh dương", "3 Tỷ", "1.5 Tỷ", ["600 Triệu", "800 Triệu", "900 Triệu", "1.1 Tỷ"]],
  [18, "Bình Dương", "Tím", "4 Tỷ", "2 Tỷ", ["800 Triệu", "1 Tỷ", "1.2 Tỷ", "1.4 Tỷ"]],
  [20, "Thái Bình", "Tím", "4 Tỷ", "2 Tỷ", ["800 Triệu", "1 Tỷ", "1.2 Tỷ", "1.4 Tỷ"]],
  [22, "Hải Phòng", "Xanh ngọc", "7 Tỷ", "3.5 Tỷ", ["1.4 Tỷ", "1.8 Tỷ", "2.1 Tỷ", "2.5 Tỷ"]],
  [23, "Sapa", "Xanh ngọc", "4 Tỷ", "2 Tỷ", ["800 Triệu", "1 Tỷ", "1.2 Tỷ", "1.4 Tỷ"]],
  [24, "Pleiku", "Xanh ngọc", "3 Tỷ", "1.5 Tỷ", ["600 Triệu", "800 Triệu", "900 Triệu", "1.1 Tỷ"]],
  [26, "Hòa Bình", "Hồng đậm", "3 Tỷ", "1.5 Tỷ", ["600 Triệu", "800 Triệu", "900 Triệu", "1.1 Tỷ"]],
  [27, "Cần Thơ", "Hồng đậm", "7 Tỷ", "3.5 Tỷ", ["1.4 Tỷ", "1.8 Tỷ", "2.1 Tỷ", "2.5 Tỷ"]],
  [28, "Nghệ An", "Hồng đậm", "6 Tỷ", "3 Tỷ", ["1.2 Tỷ", "1.5 Tỷ", "1.8 Tỷ", "2.1 Tỷ"]],
  [30, "Cà Mau", "Nâu", "3 Tỷ", "1.5 Tỷ", ["600 Triệu", "800 Triệu", "900 Triệu", "1.1 Tỷ"]],
  [31, "Hồ Chí Minh", "Nâu", "10 Tỷ", "5 Tỷ", ["2 Tỷ", "2.5 Tỷ", "3 Tỷ", "3.5 Tỷ"]],
];
const propByIdx = Object.fromEntries(props.map((p) => [p[0], p]));

const special = {
  1: ["XUẤT PHÁT", "Ô góc (Xanh lá)", "Bắt đầu nhận 10 Tỷ; các lần sau đi qua nhận 2 Tỷ", "2E9E5B"],
  3: ["CƠ HỘI", "Ô chức năng (Xanh lá)", "Rút 1 thẻ Cơ Hội", "2E9E5B"],
  5: ["Sầm Sơn (Khu nghỉ dưỡng)", "Khu nghỉ dưỡng", "Giá 2 Tỷ · Phí: 1 khu 500Tr / 2 khu 1 Tỷ / 3 khu 2 Tỷ", undefined],
  9: ["VÀO TÙ", "Ô góc (Xanh đậm)", "Bị giữ 2 lượt; thoát bằng đổ đôi, thẻ Ra tù hoặc trả 1 Tỷ", "1F4E79"],
  13: ["KHÍ VẬN", "Ô chức năng (Cam)", "Rút 1 thẻ Khí Vận", "E04F2E"],
  16: ["Vũng Tàu (Khu nghỉ dưỡng)", "Khu nghỉ dưỡng", "Giá 2 Tỷ · Phí: 1 khu 500Tr / 2 khu 1 Tỷ / 3 khu 2 Tỷ", undefined],
  17: ["BẾN XE", "Ô góc (Nền trắng)", "Di chuyển đến bất kỳ ô nào trên bàn cờ", undefined],
  19: ["Phú Quốc (Khu nghỉ dưỡng)", "Khu nghỉ dưỡng", "Giá 2 Tỷ · Phí: 1 khu 500Tr / 2 khu 1 Tỷ / 3 khu 2 Tỷ", undefined],
  21: ["CƠ HỘI", "Ô chức năng (Xanh lá)", "Rút 1 thẻ Cơ Hội", "2E9E5B"],
  25: ["THĂM TÙ", "Ô góc (Vàng cam)", "Ghé thăm tù (về thăm khu vực tù, lượt sau đi tiếp bình thường)", "F4C430"],
  29: ["KHÍ VẬN", "Ô chức năng (Cam)", "Rút 1 thẻ Khí Vận", "E04F2E"],
  32: ["THUẾ", "Ô chức năng (Nền trắng)", "Đóng thuế công dân: nộp 1 Tỷ", undefined],
};

const edgeName = (i) => {
  if (i <= 9) return "Cạnh dưới";
  if (i <= 17) return "Cạnh trái";
  if (i <= 25) return "Cạnh trên";
  return "Cạnh phải";
};

const boardRows = [];
const boardFills = [];
for (let i = 1; i <= 32; i++) {
  const numStr = String(i).padStart(2, "0");
  if (propByIdx[i]) {
    const [, name, g, price] = propByIdx[i];
    boardRows.push([numStr, name, edgeName(i), `Địa danh (${g})`, `Mua 1 tầng: ${price} · +1 tầng: 1 Tỷ`]);
    boardFills.push(GROUP[g]);
  } else {
    const [name, type, note, color] = special[i];
    boardRows.push([numStr, name, edgeName(i), type, note]);
    boardFills.push(color);
  }
}

const boardImgBuf = fs.readFileSync(path.resolve(__dirname, "banco.jpg"));

// ---------- nội dung ----------
const children = [];

// Trang bìa
children.push(
  new Paragraph({ text: "", spacing: { before: 1800 } }),
  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "TÀI LIỆU THIẾT KẾ GAME", bold: true, size: 36, color: "595959" })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 260, after: 200 }, children: [new TextRun({ text: "CỜ TỶ PHÚ 3D", bold: true, size: 72, color: PRIMARY })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 300 }, children: [new TextRun({ text: "“Vì Một Việt Nam Thịnh Vượng” – Web Game 3D chơi trên điện thoại", italics: true, size: 26, color: ACCENT })] }),
  new Paragraph({ text: "", spacing: { before: 800 } }),
  T(["Mục", "Thông tin"], [
    ["Loại tài liệu", "Game Design Document (GDD) + Tài liệu kỹ thuật"],
    ["Bàn cờ tham chiếu", "Bàn cờ thật “Vì Một Việt Nam Thịnh Vượng” (BENRIKIDS / VIJAGO) – 32 ô"],
    ["Nền tảng", "Mobile Web / PWA (iPhone Safari, Android Chrome, máy tính)"],
    ["Số người chơi", "2 – 4 người / phòng (nhóm bạn bè)"],
    ["Tính năng nổi bật", "Bàn cờ 3D, hiệu ứng, chơi online realtime, bật mic nói chuyện 4 người"],
    ["Server & Realtime", "C# (.NET 8 / ASP.NET Core + SignalR) – Frontend React + Three.js"],
    ["Chi phí vận hành", "0 đồng (sử dụng các gói miễn phí)"],
    ["Phiên bản tài liệu", "2.1 (Server C# / ASP.NET Core + SignalR) – 07/12/2026"],
  ]),
  new Paragraph({ children: [new PageBreak()] }),
  H1("MỤC LỤC", false),
  T(["Phần", "Nội dung chính"], [
    ["1. Tổng quan game", "Ý tưởng, mục tiêu, phạm vi phiên bản 1.0"],
    ["2. Bàn cờ thật & Luật chơi", "Ảnh bàn cờ mẫu, cấu trúc 32 ô, luật mua đất – xây 4 tầng, khu nghỉ dưỡng, bến xe, nhà tù, bảng giá, thẻ Cơ Hội / Khí Vận / Troll"],
    ["3. Thiết kế giao diện (UI/UX)", "Nguyên tắc mobile-first, bảng màu, luồng màn hình, bố cục bàn cờ, popup & quân cờ"],
    ["4. Hiệu ứng hình ảnh & âm thanh", "Phong cách 3D Low-Poly, bảng 16 hiệu ứng, âm thanh, tối ưu 60 FPS"],
    ["5. Công nghệ sử dụng", "Stack Frontend + Server C# (.NET 8 + SignalR), kiến trúc tổng thể, máy trạng thái, SignalR Hub, C# Models"],
    ["6. Voice chat 4 người", "Cách hoạt động, tính năng, hạn mức miễn phí, lưu ý trên iPhone"],
    ["7. Chi phí vận hành", "Tổng hợp chi phí 0 đồng"],
    ["8. Lộ trình phát triển", "6 giai đoạn (8 tuần) và tiêu chí hoàn thành"],
    ["9. Phụ lục – Thuật ngữ", "Giải thích các thuật ngữ kỹ thuật dùng trong tài liệu"],
  ]),
);

// 1. Tổng quan
children.push(
  H1("1. Tổng quan game"),
  H2("1.1. Ý tưởng"),
  P("**Cờ Tỷ Phú 3D – Vì Một Việt Nam Thịnh Vượng** là phiên bản online 3D chơi trực tiếp trên trình duyệt điện thoại, được dựng bám sát theo **bộ bàn cờ thật 32 ô của Việt Nam** (BENRIKIDS / VIJAGO). Game thiết kế riêng cho nhóm bạn **tối đa 4 người**: tung xúc xắc, đi qua các tỉnh thành từ Thanh Hóa, Đà Nẵng, Hà Nội, Hội An, Sapa đến TP. Hồ Chí Minh, mua đất xây tòa nhà 1–4 tầng, sở hữu khu nghỉ dưỡng (Sầm Sơn, Vũng Tàu, Phú Quốc) và **bật mic nói chuyện trực tiếp** trong suốt ván chơi."),
  H2("1.2. Mục tiêu sản phẩm"),
  ...bullets([
    "Bấm 1 đường link là chơi được trên **cả iPhone và Android**, không cần cài app, không tốn phí Apple/Google.",
    "Trải nghiệm như app mobile thật: **full màn hình (PWA)**, chạm/xoay/zoom bàn cờ 3D mượt.",
    "Đồ họa **3D Low-Poly** tươi sáng, trung tâm bàn cờ có bản đồ Việt Nam, trống đồng, cờ đỏ sao vàng và quần đảo Hoàng Sa – Trường Sa giống bản thật.",
    "**Voice chat 4 người** tích hợp sẵn trong phòng.",
    "Chi phí vận hành **0 đồng**.",
  ]),
  H2("1.3. Phạm vi"),
  T(["Có trong phiên bản 1.0", "Chưa làm (để sau)"], [
    ["Tạo phòng bằng mã 4 số, mời bạn bè qua link", "Ghép trận với người lạ, bảng xếp hạng toàn server"],
    ["Đủ luật chơi bàn cờ thật 32 ô + luật nhóm tùy chỉnh", "Tài khoản đăng nhập, lưu lịch sử dài hạn"],
    ["Bàn cờ 3D 32 ô, tòa nhà 1–4 tầng, xúc xắc 3D, hiệu ứng", "Shop, nạp tiền, skin trả phí"],
    ["Voice chat 4 người, emoji cảm xúc nhanh", "Bot AI chơi thay hoàn chỉnh (chỉ tự động thao tác khi AFK)"],
    ["Tự kết nối lại khi rớt mạng", "App đóng gói lên App Store / CH Play"],
  ]),
);

// 2. Bàn cờ thật & Luật chơi
children.push(
  H1("2. Bàn cờ thật & Luật chơi"),
  H2("2.1. Hình ảnh bàn cờ tham chiếu"),
  P("Toàn bộ bố cục ô, tên địa danh, nhóm màu, giá mua, giá xây tầng, giá cầm cố và phí tham quan của game được xây dựng theo bàn cờ thật **“Vì Một Việt Nam Thịnh Vượng”** (BENRIKIDS / VIJAGO – 32 ô) dưới đây:"),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 120, after: 80 },
    children: [
      new ImageRun({
        type: "jpg",
        data: boardImgBuf,
        transformation: { width: 470, height: 470 },
      }),
    ],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 180 },
    children: [new TextRun({ text: "Hình 2.1 – Bàn cờ thật Cờ Tỷ Phú “Vì Một Việt Nam Thịnh Vượng” (32 ô, 4 góc + 4 cạnh × 7 ô)", italics: true, size: 18, color: "595959" })],
  }),
  H2("2.2. Cấu trúc tổng quát bàn cờ (32 ô)"),
  T(["Loại ô", "Số lượng", "Chi tiết trên bàn cờ thật"], [
    ["Ô góc đặc biệt", "4 ô", "Ô 01 XUẤT PHÁT · Ô 09 VÀO TÙ · Ô 17 BẾN XE · Ô 25 THĂM TÙ"],
    ["Ô địa danh (Tỉnh/TP)", "20 ô", "Chia 8 nhóm màu: Xanh lá (2), Đỏ cam (3), Vàng (3), Xanh dương (2), Tím (2), Xanh ngọc (3), Hồng đậm (3), Nâu (2)"],
    ["Ô khu nghỉ dưỡng", "3 ô", "Sầm Sơn (05), Vũng Tàu (16), Phú Quốc (19) – đồng giá 2 Tỷ"],
    ["Ô Cơ Hội", "2 ô", "Ô 03 (cạnh dưới) và Ô 21 (cạnh trên)"],
    ["Ô Khí Vận", "2 ô", "Ô 13 (cạnh trái) và Ô 29 (cạnh phải)"],
    ["Ô Thuế", "1 ô", "Ô 32 (cạnh phải) – nộp 1 Tỷ"],
    ["**Tổng cộng**", "**32 ô**", "Đi theo chiều kim đồng hồ từ Ô 01 (góc dưới phải) → Ô 32"],
  ]),
  SP(),
  P("**Khu vực trung tâm bàn cờ 3D**: Nền trống đồng vàng nhạt, bản đồ Việt Nam màu đỏ với các biểu tượng địa danh (Sapa, Hà Nội, Vịnh Hạ Long, Huế, Đà Nẵng, Hội An) cùng **Quần đảo Hoàng Sa** và **Quần đảo Trường Sa**, lá cờ đỏ sao vàng góc trên phải, logo **“CỜ TỶ PHÚ – Vì Một Việt Nam Thịnh Vượng”**, hai khay đặt xấp thẻ **KHÍ VẬN** (bên trái, nền cam) và **CƠ HỘI** (bên phải, nền xanh lá)."),

  H2("2.3. Thiết lập ván chơi"),
  ...bullets([
    "Số người chơi: **2 – 4 người**. Chủ phòng bấm Bắt đầu khi mọi người đã Sẵn sàng.",
    "Đơn vị tiền tệ: **Tỷ** và **Triệu** (1 Tỷ = 1.000 Triệu, ví dụ 600 Triệu = 0,6 Tỷ).",
    "Tiền khởi đầu: mỗi người nhận ngay **10 Tỷ** tại ô **XUẤT PHÁT** (đúng theo ghi chú trên ô 01).",
    "Thứ tự lượt đi do **server bốc ngẫu nhiên** trước khi bắt đầu.",
    "Ngân hàng do server quản lý, có tiền không giới hạn.",
  ]),

  H2("2.4. Trình tự một lượt chơi"),
  N("Đến lượt: người chơi bấm **Tung xúc xắc** (2 viên). Kết quả do **server** quyết định để chống gian lận."),
  N("Quân cờ di chuyển theo chiều kim đồng hồ (Ô 01 → 02 → … → 32 → 01). **Đi qua hoặc dừng ở ô XUẤT PHÁT nhận +2 Tỷ**."),
  N("Xử lý ô vừa dừng: mua đất xây 1 tầng / nâng cấp thêm tầng / trả phí tham quan / rút thẻ / nộp thuế 1 Tỷ / vào tù / đi bến xe."),
  N("Người chơi có thể thực hiện thêm: cầm cố đất, chuộc đất, đề nghị giao dịch với người chơi khác."),
  N("Bấm **Kết thúc lượt**. Nếu đổ **đôi** (2 viên giống nhau) được tung thêm 1 lần."),
  NOTE("**Đổ đôi 3 lần liên tiếp** trong cùng một lượt → đi thẳng vào ô **VÀO TÙ (Ô 09)**, không đi qua XUẤT PHÁT."),

  H2("2.5. Mua đất và xây tầng (cơ chế bàn cờ Việt Nam)"),
  ...bullets([
    "**Mua đất xây luôn 1 tầng**: Khi dừng ở ô địa danh chưa có chủ, người chơi mua đất sẽ **tự động xây sẵn tầng 1** với mức giá niêm yết (từ **3 Tỷ** đến **10 Tỷ** tùy tỉnh thành).",
    "**Xây thêm tầng (tối đa 4 tầng)**: Đồng giá **1 Tỷ / tầng** cho mọi địa danh (từ tầng 1 → tầng 2 → tầng 3 → tầng 4).",
    "**Điều kiện xây thêm tầng** (chủ phòng chọn ở Phòng chờ):",
    ["*Chế độ Chuẩn bàn cờ Việt Nam (mặc định)*: Khi đi lại đúng ô đất của mình (hoặc ở cuối lượt nếu bật luật tự do), được quyền trả **1 Tỷ** để nâng thêm 1 tầng (tối đa 4 tầng).", 1],
    ["*Chế độ Nhóm màu*: Phải sở hữu đủ bộ cùng màu mới được xây lên tầng 2–4, và xây đều các ô trong nhóm.", 1],
    "**Không mua đất**: Nếu từ chối mua, ô đó có thể đưa ra **đấu giá 15 giây** (giá khởi điểm 500 Triệu, bước nhảy 500 Triệu) hoặc bỏ qua (tùy cài đặt phòng).",
    "**Bán bớt tầng**: Khi cần gom tiền, có thể bán lại tầng đã xây cho ngân hàng với giá **500 Triệu / tầng** (50% giá xây).",
  ]),

  H2("2.6. Phí tham quan (tiền thuê)"),
  T(["Loại ô", "Cách tính phí tham quan"], [
    ["Địa danh (20 ô)", "Tính theo số tầng hiện có: **1 tầng / 2 tầng / 3 tầng / 4 tầng** (xem bảng chi tiết mục 2.11). Mức thấp nhất 600 Triệu (tầng 1 đất 3 Tỷ) và cao nhất **3.5 Tỷ** (tầng 4 Hà Nội / TP.HCM)."],
    ["Khu nghỉ dưỡng (3 ô)", "Sầm Sơn, Vũng Tàu, Phú Quốc (giá mua 2 Tỷ). Sở hữu **1 khu: 500 Triệu** · **2 khu: 1 Tỷ** · **3 khu: 2 Tỷ**."],
    ["Ô đang cầm cố", "Không thu được phí tham quan."],
  ]),

  H2("2.7. Cầm cố (thế chấp)"),
  ...bullets([
    "Đất địa danh có thể **cầm cố** cho ngân hàng để nhận đúng **50% giá mua ban đầu** (từ 1.5 Tỷ đến 5 Tỷ – ghi sẵn trên từng ô).",
    "Khu nghỉ dưỡng cầm cố nhận **1 Tỷ** (50% giá 2 Tỷ).",
    "Nếu ô địa danh có từ 2 tầng trở lên, phải bán bớt về tầng 1 trước khi cầm cố.",
    "Chuộc lại đất cầm cố: trả **giá cầm cố + 10% phí** (ví dụ cầm cố 3 Tỷ → chuộc lại 3.3 Tỷ).",
  ]),

  H2("2.8. Các ô góc đặc biệt (Vào tù – Bến xe – Thăm tù)"),
  ...bullets([
    "**Ô 09 – VÀO TÙ**: Người chơi bị giữ **2 lượt đi** (đúng theo bàn cờ thật). Có 3 cách thoát sớm:",
    ["Đổ xúc xắc ra **2 số giống nhau** (đổ đôi).", 1],
    ["Dùng thẻ **“Ra tù miễn phí”**.", 1],
    ["Trả phí **1 Tỷ** cho ngân hàng để đi ngay.", 1],
    "Nếu hết 2 lượt bị giữ mà chưa thoát bằng 3 cách trên, sang lượt thứ 3 được tự do đi bình thường.",
    "**Ô 17 – BẾN XE (“Đi đến bất kì...”)**: Khi dừng tại Bến xe, người chơi được **chọn bất kỳ ô nào trên bàn cờ** để di chuyển tới ngay lập tức (hoặc chọn ở lượt kế tiếp tùy luật phòng). Nếu di chuyển đi qua ô XUẤT PHÁT vẫn được nhận **+2 Tỷ**.",
    "**Ô 25 – THĂM TÙ**: Ô góc đối diện Vào tù. Người chơi dừng ở đây chỉ **ghé thăm** (không bị mất lượt, không bị phạt; lượt sau đi tiếp bình thường). *(Ghi chú: dòng chữ nhỏ trên ảnh bàn cờ gốc bị mờ/ngược sáng ở ô này nên bản game quy ước rõ là ghé thăm an toàn.)*",
  ]),

  H2("2.9. Giao dịch giữa người chơi"),
  ...bullets([
    "Trong lượt của mình, người chơi có thể gửi đề nghị giao dịch cho 1 người khác: trao đổi **địa danh, khu nghỉ dưỡng, tiền, thẻ Ra tù miễn phí**.",
    "Bên nhận có 30 giây để **Đồng ý / Từ chối / Trả giá lại**. Server chỉ đổi chủ khi cả hai xác nhận.",
  ]),

  H2("2.10. Phá sản và kết thúc ván"),
  ...bullets([
    "Khi phải trả phí tham quan / thuế / thẻ mà số dư không đủ: người chơi được bán bớt tầng, cầm cố đất, hoặc giao dịch để gom tiền.",
    "Vẫn không đủ → **Phá sản**. Toàn bộ đất & tài sản chuyển cho **chủ nợ** (nếu nợ người chơi) hoặc trả về **ngân hàng** (nếu nợ thuế/thẻ).",
    "**Chiến thắng**: người cuối cùng còn trụ lại trên bàn cờ.",
    "**Chế độ giới hạn thời gian** (30 / 45 / 60 phút): hết giờ, người có **tổng tài sản** (tiền mặt + giá đất + số tầng xây) cao nhất thắng.",
  ]),

  H2("2.11. Bảng giá 20 ô địa danh (theo bàn cờ thật)"),
  P("Mọi ô địa danh đều có giá **xây thêm 1 tầng = 1 Tỷ** (tối đa 4 tầng). Bảng dưới ghi đúng 100% số liệu trên bàn cờ thật:"),
  T(["Ô", "Địa danh", "Nhóm màu", "Mua (1 tầng)", "Cầm cố", "1 tầng", "2 tầng", "3 tầng", "4 tầng"],
    props.map(([i, n, g, price, mort, r]) => [String(i).padStart(2, "0"), n, g, price, mort, ...r]),
    { fills: props.map((p) => GROUP[p[2]]), darkFills: DARK_FILLS }),

  SP(),
  H2("2.12. Sơ đồ đầy đủ 32 ô (chiều kim đồng hồ)"),
  P("Bắt đầu từ **Ô 01 (XUẤT PHÁT)** ở góc dưới bên phải, đi theo chiều kim đồng hồ qua 4 cạnh:"),
  T(["Ô", "Tên ô", "Vị trí", "Loại / Màu", "Nội dung chi tiết"], boardRows, { fills: boardFills, darkFills: DARK_FILLS }),

  H2("2.13. Bộ thẻ Cơ Hội (16 thẻ)"),
  P("Mệnh giá được cân chỉnh theo đơn vị tiền của bàn cờ thật (khởi đầu 10 Tỷ, qua Xuất phát +2 Tỷ):"),
  T(["#", "Nội dung thẻ"], [
    ["1", "Tiến thẳng tới ô XUẤT PHÁT (nhận 2 Tỷ)."],
    ["2", "Du lịch Thủ Đô Hà Nội. Nếu đi qua XUẤT PHÁT nhận 2 Tỷ."],
    ["3", "Vào TP. Hồ Chí Minh công tác. Nếu đi qua XUẤT PHÁT nhận 2 Tỷ."],
    ["4", "Ghé thăm Đà Nẵng. Nếu đi qua XUẤT PHÁT nhận 2 Tỷ."],
    ["5", "Đi nghỉ dưỡng tại Phú Quốc. Nếu đi qua XUẤT PHÁT nhận 2 Tỷ."],
    ["6", "Tới BẾN XE gần nhất để chọn điểm đến tiếp theo."],
    ["7", "Chứng khoán tăng trần: nhận cổ tức 1.5 Tỷ."],
    ["8", "Trúng thưởng dự án khởi nghiệp: nhận 1 Tỷ."],
    ["9", "Thẻ “Ra tù miễn phí” (giữ lại dùng sau hoặc trao đổi)."],
    ["10", "Lùi lại 3 ô."],
    ["11", "Vào tù ngay (Ô 09), không đi qua XUẤT PHÁT."],
    ["12", "Bảo trì công trình: trả 300 Triệu cho mỗi tầng nhà bạn đang sở hữu."],
    ["13", "Vi phạm giao thông: nộp phạt 500 Triệu."],
    ["14", "Ghé thăm Sapa săn mây. Nếu đi qua XUẤT PHÁT nhận 2 Tỷ."],
    ["15", "Khao cả nhóm ăn mừng: trả mỗi người chơi 500 Triệu."],
    ["16", "Khoản đầu tư đáo hạn: nhận 2 Tỷ."],
  ]),

  H2("2.14. Bộ thẻ Khí Vận (16 thẻ)"),
  T(["#", "Nội dung thẻ"], [
    ["1", "Tiến tới ô XUẤT PHÁT (nhận 2 Tỷ)."],
    ["2", "Ngân hàng VIJAGO hoàn tiền nhầm: nhận 2 Tỷ."],
    ["3", "Đóng phí bảo hiểm y tế: nộp 500 Triệu."],
    ["4", "Bán đất sinh lời: nhận 1 Tỷ."],
    ["5", "Thẻ “Ra tù miễn phí”."],
    ["6", "Vào tù ngay (Ô 09), không qua XUẤT PHÁT."],
    ["7", "Thưởng cuối năm: nhận 1.5 Tỷ."],
    ["8", "Hoàn thuế thu nhập: nhận 500 Triệu."],
    ["9", "Hôm nay sinh nhật bạn: mỗi người chơi mừng bạn 500 Triệu."],
    ["10", "Trúng giải xổ số kiến thiết: nhận 2 Tỷ."],
    ["11", "Chi phí sửa xe: nộp 1 Tỷ."],
    ["12", "Đóng quỹ từ thiện cộng đồng: nộp 500 Triệu."],
    ["13", "Nhận tiền hoa hồng môi giới: nhận 800 Triệu."],
    ["14", "Nâng cấp hạ tầng đô thị: trả 400 Triệu cho mỗi địa danh bạn sở hữu."],
    ["15", "Đạt giải cuộc thi du lịch Việt Nam: nhận 600 Triệu."],
    ["16", "Được thừa kế tài sản: nhận 1.5 Tỷ."],
  ]),

  H2("2.15. Luật nhóm tùy chỉnh (House Rules) & Bộ thẻ Troll"),
  P("Chủ phòng bật/tắt trong Phòng chờ trước khi bắt đầu:"),
  T(["Tùy chọn", "Mặc định", "Mô tả"], [
    ["Tiền khởi đầu", "10 Tỷ", "Chọn 8 Tỷ / 10 Tỷ / 15 Tỷ"],
    ["Kiểu xây tầng", "Theo bàn thật", "Xây khi ghé lại ô đất của mình HOẶC phải đủ bộ màu"],
    ["Đấu giá khi từ chối mua", "Tắt", "Bật nếu muốn cho cả phòng đấu giá (khởi điểm 500 Triệu)"],
    ["Dừng đúng XUẤT PHÁT nhận gấp đôi", "Tắt", "Dừng đúng ô 01 nhận 4 Tỷ thay vì 2 Tỷ"],
    ["Giới hạn thời gian", "Không", "30 / 45 / 60 phút"],
    ["Trộn bộ thẻ Troll", "Tắt", "Thêm 8 thẻ troll vui nhộn cho hội bạn thân"],
    ["Thời gian mỗi lượt", "45 giây", "Hết giờ hệ thống tự tung / bỏ qua thay"],
  ]),
  SP(),
  P("**Bộ 8 thẻ Troll (khi bật tùy chọn):**"),
  T(["Thẻ", "Hiệu ứng"], [
    ["Đổi chỗ", "Đổi vị trí quân cờ với 1 người bất kỳ (không kích hoạt ô mới)."],
    ["Lì xì đầu năm", "Mọi người lì xì cho bạn 500 Triệu."],
    ["Đóng băng", "Chọn 1 người: người đó mất lượt kế tiếp."],
    ["Cướp cạn", "Lấy 1 Tỷ từ người đang nhiều tiền mặt nhất."],
    ["Bao cả hội đi nhậu", "Bạn trả mỗi người 500 Triệu."],
    ["Khiên miễn phí", "Miễn trả phí tham quan 1 lần (giữ lại dùng sau)."],
    ["Bão đổ bộ", "Mỗi đối thủ bị giảm 1 tầng ở ô đất cao tầng nhất của họ (tối thiểu còn 1 tầng)."],
    ["Vé máy bay VIP", "Bay ngay tới ô bất kỳ bạn muốn trên bàn cờ."],
  ]),

  H2("2.16. Luật hệ thống cho bản online"),
  ...bullets([
    "**Hết giờ lượt**: 45 giây không thao tác → tự tung xúc xắc; popup mua đất quá 20 giây → mặc định **Bỏ qua**.",
    "**Mất kết nối**: giữ chỗ 3 phút (hệ thống tự tung và trả phí thay). Quá 3 phút → phá sản, đất trả về ngân hàng.",
    "**Server là trọng tài duy nhất**: xúc xắc, rút thẻ, tính tiền đều chạy trên server; client chỉ hiển thị.",
  ]),
);

// 3. UI
children.push(
  H1("3. Thiết kế giao diện (UI/UX)"),
  H2("3.1. Nguyên tắc chung"),
  ...bullets([
    "**Mobile-first, màn hình dọc** (portrait), chơi thoải mái bằng 1 tay; vẫn tương thích máy tính.",
    "Tôn trọng **safe area** của iPhone (tai thỏ, Dynamic Island, thanh Home) bằng `env(safe-area-inset-*)`.",
    "Nút bấm tối thiểu **44×44 px**, nút hành động chính đặt ở vùng ngón cái (nửa dưới màn hình).",
    "Khóa zoom mặc định của trình duyệt; chỉ bàn cờ 3D được phóng to / xoay.",
    "Hỗ trợ **Thêm vào Màn hình chính (PWA)** để chạy full màn hình, ẩn thanh Safari trên iPhone.",
    "Phong cách tươi sáng, thân thiện, đậm chất Việt Nam. Font chữ: **Be Vietnam Pro**.",
  ]),
  H2("3.2. Bảng màu"),
  T(["Vai trò", "Mã màu", "Sử dụng"], [
    ["Màu chính", "#1F4E79", "Thanh tiêu đề, nút chính"],
    ["Đỏ Việt Nam", "#D62828", "Logo game, bản đồ trung tâm, cảnh báo"],
    ["Vàng trống đồng", "#F4C430", "Nền trung tâm bàn cờ, nút Tung xúc xắc, tiền"],
    ["Xanh lá", "#2E9E5B", "Ô Xuất phát, mua đất, nhận tiền"],
    ["Nền 2D", "#F5F7FB", "Nền các màn hình chờ, popup"],
    ["4 người chơi", "Đỏ #E74C3C · Xanh dương #3498DB · Xanh lá #2ECC71 · Vàng #F1C40F", "Viền avatar, màu cờ cắm trên ô đất"],
  ]),
  H2("3.3. Luồng màn hình"),
  P("Màn hình Chào → Sảnh → Phòng chờ → Bàn cờ 3D → Kết thúc ván → (Chơi lại / Về sảnh)"),
  T(["Màn hình", "Thành phần chính"], [
    ["1. Chào (Nhập tên)", "Logo “Cờ Tỷ Phú – Vì Một Việt Nam Thịnh Vượng”, ô nhập tên, chọn avatar, nút **Vào chơi**. Gợi ý “Thêm vào Màn hình chính” cho người dùng Safari."],
    ["2. Sảnh", "Nút **Tạo phòng**, ô **Nhập mã phòng (4 số)**, nút Cài đặt (âm lượng, rung, chất lượng đồ họa)."],
    ["3. Phòng chờ", "Mã phòng + nút **Chia sẻ link** (Zalo/Messenger), 4 ô người chơi, chọn quân cờ & màu, nút **Sẵn sàng**, nút **Thử Mic**, bảng Luật nhóm (chủ phòng chỉnh), nút **Bắt đầu**."],
    ["4. Bàn cờ 3D", "Xem chi tiết mục 3.4."],
    ["5. Kết thúc ván", "Bục vinh quang 3D (hạng 1–3), thống kê: tổng tài sản (Tỷ), số tỉnh sở hữu, tiền phí thu nhiều nhất… Nút **Chơi lại** và **Về sảnh**."],
  ]),
  H2("3.4. Bố cục màn hình Bàn cờ"),
  T(["Vùng", "Vị trí", "Nội dung"], [
    ["Thanh người chơi", "Trên cùng", "4 thẻ người chơi: avatar (viền sáng khi đang nói), tên, số dư (ví dụ `12.5 Tỷ`), biểu tượng mic, đèn báo lượt; chạm để xem tài sản của người đó."],
    ["Bàn cờ 3D (32 ô)", "Giữa (~65% màn hình)", "Bàn cờ 32 ô bám sát ảnh mẫu, quân cờ, tòa nhà 1–4 tầng, xúc xắc. 1 ngón xoay, 2 ngón zoom, chạm ô đất để xem thẻ giá."],
    ["Thông báo sự kiện", "Nổi trên bàn cờ", "Dòng ngắn gọn: “Nam trả 2.5 Tỷ phí tham quan Hà Nội cho Lan”."],
    ["Thanh hành động", "Dưới cùng", "Nút lớn **TUNG XÚC XẮC** / **KẾT THÚC LƯỢT**, nút Tài sản, Giao dịch, đồng hồ đếm ngược lượt."],
    ["Cụm voice & emoji", "Góc dưới", "Nút **Mic** (bật/tắt), nút **Loa**, nút emoji nhanh (😂 😡 👏 💸)."],
    ["Menu", "Góc trên phải", "Cài đặt, Luật chơi, Toàn màn hình, Rời phòng."],
  ]),
  H2("3.5. Các Popup / Bottom sheet"),
  T(["Popup", "Nội dung"], [
    ["Mua đất (1 tầng)", "Thẻ tỉnh thành (màu nhóm, giá mua 1 tầng, bảng phí 1–4 tầng, giá cầm cố), nút **Mua ngay** / **Bỏ qua**, đếm ngược 20 giây."],
    ["Nâng cấp tầng", "Hiện tầng hiện tại → tầng tiếp theo, giá **1 Tỷ**, mức phí tham quan mới, nút **Xây thêm tầng** / **Thôi**."],
    ["Chọn điểm đến (Bến xe)", "Bàn cờ sáng lên các ô cho phép chạm chọn; hiện tên ô đang chọn + nút **Đi tới ô này**."],
    ["Trả phí tham quan", "Ảnh chủ đất, tên địa danh, số tầng, số tiền phải trả, nút OK (tự đóng sau 3 giây)."],
    ["Thẻ Cơ Hội / Khí Vận", "Thẻ bay từ khay trên bàn cờ lật 3D giữa màn hình, nội dung thẻ, nút OK."],
    ["Quản lý tài sản", "Danh sách tỉnh & khu nghỉ dưỡng đang sở hữu: bán bớt tầng, cầm cố / chuộc đất."],
    ["Giao dịch", "2 cột (của mình – của đối phương), chọn đất / tiền (Tỷ) / thẻ Ra tù, nút Gửi."],
    ["Nhà tù (Ô 09)", "Hiện số lượt còn bị giữ (tối đa 2 lượt), 3 nút: **Trả 1 Tỷ** / **Dùng thẻ Ra tù** / **Thử đổ đôi**."],
    ["Thiếu tiền", "Số tiền cần gom, lối tắt bán tầng / cầm cố, nút **Tuyên bố phá sản**."],
  ]),
  H2("3.6. Quân cờ 3D (chủ đề Việt Nam)"),
  ...bullets(["Xe Vespa", "Xích lô", "Chú Trâu vàng", "Nón lá", "Ổ bánh mì", "Ly cà phê sữa đá"]),
);

// 4. Hiệu ứng
children.push(
  H1("4. Hiệu ứng hình ảnh và âm thanh"),
  H2("4.1. Phong cách đồ họa 3D"),
  ...bullets([
    "**Low-Poly**, màu sắc rực rỡ giống bàn cờ giấy BENRIKIDS, ánh sáng mềm, bóng đổ nhẹ – mượt trên điện thoại.",
    "Bàn cờ 32 ô (mỗi cạnh 7 ô + 4 ô góc): mỗi ô nổi nhẹ, có dải màu nhóm, tên tỉnh và biểu tượng địa danh mini (Chùa Một Cột cho Hà Nội, Cầu Rồng cho Đà Nẵng, Chùa Cầu cho Hội An, Chợ Bến Thành cho TP.HCM...).",
    "Mặt trung tâm bàn cờ phủ texture bản đồ Việt Nam + họa tiết trống đồng + lá cờ đỏ sao vàng + quần đảo Hoàng Sa & Trường Sa.",
    "Các công trình xây trên ô: tòa nhà **1 tầng → 2 tầng → 3 tầng → 4 tầng** (mỗi lần nâng cấp thêm 1 tầng chồng lên cao hơn, tầng 4 có mái vòm/đèn nổi bật).",
  ]),
  H2("4.2. Danh sách hiệu ứng (16 sự kiện)"),
  T(["Sự kiện", "Hiệu ứng hình ảnh", "Âm thanh", "Thời lượng"], [
    ["Tung xúc xắc", "2 viên xúc xắc 3D văng ra, lăn, nảy và dừng đúng mặt server gửi về; camera zoom nhẹ", "Tiếng lắc + lọc cọc", "~1,5 giây"],
    ["Đổ đôi", "Chữ “ĐÔI!” bật nảy, xúc xắc phát sáng viền vàng", "Tiếng “ting ting”", "0,8 giây"],
    ["Quân cờ di chuyển", "Nhảy vòng cung từng ô, co giãn (squash & stretch), bụi nhỏ khi đáp; camera bám theo", "Tiếng “cộc” mỗi bước", "0,25 giây/ô"],
    ["Đi qua XUẤT PHÁT", "Tiền vàng bắn lên quanh quân cờ, dòng “+2 Tỷ” bay lên số dư", "Tiếng tiền xu", "1 giây"],
    ["Mua đất (xây tầng 1)", "Tòa nhà tầng 1 trồi lên + cắm cờ màu người chơi, ô sáng viền", "Tiếng “cạch” + chúc mừng", "1 giây"],
    ["Nâng cấp tầng (2–4)", "Tầng mới rơi xuống chồng lên tòa nhà, nảy nhẹ, khói bụi + ánh sao (tầng 4 lấp lánh)", "Tiếng búa gõ / fanfare", "0,9 giây"],
    ["Mua khu nghỉ dưỡng", "Dựng dù bãi biển / resort mini + cờ chủ sở hữu", "Tiếng sóng biển nhẹ", "1 giây"],
    ["Trả phí tham quan", "Xấp tiền bay từ avatar người trả sang chủ đất, số dư đếm nhảy", "Tiếng máy đếm tiền", "1 giây"],
    ["Rút thẻ Cơ Hội / Khí Vận", "Thẻ bay từ khay trên bàn cờ ra giữa màn hình, lật 3D", "Tiếng lật bài", "0,8 giây"],
    ["Bến xe (dịch chuyển)", "Vòng sáng chọn ô, xe buýt/vệt sáng đưa quân cờ lướt nhanh tới ô đích", "Tiếng còi xe vui nhộn", "1,2 giây"],
    ["Vào tù (Ô 09)", "Song sắt rơi xuống chụp quân cờ, kéo về góc Vào tù", "Tiếng còi + cửa sắt", "1,2 giây"],
    ["Cầm cố đất", "Ô đất chuyển xám nhẹ, đóng dấu mộc “CẦM CỐ”", "Tiếng đóng dấu", "0,5 giây"],
    ["Nộp thuế (Ô 32)", "Dấu mộc đỏ “THUẾ” hiện lên, -1 Tỷ bay vào ngân hàng", "Tiếng đóng dấu + tiền", "0,8 giây"],
    ["Phá sản", "Quân cờ vỡ thành mảnh, cờ trên các ô đất hạ xuống", "Tiếng “toang” hài hước", "1,5 giây"],
    ["Chiến thắng", "Pháo hoa, mưa tiền, quân cờ lên bục vinh quang, camera xoay quanh", "Nhạc chiến thắng", "4 giây"],
    ["Đang nói (voice) / Emoji", "Viền avatar sáng theo âm lượng; emoji bay lên từ avatar", "Tiếng pop (emoji)", "Liên tục / 1,5s"],
  ]),
  H2("4.3. Âm thanh"),
  ...bullets([
    "Nhạc nền nhẹ nhàng, lặp; **tự giảm âm lượng (ducking)** khi có người đang nói qua mic.",
    "3 thanh trượt riêng: Nhạc nền / Hiệu ứng / Giọng nói.",
    "Nguồn âm thanh miễn phí: Kenney Audio, Freesound (CC0), Pixabay Sound Effects.",
    "Lưu ý iPhone: mở khóa AudioContext ngay khi người chơi bấm nút “Vào chơi”.",
  ]),
  H2("4.4. Tối ưu hiệu năng"),
  ...bullets([
    "Mục tiêu **60 FPS** trên iPhone 11 / Android tầm trung trở lên; tự hạ xuống chế độ Thấp nếu FPS < 40.",
    "Mô hình định dạng **GLB**, nén Draco/Meshopt; texture nén KTX2; tổng dung lượng tải lần đầu < 15 MB.",
    "Dùng **instancing** cho các khối tầng nhà, bóng đổ nướng sẵn (baked) cho mặt bàn cờ.",
    "Tắt hậu kỳ (bloom) và giảm số hạt ở chế độ đồ họa Thấp.",
  ]),
);

// 5. Công nghệ
children.push(
  H1("5. Công nghệ sử dụng"),
  H2("5.1. Tổng hợp công nghệ"),
  T(["Thành phần", "Công nghệ", "Vai trò"], [
    ["Backend (Server)", "C# (.NET 8 / ASP.NET Core)", "Chạy Game Engine 32 ô, quản lý phòng, cấp token voice"],
    ["Realtime (Server & Client)", "ASP.NET Core SignalR + @microsoft/signalr", "Kết nối WebSocket 2 chiều, đồng bộ lượt đi & tự reconnect"],
    ["Kiểm tra dữ liệu", "C# Records / DTO + FluentValidation", "Kiểm tra mọi lệnh client gọi lên Hub"],
    ["Lưu trữ trạng thái", "ConcurrentDictionary trong RAM server", "Lưu trạng thái phòng siêu nhanh, chưa cần database (dễ nâng lên Redis sau)"],
    ["Kiểm thử luật chơi", "xUnit (C#)", "Unit test cho toàn bộ Game Engine 32 ô"],
    ["Frontend Web", "React + TypeScript + Vite", "Khung ứng dụng web mobile, build nhanh"],
    ["Đồ họa 3D", "Three.js + React Three Fiber + @react-three/drei", "Dựng bàn cờ 32 ô, tòa nhà 1–4 tầng, quân cờ, camera"],
    ["Animation & Hạt", "react-spring / GSAP + Instanced Particle", "Xúc xắc lăn, quân cờ nhảy, tầng nhà chồng lên, tiền bay, pháo hoa"],
    ["Giao diện 2D", "Tailwind CSS + Framer Motion", "Nút, popup, bottom sheet chuẩn mobile"],
    ["Quản lý state client", "Zustand", "Lưu trạng thái ván chơi nhận từ SignalR"],
    ["Âm thanh & PWA", "Howler.js + vite-plugin-pwa", "Nhạc nền, hiệu ứng âm thanh, chạy full màn hình trên iPhone/Android"],
    ["Voice chat", "Agora Web SDK (client) + Agora Token C# (server)", "Bật mic nói chuyện 4 người (dự phòng: WebRTC P2P qua SignalR)"],
    ["Mô hình 3D", "Blender + asset CC0 (Kenney, Poly Pizza, Quaternius)", "Quân cờ, tòa nhà 1–4 tầng, xúc xắc, khu nghỉ dưỡng"],
    ["Triển khai", "Vercel / Cloudflare Pages (client), Render + Docker .NET 8 (server)", "Hosting miễn phí 0 đồng, có sẵn HTTPS"],
  ]),
  NOTE("**Cấu trúc thư mục đề xuất**: `CoTyPhu.Engine` (Class Library C# thuần chứa luật 32 ô, dễ test) · `CoTyPhu.Server` (ASP.NET Core Web API + `GameHub` SignalR + Dockerfile) · `CoTyPhu.Engine.Tests` (xUnit) · `client/` (React + TypeScript + Three.js).", "E8F1FB"),
  H2("5.2. Kiến trúc tổng thể"),
  ...bullets([
    "**Client (React + Three.js trên điện thoại)**: vẽ bàn cờ 3D + UI, gọi các phương thức trên `GameHub` (`RollDice`, `BuyProperty`, `UpgradeFloor`, `BusTravel`...) qua `@microsoft/signalr`.",
    "**Game Server (C# / ASP.NET Core + SignalR)**: giữ trạng thái phòng trong `ConcurrentDictionary`, khóa đồng bộ theo từng phòng (`SemaphoreSlim`), chạy `GameEngine`, phát sự kiện tới nhóm phòng (`Clients.Group(roomCode)`) và sinh token Agora.",
    "**Voice (Agora)**: mỗi phòng ứng với 1 kênh voice cùng mã phòng; âm thanh đi trực tiếp giữa điện thoại và Agora, không đi qua server C#.",
  ]),
  P("Luồng: Điện thoại ⇄ (SignalR / WebSocket) ⇄ Server C# (.NET 8)   |   Điện thoại ⇄ (WebRTC) ⇄ Agora Voice"),
  H2("5.3. Mô hình “server là trọng tài”"),
  ...bullets([
    "Client không tự tính kết quả, chỉ gọi Hub Method lên server C#.",
    "Server dùng `Random.Shared` random xúc xắc, xử lý luật trong `GameEngine`, rồi phát `GameEventOccurred` + `GameStateUpdated` cho cả phòng.",
    "Client diễn hoạt ảnh xúc xắc dừng đúng mặt server đã gửi → vừa đẹp vừa chống gian lận.",
    "Mỗi trạng thái có số `Version`; lệch phiên bản sẽ tự đồng bộ lại toàn bộ bàn cờ.",
  ]),
  H2("5.4. Máy trạng thái của một lượt"),
  T(["Trạng thái (TurnPhase)", "Ý nghĩa", "Chuyển sang"], [
    ["Lobby", "Phòng chờ", "WaitRoll khi chủ phòng bấm Bắt đầu"],
    ["WaitRoll", "Chờ tung xúc xắc (hoặc chọn cách thoát tù tại Ô 09)", "Moving"],
    ["Moving", "Quân cờ đang di chuyển", "ResolveTile"],
    ["ResolveTile", "Xử lý ô: mua 1 tầng / nâng tầng / trả phí / thẻ / thuế / vào tù / bến xe", "WaitBuy, WaitUpgrade, WaitBus, PayDebt, PostAction"],
    ["WaitBuy", "Chờ quyết định Mua đất (tầng 1) hoặc Bỏ qua", "PostAction hoặc Auction"],
    ["WaitUpgrade", "Chờ quyết định Xây thêm 1 tầng (1 Tỷ) khi ghé đất mình", "PostAction"],
    ["WaitBus", "Chờ chọn ô đích khi dừng ở Bến xe (Ô 17)", "Moving"],
    ["Auction", "Đang đấu giá (nếu bật luật đấu giá)", "PostAction"],
    ["PayDebt", "Thiếu tiền, phải bán tầng / cầm cố hoặc phá sản", "PostAction hoặc Bankrupt"],
    ["PostAction", "Cầm cố, chuộc đất, giao dịch, kết thúc lượt", "WaitRoll (nếu đổ đôi) hoặc NextTurn"],
    ["NextTurn", "Chuyển lượt sang người kế tiếp", "WaitRoll"],
    ["GameOver", "Kết thúc ván", "Lobby (Chơi lại)"],
  ]),
  H2("5.5. Danh sách phương thức SignalR Hub (GameHub)"),
  H3("Client gọi lên Server C# (Hub Methods)"),
  T(["Phương thức Hub", "Tham số", "Mô tả"], [
    ["CreateRoom", "(string name, string avatar)", "Tạo phòng mới, trả về mã 4 số"],
    ["JoinRoom", "(string code, string name, string avatar, string sessionId)", "Vào phòng / vào lại khi rớt mạng"],
    ["UpdateLobby", "(string token, string color, bool ready)", "Chọn quân cờ, màu, sẵn sàng"],
    ["UpdateSettings", "(HouseRulesDto rules)", "Chủ phòng chỉnh luật nhóm"],
    ["StartGame", "()", "Chủ phòng bắt đầu ván"],
    ["RollDice", "()", "Tung xúc xắc"],
    ["BuyProperty / SkipBuy", "()", "Mua đất (xây tầng 1) hoặc bỏ qua"],
    ["UpgradeFloor", "(int tileId)", "Xây thêm 1 tầng (giá 1 Tỷ, tối đa 4 tầng)"],
    ["BusTravel", "(int targetTileId)", "Chọn ô muốn đi tới khi dừng ở Bến xe (Ô 17)"],
    ["SellFloor", "(int tileId)", "Bán bớt 1 tầng (nhận 500 Triệu)"],
    ["Mortgage / Unmortgage", "(int tileId)", "Cầm cố / chuộc đất"],
    ["ResolveJail", "(string method)", "Chọn cách thoát tù Ô 09: pay / card / roll"],
    ["ProposeTrade / RespondTrade", "(TradeDto dto)", "Đề nghị & trả lời giao dịch"],
    ["DeclareBankruptcy", "()", "Tuyên bố phá sản"],
    ["EndTurn", "()", "Kết thúc lượt"],
    ["SendEmoji", "(string emoji)", "Gửi emoji cảm xúc"],
  ]),
  H3("Server C# phát xuống Client (Client Callbacks)"),
  T(["Sự kiện nhận", "Mô tả"], [
    ["RoomStateUpdated", "Toàn bộ thông tin phòng chờ"],
    ["GameStateUpdated", "Toàn bộ trạng thái ván (gửi khi vào / reconnect / lệch Version)"],
    ["GameEventOccurred", "Sự kiện chạy hiệu ứng: DiceRolled, Moved, PassedStart, Bought, Upgraded, BusTraveled, FeePaid, CardDrawn, Jailed, Taxed, Bankrupt…"],
    ["TimerUpdated", "Thời gian còn lại của lượt / popup"],
    ["GameError", "Lệnh không hợp lệ (không đủ tiền, chưa tới lượt…)"],
    ["PlayerPresenceChanged", "Người chơi rớt mạng / quay lại"],
    ["VoiceTokenIssued", "Token Agora do server C# cấp cho phòng"],
    ["GameOver", "Kết quả, bảng xếp hạng, thống kê"],
  ]),
  H2("5.6. Mô hình dữ liệu chính (C# Models)"),
  P("Ghi chú: Để tránh sai số dấu phẩy động, mọi số tiền trong C# lưu kiểu `int` theo **đơn vị Triệu** (ví dụ `10 Tỷ = 10_000`, `1.2 Tỷ = 1_200`, `600 Triệu = 600`)."),
  ...[
    "record PlayerState(string Id, string Name, string Avatar, string Token, string Color, int MoneyMillion, int Position, bool InJail, int JailTurnsLeft, int JailCards, bool IsBankrupt, bool IsConnected);",
    "record TileDefinition(int Id, string Name, TileType Type, string? Group, int BuyPrice, int UpgradePrice, int MortgageValue, int[] Fees);",
    "record OwnershipState(int TileId, string OwnerId, int Floors, bool Mortgaged);",
    "class GameRoomState { string RoomCode; int Version; TurnPhase Phase; List<PlayerState> Players; Dictionary<int, OwnershipState> Ownerships; int CurrentPlayerIndex; int DoublesCount; (int D1, int D2)? LastDice; HouseRules Rules; DateTime TurnDeadline; }",
  ].map((t) => new Paragraph({ children: [new TextRun({ text: t, font: "Consolas", size: 17 })], spacing: { after: 60 } })),
  H2("5.7. Kết nối lại khi rớt mạng"),
  ...bullets([
    "Mỗi người chơi lưu `sessionId` trong `localStorage` của trình duyệt.",
    "Bật sẵn `.withAutomaticReconnect()` trên SignalR Client: khi mất mạng hoặc chuyển app rồi quay lại, client tự nối lại và gọi `JoinRoom(code, ..., sessionId)`.",
    "Server C# gán lại `ConnectionId` mới vào đúng người chơi và gửi lại `GameStateUpdated` đầy đủ.",
    "Voice tự nối lại kênh khi người chơi quay lại trang game.",
  ]),
);

// 6. Voice
children.push(
  H1("6. Voice chat 4 người"),
  H2("6.1. Cách hoạt động"),
  N("Khi vào phòng, game server cấp **token Agora** cho kênh có tên = mã phòng.", "num2"),
  N("Người chơi bấm nút **Mic** → trình duyệt hỏi quyền Micro (lần đầu) → bấm Cho phép.", "num2"),
  N("Âm thanh của 4 người truyền qua Agora; mỗi máy nghe rõ 3 người còn lại.", "num2"),
  N("Agora tự **lọc ồn, khử tiếng vọng (echo), cân bằng âm lượng**.", "num2"),
  H2("6.2. Tính năng"),
  ...bullets([
    "Bật / tắt mic của mình (mặc định **tắt** khi mới vào phòng).",
    "Tắt tiếng riêng từng người (chạm avatar → Tắt tiếng).",
    "Viền avatar sáng theo âm lượng khi người đó đang nói.",
    "Nếu từ chối quyền Micro: vẫn chơi bình thường và vẫn **nghe** được bạn bè nói.",
  ]),
  H2("6.3. Hạn mức miễn phí"),
  T(["Chỉ số", "Giá trị"], [
    ["Gói miễn phí Agora", "10.000 phút / tháng"],
    ["Cách tính", "Mỗi người trong kênh 1 phút = 1 phút"],
    ["4 người chơi cùng lúc", "10.000 ÷ 4 = 2.500 phút ≈ **41 giờ 40 phút / tháng**"],
    ["Chơi mỗi ngày", "≈ 1 giờ 23 phút / ngày"],
    ["Chơi cuối tuần (8 buổi)", "≈ 5 giờ / buổi"],
  ]),
  NOTE("**Phương án dự phòng không giới hạn giờ**: WebRTC P2P (4 máy nối trực tiếp qua SignalR Hub làm signaling + STUN miễn phí của Google; có thể thêm TURN miễn phí nếu mạng 4G chặn P2P)."),
  H2("6.4. Lưu ý trên iPhone"),
  ...bullets([
    "Web bắt buộc chạy **HTTPS** (Vercel/Render có sẵn).",
    "Mic và loa chỉ kích hoạt sau khi người chơi **chạm nút**.",
    "Nếu thoát hẳn ra app khác lâu, iOS tạm ngắt mic; quay lại game sẽ tự nối lại.",
  ]),
);

// 7. Chi phí
children.push(
  H1("7. Chi phí vận hành"),
  T(["Hạng mục", "Dịch vụ", "Chi phí"], [
    ["Công cụ lập trình", "Visual Studio / VS Code, .NET 8 SDK, Node.js, Blender", "0 đ"],
    ["Hosting web (client)", "Vercel / Cloudflare Pages", "0 đ"],
    ["Server game C#", "Render (Docker .NET 8) – gói Free", "0 đ (ngủ sau 15 phút không ai chơi, thức dậy ~30–50 giây)"],
    ["Voice chat", "Agora – gói Free 10.000 phút/tháng", "0 đ"],
    ["Tên miền", "Tên miền miễn phí *.vercel.app", "0 đ"],
    ["Mô hình 3D / âm thanh", "Kenney, Poly Pizza, Freesound (CC0)", "0 đ"],
    ["Phí App Store / CH Play", "Không cần (chơi qua Web / PWA)", "0 đ"],
    ["**Tổng cộng**", "", "**0 đ / tháng**"],
  ]),
);

// 8. Lộ trình
children.push(
  H1("8. Lộ trình phát triển"),
  T(["Giai đoạn", "Thời gian", "Công việc", "Kết quả"], [
    ["1. Lõi luật 32 ô (C#)", "Tuần 1–2", "Code `CoTyPhu.Engine` bằng C# (.NET 8) theo bàn cờ thật 32 ô + unit test xUnit", "Chơi thử được bằng console / test"],
    ["2. Online SignalR", "Tuần 3", "ASP.NET Core + `GameHub` SignalR: tạo phòng, vào phòng, đồng bộ lượt, reconnect", "4 người chơi được trên giao diện 2D đơn giản"],
    ["3. Bàn cờ 3D", "Tuần 4–5", "Dựng bàn cờ 32 ô + mặt bản đồ Việt Nam, quân cờ, tòa nhà 1–4 tầng, xúc xắc, xoay/zoom", "Chơi được trên bàn cờ 3D"],
    ["4. UI & Hiệu ứng", "Tuần 6", "Popup chuẩn mobile, hiệu ứng nâng tầng, bến xe, tiền bay, pháo hoa, âm thanh", "Trải nghiệm hoàn chỉnh"],
    ["5. Voice chat", "Tuần 7", "Tích hợp Agora (cấp token từ server C#), nút mic, viền đang nói, mute từng người", "Vừa chơi vừa nói chuyện 4 người"],
    ["6. PWA & phát hành", "Tuần 8", "PWA full màn hình iPhone, đóng gói Docker .NET 8 deploy Render + Client lên Vercel", "Gửi link cho cả nhóm chơi"],
  ]),
  H2("8.1. Tiêu chí hoàn thành bản 1.0"),
  ...bullets([
    "4 người (có cả iPhone và Android) vào cùng phòng qua 1 link, chơi trọn ván 32 ô không lỗi.",
    "Số liệu giá đất, phí 1–4 tầng, khu nghỉ dưỡng, thuế, tù khớp 100% với bàn cờ thật.",
    "Voice chat nghe rõ cả 4 người; rớt mạng vào lại không mất ván.",
    "Đạt ≥ 40 FPS trên iPhone của các thành viên.",
  ]),
);

// 9. Phụ lục
children.push(
  H1("9. Phụ lục – Thuật ngữ"),
  T(["Thuật ngữ", "Giải thích"], [
    ["PWA", "Progressive Web App – web thêm ra màn hình chính, chạy full màn hình như app"],
    ["WebSocket / SignalR", "Thư viện realtime chính chủ của .NET (C#) giúp đồng bộ 2 chiều giữa điện thoại và server"],
    ["Docker", "Đóng gói server C# (.NET 8) thành container để deploy miễn phí lên Render"],
    ["WebRTC", "Công nghệ truyền âm thanh/video thời gian thực trên trình duyệt"],
    ["STUN / TURN", "Máy chủ hỗ trợ các thiết bị tìm và nối trực tiếp với nhau qua mạng"],
    ["Low-Poly", "Phong cách đồ họa 3D ít đa giác, đơn giản, nhẹ máy"],
    ["GLB", "Định dạng file mô hình 3D tối ưu cho web"],
    ["Server authoritative", "Server là trọng tài duy nhất, chống gian lận"],
    ["AFK", "Người chơi tạm vắng mặt, không thao tác trong lượt"],
  ]),
);

// ---------- document ----------
const doc = new Document({
  creator: "Cờ Tỷ Phú 3D",
  title: "Tài liệu thiết kế game Cờ Tỷ Phú 3D - Vì Một Việt Nam Thịnh Vượng",
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 34, bold: true, color: PRIMARY, font: FONT }, paragraph: { spacing: { before: 240, after: 200 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: PRIMARY, space: 4 } } } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 26, bold: true, color: "2E75B6", font: FONT }, paragraph: { spacing: { before: 260, after: 110 } } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 23, bold: true, color: "404040", font: FONT }, paragraph: { spacing: { before: 180, after: 90 } } },
    ],
  },
  numbering: {
    config: ["num", "num2"].map((reference) => ({
      reference,
      levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 500, hanging: 300 } } } }],
    })),
  },
  sections: [{
    properties: { page: { margin: { top: 1050, bottom: 1050, left: 1050, right: 1050 } } },
    headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
      children: [new TextRun({ text: "Cờ Tỷ Phú 3D – Vì Một Việt Nam Thịnh Vượng (32 ô)", size: 16, color: "808080", italics: true })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
      children: [new TextRun({ children: ["Trang ", PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES], size: 16, color: "808080" })] })] }) },
    children,
  }],
});

const out = path.resolve(__dirname, "..", "TaiLieu_Game_CoTyPhu_3D.docx");
Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(out, buf); console.log("OK:", out, buf.length, "bytes"); });
