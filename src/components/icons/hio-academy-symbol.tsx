'use client';

import { cn } from "@/lib/utils";

export function HioAcademySymbol({ className }: { className?: string }) {
    return (
        <svg
            className={cn("w-16 h-16", className)}
            viewBox="0 0 54 54"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
        >
            <path
                d="M3.375 27C3.375 14.1363 14.1363 3.375 27 3.375C39.8637 3.375 50.625 14.1363 50.625 27C50.625 39.8637 39.8637 50.625 27 50.625C14.1363 50.625 3.375 39.8637 3.375 27Z"
                stroke="currentColor"
                strokeWidth="4.5"
            />
            <path
                d="M27 50.625C20.375 46.4375 16.875 37.125 16.875 27C16.875 16.875 20.375 7.5625 27 3.375"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                d="M16.875 27C21.9375 30.375 28.125 33.75 37.125 33.75C42.8156 33.75 45.4219 32.2031 47.25 30.375"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                d="M47.25 23.625C45.4219 21.7969 42.8156 20.25 37.125 20.25C28.125 20.25 21.9375 23.625 16.875 27"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}
