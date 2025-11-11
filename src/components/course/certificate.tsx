'use client';

import { forwardRef } from 'react';
import { Award } from 'lucide-react';
import { Logo } from '@/components/logo';
import { useTranslation } from '@/hooks/use-translation';
import Image from 'next/image';

interface CertificateProps {
  courseTitle: string;
  userName: string;
  completionDate: Date | null;
  congratulatoryMessage: string;
}

export const Certificate = forwardRef<HTMLDivElement, CertificateProps>(
  ({ courseTitle, userName, completionDate, congratulatoryMessage }, ref) => {
    const { t } = useTranslation();
    return (
      <div ref={ref} className="bg-white dark:bg-card border-4 border-yellow-500 rounded-lg shadow-2xl p-4 sm:p-8 relative overflow-hidden">
          <Image
            src="https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.firebasestorage.app/o/Blue%20Gradient%20Creative%20Recognition%20Certificate.png?alt=media&token=cc467857-5e72-4206-ae02-d5c8b1b4f6e1"
            alt="Certificate background"
            layout="fill"
            objectFit="cover"
            quality={100}
            className="absolute top-0 left-0 z-0"
          />
          <div className="relative z-10 flex flex-col items-center text-center space-y-4 sm:space-y-6 text-gray-800 dark:text-gray-800">
              <Logo className="max-w-[250px] sm:max-w-[300px] !p-0" />
              
              <div className="space-y-1 sm:space-y-2">
                  <p className="text-base sm:text-lg font-medium tracking-wider text-muted-foreground">{t('certificate_of_completion')}</p>
                  <p className="text-xs sm:text-sm text-muted-foreground">{t('proudly_presented_to')}</p>
              </div>

              <h1 className="text-3xl font-bold text-primary font-headline tracking-tight">{userName}</h1>

              <p className="max-w-2xl text-center text-sm sm:text-base text-muted-foreground">
                  {t('for_successfully_completing_the_course')}
              </p>
              <h2 className="text-2xl font-semibold text-foreground">{courseTitle}</h2>
              
              <Image
                src="https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.firebasestorage.app/o/e2445879-f563-42d6-aaf6-9ad2b2cec0d7.png?alt=media&token=aa446995-3d83-4205-a9db-13fe49618be0"
                alt="Medal"
                width={80}
                height={80}
                className="my-2 sm:my-4"
              />
              
              <blockquote className="max-w-2xl text-center text-lg italic border-l-4 border-primary pl-4">
                  {congratulatoryMessage || t('cw_congrats_message_default')}
              </blockquote>

              <div className="border-t-2 border-dashed w-3/4 my-4 sm:my-6"></div>

              <div className="flex flex-col sm:flex-row justify-between w-full max-w-md text-sm space-y-4 sm:space-y-0">
                  <div className="flex flex-col items-center">
                      <p className="font-bold border-b-2 border-foreground pb-1 px-4">{completionDate ? completionDate.toLocaleDateString() : new Date().toLocaleDateString()}</p>
                      <p className="text-xs text-muted-foreground mt-1">{t('completion_date')}</p>
                  </div>
                   <div className="flex flex-col items-center">
                      <p className="font-bold border-b-2 border-foreground pb-1 px-4">{t('hioacademy_team')}</p>
                      <p className="text-xs text-muted-foreground mt-1">{t('authorized_signature')}</p>
                  </div>
              </div>
          </div>
      </div>
    );
  }
);
Certificate.displayName = 'Certificate';
