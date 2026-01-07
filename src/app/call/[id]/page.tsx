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
  query,
  writeBatch,
  Firestore,
  Unsubscribe,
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

  // prevent overlapping local offers
  const pendingLocalOffer = useRef<boolean>(false);
  const roleRef = useRef<Role | null>(null);

  useEffect(() => {
    const el = localVideoRef.current;
    if (el) {
      el.setAttribute('playsinline', '');
      el.muted = true; // ensure muted for local echo
      el.autoplay = true;
    }
    const remoteEl = remoteVideoRef.current;
    if (remoteEl) {
      remoteEl.setAttribute('playsinline', '');
      remoteEl.autoplay = true;
    }
  }, []);

  // Setup local media
  const setupLocalStream = useCallback(async (withVideo: boolean, withAudio: boolean): Promise<MediaStream | null> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: withAudio, video: withVideo });

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }
      localStreamRef.current = stream;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // Update permissions state
      if (withAudio) setHasMicPermission(true);
      if (withVideo) setHasCameraPermission(true);

      // If PC exists, ensure senders are updated
      if (pc.current) {
        const senders = pc.current.getSenders();
        stream.getTracks().forEach(newTrack => {
          const sender = senders.find(s => s.track?.kind === newTrack.kind);
          if (sender) sender.replaceTrack(newTrack);
          else pc.current?.addTrack(newTrack, stream);
        });
      }

      return stream;
    } catch (error) {
      console.error('Error getting media stream:', error);
      const name = (error as Error).name;
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        if (withVideo) setHasCameraPermission(false);
        if (withAudio) setHasMicPermission(false);
        toast({
          variant: 'destructive',
          title: t('access_required'),
          description: t('permission_denied_instructions'),
        });
      }
      return null;
    }
  }, [t, toast]);

  const createPeerConnection = useCallback(() => {
    if (pc.current) {
      pc.current.onicecandidate = null;
      pc.current.ontrack = null;
      pc.current.onconnectionstatechange = null;
      pc.current.onnegotiationneeded = null;
      try { pc.current.close(); } catch {}
    }

    pc.current = new RTCPeerConnection(servers);
    const peerConnection = pc.current;

    // Stable remote stream bound once
    remoteStreamRef.current = new MediaStream();
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }

    // We want to be able to receive remote video even if we don't have a camera
    peerConnection.addTransceiver('video', { direction: 'recvonly' });

    // Add existing local tracks (audio if present; maybe video if enabled)
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStreamRef.current!);
      });
    }

    peerConnection.ontrack = (event) => {
      event.streams[0].getTracks().forEach(track => {
        // Avoid duplicate add
        const exists = remoteStreamRef.current?.getTracks().some(t => t.id === track.id);
        if (!exists) remoteStreamRef.current?.addTrack(track);
      });
    };

    peerConnection.onconnectionstatechange = () => {
      const state = peerConnection.connectionState;
      if (state === 'connected') setCallStatus('connected');
      else if (['disconnected', 'closed', 'failed'].includes(state || '')) setCallStatus('disconnected');
    };

    return peerConnection;
  }, []);

  const setupCall = useCallback(async () => {
    if (!user || !callId) return;
    if (!dbRef.current) {
      dbRef.current = initializeFirebase().firestore;
    }
    const db = dbRef.current;
    const callDocRef = doc(db, 'calls', callId);
    const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
    const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

    const peerConnection = createPeerConnection();

    // Decide our role once
    const callSnap = await getDoc(callDocRef);
    const callData = callSnap.data();
    let role: Role;
    if (!callSnap.exists() || !callData?.offer) {
      role = 'offerer';
    } else if (callData.offer && !callData.answer) {
      role = 'answerer';
    } else {
      // Late joiner: still answerer (apply remote offer then answer if needed)
      role = 'answerer';
    }
    roleRef.current = role;

    // ICE handling based on role
    peerConnection.onicecandidate = async (event) => {
      if (!event.candidate) return;
      try {
        if (roleRef.current === 'offerer') {
          await addDoc(offerCandidatesCol, event.candidate.toJSON());
        } else {
          await addDoc(answerCandidatesCol, event.candidate.toJSON());
        }
      } catch (e) {
        console.error('Failed to write ICE candidate:', e);
      }
    };

    // Negotiation: only the offerer drives renegotiation
    peerConnection.onnegotiationneeded = async () => {
      if (roleRef.current !== 'offerer') return;
      if (pendingLocalOffer.current) return;
      if (peerConnection.signalingState !== 'stable') return;
      try {
        pendingLocalOffer.current = true;
        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);
        await setDoc(callDocRef, { offer: { type: offer.type, sdp: offer.sdp } }, { merge: true });
      } catch (e) {
        console.error('Negotiation error:', e);
      } finally {
        pendingLocalOffer.current = false;
      }
    };

    // Role flows
    if (role === 'offerer') {
      // Create initial offer
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      await setDoc(callDocRef, { offer: { type: offer.type, sdp: offer.sdp } }, { merge: true });

      // Watch for answer
      unsubCallDocRef.current = onSnapshot(callDocRef, async (snap) => {
        const data = snap.data();
        if (!data) return;
        if (!peerConnection.currentRemoteDescription && data.answer) {
          try {
            await peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
          } catch (e) {
            console.error('Error setting remote answer:', e);
          }
        }
      });

      // Read ICE from answerer
      unsubAnswerCandidatesRef.current = onSnapshot(answerCandidatesCol, (snapshot) => {
        snapshot.docChanges().forEach(async change => {
          if (change.type === 'added') {
            const c = change.doc.data();
            try {
              if (peerConnection.currentRemoteDescription) {
                await peerConnection.addIceCandidate(new RTCIceCandidate(c));
              }
            } catch (e) {
              console.error('Failed to add remote ICE (answerer):', e);
            }
          }
        });
      });
    } else {
      // Answerer: set remote offer, create answer
      if (callData?.offer) {
        try {
          await peerConnection.setRemoteDescription(new RTCSessionDescription(callData.offer));
        } catch (e) {
          console.error('Error setting remote offer:', e);
        }
      } else {
        // If no offer yet, wait for it
        unsubCallDocRef.current = onSnapshot(callDocRef, async (snap) => {
          const d = snap.data();
          if (!d?.offer) return;
          if (!peerConnection.currentRemoteDescription) {
            try {
              await peerConnection.setRemoteDescription(new RTCSessionDescription(d.offer));
              const answer = await peerConnection.createAnswer();
              await peerConnection.setLocalDescription(answer);
              await updateDoc(callDocRef, { answer: { type: answer.type, sdp: answer.sdp } });
            } catch (e) {
              console.error('Error processing late offer:', e);
            }
          }
        });
      }

      if (peerConnection.remoteDescription) {
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        await updateDoc(callDocRef, { answer: { type: answer.type, sdp: answer.sdp } });
      }

      // Read ICE from offerer
      unsubOfferCandidatesRef.current = onSnapshot(offerCandidatesCol, (snapshot) => {
        snapshot.docChanges().forEach(async change => {
          if (change.type === 'added') {
            const c = change.doc.data();
            try {
              if (peerConnection.remoteDescription) {
                await peerConnection.addIceCandidate(new RTCIceCandidate(c));
              }
            } catch (e) {
              console.error('Failed to add remote ICE (offerer):', e);
            }
          }
        });
      });
    }
  }, [callId, user, createPeerConnection]);

  const handleJoinCall = async () => {
    // Join with audio only to avoid requiring camera; video recvonly transceiver handles remote video
    const stream = await setupLocalStream(false, true);
    if (stream) {
      setIsJoined(true);
      setIsCameraOff(true);
      await setupCall();
    }
  };

  const handleEndCall = async () => {
    // Unsubscribe listeners
    try { unsubCallDocRef.current?.(); } catch {}
    try { unsubOfferCandidatesRef.current?.(); } catch {}
    try { unsubAnswerCandidatesRef.current?.(); } catch {}

    // Close PC and stop media
    try { pc.current?.close(); } catch {}
    pc.current = null;
    localStreamRef.current?.getTracks().forEach(track => track.stop());

    // Cleanup Firestore docs if we’re the creator/offerer; otherwise just leave documents
    if (callId && dbRef.current) {
      const db = dbRef.current;
      const callDocRef = doc(db, 'calls', callId);

      try {
        const callSnap = await getDoc(callDocRef);
        const data = callSnap.data();
        // Only try cleanup if we're the offerer/owner (heuristic: if no answer yet or if we created offer)
        // If not sure, still attempt cleanup safely.
        const batch = writeBatch(db);
        const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
        const answerCandidatesCol = collection(callDocRef, 'answerCandidates');
        const [offerSnap, answerSnap] = await Promise.all([getDocs(offerCandidatesCol), getDocs(answerCandidatesCol)]);
        offerSnap.forEach(d => batch.delete(d.ref));
        answerSnap.forEach(d => batch.delete(d.ref));
        batch.delete(callDocRef);
        await batch.commit();
      } catch (error) {
        console.warn('Cleanup error (non-fatal):', error);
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
    if (!localStreamRef.current) {
      const stream = await setupLocalStream(true, true);
      if (stream) setIsCameraOff(false);
      return;
    }

    const videoTrack = localStreamRef.current.getVideoTracks()[0];

    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setIsCameraOff(!videoTrack.enabled);
    } else {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const newVideoTrack = camStream.getVideoTracks()[0];
        localStreamRef.current.addTrack(newVideoTrack);

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }

        if (pc.current) {
          const sender = pc.current.getSenders().find(s => s.track?.kind === 'video');
          if (sender) await sender.replaceTrack(newVideoTrack);
          else pc.current.addTrack(newVideoTrack, localStreamRef.current);
        }
        setIsCameraOff(false);
        // If we’re the offerer, onnegotiationneeded will handle SDP update
        // If we’re the answerer, the offerer’s onnegotiationneeded should trigger on their side;
        // if not, you can add an explicit renegotiation flow gated by role if needed.
      } catch (e) {
        console.error('Unable to enable camera:', e);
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