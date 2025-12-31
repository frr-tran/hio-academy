
'use client';

import React from 'react';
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
  SidebarRail,
} from '@/components/ui/sidebar';
import { Loader2, LayoutDashboard, Users, BookCopy, BookOpen, Route, Award, ClipboardPen, FileCheck, Workflow, CalendarDays, PanelTopOpen, Bell, Settings, FileArchive } from 'lucide-react';
import { UserButton } from '@/components/dashboard/user-button';
import { Logo } from '@/components/logo';
import { useTranslation } from '@/hooks/use-translation';
import { ShapeDeco } from '@/components/shape-deco';
import { getUserOnboardingStatus } from '@/firebase/auth';
import { NotificationBell } from '@/components/dashboard/notification-bell';
import { MobileBottomNav } from '@/components/dashboard/mobile-bottom-nav';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, role, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useTranslation();
  const isMobile = useIsMobile();

  React.useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
      return;
    }
    if(!loading && user && role === 'user' && !pathname.startsWith('/onboarding')) {
      getUserOnboardingStatus(user.uid).then(completed => {
        if(!completed) {
          router.replace('/onboarding');
        }
      })
    }

  }, [user, loading, role, router, pathname]);

  if (loading || !user) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Do not render sidebar for onboarding page
  if (pathname.startsWith('/onboarding')) {
    return (
        <main className="flex min-h-screen w-full items-center justify-center bg-background p-4">
            <div className="w-full max-w-md space-y-6">
                {children}
            </div>
        </main>
    );
  }


  const navItems = [
    { href: '/dashboard', labelKey: 'dashboard', icon: LayoutDashboard, roles: ['user', 'teacher', 'admin'] },
    { href: '/courses', labelKey: 'courses', icon: BookOpen, roles: ['user'] },
    { href: '/certificates', labelKey: 'certificates', icon: Award, roles: ['user'] },
    { href: '/notifications', labelKey: 'notifications', icon: Bell, roles: ['user'] },
    { href: '/admin/users', labelKey: 'users', icon: Users, roles: ['admin'] },
    { href: '/admin/courses', labelKey: 'course_management', icon: BookCopy, roles: ['teacher', 'admin'] },
    { href: '/admin/course-flows', labelKey: 'course_flows', icon: Workflow, roles: ['teacher', 'admin'] },
    { href: '/admin/appointment-settings', labelKey: 'appointment_settings', icon: Settings, roles: ['admin', 'teacher'] },
    { href: '/admin/popups', labelKey: 'popups', icon: PanelTopOpen, roles: ['admin', 'teacher'] },
    { href: '/admin/submission-templates', labelKey: 'submission_templates', icon: FileArchive, roles: ['admin', 'teacher'] },
    { href: '/admin/submissions', labelKey: 'submissions', icon: FileCheck, roles: ['admin', 'teacher'] },
    { href: '/admin/learning-paths', labelKey: 'learning_paths', icon: Route, roles: ['admin', 'teacher'] },
    { href: '/admin/appointments', labelKey: 'appointments', icon: CalendarDays, roles: ['admin', 'teacher'] },
    { href: '/admin/certificates', labelKey: 'certificates', icon: Award, roles: ['admin'] },
  ];

  const mainNavPaths = ['/dashboard', '/courses', '/certificates', '/profile', '/notifications'];
  const showMobileNav = role === 'user' && isMobile && mainNavPaths.some(p => pathname.startsWith(p) || p === pathname);
  
  const showSidebar = !isMobile || (role !== 'user');

  return (
    <SidebarProvider>
        {showSidebar && (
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
                {/* The UserButton in the footer is now removed */}
            </Sidebar>
        )}
      <div className={cn("relative flex-1 flex-col overflow-hidden", !showSidebar && "md:ml-0")}>
        <header className="flex h-14 items-center gap-4 border-b bg-card px-4 lg:h-[60px] lg:px-6">
          {showSidebar && <SidebarTrigger className="md:hidden" />}
          <div className="w-full flex-1">
            {/* Header content can go here if needed */}
          </div>
          <div className="flex items-center gap-4">
             <NotificationBell />
            <UserButton />
          </div>
        </header>
        <div className="relative flex-1 overflow-hidden">
            <ShapeDeco />
            <main className="relative flex-1 p-4 sm:p-6 h-full overflow-auto pb-24 md:pb-6 min-h-screen" style={{ zIndex: 1 }}>
                {children}
            </main>
        </div>
        {showMobileNav && <MobileBottomNav />}
      </div>
    </SidebarProvider>
  );
}

    