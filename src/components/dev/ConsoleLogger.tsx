'use client';

import { useState, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { X, Trash2, Terminal } from 'lucide-react';

interface LogEntry {
  type: 'log' | 'error' | 'warn' | 'info' | 'debug';
  message: string;
  timestamp: string;
}

function formatMessage(args: any[]): string {
    return args.map(arg => {
      if (typeof arg === 'object' && arg !== null) {
        try {
          // A more robust stringifier that handles cyclic objects
          const cache = new Set();
          return JSON.stringify(arg, (key, value) => {
            if (typeof value === 'object' && value !== null) {
              if (cache.has(value)) {
                return '[Circular Reference]';
              }
              cache.add(value);
            }
            return value;
          }, 2);
        } catch (e) {
          // Fallback for unserializable objects
          if (arg instanceof Error) {
            return `Error: ${arg.message}\n${arg.stack}`;
          }
          return `[Unserializable Object: ${Object.prototype.toString.call(arg)}]`;
        }
      }
      return String(arg);
    }).join(' ');
};

export function ConsoleLogger() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isVisible, setIsVisible] = useState(true);
  const logsContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const originalConsole = { ...console };
    
    const addLog = (type: LogEntry['type'], message: string) => {
        const timestamp = new Date().toLocaleTimeString();
        const newLog = { type, message, timestamp };
        setLogs(prevLogs => [newLog, ...prevLogs].slice(0, 100)); // Keep last 100 logs
    }

    const intercept = (type: LogEntry['type']) => (...args: any[]) => {
      addLog(type, formatMessage(args));
      originalConsole[type](...args);
    };

    console.log = intercept('log');
    console.error = intercept('error');
    console.warn = intercept('warn');
    console.info = intercept('info');
    console.debug = intercept('debug');

    const onError = (e: ErrorEvent) => {
        addLog('error', `[window.onerror] ${e.message} @ ${e.filename}:${e.lineno}:${e.colno}`);
    };

    const onRejection = (e: PromiseRejectionEvent) => {
        addLog('error', `[unhandledrejection] ${formatMessage([e.reason])}`);
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);

    return () => {
      Object.assign(console, originalConsole); // Restore original console functions
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTop = 0;
    }
  }, [logs]);

  if (!isVisible) {
    return (
      <button
        onClick={() => setIsVisible(true)}
        className="fixed bottom-4 right-4 z-50 p-3 bg-primary text-primary-foreground rounded-full shadow-lg"
        aria-label="Show Console"
      >
        <Terminal size={24} />
      </button>
    );
  }

  const getLogClass = (type: LogEntry['type']) => {
    switch (type) {
      case 'error': return 'text-red-400';
      case 'warn': return 'text-yellow-400';
      case 'info': return 'text-blue-400';
      case 'debug': return 'text-purple-400';
      default: return 'text-gray-300';
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 w-full max-w-lg h-64 bg-gray-900/90 backdrop-blur-sm text-white rounded-lg shadow-2xl flex flex-col font-mono text-xs">
      <div className="flex items-center justify-between p-2 bg-gray-800/80 border-b border-gray-700">
        <h3 className="font-bold">Console Log</h3>
        <div className="flex items-center gap-2">
            <button
                onClick={() => setLogs([])}
                className="p-1 hover:bg-gray-700 rounded"
                aria-label="Clear logs"
            >
                <Trash2 size={14} />
            </button>
            <button
                onClick={() => setIsVisible(false)}
                className="p-1 hover:bg-gray-700 rounded"
                aria-label="Hide console"
            >
                <X size={16} />
            </button>
        </div>
      </div>
      <div ref={logsContainerRef} className="flex-1 overflow-y-auto p-2 space-y-1">
        {logs.map((log, index) => (
          <div key={index} className={cn('whitespace-pre-wrap break-words', getLogClass(log.type))}>
            <span className="text-gray-500 mr-2">{log.timestamp}</span>
            <span className="ml-2">{log.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
