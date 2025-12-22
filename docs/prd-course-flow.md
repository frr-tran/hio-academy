# PRD: Tính năng Luồng học tập (Course Flow)

- **Ngày tạo:** 2024-12-22
- **Tác giả:** HioAcademy AI Assistant
- **Trạng thái:** Dự thảo

## 1. Giới thiệu & Vấn đề

### 1.1. Bối cảnh
Nền tảng HioAcademy hiện tại cung cấp một luồng học tập tuyến tính: người dùng đăng ký, học các bài học, hoàn thành bài kiểm tra (nếu có), và nhận chứng chỉ. Mặc dù hiệu quả, mô hình này chưa đủ linh hoạt để đáp ứng các yêu cầu đào tạo chuyên sâu, nơi cần sàng lọc và đánh giá học viên qua nhiều giai đoạn với các hình thức khác nhau (ví dụ: kiểm tra tư duy, kỹ năng thực hành, phỏng vấn).

### 1.2. Vấn đề cần giải quyết
Giảng viên và quản trị viên thiếu công cụ để xây dựng các hành trình học tập tùy chỉnh, có điều kiện. Họ không thể yêu cầu học viên hoàn thành các bài kiểm tra đầu vào trước khi đăng ký, hoặc thực hiện các bài tập thực hành (như nộp video, phỏng vấn) sau khi học xong để đủ điều kiện nhận chứng chỉ. Điều này làm giảm giá trị của chứng chỉ và hạn chế khả năng sàng lọc những học viên thực sự chất lượng.

## 2. Mục tiêu

1.  **Trao quyền cho Giảng viên:** Cung cấp công cụ để thiết kế và quản lý các luồng học tập (course flows) linh hoạt, đa dạng hóa các hình thức kiểm tra và đánh giá.
2.  **Nâng cao Chất lượng & Giá trị Chứng chỉ:** Đảm bảo học viên không chỉ hoàn thành khóa học mà còn đáp ứng các tiêu chuẩn về tư duy, kỹ năng và bản lĩnh cần thiết cho công việc thực tế.
3.  **Cải thiện Trải nghiệm Học viên:** Cung cấp một lộ trình rõ ràng, minh bạch cho học viên về các yêu cầu cần hoàn thành để đạt được mục tiêu khóa học, ngay cả với các quy trình phức tạp.

## 3. Phạm vi & Tính năng

### 3.1. Tổng quan
Tính năng "Course Flow" cho phép giảng viên định nghĩa một chuỗi các hành động bắt buộc mà học viên phải hoàn thành tại ba giai đoạn chính: **Trước khi đăng ký**, **Trong khi học**, và **Sau khi học xong**.

---

### 3.2. Tính năng chi tiết

#### **Feature 1: Cấu hình Course Flow (Dành cho Admin/Giảng viên)**

1.  **Giao diện Cấu hình:**
    *   Trong trang tạo/sửa khóa học, thêm một tab mới tên là **"Luồng Học Tập" (Course Flow)**.
    *   Trong tab này, có một nút `Switch` để **Bật/Tắt** luồng học tập tùy chỉnh. Khi tắt, khóa học sẽ hoạt động theo quy trình mặc định.
    *   Giao diện được chia thành 3 khu vực rõ ràng:
        1.  **Trước khi Đăng ký (Before Enroll)**
        2.  **Trong khi Học (During Learning)** - *Ghi chú: Có thể triển khai ở giai đoạn sau để đơn giản hóa.*
        3.  **Sau khi Học xong (After Learning)**

2.  **Thư viện Hành động (Action Library):**
    *   Giảng viên có thể thêm các "Hành động" từ một danh sách có sẵn vào mỗi khu vực.
    *   Các hành động ban đầu bao gồm:
        *   `quiz`: Yêu cầu làm một bài kiểm tra (cần chỉ định ID của bài quiz).
        *   `approval`: Yêu cầu chờ sự phê duyệt thủ công từ giảng viên.
        *   `videoSubmission`: Yêu cầu nộp một video. Giảng viên cần nhập mô tả yêu cầu cho video (ví dụ: "Quay video 1 lần dài 3-5 phút, không cắt ghép, giới thiệu về...").
        *   `interview`: Yêu cầu tham gia phỏng vấn. Giảng viên cần nhập mô tả hướng dẫn (ví dụ: "Đặt lịch phỏng vấn với bộ phận QA qua email...").

#### **Feature 2: Trải nghiệm của Học viên**

1.  **Luồng "Trước khi Đăng ký":**
    *   Trên trang chi tiết khóa học, nút "Đăng ký" được thay bằng nút "Bắt đầu Yêu cầu đầu vào".
    *   Học viên được dẫn đến một trang riêng liệt kê các bước cần hoàn thành (ví dụ: làm bài quiz, sau đó chờ duyệt).
    *   Trạng thái của họ được hiển thị rõ ràng (ví dụ: "Đã hoàn thành bài kiểm tra, đang chờ duyệt").
    *   Sau khi được duyệt, họ sẽ tự động được ghi danh và nhận thông báo.

