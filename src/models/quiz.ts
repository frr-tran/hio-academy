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
    id: string; // For react-hook-form keys, NOW MANDATORY
    text: BilingualText;
    type: 'single-choice' | 'multiple-choice' | 'text' | 'textarea' | 'video' | 'date' | 'tel' | 'email';
    options?: QuizOption[];
    explanation?: BilingualText;
    hasCorrectAnswer: boolean;
}

// Represents a group of questions
export interface QuestionGroup {
    id: string; // For react-hook-form keys, NOW MANDATORY
    title: BilingualText;
    questions: QuizQuestion[];
}

// Represents the entire Quiz object as stored in Firestore
export interface Quiz {
    id: string;
    title: BilingualText;
    description?: BilingualText;
    isPublic: boolean;
    requiresApproval: boolean;
    enableScoring: boolean;
    createdBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    questions: QuizQuestion[];
    groups: QuestionGroup[];
}

// Data structure for creating a new quiz
export type CreateQuizData = Omit<Quiz, 'id' | 'createdAt' | 'updatedAt'>;

// Data structure for updating an existing quiz
export type UpdateQuizData = Partial<Omit<Quiz, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>;

// Represents a student's answer for a single question
export interface QuizAnswer {
    questionId: string;
    questionText: string;
    answer: any; 
}

// Represents a full submission for a quiz
export interface QuizSubmission {
    id: string;
    quizId: string;
    quizTitle: BilingualText; 
    userId: string;
    userName: string;
    submittedAt: Timestamp;
    status: 'pending-approval' | 'approved' | 'rejected' | 'auto-passed';
    score?: number | null; 
    correctCount?: number | null;
    totalQuestions?: number | null;
    requiresApproval: boolean;
    reviewedBy?: string;
    reviewedAt?: Timestamp;
    answers: QuizAnswer[];
}
