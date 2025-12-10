'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Download, UserPlus, CheckSquare, Clock } from 'lucide-react';
import Image from 'next/image';

interface HiocareApplicationModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HiocareApplicationModal({ isOpen, onOpenChange }: HiocareApplicationModalProps) {
  const steps = [
    {
      icon: <Download className="h-6 w-6 text-primary" />,
      title: "Bước 1: Tải chứng chỉ từ Hio Academy",
      description: "Bấm vào nút \"Tải xuống\" ở góc phải trên cùng của màn hình để tải về máy.",
    },
    {
      icon: <Download className="h-6 w-6 text-primary" />,
      title: "Bước 2: Tải ứng dụng HioS",
      description: "Tải app HioS để bắt đầu quá trình đăng ký. Ứng dụng hỗ trợ cả iOS và Android, giúp bạn dễ dàng theo dõi hồ sơ và công việc.",
      links: [
        { platform: 'Android', url: 'https://play.google.com/store/apps/details?id=com.eldicare.eldicare&hl=vi', label: 'Tải trên Google Play' },
        { platform: 'iOS', url: 'https://apps.apple.com/vn/app/hio/id6466456429?l=vi', label: 'Tải trên App Store' },
      ]
    },
    {
      icon: <UserPlus className="h-6 w-6 text-primary" />,
      title: "Bước 3: Đăng ký tài khoản & hoàn thiện thông tin cá nhân",
      description: "Mở app HioS → tạo tài khoản mới và điền đầy đủ thông tin cá nhân.",
    },
    {
      icon: <CheckSquare className="h-6 w-6 text-primary" />,
      title: "Bước 4: Gửi thông tin đăng ký",
      description: "Tại mục tính năng, Chọn Apply → Chọn loại hình chăm sóc bạn muốn cung cấp → Điền thông tin đăng ký và tải lên chứng chỉ của bạn.",
    },
    {
      icon: <Clock className="h-6 w-6 text-primary" />,
      title: "Bước 5: Chờ duyệt",
      description: "Hệ thống sẽ tiến hành xem xét hồ sơ của bạn trong 1–3 ngày làm việc. Bạn sẽ nhận được thông báo trực tiếp trên ứng dụng HioS khi có kết quả.",
    },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <div className="mx-auto mb-4 w-full">
            <Image
                src="https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.firebasestorage.app/o/Asset%201.png?alt=media&token=0233d3c6-85bb-4a09-a7ae-21b701054e86"
                alt="Congratulations Illustration"
                width={800}
                height={600}
                className="w-full h-auto rounded-lg object-contain"
            />
          </div>
          <DialogTitle className="text-xl font-bold text-center">Chúc mừng bạn đã đủ điều kiện đăng ký làm part time tại Hiocare</DialogTitle>
          <DialogDescription className="text-center">
            Hãy làm theo 5 bước dưới đây:
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 py-4">
          {steps.map((step, index) => (
            <div key={index} className="flex items-start gap-4">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary/10">
                {step.icon}
              </div>
              <div>
                <h4 className="font-semibold">{step.title}</h4>
                <p className="text-sm text-muted-foreground">{step.description}</p>
                {step.links && (
                  <div className="mt-3 flex flex-col sm:flex-row gap-2">
                    {step.links.map(link => (
                      <Button asChild key={link.platform} variant="outline" size="sm">
                        <a href={link.url} target="_blank" rel="noopener noreferrer">
                          {link.label}
                        </a>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} className="w-full">Đã hiểu</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
