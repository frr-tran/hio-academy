# Tài liệu Firebase Cloud Functions

Tài liệu này cung cấp một cái nhìn tổng quan chi tiết về các Cloud Functions được triển khai cho ứng dụng HioAcademy.

## `sendNotificationOnCreate`

Hàm này là trung tâm của hệ thống thông báo đẩy (push notification) của ứng dụng.

- **Trigger (Kích hoạt):** Được kích hoạt mỗi khi một tài liệu mới được tạo trong bộ sưu tập `notifications` ở cấp cao nhất của Firestore.
- **Mục đích:** Xử lý, bản địa hóa và gửi một thông báo đẩy đến người dùng mục tiêu thông qua Firebase Cloud Messaging (FCM), sau đó di chuyển bản ghi thông báo vào bộ sưu tập con của người dùng để lưu trữ.

### Luồng hoạt động chi tiết

1.  **Lắng nghe sự kiện:** Hàm lắng nghe sự kiện `onDocumentCreated` trên đường dẫn `notifications/{notificationId}`.
2.  **Lấy dữ liệu:** Khi một tài liệu mới được tạo, hàm sẽ lấy dữ liệu của tài liệu đó. Dữ liệu này chứa thông tin như `userId` (người nhận), `titleKey`, `messageKey` (các khóa để dịch thuật), `messageParams` (các biến cho nội dung), và `link` (URL để mở khi nhấp vào thông báo).
3.  **Di chuyển tài liệu:** Ngay lập tức, hàm sẽ sao chép tài liệu thông báo này vào bộ sưu tập con `notifications` của người dùng tương ứng (tại đường dẫn `users/{userId}/notifications`). Sau đó, nó sẽ xóa tài liệu gốc khỏi bộ sưu tập `notifications` ở cấp cao nhất. Cơ chế này hoạt động như một hàng đợi (queue) để xử lý thông báo.
4.  **Bản địa hóa (Localization):**
    - Hàm gọi `getUserLanguage(userId)` để truy vấn Firestore và lấy ngôn ngữ ưa thích của người dùng ('vi' hoặc 'en').
    - Sau đó, nó sử dụng hàm `localize()` để dịch `titleKey` và `messageKey` thành văn bản có thể đọc được bằng ngôn ngữ của người dùng, điền vào các biến từ `messageParams`.
5.  **Lấy Token FCM:** Hàm truy vấn bộ sưu tập `fcmTokens` để tìm tất cả các token đăng ký FCM hợp lệ thuộc về `userId` đã cho.
6.  **Gửi thông báo:**
    - Nó tạo một payload (gói tin) cho FCM, chứa tiêu đề và nội dung đã được dịch.
    - Sử dụng `admin.messaging().sendEachForMulticast()` để gửi thông báo đến tất cả các thiết bị đã đăng ký của người dùng.
7.  **Dọn dẹp Token không hợp lệ:** Sau khi gửi, hàm sẽ kiểm tra phản hồi từ FCM. Nếu bất kỳ token nào được báo cáo là không hợp lệ (ví dụ: người dùng đã gỡ cài đặt ứng dụng), hàm sẽ tự động xóa các token đó khỏi bộ sưu tập `fcmTokens` để tránh gửi đến chúng trong tương lai.

### Hàm phụ trợ

- **`getUserLanguage(userId: string): Promise<string>`**
  - **Mục đích:** Lấy cài đặt ngôn ngữ của người dùng từ hồ sơ của họ trong Firestore (`/users/{userId}`).
  - **Trả về:** Trả về mã ngôn ngữ (`'vi'` hoặc `'en'`). Mặc định là `'vi'` nếu không tìm thấy cài đặt.

- **`localize(key: string, params: Record<string, string>, lang: string): string`**
  - **Mục đích:** Dịch một khóa (key) cho trước thành một chuỗi văn bản hoàn chỉnh dựa trên ngôn ngữ được cung cấp.
  - **Hoạt động:** Nó tìm bản dịch tương ứng với `key` trong đối tượng `translations`, sau đó thay thế bất kỳ biến giữ chỗ nào (ví dụ: `{userName}`) bằng các giá trị từ đối tượng `params`.
