import { LoginForm } from '@/components/auth/login-form';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Separator } from '@/components/ui/separator';

export default function LoginPage() {
  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Welcome Back!</CardTitle>
        <CardDescription>
          Sign in to your HioAcademy account
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm />
        <Separator className="my-6" />
        <div className="text-center">
            <p className="text-sm text-muted-foreground">
                Don&apos;t have an account?{' '}
                <Button variant="link" asChild className="p-0">
                    <Link href="/signup">Sign up</Link>
                </Button>
            </p>
        </div>
      </CardContent>
    </Card>
  );
}
