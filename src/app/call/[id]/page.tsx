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
  const [hasPermissions, setHasPermissions] = useState<boolean | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(true); // Start with camera off by default
  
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
    const peerConnection = pc.current;

    localStreamRef.current.getTracks().forEach(track => {
        addLog(`Adding local track: ${track.kind}`);
        peerConnection.addTrack(track, localStreamRef.current!);
    });

    peerConnection.ontrack = (event) => {
        addLog(`Received remote track: ${event.track.kind}`);
        event.streams[0].getTracks().forEach(track => {
            remoteStreamRef.current?.addTrack(track);
        });
        if (remoteVideoRef.current && remoteStreamRef.current) {
            remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
    };
    
    remoteStreamRef.current = new MediaStream();

    const { firestore } = initializeFirebase();
    const callDocRef = doc(firestore, 'calls', callId);
    const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
    const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

    peerConnection.onicecandidate = event => {
      if (event.candidate) {
        addLog("Generated ICE candidate.");
        getDoc(callDocRef).then(docSnap => {
          const data = docSnap.data();
          // The logic is: if an answer exists, this must be the callee (answering party).
          // If no answer exists, this must be the caller (offering party).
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

  const setupLocalStream = useCallback(async (audio: boolean, video: boolean) => {
    addLog(`Requesting media: audio=${audio}, video=${video}`);
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio, video });
        const currentStream = localStreamRef.current;

        if (!currentStream) {
            localStreamRef.current = stream;
        } else {
            const newVideoTrack = stream.getVideoTracks()[0];
            const newAudioTrack = stream.getAudioTracks()[0];

            if (video && newVideoTrack) {
                const videoSender = pc.current?.getSenders().find(s => s.track?.kind === 'video');
                if (videoSender) {
                    addLog("Replacing existing video track in PeerConnection.");
                    await videoSender.replaceTrack(newVideoTrack);
                } else {
                     addLog("Adding new video track to PeerConnection.");
                    pc.current?.addTrack(newVideoTrack, stream);
                }
                // Replace track in local stream ref
                currentStream.getVideoTracks().forEach(t => t.stop());
                currentStream.removeTrack(currentStream.getVideoTracks()[0]);
                currentStream.addTrack(newVideoTrack);
            }
            
            if (audio && newAudioTrack) {
               const audioSender = pc.current?.getSenders().find(s => s.track?.kind === 'audio');
                if (audioSender) {
                    addLog("Replacing existing audio track in PeerConnection.");
                    await audioSender.replaceTrack(newAudioTrack);
                } else {
                    addLog("Adding new audio track to PeerConnection.");
                    pc.current?.addTrack(newAudioTrack, stream);
                }
                currentStream.getAudioTracks().forEach(t => t.stop());
                currentStream.removeTrack(currentStream.getAudioTracks()[0]);
                currentStream.addTrack(newAudioTrack);
            }
        }
        
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
        }

        const audioTrack = localStreamRef.current?.getAudioTracks()[0];
        const videoTrack = localStreamRef.current?.getVideoTracks()[0];
        if (audioTrack) setIsMicMuted(!audioTrack.enabled);
        if (videoTrack) setIsCameraOff(!videoTrack.enabled);
        else setIsCameraOff(true); // No video track means camera is off

        setHasPermissions(true);
        addLog("Local stream setup successful.");
        return localStreamRef.current;
    } catch (error) {
        addLog(`Error accessing media devices: ${(error as Error).message}`);
        setHasPermissions(false);
        toast({
            variant: "destructive",
            title: "Thiết bị lỗi",
            description: "Không thể truy cập microphone hoặc camera. Vui lòng kiểm tra quyền truy cập.",
        });
        return null;
    }
  }, [addLog, toast]);

  useEffect(() => {
    let unsubscribeFirestore: (() => void) | undefined;
    if (isJoined && user) {
        setupCall().then(unsub => {
            unsubscribeFirestore = unsub;
        });
    }
    return () => {
        if (unsubscribeFirestore) {
            unsubscribeFirestore();
        }
    };
  }, [isJoined, user, setupCall]);

  const handleJoinCall = async () => {
    addLog("Join button clicked.");
    // Start with audio only to ensure faster connection
    const stream = await setupLocalStream(true, false); 
    if (stream) {
        setIsJoined(true);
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
    addLog('Toggling camera...');
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    
    if (videoTrack) {
        const newState = !videoTrack.enabled;
        videoTrack.enabled = newState;
        setIsCameraOff(!newState);
        addLog(`Camera toggled to: ${newState ? 'ON' : 'OFF'}`);
    } else {
        addLog('No video track found, attempting to get a new stream with video.');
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
      
        <video ref={remoteVideoRef} className="w-full h-full object-cover" autoPlay playsInline playsInline/>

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
