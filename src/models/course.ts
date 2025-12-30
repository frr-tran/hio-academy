// This combines the definitions for a course from multiple places into one
// This helps with consistency and reusability

import { Timestamp } from 'firebase/firestore';

export interface Module {
    title: string | { vi: string, en: string };
    type: 'text' | 'videoUrl' | 'videoUpload' | 'file';
    content: string; // For 'text'
    transcript: { vi: string, en: string } | string | null;
    fileUrl: string | null; // For 'videoUrl', 'videoUpload', and 'file'
    fileName: string | null; // To display the name of the uploaded file
}

export interface QuizQuestion {
    question: string | { vi: string, en: string };
    options: (string | { vi: string, en: string })[];
    correctAnswer: number;
    explanation?: string | { vi: string, en: string };
}

export interface Course {
    id: string;
    title: string | { vi: string, en: string };
    description: string | { vi: string, en: string };
    level: 'beginner' | 'intermediate' | 'advanced';
    videoUrl?: string | null;
    thumbnailUrl?: string | null;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    modules: Module[];
    status: 'draft' | 'published';
    isPublic: boolean;
    createdBy: string;
    averageRating?: number;
    ratingCount?: number;
    enrollmentCount?: number;
    quiz?: QuizQuestion[];
    courseFlowId?: string;
}

export interface CourseWithProgress extends Course {
    progress: number;
    lastViewedLessonSlug?: string;
    lastViewedAt?: Date;
}

export interface CourseWithRequirements extends Course {
    hasEnrollmentRequirements: boolean;
    enrollmentRequirements?: { triggerType: string, actions: { type: string; config?: any }[] }[];
}
