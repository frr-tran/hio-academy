
'use client';

import { useState, useRef, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { useAuth } from '@/hooks/use-auth';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Loader2, Send, Sparkles, AlertCircle, Check, X } from 'lucide-react';
import { AssistantInput, AssistantOutput } from '@/ai/flows/assistant-schemas';
import { Course, Module } from '@/firebase/courses';
import { addDoc, collection, serverTimestamp, getFirestore, updateDoc, doc, onSnapshot, query, orderBy } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';

// --------- Internal AssistantPanel Logic ---------

type QuizQuestion = {
  quizId: string;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
};

type Message = {
  id: string;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  type?: 'summary' | 'suggestion' | 'quiz' | 'clarification' | 'error';
  quiz?: QuizQuestion[];
  suggestions?: { title: string; link?: string; action?: string, prompt?: string }[];
  status?: 'submitted' | 'processing' | 'completed' | 'error';
  tokenUsage?: { prompt: number, completion: number } | null;
};

interface AssistantPanelProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  contextType: 'dashboard' | 'lesson' | 'course';
  course?: Course;
  lesson?: Module;
  handleExternalSubmit: (fn: (prompt: string, intent?: AssistantInput['forcedIntent']) => Promise<void>) => void;
  onSummaryGenerated?: (response: AssistantOutput) => void;
}

const getInitialMessage = (
  t: (key: string, values?: any) => string,
  contextType: 'dashboard' | 'lesson' | 'course',
  course?: Course,
  lesson?: Module,
  language: 'vi' | 'en' = 'vi'
): Message => {
  let content = t('assistant_greeting_default');
  let suggestions: Message['suggestions'] = [];

  const courseTitle = course ? (typeof course.title === 'object' ? (course.title as any)[language] : course.title) : '';
  const lessonTitle = lesson ? (typeof lesson.title === 'object' ? (lesson.title as any)[language] : lesson.title) : '';

  switch (contextType) {
    case 'dashboard':
      content = t('assistant_greeting_dashboard');
      suggestions = [{ title: t('assistant_suggestion_recommend_courses'), action: 'suggestion', prompt: t('assistant_suggestion_recommend_courses') }];
      break;
    case 'course':
      content = t('assistant_greeting_course', { courseTitle });
      suggestions = [{ title: t('assistant_suggestion_ask_about_course'), action: 'clarification', prompt: t('assistant_suggestion_ask_about_course') }];
      break;
    case 'lesson':
      content = t('assistant_greeting_lesson', { lessonTitle });
      suggestions = [
        { title: t('assistant_suggestion_summarize_lesson'), action: 'summary', prompt: t('assistant_suggestion_summarize_lesson') },
        { title: t('assistant_suggestion_create_quiz'), action: 'quiz', prompt: t('assistant_suggestion_create_quiz') }
      ];
      break;
  }

  return {
    id: 'initial',
    role: 'assistant',
    content,
    type: 'suggestion',
    suggestions,
  };
};

