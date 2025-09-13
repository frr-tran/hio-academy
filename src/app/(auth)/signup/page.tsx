import { SignupForm } from '@/components/auth/signup-form';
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

export default function SignupPage() {
  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Create an Account</CardTitle>
        <CardDescription>
          Join HioAcademy today!
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SignupForm />
        <Separator className="my-6" />
        <div className="text-center">
            <p className="text-sm text-muted-foreground">
                Already have an account?{' '}
                <Button variant="link" asChild className="p-0">
                    <Link href="/login">Sign in</Link>
                </Button>
            </p>
        </div>
      </CardContent>
    </Card>
  );
}
