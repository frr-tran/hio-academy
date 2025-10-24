'use client';

import { useState, useRef, forwardRef, useImperativeHandle } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AssistantPanel } from './assistant-panel';
import { Course, Module } from '@/firebase/courses';

interface AssistantFABProps {
  contextType: 'dashboard' | 'lesson' | 'course';
  course?: Course;
  lesson?: Module;
}

export const AssistantFAB = forwardRef(function AssistantFAB({ contextType, course, lesson }: AssistantFABProps, ref) {
  const [isOpen, setIsOpen] = useState(false);
  const quickActionFn = useRef<(prompt: string) => Promise<void>>();

  useImperativeHandle(ref, () => ({
    handleQuickAction: async (prompt: string) => {
      if (quickActionFn.current) {
        await quickActionFn.current(prompt);
      }
    }
  }));

  return (
    <>
      <Button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-lg z-20"
        size="icon"
        variant="secondary"
      >
        <Sparkles className="h-6 w-6" />
        <span className="sr-only">Mở Trợ lý AI</span>
      </Button>
      <AssistantPanel
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        contextType={contextType}
        course={course}
        lesson={lesson}
        onQuickAction={(fn) => { quickActionFn.current = fn; }}
      />
    </>
  );
});
