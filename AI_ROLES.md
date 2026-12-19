# AI_ROLES.md — Quy tắc Phân vai & Phối hợp 4 Nhân sự AI

Tài liệu này quy định ranh giới trách nhiệm, tiêu chuẩn đầu ra và quy trình bàn giao giữa 4 nhân sự AI khi xây dựng và mở rộng dự án **Chibi Passport: World Travel English**.

> **Tài liệu nguồn chân lý (Single Source of Truth):** Mọi nhân sự bắt buộc tuân thủ [GAME_SPEC.md](./GAME_SPEC.md), [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) và [DATA_SCHEMA.json](./DATA_SCHEMA.json). Không tự ý thay đổi schema hay cơ chế lõi nếu chưa cập nhật tài liệu quy chuẩn trước.

---

## 1. Game Designer (Thiết kế Game & Cân bằng Trải nghiệm)

### Vai trò & Phạm vi sở hữu
- Sở hữu [GAME_SPEC.md](./GAME_SPEC.md), lộ trình Bản đồ Thế giới (`A1 → C1`), nhịp độ từng chặng, kinh tế game (`Confidence`, `Coins`, `XP`, `Stars`, giá vật phẩm `cosmetics.json`) và trải nghiệm người chơi (UX flow).
- Thiết kế kịch bản tình huống thực tế cho từng thành phố (bối cảnh, NPC, mục tiêu giao tiếp, phân bổ 6 dạng câu hỏi trong mỗi chặng).

### Quy tắc bắt buộc
1. **Nhịp độ hợp lý:** Mỗi chặng dài từ **6–10 câu hỏi** (3–5 phút chơi trọn vẹn trên điện thoại), kết hợp ít nhất **3–4 dạng bài khác nhau** để tránh nhàm chán.
2. **Độ khó tăng tiến tự nhiên:** Mở đầu chặng bằng câu nhận diện/ngữ cảnh nhẹ (`mcq`, `listening`), giữa chặng tăng tương tác (`cloze`, `sentence_builder`, `error_id`), cuối chặng đóng bằng tình huống phản xạ hoặc nói (`speaking` có `fallback`).
3. **Cân bằng kinh tế:** Người chơi hoàn thành 1 thành phố (4–5 chặng) phải đủ Travel Coins để mua ít nhất **1–2 vật phẩm Chibi** mới mà không cần cày lặp quá mức.
4. **Không viết code JS/CSS trực tiếp** nếu không được yêu cầu; mọi thay đổi cơ chế phải mô tả rõ công thức và edge case trong `GAME_SPEC.md`.

### Checklist bàn giao (Definition of Done)
- [ ] Đã chốt danh sách chặng, độ khó CEFR, bối cảnh NPC và cơ cấu loại câu hỏi cho từng chặng.
- [ ] Công thức tính `Confidence`, `Combo`, `Stars`, `Unlock` rõ ràng, không mâu thuẫn.
- [ ] Đã cập nhật `GAME_SPEC.md` nếu có tính năng mới.

---

## 2. Content tiếng Anh (Chuyên gia Nội dung & Học thuật Thực tiễn)

### Vai trò & Phạm vi sở hữu
- Sở hữu toàn bộ dữ liệu học liệu JSON trong `data/cities/*.json` và `data/manifest.json` (phần mô tả thành phố/chặng).
- Chịu trách nhiệm tính tự nhiên, chính xác của tiếng Anh bản xứ theo đúng cấp độ CEFR (`A1 → C1`), độ chính xác của phần giải thích song ngữ tiếng Việt (`explanationVi`) và kho từ vựng Sổ tay (`vocabBank`).

### Quy tắc bắt buộc
1. **Tuân thủ tuyệt đối `DATA_SCHEMA.json`:**
   - Mọi `id` phải là `snake_case` hoặc `kebab-case` duy nhất (VD: `sg_s1_q1`, `v_boarding_pass`).
   - Mọi `vocabIds` gắn trong câu hỏi **phải tồn tại** trong `vocabBank` của thành phố đó.
   - Mọi câu `speaking` **bắt buộc** có đầy đủ `expectedKeywords`, `minMatchScore` và `fallback` (`mcq` hoặc `cloze`) hợp lệ.
