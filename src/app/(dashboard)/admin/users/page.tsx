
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Loader2, Search, User, PlusCircle, MoreHorizontal, Edit, Calendar as CalendarIcon, Check } from 'lucide-react';
import { format, formatDistanceToNow, startOfDay, endOfDay } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { CreateUserForm } from '@/components/admin/create-user-form';
import { getInitials } from '@/lib/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { EditUserRoleForm } from '@/components/admin/edit-user-role-form';
import { useAuth } from '@/hooks/use-auth';
import { useTranslation } from '@/hooks/use-translation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';


export default function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [isCreateUserOpen, setCreateUserOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const { toast } = useToast();
  const { t, language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;

  // Filter and pagination states
  const [roleFilter, setRoleFilter] = useState('all');
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const users = await getAllUsers();
      setAllUsers(users);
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
  
  const handleApproveTeacherRole = async (uid: string, name: string) => {
    try {
      await updateUserRole(uid, 'teacher');
      toast({
        title: 'Đã duyệt vai trò Giáo viên',
        description: `${name} đã được cấp quyền của giáo viên.`,
      });
      fetchUsers(); // Refresh data
    } catch (error) {
      console.error('Không thể duyệt vai trò giáo viên:', error);
      toast({
        variant: 'destructive',
        title: 'Duyệt thất bại',
        description: 'Không thể cập nhật vai trò của người dùng.',
      });
    }
  };

  const filteredUsers = useMemo(() => {
    return allUsers.filter(user => {
        const lowercasedQuery = searchTerm.toLowerCase();
        const searchMatch = lowercasedQuery === '' ||
                            user.name.toLowerCase().includes(lowercasedQuery) ||
                            user.email.toLowerCase().includes(lowercasedQuery);

        const roleMatch = roleFilter === 'all' || user.role === roleFilter;

        let dateMatch = true;
        if (startDate) {
            dateMatch = user.createdAt >= startOfDay(startDate);
        }
        if (endDate) {
            dateMatch = dateMatch && user.createdAt <= endOfDay(endDate);
        }

        return searchMatch && roleMatch && dateMatch;
    });
  }, [allUsers, searchTerm, roleFilter, startDate, endDate]);

  const paginatedUsers = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage;
    const endIndex = startIndex + rowsPerPage;
    return filteredUsers.slice(startIndex, endIndex);
  }, [filteredUsers, currentPage, rowsPerPage]);

  const totalPages = Math.ceil(filteredUsers.length / rowsPerPage);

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
          <CardTitle>{t('user_management')}</CardTitle>
          <CardDescription>{t('search_view_and_manage_users')}</CardDescription>
        </div>
        <Dialog open={isCreateUserOpen} onOpenChange={setCreateUserOpen}>
            <DialogTrigger asChild>
                <Button>
                    <PlusCircle />
                    {t('create_user')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('create_new_user')}</DialogTitle>
                </DialogHeader>
                <CreateUserForm onUserCreated={onUserCreated} />
            </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-4 mb-6">
          <div className="relative flex-grow">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('search_users')}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1); // Reset to first page on search
              }}
              className="pl-10 w-full"
            />
          </div>

           <Select value={roleFilter} onValueChange={(value) => {setRoleFilter(value); setCurrentPage(1);}}>
                <SelectTrigger className="w-full sm:w-[180px]">
                    <SelectValue placeholder="Lọc theo vai trò" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Tất cả vai trò</SelectItem>
                    <SelectItem value="admin">Quản trị viên</SelectItem>
                    <SelectItem value="teacher">Giáo viên</SelectItem>
                    <SelectItem value="user">Người dùng</SelectItem>
                </SelectContent>
            </Select>

            <div className="flex gap-2">
                 <Popover>
                    <PopoverTrigger asChild>
                        <Button
                            id="start-date"
                            variant={"outline"}
                            className="w-[150px] justify-start text-left font-normal"
                        >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {startDate ? format(startDate, "LLL dd, y") : <span>Ngày bắt đầu</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                            initialFocus
                            mode="single"
                            selected={startDate}
                            onSelect={(date) => {setStartDate(date); setCurrentPage(1);}}
                            numberOfMonths={1}
                        />
                    </PopoverContent>
                </Popover>
                 <Popover>
                    <PopoverTrigger asChild>
                        <Button
                            id="end-date"
                            variant={"outline"}
                            className="w-[150px] justify-start text-left font-normal"
                        >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {endDate ? format(endDate, "LLL dd, y") : <span>Ngày kết thúc</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                            initialFocus
                            mode="single"
                            selected={endDate}
                            onSelect={(date) => {setEndDate(date); setCurrentPage(1);}}
                            numberOfMonths={1}
                        />
                    </PopoverContent>
                </Popover>
            </div>
        </div>
        
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('user_header')}</TableHead>
                <TableHead className="hidden sm:table-cell">{t('role_header')}</TableHead>
                <TableHead className="hidden md:table-cell">{t('date_joined_header')}</TableHead>
                <TableHead className="text-right">{t('actions_header')}</TableHead>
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
              ) : paginatedUsers.length > 0 ? (
                paginatedUsers.map((user) => (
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
                           {user.pendingRole === 'teacher' && (
                                <Badge variant="secondary" className="mt-1">
                                    Chờ duyệt vai trò Giáo viên
                                </Badge>
                            )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge variant={getRoleVariant(user.role)}>
                        {t(user.role)}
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
                                    {t('edit_role')}
                                </DropdownMenuItem>
                                {user.pendingRole === 'teacher' && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            className="text-green-600 focus:text-green-600"
                                            onSelect={() => handleApproveTeacherRole(user.uid, user.name)}
                                        >
                                            <Check className="mr-2 h-4 w-4" />
                                            Duyệt vai trò Giáo viên
                                        </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center">
                    {t('no_users_found')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
       <CardFooter>
        <div className="flex items-center justify-between w-full">
            <div className="text-xs text-muted-foreground">
                Hiển thị từ {filteredUsers.length > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0} đến {Math.min(currentPage * rowsPerPage, filteredUsers.length)} trên {filteredUsers.length} kết quả
            </div>
            <div className="flex items-center gap-2">
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                >
                    Trang trước
                </Button>
                 <span className="text-sm font-medium">
                    Trang {currentPage} / {totalPages > 0 ? totalPages : 1}
                 </span>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages || totalPages === 0}
                >
                    Trang sau
                </Button>
            </div>
        </div>
      </CardFooter>
    </Card>
    <Dialog open={!!editingUser} onOpenChange={(isOpen) => !isOpen && setEditingUser(null)}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>{t('edit_role_for', {name: editingUser?.name ?? ''})}</DialogTitle>
            </DialogHeader>
            {editingUser && <EditUserRoleForm user={editingUser} onRoleUpdated={onRoleUpdated} />}
        </DialogContent>
    </Dialog>
    </>
  );
}
