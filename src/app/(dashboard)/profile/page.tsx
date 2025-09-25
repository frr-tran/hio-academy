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
            title: 'Signed Out',
            description: 'You have been successfully signed out.',
          });
          router.push('/login');
        } catch (error) {
          toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Failed to sign out. Please try again.',
          });
        }
      };

    const handleRoleChange = async (newRole: 'user' | 'admin' | 'teacher') => {
        if (!user) return;
        try {
            await updateUserRole(user.uid, newRole);
            setSelectedRole(newRole);
            toast({
                title: "Role Updated",
                description: `${user.displayName}'s role has been updated to ${newRole}.`,
            });
            // Note: A page refresh might be needed for all context to update everywhere.
        } catch(error) {
            console.error("Failed to update role:", error);
            toast({
                variant: "destructive",
                title: "Error",
                description: "Failed to update the user's role.",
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
                                <span className="text-sm font-medium">Full Name</span>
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
                                <span className="text-sm font-medium">Role</span>
                            </div>
                            {role === 'admin' ? (
                                <Select value={selectedRole ?? ''} onValueChange={handleRoleChange}>
                                    <SelectTrigger className="w-[180px]">
                                        <SelectValue placeholder="Select a role" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="user">User</SelectItem>
                                        <SelectItem value="teacher">Teacher</SelectItem>
                                        <SelectItem value="admin">Admin</SelectItem>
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
                        Sign Out
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}
