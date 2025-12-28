# Tài liệu tính năng: Course Flow (Luồng khóa học)

## 1. Tổng quan

**Course Flow** là một tính năng nâng cao cho phép quản trị viên và giáo viên thiết kế các quy trình học tập và đánh giá tùy chỉnh, được tự động kích hoạt tại các thời điểm quan trọng trong vòng đời của một khóa học.

Mục đích chính là tạo ra các yêu cầu linh hoạt cho học viên, chẳng hạn như:
-   **Yêu cầu đầu vào:** Buộc học viên phải hoàn thành một bài kiểm tra hoặc một buổi tư vấn *trước khi* được phép đăng ký khóa học.
-   **Yêu cầu sau khóa học:** Đảm bảo học viên phải hoàn thành một bài đánh giá cuối cùng *sau khi* đã học hết các bài giảng để đủ điều kiện nhận chứng chỉ.
-   **Hành động sau chứng chỉ:** Hiển thị một thông báo (popup) đặc biệt, ví dụ như mời ứng tuyển việc làm, *sau khi* học viên đã nhận được chứng chỉ.

Tính năng này thay thế cho cơ chế "Final Quiz" cũ được gắn cứng vào mỗi khóa học, mang lại sự linh hoạt cao hơn.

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

1.  **`quiz` (Làm bài kiểm tra):**
    -   **Chức năng:** Yêu cầu học viên làm và phải đạt một bài kiểm tra (Quiz) độc lập đã được tạo sẵn trong hệ thống.
    -   **Cấu hình:** Cần chỉ định `quizId` của bài kiểm tra cần thực hiện.

2.  **`book-appointment` (Đặt lịch hẹn):**
    -   **Chức năng:** Yêu cầu học viên phải đặt một lịch hẹn tư vấn và được giáo viên/admin đánh dấu là đã "hoàn thành" (`passed`).
    -   **Cấu hình:** Có thể đặt `appointmentTitle` để mô tả mục đích của buổi hẹn.

3.  **`popup-display` (Hiển thị Popup):**
    -   **Chức năng:** Hiển thị một cửa sổ thông báo (popup) đã được tạo sẵn trong hệ thống.
    -   **Cấu hình:** Cần chỉ định `popupId` của popup cần hiển thị.

## 3. Luồng hoạt động

### 3.1. Dành cho Quản trị viên / Giáo viên

1.  **Tạo các thành phần có thể tái sử dụng:**
    -   Vào "Quản lý Quiz" để tạo các bài kiểm tra.
    -   Vào "Quản lý Popup" để tạo các thông báo.
2.  **Tạo Course Flow:**
    -   Vào mục "Course Flow" và tạo một Flow mới.
    -   Thêm các Trigger Group. Ví dụ: một trigger `before-enroll` yêu cầu làm Quiz A, và một trigger `after-learning` yêu cầu đặt lịch hẹn.
3.  **Gán Flow vào Khóa học:**
    -   Khi tạo hoặc chỉnh sửa một khóa học, trong tab "Cài đặt", chọn Course Flow tương ứng từ danh sách thả xuống.
    -   Một khóa học chỉ có thể được gán một Course Flow.

### 3.2. Dành cho Học viên

**Kịch bản 1: Khóa học có trigger `before-enroll`**

1.  Học viên thấy khóa học và nhấn nút "Yêu cầu để đăng ký".
2.  Thay vì được ghi danh, họ sẽ được chuyển đến trang thực hiện hành động đầu tiên trong Flow (ví dụ: làm bài kiểm tra).
3.  Sau khi hoàn thành một yêu cầu (ví dụ: nộp bài quiz và được duyệt), hệ thống sẽ tự động kiểm tra xem còn yêu cầu `before-enroll` nào khác không.
4.  Khi tất cả các yêu cầu trong trigger `before-enroll` được hoàn thành (ví dụ: bài quiz được `approved`, lịch hẹn được đánh dấu `passed`), Cloud Function `checkAndEnrollUserAfterSubmission` sẽ tự động ghi danh học viên vào khóa học.

**Kịch bản 2: Khóa học có trigger `after-learning`**

