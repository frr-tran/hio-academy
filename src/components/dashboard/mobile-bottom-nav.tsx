'use client';

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, BookOpen, Bell, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/hooks/use-translation";
import { NotificationBell } from "./notification-bell";

export function MobileBottomNav() {
    const pathname = usePathname();
    const { t } = useTranslation();

    const navItems = [
        { href: '/dashboard', labelKey: 'home', icon: Home },
        { href: '/courses', labelKey: 'courses', icon: BookOpen },
        { href: '/profile', labelKey: 'profile', icon: User }
    ];

    const isNotificationsActive = () => {
        // This is a placeholder logic. If you have a dedicated notifications page,
        // you can use pathname.startsWith('/notifications').
        // Since we use a popover, we can't determine its active state from the path.
        return false;
    }

    return (
        <div className="fixed bottom-0 left-0 z-50 w-full h-16 bg-background border-t border-border md:hidden">
            <div className="grid h-full max-w-lg grid-cols-4 mx-auto font-medium">
                {navItems.slice(0, 2).map((item) => {
                    const isActive = (item.href === '/dashboard' && pathname === '/dashboard') || (item.href !== '/dashboard' && pathname.startsWith(item.href));
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                                "inline-flex flex-col items-center justify-center px-2 text-center hover:bg-gray-50 dark:hover:bg-gray-800 group",
                                isActive ? "text-primary" : "text-muted-foreground"
                            )}
                        >
                            <item.icon className="w-5 h-5 mb-1" />
                            <span className="text-xs whitespace-nowrap">{t(item.labelKey)}</span>
                        </Link>
                    )
                })}

                <div className={cn(
                    "inline-flex flex-col items-center justify-center px-2 text-center hover:bg-gray-50 dark:hover:bg-gray-800 group",
                    isNotificationsActive() ? "text-primary" : "text-muted-foreground"
                )}>
                    <NotificationBell />
                </div>
                
                {navItems.slice(2).map((item) => {
                     const isActive = pathname.startsWith(item.href);
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                                "inline-flex flex-col items-center justify-center px-2 text-center hover:bg-gray-50 dark:hover:bg-gray-800 group",
                                isActive ? "text-primary" : "text-muted-foreground"
                            )}
                        >
                            <item.icon className="w-5 h-5 mb-1" />
                            <span className="text-xs whitespace-nowrap">{t(item.labelKey)}</span>
                        </Link>
                    )
                })}
            </div>
        </div>
    );
}
