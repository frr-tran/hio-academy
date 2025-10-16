'use client';

import React, { useEffect, useRef } from 'react';
import Quill from 'quill';
import 'quill/dist/quill.snow.css';
import { cn } from '@/lib/utils';

// Define the props for the RichTextEditor component
interface RichTextEditorProps {
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  [key: string]: any; // Allow other props
}

export const RichTextEditor = React.forwardRef<HTMLDivElement, RichTextEditorProps>(
  ({ value, onChange, placeholder = "Viết một cái gì đó tuyệt vời...", className, ...props }, ref) => {
    const editorRef = useRef<HTMLDivElement>(null);
    const quillRef = useRef<Quill | null>(null);

    useEffect(() => {
      if (editorRef.current && !quillRef.current) {
        const quill = new Quill(editorRef.current, {
          theme: 'snow',
          modules: {
            toolbar: [
              [{ header: [1, 2, 3, false] }],
              ['bold', 'italic', 'underline', 'strike', 'blockquote'],
              [{ list: 'ordered' }, { list: 'bullet' }, { indent: '-1' }, { indent: '+1' }],
              ['link', 'image'],
              ['clean'],
            ],
          },
          placeholder,
        });

        quillRef.current = quill;

        // Set initial value
        if (value) {
          quill.clipboard.dangerouslyPasteHTML(value);
        }

        // Listen for changes
        quill.on('text-change', (delta, oldDelta, source) => {
          if (source === 'user') {
            const html = quill.root.innerHTML;
            if (onChange) {
              // Sometimes quill returns '<p><br></p>' for an empty editor
              onChange(html === '<p><br></p>' ? '' : html);
            }
          }
        });
      }

      return () => {
        if (quillRef.current) {
          // Clean up listeners
          quillRef.current.off('text-change');
        }
      };
    }, [onChange, placeholder, value]);

    // Handle external value changes
    useEffect(() => {
      const quill = quillRef.current;
      if (quill) {
        // Avoid re-setting the content if it's the same, to prevent cursor jumps
        if (quill.root.innerHTML !== value && value !== undefined) {
          const selection = quill.getSelection();
          quill.clipboard.dangerouslyPasteHTML(value || '');
          if (selection) {
            // Try to restore cursor position
             quill.setSelection(selection.index, selection.length, 'silent');
          }
        } else if (value === '' && quill.root.innerHTML !== '<p><br></p>') {
            quill.setText('');
        }
      }
    }, [value]);

    return (
      <div
        className={cn(
          'bg-background rounded-md border border-input text-base ring-offset-background focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 [&_.ql-container]:min-h-[150px] [&_.ql-container]:rounded-b-md [&_.ql-container]:text-base [&_.ql-toolbar]:rounded-t-md [&_.ql-toolbar]:border-input',
          className
        )}
      >
        <div ref={editorRef} {...props} />
      </div>
    );
  }
);

RichTextEditor.displayName = 'RichTextEditor';
