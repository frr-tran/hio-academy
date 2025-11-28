# Genkit AI Flows Documentation

This document provides a detailed overview of the Genkit AI flows used in the HioAcademy application. These flows handle complex tasks such as natural language processing, content generation, and intelligent recommendations.

## `adminUserSearch`

- **File Path:** `src/ai/flows/admin-user-search.ts`
- **Purpose:** To enable administrators to search for users using natural language queries instead of strict filters.
- **Input:**
  - `query`: A natural language string (e.g., "show me all teachers who signed up last week").
  - `userProfiles`: An array of all user profile objects to be searched.
- **Output:** An array of user profile objects that have been filtered and sorted by the AI to best match the admin's query.
- **How it works:** The flow sends the admin's query and the list of users to the AI model, which then intelligently interprets the query to filter and reorder the user list, returning only the relevant results.

## `assistantFlow`

- **File Path:** `src/ai/flows/assistant-flow.ts`
- **Purpose:** Acts as the central "brain" for the HioTutor AI assistant, capable of understanding user intent and providing context-aware responses.
- **Input:**
  - `userId`, `userProfile`: Information about the current user.
  - `query`: The user's message to the assistant.
  - `contextType`: The area of the app the user is in (e.g., 'dashboard', 'lesson', 'course').
  - `contextData`: Specific data about the current lesson or course.
  - `chatHistory`: The previous messages in the conversation.
- **Output:** An object containing the assistant's response, which can be a text answer, a quiz, or course suggestions.
- **How it works:**
  1. It first calls `classifyIntent` to understand what the user wants.
  2. Based on the intent (e.g., 'summary', 'quiz', 'suggestion'), it constructs a detailed prompt for the AI model.
  3. **For Course Suggestions:**
      - It uses a Genkit `Tool` (`getCourseSuggestions`) to fetch real-time course data, user enrollment history, **and all available Learning Paths** from Firestore.
      - The prompt instructs the AI to analyze the user's profile (age, experience, profession), their current courses, and the target criteria of the learning paths.
      - The AI then provides personalized recommendations, prioritizing courses from a matching learning path if applicable.
  4. **Summarization Logic:**
      - **Priority 1 (Text):** It first checks if the lesson has a text transcript (`lesson.transcript` or `lesson.content`). If so, it uses this text to generate a summary, as this is the most efficient and accurate method.
      - **Priority 2 (Video Fallback):** Only if no text transcript is available and the lesson is a video (`fileUrl` exists), it will call the `extractFramesDirect` function to get frames from the video, allowing the AI to "see" and summarize the visual content.
  5. It returns a structured JSON object that the user interface can easily display.

## `classifyIntent`

- **File Path:** `src/ai/flows/assistant-intent.ts`
- **Purpose:** A preliminary helper flow for the main `assistantFlow`. Its sole job is to determine the user's primary goal.
- **Input:** The user's query (`query`), conversation history, and language.
- **Output:** A single string representing the user's intent, one of: `'summary'`, `'clarification'`, `'suggestion'`, or `'quiz'`.
- **How it works:** It uses a highly focused prompt to ask the AI model to categorize the user's request into one of the predefined intents. This simplifies the logic in the main `assistantFlow`.

## `createUserFlow`

- **File Path:** `src/ai/flows/create-user-flow.ts`
- **Purpose:** A server-side flow designed for admins to create new users.
- **Note:** Currently, this flow is **mocked**. The actual user creation logic is handled on the client-side (`src/components/admin/create-user-form.tsx`), protected by Firestore Security Rules. This approach was chosen because it's more secure and straightforward than managing server-side authentication credentials for user creation. The mocked flow simulates a successful response or an "email exists" error, but does not perform any real database operations.

## `generateCertificate`

- **File Path:** `src/ai/flows/generate-certificate-flow.ts`
- **Purpose:** To automatically generate a unique and inspiring congratulatory message for a student's course completion certificate.
- **Input:**
  - `userName`: The name of the student.
  - `courseTitle`: The title of the course they completed.
- **Output:** An object containing the message in both English (`en`) and Vietnamese (`vi`).
- **How it works:**
  1. It sends a prompt to the AI model to generate a congratulatory message in English.
  2. It then takes the generated English message and passes it to the `translateText` flow to get the Vietnamese version.
  3. It returns both versions, ensuring the certificate can be displayed bilingually.

## `recommendCourses` (DEPRECATED)

- **File Path:** `src/ai/flows/recommend-courses-flow.ts`
- **Purpose:** (Legacy) To provide basic course recommendations.
- **Note:** This flow is now considered deprecated. Its logic was too simplistic, relying only on enrollment history. The more intelligent and powerful recommendation logic has been integrated directly into the `assistantFlow`, which considers user profile data and learning paths for a much better, personalized experience.

## `translateText`

- **File Path:** `src/ai/flows/translate-text-flow.ts`
- **Purpose:** A general-purpose utility flow for translating text between languages.
- **Input:**
  - `textToTranslate`: The text to be translated.
  - `targetLanguage`: The language to translate the text into (e.g., "Vietnamese").
- **Output:** An object containing the `translatedText`.
- **How it works:** It uses a simple, direct prompt to ask the AI model to perform the translation, returning only the translated text.
