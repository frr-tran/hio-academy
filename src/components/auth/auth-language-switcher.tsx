'use client';

import { useTranslation } from '@/hooks/use-translation';
import { Button } from '@/components/ui/button';
import { Globe } from 'lucide-react';

export function AuthLanguageSwitcher() {
  const { language, setLanguage } = useTranslation();

  const toggleLanguage = () => {
    setLanguage(language === 'vi' ? 'en' : 'vi');
  };

  return (
    <div className="fixed bottom-4 left-4 z-10">
      <Button variant="ghost" onClick={toggleLanguage} className="flex items-center gap-2">
        <Globe className="h-4 w-4" />
        <span>{language === 'vi' ? 'English' : 'Tiếng Việt'}</span>
      </Button>
    </div>
  );
}