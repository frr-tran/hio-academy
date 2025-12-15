# HioAcademy App Feature Documentation

This document provides a detailed overview of the key features built for the HioAcademy platform.

## 1. Authentication & User Management System

This system is the foundation for managing access and personalizing the user experience within the application.

### Key Features

- **Versatile Registration & Login**:
  - Users can create accounts and log in using an email address and password.
  - Quick and convenient login via Google accounts is supported, reducing barriers to entry.

- **Role-Based Permissions**:
  - The system defines three core user roles:
    - **User**: Students who can access courses, track progress, and participate in discussions.
    - **Teacher**: Can create and manage the courses they have created.
    - **Admin**: Has access to and can manage the entire system, including user management, all courses, and other settings.
  - The interface and available functions automatically adjust based on the logged-in user's role, ensuring users only see tools relevant to their permissions.

- **Onboarding Process**:
  - After registering, users with the "user" role are directed to an onboarding page.
  - Here, they provide basic information such as age range, years of experience, and profession.
  - This data is used to personalize course suggestions and learning paths, helping users find the most relevant content.

- **Profile Management**:
  - Each user has a personal profile page.
  - They can review their account information (name, email), role, and change the application's display language (Vietnamese/English).
  - Admins have the additional ability to change other users' roles directly from the profile page.

## 2. Course & Learning Path Management

This is a powerful suite of tools for **Admins** and **Teachers**, allowing them to create, manage, and track the effectiveness of learning content.

### Key Features

- **Comprehensive Course Management Interface**:
  - A centralized list page displays all courses. Admins can see everything, while teachers only see courses they've created.
  - Provides robust tools for searching, filtering (by status, level), and sorting to easily find and manage courses.
  - Supports quick actions like editing, viewing analytics, and deleting courses directly from the list.

- **Intuitive Course Builder & Editor**:
  - A detailed form allows for creating or updating courses.
  - Supports **multilingual input (Vietnamese & English)** for titles and descriptions, ensuring content is accessible to both local and international users.
  - Allows attaching an introductory video and a thumbnail image for each course.

- **Flexible Module Management**:
  - Course creators can easily add, delete, and reorder lessons.
  - Supports multiple content formats for lessons, including:
    - **Text**: Use a Rich Text Editor to format content.
    - **Video**: Supports embedding from an external URL or uploading a video file directly.
    - **File Attachments**: Allows uploading documents (PDF, Word, etc.) for students to download.
  - Each lesson can have a multilingual transcript, which helps the AI generate more accurate summaries.

- **Bilingual Final Quiz Management**:
  - Teachers can create a comprehensive final quiz for each course to assess overall understanding.
  - The quiz builder is integrated directly into the course editing page and supports bilingual content for questions, options, and explanations.
  - **AI-Assisted Creation**: Teachers can use an AI assistant to automatically generate a set of draft questions based on the course's lesson content. The AI first creates the quiz in Vietnamese and then automatically translates it into English, saving significant time.
  - **Full Control**: After AI generation, teachers have full control to manually edit, add, or remove questions in both languages to ensure the quiz meets their quality standards.

- **Learning Path Creation**:
  - Allows for the creation of curated sequences of courses in a logical order.
  - Targets these paths to specific user groups based on their profiles (age, experience, profession), helping to provide relevant and guided learning suggestions.

- **Course Analytics Page**:
  - Each course has its own analytics page, providing visual data on its effectiveness:
    - Total number of enrolled students.
    - Course completion rate.
    - A chart showing the distribution of student progress (e.g., how many are at 0-20%, 21-40%, etc.).
    - A detailed list of each enrolled student and their specific progress.

## 3. User Learning Experience

This feature focuses on providing an intuitive, engaging, and effective learning environment for the end-user (the student).

### Key Features

- **Course Discovery & Enrollment**:
  - Users can easily browse the catalog of public courses through a clean, searchable interface.
  - Each course has a detailed page with information about content, level, number of lessons, and reviews from other students.
  - Users can enroll in a course with a single click.

