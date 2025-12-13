# Tài liệu Tính năng Ứng dụng HioAcademy

Tài liệu này cung cấp một cái nhìn tổng quan chi tiết về các tính năng chính đã được xây dựng cho nền tảng HioAcademy.

## 1. Hệ thống Xác thực & Quản lý Người dùng

Hệ thống này là nền tảng cho việc quản lý quyền truy cập và cá nhân hóa trải nghiệm người dùng trong ứng dụng.

### Các tính năng chính

- **Đăng ký & Đăng nhập đa dạng**:
  - Người dùng có thể tạo tài khoản và đăng nhập bằng địa chỉ email và mật khẩu.
  - Hỗ trợ đăng nhập nhanh chóng và tiện lợi thông qua tài khoản Google, giúp giảm thiểu rào cản khi tham gia.

- **Phân quyền theo Vai trò**:
  - Hệ thống định nghĩa 3 vai trò người dùng cốt lõi:
    - **Người dùng (user)**: Học viên, có quyền truy cập các khóa học, theo dõi tiến độ và tham gia thảo luận.
    - **Giáo viên (teacher)**: Có quyền tạo và quản lý các khóa học do mình tạo ra.
    - **Quản trị viên (admin)**: Có quyền truy cập và quản lý toàn bộ hệ thống, bao gồm quản lý người dùng, tất cả các khóa học, và các cài đặt khác.
  - Giao diện và các chức năng hiển thị được tự động điều chỉnh dựa trên vai trò của người dùng đã đăng nhập, đảm bảo người dùng chỉ thấy các công cụ phù hợp với quyền hạn của mình.

- **Quy trình Onboarding (Giới thiệu ban đầu)**:
  - Sau khi đăng ký, người dùng có vai trò "user" sẽ được chuyển đến một trang giới thiệu.
  - Tại đây, họ sẽ cung cấp các thông tin cơ bản như độ tuổi, số năm kinh nghiệm và ngành nghề.
  - Dữ liệu này được sử dụng để cá nhân hóa các gợi ý về khóa học và lộ trình học tập, giúp người dùng tìm thấy nội dung phù hợp nhất với mình.

- **Quản lý Hồ sơ cá nhân**:
  - Mỗi người dùng có một trang hồ sơ cá nhân.
  - Tại đây, họ có thể xem lại thông tin tài khoản (tên, email), vai trò và thay đổi ngôn ngữ hiển thị của toàn bộ ứng dụng (Tiếng Việt/Tiếng Anh).
  - Quản trị viên có thêm quyền thay đổi vai trò của người dùng khác trực tiếp từ trang hồ sơ.
