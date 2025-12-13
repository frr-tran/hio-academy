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

## 2. Quản lý Khóa học & Lộ trình học tập

Đây là bộ công cụ mạnh mẽ dành riêng cho **Quản trị viên** và **Giáo viên**, cho phép họ tạo, quản lý và theo dõi hiệu quả của các nội dung học tập.

### Các tính năng chính

- **Giao diện Quản lý Khóa học Toàn diện**:
  - Một trang danh sách tập trung, hiển thị tất cả các khóa học. Quản trị viên có thể xem toàn bộ, trong khi giáo viên chỉ xem được các khóa học do mình tạo.
  - Cung cấp các công cụ tìm kiếm, lọc (theo trạng thái, cấp độ) và sắp xếp mạnh mẽ để dễ dàng tìm kiếm và quản lý.
  - Hỗ trợ các thao tác nhanh như chỉnh sửa, xem phân tích, và xóa khóa học trực tiếp từ danh sách.

- **Trình Tạo & Chỉnh sửa Khóa học Trực quan**:
  - Một biểu mẫu (form) chi tiết cho phép tạo hoặc cập nhật khóa học.
  - Hỗ trợ nhập liệu **đa ngôn ngữ (Tiếng Việt & Tiếng Anh)** cho tiêu đề và mô tả, đảm bảo nội dung có thể tiếp cận được cả người dùng trong và ngoài nước.
  - Cho phép đính kèm video giới thiệu và ảnh bìa (thumbnail) cho mỗi khóa học.
  
- **Quản lý Bài học (Module) Linh hoạt**:
  - Người tạo khóa học có thể thêm, xóa và sắp xếp các bài học một cách dễ dàng.
  - Hỗ trợ nhiều định dạng nội dung cho bài học, bao gồm:
    - **Văn bản (Text)**: Sử dụng trình soạn thảo văn bản đa phương tiện (Rich Text Editor) để định dạng nội dung.
    - **Video**: Hỗ trợ cả việc nhúng video từ một URL bên ngoài hoặc tải tệp video trực tiếp lên hệ thống.
    - **Tệp đính kèm**: Cho phép tải lên các tài liệu (PDF, Word, v.v.) để học viên có thể tải về.
  - Mỗi bài học đều có thể đi kèm một bản ghi chú (transcript) đa ngôn ngữ, giúp hỗ trợ cho AI tóm tắt nội dung chính xác hơn.

- **Tạo Lộ trình học tập (Learning Paths)**:
  - Cho phép tạo các chuỗi khóa học được sắp xếp theo một thứ tự logic.
  - Nhắm mục tiêu (target) các lộ trình này đến các nhóm người dùng cụ thể dựa trên hồ sơ của họ (tuổi, kinh nghiệm, nghề nghiệp), giúp đưa ra gợi ý học tập phù hợp và có định hướng.

- **Trang Phân tích Khóa học**:
  - Mỗi khóa học có một trang phân tích riêng, cung cấp các số liệu trực quan về hiệu quả:
    - Tổng số học viên đã đăng ký.
    - Tỷ lệ hoàn thành khóa học.
    - Biểu đồ phân bổ tiến độ của học viên (ví dụ: bao nhiêu % học viên đang ở mức 0-20%, 21-40%, v.v.).
    - Danh sách chi tiết từng học viên đã đăng ký và tiến độ cụ thể của họ.

## 3. Trải nghiệm Học tập của Người dùng

Tính năng này tập trung vào việc cung cấp một môi trường học tập trực quan, hấp dẫn và hiệu quả cho người dùng cuối (học viên).

### Các tính năng chính

- **Khám phá & Đăng ký Khóa học**:
  - Người dùng có thể dễ dàng duyệt qua danh mục các khóa học công khai thông qua một giao diện sạch sẽ, có hỗ trợ tìm kiếm.
  - Mỗi khóa học đều có trang chi tiết riêng, cung cấp đầy đủ thông tin về nội dung, cấp độ, số lượng bài học và đánh giá từ các học viên khác.
  - Người dùng có thể đăng ký tham gia khóa học chỉ bằng một cú nhấp chuột.

- **Học và Theo dõi Tiến độ**:
  - Giao diện xem bài học được thiết kế tập trung, giúp học viên không bị phân tâm.
  - Hệ thống tự động theo dõi và lưu lại tiến độ học tập. Ví dụ:
    - Đánh dấu các bài học đã hoàn thành.
    - Ghi nhớ thời gian đã xem của video để người dùng có thể tiếp tục xem lại lần sau.
  - Tổng quan tiến độ của toàn bộ khóa học được hiển thị rõ ràng, giúp người dùng biết mình đã hoàn thành được bao nhiêu phần trăm.

