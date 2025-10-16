'use client';

import React, { useEffect } from 'react';
import { useQuill } from 'react-quilljs';
import 'quill/dist/quill.snow.css';
import { cn } from '@/lib/utils';
import { Skeleton } from './skeleton';

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

const modules = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ['bold', 'italic', 'underline', 'strike', 'blockquote'],
    [{ list: 'ordered' }, { list: 'bullet' }, { indent: '-1' }, { indent: '+1' }],
    ['link', 'image'],
    ['clean'],
  ],
};

const formats = [
  'header',
  'bold', 'italic', 'underline', 'strike', 'blockquote',
  'list', 'bullet', 'indent',
  'link', 'image',
];

export const RichTextEditor = React.forwardRef<HTMLDivElement, RichTextEditorProps>(
  ({ value, onChange, className }, ref) => {
    const { quill, quillRef } = useQuill({
      modules,
      formats,
      placeholder: "Viết một cái gì đó tuyệt vời...",
      theme: 'snow',
    });

    useEffect(() => {
      if (quill) {
        // Set initial value
        if (value && quill.root.innerHTML !== value) {
            quill.clipboard.dangerouslyPasteHTML(value);
        }

        const handler = (delta: any, oldDelta: any, source: string) => {
          if (source === 'user') {
            onChange(quill.root.innerHTML);
          }
        };
        
        quill.on('text-change', handler);
        
        return () => {
          quill.off('text-change', handler);
        };
      }
    }, [quill, value, onChange]);

    // For Skeleton loading state
    if (!quill) {
        return <Skeleton className="h-[200px] w-full rounded-md" />;
    }

    return (
      <div
        className={cn(
          'bg-background rounded-md border border-input text-base ring-offset-background focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 [&_.ql-container]:min-h-[150px] [&_.ql-container]:text-base [&_.ql-toolbar]:rounded-t-md',
          className
        )}
      >
        <div ref={quillRef} />
      </div>
    );
  }
);

RichTextEditor.displayName = 'RichTextEditor';
