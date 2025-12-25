
'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { PhoneOff, Video, VideoOff, Mic, MicOff, Camera, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { initializeFirebase } from '@/firebase';
import { doc, getDoc, setDoc, addDoc, collection, onSnapshot, updateDoc, deleteDoc, getDocs } from 'firebase/firestore';

const servers = {
  iceServers: [
    {
      urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'],
    },
  ],
  iceCandidatePoolSize: 10,
};

export default function CallPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuth();
  const [pc, setPc] = useState<RTCPeerConnection | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isConnecting, setIsConnecting] = useState(true);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const callId = params.id as string;

  useEffect(() => {
    const { firestore } = initializeFirebase();
    const peerConnection = new RTCPeerConnection(servers);
    setPc(peerConnection);

    const callDoc = doc(firestore, 'calls', callId);

    peerConnection.onicecandidate = event => {
        if (event.candidate) {
            const offerCandidates = collection(callDoc, 'offerCandidates');
            addDoc(offerCandidates, event.candidate.toJSON());
        }
    };

    peerConnection.ontrack = event => {
        setRemoteStream(event.streams[0]);
    };
    
    setIsConnecting(false);

    return () => {
        peerConnection.close();
        if(localStream) {
            localStream.getTracks().forEach(track => track.stop());
        }
    };
  }, [callId, localStream]);


  const startWebcam = async () => {
    const { firestore } = initializeFirebase();
    const callDoc = doc(firestore, 'calls', callId);

    if (!pc) {
      toast({ variant: 'destructive', title: 'Error', description: 'Peer connection not initialized.' });
      return;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        setLocalStream(stream);
        setIsCameraOn(true);
        setIsMicOn(true);
        setHasCameraPermission(true);

        stream.getTracks().forEach(track => {
            pc.addTrack(track, stream);
        });

        if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
        }
        
        const offerCandidates = collection(callDoc, 'offerCandidates');
        const answerCandidates = collection(callDoc, 'answerCandidates');
        
        const offerDescription = await pc.createOffer();
        await pc.setLocalDescription(offerDescription);

        const offer = {
            sdp: offerDescription.sdp,
            type: offerDescription.type,
        };

        await setDoc(callDoc, { offer });

        onSnapshot(callDoc, (snapshot) => {
            const data = snapshot.data();
            if (!pc.currentRemoteDescription && data?.answer) {
                const answerDescription = new RTCSessionDescription(data.answer);
                pc.setRemoteDescription(answerDescription);
            }
        });

        onSnapshot(answerCandidates, (snapshot) => {
            snapshot.docChanges().forEach((change) => {
                if (change.type === 'added') {
                    const candidate = new RTCIceCandidate(change.doc.data());
                    pc.addIceCandidate(candidate);
                }
            });
        });

    } catch (error) {
        console.error('Error starting webcam:', error);
        setHasCameraPermission(false);
        toast({
            variant: 'destructive',
            title: 'Camera Access Denied',
            description: 'Please enable camera and microphone permissions.',
        });
    }
  };
  
  const answerCall = async () => {
    const { firestore } = initializeFirebase();
    const callDoc = doc(firestore, 'calls', callId);

    if (!pc) {
      toast({ variant: 'destructive', title: 'Error', description: 'Peer connection not initialized.' });
      return;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        setLocalStream(stream);
        setIsCameraOn(true);
        setIsMicOn(true);
        setHasCameraPermission(true);

        stream.getTracks().forEach(track => {
            pc.addTrack(track, stream);
        });

        if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
        }

        const callData = (await getDoc(callDoc)).data();

        if (callData?.offer) {
            const offerDescription = new RTCSessionDescription(callData.offer);
            await pc.setRemoteDescription(offerDescription);

            const answerDescription = await pc.createAnswer();
            await pc.setLocalDescription(answerDescription);

            const answer = {
                type: answerDescription.type,
                sdp: answerDescription.sdp,
            };
            
            await updateDoc(callDoc, { answer });
            
             onSnapshot(collection(callDoc, 'offerCandidates'), (snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === 'added') {
                        let data = change.doc.data();
                        pc.addIceCandidate(new RTCIceCandidate(data));
                    }
                });
            });
        }
    } catch (error) {
        console.error('Error answering call:', error);
        setHasCameraPermission(false);
         toast({
            variant: 'destructive',
            title: 'Media Access Denied',
            description: 'Please enable camera and microphone permissions.',
        });
    }
  };

  const toggleCamera = () => {
    if (!localStream) return;
    const videoTrack = localStream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setIsCameraOn(videoTrack.enabled);
    }
  };

  const toggleMicrophone = () => {
    if (!localStream) return;
    const audioTrack = localStream.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setIsMicOn(audioTrack.enabled);
    }
  };

  const handleEndCall = async () => {
    const { firestore } = initializeFirebase();
    const callDoc = doc(firestore, 'calls', callId);

    if (pc) {
      pc.close();
    }
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
    }

    const offerCandidates = await getDocs(collection(callDoc, 'offerCandidates'));
    offerCandidates.forEach(async (candidate) => {
      await deleteDoc(candidate.ref);
    });

    const answerCandidates = await getDocs(collection(callDoc, 'answerCandidates'));
    answerCandidates.forEach(async (candidate) => {
      await deleteDoc(candidate.ref);
    });

    await deleteDoc(callDoc);
    
    router.push('/dashboard');
  };
  
  useEffect(() => {
    if (remoteStream && remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  if (isConnecting) {
      return (
          <Card className="w-full max-w-4xl">
              <CardContent className="h-96 flex flex-col items-center justify-center">
                  <Loader2 className="h-12 w-12 animate-spin text-primary" />
                  <p className="mt-4 text-muted-foreground">Initializing call...</p>
              </CardContent>
          </Card>
      )
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Cuộc gọi Video</CardTitle>
        <CardDescription>Cuộc gọi cho lịch hẹn: {params.id}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="relative aspect-video w-full bg-muted rounded-lg overflow-hidden flex items-center justify-center">
          <video ref={remoteVideoRef} className="w-full h-full object-cover" autoPlay playsInline />
          {!remoteStream && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white z-10">
              <p>Đang chờ người kia tham gia...</p>
            </div>
          )}

          <div
            className={cn(
              "absolute bottom-4 right-4 w-1/4 max-w-[200px] aspect-video bg-black rounded-md overflow-hidden border-2 border-white/50 z-20",
              !isCameraOn && "flex items-center justify-center bg-gray-900"
            )}
          >
            <video ref={localVideoRef} className={cn("w-full h-full object-cover", !isCameraOn && "hidden")} autoPlay muted playsInline />
            {!isCameraOn && <MicOff className="h-8 w-8 text-white" />}
          </div>

          {!localStream && hasCameraPermission === false && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-white z-30">
              <Alert variant="destructive" className="max-w-sm">
                <AlertTitle>Yêu cầu truy cập</AlertTitle>
                <AlertDescription>
                  Bạn đã từ chối quyền truy cập camera và micrô. Vui lòng bật lại trong cài đặt trình duyệt.
                </AlertDescription>
              </Alert>
            </div>
          )}
        </div>
      </CardContent>
      <CardFooter className="flex justify-center gap-4">
        {!localStream ? (
            <>
                <Button onClick={startWebcam}>Bắt đầu cuộc gọi</Button>
                <Button onClick={answerCall}>Trả lời cuộc gọi</Button>
            </>
        ) : (
            <>
            <Button onClick={toggleMicrophone} variant="outline" size="icon" className={cn("h-12 w-12 rounded-full", !isMicOn && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
                {isMicOn ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}
            </Button>
            <Button onClick={toggleCamera} variant="outline" size="icon" className={cn("h-12 w-12 rounded-full", !isCameraOn && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
                {isCameraOn ? <Video className="h-6 w-6" /> : <VideoOff className="h-6 w-6" />}
            </Button>
            <Button onClick={handleEndCall} variant="destructive" size="icon" className="h-12 w-12 rounded-full">
                <PhoneOff className="h-6 w-6" />
            </Button>
            </>
        )}
      </CardFooter>
    </Card>
  );
}
