'use client';
import { useAuth } from '@/hooks/use-auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { signOut, updateUserRole } from '@/firebase/auth';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { Loader2, Mail, User, Shield, LogOut, Languages, Bell, Briefcase, UserRound, History, Edit } from 'lucide-react';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
  } from "@/components/ui/select"
import { useState } from 'react';
import { useTranslation } from '@/hooks/use-translation';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { OnboardingForm } from '@/components/auth/onboarding-form';


export default function ProfilePage() {
    const { user, profile, role, loading } = useAuth();
    const { toast } = useToast();
    const router = useRouter();
    const { t, language, setLanguage } = useTranslation();
    const [selectedRole, setSelectedRole] = useState(role);
    const [isOnboardingOpen, setOnboardingOpen] = useState(false);

    const getInitials = (name?: string | null) => {
        if (!name) return <User className="h-10 w-10" />;
        return name
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
    };
    
    const handleSignOut = async () => {
        console.log('[ProfilePage] Attempting to sign out...');
        try {
          await signOut();
          console.log('[ProfilePage] Sign out successful.');
          toast({
            title: t('signOut_success_title'),
            description: t('signOut_success_description'),
          });
          router.push('/login');
        } catch (error) {
          console.error('[ProfilePage] Sign out error:', error);
          toast({
            variant: 'destructive',
            title: t('error'),
            description: t('signOut_error_description'),
          });
        }
      };

    const handleRoleChange = async (newRole: 'user' | 'admin' | 'teacher') => {
        if (!user) return;
        console.log(`[ProfilePage] Attempting to change role for user ${user.uid} to ${newRole}...`);
        try {
            await updateUserRole(user.uid, newRole);
            setSelectedRole(newRole);
            console.log(`[ProfilePage] Role change for user ${user.uid} successful.`);
            toast({
                title: t('update_role_success'),
                description: t('user_role_updated_to', {displayName: user.displayName || 'User', newRole: t(newRole)}),
            });
        } catch(error) {
            console.error("[ProfilePage] Role change error:", error);
            toast({
                variant: "destructive",
                title: t('error'),
                description: t('update_role_error'),
            });
        }
    }
    
    const handleLanguageChange = (lang: 'vi' | 'en') => {
        setLanguage(lang);
    }

    const handleSendTestNotification = async () => {
        if (!user) return;
        console.log(`[ProfilePage] Attempting to send test notification for user ${user.uid}...`);
        try {
            const { firestore } = initializeFirebase();
            await addDoc(collection(firestore, 'notifications'), {
                userId: user.uid,
                titleKey: 'notif_test_title',
                messageKey: 'notif_test_message',
                messageParams: { userName: user.displayName || 'User' },
                link: '/profile',
                isRead: false,
                createdAt: serverTimestamp(),
            });
            console.log(`[ProfilePage] Test notification created for user ${user.uid}.`);
            toast({
                title: 'Gửi thông báo thành công',
                description: 'Thông báo thử nghiệm đã được tạo.',
            });
        } catch (error) {
            console.error("[ProfilePage] Send test notification error:", error);
            toast({
                variant: 'destructive',
                title: 'Lỗi',
                description: 'Không thể tạo thông báo thử nghiệm.',
            });
        }
    }

    if (loading || !user) {
        return (
            <div className="flex h-[50vh] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-2xl space-y-6">
            <Card>
                <CardHeader className="items-center text-center">
                    <Avatar className="h-24 w-24 mb-4">
                        <AvatarImage src={`https://picsum.photos/seed/${user.uid}/100/100`} data-ai-hint="person portrait" />
                        <AvatarFallback className="text-3xl">{getInitials(user.displayName)}</AvatarFallback>
                    </Avatar>
                    <CardTitle className="text-3xl">{user.displayName}</CardTitle>
                    <CardDescription>{user.email}</CardDescription>
                </CardHeader>
                <CardContent>
                    <Separator />
                    <div className="divide-y divide-border">
                        <div className="py-4 flex items-center justify-between">
                            <div className="flex items-center text-muted-foreground">
                                <User className="mr-3 h-5 w-5" />
                                <span className="text-sm font-medium">{t('full_name')}</span>
                            </div>
                            <span className="text-sm">{user.displayName}</span>
                        </div>
                        <div className="py-4 flex items-center justify-between">
                            <div className="flex items-center text-muted-foreground">
                                <Mail className="mr-3 h-5 w-5" />
                                <span className="text-sm font-medium">{t('email')}</span>
                            </div>
                            <span className="text-sm">{user.email}</span>
                        </div>
                        <div className="py-4 flex items-center justify-between">
                            <div className="flex items-center text-muted-foreground">
                                <Shield className="mr-3 h-5 w-5" />
                                <span className="text-sm font-medium">{t('role')}</span>
                            </div>
                            {role === 'admin' ? (
                                <Select value={selectedRole ?? ''} onValueChange={handleRoleChange}>
                                    <SelectTrigger className="w-[180px]">
                                        <SelectValue placeholder={t('select_a_role')} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="user">{t('user')}</SelectItem>
                                        <SelectItem value="teacher">{t('teacher')}</SelectItem>
                                        <SelectItem value="admin">{t('admin')}</SelectItem>
                                    </SelectContent>
                                </Select>
                            ) : (
                                <span className="text-sm capitalize">{t(role || 'user')}</span>
                            )}
                        </div>

                        <Dialog open={isOnboardingOpen} onOpenChange={setOnboardingOpen}>
                            <DialogTrigger asChild>
                                <div className="py-4 flex items-center justify-between cursor-pointer hover:bg-muted/50 -mx-6 px-6">
                                    <div className="flex items-center text-muted-foreground">
                                        <UserRound className="mr-3 h-5 w-5" />
                                        <span className="text-sm font-medium">{t('lp_form_age_label')}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm capitalize">{profile?.ageRange ? t(profile.ageRange) : "Chưa cung cấp"}</span>
                                        <Edit className="h-4 w-4 text-muted-foreground"/>
                                    </div>
                                </div>
                            </DialogTrigger>
                             <div className="py-4 flex items-center justify-between cursor-pointer hover:bg-muted/50 -mx-6 px-6" onClick={() => setOnboardingOpen(true)}>
                                <div className="flex items-center text-muted-foreground">
                                    <History className="mr-3 h-5 w-5" />
                                    <span className="text-sm font-medium">{t('lp_form_exp_label')}</span>
                                </div>
                                 <div className="flex items-center gap-2">
                                    <span className="text-sm capitalize">{profile?.experience ? t(profile.experience) : "Chưa cung cấp"}</span>
                                    <Edit className="h-4 w-4 text-muted-foreground"/>
                                </div>
                            </div>
                            <div className="py-4 flex items-center justify-between cursor-pointer hover:bg-muted/50 -mx-6 px-6" onClick={() => setOnboardingOpen(true)}>
                                <div className="flex items-center text-muted-foreground">
                                    <Briefcase className="mr-3 h-5 w-5" />
                                    <span className="text-sm font-medium">{t('lp_form_prof_label')}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-sm capitalize">{profile?.profession ? t(profile.profession) : "Chưa cung cấp"}</span>
                                    <Edit className="h-4 w-4 text-muted-foreground"/>
                                </div>
                            </div>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Cập nhật thông tin của bạn</DialogTitle>
                                </DialogHeader>
                                <OnboardingForm onSuccess={() => setOnboardingOpen(false)} />
                            </DialogContent>
                        </Dialog>

                        <div className="py-4 flex items-center justify-between">
                            <div className="flex items-center text-muted-foreground">
                                <Languages className="mr-3 h-5 w-5" />
                                <span className="text-sm font-medium">{t('language')}</span>
                            </div>
                            <Select value={language} onValueChange={handleLanguageChange}>
                                <SelectTrigger className="w-[180px]">
                                    <SelectValue placeholder={t('language')} />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="vi">Tiếng Việt</SelectItem>
                                    <SelectItem value="en">English</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <Separator className="my-6" />
                    <div className="space-y-4">
                        <Button variant="outline" className="w-full" onClick={handleSignOut}>
                            <LogOut className="mr-2 h-4 w-4" />
                            {t('signOut')}
                        </Button>
                        <Button variant="secondary" className="w-full" onClick={handleSendTestNotification}>
                            <Bell className="mr-2 h-4 w-4" />
                            Gửi thông báo thử
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
