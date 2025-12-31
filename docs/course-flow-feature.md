# Tài liệu tính năng: Course Flow (Luồng khóa học)

## 1. Tổng quan

**Course Flow** là một tính năng nâng cao cho phép quản trị viên và giáo viên thiết kế các quy trình học tập và đánh giá tùy chỉnh, được tự động kích hoạt tại các thời điểm quan trọng trong vòng đời của một khóa học.

Mục đích chính là tạo ra các yêu cầu linh hoạt cho học viên, chẳng hạn như:
-   **Yêu cầu đầu vào:** Buộc học viên phải hoàn thành một buổi tư vấn *trước khi* được phép đăng ký khóa học.
-   **Yêu cầu sau khóa học:** Đảm bảo học viên phải hoàn thành một bài đánh giá cuối cùng *sau khi* đã học hết các bài giảng để đủ điều kiện nhận chứng chỉ.
-   **Hành động sau chứng chỉ:** Hiển thị một thông báo (popup) đặc biệt, ví dụ như mời ứng tuyển việc làm, *sau khi* học viên đã nhận được chứng chỉ.

## 2. Các thành phần chính

Một Course Flow được cấu thành từ các "Nhóm Kích hoạt" (Trigger Groups). Mỗi nhóm bao gồm một Trigger và một hoặc nhiều Actions.

### Trigger (Kích hoạt)

Đây là sự kiện sẽ khởi động một chuỗi các hành động. Có ba loại trigger:

1.  **`before-enroll` (Trước khi đăng ký):**
    -   **Khi nào kích hoạt?** Khi học viên bấm nút "Yêu cầu để đăng ký" một khóa học có áp dụng Flow này.
    -   **Mục đích:** Thay vì ghi danh ngay lập tức, hệ thống sẽ chuyển hướng học viên đến để thực hiện các hành động được định nghĩa trong trigger này. Học viên chỉ được tự động ghi danh sau khi hoàn thành tất cả các hành động đó.

2.  **`after-learning` (Sau khi học xong):**
    -   **Khi nào kích hoạt?** Khi học viên đã hoàn thành 100% các bài học (modules) trong khóa.
    -   **Mục đích:** Dùng để xác định các yêu cầu cuối cùng mà học viên phải vượt qua để được xem là "hoàn thành" khóa học và đủ điều kiện nhận chứng chỉ.

3.  **`after-certification` (Sau khi nhận chứng chỉ):**
    -   **Khi nào kích hoạt?** Ngay sau khi học viên nhận được chứng chỉ cho khóa học.
    -   **Mục đích:** Dùng để thực hiện các hành động sau cùng, ví dụ như hiển thị một popup thông báo về các bước tiếp theo, cơ hội việc làm, hoặc khảo sát.

### Action (Hành động)

Đây là những nhiệm vụ cụ thể mà học viên phải hoàn thành sau khi một trigger được kích hoạt.

1.  **`book-appointment` (Đặt lịch hẹn):**
    -   **Chức năng:** Yêu cầu học viên phải đặt một lịch hẹn tư vấn và được giáo viên/admin đánh dấu là đã "hoàn thành" (`passed`).
    -   **Cấu hình:** Có thể đặt `appointmentTitle` để mô tả mục đích của buổi hẹn.

2.  **`popup-display` (Hiển thị Popup):**
    -   **Chức năng:** Hiển thị một cửa sổ thông báo (popup) đã được tạo sẵn trong hệ thống.
    -   **Cấu hình:** Cần chỉ định `popupId` của popup cần hiển thị.

3.  **`submit-work` (Nộp bài):**
    -   **Chức năng:** Yêu cầu học viên điền và nộp một form bài tập được thiết kế sẵn (Submission Template).
    -   **Cấu hình:** Cần chỉ định `submissionTemplateId` của mẫu bài nộp cần sử dụng.
