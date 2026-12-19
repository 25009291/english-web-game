# DESIGN_SYSTEM.md — Chibi Passport UI/UX & Visual Spec

> **Phong cách:** Modern Minimalist / EdTech thân thiện, tinh gọn, ưu tiên đọc rõ và thao tác nhanh trên cả Mobile lẫn Desktop.  
> **Chế độ màu:** Hỗ trợ đầy đủ **Light Mode** (mặc định theo hệ thống) và **Dark Mode** thông qua `data-theme="light" | "dark"`.

---

## 1. Nguyên tắc thiết kế (Design Principles)

1. **Rõ ràng trước, trang trí sau (Clarity First):** Người học cần đọc nhanh câu tiếng Anh, phân biệt rõ nút hành động chính, và xem giải thích tiếng Việt không bị rối mắt.
2. **Thân thiện cảm ứng (Touch-First, Desktop-Enhanced):** Mọi nút bấm, thẻ từ (`word chip`), và phương án trả lời có chiều cao tối thiểu **44px** (`48px` khuyến nghị trên mobile) để bấm bằng ngón cái không bị nhầm.
3. **Ấm áp & Có cảm xúc (Playful Warmth):** Nền tối giản sạch sẽ làm nổi bật nhân vật **Chibi SVG** và các con dấu hộ chiếu đầy màu sắc.
4. **Hiệu năng nhẹ cho GitHub Pages:** Không dùng thư viện CSS nặng hay ảnh PNG độ phân giải cao không cần thiết. Ưu tiên CSS Custom Properties, SVG inline và font hệ thống + 1 cặp Google Fonts gọn nhẹ (có fallback chuẩn).

---

## 2. Hệ thống Màu sắc (Color Tokens)

Tất cả màu sắc được quản lý qua CSS Custom Properties trong `css/tokens.css`, đảm bảo độ tương phản chữ tối thiểu **WCAG AA (≥ 4.5:1)**.

### 2.1. Light Mode (`:root`, `[data-theme="light"]`)
| Token | Giá trị Hex | Mục đích sử dụng |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F7F9FC` | Nền trang chính, dịu mắt khi học lâu |
| `--bg-surface` | `#FFFFFF` | Thẻ câu hỏi, modal, khung hội thoại, sổ tay |
| `--bg-surface-subtle` | `#EEF2F7` | Nền ô lựa chọn chưa chọn, khung chip từ |
| `--border-default` | `#DCE3EC` | Viền thẻ, đường phân cách |
| `--text-primary` | `#162032` | Văn bản tiếng Anh chính, tiêu đề |
| `--text-secondary` | `#4A5B73` | Dịch gợi ý tiếng Việt, ghi chú, phụ đề |
| `--text-muted` | `#74849B` | Nhãn phụ, metadata cấp độ |
| `--brand-primary` | `#2563EB` | Nút hành động chính (Xanh dương du lịch/hàng không) |
| `--brand-primary-hover` | `#1D4ED8` | Trạng thái hover nút chính |
| `--brand-accent` | `#F59E0B` | Xu du lịch (Coins), Sao hoàn thành, Streak |
| `--semantic-success` | `#16A34A` | Trả lời đúng, hoàn thành chặng |
| `--semantic-success-bg` | `#ECFDF3` | Nền hộp phản hồi đúng |
| `--semantic-error` | `#DC2626` | Trả lời sai, mất điểm Tự tin |
| `--semantic-error-bg` | `#FEF2F2` | Nền hộp phản hồi sai |
| `--semantic-info` | `#0284C7` | Gợi ý ngữ pháp, nút dịch song ngữ, đang nghe Voice |

### 2.2. Dark Mode (`[data-theme="dark"]`)
| Token | Giá trị Hex | Mục đích sử dụng |
| :--- | :--- | :--- |
| `--bg-canvas` | `#0F172A` | Nền tối xanh than dịu mắt |
| `--bg-surface` | `#1E293B` | Thẻ câu hỏi, modal, thanh điều hướng |
| `--bg-surface-subtle` | `#273449` | Nền chip từ, ô nhập liệu |
| `--border-default` | `#334155` | Viền thẻ rõ nét trong nền tối |
| `--text-primary` | `#F1F5F9` | Văn bản chính độ tương phản cao |
| `--text-secondary` | `#CBD5E1` | Dịch gợi ý, giải thích |
| `--text-muted` | `#94A3B8` | Nhãn phụ |
| `--brand-primary` | `#3B82F6` | Nút hành động chính sáng hơn cho nền tối |
| `--brand-primary-hover` | `#60A5FA` | Trạng thái hover |
| `--brand-accent` | `#FBBF24` | Xu, Sao, Streak |
| `--semantic-success` | `#22C55E` | Phản hồi đúng |
| `--semantic-success-bg` | `#052E16` | Nền phản hồi đúng |
| `--semantic-error` | `#F87171` | Phản hồi sai |
| `--semantic-error-bg` | `#450A0A` | Nền phản hồi sai |
| `--semantic-info` | `#38BDF8` | Thông tin, Voice active |

