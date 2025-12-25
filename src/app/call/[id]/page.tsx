'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { PhoneOff, Video, VideoOff, Camera } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function CallPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const getCameraPermission = async () => {
    if (stream) {
        // If stream already exists, just toggle it
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !videoTrack.enabled;
            setIsCameraOn(videoTrack.enabled);
        }
        return;
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true });
      setStream(mediaStream);
      setHasCameraPermission(true);
      setIsCameraOn(true);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (error) {
      console.error('Lỗi truy cập camera:', error);
      setHasCameraPermission(false);
      toast({
        variant: 'destructive',
        title: 'Từ chối truy cập camera',
        description: 'Vui lòng cho phép truy cập camera trong cài đặt trình duyệt để sử dụng tính năng này.',
      });
    }
  };
  
  const toggleCamera = () => {
    if (stream) {
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !videoTrack.enabled;
            setIsCameraOn(videoTrack.enabled);
        }
    }
  };


  const handleEndCall = () => {
    // Stop camera stream
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
    // Navigate back to the appointments page or dashboard
    router.push('/admin/appointments');
  };

  useEffect(() => {
    // Cleanup stream on component unmount
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [stream]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Cuộc gọi Video</CardTitle>
        <CardDescription>Cuộc gọi cho lịch hẹn: {params.id}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="relative aspect-video w-full bg-muted rounded-lg overflow-hidden flex items-center justify-center">
            <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
            {!isCameraOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white">
                    {hasCameraPermission === false ? (
                        <Alert variant="destructive" className="max-w-sm">
                          <AlertTitle>Yêu cầu truy cập Camera</AlertTitle>
                          <AlertDescription>
                            Bạn đã từ chối quyền truy cập camera. Vui lòng bật lại trong cài đặt trình duyệt.
                          </AlertDescription>
                        </Alert>
                    ) : (
                         <div className="text-center">
                            <Camera className="h-16 w-16 mb-4" />
                            <p>Camera của bạn đang tắt.</p>
                         </div>
                    )}
                </div>
            )}
        </div>
      </CardContent>
      <CardFooter className="flex justify-center gap-4">
        {stream ? (
            <Button onClick={toggleCamera} variant="outline" size="icon" className="h-12 w-12 rounded-full">
                {isCameraOn ? <VideoOff className="h-6 w-6" /> : <Video className="h-6 w-6" />}
            </Button>
        ) : (
            <Button onClick={getCameraPermission} variant="outline" size="icon" className="h-12 w-12 rounded-full">
                <Camera className="h-6 w-6" />
            </Button>
        )}
        <Button onClick={handleEndCall} variant="destructive" size="icon" className="h-12 w-12 rounded-full">
            <PhoneOff className="h-6 w-6" />
        </Button>
      </CardFooter>
    </Card>
  );
}
