'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import 'react-quill/dist/quill.snow.css'; // Import styles
import { cn } from '@/lib/utils';
import { Skeleton } from './skeleton';

// Dynamically import ReactQuill to ensure it's only loaded on the client-side
const ReactQuill = dynamic(() => import('react-quill'), { 
    ssr: false,
    loading: () => <Skeleton className="h-[200px] w-full rounded-md" />
});

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

const modules = {
  toolbar: [
    [{ 'header': [1, 2, 3, false] }],
    ['bold', 'italic', 'underline', 'strike', 'blockquote'],
    [{'list': 'ordered'}, {'list': 'bullet'}, {'indent': '-1'}, {'indent': '+1'}],
    ['link', 'image'],
    ['clean']
  ],
};

const formats = [
  'header',
  'bold', 'italic', 'underline', 'strike', 'blockquote',
  'list', 'bullet', 'indent',
  'link', 'image'
];

export const RichTextEditor = React.forwardRef<HTMLDivElement, RichTextEditorProps>(
    ({ value, onChange, className }, ref) => {
    
    return (
      <div className={cn('bg-background rounded-md border border-input text-base ring-offset-background focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 [&_.ql-container]:min-h-[150px] [&_.ql-container]:text-base [&_.ql-toolbar]:rounded-t-md', className)} ref={ref}>
        <ReactQuill
          theme="snow"
          value={value}
          onChange={onChange}
          modules={modules}
          formats={formats}
          placeholder="Viết một cái gì đó tuyệt vời..."
        />
      </div>
    );
  }
);

RichTextEditor.displayName = 'RichTextEditor';
