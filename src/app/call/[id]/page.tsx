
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
  const remoteStreamRef = useRef<MediaStream>(new MediaStream());

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  
  const [isJoined, setIsJoined] = useState(false);
  const [callStatus, setCallStatus] = useState<'connecting' | 'connected' | 'error' | 'disconnected'>('connecting');
  const [hasPermissions, setHasPermissions] = useState<boolean | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(true); // Start with camera off
  
  // Debugging state
  const [logs, setLogs] = useState<string[]>([]);
  const addLog = useCallback((log: string) => {
    console.log(`[CALL_DEBUG] ${log}`);
    setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${log}`]);
  }, []);


  const setupLocalStream = useCallback(async (audio: boolean, video: boolean) => {
    addLog(`Requesting media: audio=${audio}, video=${video}`);
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio, video });
        
        if (localStreamRef.current) {
            // Replace tracks on existing stream
            stream.getTracks().forEach(newTrack => {
                const existingSender = pc.current?.getSenders().find(sender => sender.track?.kind === newTrack.kind);
                if (existingSender) {
                    addLog(`Replacing ${newTrack.kind} track.`);
                    existingSender.replaceTrack(newTrack);
                } else {
                    addLog(`Adding new ${newTrack.kind} track.`);
                    pc.current?.addTrack(newTrack, localStreamRef.current!);
                }
                
                // Also update the local stream ref
                localStreamRef.current!.getTracks().find(t => t.kind === newTrack.kind)?.stop();
                localStreamRef.current!.removeTrack(localStreamRef.current!.getTracks().find(t => t.kind === newTrack.kind)!);
                localStreamRef.current!.addTrack(newTrack);
            });
        } else {
            addLog("Creating new local stream.");
            localStreamRef.current = stream;
            // Add initial tracks to the peer connection if it exists
            if (pc.current) {
                stream.getTracks().forEach(track => pc.current!.addTrack(track, stream));
            }
        }

        if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
        }

        const audioTrack = localStreamRef.current.getAudioTracks()[0];
        const videoTrack = localStreamRef.current.getVideoTracks()[0];
        if (audioTrack) setIsMicMuted(!audioTrack.enabled);
        if (videoTrack) setIsCameraOff(!videoTrack.enabled);
        else setIsCameraOff(true);


        setHasPermissions(true);
        addLog("Local stream setup successful.");
        return localStreamRef.current;
    } catch (error) {
        addLog(`Error accessing media devices: ${(error as Error).message}`);
        console.error("Error accessing media devices:", error);
        setHasPermissions(false);
        toast({
            variant: "destructive",
            title: "Thiết bị lỗi",
            description: "Không thể truy cập camera hoặc microphone. Vui lòng kiểm tra quyền truy cập.",
        });
        return null;
    }
  }, [addLog, toast]);

  useEffect(() => {
    if (!isJoined || !user) return;

    addLog("Join button clicked. Initializing PeerConnection...");
    pc.current = new RTCPeerConnection(servers);

    const peerConnection = pc.current;

    // Add local tracks to the peer connection
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        addLog(`Adding initial track to PC: ${track.kind}`);
        peerConnection.addTrack(track, localStreamRef.current!);
      });
    }

    const { firestore } = initializeFirebase();
    const callDocRef = doc(firestore, 'calls', callId);
    const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
    const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

    peerConnection.onicecandidate = event => {
        if (event.candidate) {
            addLog("Generated ICE candidate.");
            getDoc(callDocRef).then(docSnap => {
                if (docSnap.exists() && docSnap.data()?.answer) {
                    addDoc(answerCandidatesCol, event.candidate.toJSON());
                } else {
                    addDoc(offerCandidatesCol, event.candidate.toJSON());
                }
            });
        }
    };
    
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
            if (change.type === 'added') {
                addLog("Received offer candidate.");
                peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            }
        });
    });

    const answerCandidatesUnsubscribe = onSnapshot(answerCandidatesCol, snapshot => {
        snapshot.docChanges().forEach(change => {
            if (change.type === 'added') {
                addLog("Received answer candidate.");
                peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            }
        });
    });

    const setupCallLogic = async () => {
        const callDocSnap = await getDoc(callDocRef);
        if (callDocSnap.exists() && callDocSnap.data()?.offer) {
            addLog("Joining as callee.");
            const offerDescription = callDocSnap.data().offer;
            await peerConnection.setRemoteDescription(new RTCSessionDescription(offerDescription));
            const answerDescription = await peerConnection.createAnswer();
            await peerConnection.setLocalDescription(answerDescription);
            await updateDoc(callDocRef, { answer: { type: answerDescription.type, sdp: answerDescription.sdp } });
        } else {
            addLog("Joining as caller.");
            const offerDescription = await peerConnection.createOffer();
            await peerConnection.setLocalDescription(offerDescription);
            await setDoc(callDocRef, { offer: { type: offerDescription.type, sdp: offerDescription.sdp } });
        }
    };

    setupCallLogic();

    peerConnection.onconnectionstatechange = () => {
        const state = peerConnection.connectionState;
        addLog(`Connection state changed: ${state}`);
        if (state === 'connected') {
            setCallStatus('connected');
        } else if (['disconnected', 'closed', 'failed'].includes(state)) {
            setCallStatus('disconnected');
        }
    };

    return () => {
        callDocUnsubscribe();
        offerCandidatesUnsubscribe();
        answerCandidatesUnsubscribe();
        if (peerConnection && peerConnection.signalingState !== 'closed') {
            addLog("Cleaning up call component.");
            peerConnection.close();
            pc.current = null;
        }
    };
  }, [isJoined, user, callId, addLog]);


  const handleJoinCall = async () => {
    addLog("Join button clicked.");
    const stream = await setupLocalStream(true, false); // Start with audio only
    if (stream) {
        setIsJoined(true);
    } else {
        addLog("Failed to get initial audio stream. Cannot join call.");
    }
  };
  
  const handleEndCall = async () => {
    addLog("Ending call.");
    if (pc.current) {
        pc.current.close();
        pc.current = null;
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());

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
        toast({ variant: "destructive", title: "Lỗi dọn dẹp", description: "Không thể xóa dữ liệu cuộc gọi cũ." });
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

  const toggleCamera = async () => {
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOff(!videoTrack.enabled);
        addLog(`Camera toggled: ${videoTrack.enabled ? 'ON' : 'OFF'}`);
    } else {
        addLog("No video track exists. Requesting...");
        await setupLocalStream(true, true);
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
        <div className="absolute top-4 left-4 z-40 bg-black/50 p-2 rounded-lg max-w-sm max-h-48 overflow-y-auto text-xs">
            <p className="font-bold mb-2">Debug Log:</p>
            {logs.map((log, i) => <p key={i}>{log}</p>)}
        </div>
      
        <video ref={remoteVideoRef} className="w-full h-full object-cover" autoPlay playsInline />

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

    