1.  Học viên học và hoàn thành tất cả các bài học trong khóa.
2.  Giao diện sẽ hiển thị các yêu cầu cuối cùng (ví dụ: "Hoàn thành yêu cầu cuối để nhận chứng chỉ").
3.  Học viên thực hiện các hành động (làm quiz, đặt lịch hẹn...).
4.  Sau khi tất cả hành động trong `after-learning` được hoàn thành, họ sẽ đủ điều kiện để vào trang nhận chứng chỉ.

**Kịch bản 3: Khóa học có trigger `after-certification`**

1.  Sau khi học viên hoàn thành tất cả các yêu cầu và nhận chứng chỉ, hệ thống sẽ kích hoạt trigger này.
2.  Nếu có hành động `popup-display`, một cửa sổ thông báo sẽ tự động hiện ra ngay trên trang chứng chỉ để thông báo cho học viên.

## 4. Tích hợp hệ thống và Logic tự động

-   **Cloud Functions (`functions/src/index.ts`):**
    -   `handleQuizFlow`: Xử lý việc nộp và duyệt bài quiz. Sau khi một bài quiz được duyệt (`approved` hoặc `auto-passed`), nó sẽ gọi `checkAndEnrollUserAfterSubmission`.
    -   `updateAppointmentCallStatus`: Khi một cuộc hẹn được đánh dấu `passed`, nó cũng gọi `checkAndEnrollUserAfterSubmission`.
    -   `checkAndEnrollUserAfterSubmission`: Đây là hàm trung tâm, có nhiệm vụ kiểm tra xem một học viên đã hoàn thành tất cả các yêu cầu trong trigger `before-enroll` của một khóa học hay chưa. Nếu đã đủ điều kiện, nó sẽ tự động ghi danh học viên.

-   **Client-side (Giao diện người dùng):**
    -   `src/components/user/course-carousel.tsx`: Hiển thị nút "Yêu cầu để đăng ký" thay vì "Đăng ký" nếu khóa học có yêu cầu đầu vào. Xử lý hiển thị popup cho các hành động.
    -   `src/app/(dashboard)/courses/[id]/page.tsx`: Hiển thị các yêu cầu sau khi hoàn thành bài học.
    -   `src/app/(dashboard)/courses/[id]/certificate/page.tsx`: Kích hoạt các hành động của trigger `after-certification`.
    -   `src/app/quiz/[quizId]/page.tsx` & `src/app/appointment/book/page.tsx`: Các trang để học viên thực hiện hành động.

## 5. Cấu trúc Firestore & Security Rules

Tính năng Course Flow sử dụng nhiều collection trong Firestore để lưu trữ dữ liệu và quản lý trạng thái.

### `courseFlows/{flowId}`
-   **Mục đích:** Lưu trữ định nghĩa của các luồng khóa học.
-   **Security Rules:**
    -   `read`: Bất kỳ người dùng nào đã đăng nhập đều có thể đọc.
    -   `create`: Chỉ `admin` và `teacher` mới có thể tạo, và `createdBy` phải là UID của chính họ.
    -   `update`, `delete`: Chỉ `admin` hoặc `teacher` (là người tạo ra flow đó) mới có quyền.

### `quizzes/{quizId}` & `popups/{popupId}`
-   **Mục đích:** Lưu trữ các bài kiểm tra và popup độc lập, có thể tái sử dụng.
-   **Security Rules:** `admin` và `teacher` có quyền quản lý đầy đủ.

### `quizSubmissions/{submissionId}` & `appointments/{appointmentId}`
-   **Mục đích:** Lưu lại các lần nộp bài quiz và yêu cầu đặt lịch của học viên.
-   **Security Rules:** Học viên có thể tạo và xem bài của mình. Admin/teacher có thể xem và cập nhật (duyệt/từ chối).

### `courses/{courseId}/flowSubmissions/{userId}`
-   **Mục đích:** Một sub-collection bên trong mỗi khóa học, dùng để lưu trạng thái hoàn thành các yêu cầu trong flow của một học viên cụ thể cho khóa học đó. Ví dụ: lưu lại `quizId` đã nộp và trạng thái `approved`, hoặc `popupAction: 'passed'`.
-   **Security Rules:** Chỉ học viên (chủ sở hữu) hoặc admin/teacher mới có quyền truy cập.