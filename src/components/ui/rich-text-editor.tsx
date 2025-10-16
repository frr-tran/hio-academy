'use client';

import React, { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { Skeleton } from './skeleton';
import { cn } from '@/lib/utils';
import type { ReactQuillProps } from 'react-quill';

// Dynamically import ReactQuill to prevent SSR issues
const ReactQuill = dynamic(() => import('react-quill'), {
  ssr: false,
  loading: () => <Skeleton className="h-[200px] w-full rounded-md" />,
});

interface RichTextEditorProps extends ReactQuillProps {
  // We can add any custom props here if needed
}

export const RichTextEditor = React.forwardRef<HTMLDivElement, RichTextEditorProps>(
  ({ value, onChange, className, placeholder = "Viết một cái gì đó tuyệt vời...", ...props }, ref) => {
    const modules = useMemo(() => ({
      toolbar: [
        [{ header: [1, 2, 3, false] }],
        ['bold', 'italic', 'underline', 'strike', 'blockquote'],
        [{ list: 'ordered' }, { list: 'bullet' }, { indent: '-1' }, { indent: '+1' }],
        ['link', 'image'],
        ['clean'],
      ],
    }), []);

    const formats = [
      'header',
      'bold', 'italic', 'underline', 'strike', 'blockquote',
      'list', 'bullet', 'indent',
      'link', 'image',
    ];

    return (
      <div
        className={cn(
          'bg-background rounded-md border border-input text-base ring-offset-background focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 [&_.ql-container]:min-h-[150px] [&_.ql-container]:rounded-b-md [&_.ql-container]:text-base [&_.ql-toolbar]:rounded-t-md [&_.ql-toolbar]:border-input',
          className
        )}
      >
        <ReactQuill
          theme="snow"
          value={value}
          onChange={onChange}
          modules={modules}
          formats={formats}
          placeholder={placeholder}
          {...props}
        />
      </div>
    );
  }
);

RichTextEditor.displayName = 'RichTextEditor';
