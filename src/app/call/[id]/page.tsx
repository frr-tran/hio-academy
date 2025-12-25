'use client';

import { useEffect, useRef, useState }from 'react';
import { useParams, useRouter }from 'next/navigation';
import { Button }from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter }from '@/components/ui/card';
import { PhoneOff, Video, VideoOff, Mic, MicOff, User }from 'lucide-react';
import { useToast }from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle }from '@/components/ui/alert';
import { cn }from '@/lib/utils';

export default function CallPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null); // Ref for remote video
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);


  const getCameraPermission = async () => {
    if (stream) {
      toggleCamera();
      return;
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setStream(mediaStream);
      setHasCameraPermission(true);
      setIsCameraOn(true);
      setIsMicOn(true); // Mic is on by default when stream is acquired
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = mediaStream;
      }
    } catch (error) {
      console.error('Error accessing media devices:', error);
      setHasCameraPermission(false);
      toast({
        variant: 'destructive',
        title: 'Media Access Denied',
        description: 'Please enable camera and microphone permissions in your browser settings.',
      });
    }
  };

  const toggleCamera = () => {
    if (!stream) {
      getCameraPermission();
      return;
    }
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setIsCameraOn(videoTrack.enabled);
    }
  };

  const toggleMicrophone = () => {
    if (!stream) return;
    const audioTrack = stream.getAudioTracks()[0];
    if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMicOn(audioTrack.enabled);
    }
  }

  const handleEndCall = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }
    router.push('/admin/appointments');
  };

  useEffect(() => {
    // Automatically try to get permissions when component mounts
    getCameraPermission();

    // Cleanup stream on component unmount
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Cuộc gọi Video</CardTitle>
        <CardDescription>Cuộc gọi cho lịch hẹn: {params.id}</CardDescription>
      </CardHeader>
      <CardContent>
        {/* Remote Video - Main View */}
        <div className="relative aspect-video w-full bg-muted rounded-lg overflow-hidden flex items-center justify-center">
            {/* This is where the remote user's video would go. For now, it's a placeholder. */}
            <video ref={remoteVideoRef} className="w-full h-full object-cover" autoPlay playsInline />
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white z-10">
                <User className="h-16 w-16 mb-4" />
                <p>Đang chờ người kia tham gia...</p>
            </div>

            {/* Local Video - Picture-in-Picture View */}
            <div className={cn(
                "absolute bottom-4 right-4 w-1/4 max-w-[200px] aspect-video bg-black rounded-md overflow-hidden border-2 border-white/50 z-20",
                !isCameraOn && "hidden"
            )}>
                <video ref={localVideoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
            </div>

            {!isCameraOn && hasCameraPermission === false && (
                 <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-white z-30">
                    <Alert variant="destructive" className="max-w-sm">
                        <AlertTitle>Yêu cầu truy cập Camera</AlertTitle>
                        <AlertDescription>
                        Bạn đã từ chối quyền truy cập camera. Vui lòng bật lại trong cài đặt trình duyệt.
                        </AlertDescription>
                    </Alert>
                 </div>
            )}
        </div>
      </CardContent>
      <CardFooter className="flex justify-center gap-4">
        <Button onClick={toggleMicrophone} variant="outline" size="icon" className={cn("h-12 w-12 rounded-full", !isMicOn && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
            {isMicOn ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}
        </Button>
        <Button onClick={toggleCamera} variant="outline" size="icon" className={cn("h-12 w-12 rounded-full", !isCameraOn && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
            {isCameraOn ? <Video className="h-6 w-6" /> : <VideoOff className="h-6 w-6" />}
        </Button>
        <Button onClick={handleEndCall} variant="destructive" size="icon" className="h-12 w-12 rounded-full">
            <PhoneOff className="h-6 w-6" />
        </Button>
      </CardFooter>
    </Card>
  );
}