function AssistantPanel({ isOpen, onOpenChange, contextType, course, lesson, handleExternalSubmit, onSummaryGenerated }: AssistantPanelProps) {
  const { user, profile } = useAuth();
  const { t, language } = useTranslation();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentThreadId, setCurrentThreadId] = useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [checkedAnswers, setCheckedAnswers] = useState<Set<string>>(new Set());

  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [messages]);
  
  useEffect(() => {
    // Only reset if context changes, not on open/close
    setCurrentThreadId(null);
    setMessages([getInitialMessage(t, contextType, course, lesson, language)]);
  }, [contextType, course, lesson, language, t]);

  useEffect(() => {
    if (!user || !currentThreadId) {
        setMessages([getInitialMessage(t, contextType, course, lesson, language)]);
        return;
    }

    const { firestore } = initializeFirebase();
    const messagesCol = collection(firestore, 'users', user.uid, 'assistantThreads', currentThreadId, 'messages');
    const q = query(messagesCol, orderBy('createdAt'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
        const fetchedMessages: Message[] = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Message));
        setMessages([getInitialMessage(t, contextType, course, lesson, language), ...fetchedMessages]);
    }, (error) => {
        console.error("Failed to fetch messages:", error);
    });

    return () => unsubscribe();
  }, [user, currentThreadId, contextType, course, lesson, language, t]);

  const createNewThread = async (firstMessage: string): Promise<string | null> => {
    if (!user) return null;
    const { firestore } = initializeFirebase();
    const threadsCol = collection(firestore, 'users', user.uid, 'assistantThreads');
    const newThreadDoc = await addDoc(threadsCol, {
      ownerId: user.uid,
      title: firstMessage.slice(0, 60) || t('assistant_new_conversation_title'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      archived: false,
    });
    return newThreadDoc.id;
  };

  const addUserMessage = async (threadId: string, text: string) => {
    if (!user) return;
    const { firestore } = initializeFirebase();
    const msgsCol = collection(firestore, 'users', user.uid, 'assistantThreads', threadId, 'messages');
    await addDoc(msgsCol, {
      role: 'user',
      content: text,
      createdAt: serverTimestamp(),
      status: 'submitted',
    });
    const threadRef = doc(firestore, 'users', user.uid, 'assistantThreads', threadId);
    await updateDoc(threadRef, { updatedAt: serverTimestamp() });
  };
  
  const addAssistantMessage = async (threadId: string, response: AssistantOutput) => {
    if (!user) return;
    const { firestore } = initializeFirebase();
    const msgsCol = collection(firestore, 'users', user.uid, 'assistantThreads', threadId, 'messages');
    
    const payload: any = {
        role: 'assistant',
        content: response.content,
        type: response.type,
        status: response.type === 'error' ? 'error' : 'completed',
        createdAt: serverTimestamp(),
    };

    if (response.quiz && Array.isArray(response.quiz) && response.quiz.length > 0) {
        payload.quiz = response.quiz.map((q: any) => ({...q, quizId: `${threadId}-${Date.now()}-${Math.random()}`}));
    }
    if (response.suggestions && Array.isArray(response.suggestions) && response.suggestions.length > 0) {
        payload.suggestions = response.suggestions;
    }

    await addDoc(msgsCol, payload);

    const threadRef = doc(firestore, 'users', user.uid, 'assistantThreads', threadId);
    await updateDoc(threadRef, { updatedAt: serverTimestamp() });
  };
    
  // Use a ref to manage the thread ID across renders without causing re-renders itself.
  const threadIdRef = useRef(currentThreadId);
  useEffect(() => {
    threadIdRef.current = currentThreadId;
  }, [currentThreadId]);

  const handleSubmit = useCallback(async (text: string, forcedIntent?: AssistantInput['forcedIntent']) => {
    if (!text.trim() || !user || !profile) return;

    setInput('');
    setIsLoading(true);

    try {
      let threadId = threadIdRef.current;
      if (!threadId) {
        const newThreadId = await createNewThread(text);
        if (!newThreadId) throw new Error("Failed to create a new thread.");
        threadId = newThreadId;
        // Update state to trigger re-fetch of messages for the new thread
        setCurrentThreadId(newThreadId); 
      }
      
      await addUserMessage(threadId, text);
      
      const getSafeTitle = (title: any) => typeof title === 'object' ? title[language] : title;
      const getSafeTranscript = (transcript: any) => {
          if (!transcript) return '';
          if (typeof transcript === 'string') return transcript;
          if (typeof transcript === 'object' && transcript.vi) return transcript.vi;
          if (typeof transcript === 'object' && transcript.en) return transcript.en;
          return '';
      }

      const assistantInput: AssistantInput = {
        userId: user.uid,
        userProfile: { 
            role: profile.role,
            ageRange: profile.ageRange,
            experience: profile.experience,
            profession: profile.profession
        },
        query: text,
        contextType,
        contextData: {
          course: course ? { id: course.id, title: getSafeTitle(course.title), description: getSafeTitle(course.description), level: course.level } : undefined,
          lesson: lesson ? { ...lesson, title: getSafeTitle(lesson.title), transcript: getSafeTranscript(lesson.transcript) } : undefined,
        },
        forcedIntent,
        chatHistory: messages
            .filter(m => m.id !== 'initial') // Exclude initial prompt
            .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
        language: language,
      };

      // Call the API route instead of the server action
      const apiResponse = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(assistantInput),
      });

      if (!apiResponse.ok) {
          const errorBody = await apiResponse.json();
          throw new Error(errorBody.content || `API request failed with status ${apiResponse.status}`);
      }

      const response: AssistantOutput = await apiResponse.json();
      
      await addAssistantMessage(threadId, response);
      
      if (response.type === 'summary' && onSummaryGenerated) {
        onSummaryGenerated(response);
      }

    } catch (error: any) {
      console.error('Assistant flow error:', error);
      const currentThread = threadIdRef.current;
      if (currentThread) {
        await addAssistantMessage(currentThread, {
            type: 'error',
            content: t('assistant_error_message', { error: error.message }),
            quiz: [],
            suggestions: []
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, [user, profile, contextType, course, lesson, onSummaryGenerated, messages, t, language]);

  const handleFormSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    handleSubmit(input);
  };
  
  useEffect(() => {
    const quickAction = async (prompt: string, intent?: AssistantInput['forcedIntent']) => {
        onOpenChange(true);
        // Use a timeout to ensure the sheet is open before submitting
        setTimeout(() => {
            handleSubmit(prompt, intent);
        }, 100);
    };
    handleExternalSubmit(quickAction);
  }, [handleSubmit, onOpenChange, handleExternalSubmit]);

  const handleCheckAnswer = (quizId: string) => {
    setCheckedAnswers(prev => new Set(prev).add(quizId));
  }

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:w-[480px] p-0 flex flex-col">
        <SheetHeader className="p-6 pb-2">
          <SheetTitle className="flex items-center gap-2">
            <Sparkles className="text-primary" />
            HioTutor Assistant
          </SheetTitle>
          <SheetDescription>
            {t('assistant_description')}
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-6" ref={scrollAreaRef}>
          <div className="space-y-4">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex gap-3 text-sm ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {message.role === 'assistant' && <Sparkles className="w-5 h-5 text-primary flex-shrink-0" />}
                <div
                  className={`rounded-lg px-4 py-2 max-w-full ${
                    message.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted'
                  }`}
                >
                    {message.type === 'error' && (
                        <div className="flex items-center gap-2 text-destructive">
                            <AlertCircle className="w-4 h-4"/>
                            <p>{message.content}</p>
                        </div>
                    )}
                    {message.type !== 'error' && <div className="prose prose-sm dark:prose-invert max-w-none break-words overflow-x-hidden" dangerouslySetInnerHTML={{ __html: message.content }} />}
                    
                    {message.type === 'suggestion' && message.suggestions && (
                        <div className="mt-4 flex flex-wrap gap-2">
                            {message.suggestions.map((sug, i) => (
                                sug.link ? (
                                    <Button key={i} variant="outline" size="sm" asChild>
                                        <a href={sug.link}>{sug.title}</a>
                                    </Button>
                                ) : (
                                    <Button key={i} variant="outline" size="sm" onClick={() => handleSubmit(sug.prompt || sug.title, sug.action as AssistantInput['forcedIntent'])}>
                                        {sug.title}
                                    </Button>
                                )
                            ))}
                        </div>
                    )}
                     {message.type === 'quiz' && message.quiz && (
                        <div className="mt-4 space-y-4">
                            {message.quiz.map((q, i) => {
                                const isChecked = checkedAnswers.has(q.quizId);
                                const selected = selectedAnswers[q.quizId];
                                const isCorrect = selected?.split('.')[0] === q.correctAnswer;

                                return (
                                    <div key={q.quizId} className="p-3 bg-background rounded-md border">
                                        <p className="font-semibold">{i+1}. {q.question}</p>
                                        <div className="mt-2 flex flex-col space-y-2">
                                            {q.options.map((opt: string) => {
                                                const isSelected = selected === opt;
                                                const isCorrectAnswer = opt.split('.')[0] === q.correctAnswer;
                                                
                                                return (
                                                <Button
                                                    key={opt}
                                                    variant="outline"
                                                    size="sm"
                                                    className={cn("justify-start text-left h-auto py-2 whitespace-normal",
                                                        isSelected && "ring-2 ring-primary",
                                                        isChecked && isCorrectAnswer && "bg-green-100 border-green-300 text-green-800 hover:bg-green-200",
                                                        isChecked && isSelected && !isCorrectAnswer && "bg-red-100 border-red-300 text-red-800 hover:bg-red-200"
                                                    )}
                                                    onClick={() => !isChecked && setSelectedAnswers(prev => ({...prev, [q.quizId]: opt}))}
                                                    disabled={isChecked}
                                                >
                                                    {isChecked && (
                                                        isCorrectAnswer ? <Check className="mr-2 h-4 w-4"/> : (isSelected && <X className="mr-2 h-4 w-4"/>)
                                                    )}
                                                    {opt}
                                                </Button>
                                            )})}
                                        </div>
                                        {isChecked ? (
                                            <div className="mt-3 text-xs p-2 bg-muted rounded-md">
                                                <strong>{isCorrect ? t('quiz_correct') : t('quiz_incorrect')}</strong>
                                                <p>{t('quiz_correct_answer_is', { answer: q.correctAnswer })}</p>
                                                <p className="mt-1">{q.explanation}</p>
                                            </div>
                                        ) : (
                                            selected && <Button size="sm" className="mt-3 w-full" onClick={() => handleCheckAnswer(q.quizId)}>{t('quiz_check_answer')}</Button>
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>
              </div>
            ))}
             {isLoading && (
                <div className="flex justify-start">
                    <div className="rounded-lg px-4 py-2 bg-muted flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                        <span className="text-muted-foreground text-sm">{t('assistant_thinking')}</span>
                    </div>
                </div>
            )}
          </div>
        </div>
        <div className="p-4 border-t bg-background">
          <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('assistant_placeholder')}
              className="min-h-[40px] max-h-24 resize-none"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleFormSubmit();
                }
              }}
            />
            <Button type="submit" id="ai-submit-button" size="icon" disabled={isLoading || !input.trim()}>
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}


// --------- FAB Logic ---------

interface AssistantFABProps {
  contextType: 'dashboard' | 'lesson' | 'course';
  course?: Course;
  lesson?: Module;
  onSummaryGenerated?: (response: AssistantOutput) => void;
  className?: string;
}

export const AssistantFAB = forwardRef(function AssistantFAB({ contextType, course, lesson, onSummaryGenerated, className }: AssistantFABProps, ref) {
  const [isOpen, setIsOpen] = useState(false);
  const { t } = useTranslation();
  const quickActionFn = useRef<(prompt: string, intent?: AssistantInput['forcedIntent']) => Promise<void>>();

  useImperativeHandle(ref, () => ({
    handleQuickAction: async (prompt: string, intent?: AssistantInput['forcedIntent']) => {
      if (quickActionFn.current) {
        await quickActionFn.current(prompt, intent);
      }
    }
  }));

  return (
    <>
      <Button
        onClick={() => setIsOpen(true)}
        className={cn(
            "fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-lg z-20 md:bottom-6",
            className
        )}
        size="icon"
        variant="secondary"
      >
        <Sparkles className="h-6 w-6" />
        <span className="sr-only">{t('assistant_open_button_sr')}</span>
      </Button>
      <AssistantPanel
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        contextType={contextType}
        course={course}
        lesson={lesson}
        handleExternalSubmit={(fn) => { quickActionFn.current = fn; }}
        onSummaryGenerated={onSummaryGenerated}
      />
    </>
  );
});

    