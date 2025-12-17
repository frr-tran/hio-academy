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
import { GoogleIcon } from '@/components/icons/google-icon';
import { signInWithGoogle, getUserOnboardingStatus } from '@/firebase/auth';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';

export default function LoginPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { toast } = useToast();
  const [isGoogleLoading, setGoogleLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      const user = await signInWithGoogle();
      toast({
        title: t('success'),
        description: t('login_success_description'),
      });
      const onboardingCompleted = await getUserOnboardingStatus(user.uid);
      if (onboardingCompleted) {
        router.push('/dashboard');
      } else {
        router.push('/onboarding');
      }
    } catch (error) {
      console.error("Lỗi đăng nhập Google:", error);
      toast({
        variant: 'destructive',
        title: t('login_failed'),
        description: 'Không thể đăng nhập bằng Google. Vui lòng thử lại.',
      });
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle>{t('welcome_back')}</CardTitle>
        <CardDescription>
          {t('login_to_your_account')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
            <Button variant="outline" className="w-full" onClick={handleGoogleSignIn} disabled={isGoogleLoading}>
                {isGoogleLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <GoogleIcon className="mr-2 h-4 w-4" />}
                {t('login_with_google')}
            </Button>

            <div className="relative">
                <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-background px-2 text-muted-foreground">
                        {t('continue_with')}
                    </span>
                </div>
            </div>
            
            <LoginForm />
        </div>
        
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
