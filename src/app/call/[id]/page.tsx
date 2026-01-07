'use client';

import { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { PhoneOff, Video, VideoOff, Mic, MicOff, Loader2, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { initializeFirebase } from '@/firebase';
import {
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  onSnapshot,
  updateDoc,
  getDocs,
  writeBatch,
  Firestore,
} from 'firebase/firestore';
import { useTranslation } from '@/hooks/use-translation';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

const servers: RTCConfiguration = {
  iceServers: [
    { urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  ],
  iceCandidatePoolSize: 10,
};

type CallStatus = 'connecting' | 'connected' | 'error' | 'disconnected';
type Role = 'offerer' | 'answerer';

function CallComponent() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  const callId = params.id as string;
  const dbRef = useRef<Firestore | null>(null);

  const pc = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const [callStatus, setCallStatus] = useState<CallStatus>('connecting');
  const [hasMicPermission, setHasMicPermission] = useState<boolean | undefined>(undefined);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | undefined>(undefined);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(true);
  const [isJoined, setIsJoined] = useState(false);

  // listeners to clean up
  const unsubCallDocRef = useRef<Unsubscribe | null>(null);
  const unsubOfferCandidatesRef = useRef<Unsubscribe | null>(null);
  const unsubAnswerCandidatesRef = useRef<Unsubscribe | null>(null);

  const roleRef = useRef<Role | null>(null);

  // Setup local media
  const setupLocalStream = useCallback(async (withVideo: boolean, withAudio: boolean): Promise<MediaStream | null> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: withAudio, video: withVideo });
      
      // Stop previous tracks if they exist
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }
      localStreamRef.current = stream;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      
      if (withAudio) setHasMicPermission(true);
      if (withVideo) setHasCameraPermission(true);

      // If PC exists, replace tracks for negotiation
      if (pc.current) {
          stream.getTracks().forEach(newTrack => {
              const sender = pc.current?.getSenders().find(s => s.track?.kind === newTrack.kind);
              if (sender) {
                  sender.replaceTrack(newTrack);
              }
          });
      }

      return stream;
    } catch (error) {
      console.error('Error getting media stream:', error);
      const name = (error as Error).name;
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        if (withVideo) setHasCameraPermission(false);
        if (withAudio) setHasMicPermission(false);
      }
      return null;
    }
  }, []);
  
  const setupCall = useCallback(async () => {
    if (!user || !callId) return;
    if (!dbRef.current) {
      dbRef.current = initializeFirebase().firestore;
    }
    
    pc.current = new RTCPeerConnection(servers);
    const peerConnection = pc.current;

    // Stable remote stream reference
    remoteStreamRef.current = new MediaStream();
    if(remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }

    // Add local tracks to the connection
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStreamRef.current!);
      });
    }

    // Handle remote tracks
    peerConnection.ontrack = (event) => {
        event.streams[0].getTracks().forEach((track) => {
            // Check if track already exists to avoid duplicates
            if (!remoteStreamRef.current?.getTrackById(track.id)) {
                remoteStreamRef.current?.addTrack(track);
            }
        });
    };

    const callDocRef = doc(dbRef.current, 'calls', callId);
    const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
    const answerCandidatesCol = collection(callDocRef, 'answerCandidates');
    
    // Decide role based on document existence
    const callSnap = await getDoc(callDocRef);
    roleRef.current = callSnap.exists() && callSnap.data()?.offer ? 'answerer' : 'offerer';

    // Handle ICE candidates
    peerConnection.onicecandidate = async (event) => {
      if (event.candidate) {
        if (roleRef.current === 'offerer') {
          await addDoc(offerCandidatesCol, event.candidate.toJSON());
        } else {
          await addDoc(answerCandidatesCol, event.candidate.toJSON());
        }
      }
    };
    
    // Handle connection state changes
    peerConnection.onconnectionstatechange = () => {
      if(peerConnection.connectionState === 'connected') {
        setCallStatus('connected');
      } else if (['disconnected', 'closed', 'failed'].includes(peerConnection.connectionState)) {
        setCallStatus('disconnected');
      }
    }

    // Role-specific logic
    if (roleRef.current === 'offerer') {
      // Create offer
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      await setDoc(callDocRef, { offer: { type: offer.type, sdp: offer.sdp } });

      // Listen for answer
      unsubCallDocRef.current = onSnapshot(callDocRef, (snapshot) => {
        const data = snapshot.data();
        if (data?.answer && !peerConnection.currentRemoteDescription) {
          peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
        }
      });
      
      // Listen for answerer's ICE candidates
      unsubAnswerCandidatesRef.current = onSnapshot(answerCandidatesCol, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
          }
        });
      });

    } else { // Answerer
      const offer = callSnap.data()?.offer;
      await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));

      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);
      await updateDoc(callDocRef, { answer: { type: answer.type, sdp: answer.sdp } });

      // Listen for offerer's ICE candidates
      unsubOfferCandidatesRef.current = onSnapshot(offerCandidatesCol, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
          }
        });
      });
    }
  }, [user, callId]);

  const handleJoinCall = async () => {
    // Join with audio only first
    const stream = await setupLocalStream(false, true);
    if (stream) {
      setIsJoined(true);
      setIsCameraOff(true);
      await setupCall();
    } else {
        toast({ variant: 'destructive', title: t('access_required'), description: 'Cần quyền truy cập micro để tham gia.'});
    }
  };

  const handleEndCall = async () => {
    unsubCallDocRef.current?.();
    unsubOfferCandidatesRef.current?.();
    unsubAnswerCandidatesRef.current?.();

    if (pc.current) {
        pc.current.getSenders().forEach(sender => sender.track?.stop());
        pc.current.close();
        pc.current = null;
    }
    
    localStreamRef.current?.getTracks().forEach(track => track.stop());
    
    if (callId && dbRef.current) {
        const callDocRef = doc(dbRef.current, 'calls', callId);
        try {
            const batch = writeBatch(dbRef.current);
            const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
            const answerCandidatesCol = collection(callDocRef, 'answerCandidates');
            const [offerSnap, answerSnap] = await Promise.all([getDocs(offerCandidatesCol), getDocs(answerCandidatesCol)]);
            offerSnap.forEach(d => batch.delete(d.ref));
            answerSnap.forEach(d => batch.delete(d.ref));
            batch.delete(callDocRef);
            await batch.commit();
        } catch (error) {
            console.warn('Error cleaning up call documents:', error);
        }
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
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOff(!videoTrack.enabled);
    } else {
        const stream = await setupLocalStream(true, true);
        if (stream) {
            setIsCameraOff(false);
        } else {
            toast({ variant: 'destructive', title: t('access_required'), description: 'Không thể bật camera. Vui lòng kiểm tra quyền truy cập.'});
        }
    }
  };

  if (hasMicPermission === false) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-gray-800 text-white p-4">
        <Alert variant="destructive" className="max-w-sm">
          <AlertTitle>{t('access_required')}</AlertTitle>
          <AlertDescription>Bạn đã từ chối quyền truy cập micro. Vui lòng bật lại trong cài đặt trình duyệt để tiếp tục.</AlertDescription>
        </Alert>
        <Button onClick={() => router.back()} variant="ghost" className="mt-4 text-white">
          <ArrowLeft className="mr-2 h-4 w-4" />
          {t('go_back')}
        </Button>
      </div>
    );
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
    );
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

      <div
        className={cn(
          'absolute top-4 right-4 w-1/4 max-w-[200px] aspect-video rounded-lg border-2 border-white/30 z-20 overflow-hidden',
          isCameraOff && 'bg-gray-900 flex items-center justify-center'
        )}
      >
        <video
          ref={localVideoRef}
          className={cn('w-full h-full object-cover', isCameraOff && 'hidden')}
          autoPlay
          playsInline
          muted
        />
      </div>

      <div className="absolute bottom-0 left-0 right-0 z-30 p-4 bg-gradient-to-t from-black/70 to-transparent">
        <div className="flex justify-center gap-4">
          <Button
            onClick={toggleMic}
            variant="outline"
            size="icon"
            className={cn(
              'bg-white/10 border-white/20 hover:bg-white/20 h-16 w-16 rounded-full text-white',
              isMicMuted && 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
            )}
          >
            {isMicMuted ? <MicOff className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
          </Button>
          <Button
            onClick={toggleCamera}
            variant="outline"
            size="icon"
            className={cn(
              'bg-white/10 border-white/20 hover:bg-white/20 h-16 w-16 rounded-full text-white',
              isCameraOff && 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
            )}
          >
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
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-gray-800">
          <Loader2 className="h-12 w-12 animate-spin text-white" />
        </div>
      }
    >
      <CallComponent />
    </Suspense>
  );
}