- **Nhận Chứng chỉ Hoàn thành**:
  - Khi hoàn thành 100% các bài học trong một khóa học, người dùng sẽ đủ điều kiện để nhận chứng chỉ.
  - Hệ thống sử dụng AI để tự động tạo ra một thông điệp chúc mừng độc đáo và truyền cảm hứng trên chứng chỉ.
  - Người dùng có thể xem và tải chứng chỉ về máy dưới dạng hình ảnh chất lượng cao.

- **Tương tác & Thảo luận**:
  - Mỗi khóa học đều có một khu vực thảo luận chung, cho phép học viên đặt câu hỏi, chia sẻ kiến thức và tương tác với nhau cũng như với giáo viên.
  - Hệ thống hỗ trợ bình luận và trả lời bình luận (threaded comments), giúp các cuộc hội thoại được diễn ra một cách có tổ chức.

## 4. Tính năng Tích hợp Trí tuệ nhân tạo (AI)

HioAcademy tận dụng sức mạnh của AI để nâng cao trải nghiệm quản lý và học tập, giúp hệ thống trở nên thông minh và cá nhân hóa hơn.

### Các tính năng chính

- **Trợ lý ảo HioTutor**:
  - Một trợ lý học tập thông minh luôn sẵn sàng hỗ trợ người dùng, có khả năng:
    - **Tóm tắt bài học**: Nhanh chóng tạo ra bản tóm tắt các điểm chính của bài học hiện tại.
    - **Tạo câu hỏi ôn tập**: Tự động tạo ra các câu hỏi trắc nghiệm dựa trên nội dung bài học để người dùng tự kiểm tra kiến thức.
    - **Giải đáp thắc mắc**: Trả lời các câu hỏi của người dùng liên quan đến nội dung bài học.
    - **Gợi ý khóa học**: Phân tích hồ sơ và tiến độ học tập của người dùng để đưa ra những gợi ý về khóa học tiếp theo phù hợp nhất.

- **Tìm kiếm Người dùng bằng Ngôn ngữ Tự nhiên**:
  - Tính năng dành riêng cho Quản trị viên, cho phép họ tìm kiếm người dùng bằng các câu lệnh đơn giản, tự nhiên (ví dụ: "tìm tất cả giáo viên đã đăng ký trong tháng này").
  - AI sẽ tự động phân tích và trả về kết quả chính xác, giúp tiết kiệm thời gian so với việc sử dụng các bộ lọc phức tạp.

- **Tạo Nội dung Tự động**:
  - Khi người dùng hoàn thành một khóa học, AI sẽ tự động soạn một thông điệp chúc mừng độc đáo, mang tính cá nhân và truyền cảm hứng để in lên chứng chỉ của họ.

## 5. Hệ thống Thông báo

Hệ thống này giúp giữ chân người dùng bằng cách thông báo cho họ về các hoạt động quan trọng liên quan đến trải nghiệm học tập của họ.

### Các tính năng chính

- **Thông báo Đa kênh (Push Notifications)**:
  - Ứng dụng tích hợp với Firebase Cloud Messaging (FCM) để có khả năng gửi thông báo đẩy đến trình duyệt web của người dùng, ngay cả khi họ không mở ứng dụng.
  - Hệ thống được thiết kế để có thể mở rộng và gửi thông báo đến các ứng dụng di động trong tương lai thông qua cầu nối (bridge) với WebView.

- **Thông báo theo Ngữ cảnh**:
  - Các thông báo được kích hoạt tự động dựa trên các sự kiện quan trọng trong ứng dụng, ví dụ:
    - Khi có một người khác bình luận trong khóa học mà giáo viên đã tạo.
    - Khi có người trả lời một bình luận của người dùng.
  - Nội dung thông báo được tự động dịch sang ngôn ngữ ưa thích của người dùng (Tiếng Việt hoặc Tiếng Anh).

- **Trung tâm Thông báo**:
  - Một biểu tượng hình chuông trên giao diện người dùng sẽ hiển thị số lượng thông báo chưa đọc.
  - Khi nhấp vào, một danh sách các thông báo gần đây sẽ hiện ra, cho phép người dùng xem nhanh, đánh dấu tất cả là đã đọc, và nhấp vào để đi đến nội dung liên quan.
  - Các thông báo đã đọc sẽ được phân biệt rõ ràng với các thông báo mới.
