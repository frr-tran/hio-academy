'use client';

import { forwardRef } from 'react';
import { Award } from 'lucide-react';
import { Logo } from '@/components/logo';

interface CertificateProps {
  courseTitle: string;
  userName: string;
  completionDate: Date | null;
  congratulatoryMessage: string;
}

export const Certificate = forwardRef<HTMLDivElement, CertificateProps>(
  ({ courseTitle, userName, completionDate, congratulatoryMessage }, ref) => {
    return (
      <div ref={ref} className="bg-white dark:bg-card border-4 border-yellow-500 rounded-lg shadow-2xl p-8 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-blue-50 to-purple-50 dark:from-gray-800/20 dark:to-gray-900/20 opacity-50 z-0"></div>
          <div className="relative z-10 flex flex-col items-center text-center space-y-6 text-gray-800 dark:text-gray-200">
              <Logo className="max-w-[240px]" />
              
              <div className="space-y-2">
                  <p className="text-lg font-medium tracking-wider text-muted-foreground">CHỨNG NHẬN HOÀN THÀNH</p>
                  <p className="text-sm text-muted-foreground">Trân trọng trao cho</p>
              </div>

              <h1 className="text-5xl font-bold text-primary font-headline tracking-tight">{userName}</h1>

              <p className="max-w-2xl text-center text-muted-foreground">
                  Vì đã hoàn thành xuất sắc khóa học
              </p>
              <h2 className="text-3xl font-semibold text-foreground">{courseTitle}</h2>
              
              <Award className="w-24 h-24 text-yellow-500 my-4" />
              
              <blockquote className="max-w-2xl text-center text-lg italic border-l-4 border-primary pl-4">
                  {congratulatoryMessage || "Chúc mừng thành tích và sự cống hiến xuất sắc của bạn. Sự chăm chỉ của bạn đã được đền đáp, và chúng tôi chúc bạn những điều tốt đẹp nhất trong những nỗ lực trong tương lai."}
              </blockquote>

              <div className="border-t-2 border-dashed w-3/4 my-6"></div>

              <div className="flex justify-between w-full max-w-md text-sm">
                  <div className="flex flex-col items-center">
                      <p className="font-bold border-b-2 border-foreground pb-1 px-4">{completionDate ? completionDate.toLocaleDateString() : new Date().toLocaleDateString()}</p>
                      <p className="text-xs text-muted-foreground mt-1">Ngày hoàn thành</p>
                  </div>
                   <div className="flex flex-col items-center">
                      <p className="font-bold border-b-2 border-foreground pb-1 px-4">Nhân viên HioAcademy</p>
                      <p className="text-xs text-muted-foreground mt-1">Chữ ký được ủy quyền</p>
                  </div>
              </div>
          </div>
      </div>
    );
  }
);
Certificate.displayName = 'Certificate';
