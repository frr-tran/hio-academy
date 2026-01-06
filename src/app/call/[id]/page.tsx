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
  const remoteStreamRef = useRef<MediaStream | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  
  const [isJoined, setIsJoined] = useState(false);
  const [callStatus, setCallStatus] = useState<'connecting' | 'connected' | 'error' | 'disconnected'>('connecting');
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(true);
  
  const [logs, setLogs] = useState<string[]>([]);
  const addLog = useCallback((log: string) => {
    console.log(`[CALL_DEBUG] ${log}`);
    setLogs(prev => [`[${new Date().toLocaleTimeString()}] ${log}`, ...prev].slice(0, 20));
  }, []);

  const setupCall = useCallback(async () => {
    if (!localStreamRef.current) {
        addLog("Error: setupCall called without a local stream.");
        return () => {}; // Return an empty cleanup function
    }

    addLog("Initializing PeerConnection...");
    pc.current = new RTCPeerConnection(servers);
    remoteStreamRef.current = new MediaStream(); // Initialize remote stream
    const peerConnection = pc.current;

    // Add local tracks to the connection
    localStreamRef.current.getTracks().forEach(track => {
        addLog(`Adding local track: ${track.kind}`);
        peerConnection.addTrack(track, localStreamRef.current!);
    });

    // Listen for remote tracks
    peerConnection.ontrack = (event) => {
        addLog(`Received remote track: ${event.track.kind}`);
        event.streams[0].getTracks().forEach(track => {
            remoteStreamRef.current?.addTrack(track);
        });
        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStreamRef.current;
            remoteVideoRef.current.play().catch(e => addLog(`Remote play failed: ${e.message}`));
        }
    };
    
    // Assign remote stream to video element once
    if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }

    const { firestore } = initializeFirebase();
    const callDocRef = doc(firestore, 'calls', callId);
    const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
    const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

    peerConnection.onicecandidate = event => {
      if (event.candidate) {
        addLog("Generated ICE candidate.");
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
      addLog(`Connection state changed: ${state}`);
      if (state === 'connected') {
          setCallStatus('connected');
      } else if (['disconnected', 'closed', 'failed'].includes(state)) {
          setCallStatus('disconnected');
      }
    };

    const callDocUnsubscribe = onSnapshot(callDocRef, async (snapshot) => {
        const data = snapshot.data();
        if (peerConnection.signalingState !== 'closed' && !peerConnection.currentRemoteDescription && data?.answer) {
            addLog("Received answer. Setting remote description.");
            const answerDescription = new RTCSessionDescription(data.answer);
            await peerConnection.setRemoteDescription(answerDescription);
        }
    });

    const offerCandidatesUnsubscribe = onSnapshot(offerCandidatesCol, snapshot => {
        snapshot.docChanges().forEach(change => {
            if (change.type === 'added' && peerConnection.signalingState !== 'closed') {
                addLog("Received offer candidate. Adding to PC.");
                peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            }
        });
    });

    const answerCandidatesUnsubscribe = onSnapshot(answerCandidatesCol, snapshot => {
        snapshot.docChanges().forEach(change => {
            if (change.type === 'added' && peerConnection.signalingState !== 'closed') {
                addLog("Received answer candidate. Adding to PC.");
                peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            }
        });
    });

    addLog("Determining role (caller/callee)...");
    const callDocSnap = await getDoc(callDocRef);
    if (callDocSnap.exists() && callDocSnap.data()?.offer) {
        addLog("Joining as callee (offer exists).");
        const offerDescription = callDocSnap.data().offer;
        await peerConnection.setRemoteDescription(new RTCSessionDescription(offerDescription));
        
        addLog("Creating answer...");
        const answerDescription = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answerDescription);
        await updateDoc(callDocRef, { answer: { type: answerDescription.type, sdp: answerDescription.sdp } });
        addLog("Answer set and sent.");
    } else {
        addLog("Joining as caller (no offer exists).");
        const offerDescription = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offerDescription);

        addLog("Creating offer...");
        await setDoc(callDocRef, { offer: { type: offerDescription.type, sdp: offerDescription.sdp } });
        addLog("Offer set and sent.");
    }
    
    return () => {
        callDocUnsubscribe();
        offerCandidatesUnsubscribe();
        answerCandidatesUnsubscribe();
    };
  }, [callId, addLog]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let unsubscribeFirestore: (() => void) | undefined;

    const startCallFlow = async () => {
        if (!isJoined || !user) return;
        
        addLog("Attempting to get media permissions...");
        try {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            addLog("Media permissions granted.");
            setHasCameraPermission(true);
            setIsCameraOff(false);
            localStreamRef.current = stream;

            if (localVideoRef.current) {
                localVideoRef.current.srcObject = stream;
            }

            unsubscribeFirestore = await setupCall();

        } catch (error) {
            addLog(`Media permissions denied: ${(error as Error).message}`);
            console.error("Error getting media permissions:", error);
            setHasCameraPermission(false);
            toast({
                variant: "destructive",
                title: "Thiết bị lỗi",
                description: "Không thể truy cập microphone hoặc camera. Vui lòng kiểm tra quyền truy cập.",
            });
        }
    };
    
    startCallFlow();

    return () => {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }
        if (unsubscribeFirestore) {
            unsubscribeFirestore();
        }
    };
  }, [isJoined, user, setupCall, toast, addLog]);

  const handleJoinCall = async () => {
    addLog("Join button clicked.");
    setIsJoined(true);
  };
  
  const handleEndCall = async () => {
    addLog("Ending call.");
    if (pc.current) {
        pc.current.close();
        pc.current = null;
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());

    if (!callId) return;
    const { firestore } = initializeFirebase();
    const callDocRef = doc(firestore, 'calls', callId);
    
    try {
        addLog("Cleaning up Firestore documents...");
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
        addLog("Firestore cleanup complete.");
    } catch (error) {
        addLog(`Error cleaning up call documents: ${(error as Error).message}`);
        console.error("Error cleaning up call documents:", error);
    }
    router.back();
  };

  const toggleMic = () => {
    if (!localStreamRef.current) return;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !track.enabled;
      setIsMicMuted(!track.enabled);
      addLog(`Mic toggled: ${track.enabled ? 'ON' : 'OFF'}`);
    });
  };

  const toggleCamera = () => {
    if (!localStreamRef.current?.getVideoTracks()[0]) {
        addLog("Toggle camera clicked, but no video track found. This shouldn't happen if permission was granted.");
        return;
    }
    localStreamRef.current.getVideoTracks().forEach(track => {
        track.enabled = !track.enabled;
        setIsCameraOff(!track.enabled);
        addLog(`Camera toggled: ${track.enabled ? 'ON' : 'OFF'}`);
    });
  };

  if (hasCameraPermission === false) {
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
        <div className="absolute top-4 left-4 z-40 bg-black/50 p-2 rounded-lg max-w-sm max-h-48 overflow-y-auto text-xs">
            <p className="font-bold mb-2">Debug Log:</p>
            {logs.map((log, i) => <p key={i}>{log}</p>)}
        </div>
      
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