### 2.3. Màu sắc theo cấp độ CEFR (Level Badges)
- **A1 (Singapore):** `#10B981` (Xanh ngọc)
- **A2 (Sydney):** `#06B6D4` (Xanh biển)
- **B1 (London):** `#3B82F6` (Xanh dương)
- **B2 (New York):** `#8B5CF6` (Tím hiện đại)
- **C1 (Oxford):** `#EC4899` (Hồng đỏ học thuật)

---

## 3. Typography (Kiểu chữ hỗ trợ tốt Tiếng Việt & Tiếng Anh)

- **Font chính (UI & Nội dung):** `'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`  
  *(Hỗ trợ đầy đủ dấu tiếng Việt đẹp, dễ đọc trên cả Windows, macOS, Android, iOS).*
- **Font hiển thị (Tiêu đề thành phố / Hộ chiếu):** `'Plus Jakarta Sans'` trọng lượng `700–800`.
- **Font phiên âm / mã đồng bộ:** `ui-monospace, 'SFMono-Regular', Consolas, monospace`.

| Vai trò | Kích thước (Mobile / Desktop) | Line-height | Weight |
| :--- | :--- | :---: | :---: |
| Tiêu đề trang (`h1`) | `1.5rem` (24px) / `1.875rem` (30px) | `1.25` | `800` |
| Tiêu đề chặng (`h2`) | `1.25rem` (20px) / `1.5rem` (24px) | `1.3` | `700` |
| Câu thoại / Đề bài tiếng Anh | `1.0625rem` (17px) / `1.1875rem` (19px) | `1.5` | `600` |
| Nội dung đáp án & Giải thích | `0.9375rem` (15px) / `1rem` (16px) | `1.55` | `500 / 400` |
| Nhãn phụ / Badge / Phiên âm | `0.8125rem` (13px) | `1.4` | `500` |

---

## 4. Spacing, Bo góc & Bố cục Responsive

### 4.1. Thang khoảng cách & Bo góc
- **Spacing scale:** `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`.
- **Border Radius:**
  - Nút bấm & Input: `12px` (`--radius-md`)
  - Thẻ câu hỏi / Card: `16px` (`--radius-lg`)
  - Badge / Pill / Word Chip: `9999px` (`--radius-full`)
- **Đổ bóng nhẹ (Minimalist Elevation):**
  - Light mode: `0 2px 8px rgba(15, 23, 42, 0.06)`
  - Dark mode: `0 2px 10px rgba(0, 0, 0, 0.35)` + viền `1px solid var(--border-default)`.

### 4.2. Breakpoints & Cấu trúc khung nhìn
| Thiết bị | Breakpoint | Bố cục màn hình chơi (`StageView`) | Điều hướng chính |
| :--- | :--- | :--- | :--- |
| **Mobile** | `< 768px` | 1 cột dọc: Top HUD gọn → Khung cảnh Chibi + Lời thoại NPC (compact) → Khu vực trả lời → Thanh nút Nộp bài ghim cố định dưới cùng (`sticky bottom`). | **Bottom Navigation Bar** (4 tab: Bản đồ · Sổ tay · Tủ đồ · Cài đặt/Lưu) |
| **Tablet** | `768px – 1023px` | 1 cột rộng tối đa `720px` căn giữa, Chibi và NPC đứng 2 bên bong bóng thoại. | Top Header Navigation |
| **Desktop** | `≥ 1024px` | Khung tối đa `1040px` căn giữa. Trong màn chơi chia **2 cột**: Trái (`38%`) hiển thị Khung cảnh Thành phố + Nhân vật Chibi + NPC hội thoại; Phải (`62%`) hiển thị Câu hỏi, Tương tác & Giải thích. | Top Header Navigation + Phím tắt bàn phím (`1–4`, `Enter`, `R` để nghe lại) |

---

## 5. Hệ thống Nhân vật Chibi SVG Modular

Để giữ web game siêu nhẹ và sắc nét trên mọi màn hình, nhân vật Chibi được vẽ bằng **SVG nội tuyến (`viewBox="0 0 200 220"`)** chia theo từng lớp `<g>` độc lập trong `js/ui/chibiRenderer.js`:

1. `layer-bg-aura`: Vòng tròn nền nhẹ đổi màu theo thành phố đang đứng.
2. `layer-body`: Thân & tay chân Chibi (tỷ lệ đầu:thân khoảng `1 : 1.1`, nét bo tròn thân thiện).
3. `layer-outfit`: Trang phục thay đổi theo vật phẩm đang trang bị (`outfit_default`, `outfit_trench`, `outfit_blazer`...).
4. `layer-head`: Khuôn mặt, tóc cơ bản.
5. `layer-expression`: 6 biểu cảm động thay đổi theo trạng thái gameplay:
   - `neutral`: Mỉm cười nhẹ, sẵn sàng khám phá.
   - `thinking`: Mắt liếc lên + dấu `?` nhỏ (khi người chơi đang chọn/gõ).
   - `happy`: Mắt cong cười tươi + má hồng (trả lời đúng).
   - `proud`: Đeo ngôi sao lấp lánh (đạt Combo ≥ 3 hoặc qua chặng).
   - `surprised`: Mắt tròn, giọt mồ hôi nhỏ (trả lời sai, mất 1 Confidence).
   - `tired`: Mắt xoáy nhẹ (hết Confidence, cần nghỉ ngơi).
