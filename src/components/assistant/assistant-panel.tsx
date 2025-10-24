'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { useAuth } from '@/hooks/use-auth';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Loader2, Send, Sparkles, AlertCircle } from 'lucide-react';
import { assistantFlow } from '@/ai/flows/assistant-flow';
import { AssistantInput } from '@/ai/flows/assistant-schemas';
import { Course, Module } from '@/firebase/courses';
import { addDoc, collection, serverTimestamp, getFirestore } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';

type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  type?: 'summary' | 'suggestion' | 'quiz' | 'clarification' | 'error';
  quiz?: any[];
  suggestions?: any[];
};

interface AssistantPanelProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  contextType: 'dashboard' | 'lesson' | 'course';
  course?: Course;
  lesson?: Module;
}

const getInitialMessage = (contextType: 'dashboard' | 'lesson' | 'course', course?: Course, lesson?: Module): Message => {
    let content = 'Chào bạn! Tôi là HioTutor. Tôi có thể giúp gì cho bạn hôm nay?';
    
    switch(contextType) {
        case 'dashboard':
            content = 'Chào mừng đến với HioAcademy! Tôi có thể giúp bạn tìm khóa học mới hoặc ôn tập kiến thức. Bạn muốn làm gì?';
            break;
        case 'course':
            content = `Chúng ta đang ở khóa học "${course?.title}". Bạn có muốn tóm tắt nội dung khóa học hay tìm bài học kế tiếp không?`;
            break;
        case 'lesson':
            content = `Chúng ta đang ở bài học "${lesson?.title}". Bạn có muốn tôi tóm tắt bài học này, hay tạo một bài kiểm tra nhanh không?`;
            break;
    }

    return {
        id: 'initial',
        role: 'assistant',
        content,
        type: 'clarification',
    };
};

export function AssistantPanel({ isOpen, onOpenChange, contextType, course, lesson }: AssistantPanelProps) {
  const { user, role } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [messages]);
  
  useEffect(() => {
    if(isOpen) {
        setMessages([getInitialMessage(contextType, course, lesson)]);
    }
  }, [isOpen, contextType, course, lesson]);

  const saveLog = useCallback(async (prompt: string, response: any) => {
    if (!user) return;
    try {
      const { firestore } = initializeFirebase();
      const logData = {
        prompt,
        response: JSON.stringify(response),
        contextType,
        contextId: lesson?.title || course?.id || 'dashboard',
        timestamp: serverTimestamp(),
      };
      await addDoc(collection(firestore, 'users', user.uid, 'assistant_logs'), logData);
    } catch (error) {
      console.error('Failed to save assistant log:', error);
    }
  }, [user, contextType, course, lesson]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || !user || !role) return;

    const userMessage: Message = { id: Date.now().toString(), role: 'user', content: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const assistantInput: AssistantInput = {
        userId: user.uid,
        userProfile: { role },
        query: input,
        contextType,
        contextData: {
          course: course ? { id: course.id, title: course.title, description: course.description, level: course.level } : undefined,
          lesson: lesson,
        },
      };

      const response = await assistantFlow(assistantInput);
      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response.content,
        type: response.type,
        quiz: response.quiz,
        suggestions: response.suggestions,
      };
      setMessages((prev) => [...prev, assistantMessage]);
      await saveLog(input, response);

    } catch (error) {
      console.error('Assistant flow error:', error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        type: 'error',
        content: 'Rất tiếc, đã có lỗi xảy ra. Vui lòng thử lại sau.',
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleSuggestionClick = (suggestion: string) => {
    setInput(suggestion);
    // Use a timeout to allow the input state to update before submitting
    setTimeout(() => {
        document.getElementById('ai-submit-button')?.click();
    }, 0);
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
            Trợ lý học tập cá nhân của bạn.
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
                  className={`rounded-lg px-4 py-2 ${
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
                    {message.type !== 'error' && <p className="whitespace-pre-wrap">{message.content}</p>}
                    
                    {message.type === 'suggestion' && message.suggestions && (
                        <div className="mt-4 space-y-2">
                            {message.suggestions.map((sug, i) => (
                                <Button key={i} variant="outline" size="sm" asChild>
                                    <a href={sug.link}>{sug.title}</a>
                                </Button>
                            ))}
                        </div>
                    )}
                     {message.type === 'quiz' && message.quiz && (
                        <div className="mt-4 space-y-4">
                            {message.quiz.map((q, i) => (
                                <div key={i} className="p-3 bg-background rounded-md border">
                                    <p className="font-semibold">{i+1}. {q.question}</p>
                                    <div className="mt-2 space-y-1 text-xs">
                                        {q.options.map((opt: string) => (
                                            <p key={opt} className="p-1">&bull; {opt}</p>
                                        ))}
                                    </div>
                                    <details className="mt-2 text-xs">
                                        <summary className="cursor-pointer font-medium">Xem đáp án</summary>
                                        <p className="p-2 bg-muted rounded-md mt-1"><strong>Đáp án đúng:</strong> {q.correctAnswer}. <br/>{q.explanation}</p>
                                    </details>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
              </div>
            ))}
             {isLoading && (
                <div className="flex justify-start">
                    <div className="rounded-lg px-4 py-2 bg-muted flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                        <span className="text-muted-foreground text-sm">HioTutor đang suy nghĩ...</span>
                    </div>
                </div>
            )}
          </div>
        </div>
        <div className="p-4 border-t bg-background">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi HioTutor điều gì đó..."
              className="min-h-[40px] max-h-24 resize-none"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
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
