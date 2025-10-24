'use client';

import { useState, useRef } from 'react';
import { BrainCircuit, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AssistantPanel } from './assistant-panel';
import { Course, Module } from '@/firebase/courses';

interface AssistantFABProps {
  contextType: 'dashboard' | 'lesson' | 'course';
  course?: Course;
  lesson?: Module;
}

export function AssistantFAB({ contextType, course, lesson }: AssistantFABProps) {
  const [isOpen, setIsOpen] = useState(false);
  const quickActionRef = useRef<(prompt: string) => Promise<void>>();

  const handleQuickAction = async (prompt: string) => {
    if (quickActionRef.current) {
        await quickActionRef.current(prompt);
    }
  };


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
        handleQuickAction={quickActionRef as any}
      />
    </>
  );
}
