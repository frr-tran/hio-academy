'use client';

import { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { PhoneOff, Video, VideoOff, Mic, MicOff, Loader2, User, ArrowLeft, RefreshCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { initializeFirebase } from '@/firebase';
import { doc, getDoc, setDoc, addDoc, collection, onSnapshot, updateDoc, deleteDoc, getDocs, query, writeBatch } from 'firebase/firestore';
import { useTranslation } from '@/hooks/use-translation';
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
  const remoteStreamRef = useRef<MediaStream | null>(new MediaStream());

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  
  const [isJoined, setIsJoined] = useState(false);
  const [callStatus, setCallStatus] = useState<'connecting' | 'connected' | 'error' | 'disconnected'>('connecting');
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [hasMicPermission, setHasMicPermission] = useState<boolean | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(true);

  // This effect ensures the remote video element is set up to receive tracks.
  useEffect(() => {
    if (remoteVideoRef.current && remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, []);
  
  const setupCall = useCallback(async () => {
    if (!user || !callId || !localStreamRef.current) {
        console.error("Pre-requisites for setting up call not met.");
        return;
    }

    pc.current = new RTCPeerConnection(servers);

    // Add initial tracks (likely just audio at this point)
    localStreamRef.current.getTracks().forEach(track => {
        if(pc.current) {
            pc.current.addTrack(track, localStreamRef.current!);
        }
    });

    pc.current.ontrack = (event) => {
        event.streams[0].getTracks().forEach((track) => {
            remoteStreamRef.current?.addTrack(track);
        });
        // The srcObject is already set on the remoteVideoRef, so we don't need to set it again.
    };

    const peerConnection = pc.current;

    const callDocRef = doc(db, 'calls', callId);
    const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
    const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

    peerConnection.onicecandidate = event => {
        if (event.candidate) {
            getDoc(callDocRef).then(docSnap => {
                const data = docSnap.data();
                if (data?.answer) {
                    addDoc(answerCandidatesCol, event.candidate!.toJSON());
                } else {
                    addDoc(offerCandidatesCol, event.candidate!.toJSON());
                }
            });
        }
    };
    
    peerConnection.onconnectionstatechange = () => {
      const state = peerConnection.connectionState;
      if (state === 'connected') {
          setCallStatus('connected');
      } else if (['disconnected', 'closed', 'failed'].includes(state)) {
          setCallStatus('disconnected');
      }
    };
    
    onSnapshot(offerCandidatesCol, snapshot => {
        snapshot.docChanges().forEach(change => {
            if (change.type === 'added') {
                peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            }
        });
    });

    onSnapshot(answerCandidatesCol, snapshot => {
        snapshot.docChanges().forEach(change => {
            if (change.type === 'added') {
                peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            }
        });
    });

    const callDocSnap = await getDoc(callDocRef);
    if (callDocSnap.exists() && callDocSnap.data()?.offer) {
        const offerDescription = callDocSnap.data().offer;
        await peerConnection.setRemoteDescription(new RTCSessionDescription(offerDescription));
        
        const answerDescription = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answerDescription);
        await updateDoc(callDocRef, { answer: { type: answerDescription.type, sdp: answerDescription.sdp } });

    } else {
        const offerDescription = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offerDescription);
        await setDoc(callDocRef, { offer: { type: offerDescription.type, sdp: offerDescription.sdp } });
        onSnapshot(callDocRef, (snapshot) => {
            const data = snapshot.data();
            if (!peerConnection.currentRemoteDescription && data?.answer) {
                const answerDescription = new RTCSessionDescription(data.answer);
                peerConnection.setRemoteDescription(answerDescription);
            }
        });
    }
  }, [callId, user]);


  const handleJoinCall = async () => {
    setIsJoined(true);
    try {
        // First, try to get only audio
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        localStreamRef.current = stream;
        setHasMicPermission(true);
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream; // This will show nothing for video, which is fine
        }
        await setupCall();
    } catch (error) {
        console.error("Could not get microphone permission:", error);
        setHasMicPermission(false);
        toast({
            variant: "destructive",
            title: t('access_required'),
            description: t('permission_denied_instructions'),
        });
    }
  };
  
  const handleEndCall = async () => {
    if (pc.current) {
        pc.current.close();
        pc.current = null;
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());

    if (!callId) return;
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
    }
    router.back();
  };

  const toggleMic = () => {
    if (!localStreamRef.current) return;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !track.enabled;
      setIsMicMuted(!track.enabled);
    });
  };

  const toggleCamera = async () => {
    if (!pc.current || !localStreamRef.current) return;

    const videoTrack = localStreamRef.current.getVideoTracks()[0];

    if (videoTrack) {
        // If track exists, just toggle it
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOff(!videoTrack.enabled);
    } else {
        // If no video track, request it
        try {
            const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
            const newVideoTrack = videoStream.getVideoTracks()[0];
            localStreamRef.current.addTrack(newVideoTrack);
            
            // Add track to the peer connection
            const sender = pc.current.addTrack(newVideoTrack, localStreamRef.current);
            
            // Update local video element
            if (localVideoRef.current) {
                localVideoRef.current.srcObject = localStreamRef.current;
            }
            
            setIsCameraOff(false);
            setHasCameraPermission(true);

        } catch (error) {
            console.error("Could not get camera permission:", error);
            setHasCameraPermission(false);
            toast({
                variant: "destructive",
                title: t('access_required'),
                description: t('permission_denied_instructions'),
            });
        }
    }
  };


  if (hasMicPermission === false) {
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
      
        <video ref={remoteVideoRef} className="w-full h-full object-cover" autoPlay playsInline disablePictureInPicture />

        {callStatus !== 'connected' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 z-10">
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="h-12 w-12 animate-spin" />
                <p className="text-xl">{t('waiting_for_other_user')}</p>
              </div>
            </div>
        )}

        <div className={cn(
            "absolute top-4 right-4 w-1/4 max-w-[200px] aspect-video rounded-lg border-2 border-white/30 z-20 overflow-hidden",
            isCameraOff ? "bg-gray-900 flex items-center justify-center" : "bg-black"
        )}>
             <video ref={localVideoRef} className={cn("w-full h-full object-cover", isCameraOff && "hidden")} autoPlay playsInline muted />
             {isCameraOff && <User className="h-1/3 w-3/3 text-gray-500" />}
        </div>
            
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
