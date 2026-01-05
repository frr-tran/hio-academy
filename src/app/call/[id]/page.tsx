'use client';

import { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { PhoneOff, Video, VideoOff, Mic, MicOff, Loader2, RefreshCcw, Smile, User, ArrowLeft, Settings } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { initializeFirebase } from '@/firebase';
import { doc, getDoc, setDoc, addDoc, collection, onSnapshot, updateDoc, deleteDoc, getDocs, serverTimestamp, query, where, writeBatch } from 'firebase/firestore';
import { useTranslation } from '@/hooks/use-translation';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

const servers = {
  iceServers: [
    {
      urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'],
    },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ],
  iceCandidatePoolSize: 10,
};

function CallComponent() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  const callId = params.id as string;

  const pc = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(new MediaStream()); // Initialize here

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const [callStatus, setCallStatus] = useState<'connecting' | 'connected' | 'error' | 'disconnected'>('connecting');
  const [hasPermissions, setHasPermissions] = useState<boolean | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isJoined, setIsJoined] = useState(false);

  useEffect(() => {
    // This effect ensures that the remote video element is always updated when the remote stream changes.
    if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, []);

  const setupLocalStream = useCallback(async (audio: boolean, video: boolean) => {
    if (!audio && !video) {
        localStreamRef.current?.getTracks().forEach(track => track.stop());
        localStreamRef.current = null;
        if (localVideoRef.current) localVideoRef.current.srcObject = null;
        return null;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio, video });

        if (localStreamRef.current) {
            // Add new tracks without stopping old ones
            stream.getTracks().forEach(newTrack => {
                const existingTrack = localStreamRef.current!.getTracks().find(t => t.kind === newTrack.kind);
                if (existingTrack) {
                    localStreamRef.current!.removeTrack(existingTrack);
                    existingTrack.stop();
                }
                localStreamRef.current!.addTrack(newTrack);
            });
        } else {
            localStreamRef.current = stream;
        }

        if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
        }
        
        // Update states based on actual track status
        const audioTrack = localStreamRef.current.getAudioTracks()[0];
        const videoTrack = localStreamRef.current.getVideoTracks()[0];
        if (audioTrack) setIsMicMuted(!audioTrack.enabled);
        if (videoTrack) setIsCameraOff(!videoTrack.enabled);

        setHasPermissions(true);
        return localStreamRef.current;
    } catch (error) {
        console.error("Error accessing media devices:", error);
        setHasPermissions(false);
        toast({
            variant: "destructive",
            title: "Thiết bị lỗi",
            description: "Không thể truy cập camera hoặc microphone. Vui lòng kiểm tra quyền truy cập.",
        });
        return null;
    }
  }, [toast]);

  // Main call setup logic
  useEffect(() => {
    if (!isJoined || !user || !pc.current) return;
    
    let answerCandidatesUnsubscribe: () => void;
    let offerCandidatesUnsubscribe: () => void;
    let callDocUnsubscribe: () => void;

    const setup = async () => {
        const { firestore } = initializeFirebase();
        const callDocRef = doc(firestore, 'calls', callId);
        const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
        const answerCandidatesCol = collection(callDocRef, 'answerCandidates');
        
        pc.current!.onicecandidate = (event) => {
            if (event.candidate) {
                getDoc(callDocRef).then((docSnap) => {
                    if (docSnap.exists() && docSnap.data()?.answer) {
                        addDoc(answerCandidatesCol, event.candidate.toJSON());
                    } else {
                        addDoc(offerCandidatesCol, event.candidate.toJSON());
                    }
                });
            }
        };

        const callDocSnap = await getDoc(callDocRef);

        if (callDocSnap.exists() && callDocSnap.data()?.offer) { // Callee logic
            const offerDescription = callDocSnap.data().offer;
            await pc.current!.setRemoteDescription(new RTCSessionDescription(offerDescription));
            
            const answerDescription = await pc.current!.createAnswer();
            await pc.current!.setLocalDescription(answerDescription);

            await updateDoc(callDocRef, { answer: { type: answerDescription.type, sdp: answerDescription.sdp } });

            offerCandidatesUnsubscribe = onSnapshot(offerCandidatesCol, snapshot => {
                snapshot.docChanges().forEach(change => {
                    if (change.type === 'added') pc.current!.addIceCandidate(new RTCIceCandidate(change.doc.data()));
                });
            });
        } else { // Caller logic
            const offerDescription = await pc.current!.createOffer();
            await pc.current!.setLocalDescription(offerDescription);
            await setDoc(callDocRef, { offer: { type: offerDescription.type, sdp: offerDescription.sdp } });
            
            callDocUnsubscribe = onSnapshot(callDocRef, snapshot => {
                const data = snapshot.data();
                if (!pc.current?.currentRemoteDescription && data?.answer) {
                    pc.current!.setRemoteDescription(new RTCSessionDescription(data.answer));
                }
            });

            answerCandidatesUnsubscribe = onSnapshot(answerCandidatesCol, snapshot => {
                snapshot.docChanges().forEach(change => {
                    if (change.type === 'added') pc.current!.addIceCandidate(new RTCIceCandidate(change.doc.data()));
                });
            });
        }
    };
    
    setup();

    return () => {
        answerCandidatesUnsubscribe?.();
        offerCandidatesUnsubscribe?.();
        callDocUnsubscribe?.();
    };

  }, [isJoined, user, callId]);

  const handleJoinCall = async () => {
    // 1. Get audio-only stream first for quick entry
    const stream = await setupLocalStream(true, false);
    if (!stream) return;

    // 2. Initialize PeerConnection
    pc.current = new RTCPeerConnection(servers);
    
    // Add initial audio track
    stream.getAudioTracks().forEach(track => pc.current!.addTrack(track, stream));

    // 3. Set up track and connection state listeners
    pc.current.ontrack = (event) => {
        event.streams[0].getTracks().forEach((track) => {
            remoteStreamRef.current?.addTrack(track);
        });
        // The srcObject is already set, the browser will handle the update
        if (remoteVideoRef.current) {
            remoteVideoRef.current.play().catch(e => console.error("Remote play failed", e));
        }
    };
    pc.current.onconnectionstatechange = () => {
      const state = pc.current?.connectionState;
      if (state === 'connected') setCallStatus('connected');
      else if (['disconnected', 'closed', 'failed'].includes(state || '') setCallStatus('disconnected');
    };

    // 4. Set state to trigger the main useEffect
    setIsJoined(true);
  };
  
  const handleEndCall = async () => {
    if (pc.current) {
        pc.current.close();
        pc.current = null;
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());

    const { firestore } = initializeFirebase();
    const callDocRef = doc(firestore, 'calls', callId);
    
    try {
        const batch = writeBatch(firestore);
        
        const offerCandidatesQuery = query(collection(callDocRef, 'offerCandidates'));
        const answerCandidatesQuery = query(collection(callDocRef, 'answerCandidates'));

        const [offerCandidatesSnap, answerCandidatesSnap] = await Promise.all([
            getDocs(offerCandidatesQuery),
            getDocs(answerCandidatesQuery)
        ]);

        offerCandidatesSnap.forEach(doc => batch.delete(doc.ref));
        answerCandidatesSnap.forEach(doc => batch.delete(doc.ref));
        
        batch.delete(callDocRef);

        await batch.commit();
    } catch (error) {
        console.error("Error cleaning up call documents:", error);
        toast({ variant: "destructive", title: "Lỗi dọn dẹp", description: "Không thể xóa dữ liệu cuộc gọi cũ." });
    }

    router.back();
  };

  const toggleMic = () => {
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !track.enabled;
      setIsMicMuted(!track.enabled);
    });
  };

  const toggleCamera = async () => {
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOff(!videoTrack.enabled);
    } else {
        // No video track exists, so we need to request it
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            const newVideoTrack = stream.getVideoTracks()[0];
            localStreamRef.current?.addTrack(newVideoTrack);
            pc.current?.addTrack(newVideoTrack, localStreamRef.current!);
            setIsCameraOff(false);
            
             pc.current?.createOffer()
                .then(offer => pc.current!.setLocalDescription(offer))
                .then(() => {
                    const { firestore } = initializeFirebase();
                    const callDocRef = doc(firestore, 'calls', callId);
                    const localDescription = pc.current!.localDescription;
                    if(localDescription) {
                       updateDoc(callDocRef, { offer: { type: localDescription.type, sdp: localDescription.sdp } });
                    }
                })
        } catch (error) {
            console.error("Failed to get video track:", error);
            toast({ variant: "destructive", title: "Lỗi Camera", description: "Không thể truy cập camera của bạn."});
        }
    }
  };

  if (hasPermissions === false) {
    return (
        <div className="h-screen w-screen flex flex-col items-center justify-center bg-gray-800 text-white p-4">
              <Alert variant="destructive" className="max-w-sm">
                <AlertTitle>{t('access_required')}</AlertTitle>
                <AlertDescription>{t('permission_denied_instructions')}</AlertDescription>
              </Alert>
              <Button onClick={() => router.back()} variant="ghost" className="mt-4 text-white">
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('go_back')}
            </Button>
        </div>
    )
  }

  if (!isJoined) {
      return (
          <div className="h-screen w-screen flex flex-col items-center justify-center bg-gray-800 text-white p-4">
              <div className="text-center space-y-4">
                  <h1 className="text-3xl font-bold">Sẵn sàng tham gia?</h1>
                  <p className="text-muted-foreground">Bạn sắp tham gia một cuộc gọi video.</p>
                  <Button onClick={handleJoinCall} size="lg">
                      Tham gia cuộc gọi
                  </Button>
              </div>
          </div>
      )
  }

  return (
    <div className="h-screen w-screen bg-black text-white flex flex-col relative">
        <video ref={remoteVideoRef} className="w-full h-full object-cover" autoPlay playsInline />

        {callStatus !== 'connected' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 z-10">
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="h-12 w-12 animate-spin" />
                <p className="text-xl">{t('waiting_for_other_user')}</p>
              </div>
            </div>
        )}

        <video ref={localVideoRef} className={cn(
            "absolute top-4 right-4 w-1/4 max-w-[200px] aspect-video bg-gray-900 rounded-lg overflow-hidden border-2 border-white/30 z-20 object-cover",
            isCameraOff && "hidden"
        )} autoPlay playsInline muted />
        
        {!isCameraOff && (
            <div className={cn(
                "absolute top-4 right-4 w-1/4 max-w-[200px] aspect-video bg-gray-900 rounded-lg border-2 border-white/30 z-20 flex items-center justify-center",
                 !isCameraOff && "hidden"
            )}>
                <User className="h-1/3 w-1/3 text-gray-500" />
            </div>
        )}
            
        <div className="absolute bottom-0 left-0 right-0 z-30 p-4 bg-gradient-to-t from-black/70 to-transparent">
            <div className="flex justify-center gap-4">
                <Button onClick={toggleMic} variant="outline" size="icon" className={cn("bg-white/10 border-white/20 hover:bg-white/20 h-16 w-16 rounded-full text-white", isMicMuted && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
                    {isMicMuted ? <MicOff className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
                </Button>
                <Button onClick={toggleCamera} variant="outline" size="icon" className={cn("bg-white/10 border-white/20 hover:bg-white/20 h-16 w-16 rounded-full text-white", isCameraOff && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
                    {isCameraOff ? <VideoOff className="h-7 w-7" /> : <Video className="h-7 w-7" />}
                </Button>
                <Button onClick={handleEndCall} variant="destructive" size="icon" className="h-16 w-16 rounded-full">
                    <PhoneOff className="h-7 w-7" />
                </Button>
            </div>
        </div>
    </div>
  );
}

export default function Page() {
    return (
        <Suspense fallback={<div className="flex h-screen w-screen items-center justify-center bg-gray-800"><Loader2 className="h-12 w-12 animate-spin text-white"/></div>}>
            <CallComponent />
        </Suspense>
    )
}
