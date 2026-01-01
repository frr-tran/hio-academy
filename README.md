



# HioAcademy

HioAcademy là một nền tảng học tập trực tuyến được xây dựng bằng Next.js, Firebase và Tailwind CSS.

## Các tính năng chính

- Đăng nhập bằng Email/Mật khẩu
- Chọn vai trò khi đăng ký (quản trị viên, giáo viên, người dùng)
- Bảng điều khiển dành riêng cho từng vai trò
- Quản lý khóa học cho quản trị viên và giáo viên
- Ghi danh và theo dõi tiến độ khóa học cho người dùng
- Tìm kiếm người dùng do AI hỗ trợ cho quản trị viên

## Bắt đầu

1. **Cài đặt các gói phụ thuộc:**
   ```bash
   npm install
   ```

2. **Thiết lập biến môi trường:**
   Tạo một tệp `.env.local` và thêm các khóa API Firebase của bạn.

3. **Chạy máy chủ phát triển:**
   ```bash
   npm run dev
   ```

Mở [http://localhost:3000](http://localhost:3000) trong trình duyệt của bạn để xem ứng dụng.

## Kiểm tra lỗi và Đảm bảo chất lượng

Trước khi xuất bản ứng dụng của bạn, bạn nên thực hiện một vài bước kiểm tra để đảm bảo chất lượng:

1.  **Kiểm tra lỗi mã và cú pháp (Linting):**
    Chạy lệnh sau để kiểm tra các vấn đề về kiểu mã và các lỗi tiềm ẩn.
    ```bash
    npm run lint
    ```

2.  **Kiểm tra lỗi kiểu dữ liệu (Type Checking):**
    Chạy lệnh sau để đảm bảo mã của bạn không có lỗi liên quan đến TypeScript.
    ```bash
    npm run typecheck
    ```

3.  **Kiểm tra trên trình duyệt:**
    Mở công cụ dành cho nhà phát triển trong trình duyệt của bạn (thường là F12) và theo dõi tab "Console" để tìm bất kỳ lỗi nào trong khi bạn sử dụng ứng dụng.
