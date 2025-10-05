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
        <CardTitle>Chào mừng trở lại!</CardTitle>
        <CardDescription>
          Đăng nhập vào tài khoản HioAcademy của bạn.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm />
        <Separator className="my-6" />
        <div className="text-center">
            <p className="text-sm text-muted-foreground">
                Chưa có tài khoản?{' '}
                <Button variant="link" asChild className="p-0">
                    <Link href="/signup">Đăng ký</Link>
                </Button>
            </p>
        </div>
      </CardContent>
    </Card>
  );
}