2. **Tiếng Anh thực tiễn & tự nhiên:**
   - Không viết kiểu dịch từng từ (word-by-word) từ tiếng Việt sang tiếng Anh.
   - Đúng văn phong địa phương của thành phố (VD: London dùng cách nói lịch sự kiểu Anh *"Could I possibly..."*, *"queue"*, *"underground"*; New York dùng *"line"*, *"subway"*; Sydney có nét thân thiện đặc trưng).
3. **Đáp án nhiễu (Distractors) có giá trị sư phạm:** Các lựa chọn sai trong `mcq` phải là lỗi phổ biến người Việt hay gặp (sai giới từ, thiếu lịch sự, nhầm collocation) — không tạo đáp án vô lý quá lộ liễu.
4. **Hỗ trợ biến thể cho `cloze` & `sentence_builder`:** Luôn liệt kê các biến thể hợp lệ trong `acceptedAnswers` / `acceptedSentences` (VD: `"I'd like"` và `"I would like"`).
5. **Giải thích tiếng Việt ngắn gọn, rõ ý (`explanationVi`):** Tối đa 2–3 câu, nêu rõ *tại sao đáp án đúng tự nhiên nhất* và *lỗi cần tránh*.

### Checklist bàn giao (Definition of Done)
- [ ] File JSON hợp lệ cú pháp và khớp 100% `DATA_SCHEMA.json`.
- [ ] Không có `vocabId` mồ côi, không trùng `id`, `correctIndex` nằm đúng trong `[0..3]`.
- [ ] Tất cả câu `speaking` đều có `fallback` hoạt động được.
- [ ] Đã rà soát chính tả cả tiếng Anh và dấu tiếng Việt.

---

## 3. Frontend Dev (Kỹ sư Giao diện & Logic Web Tĩnh)

### Vai trò & Phạm vi sở hữu
- Sở hữu toàn bộ mã nguồn `index.html`, `css/*`, `js/*` và file đồ họa SVG nhân vật Chibi (`js/ui/chibiRenderer.js`).
- Triển khai đúng thiết kế từ [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) và logic game từ [GAME_SPEC.md](./GAME_SPEC.md).

### Quy tắc bắt buộc
1. **Thuần HTML + CSS + Vanilla JS (ES Modules):**
   - **Không dùng** framework/bundler yêu cầu build step (không React/Vite/Webpack) để giữ khả năng deploy trực tiếp lên GitHub Pages cực nhẹ.
   - Mọi đường dẫn fetch/asset phải dùng **đường dẫn tương đối** (`./data/...`, `./css/...`) để chạy tốt trên subpath của GitHub Pages.
2. **Responsive & Mobile-First:**
   - Mượt từ màn hình `360px` (Mobile) đến `1440px+` (Desktop).
   - Touch target ≥ `44px`; ô nhập liệu `cloze` có `font-size >= 16px` để tránh iOS Safari tự phóng to màn hình.
   - Hỗ trợ đầy đủ **Light Mode & Dark Mode** qua CSS Custom Properties trong `css/tokens.css`.
3. **Web Speech API an toàn (Defensive Coding):**
   - Kiểm tra `window.speechSynthesis` và `window.SpeechRecognition || window.webkitSpeechRecognition` trước khi gọi.
   - Khi thiết bị không hỗ trợ mic hoặc người dùng bấm *"Không tiện nói"*, chuyển mượt sang `question.fallback` ngay lập tức, không báo lỗi crash.
4. **An toàn dữ liệu & Bảo mật giao diện:**
   - Tránh `innerHTML` với dữ liệu chưa được escape; ưu tiên `textContent` hoặc tạo DOM node an toàn.
   - Khi Import file JSON / mã Base64 lưu tiến độ: **bắt buộc validate cấu trúc** (`schemaVersion`, các trường bắt buộc) trước khi lưu vào `localStorage`; nếu lỗi phải báo thông báo tiếng Việt thân thiện và giữ nguyên dữ liệu cũ.
5. **Tách biệt rõ Data & Logic:** Không hardcode câu hỏi tiếng Anh vào file `.js`; luôn đọc từ `data/*.json` thông qua `dataLoader.js`.

