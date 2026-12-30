# Video Pipeline (TikTok 9:16 Animated Stories)

Hệ thống tự động tạo video hoạt hình ngắn (~2–3 phút, tỉ lệ **9:16** cho TikTok) bằng **Tiếng Việt**, có **phụ đề động**, **chuyển động mức B** (2D talking/nhún nói theo lời thoại + chuyển động camera) và **2 cổng duyệt thủ công** (Duyệt Ý tưởng/Kịch bản → Duyệt Hình ảnh Nhân vật → Tạo Video).

## 1. Cài đặt

1. Copy `.env.example` thành `.env` và điền API key:
   - `GEMINI_API_KEY`: Dùng cho viết kịch bản (`gemini-2.5-flash`) và tạo ảnh (`imagen-3.0-generate-002`).
   - `TTS_PROVIDER`: Mặc định `edge` (miễn phí 100%, giọng tiếng Việt `vi-VN-HoaiMyNeural`) hoặc đổi sang `elevenlabs` (cần `ELEVENLABS_API_KEY`) để có giọng truyền cảm nhất.
2. (Tùy chọn) Thêm nhạc nền (`.mp3`) vào `assets/bgm/` (tên theo mood: `warm.mp3`, `happy.mp3`, `funny.mp3`...) và hiệu ứng âm thanh vào `assets/sfx/` (`pop.mp3`, `whoosh.mp3`, `ding.mp3`...).

## 2. Quy trình chạy (Human-in-the-loop)

1. **Bước 1 — Tạo ý tưởng & kịch bản (Gate 1):**
   ```bash
   npm run pipeline:script -- <projectId> "<Chủ đề video>"
   ```
   Đọc `projects/<projectId>/script.md`. Khi đồng ý, đặt `"approved": true` trong `projects/<projectId>/script.json`.

2. **Bước 2 — Tạo hình ảnh nhân vật & phân cảnh (Gate 2):**
   ```bash
   npm run pipeline:visuals -- <projectId>
   ```
   Kiểm tra ảnh trong `projects/<projectId>/characters/` và `scenes/`. Khi đồng ý, đặt `"approved": true` trong `projects/<projectId>/visuals.json`.

3. **Bước 3 — Tạo giọng đọc & Timeline:**
   ```bash
   npm run pipeline:audio -- <projectId>
   ```

4. **Bước 4 — Render Video MP4 (1080×1920):**
   ```bash
   npm run pipeline:render -- <projectId>
   ```
   Video hoàn chỉnh sẽ nằm tại `projects/<projectId>/output.mp4`.

---

## 3. Chạy Telegram Bot Agent (Điều khiển từ iPad / Điện thoại)

1. Mở Telegram trên iPad, tìm `@BotFather` → gõ `/newbot` để lấy `TELEGRAM_BOT_TOKEN`.
2. Điền vào `.env`:
   - `TELEGRAM_BOT_TOKEN=...`
   - `GEMINI_API_KEY=...`
   - `ALLOWED_TELEGRAM_IDS=<Telegram user ID của bạn>` *(khuyên dùng để chỉ mình bạn gọi được bot)*
3. **Chạy trên máy hiện tại:**
   ```bash
   npm run bot:start
   ```
4. **Hoặc chạy 24/7 trên Cloud VPS bằng Docker:**
   ```bash
   docker compose up -d --build
   ```
   Sau đó chỉ cần mở Telegram trên iPad, nhắn chủ đề câu chuyện → bấm duyệt **Gate 1** → xem ảnh & bấm duyệt **Gate 2** → nhận thẳng file `.mp4` về iPad!
