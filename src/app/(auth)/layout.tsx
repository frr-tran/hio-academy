'use client';
import { AuthLanguageSwitcher } from '@/components/auth/auth-language-switcher';
import { Logo } from "@/components/logo";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-background p-4">
      <AuthLanguageSwitcher />
      <div className="w-full max-w-md space-y-6">
        <Logo className="justify-center" />
        {children}
      </div>
    </main>
  );
}