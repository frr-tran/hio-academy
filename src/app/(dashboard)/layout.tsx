'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarTrigger,
  SidebarInset,
  SidebarRail,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { LayoutDashboard, Users, Loader2, BookCopy, BookOpen } from 'lucide-react';
import { UserButton } from '@/components/dashboard/user-button';
import { Logo } from '@/components/logo';

function detail(v: any) {
  try {
    if (v instanceof Error) return { name: v.name, message: v.message, stack: v.stack };
    return { type: typeof v, value: v, json: JSON.stringify(v, null, 2) };
  } catch { return { type: typeof v, value: v }; }
}

export function GlobalErrorTrap() {
  useEffect(() => {
    const onErr = (e: ErrorEvent) => {
      console.error('[window.error]', detail(e.error), { filename: e.filename, lineno: e.lineno, colno: e.colno });
    };
    const onRej = (e: PromiseRejectionEvent) => {
      // Avoid React swallowing the details
      const info = detail(e.reason);
      console.error('[unhandledrejection]', info, e);
      // Optional: stop browser default so overlay doesn’t hide logs
      // e.preventDefault();
      // Re-wrap null/undefined/string into Error so stacks appear
      if (!(e.reason instanceof Error)) {
        const wrapped = new Error(`Non-Error rejection: ${String(e.reason)}`);
        console.error('[wrapped rejection]', wrapped.stack);
      }
    };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  }, []);
  return null;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, role, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  React.useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const navItems = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['user', 'teacher'] },
    { href: '/courses', label: 'Courses', icon: BookOpen, roles: ['user', 'teacher'] },
    { href: '/admin/dashboard', label: 'User Management', icon: Users, roles: ['admin'] },
    { href: '/admin/courses', label: 'Course Management', icon: BookCopy, roles: ['teacher', 'admin'] },
  ];

  return (
    <SidebarProvider>
      <GlobalErrorTrap />
      <Sidebar>
        <SidebarRail />
        <SidebarHeader>
          <Logo />
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            {navItems.filter(item => item.roles.includes(role!)).map((item) => (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  asChild
                  isActive={pathname.startsWith(item.href)}
                  tooltip={item.label}
                >
                  <Link href={item.href}>
                    <item.icon />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter>
          <UserButton />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="flex h-14 items-center gap-4 border-b bg-card px-4 lg:h-[60px] lg:px-6">
          <SidebarTrigger className="md:hidden" />
          <div className="w-full flex-1">
            {/* Header content can go here if needed */}
          </div>
          <div className="md:hidden">
            <UserButton />
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
