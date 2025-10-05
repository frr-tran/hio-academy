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
        <CardTitle>Tạo tài khoản</CardTitle>
        <CardDescription>
          Tham gia HioAcademy ngay hôm nay!
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SignupForm />
        <Separator className="my-6" />
        <div className="text-center">
            <p className="text-sm text-muted-foreground">
                Đã có tài khoản?{' '}
                <Button variant="link" asChild className="p-0">
                    <Link href="/login">Đăng nhập</Link>
                </Button>
            </p>
        </div>
      </CardContent>
    </Card>
  );
}
