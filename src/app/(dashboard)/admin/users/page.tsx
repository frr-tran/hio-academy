'use client';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { adminUserSearch } from '@/ai/flows/admin-user-search';
import { getAllUsers, UserProfile, updateUserRole } from '@/firebase/auth';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Loader2, Search, User, PlusCircle, MoreHorizontal, Edit } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { CreateUserForm } from '@/components/admin/create-user-form';
import { getInitials } from '@/lib/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { EditUserRoleForm } from '@/components/admin/edit-user-role-form';
import { useAuth } from '@/hooks/use-auth';
import { useTranslation } from '@/hooks/use-translation';

export default function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [isCreateUserOpen, setCreateUserOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const { toast } = useToast();
  const { language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const users = await getAllUsers();
      setAllUsers(users);
      setFilteredUsers(users);
    } catch (error) {
      console.error('Không thể tìm nạp người dùng:', error);
      toast({
        variant: 'destructive',
        title: 'Lỗi tải người dùng',
        description: 'Đã xảy ra sự cố khi tìm nạp danh sách người dùng. Bạn có thể không có các quyền cần thiết.',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);
  
  const handleSearch = useCallback(async (query: string) => {
    if (!query) {
      setFilteredUsers(allUsers);
      return;
    }
    
    setIsSearching(true);
    try {
      const serializableUsers = allUsers.map(user => ({
        ...user,
        createdAt: user.createdAt.toISOString(),
      }));
      const results = await adminUserSearch({ query, userProfiles: serializableUsers });
      const resultUids = new Set(results.map(u => (u as any).uid));
      const restoredResults = results.map(u => ({...u, createdAt: new Date(u.createdAt)}));
      
      const sortedResults = restoredResults
        .filter(u => resultUids.has(u.uid))
        .sort((a, b) => results.findIndex(r => (r as any).uid === a.uid) - results.findIndex(r => (r as any).uid === b.uid));

      setFilteredUsers(sortedResults);
    } catch (error) {
        console.error("Lỗi tìm kiếm AI:", error);
        toast({
            variant: "destructive",
            title: "Lỗi tìm kiếm",
            description: "Tìm kiếm AI không thành công. Vui lòng thử một truy vấn đơn giản hơn.",
        });
        // Fallback to simple client-side search
        const lowercasedQuery = query.toLowerCase();
        const fallbackResults = allUsers.filter(user =>
            user.name.toLowerCase().includes(lowercasedQuery) ||
            user.email.toLowerCase().includes(lowercasedQuery) ||
            user.role.toLowerCase().includes(lowercasedQuery)
        );
        setFilteredUsers(fallbackResults);
    } finally {
      setIsSearching(false);
    }
  }, [allUsers, toast]);

  const debouncedSearch = useMemo(() => {
    let timeout: NodeJS.Timeout;
    return (query: string) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        handleSearch(query);
      }, 500);
    };
  }, [handleSearch]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchTerm(query);
    if(query.trim() === '') {
        setFilteredUsers(allUsers);
    } else {
        debouncedSearch(query);
    }
  };

  const onUserCreated = () => {
    fetchUsers();
    setCreateUserOpen(false);
  }

  const onRoleUpdated = () => {
    fetchUsers();
    setEditingUser(null);
  }

  const getRoleVariant = (role: UserProfile['role']) => {
    switch (role) {
      case 'admin':
        return 'default';
      case 'teacher':
        return 'destructive';
      case 'user':
      default:
        return 'secondary';
    }
  };


  return (
    <>
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Quản lý người dùng</CardTitle>
          <CardDescription>Tìm kiếm, xem và quản lý người dùng. Thử các truy vấn như &quot;hiển thị tất cả quản trị viên&quot;.</CardDescription>
        </div>
        <Dialog open={isCreateUserOpen} onOpenChange={setCreateUserOpen}>
            <DialogTrigger asChild>
                <Button>
                    <PlusCircle />
                    Tạo người dùng
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Tạo người dùng mới</DialogTitle>
                </DialogHeader>
                <CreateUserForm onUserCreated={onUserCreated} />
            </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Tìm kiếm người dùng..."
            value={searchTerm}
            onChange={handleInputChange}
            className="pl-10 w-full"
          />
          {isSearching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin" />}
        </div>
        
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Người dùng</TableHead>
                <TableHead className="hidden sm:table-cell">Vai trò</TableHead>
                <TableHead className="hidden md:table-cell">Ngày tham gia</TableHead>
                <TableHead className="text-right">Hành động</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                        <TableCell>
                            <div className="flex items-center gap-4">
                                <Skeleton className="h-10 w-10 rounded-full" />
                                <div className='space-y-1'>
                                    <Skeleton className="h-4 w-24" />
                                    <Skeleton className="h-3 w-32" />
                                </div>
                            </div>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell"><Skeleton className="h-4 w-12" /></TableCell>
                        <TableCell className="hidden md:table-cell"><Skeleton className="h-4 w-20" /></TableCell>
                        <TableCell className="text-right"><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                    </TableRow>
                ))
              ) : filteredUsers.length > 0 ? (
                filteredUsers.map((user) => (
                  <TableRow key={user.uid}>
                    <TableCell>
                      <div className="flex items-center gap-4">
                        <Avatar className="h-10 w-10">
                          <AvatarImage src={`https://picsum.photos/seed/${user.uid}/100/100`} data-ai-hint="person portrait" />
                          <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="font-medium">{user.name}</div>
                          <div className="text-sm text-muted-foreground">{user.email}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge variant={getRoleVariant(user.role)}>
                        {user.role}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {formatDistanceToNow(user.createdAt, { addSuffix: true, locale })}
                    </TableCell>
                    <TableCell className="text-right">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" disabled={user.uid === currentUser?.uid}>
                                    <MoreHorizontal className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                                <DropdownMenuItem onSelect={() => setEditingUser(user)}>
                                    <Edit className="mr-2 h-4 w-4" />
                                    Chỉnh sửa vai trò
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center">
                    Không tìm thấy người dùng nào.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
    <Dialog open={!!editingUser} onOpenChange={(isOpen) => !isOpen && setEditingUser(null)}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Chỉnh sửa vai trò cho {editingUser?.name}</DialogTitle>
            </DialogHeader>
            {editingUser && <EditUserRoleForm user={editingUser} onRoleUpdated={onRoleUpdated} />}
        </DialogContent>
    </Dialog>
    </>
  );
}
