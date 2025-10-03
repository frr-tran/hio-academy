'use client';
import React from 'react';

export class DebugErrorBoundary extends React.Component<
  { name?: string; children: React.ReactNode },
  { error?: any }
> {
  state = { error: undefined as any };

  static getDerivedStateFromError(error: any) { return { error }; }

  componentDidCatch(error: any, info: React.ErrorInfo) {
    console.group(`[ErrorBoundary:${this.props.name ?? 'root'}]`);
    console.error('error:', error);
    console.log('componentStack:\n', info.componentStack);
    console.groupEnd();
  }

  render() {
    if (this.state.error) {
      return (
        <div className="p-4 bg-red-50 text-red-700 rounded">
          <b>Crash in {this.props.name ?? 'section'}</b>
          <pre className="mt-2 text-xs whitespace-pre-wrap">
            {String(this.state.error?.message ?? this.state.error)}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}
