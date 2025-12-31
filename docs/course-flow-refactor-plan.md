# Kế hoạch Tái cấu trúc Tính năng: Course Flow (Luồng Khóa học)

## 1. Phân tích vấn đề của kiến trúc cũ

Kiến trúc hiện tại gặp phải một số vấn đề nghiêm trọng:

1.  **Logic phân tán:** Logic kiểm tra và cập nhật trạng thái bị nằm rải rác ở nhiều Cloud Function khác nhau (ví dụ: `updateAppointmentCallStatus`), dẫn đến khó theo dõi, phức tạp và dễ gây ra lỗi đồng bộ (race condition).
2.  **Ghi đè dữ liệu:** Việc cập nhật trạng thái một hành động có thể vô tình ghi đè và làm mất thông tin của các hành động khác trong cùng một luồng.
3.  **Khó mở rộng:** Việc thêm một loại hành động mới (ví dụ: "Nộp bài tập") sẽ rất phức tạp vì phải sửa đổi logic ở nhiều nơi.

## 2. Brainstorm Kiến trúc mới: "Nguồn sự thật" tập trung

Để giải quyết các vấn đề trên, chúng ta sẽ triển khai một kiến trúc mới dựa trên nguyên tắc tập trung hóa logic và dữ liệu.

### 2.1. Nguồn sự thật duy nhất: Tài liệu `flowSubmissions`

-   **Vị trí:** `courses/{courseId}/flowSubmissions/{userId}`.
-   **Cấu trúc:** Tài liệu này sẽ là một bản sao đầy đủ của cấu trúc `triggerGroups` từ `courseFlows` gốc. Ngay khi người dùng bắt đầu hành động đầu tiên, tài liệu này sẽ được tạo ra. Mỗi `action` bên trong sẽ được bổ sung các trường trạng thái để theo dõi tiến độ.

    **Ví dụ cấu trúc:**
    ```json
    // courses/{courseId}/flowSubmissions/{userId}
    {
        "userId": "...",
        "courseId": "...",
        "flowId": "...",
        "triggerGroups": [
            {
                "triggerType": "before-enroll",
                "actions": [
                    { "type": "book-appointment", "config": { ... }, "status": "passed", "updatedAt": "..." }
                ]
            },
            {
                "triggerType": "after-learning",
                "actions": [
                    { "type": "popup-display", "config": { ... }, "status": "not-started", "updatedAt": null }
                ]
            }
        ]
    }
    ```
-   **Ưu điểm:**
    -   Tất cả trạng thái của một người dùng cho một khóa học được gói gọn trong **một tài liệu duy nhất**.
    -   Giao diện người dùng có thể dễ dàng đọc tài liệu này để hiển thị toàn bộ lộ trình và tiến độ của người dùng.
    -   Logic kiểm tra điều kiện trở nên đơn giản và đáng tin cậy.

### 2.2. Luồng Logic tập trung: Một Cloud Function điều phối duy nhất

Chúng ta sẽ tạo một hàm trung tâm, có thể gọi lại (`callable function`) tên là `_checkFlowStatusAndProceed`. Đây sẽ là hàm điều phối chính cho toàn bộ logic của Course Flow.

-   **Chức năng của `_checkFlowStatusAndProceed(userId, courseId)`:**
    1.  **Sử dụng Transaction:** Toàn bộ hàm sẽ được bọc trong một **Firestore Transaction** để đảm bảo tính toàn vẹn dữ liệu, chống lại mọi race condition.
    2.  **Khởi tạo `flowSubmission` (nếu cần):** Bên trong transaction, hàm sẽ kiểm tra xem tài liệu `flowSubmissions` đã tồn tại chưa. Nếu chưa, nó sẽ tạo mới bằng cách sao chép cấu trúc từ `courseFlows` gốc.
    3.  **Kiểm tra trạng thái thực tế:** Duyệt qua từng `action` trong tài liệu `flowSubmissions`. Đối với mỗi hành động chưa hoàn thành, nó sẽ kiểm tra "nguồn sự thật" của hành động đó (ví dụ: đọc tài liệu `appointments/{appointmentId}`).
    4.  **Cập nhật trạng thái trong bộ nhớ:** Nếu trạng thái thực tế đã thay đổi, nó sẽ cập nhật trường `status` của `action` tương ứng.
    5.  **Kiểm tra điều kiện Trigger Group:** Sau khi cập nhật, nó sẽ kiểm tra xem tất cả các `action` trong một `triggerGroup` (ví dụ: `before-enroll`) đã hoàn thành chưa.
    6.  **Thực hiện hành động hệ thống và trả về kết quả:**
        -   **`before-enroll`:**
            -   Nếu **chưa hoàn thành**, nó sẽ xác định hành động tiếp theo và trả về `{ status: 'pending', nextAction: {...} }`.
            -   Nếu **đã hoàn thành**, nó sẽ tự động **ghi danh** người dùng vào khóa học và trả về `{ status: 'enrolled' }`.
        -   **`after-learning`:**
             -   Nếu **chưa hoàn thành**, nó sẽ trả về `{ status: 'pending', nextAction: {...} }`.
             -   Nếu **đã hoàn thành**, nó sẽ trả về `{ status: 'completed' }` để frontend cho phép người dùng nhận chứng chỉ.
    7.  **Ghi dữ liệu:** Cuối cùng, transaction sẽ ghi lại (commit) tài liệu `flowSubmission` đã được cập nhật trở lại Firestore.

### 2.3. Sửa đổi các hàm hiện có

-   **`updateAppointmentCallStatus`:** Khi một cuộc hẹn được đánh dấu là `passed`, nó sẽ gọi `_checkFlowStatusAndProceed`.

### 3. Tóm tắt lợi ích

-   **Rõ ràng và tập trung:** Một tài liệu duy nhất là nguồn sự thật, một hàm duy nhất xử lý logic.
-   **An toàn dữ liệu:** Loại bỏ lỗi ghi đè và race condition.
-   **Dễ bảo trì và mở rộng:** Việc thêm loại hành động mới trở nên đơn giản hơn.
-   **Hiệu quả:** Client không cần xử lý logic phức tạp, chỉ cần gọi và chờ kết quả.

## 4. Các Cập nhật cần thiết ở Giao diện người dùng (Frontend)

1.  **Nút "Đăng ký" / "Xem yêu cầu":** Khi người dùng nhấp vào, component sẽ **luôn gọi đến hàm điều phối `_checkFlowStatusAndProceed`**. Frontend sẽ dựa vào `nextAction` để **tự động điều hướng** người dùng đến trang phù hợp.
2.  **Trang chi tiết Khóa học:** Hiển thị khu vực đặc biệt khi người dùng học xong 100% nhưng còn yêu cầu `after-learning`.
3.  **Trang nhận Chứng chỉ:** Kích hoạt trigger `after-certification`.
4.  **Trang Đặt lịch hẹn:** Sau khi hoàn thành, gọi `_checkFlowStatusAndProceed` và điều hướng tự động dựa trên kết quả trả về.
5.  **Trang quản lý lịch hẹn (Admin/Teacher):** Khi đánh dấu `passed`, gọi `updateAppointmentCallStatus`, và hàm này sẽ tiếp tục gọi `_checkFlowStatusAndProceed`.