- **Learning and Progress Tracking**:
  - The lesson viewing interface is designed to be focused and distraction-free.
  - The system automatically tracks and saves learning progress, including marking completed lessons and remembering video timestamps.
  - The overall progress for the entire course is clearly displayed.
  - Upon completing the final lesson, users are guided to take the final quiz if the course requires it.

- **Final Quiz Assessment**:
  - After completing all lessons, the user is prompted to take the final quiz if one exists.
  - A dedicated page is provided for the quiz, allowing users to submit their answers.
  - A minimum score (e.g., 80%) is required to pass and officially complete the course.
  - The system provides instant feedback, showing the score and whether the user has passed. Users who have passed will not need to retake the quiz.

- **Certificate of Completion**:
  - Upon completing 100% of the lessons **and passing the final quiz (if applicable)**, the user becomes eligible to receive a certificate.
  - The system uses AI to automatically generate a unique and inspiring congratulatory message on the certificate.
  - Users can view and download their certificate as a high-quality image.

- **Interaction & Discussion**:
  - Each course has a general discussion area, allowing students to ask questions, share knowledge, and interact with each other and the teacher.
  - The system supports threaded comments and replies, helping to keep conversations organized.

## 4. Certificate Management Page

A dedicated space for users to view and manage all the certificates they have earned.

### Key Features

- **Centralized Dashboard**:
  - A dedicated "Certificates" tab in the main navigation provides quick access.
  - The page displays key statistics, including the total number of certificates earned and the title of the most recently acquired certificate.

- **Certificate Listing & Filtering**:
  - All certificates are listed chronologically, with the newest ones first.
  - Users can filter their certificates by type, such as "Course Completion" or "Learning Path".

- **Detailed Certificate Information**:
  - Each item in the list clearly shows the certificate title, completion date, and the name of the associated course or learning path.
  - Clicking on a certificate navigates the user to the detailed certificate view page where they can download it.

## 5. AI Integration Features

HioAcademy leverages the power of AI to enhance both the management and learning experience, making the system smarter and more personalized.

### Key Features

- **HioTutor Virtual Assistant**:
  - An intelligent learning assistant is always available to support users, capable of:
    - **Summarizing Lessons**: Quickly generating a summary of the key points of the current lesson.
    - **Creating Quizzes**: Automatically creating multiple-choice questions based on the lesson content for self-assessment.
    - **Answering Questions**: Responding to user questions related to the lesson content.
    - **Suggesting Courses**: Analyzing a user's profile and learning progress to recommend the most suitable next courses.

- **Natural Language User Search**:
  - A feature exclusive to Admins, allowing them to search for users with simple, natural language commands (e.g., "find all teachers who signed up this month").
  - The AI automatically analyzes the query and returns accurate results, saving time compared to using complex filters.

- **Automated Content Generation**:
  - When a user completes a course, the AI automatically drafts a unique, personal, and inspiring congratulatory message to be printed on their certificate.

## 6. Notification System

This system helps retain users by informing them of important activities related to their learning experience.

### Key Features

- **Multi-channel Push Notifications**:
  - The application integrates with Firebase Cloud Messaging (FCM) to send push notifications to users' web browsers, even when the app is not open.
  - The system is designed to be extensible for sending notifications to mobile apps in the future via a WebView bridge.

- **Contextual Notifications**:
  - Notifications are automatically triggered based on important events in the app, for example:
    - When someone comments on a course created by a teacher.
    - When someone replies to a user's comment.
  - The notification content is automatically translated into the user's preferred language (Vietnamese or English).

- **Notification Center**:
  - A bell icon in the UI displays the number of unread notifications.
  - Clicking it reveals a list of recent notifications, allowing users to quickly view them, mark all as read, and click to navigate to the relevant content.
  - Read notifications are clearly distinguished from new ones.
