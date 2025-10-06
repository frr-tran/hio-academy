
'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { getAllCourses, Course, deleteCourse, transferCourseOwnership } from '@/lib/firebase/courses';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, PlusCircle, MoreHorizontal, Edit, Trash2, Video, EyeOff, Eye, Search, ArrowDownUp, BarChart, MoveRight } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import Link from 'next/link';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator
  } from '@/components/ui/dropdown-menu';
  import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
  } from "@/components/ui/alert-dialog"
import { useAuth } from '@/hooks/use-auth';
import { UserProfile, getAllUsers } from '@/lib/firebase/auth';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function CourseManagementPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [isVideoDialogOpen, setVideoDialogOpen] = useState(false);
  const [isTransferDialogOpen, setTransferDialogOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | undefined>(undefined);
  const [newOwnerId, setNewOwnerId] = useState<string>('');
  const [isTransferring, setIsTransferring] = useState(false);

  const { toast } = useToast();
  const { user, role } = useAuth();
  
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>('all');
  const [sortBy, setSortBy] = useState<'updatedAt-desc' | 'updatedAt-asc' | 'title-asc' | 'title-desc'>('updatedAt-desc');


  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [fetchedCourses, fetchedUsers] = await Promise.all([
        getAllCourses(user.uid, role),
        role === 'admin' ? getAllUsers() : Promise.resolve([])
      ]);
      setCourses(fetchedCourses);
      setAllUsers(fetchedUsers);
    } catch (error) {
      console.error('Không thể tìm nạp dữ liệu:', error);
      toast({
        variant: 'destructive',
        title: 'Lỗi',
        description: 'Không thể tải dữ liệu khóa học.',
      });
    } finally {
      setLoading(false);
    }
  }, [toast, user, role]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const teachers = useMemo(() => allUsers.filter(u => u.role === 'teacher'), [allUsers]);

  const filteredAndSortedCourses = useMemo(() => {
    let filtered = courses;

    // Search
    if (searchTerm) {
        filtered = filtered.filter(course => 
            course.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
            course.description.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }

    // Filter by status
    if (statusFilter !== 'all') {
        filtered = filtered.filter(course => course.status === statusFilter);
    }

    // Filter by level
    if (levelFilter !== 'all') {
        filtered = filtered.filter(course => course.level === levelFilter);
    }

    // Sort
    const [sortKey, sortDirection] = sortBy.split('-');
    filtered.sort((a, b) => {
        let valA, valB;

        if (sortKey === 'title') {
            valA = a.title.toLowerCase();
            valB = b.title.toLowerCase();
        } else { // updatedAt
            valA = a.updatedAt.toMillis();
            valB = b.updatedAt.toMillis();
        }

        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
    });

    return filtered;
  }, [courses, searchTerm, statusFilter, levelFilter, sortBy]);

  const handleViewVideo = (course: Course) => {
    setSelectedCourse(course);
    setVideoDialogOpen(true);
  }
  
  const handleOpenTransferDialog = (course: Course) => {
    setSelectedCourse(course);
    setNewOwnerId('');
    setTransferDialogOpen(true);
  }

  const handleTransferOwnership = async () => {
    if (!selectedCourse || !newOwnerId) return;
    setIsTransferring(true);
    try {
      await transferCourseOwnership(selectedCourse.id, newOwnerId);
      toast({
        title: "Đã chuyển quyền sở hữu",
        description: `Khóa học "${selectedCourse.title}" đã được chuyển giao.`,
      });
      fetchData(); // Refresh data
      setTransferDialogOpen(false);
    } catch(error) {
      console.error('Không thể chuyển quyền sở hữu:', error);
      toast({
        variant: "destructive",
        title: "Chuyển giao thất bại",
        description: "Không thể chuyển quyền sở hữu khóa học.",
      });
    } finally {
      setIsTransferring(false);
    }
  }


  const handleDelete = async (id: string) => {
    try {
        await deleteCourse(id);
        toast({
            title: "Đã xóa khóa học",
            description: "Khóa học đã được xóa thành công.",
        });
        fetchData();
    } catch(error) {
        console.error("Không thể xóa khóa học:", error);
        toast({
            variant: "destructive",
            title: "Lỗi",
            description: "Không thể xóa khóa học.",
        });
    }
  }
  
  const getLevelVariant = (level: Course['level']) => {
    switch(level) {
        case 'beginner': return 'secondary';
        case 'intermediate': return 'default';
        case 'advanced': return 'destructive';
        default: return 'outline';
    }
  }

  return (
    <div>
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
              <CardTitle>Quản lý khóa học</CardTitle>
              <CardDescription>Tạo, chỉnh sửa và quản lý tất cả các khóa học cho HioAcademy.</CardDescription>
              </div>
              <Button asChild>
                  <Link href="/admin/courses/new">
                      <PlusCircle />
                      Tạo khóa học
                  </Link>
              </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-4 mb-6">
              <div className="relative flex-grow sm:flex-grow-0 sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input 
                      placeholder="Tìm kiếm theo tiêu đề..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10"
                  />
              </div>
              <div className="flex flex-wrap gap-4">
                  <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as any)}>
                      <SelectTrigger className="w-[160px]">
                          <SelectValue placeholder="Lọc theo trạng thái" />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="all">Tất cả trạng thái</SelectItem>
                          <SelectItem value="published">Đã xuất bản</SelectItem>
                          <SelectItem value="draft">Bản nháp</SelectItem>
                      </SelectContent>
                  </Select>
                  <Select value={levelFilter} onValueChange={(value) => setLevelFilter(value as any)}>
                      <SelectTrigger className="w-[160px]">
                          <SelectValue placeholder="Lọc theo cấp độ" />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="all">Tất cả cấp độ</SelectItem>
                          <SelectItem value="beginner">Sơ cấp</SelectItem>
                          <SelectItem value="intermediate">Trung cấp</SelectItem>
                          <SelectItem value="advanced">Nâng cao</SelectItem>
                      </SelectContent>
                  </Select>
                  <Select value={sortBy} onValueChange={(value) => setSortBy(value as any)}>
                      <SelectTrigger className="w-[180px]">
                          <ArrowDownUp className="mr-2 h-4 w-4" />
                          <SelectValue placeholder="Sắp xếp theo" />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="updatedAt-desc">Cập nhật mới nhất</SelectItem>
                          <SelectItem value="updatedAt-asc">Cập nhật cũ nhất</SelectItem>
                          <SelectItem value="title-asc">Tiêu đề (A-Z)</SelectItem>
                          <SelectItem value="title-desc">Tiêu đề (Z-A)</SelectItem>
                      </SelectContent>
                  </Select>
              </div>
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tiêu đề</TableHead>
                  <TableHead>Cấp độ</TableHead>
                  <TableHead className="hidden md:table-cell">Video</TableHead>
                  <TableHead className="hidden md:table-cell">Trạng thái</TableHead>
                  <TableHead className="hidden sm:table-cell">Cập nhật lần cuối</TableHead>
                  <TableHead><span className="sr-only">Hành động</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 3 }).map((_, i) => (
                      <TableRow key={i}>
                          <TableCell><Skeleton className="h-4 w-48" /></TableCell>
                          <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                          <TableCell className="hidden md:table-cell"><Skeleton className="h-10 w-16" /></TableCell>
                          <TableCell className="hidden md:table-cell"><Skeleton className="h-6 w-20" /></TableCell>
                          <TableCell className="hidden sm:table-cell"><Skeleton className="h-4 w-24" /></TableCell>
                          <TableCell><Skeleton className="h-6 w-6 rounded-full" /></TableCell>
                      </TableRow>
                  ))
                ) : filteredAndSortedCourses.length > 0 ? (
                  filteredAndSortedCourses.map((course) => {
                      const canManage = role === 'admin' || course.createdBy === user?.uid;
                      return (
                          <TableRow key={course.id}>
                              <TableCell>
                              <div className="font-medium">
                                  {course.title}
                              </div>
                              <div className="text-sm text-muted-foreground line-clamp-2">{course.description}</div>
                              </TableCell>
                              <TableCell>
                              <Badge variant={getLevelVariant(course.level)} className="capitalize">{course.level}</Badge>
                              </TableCell>
                              <TableCell className="hidden md:table-cell">
                              {course.videoUrl ? (
                                  <div
                                  className="w-24 h-16 rounded-md overflow-hidden cursor-pointer"
                                  onClick={() => handleViewVideo(course)}
                                  >
                                  <video
                                      src={`${course.videoUrl}#t=0.1`}
                                      preload="metadata"
                                      className="w-full h-full object-cover"
                                  />
                                  </div>
                              ) : (
                                  <div className="w-24 h-16 rounded-md bg-muted flex items-center justify-center">
                                  <Video className="h-6 w-6 text-muted-foreground" />
                                  </div>
                              )}
                              </TableCell>
                              <TableCell className="hidden md:table-cell">
                                  <div className="flex flex-col gap-1 items-start">
                                      <Badge variant={course.status === 'published' ? 'default' : 'secondary'} className="capitalize">{course.status}</Badge>
                                      <Badge variant={course.isPublic ? 'outline' : 'secondary'} className="capitalize flex items-center gap-1">
                                          {course.isPublic ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                                          {course.isPublic ? 'Công khai' : 'Riêng tư'}
                                      </Badge>
                                  </div>
                              </TableCell>
                              <TableCell className="hidden sm:table-cell">
                                  {formatDistanceToNow(course.updatedAt.toDate(), { addSuffix: true })}
                              </TableCell>
                              <TableCell>
                              {canManage ? (
                                  <AlertDialog>
                                      <DropdownMenu>
                                          <DropdownMenuTrigger asChild>
                                          <Button aria-haspopup="true" size="icon" variant="ghost">
                                              <MoreHorizontal className="h-4 w-4" />
                                              <span className="sr-only">Mở menu</span>
                                          </Button>
                                          </DropdownMenuTrigger>
                                          <DropdownMenuContent align="end">
                                          <DropdownMenuItem asChild>
                                              <Link href={`/admin/courses/${course.id}/analytics`}>
                                                  <BarChart className="mr-2 h-4 w-4" /> Phân tích
                                              </Link>
                                          </DropdownMenuItem>
                                          <DropdownMenuItem asChild>
                                              <Link href={`/admin/courses/${course.id}`}>
                                                  <Edit className="mr-2 h-4 w-4" /> Chỉnh sửa
                                              </Link>
                                          </DropdownMenuItem>
                                          {role === 'admin' && (
                                              <>
                                                  <DropdownMenuSeparator />
                                                  <DropdownMenuItem onClick={() => handleOpenTransferDialog(course)}>
                                                      <MoveRight className="mr-2 h-4 w-4" /> Chuyển nhượng
                                                  </DropdownMenuItem>
                                              </>
                                          )}
                                          <DropdownMenuSeparator />
                                          <AlertDialogTrigger asChild>
                                              <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive">
                                                  <Trash2 className="mr-2 h-4 w-4" /> Xóa
                                              </DropdownMenuItem>
                                          </AlertDialogTrigger>
                                          </DropdownMenuContent>
                                      </DropdownMenu>
                                      <AlertDialogContent>
                                          <AlertDialogHeader>
                                          <AlertDialogTitle>Bạn có chắc chắn không?</AlertDialogTitle>
                                          <AlertDialogDescription>
                                              Hành động này không thể được hoàn tác. Điều này sẽ xóa vĩnh viễn khóa học.
                                          </AlertDialogDescription>
                                          </AlertDialogHeader>
                                          <AlertDialogFooter>
                                          <AlertDialogCancel>Hủy</AlertDialogCancel>
                                          <AlertDialogAction
                                              onClick={() => handleDelete(course.id)}
                                              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                                          >
                                              Xóa
                                          </AlertDialogAction>
                                          </AlertDialogFooter>
                                      </AlertDialogContent>
                                  </AlertDialog>
                                  ) : <div className="h-10 w-10"></div>}
                              </TableCell>
                          </TableRow>
                      )
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center">
                      Không tìm thấy khóa học. Bắt đầu bằng cách tạo một khóa học.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      <Dialog open={isVideoDialogOpen} onOpenChange={setVideoDialogOpen}>
          <DialogContent className="sm:max-w-3xl">
              <DialogHeader>
                  <DialogTitle>{selectedCourse?.title}</DialogTitle>
                  <DialogDescription>Video khóa học</DialogDescription>
              </DialogHeader>
              {selectedCourse?.videoUrl && (
                  <div className="aspect-video w-full">
                      <video controls src={selectedCourse.videoUrl} className="w-full h-full rounded-lg bg-black">
                          Trình duyệt của bạn không hỗ trợ thẻ video.
                      </video>
                  </div>
              )}
          </DialogContent>
      </Dialog>
      <Dialog open={isTransferDialogOpen} onOpenChange={setTransferDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Chuyển quyền sở hữu khóa học</DialogTitle>
            <DialogDescription>
              Chuyển nhượng &quot;{selectedCourse?.title}&quot; cho một giáo viên mới. Chủ sở hữu hiện tại sẽ mất quyền chỉnh sửa.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
              <Select value={newOwnerId} onValueChange={setNewOwnerId}>
                  <SelectTrigger>
                      <SelectValue placeholder="Chọn một giáo viên mới" />
                  </SelectTrigger>
                  <SelectContent>
                      {teachers.map(teacher => (
                          <SelectItem key={teacher.uid} value={teacher.uid} disabled={teacher.uid === selectedCourse?.createdBy}>
                            {teacher.name} ({teacher.email})
                          </SelectItem>
                      ))}
                  </SelectContent>
              </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferDialogOpen(false)} disabled={isTransferring}>
              Hủy
            </Button>
            <Button onClick={handleTransferOwnership} disabled={!newOwnerId || isTransferring}>
              {isTransferring && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Xác nhận chuyển nhượng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

    
