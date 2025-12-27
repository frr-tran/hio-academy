
'use client';

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, BookOpen, Award, User, Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/hooks/use-translation";

export function MobileBottomNav() {
    const pathname = usePathname();
    const { t } = useTranslation();

    const navItems = [
        { href: '/dashboard', labelKey: 'home', icon: Home },
        { href: '/courses', labelKey: 'courses', icon: BookOpen },
        { href: '/notifications', labelKey: 'notifications', icon: Bell },
        { href: '/profile', labelKey: 'profile', icon: User }
    ];

    return (
        <div className="fixed bottom-0 left-0 z-50 w-full h-16 bg-background border-t border-border md:hidden">
            <div className="grid h-full max-w-lg grid-cols-4 mx-auto font-medium">
                {navItems.map((item) => {
                    const isActive = (item.href === '/dashboard' && pathname === '/dashboard') || (item.href !== '/dashboard' && pathname.startsWith(item.href)) || (item.href === '/profile' && pathname === '/profile');
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                                "inline-flex flex-col items-center justify-center px-2 text-center group",
                                isActive ? "text-primary" : "text-muted-foreground"
                            )}
                        >
                            <item.icon className="w-5 h-5 mb-1" fill={isActive ? "currentColor" : "none"} />
                            <span className="text-xs whitespace-nowrap">{t(item.labelKey)}</span>
                        </Link>
                    )
                })}
            </div>
        </div>
    );
}
