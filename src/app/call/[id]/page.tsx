
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { PhoneOff, Video, VideoOff, Mic, MicOff, Camera, Loader2, User } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { initializeFirebase } from '@/firebase';
import { doc, getDoc, setDoc, addDoc, collection, onSnapshot, updateDoc, deleteDoc, getDocs, writeBatch } from 'firebase/firestore';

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
  
  const pc = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const callId = params.id as string;

  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isConnecting, setIsConnecting] = useState(true);
  const [isJoined, setIsJoined] = useState(false);
  const [remoteUserJoined, setRemoteUserJoined] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  // Initialize Peer Connection
  useEffect(() => {
    pc.current = new RTCPeerConnection(servers);
    setIsConnecting(false);

    // Cleanup on unmount
    return () => {
      if (pc.current) {
        pc.current.close();
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const setupStreamsAndListeners = useCallback(async () => {
    if (!pc.current) return;
    
    // Get local media stream
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      setIsCameraOn(true);
      setIsMicOn(true);
      setHasCameraPermission(true);

      // Add tracks to peer connection
      stream.getTracks().forEach(track => {
        pc.current!.addTrack(track, stream);
      });
    } catch (error) {
      console.error('Error getting media devices.', error);
      setHasCameraPermission(false);
      toast({
        variant: 'destructive',
        title: 'Lỗi truy cập thiết bị',
        description: 'Vui lòng cấp quyền truy cập camera và microphone.',
      });
      return;
    }

    // Handle remote tracks
    pc.current.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        remoteStreamRef.current = event.streams[0];
        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
        setRemoteUserJoined(true);
      }
    };
    setIsJoined(true);
  }, [toast]);
  

  const handleJoinCall = useCallback(async () => {
    if (!user || !pc.current) return;

    await setupStreamsAndListeners();
    if (!localStreamRef.current) {
      // setupStreamsAndListeners would have shown a toast
      return;
    }
    
    const { firestore } = initializeFirebase();
    const callDoc = doc(firestore, 'calls', callId);
    const offerCandidates = collection(callDoc, 'offerCandidates');
    const answerCandidates = collection(callDoc, 'answerCandidates');

    pc.current.onicecandidate = event => {
        event.candidate && addDoc(offerCandidates, event.candidate.toJSON());
    };
    
    // Check if an offer already exists
    const callSnapshot = await getDoc(callDoc);
    
    if (callSnapshot.exists() && callSnapshot.data().offer) {
        // --- This user is the CALLEE ---
        console.log("Found offer, acting as callee.");

        pc.current.onicecandidate = event => {
          event.candidate && addDoc(answerCandidates, event.candidate.toJSON());
        };

        const offerDescription = new RTCSessionDescription(callSnapshot.data().offer);
        await pc.current.setRemoteDescription(offerDescription);

        const answerDescription = await pc.current.createAnswer();
        await pc.current.setLocalDescription(answerDescription);
        
        const answer = {
            type: answerDescription.type,
            sdp: answerDescription.sdp,
        };

        await updateDoc(callDoc, { answer });

        onSnapshot(offerCandidates, snapshot => {
            snapshot.docChanges().forEach(change => {
                if (change.type === 'added') {
                    const data = change.doc.data();
                    pc.current!.addIceCandidate(new RTCIceCandidate(data));
                }
            });
        });

    } else {
        // --- This user is the CALLER ---
        console.log("No offer found, acting as caller.");
        
        pc.current.onicecandidate = event => {
            event.candidate && addDoc(offerCandidates, event.candidate.toJSON());
        };

        const offerDescription = await pc.current.createOffer();
        await pc.current.setLocalDescription(offerDescription);
        
        const offer = {
            sdp: offerDescription.sdp,
            type: offerDescription.type,
        };

        await setDoc(callDoc, { offer });

        onSnapshot(callDoc, (snapshot) => {
            const data = snapshot.data();
            if (!pc.current!.currentRemoteDescription && data?.answer) {
                const answerDescription = new RTCSessionDescription(data.answer);
                pc.current!.setRemoteDescription(answerDescription);
            }
        });

        onSnapshot(answerCandidates, (snapshot) => {
            snapshot.docChanges().forEach((change) => {
                if (change.type === 'added') {
                    const candidate = new RTCIceCandidate(change.doc.data());
                    pc.current!.addIceCandidate(candidate);
                }
            });
        });
    }
  }, [user, callId, setupStreamsAndListeners]);

  const toggleCamera = () => {
    if (!localStreamRef.current) return;
    const videoTrack = localStreamRef.current.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setIsCameraOn(videoTrack.enabled);
    }
  };

  const toggleMicrophone = () => {
    if (!localStreamRef.current) return;
    const audioTrack = localStreamRef.current.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setIsMicOn(audioTrack.enabled);
    }
  };

  const handleEndCall = async () => {
    if (pc.current) {
        pc.current.close();
    }
    if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
    }

    try {
        const { firestore } = initializeFirebase();
        const callDoc = doc(firestore, 'calls', callId);

        // Delete ICE candidates in subcollections
        const offerCandidates = await getDocs(collection(callDoc, 'offerCandidates'));
        const answerCandidates = await getDocs(collection(callDoc, 'answerCandidates'));
        
        const batch = writeBatch(firestore);
        offerCandidates.forEach(doc => batch.delete(doc.ref));
        answerCandidates.forEach(doc => batch.delete(doc.ref));
        
        // Finally, delete the main call document
        batch.delete(callDoc);

        await batch.commit();

    } catch (error) {
        console.error("Error cleaning up call documents:", error);
    }
    
    router.push('/dashboard');
  };
  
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
          {!remoteUserJoined && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white z-10">
              <User className="h-16 w-16 mb-4" />
              <p>Đang chờ người kia tham gia...</p>
            </div>
          )}

          <video ref={localVideoRef} className={cn(
                "absolute bottom-4 right-4 w-1/4 max-w-[200px] aspect-video bg-black rounded-md overflow-hidden border-2 border-white/50 z-20 object-cover",
                !isCameraOn && "hidden"
              )} autoPlay muted playsInline />
            
          {!localStreamRef.current && hasCameraPermission === false && (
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
        {!isJoined ? (
            <Button onClick={handleJoinCall}>Tham gia cuộc gọi</Button>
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

