

'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { getAllCourses, Course, deleteCourse } from '@/firebase/courses';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, PlusCircle, MoreHorizontal, Edit, Trash2, Video, EyeOff, Eye, Search, ArrowDownUp, BarChart, MoveRight, TestTube2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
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
import { UserProfile, getAllUsers } from '@/firebase/auth';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import Image from 'next/image';
import { useTranslation } from '@/hooks/use-translation';

export default function CourseManagementPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | undefined>(undefined);
  const [isVideoDialogOpen, setVideoDialogOpen] = useState(false);

  const { toast } = useToast();
  const { user, role } = useAuth();
  const { t, language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;
  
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
        title: t('error'),
        description: t('error_loading_course_data'),
      });
    } finally {
      setLoading(false);
    }
  }, [toast, user, role, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const teachers = useMemo(() => allUsers.filter(u => u.role === 'teacher'), [allUsers]);

  const filteredAndSortedCourses = useMemo(() => {
    let filtered = courses;
    
    const getTitle = (course: Course) => typeof course.title === 'object' ? course.title[language] : course.title;

    // Search
    if (searchTerm) {
        filtered = filtered.filter(course => {
            const title = getTitle(course).toLowerCase();
            const description = typeof course.description === 'object' ? course.description[language] : course.description;
            return title.includes(searchTerm.toLowerCase()) || description.toLowerCase().includes(searchTerm.toLowerCase());
        });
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
            valA = getTitle(a).toLowerCase();
            valB = getTitle(b).toLowerCase();
        } else { // updatedAt
            valA = a.updatedAt.toMillis();
            valB = b.updatedAt.toMillis();
        }

        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
    });

    return filtered;
  }, [courses, searchTerm, statusFilter, levelFilter, sortBy, language]);

  const handleViewVideo = async (course: Course) => {
    if (!course.videoUrl) return;
    setVideoUrl(course.videoUrl);
    setSelectedCourse(course);
    setVideoDialogOpen(true);
  }

  const handleDelete = async (id: string) => {
    try {
        await deleteCourse(id);
        toast({
            title: t('course_deleted'),
            description: t('course_deleted_desc'),
        });
        fetchData();
    } catch(error) {
        console.error("Không thể xóa khóa học:", error);
        toast({
            variant: "destructive",
            title: t('error'),
            description: t('delete_course_error'),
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
              <CardTitle>{t('course_management')}</CardTitle>
              <CardDescription>{t('course_management_description')}</CardDescription>
              </div>
              <Button asChild>
                  <Link href="/admin/courses/new">
                      <PlusCircle />
                      {t('create_course')}
                  </Link>
              </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-4 mb-6">
              <div className="relative flex-grow sm:flex-grow-0 sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input 
                      placeholder={t('search_by_title')}
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10"
                  />
              </div>
              <div className="flex flex-wrap gap-4">
                  <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as any)}>
                      <SelectTrigger className="w-[160px]">
                          <SelectValue placeholder={t('filter_by_status')} />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="all">{t('all_statuses')}</SelectItem>
                          <SelectItem value="published">{t('published_status')}</SelectItem>
                          <SelectItem value="draft">{t('draft_status')}</SelectItem>
                      </SelectContent>
                  </Select>
                  <Select value={levelFilter} onValueChange={(value) => setLevelFilter(value as any)}>
                      <SelectTrigger className="w-[160px]">
                          <SelectValue placeholder={t('filter_by_level')} />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="all">{t('all_levels')}</SelectItem>
                          <SelectItem value="beginner">{t('beginner_level')}</SelectItem>
                          <SelectItem value="intermediate">{t('intermediate_level')}</SelectItem>
                          <SelectItem value="advanced">{t('advanced_level')}</SelectItem>
                      </SelectContent>
                  </Select>
                  <Select value={sortBy} onValueChange={(value) => setSortBy(value as any)}>
                      <SelectTrigger className="w-[180px]">
                          <ArrowDownUp className="mr-2 h-4 w-4" />
                          <SelectValue placeholder={t('sort_by')} />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="updatedAt-desc">{t('latest_update')}</SelectItem>
                          <SelectItem value="updatedAt-asc">{t('oldest_update')}</SelectItem>
                          <SelectItem value="title-asc">{t('title_asc')}</SelectItem>
                          <SelectItem value="title-desc">{t('title_desc')}</SelectItem>
                      </SelectContent>
                  </Select>
              </div>
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('title_header')}</TableHead>
                  <TableHead className="whitespace-nowrap">{t('level_header')}</TableHead>
                  <TableHead className="hidden md:table-cell">{t('video_header')}</TableHead>
                  <TableHead className="hidden md:table-cell whitespace-nowrap">{t('status_header')}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t('last_updated_header')}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t('quiz_header')}</TableHead>
                  <TableHead><span className="sr-only">{t('actions_header')}</span></TableHead>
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
                          <TableCell className="hidden sm:table-cell"><Skeleton className="h-6 w-6 rounded-full" /></TableCell>
                          <TableCell><Skeleton className="h-6 w-6 rounded-full" /></TableCell>
                      </TableRow>
                  ))
                ) : filteredAndSortedCourses.length > 0 ? (
                  filteredAndSortedCourses.map((course) => {
                      const canManage = role === 'admin' || course.createdBy === user?.uid;
                      const title = typeof course.title === 'object' ? course.title[language] : course.title;
                      const description = typeof course.description === 'object' ? course.description[language] : course.description;
                      const hasQuiz = (course.quiz && course.quiz.length > 0);
                      return (
                          <TableRow key={course.id}>
                              <TableCell>
                              <div className="font-normal text-sm leading-snug">
                                  {title}
                              </div>
                              <div
                                className="text-sm text-muted-foreground line-clamp-2 prose dark:prose-invert max-w-none"
                                dangerouslySetInnerHTML={{ __html: description }}
                              />
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                              <Badge variant={getLevelVariant(course.level)}>{t(`${course.level}_level`)}</Badge>
                              </TableCell>
                              <TableCell className="hidden md:table-cell">
                              {course.thumbnailUrl ? (
                                  <button
                                    onClick={() => handleViewVideo(course)}
                                    className="w-24 h-16 rounded-md overflow-hidden relative"
                                    >
                                    <Image src={course.thumbnailUrl} alt={title} fill className="object-cover" />
                                  </button>
                              ) : (
                                  <div className="w-24 h-16 rounded-md bg-muted flex items-center justify-center">
                                  <Video className="h-6 w-6 text-muted-foreground" />
                                  </div>
                              )}
                              </TableCell>
                              <TableCell className="hidden md:table-cell whitespace-nowrap">
                                  <div className="flex flex-col gap-1 items-start">
                                      <Badge variant={course.status === 'published' ? 'default' : 'secondary'} className="capitalize">{t(`${course.status}_status`)}</Badge>
                                      <Badge variant={course.isPublic ? 'outline' : 'secondary'} className="capitalize flex items-center gap-1">
                                          {course.isPublic ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                                          {course.isPublic ? t('public_toggle') : t('private_toggle')}
                                      </Badge>
                                  </div>
                              </TableCell>
                              <TableCell className="hidden sm:table-cell">
                                  {formatDistanceToNow(course.updatedAt.toDate(), { addSuffix: true, locale })}
                              </TableCell>
                              <TableCell className="hidden sm:table-cell">
                                {hasQuiz && (
                                    <div className="flex items-center justify-center">
                                        <TestTube2 className="h-5 w-5 text-blue-500" />
                                    </div>
                                )}
                              </TableCell>
                              <TableCell>
                              {canManage ? (
                                  <AlertDialog>
                                      <DropdownMenu>
                                          <DropdownMenuTrigger asChild>
                                          <Button aria-haspopup="true" size="icon" variant="ghost">
                                              <MoreHorizontal className="h-4 w-4" />
                                              <span className="sr-only">{t('open_menu')}</span>
                                          </Button>
                                          </DropdownMenuTrigger>
                                          <DropdownMenuContent align="end">
                                          <DropdownMenuItem asChild>
                                              <Link href={`/admin/courses/${course.id}/analytics`}>
                                                  <BarChart className="mr-2 h-4 w-4" /> {t('analytics')}
                                              </Link>
                                          </DropdownMenuItem>
                                          <DropdownMenuItem asChild>
                                              <Link href={`/admin/courses/${course.id}`}>
                                                  <Edit className="mr-2 h-4 w-4" /> {t('edit')}
                                              </Link>
                                          </DropdownMenuItem>
                                          <DropdownMenuSeparator />
                                          <AlertDialogTrigger asChild>
                                              <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive">
                                                  <Trash2 className="mr-2 h-4 w-4" /> {t('delete')}
                                              </DropdownMenuItem>
                                          </AlertDialogTrigger>
                                          </DropdownMenuContent>
                                      </DropdownMenu>
                                      <AlertDialogContent>
                                          <AlertDialogHeader>
                                          <AlertDialogTitle>{t('are_you_sure')}</AlertDialogTitle>
                                          <AlertDialogDescription>
                                              {t('cannot_be_undone')}
                                          </AlertDialogDescription>
                                          </AlertDialogHeader>
                                          <AlertDialogFooter>
                                          <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                                          <AlertDialogAction
                                              onClick={() => handleDelete(course.id)}
                                              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                                          >
                                              {t('delete')}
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
                    <TableCell colSpan={7} className="h-24 text-center">
                      {t('no_courses_found_create_one')}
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
                  <DialogTitle>{typeof selectedCourse?.title === 'object' ? selectedCourse.title[language] : selectedCourse?.title}</DialogTitle>
                  <DialogDescription>{t('course_video')}</DialogDescription>
              </DialogHeader>
              {videoUrl && (
                  <div className="aspect-video w-full">
                      <video controls src={videoUrl} className="w-full h-full rounded-lg bg-black">
                          {t('video_not_supported')}
                      </video>
                  </div>
              )}
          </DialogContent>
      </Dialog>
    </div>
  );
}
