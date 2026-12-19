# GAME_SPEC.md — Chibi Passport: World Travel English

> **Phiên bản:** 1.0.0  
> **Nền tảng mục tiêu:** Web Responsive (Desktop & Mobile), Static Hosting trên **GitHub Pages**  
> **Công nghệ cốt lõi:** Thuần HTML5 + CSS3 + Vanilla JavaScript (ES Modules), không cần bước build.

---

## 1. Tổng quan sản phẩm (Product Vision)

**Chibi Passport** là một web game nhập vai du lịch nhẹ nhàng kết hợp học tiếng Anh giao tiếp thực tiễn theo cấp độ tăng dần (**CEFR A1 → C1**). Người chơi hóa thân thành một nhân vật **Chibi** tự tùy biến, du hành qua nhiều thành phố quốc tế và trực tiếp sử dụng tiếng Anh để giải quyết các tình huống thực tế (làm thủ tục sân bay, nhận phòng khách sạn, gọi món, mua sắm, xử lý sự cố y tế/mất đồ, giao lưu và dự hội thảo quốc tế).

### Giá trị cốt lõi
1. **Thực chiến & Ngữ cảnh hóa:** Mọi câu hỏi đều gắn với hội thoại/tình huống du lịch thật thay vì bài tập rời rạc.
2. **Đa kỹ năng trong 1 trải nghiệm nhẹ:** Nghe (TTS), Nói (Speech Recognition có fallback), Đọc, Sắp xếp câu, Điền từ, Sửa lỗi.
3. **Động lực chơi kiểu RPG du lịch:** Có thanh **Tự tin (Confidence)**, **Xu du lịch (Travel Coins)**, **Dấu Hộ chiếu (Passport Stamps)**, **Tủ đồ Chibi** và **Sổ tay Từ vựng (Phrasebook)** cá nhân.
4. **Siêu nhẹ & Miễn phí vận hành:** Không backend, không cần tài khoản đăng nhập, lưu bằng `localStorage` và hỗ trợ **Xuất/Nhập tiến độ** (file `.json` hoặc mã Base64) giữa máy tính và điện thoại.

---

## 2. Core Game Loop (Vòng lặp chơi chính)

```text
[Bản đồ Thế giới] 
   ↓ Chọn Thành phố đã mở khóa
[Bản đồ Tình huống trong Thành phố]
   ↓ Chọn Chặng (Stage) gồm 6–10 thử thách liên tiếp
[Màn chơi Tình huống (Gameplay)]
   ├─ Nhân vật Chibi & NPC hội thoại (có nút nghe TTS + bật/tắt dịch gợi ý tiếng Việt)
   ├─ Thực hiện Task (MCQ / Cloze / Sentence Builder / Error ID / Listening / Speaking)
   ├─ Đúng → +XP, +Travel Coins, +Combo, Chibi vui mừng, tự động lưu từ khóa vào Sổ tay
   └─ Sai  → -1 Confidence, hiện giải thích song ngữ chi tiết, đánh dấu "Cần ôn" trong Sổ tay
        ├─ Nếu Confidence > 0 → Tiếp tục thử thách tiếp theo
        └─ Nếu Confidence = 0 → Màn hình "Nghỉ lấy sức" (Retry chặng; vẫn giữ từ vựng đã thu thập)
   ↓ Hoàn thành toàn bộ câu hỏi của chặng
[Tổng kết Chặng]
   ├─ Nhận Sao (1–3★ dựa trên % chính xác & Confidence còn lại)
   ├─ Đóng dấu Hộ chiếu (Passport Stamp) khi hoàn thành thành phố
   └─ Dùng Travel Coins mua trang phục/phụ kiện Chibi hoặc ôn tập trong Sổ tay Từ vựng
```

---

## 3. Lộ trình Bản đồ Thế giới & Cấp độ (World Map Progression)

Bản đồ kết hợp **Thành phố quốc tế** và **Chuỗi tình huống thực tế theo độ khó tăng dần từ A1 → C1**. Người chơi mở khóa thành phố tiếp theo khi hoàn thành tối thiểu 80% số chặng (hoặc vượt qua Chặng Boss Tổng kết) của thành phố trước.

