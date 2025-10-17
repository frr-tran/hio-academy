'use client';

import { useState, useEffect } from 'react';
import { getDownloadURL, ref, StorageError } from 'firebase/storage';
import { storage } from '@/lib/firebase/config';
import Image, { ImageProps } from 'next/image';
import { Skeleton } from './ui/skeleton';

interface FirebaseStorageImageProps extends Omit<ImageProps, 'src'> {
  storagePath: string;
  fallback?: string;
}

export function FirebaseStorageImage({ storagePath, alt, className, fallback, ...props }: FirebaseStorageImageProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const fetchUrl = async () => {
      if (!storagePath) {
        if(fallback) setImageUrl(fallback);
        else setError("No path");
        return;
      }
      try {
        const imageRef = ref(storage, storagePath);
        const url = await getDownloadURL(imageRef);
        if (isMounted) {
          setImageUrl(url);
        }
      } catch (e) {
        const storageError = e as StorageError;
        if (isMounted) {
          if (storageError.code === 'storage/object-not-found' && fallback) {
            setImageUrl(fallback);
          } else {
             console.error(`Error fetching image for path "${storagePath}":`, storageError);
             setError(storageError.code);
          }
        }
      }
    };

    fetchUrl();

    return () => {
      isMounted = false;
    };
  }, [storagePath, fallback]);

  if (error && !fallback) {
    // Optional: Render a more descriptive error state
    return <div className={className} style={{ backgroundColor: '#e0e0e0' }} title={`Error: ${error}`} />;
  }
  
  if (!imageUrl) {
    return <Skeleton className={className} />;
  }

  return <Image src={imageUrl} alt={alt} className={className} {...props} />;
}

    