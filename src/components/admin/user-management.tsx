'use client';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { adminUserSearch } from '@/ai/flows/admin-user-search';
import { getAllUsers, UserProfile } from '@/lib/firebase/auth';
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
import { Loader2, Search, User, PlusCircle } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '../ui/skeleton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { CreateUserForm } from './create-user-form';

export function UserManagement() {
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [isCreateUserOpen, setCreateUserOpen] = useState(false);
  const { toast } = useToast();

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const users = await getAllUsers();
      setAllUsers(users);
      setFilteredUsers(users);
    } catch (error) {
      console.error('Failed to fetch users:', error);
      toast({
        variant: 'destructive',
        title: 'Error Loading Users',
        description: 'There was a problem fetching the user list. You may not have the required permissions.',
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
        createdAt: user.createdAt.toDate().toISOString(),
      }));
      const results = await adminUserSearch({ query, userProfiles: serializableUsers });
      const resultUids = new Set(results.map(u => (u as any).uid));
      const sortedResults = allUsers
        .filter(u => resultUids.has(u.uid))
        .sort((a, b) => results.findIndex(r => (r as any).uid === a.uid) - results.findIndex(r => (r as any).uid === b.uid));

      setFilteredUsers(sortedResults);
    } catch (error) {
        console.error("AI Search Error:", error);
        toast({
            variant: "destructive",
            title: "Search Error",
            description: "The AI search failed. Please try a simpler query.",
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

  const getInitials = (name?: string | null) => {
    if (!name) return <User className="h-5 w-5" />;
    return name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  const onUserCreated = () => {
    fetchUsers();
    setCreateUserOpen(false);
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
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>User Management</CardTitle>
          <CardDescription>Search, view, and manage users. Try queries like &quot;show me all admins&quot;.</CardDescription>
        </div>
        <Dialog open={isCreateUserOpen} onOpenChange={setCreateUserOpen}>
            <DialogTrigger asChild>
                <Button>
                    <PlusCircle />
                    Create User
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Create New User</DialogTitle>
                </DialogHeader>
                <CreateUserForm onUserCreated={onUserCreated} />
            </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search users..."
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
                <TableHead>User</TableHead>
                <TableHead className="hidden sm:table-cell">Role</TableHead>
                <TableHead className="hidden md:table-cell">Date Joined</TableHead>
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
                      {formatDistanceToNow(user.createdAt.toDate(), { addSuffix: true })}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={3} className="h-24 text-center">
                    No users found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
