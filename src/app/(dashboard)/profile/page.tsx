'use client';
import { useAuth } from '@/hooks/use-auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { signOut, updateUserRole } from '@/lib/firebase/auth';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { Loader2, Mail, User, Shield, LogOut } from 'lucide-react';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
  } from "@/components/ui/select"
import { useState } from 'react';


export default function ProfilePage() {
    const { user, role, loading } = useAuth();
    const { toast } = useToast();
    const router = useRouter();
    const [selectedRole, setSelectedRole] = useState(role);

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
        try {
          await signOut();
          toast({
            title: 'Đã đăng xuất',
            description: 'Bạn đã đăng xuất thành công.',
          });
          router.push('/login');
        } catch (error) {
          toast({
            variant: 'destructive',
            title: 'Lỗi',
            description: 'Không thể đăng xuất. Vui lòng thử lại.',
          });
        }
      };

    const handleRoleChange = async (newRole: 'user' | 'admin' | 'teacher') => {
        if (!user) return;
        try {
            await updateUserRole(user.uid, newRole);
            setSelectedRole(newRole);
            toast({
                title: "Đã cập nhật vai trò",
                description: `Vai trò của ${user.displayName} đã được cập nhật thành ${newRole}.`,
            });
            // Note: A page refresh might be needed for all context to update everywhere.
        } catch(error) {
            console.error("Không thể cập nhật vai trò:", error);
            toast({
                variant: "destructive",
                title: "Lỗi",
                description: "Không thể cập nhật vai trò của người dùng.",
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
                                <span className="text-sm font-medium">Họ và tên</span>
                            </div>
                            <span className="text-sm">{user.displayName}</span>
                        </div>
                        <div className="py-4 flex items-center justify-between">
                            <div className="flex items-center text-muted-foreground">
                                <Mail className="mr-3 h-5 w-5" />
                                <span className="text-sm font-medium">Email</span>
                            </div>
                            <span className="text-sm">{user.email}</span>
                        </div>
                        <div className="py-4 flex items-center justify-between">
                            <div className="flex items-center text-muted-foreground">
                                <Shield className="mr-3 h-5 w-5" />
                                <span className="text-sm font-medium">Vai trò</span>
                            </div>
                            {role === 'admin' ? (
                                <Select value={selectedRole ?? ''} onValueChange={handleRoleChange}>
                                    <SelectTrigger className="w-[180px]">
                                        <SelectValue placeholder="Chọn một vai trò" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="user">Người dùng</SelectItem>
                                        <SelectItem value="teacher">Giáo viên</SelectItem>
                                        <SelectItem value="admin">Quản trị viên</SelectItem>
                                    </SelectContent>
                                </Select>
                            ) : (
                                <span className="text-sm capitalize">{role}</span>
                            )}
                        </div>
                    </div>
                    <Separator className="my-6" />
                    <Button variant="outline" className="w-full" onClick={handleSignOut}>
                        <LogOut className="mr-2 h-4 w-4" />
                        Đăng xuất
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}
