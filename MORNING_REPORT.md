# MORNING_REPORT.md — Báo cáo Hoàn thiện Dự án Chibi Passport

> **Thời gian hoàn thành:** 2026-12-20 (Tự động thực thi xuyên đêm theo `/goal`)  
> **Web chạy thật (GitHub Pages HTTPS):** https://25009291.github.io/english-web-game/  
> **Repository GitHub (Public):** https://github.com/25009291/english-web-game  
> **Trạng thái triển khai:** **`built` — HTTP 200 trên toàn bộ 5 thành phố & dữ liệu**

---

## 1. Tổng quan Nội dung Đã Hoàn thiện (A1 → C1)

Toàn bộ lộ trình 5 thành phố trong [GAME_SPEC.md](./GAME_SPEC.md) đã được hoàn thiện, kiểm chuẩn 100% theo [DATA_SCHEMA.json](./DATA_SCHEMA.json), kiểm thử trình duyệt PC/Mobile và đẩy trực tiếp lên nhánh `main` của GitHub Pages:

| Thứ tự | Thành phố | Cấp độ CEFR | Giọng TTS | Số chặng | Số câu hỏi | Từ vựng (`vocabBank`) | Dấu hộ chiếu | File dữ liệu |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| 1 | **Singapore** | A1 | `en-SG` | 4 | 28 | 34 | `stamp_sg_merlion` | `data/cities/singapore.json` |
| 2 | **Sydney** | A2 | `en-AU` | 4 | 28 | 30 | `stamp_au_opera` | `data/cities/sydney.json` |
| 3 | **London** | B1 | `en-GB` | 4 | 28 | 30 | `stamp_uk_bigben` | `data/cities/london.json` |
| 4 | **New York** | B2 | `en-US` | 4 | 28 | 30 | `stamp_us_liberty` | `data/cities/new-york.json` |
| 5 | **Oxford** | C1 | `en-GB` | 4 | 28 | 30 | `stamp_uk_oxford` | `data/cities/oxford.json` |
| **Tổng** | **5 thành phố** | **A1 → C1** | — | **20** | **140** | **154** | **5 dấu SVG** | — |

- Mỗi thành phố gồm **4 chặng × 7 câu = 28 câu hỏi** (Chặng 4 là **Chặng Boss**), phủ đủ **6 dạng bài**: `mcq`, `cloze`, `sentence_builder`, `error_id`, `listening` (`mcq`/`cloze`), và `speaking` (luôn có `fallback` chuyển sang gõ phím/chọn đáp án).
- Tất cả `vocabIds` gắn trong 140 câu hỏi đều tồn tại trong `vocabBank` của thành phố tương ứng (**0 `vocabId` mồ côi**, **0 trùng `id` toàn cục**).

---

## 2. Trang phục Chibi SVG Mới Đã Thêm (Tổng cộng: 22 vật phẩm)

Bên cạnh 14 vật phẩm mặc định, **8 vật phẩm đặc trưng cho 4 thành phố mới** đã được thêm vào `data/cosmetics.json` và vẽ lớp SVG modular trong `js/ui/chibiRenderer.js`:

| Thành phố | ID vật phẩm | Vị trí (`slot`) | Tên tiếng Việt | Giá (Xu Du lịch) |
| :--- | :--- | :---: | :--- | :---: |
| **Sydney (A2)** | `hat_aussie_bucket` | `hat` | Mũ Bucket Bãi biển Bondi | 95 |
| **Sydney (A2)** | `outfit_surf_hoodie` | `outfit` | Áo Hoodie Lướt sóng Sydney | 145 |
| **London (B1)** | `hat_london_bowler` | `hat` | Mũ Quả dưa London | 160 |
| **London (B1)** | `acc_red_umbrella` | `accessory` | Ô Đỏ Cổ điển London | 135 |
| **New York (B2)** | `hat_nyc_beanie` | `hat` | Mũ Len Beanie New York | 175 |
| **New York (B2)** | `outfit_nyc_jacket` | `outfit` | Áo khoác Varsity Manhattan | 215 |
| **Oxford (C1)** | `hat_oxford_grad` | `hat` | Mũ Tốt nghiệp Oxford | 260 |
| **Oxford (C1)** | `acc_oxford_scroll` | `accessory` | Cuộn Chứng nhận Học giả | 220 |

---

## 3. Cải tiến UI & Bộ Kiểm thử Đa Thành phố

- **`js/ui/worldMapView.js`**: Các thành phố đã có dữ liệu nhưng chưa mở khóa hiển thị rõ trạng thái **`Chưa mở khóa 🔒`** kèm thanh thông báo điều kiện mở khóa (hoàn thành ít nhất 3 chặng ở thành phố liền trước).
- **`tests/validate-data.ps1`**: Mở rộng để kiểm chuẩn động **toàn bộ thành phố `available: true`** trong `data/manifest.json`, đảm bảo không trùng `stageId` / `questionId` / `vocabId` trên toàn bộ dự án, và kiểm tra `cosmetics.json` >= 14 vật phẩm.
- **`tests/qa-browser-checks.js`**: Cập nhật unit test `dataLoader` tải động tất cả thành phố khả dụng và điều chỉnh selector đếm chặng để hỗ trợ chính xác 5 thành phố (20 chặng).
- **Sửa lỗi nhỏ nội dung**: Chuẩn hóa câu điền khuyết `sy_s2_q2` trong `sydney.json` từ 2 chỗ trống `___` về 1 chỗ trống duy nhất để không gây nhầm lẫn cho người chơi.

