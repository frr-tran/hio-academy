'use client';

// This file is now redundant because the logic has been moved to 
// src/app/(dashboard)/courses/[id]/layout.tsx to manage state
// at a higher level. This new layout wraps the entire course section,
// including the lessons. We can keep this file simple or remove it.
// For now, we'll just pass children through.

import React from 'react';

export default function LessonsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