| Chặng | Thành phố | Cấp độ CEFR | Giọng TTS ưu tiên | Chủ đề tình huống thực tế (4–5 chặng / thành phố) |
| :--- | :--- | :---: | :--- | :--- |
| **1** | **Singapore** | **A1** | `en-US` / `en-GB` | 1. Nhập cảnh & Sân bay Changi · 2. Hỏi đường tàu MRT · 3. Check-in khách sạn · 4. Gọi món ở Hawker Centre |
| **2** | **Sydney** | **A2** | `en-AU` | 1. Mua SIM & Vé xe buýt · 2. Đặt tour tham quan · 3. Mua sắm & Hỏi size/giá · 4. Trò chuyện làm quen tại hostel |
| **3** | **London** | **B1** | `en-GB` | 1. Đặt bàn & Yêu cầu dị ứng thực phẩm · 2. Đổi trả hàng hóa · 3. Tìm đồ thất lạc ở nhà ga · 4. Giao tiếp lịch sự kiểu Anh (Polite Requests) |
| **4** | **New York** | **B2** | `en-US` | 1. Xử lý sự cố chuyến bay bị hủy · 2. Khám bệnh & Mua thuốc tại hiệu thuốc · 3. Thương lượng dịch vụ/khiếu nại khách sạn · 4. Networking tại sự kiện quốc tế |
| **5** | **Oxford / Global Summit** | **C1** | `en-GB` / `en-US` | 1. Thuyết trình & Hỏi đáp học thuật/công việc · 2. Tranh luận & Nêu quan điểm lịch sự · 3. Hiểu ẩn ý & Idioms thực tế · 4. Phỏng vấn/Họp đối tác quốc tế |

> **Ghi chú mở rộng:** Kiến trúc dữ liệu cho phép thêm thành phố mới chỉ bằng cách thêm 1 file JSON trong `data/cities/` và đăng ký vào `data/manifest.json` mà không cần sửa code lõi.

---

## 4. Cơ chế RPG Du lịch & Sổ tay Từ vựng

### 4.1. Chỉ số nhân vật (Player Stats)
- **Tự tin / Năng lượng (`confidence`):** Tối đa **5 tim/điểm** mỗi chặng. Trả lời sai mất 1 điểm. Nếu về 0, người chơi phải chơi lại chặng đó (có nút "Thử lại ngay" hoặc "Ôn từ vựng trước").
- **Xu Du lịch (`coins`):**
  - Trả lời đúng: `+10` đến `+25` xu (tùy độ khó & chuỗi Combo `x1.2`, `x1.5`, `x2.0`).
  - Hoàn thành chặng lần đầu: thưởng `+50` xu (+ bonus theo số Sao đạt được).
  - Ôn tập Sổ tay từ vựng: thưởng `+5` xu mỗi thẻ ôn đúng (giới hạn nhận xu ôn tập/ngày để tránh cày vô hạn).
- **Kinh nghiệm (`xp`) & Cấp độ Du khách (`travelerLevel`):** Tăng cấp từ *Novice Backpacker* → *Frequent Flyer* → *Global Explorer* → *Fluent Diplomat*.
- **Chuỗi ngày học (`dailyStreak`):** Tính theo ngày cục bộ (`YYYY-MM-DD`) khi người chơi hoàn thành ít nhất 1 chặng hoặc 1 phiên ôn tập.

### 4.2. Hộ chiếu & Tủ đồ Chibi (Passport & Wardrobe)
- **Hộ chiếu (`passportStamps`):** Mỗi thành phố có 1 con dấu SVG đặc trưng (VD: Merlion Singapore, Nhà hát Opera Sydney, Tháp Big Ben London, Tượng Nữ thần Tự do New York, Thư viện Oxford).
- **Tủ đồ Chibi (`wardrobe`):** Người chơi dùng Travel Coins để mua và trang bị các lớp SVG cho Chibi:
  - `hat` (mũ lưỡi trai, mũ nồi, tai nghe, mũ tốt nghiệp…)
  - `outfit` (áo thun du lịch, áo khoác trench coat, vest công tác…)
  - `accessory` (ba lô, máy ảnh, kính râm, tách cà phê…)
- **Biểu cảm động:** Nhân vật Chibi tự đổi biểu cảm (`neutral`, `happy`, `thinking`, `surprised`, `proud`, `tired`) theo trạng thái câu trả lời.

### 4.3. Sổ tay Từ vựng & Mẫu câu (Travel Phrasebook)
- **Tự động thu thập:** Mỗi câu hỏi có gắn danh sách `vocabIds` hoặc `vocabItems`. Sau khi người chơi hoàn thành câu hỏi, từ/cụm từ/mẫu câu đó tự động xuất hiện trong Sổ tay.
- **Trạng thái nắm vững (Mastery):**
  - `new`: Mới gặp.
  - `review`: Làm sai ở câu hỏi chứa từ này (ưu tiên đưa lên đầu danh sách ôn tập).
  - `mastered`: Đã trả lời đúng ≥ 3 lần hoặc vượt qua mini-quiz ôn tập.
