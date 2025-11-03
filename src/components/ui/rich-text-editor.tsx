'use client';

import React, { useEffect, useRef } from 'react';
import Quill from 'quill';
import 'quill/dist/quill.snow.css';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';

// Define the props for the RichTextEditor component
interface RichTextEditorProps {
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  [key: string]: any; // Allow other props
}

export const RichTextEditor = React.forwardRef<HTMLDivElement, RichTextEditorProps>(
  ({ value, onChange, placeholder, className, ...props }, ref) => {
    const editorRef = useRef<HTMLDivElement>(null);
    const quillRef = useRef<Quill | null>(null);
    const { t } = useTranslation();
    const translatedPlaceholder = placeholder ? t(placeholder) : t('write_something_great');

    // Initialize Quill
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
          placeholder: translatedPlaceholder,
        });
        quillRef.current = quill;

        // Set initial value
        if (value) {
          const delta = quill.clipboard.convert(value);
          quill.setContents(delta, 'silent');
        }

        // Listen for changes and call onChange prop
        quill.on('text-change', (delta, oldDelta, source) => {
          if (source === 'user') {
            const html = quill.root.innerHTML;
            if (onChange) {
              // When the editor is empty, Quill might return '<p><br></p>'.
              // We'll treat this as an empty string.
              onChange(html === '<p><br></p>' ? '' : html);
            }
          }
        });
      }
    }, [onChange, translatedPlaceholder, value]);

    // Handle external value changes (e.g., from react-hook-form's reset)
    useEffect(() => {
      const quill = quillRef.current;
      if (quill) {
        // Only update if the external value is different from the editor's content
        // to prevent cursor jumps and unnecessary re-renders.
        const editorHtml = quill.root.innerHTML;
        const isValueEmpty = !value || value === '<p><br></p>';
        const isEditorEmpty = !editorHtml || editorHtml === '<p><br></p>';

        if (isValueEmpty && !isEditorEmpty) {
          quill.setText('', 'silent');
        } else if (value !== editorHtml) {
            // Check to avoid overwriting user's input
            const selection = quill.getSelection();
            quill.clipboard.dangerouslyPasteHTML(value || '');
            if (selection) {
                // Restore cursor position after update
                quill.setSelection(selection.index, selection.length, 'silent');
            }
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