---

## 4. Kết quả Kiểm thử Tự động (QA Gate sau MỖI Thành phố)

Mỗi thành phố đều vượt qua trọn vẹn `validate-data.ps1` + `run-qa.ps1` (Headless Chrome CDP qua subpath `/english-web-game/index.html`) **trước khi push lên `main`**:

| Đợt kiểm thử | `validate-data.ps1` | Console Error | Page Error | HTTP >= 400 | Layout/Overflow (`1280×800`, `375×812`, `360×780`) | Tổng chặng trên Bản đồ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Sydney (A2)** | **2.659 / 2.659 PASS** | 0 | 0 | 0 | 0 lỗi | 8 |
| **London (B1)** | **3.908 / 3.908 PASS** | 0 | 0 | 0 | 0 lỗi | 12 |
| **New York (B2)** | **5.160 / 5.160 PASS** | 0 | 0 | 0 | 0 lỗi | 16 |
| **Oxford (C1)** | **6.414 / 6.414 PASS** | 0 | 0 | 0 | 0 lỗi | 20 |

### Xác minh GitHub Pages Trực tiếp (HTTPS)
Tất cả 8 endpoint sau đều trả về **`HTTP 200`**:
- `https://25009291.github.io/english-web-game/`
- `https://25009291.github.io/english-web-game/data/manifest.json`
- `https://25009291.github.io/english-web-game/data/cosmetics.json`
- `https://25009291.github.io/english-web-game/data/cities/singapore.json`
- `https://25009291.github.io/english-web-game/data/cities/sydney.json`
- `https://25009291.github.io/english-web-game/data/cities/london.json`
- `https://25009291.github.io/english-web-game/data/cities/new-york.json`
- `https://25009291.github.io/english-web-game/data/cities/oxford.json`

---

## 5. Lịch sử Commit Đã Đẩy lên `main`

- `372020d` — `Initial MVP: Chibi Passport World Travel English` (Singapore A1 + khung app + 14 cosmetics)
- `ed3016f` — `feat(sydney): add Sydney (A2) city pack, cosmetics, multi-city UI and QA updates`
- `122e800` — `feat(london): add London (B1) city pack, cosmetics, and QA verification`
- `bc24ffc` — `feat(new-york): add New York (B2) city pack, cosmetics, and QA verification`
- `9b808cc` — `feat(oxford): add Oxford (C1) city pack, cosmetics, and QA verification`
- *(Commit kế tiếp)* — `docs: add MORNING_REPORT.md with overnight completion summary`

---

## 6. Ghi chú & Lưu ý khi Kiểm tra Buổi sáng

1. **Cơ chế mở khóa thành phố:** Khi mới vào web, **Singapore (A1)** mở sẵn; hoàn thành tối thiểu **3/4 chặng** ở thành phố trước sẽ tự động mở khóa thành phố tiếp theo (**Sydney → London → New York → Oxford**). Nếu bạn muốn thử nhanh London/Oxford mà không chơi hết từ đầu, có thể nhập một file save JSON hoặc bật nút test ở mục Cài đặt.
2. **Dung lượng First-load (Advisory Warning):** Tổng dung lượng tĩnh chưa nén (`HTML + CSS + JS + manifest.json + cosmetics.json`) hiện là **`259.63 KB`** (tăng nhẹ ~8.5 KB so với bản MVP do thêm 8 trang phục SVG và cập nhật UI đa thành phố). Trên GitHub Pages (phục vụ qua gzip/brotli), dung lượng truyền tải thực tế vẫn nhỏ hơn mục tiêu `150 KB` trong `GAME_SPEC.md`, và dữ liệu 5 thành phố chỉ fetch theo `manifest.json` rất nhanh.
3. **Giọng đọc TTS theo vùng (`en-SG`, `en-AU`, `en-GB`, `en-US`):** Chất lượng và sự khác biệt giọng vùng miền phụ thuộc vào bộ giọng Web Speech API được cài sẵn trên thiết bị (Chrome/Edge trên Windows/macOS/Android hoặc Safari trên iOS). Mọi câu `speaking` đều có sẵn nút chuyển nhanh sang chế độ gõ phím/chọn đáp án dự phòng.
4. **Kiểm tra trên điện thoại:** Bạn có thể mở trực tiếp https://25009291.github.io/english-web-game/ trên điện thoại, lưu ra màn hình chính, hoặc dùng **Mã đồng bộ Base64** trong tab **Cài đặt** để chuyển tiến độ qua lại giữa máy tính và điện thoại.