- **Tính năng trong Sổ tay:**
  - Tìm kiếm theo từ tiếng Anh / nghĩa tiếng Việt.
  - Lọc theo Thành phố, Cấp độ (`A1–C1`), Trạng thái (`Cần ôn`, `Đã thuộc`).
  - Nút nghe phát âm **TTS** cho từng từ và câu ví dụ.
  - Chế độ **Ôn nhanh (Quick Flashcard Review)**: Lật thẻ & tự đánh giá hoặc chọn nghĩa nhanh.

---

## 5. Hệ thống 6 dạng câu hỏi & Tính năng Voice

Mỗi chặng phối hợp đa dạng 6 dạng bài tập được định nghĩa chặt trong `DATA_SCHEMA.json`:

| Mã loại (`type`) | Tên dạng bài | Mô tả trải nghiệm PC & Mobile |
| :--- | :--- | :--- |
| `mcq` | **Trắc nghiệm tình huống** | Chọn 1 trong 4 đáp án phù hợp nhất với ngữ cảnh hội thoại (từ vựng, phản xạ giao tiếp, collocation, paraphrase). |
| `cloze` | **Điền từ vào ngữ cảnh** | Gõ từ/cụm từ còn thiếu vào chỗ trống trong câu hội thoại (tự chuẩn hóa hoa/thường, khoảng trắng, chấp nhận nhiều đáp án đúng `acceptedAnswers`, có nút gợi ý chữ cái đầu). |
| `sentence_builder` | **Xây dựng câu** | Chạm/click các thẻ từ (`tokens`) để ghép thành câu tiếng Anh hoàn chỉnh; hỗ trợ hoàn tác dễ dàng trên màn hình cảm ứng. |
| `error_id` | **Tìm lỗi / Chọn câu tự nhiên** | Chọn phân đoạn sai trong câu hoặc chọn cách diễn đạt tự nhiên/lịch sự hơn trong giao tiếp bản xứ, kèm giải thích lý do. |
| `listening` | **Nghe hiểu tình huống** | Phát âm câu/đoạn hội thoại bằng **Web Speech API (`speechSynthesis`)** với 2 tốc độ (`1.0x` chuẩn và `0.75x` chậm), kèm nút hiện bản ghi (Transcript) sau khi trả lời. |
| `speaking` | **Thực hành nói (Voice)** | Người chơi đọc to câu phản hồi bằng **Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`)**. Hệ thống chuẩn hóa văn bản & chấm tỷ lệ khớp từ khóa (`minMatchScore`, mặc định 75%). |

### Quy tắc bắt buộc cho Tính năng Voice & Fallback
1. **Không bao giờ chặn tiến trình người chơi:** Mọi câu hỏi `speaking` **luôn hiển thị sẵn nút chuyển chế độ** *"Không tiện nói? Chuyển sang gõ phím / chọn đáp án"* ngay trên màn hình.
2. **Tự động phát hiện khả năng thiết bị:** Nếu trình duyệt không hỗ trợ `SpeechRecognition` (VD: Firefox, một số trình duyệt nhúng trên iOS/Android) hoặc người dùng từ chối quyền Micro, UI tự động thông báo nhẹ nhàng bằng tiếng Việt và kích hoạt ngay `fallback` (dạng `cloze` hoặc `mcq` đi kèm trong chính object câu hỏi đó).
3. **Tôn trọng trải nghiệm người dùng:** Không tự động phát tiếng khi chưa có tương tác người dùng; luôn có nút tắt/bật âm thanh hiệu ứng và tốc độ đọc TTS.

---

## 6. Song ngữ Việt – Anh thông minh

- **Giao diện (UI Labels, Nút bấm, Hướng dẫn):** 100% tiếng Việt rõ ràng, thân thiện.
- **Nội dung tình huống & Câu hỏi:** Tiếng Anh tự nhiên theo đúng cấp độ CEFR.
- **Nút Dịch gợi ý (`Toggle Translation`):** Có mặt trong phần lời thoại NPC/đề bài để người chơi chủ động bật xem nghĩa tiếng Việt khi cần (không hiển thị sẵn ngay từ đầu để rèn phản xạ đọc/nghe tiếng Anh).
- **Phần Giải thích đáp án (`explanationVi`):** Luôn hiển thị bằng tiếng Việt ngay sau khi nộp bài (cả khi đúng lẫn khi sai), chỉ rõ *tại sao đúng*, *tại sao các lựa chọn khác chưa tự nhiên*, và *mẹo giao tiếp thực tế*.

---

## 7. Kiến trúc kỹ thuật & Lưu trữ cho GitHub Pages

### 7.1. Cấu trúc thư mục đề xuất
```text
english-web-game/
├── index.html                  # Entry point duy nhất (SPA nhẹ)
├── GAME_SPEC.md                # Đặc tả sản phẩm (file này)
├── DESIGN_SYSTEM.md            # Quy chuẩn UI/UX & Chibi SVG
├── DATA_SCHEMA.json            # JSON Schema kiểm chuẩn dữ liệu
├── AI_ROLES.md                 # Phân vai & quy chuẩn 4 nhân sự AI
├── css/
│   ├── tokens.css              # Biến màu Light/Dark, typography, spacing
│   ├── base.css                # Reset, layout chung, accessibility
│   ├── components.css          # Card, Button, Modal, Progress bar, Chips
│   └── game.css                # Màn hình Bản đồ, Chibi Stage, Sổ tay
├── js/
│   ├── main.js                 # Khởi tạo app & điều hướng view
│   ├── state/
│   │   ├── store.js            # Quản lý state reactive nhẹ
│   │   └── storage.js          # localStorage + Export/Import JSON & Base64
│   ├── services/
│   │   ├── dataLoader.js       # Fetch & cache lazy-load JSON thành phố
│   │   ├── speechService.js    # Wrapper Web Speech API (TTS + STT + Fallback)
│   │   └── soundFx.js          # Web Audio API synth siêu nhẹ (không cần file mp3)
│   ├── engine/
│   │   ├── gameEngine.js       # Logic tính điểm, Confidence, Combo, Stars, Unlock
│   │   └── evaluator.js        # Chấm điểm 6 dạng bài (fuzzy match cho cloze/speaking)
│   └── ui/
│       ├── chibiRenderer.js    # Render nhân vật Chibi SVG theo trang phục & biểu cảm
│       ├── worldMapView.js     # Màn hình Bản đồ Thế giới & Thành phố
│       ├── stageView.js        # Màn hình chơi 6 dạng câu hỏi
│       ├── phrasebookView.js   # Màn hình Sổ tay Từ vựng & Flashcard
│       └── wardrobeView.js     # Màn hình Tủ đồ Chibi & Hộ chiếu
└── data/
    ├── manifest.json           # Danh sách thành phố, metadata & tủ đồ mặc định
    ├── cosmetics.json          # Danh mục trang phục & phụ kiện Chibi
    └── cities/
        ├── singapore.json      # Dữ liệu A1
        ├── sydney.json         # Dữ liệu A2
        ├── london.json         # Dữ liệu B1
        ├── new-york.json       # Dữ liệu B2
        └── oxford.json         # Dữ liệu C1
