rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {

    /* ---------- Helpers ---------- */
    function isSignedIn() { return request.auth != null; }
    function uid() { return request.auth.uid; }
    function userRef(u) { return /databases/$(database)/documents/users/$(u); }

    function myRole() {
      return isSignedIn() && exists(userRef(uid()))
        ? get(userRef(uid())).data.role
        : "";
    }
    function isAdmin()   { return myRole() == 'admin'; }
    function isTeacher() { return myRole() == 'teacher'; }

    function courseData(courseId) {
      return exists(/databases/$(database)/documents/courses/$(courseId))
        ? get(/databases/$(database)/documents/courses/$(courseId)).data
        : null;
    }

    // Helpers thêm tiện ích: kiểm UID trong list/map an toàn kiểu
    function hasUid(v) {
      return (v != null) && (
        (v is list  && uid() in v) ||
        (v is map   && (uid() in v))    // map kiểu {uid: true}
      );
    }

    // Giáo viên sở hữu khóa (bao phủ các cách gán phổ biến)
    function isTeacherOf(courseId) {
      let c = courseData(courseId);
      return isTeacher() && c != null && (
        c.teacherId == uid() ||
        (c.teacherIds != null && uid() in c.teacherIds) ||
        c.createdBy == uid() ||
        c.ownerId == uid() ||
        (c.owner != null && c.owner.uid == uid())
      );
    }




    /* ---------- Collection-group READ mở cho UI ---------- */

    /* Bất kỳ subcollection tên 'enrollments' → CHỈ READ cho user đã đăng nhập
       (UI hay list enrollments để hiển thị trạng thái/đếm). */
    match /{any=**}/enrollments/{enrollmentId} {
      allow read: if isSignedIn();
      // create/update/delete: dùng các rule cụ thể bên dưới (không mở ở đây).
    }

    /* Bất kỳ subcollection tên 'progress' → READ có điều kiện:
       - chủ doc (userId == uid hoặc docId = uid)
       - admin đọc tất cả
       - teacher đọc doc có courseId thuộc khoá của mình */
    match /{any=**}/progress/{progressId} {
      allow read: if isSignedIn() && (
        isAdmin() ||
        progressId == uid() ||
        (exists(resource) && resource.data.userId == uid()) ||
        (isTeacher() && exists(resource) &&
         resource.data.courseId != null &&
         isTeacherOf(resource.data.courseId))
      );
      // write vẫn theo rule cụ thể bên dưới
    }

    /* ---------- USERS ---------- */
    match /users/{userId} {
      allow read:  if isSignedIn();
      allow write: if isSignedIn() && (uid() == userId || isAdmin());

      match /enrollments/{courseId} {
        allow read:  if isSignedIn() && (
          uid() == userId || isAdmin() || isTeacherOf(courseId)
        );
        allow write: if isSignedIn() && (uid() == userId || isAdmin());
      }

      match /progress/{lessonId} {
        allow read: if isSignedIn() && (
          uid() == userId ||
          isAdmin() ||
          (isTeacher() && resource.data.courseId != null && isTeacherOf(resource.data.courseId))
        );
        allow create: if isSignedIn() && request.resource.data.userId == uid();
        allow update: if isSignedIn() && resource.data.userId == uid();
      }

      match /courses/{courseId}/lessons/{lessonId} {
        allow read:  if isSignedIn() && (uid() == userId || isAdmin() || isTeacherOf(courseId));
        allow write: if isSignedIn() && uid() == userId;
      }
    }
    

    /* ---------- COURSES + subcollections ---------- */
    match /courses/{courseId} {
      allow read: if true;

      allow create: if isSignedIn() && (isAdmin() || isTeacher());

      // ✅ Admin luôn được phép update / delete khoá
      allow update, delete: if isSignedIn() && isAdmin()
                          || isTeacherOf(courseId);

      match /lessons/{lessonId} {
        allow read:  if true;
        // ✅ Admin luôn được phép write lesson
        allow write: if isSignedIn() && (isAdmin() || isTeacherOf(courseId));
      }

      match /enrollments/{enrollmentId} {
        allow read: if isSignedIn();
        allow create: if isSignedIn() && (
          enrollmentId == uid() || request.resource.data.userId == uid()
        );
        allow update, delete: if isSignedIn() && (
          isAdmin() || isTeacherOf(courseId) ||
          (exists(resource) && resource.data.userId == uid()) ||
          enrollmentId == uid()
        );
      }
    }

    
    /* ===== 1) progress dưới users/{userId}/courses/{courseId}/lessons/{lessonId} ===== */
    match /users/{userId}/courses/{courseId}/lessons/{lessonId}/progress/{progressId} {
      // READ: chủ user, admin, hoặc giáo viên sở hữu khóa
      allow read: if request.auth != null && (
        request.auth.uid == userId || isAdmin() || isTeacherOf(courseId)
      );
      // WRITE: chỉ chủ user (nếu app có ghi ở nhánh này)
      allow create, update: if request.auth != null && request.auth.uid == userId;
      // delete tuỳ bạn, mặc định không mở
    }

    /* ===== 2) progress dưới courses/{courseId}/lessons/{lessonId} ===== */
    match /courses/{courseId}/lessons/{lessonId}/progress/{progressId} {
      // READ: admin/giáo viên; học viên chỉ đọc doc của chính mình (nếu doc có userId)
      allow read: if request.auth != null && (
        isAdmin() || isTeacherOf(courseId) ||
        (exists(resource) && resource.data.userId == request.auth.uid) ||
        progressId == request.auth.uid   // nếu docId chính là uid
      );
      // WRITE: chỉ chủ doc (nếu app có ghi ở nhánh này)
      allow create, update: if request.auth != null && (
        request.resource.data.userId == request.auth.uid || progressId == request.auth.uid
      );
    }


    /* ---------- PROGRESS top-level (nếu app dùng) ---------- */
    match /progress/{progressId} {
      allow read: if request.auth != null;

      allow create: if request.auth != null
                    && request.resource.data.userId == request.auth.uid;

      allow update: if request.auth != null
        && (
            // nếu doc chưa có userId -> cho phép user hiện tại set userId = uid
            (!('userId' in resource.data) && request.resource.data.userId == request.auth.uid)
            // nếu doc có userId = uid -> cho phép update
            || (('userId' in resource.data) && resource.data.userId == request.auth.uid)
          )
        // KHÓA courseId & lessonId: không cho đổi nếu đã tồn tại
        && (!('courseId' in resource.data) || request.resource.data.courseId == resource.data.courseId)
        && (!('lessonId' in resource.data) || request.resource.data.lessonId == resource.data.lessonId);
    }

    
    
    /* ---------- CERTIFICATES ---------- */
    match /certificates/{certId} {
      // Cho phép chạy query (list) nếu đã đăng nhập; lọc từng doc bằng GET bên dưới
      allow list: if request.auth != null;

      // GET 1 doc: nếu doc chưa tồn tại -> cho phép (client nhận NotFound);
      // nếu có -> user chỉ đọc doc của mình; admin đọc tất; teacher đọc khóa mình
      allow get: if request.auth != null && (
        !exists(resource) ||
        resource.data.userId == request.auth.uid ||
        isAdmin() ||
        (isTeacher() && resource.data.courseId != null && isTeacherOf(resource.data.courseId))
      );

      // TẠO: admin/teacher, hoặc học viên tự tạo cho chính mình
      allow create: if request.auth != null && (
        isAdmin() || isTeacher() || request.resource.data.userId == request.auth.uid
      );

      // CẬP NHẬT: cho backfill userId nếu doc cũ thiếu; khoá không cho đổi courseId nếu đã có
      allow update: if request.auth != null && (
          isAdmin() ||
          // teacher của khoá
          (isTeacher() && exists(resource) && resource.data.courseId != null && isTeacherOf(resource.data.courseId)) ||
          // doc đã có userId -> đúng chủ mới sửa
          (exists(resource) && ('userId' in resource.data) && resource.data.userId == request.auth.uid) ||
          // LEGACY: doc CHƯA có userId -> cho phép lần cập nhật gắn userId = uid
          (exists(resource) && !('userId' in resource.data) && request.resource.data.userId == request.auth.uid)
        )
        // không cho đổi courseId nếu đã tồn tại
        && (!('courseId' in resource.data) || !('courseId' in request.resource.data) || request.resource.data.courseId == resource.data.courseId);

      // (tuỳ chọn)
      allow delete: if request.auth != null && (
        isAdmin() ||
        (exists(resource) && resource.data.userId == request.auth.uid) ||
        (isTeacher() && exists(resource) && resource.data.courseId != null && isTeacherOf(resource.data.courseId))
      );
    }


		// Rating dưới mỗi course
    match /courses/{courseId}/ratings/{userId} {
      allow read: if true;

      // Tạo mới: đúng chủ, có userId, value là number 1..5
      allow create: if isSignedIn()
                    && userId == uid()
                    && request.resource.data.userId == uid()
                    && request.resource.data.value is number
                    && request.resource.data.value >= 1
                    && request.resource.data.value <= 5;

      // Update: chỉ chủ được sửa; vẫn giữ ràng buộc value
      allow update: if isSignedIn()
                    && userId == uid()
                    && (('userId' in resource.data) ? resource.data.userId == uid() : true)
                    && request.resource.data.value is number
                    && request.resource.data.value >= 1
                    && request.resource.data.value <= 5;

      // (tùy chọn) cho xóa
      allow delete: if isSignedIn() && userId == uid();
    }
    
    
    match /course-thumbnails/{file} {
      allow read: if true;                 // hoặc request.auth != null nếu chỉ cho user đăng nhập
      allow write: if request.auth != null; // hạn chế ghi
    }
  


    /* ---------- ADMIN collection (nếu dùng) ---------- */
    match /admin/{anyPath=**} {
      allow read, write: if isSignedIn() && isAdmin();
    }
  }
}