6. `layer-hat` & `layer-accessory`: Mũ, kính, ba lô, máy ảnh...

---

## 6. Quy chuẩn các Thành phần UI Chính (Component Specs)

### 6.1. Thanh trạng thái trên cùng (Top HUD)
- **Ngoài màn chơi:** Logo + Cấp độ Du khách · Số Xu Du lịch (🪙) · Chuỗi ngày (🔥) · Nút chuyển Light/Dark Mode (☀️/🌙).
- **Trong màn chơi:** Nút Thoát (←) · Thanh tiến độ câu hỏi (`3 / 8`) · Thanh Tự tin (`5/5` biểu tượng tim/tia năng lượng) · Huy hiệu Combo (`x1.5`).

### 6.2. Khung Hội thoại & Nút Dịch Song Ngữ
- Hiển thị tên & vai trò NPC (VD: *Immigration Officer — Changi Airport*) kèm câu tiếng Anh.
- Luôn có 2 nút nhỏ gọn góc thẻ:
  - 🔊 **Nghe** (nhấn để nghe `1.0x`, thêm nút 🐢 `0.75x` cho chế độ chậm).
  - 🌐 **Dịch gợi ý** (bấm để hiện/ẩn bản dịch tiếng Việt ngay bên dưới với chữ màu `--text-secondary`).

### 6.3. Khu vực tương tác cho 6 dạng bài
- **MCQ (`mcq`):** 4 nút lựa chọn rộng hết khung (`full-width`), đánh số phím tắt `1–4` trên Desktop; viền dày `2px` khi được chọn.
- **Cloze (`cloze`):** Ô nhập liệu nằm trực tiếp trong câu hoặc ngay dưới câu với font rõ `16px` (tránh auto-zoom trên iOS Safari!), kèm nút "Gợi ý 1 chữ cái".
- **Sentence Builder (`sentence_builder`):** Vùng thả câu ở trên + Khay chip từ ở dưới. Chạm chip để di chuyển lên/xuống tức thì (không bắt kéo-thả phức tạp trên điện thoại).
- **Error ID (`error_id`):** Câu được tách thành các cụm từ có gạch chân nét đứt có thể bấm trực tiếp để chọn cụm sai, hoặc 4 phương án chỉnh sửa.
- **Listening (`listening`):** Nút Phát lớn ở giữa + Sóng âm CSS nhẹ khi đang đọc + Nút tốc độ chậm `0.75x`.
- **Speaking (`speaking`):**
  - Nút Micro lớn tròn ở giữa (đổi màu xanh/đỏ kèm hiệu ứng vòng tròn nhịp thở khi đang thu âm).
  - Hiển thị trực tiếp dòng chữ hệ thống nghe được (*Live Transcript*).
  - **Nút Fallback luôn hiện rõ bên dưới:** `"Không tiện nói? Chuyển sang gõ phím / chọn đáp án"`.

### 6.4. Khung Phản hồi (Feedback Drawer / Panel)
- Sau khi bấm **Kiểm tra**, hiển thị hộp phản hồi rõ ràng:
  - Trạng thái Đúng/Sai + Đáp án chuẩn + Nút nghe lại đáp án chuẩn.
  - **Giải thích tiếng Việt (`explanationVi`)**: ngắn gọn 2–3 dòng, dễ hiểu.
  - **Từ vựng đã lưu vào Sổ tay:** hiển thị chip các cụm từ vừa thu thập được.
  - Nút **Tiếp tục** nổi bật (nhấn `Enter` trên PC để qua nhanh).

---

## 7. Chuyển động & Khả năng tiếp cận (Motion & Accessibility)

- **Micro-interactions nhẹ bằng CSS:**
  - Chibi nhún nhảy nhẹ khi trả lời đúng (`translateY`), lắc ngang nhẹ `200ms` khi trả lời sai.
  - Mọi animation tuân thủ `@media (prefers-reduced-motion: reduce)` để tắt chuyển động nếu thiết bị bật chế độ giảm chuyển động.
- **Accessibility:**
  - Hỗ trợ điều hướng bằng bàn phím (`Tab`, `Enter`, `Space`, phím `1–4`).
  - Nút chỉ có icon (🔊, 🌙, 🎤) bắt buộc có `aria-label` bằng tiếng Việt rõ ràng.
  - Thông báo đúng/sai dùng `aria-live="polite"`.
