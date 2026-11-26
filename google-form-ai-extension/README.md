# Google Form AI Auto-Filler & Profile Agent (v2.0)

Tiện ích mở rộng trình duyệt (Chrome / Edge / Brave — Manifest V3) giúp **tự động trích xuất câu hỏi trên Google Forms và ánh xạ chính xác thông tin cá nhân (`user_profile`)** bằng AI (Gemini / OpenAI / Groq) kết hợp bộ nhận diện ngữ nghĩa Offline dự phòng.

---

## ✨ Tính năng nổi bật

1. **Ánh xạ thông minh theo đúng 5 quy tắc chuẩn**:
   - Đọc hiểu ngữ nghĩa tiếng Việt, tiếng Anh và từ viết tắt (`MSSV`, `SĐT`, `CCCD`, `DOB`, `GPA`, `Địa chỉ thường trú`...).
   - Xử lý chuẩn xác mọi loại trường của Google Forms:
     - `text` / `textarea`: Tách đúng định dạng câu hỏi (VD: hỏi *"Năm sinh"* chỉ điền `"2003"`, hỏi *"Họ và tên đệm"* tự tách họ đệm, hỏi *"Tên"* tự tách tên gọi).
     - `radio` & `dropdown` (`div[role="listbox"]` của Google Forms): Luôn khớp chính xác 1 lựa chọn nằm trong `options`.
     - `checkbox`: Trả về mảng các lựa chọn khớp chính xác trong `options` (đã khắc phục triệt để lỗi click lặp làm bật/tắt ngược hộp kiểm).
     - `date` (`YYYY-MM-DD`) & `time` (`HH:mm`): Tương thích cả ô nhập hiện đại lẫn ô tách rời Ngày/Tháng/Năm, Giờ/Phút.
   - **Không tự bịa đặt (Zero Hallucination)**: Trường không có thông tin trong `user_profile` sẽ trả về `null` và để trống kèm nhãn báo rõ để bạn tự kiểm tra.
2. **Kết hợp AI trực tiếp & Offline Semantic**:
   - Hỗ trợ **Google Gemini API** (`gemini-2.5-flash`), **OpenAI** (`gpt-4o-mini`), **Groq** (`llama-3.3-70b-versatile`) chạy trực tiếp từ trình duyệt — không cần dựng Backend Server.
   - Có sẵn **Bộ lọc ngữ nghĩa Offline** hoạt động ngay lập tức kể cả khi chưa nhập API Key hoặc mất mạng.
3. **Quản lý đa hồ sơ (`Multi-Profile`) + JSON mở rộng**:
   - Form nhập nhanh các trường phổ biến ngay trên Popup hoặc trang Quản lý đầy đủ (`options.html`).
   - Hỗ trợ thêm văn bản tự do và cấu trúc JSON mở rộng tùy ý (VD: `{"Cỡ áo": "L", "Biển số xe": "..."}`), xuất/nhập file `.json`.
4. **Chế độ khảo sát nhanh + Tự động chuyển trang & Auto-Submit**:
   - Điền nhanh các câu đánh giá khảo sát còn trống (`4-5★ Tích cực`, `Ngẫu nhiên đa dạng`, `Luân phiên`).
   - Tùy chọn tự động bấm **"Tiếp"** trên Google Form nhiều trang và tự động bấm **"Gửi"** (tự động dừng an toàn nếu phát hiện câu bắt buộc còn thiếu thông tin, kèm nút **Hủy** trong 1.5s trước khi gửi).

---

## 🚀 Hướng dẫn cài đặt lên Chrome / Edge

1. Mở trình duyệt và truy cập `chrome://extensions/` (hoặc `edge://extensions/`).
2. Bật công tắc **Chế độ dành cho nhà phát triển (Developer mode)** ở góc trên bên phải.
3. Nhấn nút **Tải tiện ích đã giải nén (Load unpacked)**.
4. Chọn thư mục **`google-form-ai-extension`**.
5. *(Tùy chọn để test file HTML nội bộ)*: Bấm **Chi tiết (Details)** của tiện ích -> bật **Cho phép truy cập vào các URL của tệp (Allow access to file URLs)** để thử nghiệm trực tiếp trên file `test-google-form.html`.

---

## 🛠️ Hướng dẫn sử dụng nhanh

1. Bấm biểu tượng **Google Form AI Filler** trên thanh công cụ -> chọn **⚙️ Mở rộng** (hoặc tab **👤 Hồ sơ nhanh**) để nhập thông tin cá nhân của bạn (có nút **✨ Điền dữ liệu mẫu** để thử nhanh).
2. *(Khuyên dùng)* Vào tab **🧠 Cấu hình AI**, dán **Gemini API Key** (lấy miễn phí tại Google AI Studio) và bấm **💾 Lưu cấu hình**. Nếu chưa có API Key, tiện ích vẫn tự động điền các trường chuẩn bằng bộ lọc Offline.
3. Mở bất kỳ trang **Google Form** nào:
   - Nhấn nút **✨ Điền Tự Động Theo Hồ Sơ (AI)** ngay trên bảng nổi góc phải dưới màn hình (HUD) hoặc trong Popup.
   - Kiểm tra các câu được đánh dấu màu xanh (đã điền) và các câu để trống (`null`), sau đó bấm **Gửi** (hoặc bật sẵn công tắc **🚀 Tự động bấm "Gửi"**).
