'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { initializeFirebase } from '@/firebase';
import { doc, getDoc, setDoc, addDoc, collection, onSnapshot, deleteDoc, getDocs, writeBatch, updateDoc } from 'firebase/firestore';
import { Loader2, Phone, Mic, MicOff, Video, VideoOff, AlertTriangle, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';

const iceServers = {
  iceServers: [
    { urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
    // TURN servers would be added here in a production environment
  ],
  iceCandidatePoolSize: 10,
};

export default function CallPage() {
  const router = useRouter();
  const params = useParams();
  const callId = params.id as string;

  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();

  const [callStatus, setCallStatus] = useState<'idle' | 'connecting' | 'connected' | 'disconnected'>('idle');
  const [micActive, setMicActive] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | undefined>(undefined);
  const [hasMicPermission, setHasMicPermission] = useState<boolean | undefined>(undefined);

  const pc = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const setupCall = useCallback(async () => {
    if (!user || !callId) return;

    setCallStatus('connecting');
    const { firestore } = initializeFirebase();
    const callDocRef = doc(firestore, 'calls', callId);

    pc.current = new RTCPeerConnection(iceServers);

    // Add local tracks to the connection
    localStreamRef.current?.getTracks().forEach(track => {
      pc.current?.addTrack(track, localStreamRef.current!);
    });

    // Handle remote tracks
    pc.current.ontrack = (event) => {
      if (remoteVideoRef.current && event.streams && event.streams[0]) {
        remoteVideoRef.current.srcObject = event.streams[0];
      }
    };

    // Firestore signaling logic
    const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
    const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

    pc.current.onicecandidate = event => {
      if (event.candidate) {
        addDoc(offerCandidatesCol, event.candidate.toJSON());
      }
    };

    // Create offer
    const offerDescription = await pc.current.createOffer();
    await pc.current.setLocalDescription(offerDescription);

    const offer = {
      sdp: offerDescription.sdp,
      type: offerDescription.type,
    };
    await setDoc(callDocRef, { offer });

    // Listen for answer
    onSnapshot(callDocRef, async (snapshot) => {
      const data = snapshot.data();
      if (!pc.current?.currentRemoteDescription && data?.answer) {
        const answerDescription = new RTCSessionDescription(data.answer);
        await pc.current?.setRemoteDescription(answerDescription);
      }
    });

    // Listen for answer candidates
    onSnapshot(answerCandidatesCol, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const candidate = new RTCIceCandidate(change.doc.data());
          pc.current?.addIceCandidate(candidate);
        }
      });
    });

    pc.current.onconnectionstatechange = () => {
        const state = pc.current?.connectionState;
        if (state === 'connected') {
            setCallStatus('connected');
        } else if (['disconnected', 'closed', 'failed'].includes(state || '')) {
            setCallStatus('disconnected');
        }
    };

  }, [callId, user]);

  const answerCall = useCallback(async () => {
    if (!user || !callId) return;

    setCallStatus('connecting');
    const { firestore } = initializeFirebase();
    const callDocRef = doc(firestore, 'calls', callId);

    pc.current = new RTCPeerConnection(iceServers);

    // Add local tracks
    localStreamRef.current?.getTracks().forEach(track => {
      pc.current?.addTrack(track, localStreamRef.current!);
    });

    // Handle remote tracks
    pc.current.ontrack = (event) => {
       if (remoteVideoRef.current && event.streams && event.streams[0]) {
        remoteVideoRef.current.srcObject = event.streams[0];
      }
    };

    // Firestore signaling
    const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
    const answerCandidatesCol = collection(callDoc-ref, 'answerCandidates');

    pc.current.onicecandidate = event => {
      if (event.candidate) {
        addDoc(answerCandidatesCol, event.candidate.toJSON());
      }
    };

    const callData = (await getDoc(callDocRef)).data();
    if (callData?.offer) {
        await pc.current.setRemoteDescription(new RTCSessionDescription(callData.offer));

        const answerDescription = await pc.current.createAnswer();
        await pc.current.setLocalDescription(answerDescription);

        const answer = {
            type: answerDescription.type,
            sdp: answerDescription.sdp,
        };
        await updateDoc(callDocRef, { answer });

        onSnapshot(offerCandidatesCol, (snapshot) => {
            snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
                let data = change.doc.data();
                pc.current?.addIceCandidate(new RTCIceCandidate(data));
            }
            });
        });
    }

     pc.current.onconnectionstatechange = () => {
        const state = pc.current?.connectionState;
        if (state === 'connected') {
            setCallStatus('connected');
        } else if (['disconnected', 'closed', 'failed'].includes(state || '')) {
            setCallStatus('disconnected');
        }
    };
  }, [callId, user]);

  const handleJoinCall = useCallback(async () => {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
        localStreamRef.current = stream;
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
        }
        setHasMicPermission(true);
        
        const { firestore } = initializeFirebase();
        const callDocRef = doc(firestore, 'calls', callId);
        const callDocSnap = await getDoc(callDocRef);

        if (callDocSnap.exists()) {
            await answerCall();
        } else {
            await setupCall();
        }

    } catch (err) {
        console.error("Error getting media:", err);
        setHasMicPermission(false);
        toast({
            variant: "destructive",
            title: t('device_access_error'),
            description: t('grant_device_permission'),
        });
    }
  }, [callId, answerCall, setupCall, t, toast]);

  const toggleMedia = useCallback(async (type: 'mic' | 'camera') => {
    if (!localStreamRef.current) return;

    if (type === 'mic') {
        localStreamRef.current.getAudioTracks().forEach(track => {
            track.enabled = !micActive;
        });
        setMicActive(!micActive);
    }

    if (type === 'camera') {
        const videoTrack = localStreamRef.current.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !cameraActive;
            setCameraActive(!cameraActive);
        } else {
            // Camera is not on, so request it
            try {
                const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
                const newVideoTrack = videoStream.getVideoTracks()[0];
                localStreamRef.current.addTrack(newVideoTrack);

                if (pc.current) {
                    pc.current.addTrack(newVideoTrack, localStreamRef.current);
                }
                
                // We need to re-negotiate the connection
                const offer = await pc.current?.createOffer();
                await pc.current?.setLocalDescription(offer);

                const { firestore } = initializeFirebase();
                const callDocRef = doc(firestore, 'calls', callId);
                const offerPayload = { sdp: offer?.sdp, type: offer?.type };
                await updateDoc(callDocRef, { offer: offerPayload });

                setCameraActive(true);
                setHasCameraPermission(true);
            } catch (err) {
                console.error("Camera access denied:", err);
                setHasCameraPermission(false);
                toast({ variant: 'destructive', title: "Lỗi Camera", description: "Không thể truy cập camera. Vui lòng kiểm tra quyền truy cập." });
            }
        }
    }
  }, [micActive, cameraActive, callId, toast]);

  const handleHangUp = useCallback(async () => {
    // 1. Close local media
    localStreamRef.current?.getTracks().forEach(track => track.stop());
    
    // 2. Close peer connection
    pc.current?.close();

    // 3. Clean up Firestore
    if (callId) {
        const { firestore } = initializeFirebase();
        const callDocRef = doc(firestore, 'calls', callId);
        const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
        const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

        const batch = writeBatch(firestore);

        const [offerCandidatesSnap, answerCandidatesSnap] = await Promise.all([
            getDocs(offerCandidatesCol),
            getDocs(answerCandidatesCol)
        ]);
        
        offerCandidatesSnap.forEach(doc => batch.delete(doc.ref));
        answerCandidatesSnap.forEach(doc => batch.delete(doc.ref));
        batch.delete(callDocRef);

        await batch.commit();
    }
    
    // 4. Reset state and navigate
    pc.current = null;
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    router.back();
  }, [callId, router]);
  
  if (authLoading) return <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin"/></div>;

  if (hasMicPermission === false || hasCameraPermission === false) {
    return (
        <div className="flex h-full w-full flex-col items-center justify-center bg-destructive text-destructive-foreground p-8 text-center">
            <AlertTriangle className="h-16 w-16" />
            <h1 className="mt-4 text-2xl font-bold">{t('access_required')}</h1>
            <p className="mt-2">{t('permission_denied_instructions')}</p>
            <Button variant="secondary" className="mt-6" onClick={() => router.back()}><ArrowLeft className="mr-2"/> Trở lại</Button>
        </div>
    )
  }

  const renderCallScreen = () => (
    <div className="relative h-full w-full bg-black">
      <video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-cover" />
      <video ref={localVideoRef} autoPlay playsInline muted className="absolute bottom-4 right-4 h-40 w-auto rounded-lg border-2 border-white shadow-lg" />
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-full bg-black/50 p-3">
        <Button variant="secondary" size="icon" className="rounded-full" onClick={() => toggleMedia('mic')}>
          {micActive ? <Mic /> : <MicOff className="text-red-500" />}
        </Button>
        <Button variant="secondary" size="icon" className="rounded-full" onClick={() => toggleMedia('camera')}>
          {cameraActive ? <Video /> : <VideoOff className="text-red-500" />}
        </Button>
        <Button variant="destructive" size="icon" className="rounded-full" onClick={handleHangUp}>
          <Phone />
        </Button>
      </div>
      {callStatus === 'connecting' && <div className="absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-4 py-2 text-white flex items-center gap-2"><Loader2 className="animate-spin"/> {t('initializing_call')}</div>}
    </div>
  );

  const renderJoinScreen = () => (
    <div className="flex h-full w-full flex-col items-center justify-center p-8">
        <h1 className="text-2xl font-bold">{t('video_call_title')}</h1>
        <p className="text-muted-foreground mb-6">{t('call_for_appointment', {id: callId})}</p>
        <Button size="lg" onClick={handleJoinCall}>
            {t('join_call_button')}
        </Button>
    </div>
  );

  return callStatus === 'idle' ? renderJoinScreen() : renderCallScreen();
}