```

### 7.2. Lưu trữ & Đồng bộ tiến độ (Persistence & Portability)
- **Lưu tự động:** Lưu vào `localStorage` dưới key `chibi_passport_save_v1` sau mỗi câu hỏi/thay đổi trang phục.
- **Xuất tiến độ (Export):**
  1. Tải về file `chibi-passport-save-YYYY-MM-DD.json`.
  2. Hoặc tạo **Mã đồng bộ (Sync Code)** dạng Base64 gọn nhẹ có nút "Sao chép" để gửi qua Zalo/Telegram/Email sang điện thoại hoặc máy tính khác.
- **Nhập tiến độ (Import):**
  1. Tải lên file `.json` hoặc dán Mã đồng bộ Base64.
  2. Hệ thống **kiểm tra tính hợp lệ (validate schema & `schemaVersion`)** trước khi ghi đè; hiển thị bản xem trước (Level, Số xu, Số dấu hộ chiếu) để người chơi xác nhận.

### 7.3. Yêu cầu hiệu năng & Tương thích
- **Tổng dung lượng tải lần đầu (First Load):** `< 150 KB` (HTML + CSS + JS + `manifest.json` + Chibi SVG).
- **Đường dẫn tương đối (`./data/...`):** Bắt buộc dùng đường dẫn tương đối để hoạt động chính xác trên GitHub Pages dạng subpath (`https://<user>.github.io/<repo>/`).
- **Tương thích trình duyệt:** Chrome, Edge, Safari (iOS & macOS), Firefox — hoạt động mượt từ màn hình `360px` (điện thoại nhỏ) đến `1440px+` (màn hình máy tính).
