'use client';

import { Logo } from "@/components/logo";

export default function AppointmentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-background p-4">
      <div className="w-full max-w-2xl space-y-6">
        <Logo className="justify-center" />
        {children}
      </div>
    </main>
  );
}
