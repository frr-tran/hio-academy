'use client';

import { useState } from 'react';
import { BrainCircuit } from 'lucide-react';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import { AssistantPanel } from './assistant-panel';
import { useParams } from 'next/navigation';

export function AssistantTrigger() {
  const [isOpen, setIsOpen] = useState(false);
  const params = useParams();
  
  // Determine context based on URL params
  const contextType = params.slug ? 'lesson' : params.id ? 'course' : 'dashboard';

  return (
    <>
      <SidebarMenuButton tooltip="Trợ lý AI" onClick={() => setIsOpen(true)}>
        <BrainCircuit />
        <span>Trợ lý AI</span>
      </SidebarMenuButton>
      <AssistantPanel 
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        contextType={contextType}
      />
    </>
  );
}
