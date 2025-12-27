import { Timestamp } from "firebase/firestore";

// Shared bilingual text type
export type BilingualText = {
    vi: string;
    en: string;
};

// Represents a single option in a multiple-choice question
export interface QuizOption {
    text: BilingualText;
    isCorrect?: boolean;
}

// Represents a single question in a quiz
export interface QuizQuestion {
    text: BilingualText;
    type: 'single-choice' | 'multiple-choice' | 'text' | 'textarea' | 'video';
    options?: QuizOption[];
    explanation?: BilingualText;
    hasCorrectAnswer: boolean;
}

// Represents the entire Quiz object as stored in Firestore
export interface Quiz {
    id: string;
    title: BilingualText;
    description?: BilingualText;
    isPublic: boolean;
    requiresApproval: boolean;
    createdBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    questions: QuizQuestion[];
}

// Data structure for creating a new quiz
export type CreateQuizData = Omit<Quiz, 'id' | 'createdAt' | 'updatedAt'>;

// Data structure for updating an existing quiz
export type UpdateQuizData = Partial<Omit<Quiz, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>;

// Represents a student's answer for a single question
export interface QuizAnswer {
    questionText: string; // The original text of the question (NOW A STRING, NOT BILINGUAL OBJECT)
    answer: any; // Can be string (for text), number (for single-choice index), or object (for multiple-choice)
}

// Represents a full submission for a quiz
export interface QuizSubmission {
    id: string;
    quizId: string;
    quizTitle: BilingualText; // Still bilingual here
    userId: string;
    userName: string;
    submittedAt: Timestamp;
    status: 'pending-approval' | 'approved' | 'rejected' | 'auto-passed';
    score?: number; // Score in percentage if auto-graded
    correctCount?: number;
    totalQuestions?: number;
    requiresApproval: boolean;
    reviewedBy?: string; // UID of the admin/teacher who reviewed it
    reviewedAt?: Timestamp;
    answers: QuizAnswer[];
}
