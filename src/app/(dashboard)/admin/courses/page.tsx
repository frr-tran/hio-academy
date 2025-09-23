'use client';
import { useState, useEffect, useCallback } from 'react';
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
import { Loader2, PlusCircle, MoreHorizontal, Edit, Trash2, Video, EyeOff, Eye } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';
import { CourseForm } from '@/components/admin/course-form';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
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

export default function CourseManagementPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFormDialogOpen, setFormDialogOpen] = useState(false);
  const [isVideoDialogOpen, setVideoDialogOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | undefined>(undefined);
  const { toast } = useToast();

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const fetchedCourses = await getAllCourses();
      setCourses(fetchedCourses);
    } catch (error) {
      console.error('Failed to fetch courses:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to load course data.',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  const handleFormSubmit = () => {
    fetchCourses();
    setFormDialogOpen(false);
  };
  
  const handleEdit = (course: Course) => {
    setSelectedCourse(course);
    setFormDialogOpen(true);
  };

  const handleCreateNew = () => {
    setSelectedCourse(undefined);
    setFormDialogOpen(true);
  }

  const handleViewVideo = (course: Course) => {
    setSelectedCourse(course);
    setVideoDialogOpen(true);
  }

  const handleDelete = async (id: string) => {
    try {
        await deleteCourse(id);
        toast({
            title: "Course Deleted",
            description: "The course has been successfully deleted.",
        });
        fetchCourses();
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
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Course Management</CardTitle>
          <CardDescription>Create, edit, and manage all courses for HioAcademy.</CardDescription>
        </div>
        <Dialog open={isFormDialogOpen} onOpenChange={setFormDialogOpen}>
            <DialogTrigger asChild>
                <Button onClick={handleCreateNew}>
                    <PlusCircle />
                    Create Course
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{selectedCourse && !isFormDialogOpen ? selectedCourse.title : (selectedCourse ? 'Edit Course' : 'Create New Course')}</DialogTitle>
                </DialogHeader>
                <CourseForm course={selectedCourse} onFormSubmit={handleFormSubmit} />
            </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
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
                        <TableCell className="hidden md:table-cell"><Skeleton className="h-10 w-16" /></TableCell>
                        <TableCell className="hidden md:table-cell"><Skeleton className="h-6 w-20" /></TableCell>
                        <TableCell className="hidden sm:table-cell"><Skeleton className="h-4 w-24" /></TableCell>
                        <TableCell><Skeleton className="h-6 w-6 rounded-full" /></TableCell>
                    </TableRow>
                ))
              ) : courses.length > 0 ? (
                courses.map((course) => (
                  <TableRow key={course.id}>
                    <TableCell>
                      <div className="font-medium flex items-center gap-2">
                        {course.title}
                        <Badge variant={getLevelVariant(course.level)} className="capitalize">{course.level}</Badge>
                      </div>
                      <div className="text-sm text-muted-foreground line-clamp-2">{course.description}</div>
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
                        <AlertDialog>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                <Button aria-haspopup="true" size="icon" variant="ghost">
                                    <MoreHorizontal className="h-4 w-4" />
                                    <span className="sr-only">Toggle menu</span>
                                </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => handleEdit(course)}>
                                    <Edit className="mr-2 h-4 w-4" /> Edit
                                </DropdownMenuItem>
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
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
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
    </>
  );
}