2.  **Luồng "Sau khi Học xong":**
    *   Sau khi hoàn thành bài học cuối cùng và bài kiểm tra trắc nghiệm cuối khóa, học viên được chuyển đến một trang "Các bước cuối cùng để nhận chứng chỉ" thay vì trang chứng chỉ.
    *   Trang này liệt kê các hành động còn lại (ví dụ: "Nộp video thực hành", "Hoàn thành phỏng vấn").
    *   Mỗi bước có trạng thái rõ ràng (`Chưa thực hiện`, `Đang chờ duyệt`, `Đã đạt`).
    *   Chỉ khi tất cả các bước được đánh dấu là `Đã đạt`, nút "Nhận chứng chỉ" mới được kích hoạt.

#### **Feature 3: Quản lý & Duyệt Flow (Dành cho Admin/Giảng viên)**

1.  **Giao diện Quản lý:**
    *   Trong trang "Phân tích" (Analytics) của mỗi khóa học, thêm một tab mới tên là **"Quản lý Luồng học tập"**.
    *   Tab này hiển thị một bảng danh sách tất cả các học viên đang tham gia vào luồng tùy chỉnh, cùng với trạng thái hiện tại của họ (ví dụ: "Chờ duyệt video", "Đã duyệt video, chờ phỏng vấn").

2.  **Chức năng Duyệt:**
    *   Giảng viên có thể nhấp vào một học viên để xem chi tiết.
    *   Nếu là bước nộp video, giao diện sẽ hiển thị trình phát video và các nút "Chấp thuận" / "Từ chối".
    *   Giảng viên có thể cập nhật trạng thái cho từng bước (ví dụ: `approved`, `rejected`, `passed`, `failed`).
    *   (Tùy chọn nâng cao) Có thể thêm một ô để nhập phản hồi cho học viên. Học viên sẽ nhận được thông báo về kết quả và phản hồi.

## 4. Yêu cầu Kỹ thuật & Dữ liệu

### 4.1. Cấu trúc dữ liệu Firestore

1.  **Collection `courses`:**
    *   Thêm một trường `courseFlow` (object) vào mỗi document khóa học.
        ```json
        "courseFlow": {
          "isEnabled": true,
          "beforeEnroll": [
            { "type": "quiz", "quizId": "...", "description": "..." }
          ],
          "afterLearning": [
            { "type": "videoSubmission", "prompt": "..." },
            { "type": "interview", "description": "..." }
          ]
        }
        ```

2.  **Collection `users` (Sub-collection):**
    *   Tạo một collection mới: `/users/{userId}/flowProgress` để theo dõi trạng thái.
    *   Mỗi document trong này sẽ có ID là `{courseId}`.
        ```json
        // Document: /users/{userId}/flowProgress/{courseId}
        {
          "courseId": "...",
          "userId": "...",
          "currentStage": "afterLearning",
          "steps": {
            "entryQuiz": { "status": "passed", "score": 90 },
            "enrollmentApproval": { "status": "approved", "reviewedBy": "..." },
            "videoSubmission": { "status": "pending", "videoUrl": "...", "submittedAt": "..." },
            "interview": { "status": "pending" }
          },
          "updatedAt": "..."
        }
        ```

### 4.2. Bảo mật (Firestore Rules)
*   Cần cập nhật `firestore.rules` để:
    *   Chỉ cho phép chủ sở hữu khóa học (giảng viên/admin) ghi vào trường `courseFlow`.
    *   Chỉ cho phép người dùng ghi vào document `flowProgress` của chính họ (ví dụ: khi nộp video).
    *   Chỉ cho phép giảng viên/admin cập nhật trạng thái (`status`) trong document `flowProgress` của học viên.

## 5. Kế hoạch Triển khai (Gợi ý)

1.  **Giai đoạn 1 (MVP):**
    *   Triển khai cấu trúc dữ liệu cơ bản.
    *   Xây dựng luồng **`afterLearning`** trước tiên, vì nó giải quyết trực tiếp yêu cầu về quy trình sàng lọc 3 lớp.
    *   Tạo giao diện quản lý và duyệt ở mức tối thiểu cho Giảng viên.
    *   Tạo giao diện nộp bài và theo dõi trạng thái cho học viên.
2.  **Giai đoạn 2:**
    *   Hoàn thiện luồng `beforeEnroll`.
    *   Cải thiện giao diện xây dựng `Course Flow` cho giảng viên (ví dụ: kéo-thả).
3.  **Giai đoạn 3 (Nâng cao):**
    *   Triển khai luồng `duringLearning`.
    *   Tích hợp hệ thống thông báo để cập nhật trạng thái cho học viên.
