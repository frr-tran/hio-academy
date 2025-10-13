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
import { Skeleton } from '@/components/ui/skeleton';
import { LayoutDashboard, Users, Loader2, BookCopy, BookOpen } from 'lucide-react';
import { UserButton } from '@/components/dashboard/user-button';
import { Logo } from '@/components/logo';
import { useTranslation } from '@/hooks/use-translation';

function dumpAny(v: any) {
  const base: any = {
    typeof: typeof v,
    toString: Object.prototype.toString.call(v),
    constructor: v?.constructor?.name ?? null,
  };
  try { base.keys = Object.keys(v); } catch {}
  try { base.json = JSON.stringify(v); } catch {}
  if (v instanceof Error) base.error = { name: v.name, message: v.message, stack: v.stack };
  // thu thập các props thường gặp từ SDK
  base.code = v?.code; base.message = v?.message; base.stack = v?.stack;
  return base;
}

export function GlobalErrorTrap() {
  useEffect(() => {
    const onErr = (e: ErrorEvent) => {
      console.group('[window.error]');
      console.log('detail:', dumpAny(e.error));
      console.log('filename:', e.filename, 'line:', e.lineno, 'col:', e.colno);
      console.trace('stack at window.error');
      console.groupEnd();
    };
    const onRej = (e: PromiseRejectionEvent) => {
      console.group('[unhandledrejection]');
      console.log('reason dump:', dumpAny(e.reason));
      console.log('raw event:', e);
      console.trace('stack at unhandledrejection');
      console.groupEnd();
      // e.preventDefault(); // bật nếu overlay che log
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
  const { t } = useTranslation();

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
    { href: '/dashboard', labelKey: 'dashboard', icon: LayoutDashboard, roles: ['user', 'teacher', 'admin'] },
    { href: '/courses', labelKey: 'courses', icon: BookOpen, roles: ['user'] },
    { href: '/admin/users', labelKey: 'users', icon: Users, roles: ['admin'] },
    { href: '/admin/courses', labelKey: 'course_management', icon: BookCopy, roles: ['teacher', 'admin'] },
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
                  isActive={
                    (item.href === '/dashboard' && pathname === '/dashboard') ||
                    (item.href !== '/dashboard' && pathname.startsWith(item.href))
                  }
                  tooltip={t(item.labelKey)}
                >
                  <Link href={item.href}>
                    <item.icon />
                    <span>{t(item.labelKey)}</span>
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
