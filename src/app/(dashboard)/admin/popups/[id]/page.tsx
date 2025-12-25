
'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PopupForm } from '@/components/admin/popup-form';
import { useTranslation } from '@/hooks/use-translation';
import { getPopupById, Popup } from '@/firebase/popups';
import { Skeleton } from '@/components/ui/skeleton';

export default function EditPopupPage() {
  const { t } = useTranslation();
  const params = useParams();
  const popupId = params.id as string;
  const [popup, setPopup] = useState<Popup | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!popupId) return;

    async function fetchPopup() {
      try {
        const fetchedPopup = await getPopupById(popupId);
        if (fetchedPopup) {
          setPopup(fetchedPopup);
        } else {
          console.error("Không tìm thấy popup!");
        }
      } catch (error) {
        console.error("Lỗi tải popup:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchPopup();
  }, [popupId]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('popup_form_edit_title')}</CardTitle>
        <CardDescription>
          {t('popup_form_edit_desc')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-1/2" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : (
          <PopupForm popup={popup} />
        )}
      </CardContent>
    </Card>
  );
}
