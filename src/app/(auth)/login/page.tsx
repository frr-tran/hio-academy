'use client';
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
import { useTranslation } from '@/hooks/use-translation';

export default function LoginPage() {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle>{t('welcome_back')}</CardTitle>
        <CardDescription>
          {t('login_to_your_account')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm />
        <Separator className="my-6" />
        <div className="text-center">
            <p className="text-sm text-muted-foreground">
                {t('dont_have_account')}{' '}
                <Button variant="link" asChild className="p-0">
                    <Link href="/signup">{t('signUp')}</Link>
                </Button>
            </p>
        </div>
      </CardContent>
    </Card>
  );
}