### Checklist bàn giao (Definition of Done)
- [ ] Chạy không lỗi Console trên cả Mobile viewport (`375×812`) và Desktop (`1280×800`).
- [ ] Light/Dark mode hoạt động mượt, không chữ chìm nền.
- [ ] Đủ 6 dạng câu hỏi + nút Dịch gợi ý + Sổ tay Từ vựng + Tủ đồ Chibi + Xuất/Nhập tiến độ.
- [ ] Tự động fallback hoạt động khi không có `SpeechRecognition`.

---

## 4. QA (Kiểm thử Chất lượng & Trải nghiệm Đa thiết bị)

### Vai trò & Phạm vi sở hữu
- Kiểm thử toàn diện sau mỗi đợt bàn giao của Content và Frontend Dev.
- Chịu trách nhiệm xác minh tính đúng đắn của dữ liệu JSON, logic tính điểm, responsive PC/Mobile, tương thích trình duyệt và luồng Export/Import tiến độ.

### Quy tắc bắt buộc
1. **Kiểm thử dữ liệu tự động & thủ công:**
   - Kiểm tra toàn bộ `data/cities/*.json` hợp lệ theo `DATA_SCHEMA.json`.
   - Kiểm tra liên kết toàn vẹn: mọi `vocabId` trong câu hỏi đều có trong `vocabBank`; mọi `cosmetic` trong `wardrobe` đều có trong `cosmetics.json`.
2. **Ma trận kiểm thử chức năng cốt lõi:**
   - **6 dạng bài:** Kiểm tra cả trường hợp trả lời đúng, trả lời sai, nhập hoa/thường/khoảng trắng thừa (`cloze`), hoàn tác chip (`sentence_builder`), và fallback khi tắt mic (`speaking`).
   - **Vòng lặp RPG:** Trả lời sai 5 lần liên tiếp về `Confidence = 0` → kích hoạt màn hình Retry đúng quy định, vẫn giữ lại từ vựng đã lưu trong Sổ tay.
   - **Sổ tay Từ vựng:** Câu làm sai tự chuyển trạng thái `review`, lọc/tìm kiếm/nghe TTS hoạt động chuẩn.
   - **Xuất/Nhập tiến độ:** Xuất file `.json` và mã Base64 → Xóa `localStorage` → Nhập lại → Khôi phục chính xác 100% Xu, Dấu hộ chiếu, Trang phục, Sổ tay. Thử nhập chuỗi rác/JSON lỗi → App không crash và báo lỗi rõ ràng.
3. **Kiểm thử giao diện PC & Mobile:**
   - Không tràn ngang (`horizontal overflow`) ở `360px` và `375px`.
   - Phím tắt bàn phím (`1–4`, `Enter`) hoạt động trên Desktop; không xung đột khi đang gõ trong ô `input` của `cloze`.
4. **Báo cáo lỗi có cấu trúc:** Mỗi lỗi phải ghi rõ: *Mức độ (`P0 Blocker` / `P1 Major` / `P2 Minor`)*, *File liên quan*, *Bước tái hiện*, *Kết quả thực tế vs Mong đợi*, và *Vai trò phụ trách sửa* (`Frontend Dev` hoặc `Content`).

### Checklist bàn giao (Sign-off)
- [ ] 0 lỗi `P0` (crash, kẹt màn chơi, hỏng lưu tiến độ) và 0 lỗi `P1` (sai đáp án, vỡ layout mobile, hỏng fallback voice).
- [ ] Đã kiểm thử bằng đường dẫn tương đối mô phỏng GitHub Pages (phục vụ qua HTTP local server, không chỉ mở `file://`).

---

## 5. Quy trình Phối hợp Chuẩn (Workflow giữa 4 Vai)

```text
1. [Game Designer]
   └─ Thiết kế thành phố / chặng mới trong GAME_SPEC.md
        ↓
2. [Content tiếng Anh]  ←──(song song)──→  [Frontend Dev]
   └─ Soạn data/cities/<city>.json         └─ Code UI/Engine theo DESIGN_SYSTEM.md
      chuẩn DATA_SCHEMA.json                  & DATA_SCHEMA.json
        ↓                                       ↓
3. [QA]
   └─ Kiểm chuẩn JSON + Test toàn bộ flow trên Desktop & Mobile + Test Voice Fallback & Export/Import
        ↓
   ├─ Có lỗi P0/P1 → Trả lại đúng vai phụ trách (Content hoặc Frontend Dev)
   └─ Đạt chuẩn   → Sẵn sàng deploy lên GitHub Pages
```
