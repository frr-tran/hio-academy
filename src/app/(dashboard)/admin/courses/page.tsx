'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { getAllCourses, Course, deleteCourse } from '@/lib/firebase/courses';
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
  // const [isTransferDialogOpen, setTransferDialogOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | undefined>(undefined);
  // const [newOwnerId, setNewOwnerId] = useState<string>('');
  // const [isTransferring, setIsTransferring] = useState(false);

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
      console.error('Failed to fetch data:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to load course data.',
      });
    } finally {
      setLoading(false);
    }
  }, [toast, user, role]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // const teachers = useMemo(() => allUsers.filter(u => u.role === 'teacher'), [allUsers]);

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
  
  // const handleOpenTransferDialog = (course: Course) => {
  //   setSelectedCourse(course);
  //   setNewOwnerId('');
  //   setTransferDialogOpen(true);
  // }

  // const handleTransferOwnership = async () => {
  //   if (!selectedCourse || !newOwnerId) return;
  //   setIsTransferring(true);
  //   try {
  //     await transferCourseOwnership(selectedCourse.id, newOwnerId);
  //     toast({
  //       title: "Ownership Transferred",
  //       description: `Course "${selectedCourse.title}" has been transferred.`,
  //     });
  //     fetchData(); // Refresh data
  //     setTransferDialogOpen(false);
  //   } catch(error) {
  //     console.error('Failed to transfer ownership:', error);
  //     toast({
  //       variant: "destructive",
  //       title: "Transfer Failed",
  //       description: "Could not transfer course ownership.",
  //     });
  //   } finally {
  //     setIsTransferring(false);
  //   }
  // }


  const handleDelete = async (id: string) => {
    try {
        await deleteCourse(id);
        toast({
            title: "Course Deleted",
            description: "The course has been successfully deleted.",
        });
        fetchData();
    } catch(error) {
        console.error("Failed to delete course:", error);
        toast({
            variant: "destructive",
            title: "Error",
            description: "Failed to delete the course.",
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
    <>
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
            <CardTitle>Course Management</CardTitle>
            <CardDescription>Create, edit, and manage all courses for HioAcademy.</CardDescription>
            </div>
            <Button asChild>
                <Link href="/admin/courses/new">
                    <PlusCircle />
                    Create Course
                </Link>
            </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-4 mb-6">
            <div className="relative flex-grow sm:flex-grow-0 sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                    placeholder="Search by title..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                />
            </div>
            <div className="flex flex-wrap gap-4">
                <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as any)}>
                    <SelectTrigger className="w-[160px]">
                        <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        <SelectItem value="published">Published</SelectItem>
                        <SelectItem value="draft">Draft</SelectItem>
                    </SelectContent>
                </Select>
                 <Select value={levelFilter} onValueChange={(value) => setLevelFilter(value as any)}>
                    <SelectTrigger className="w-[160px]">
                        <SelectValue placeholder="Filter by level" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Levels</SelectItem>
                        <SelectItem value="beginner">Beginner</SelectItem>
                        <SelectItem value="intermediate">Intermediate</SelectItem>
                        <SelectItem value="advanced">Advanced</SelectItem>
                    </SelectContent>
                </Select>
                 <Select value={sortBy} onValueChange={(value) => setSortBy(value as any)}>
                    <SelectTrigger className="w-[180px]">
                         <ArrowDownUp className="mr-2 h-4 w-4" />
                        <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="updatedAt-desc">Last Updated (Newest)</SelectItem>
                        <SelectItem value="updatedAt-asc">Last Updated (Oldest)</SelectItem>
                        <SelectItem value="title-asc">Title (A-Z)</SelectItem>
                        <SelectItem value="title-desc">Title (Z-A)</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        </div>

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Level</TableHead>
                <TableHead className="hidden md:table-cell">Video</TableHead>
                <TableHead className="hidden md:table-cell">Status</TableHead>
                <TableHead className="hidden sm:table-cell">Last Updated</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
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
                                        {course.isPublic ? 'Public' : 'Private'}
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
                                            <span className="sr-only">Toggle menu</span>
                                        </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                        <DropdownMenuItem asChild>
                                            <Link href={`/admin/courses/${course.id}/analytics`}>
                                                <BarChart className="mr-2 h-4 w-4" /> Analytics
                                            </Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem asChild>
                                            <Link href={`/admin/courses/${course.id}`}>
                                                <Edit className="mr-2 h-4 w-4" /> Edit
                                            </Link>
                                        </DropdownMenuItem>
                                        {/* {role === 'admin' && (
                                            <>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem onClick={() => handleOpenTransferDialog(course)}>
                                                    <MoveRight className="mr-2 h-4 w-4" /> Transfer
                                                </DropdownMenuItem>
                                            </>
                                        )} */}
                                        <DropdownMenuSeparator />
                                        <AlertDialogTrigger asChild>
                                            <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive">
                                                <Trash2 className="mr-2 h-4 w-4" /> Delete
                                            </DropdownMenuItem>
                                        </AlertDialogTrigger>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            This action cannot be undone. This will permanently delete the course.
                                        </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction
                                            onClick={() => handleDelete(course.id)}
                                            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                                        >
                                            Delete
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
                    No courses found. Get started by creating one.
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
                <DialogDescription>Course Video</DialogDescription>
            </DialogHeader>
            {selectedCourse?.videoUrl && (
                <div className="aspect-video w-full">
                    <video controls src={selectedCourse.videoUrl} className="w-full h-full rounded-lg bg-black">
                        Your browser does not support the video tag.
                    </video>
                </div>
            )}
        </DialogContent>
    </Dialog>
    {/* <Dialog open={isTransferDialogOpen} onOpenChange={setTransferDialogOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Transfer Course Ownership</DialogTitle>
          <DialogDescription>
            Transfer &quot;{selectedCourse?.title}&quot; to a new teacher. The current owner will lose edit permissions.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
            <Select value={newOwnerId} onValueChange={setNewOwnerId}>
                <SelectTrigger>
                    <SelectValue placeholder="Select a new teacher" />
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
            Cancel
          </Button>
          <Button onClick={handleTransferOwnership} disabled={!newOwnerId || isTransferring}>
            {isTransferring && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Confirm Transfer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog> */}
    </>
  );
}

    