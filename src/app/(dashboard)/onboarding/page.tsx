'use client';

import { OnboardingForm } from '@/components/auth/onboarding-form';
import { Logo } from '@/components/logo';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default function OnboardingPage() {
  return (
    <>
      <Logo className="justify-center" />
      <Card>
        <CardHeader className="text-center">
          <CardTitle>Chào mừng đến với HioAcademy!</CardTitle>
          <CardDescription>
            Vui lòng trả lời một vài câu hỏi để chúng tôi có thể cá nhân hóa trải nghiệm của bạn.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OnboardingForm />
        </CardContent>
      </Card>
    </>
  );
}
