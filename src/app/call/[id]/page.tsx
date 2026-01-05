'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { PhoneOff, Video, VideoOff, Mic, MicOff, Loader2, User, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { initializeFirebase } from '@/firebase';
import { doc, getDoc, setDoc, addDoc, collection, onSnapshot, updateDoc, deleteDoc, getDocs, writeBatch } from 'firebase/firestore';
import { useTranslation } from '@/hooks/use-translation';

const servers = {
  iceServers: [
    {
      urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'],
    },
  ],
  iceCandidatePoolSize: 10,
};

// Debug UI Component
function DebugPanel({ log }: { log: string[] }) {
    return (
        <div className="absolute top-20 left-4 z-50 bg-black/70 text-white p-4 rounded-lg w-full max-w-sm h-1/2 overflow-hidden">
            <h3 className="font-bold text-lg mb-2">Debug Log</h3>
            <div className="h-full overflow-y-auto">
                 <pre className="text-xs whitespace-pre-wrap">
                    {log.map((entry, i) => <div key={i} className="border-b border-gray-600 py-1">{entry}</div>)}
                </pre>
            </div>
        </div>
    );
}


export default function CallPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuth();
  const { t } = useTranslation();
  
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

  // --- DEBUG STATE ---
  const [debugLog, setDebugLog] = useState<string[]>([]);
  const addLog = useCallback((message: string) => {
      console.log(`[CallPage Debug] ${message}`);
      setDebugLog(prev => [`[${new Date().toLocaleTimeString()}] ${message}`, ...prev]);
  }, []);


  useEffect(() => {
    addLog('Initializing PeerConnection...');
    pc.current = new RTCPeerConnection(servers);
    remoteStreamRef.current = new MediaStream();

    pc.current.onconnectionstatechange = () => {
        addLog(`Connection State: ${pc.current?.connectionState}`);
    };
    pc.current.oniceconnectionstatechange = () => {
        addLog(`ICE Connection State: ${pc.current?.iceConnectionState}`);
    };
    pc.current.onsignalingstatechange = () => {
        addLog(`Signaling State: ${pc.current?.signalingState}`);
    };
    
    pc.current.ontrack = (event) => {
        addLog('Remote track received');
        event.streams[0].getTracks().forEach((track) => {
            addLog(`Adding remote track: ${track.kind}`);
            remoteStreamRef.current?.addTrack(track);
        });
        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
        setRemoteUserJoined(true);
    };

    setIsConnecting(false);

    return () => {
      addLog('Cleaning up call component.');
      if (pc.current) {
        pc.current.close();
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, [addLog]);

  const setupLocalStream = useCallback(async (audio: boolean, video: boolean) => {
    if (!pc.current) return false;
    addLog(`Requesting media: audio=${audio}, video=${video}`);
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio, video });
        addLog('Media stream obtained.');
        
        stream.getTracks().forEach(track => {
            addLog(`Adding local track: ${track.kind}`);
            const sender = pc.current?.getSenders().find(s => s.track?.kind === track.kind);
            if(sender) {
                sender.replaceTrack(track);
            } else {
                 pc.current!.addTrack(track, stream);
            }
            if(track.kind === 'audio') setIsMicOn(track.enabled);
            if(track.kind === 'video') setIsCameraOn(track.enabled);
        });

        localStreamRef.current = stream;
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
        }
        setHasCameraPermission(true);
        return true;
    } catch (error) {
        console.error('Error getting media devices.', error);
        addLog(`Error getting media devices: ${(error as Error).message}`);
        setHasCameraPermission(false);
        toast({
            variant: 'destructive',
            title: t('device_access_error'),
            description: t('grant_device_permission'),
        });
        return false;
    }
  }, [t, toast, addLog]);
  

 const handleJoinCall = useCallback(async () => {
    if (!user || !pc.current) {
        addLog('Join failed: user or pc not available.');
        return;
    }
    setIsConnecting(true);
    addLog('Joining call...');
    
    try {
        const { firestore } = initializeFirebase();
        const callDoc = doc(firestore, 'calls', callId);
        const offerCandidates = collection(callDoc, 'offerCandidates');
        const answerCandidates = collection(callDoc, 'answerCandidates');
        
        // This is CRITICAL. Collect ICE candidates as they are generated.
        pc.current.onicecandidate = async (event) => {
            if (event.candidate) {
                addLog(`Generated ICE candidate: ${event.candidate.type}`);
                const callData = (await getDoc(callDoc)).data();
                const isCaller = !callData?.answer;
                const targetCollection = isCaller ? offerCandidates : answerCandidates;
                await addDoc(targetCollection, event.candidate.toJSON());
                addLog('ICE candidate sent to Firestore.');
            }
        };

        const callSnapshot = await getDoc(callDoc);
        
        if (callSnapshot.exists() && callSnapshot.data().offer) {
            // Callee logic (second person to join)
            addLog("Acting as Callee: Found offer.");
            onSnapshot(offerCandidates, (snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === 'added') {
                        addLog('Callee received an ICE candidate from caller.');
                        pc.current?.addIceCandidate(new RTCIceCandidate(change.doc.data()));
                    }
                });
            });

            addLog('Setting remote description (offer).');
            await pc.current.setRemoteDescription(new RTCSessionDescription(callSnapshot.data().offer));

            addLog('Creating answer...');
            const answerDescription = await pc.current.createAnswer();
            await pc.current.setLocalDescription(answerDescription);
            
            const answer = { type: answerDescription.type, sdp: answerDescription.sdp };
            await updateDoc(callDoc, { answer });
            addLog('Answer sent to Firestore.');

        } else {
            // Caller logic (first person to join)
            addLog("Acting as Caller: No offer found, creating one.");
            
            const offerDescription = await pc.current.createOffer();
            await pc.current.setLocalDescription(offerDescription);
            
            const offer = { sdp: offerDescription.sdp, type: offerDescription.type };
            await setDoc(callDoc, { offer });
            addLog('Offer sent to Firestore.');

            // Listen for the answer and remote ICE candidates
            onSnapshot(callDoc, (snapshot) => {
                const data = snapshot.data();
                if (!pc.current?.currentRemoteDescription && data?.answer) {
                    addLog('Caller received answer.');
                    const answerDescription = new RTCSessionDescription(data.answer);
                    pc.current?.setRemoteDescription(answerDescription);
                    addLog('Remote description (answer) set.');
                }
            });

            onSnapshot(answerCandidates, (snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === 'added') {
                         addLog('Caller received an ICE candidate from callee.');
                        pc.current?.addIceCandidate(new RTCIceCandidate(change.doc.data()));
                    }
                });
            });
        }
        setIsJoined(true);
        addLog('Join process completed.');
    } catch(error) {
        const err = error as Error;
        console.error("Error during call setup:", err);
        addLog(`Error during call setup: ${err.message}`);
        toast({ variant: 'destructive', title: "Call Error", description: "Could not establish a connection."});
    } finally {
        setIsConnecting(false);
    }
  }, [user, callId, toast, addLog]);

  const toggleCamera = async () => {
    if (!localStreamRef.current || !localStreamRef.current.getVideoTracks()[0]) {
        addLog('Toggling camera: stream does not exist, setting up new stream with video.');
        const success = await setupLocalStream(isMicOn, true);
        if(success) setIsCameraOn(true);
        return;
    }
    
    const videoTrack = localStreamRef.current.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setIsCameraOn(videoTrack.enabled);
      addLog(`Camera toggled: ${videoTrack.enabled ? 'ON' : 'OFF'}`);
    }
  };

  const toggleMicrophone = async () => {
     if (!localStreamRef.current || !localStreamRef.current.getAudioTracks()[0]) {
        addLog('Toggling mic: stream does not exist, setting up new stream with audio.');
        const success = await setupLocalStream(true, isCameraOn);
        if(success) setIsMicOn(true);
        return;
    }
    const audioTrack = localStreamRef.current.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setIsMicOn(audioTrack.enabled);
      addLog(`Mic toggled: ${audioTrack.enabled ? 'ON' : 'OFF'}`);
    }
  };

  const handleEndCall = async () => {
    addLog('Ending call...');
    if (pc.current) {
        pc.current.close();
    }
    if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
    }

    try {
        const { firestore } = initializeFirebase();
        const callDoc = doc(firestore, 'calls', callId);
        const offerCandidates = await getDocs(collection(callDoc, 'offerCandidates'));
        const answerCandidates = await getDocs(collection(callDoc, 'answerCandidates'));
        
        const batch = writeBatch(firestore);
        offerCandidates.forEach(doc => batch.delete(doc.ref));
        answerCandidates.forEach(doc => batch.delete(doc.ref));
        batch.delete(callDoc);

        await batch.commit();
        addLog('Firestore call documents cleaned up.');

    } catch (error) {
        console.error("Error cleaning up call documents:", error);
        addLog(`Error cleaning up call documents: ${(error as Error).message}`);
    }
    
    router.back();
  };
  
  if (isConnecting && !isJoined) {
      return (
          <div className="h-screen w-screen flex flex-col items-center justify-center bg-background">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
              <p className="mt-4 text-muted-foreground">{t('initializing_call')}</p>
          </div>
      )
  }

  if (!isJoined) {
    return (
        <div className="h-screen w-screen flex flex-col items-center justify-center bg-gray-800 text-white p-4">
             <DebugPanel log={debugLog} />
            <h1 className="text-3xl font-bold">{t('video_call_title')}</h1>
            <p className="text-muted-foreground mt-2">{t('call_for_appointment', { id: params.id })}</p>
            <div className="relative aspect-video w-full max-w-xl bg-black/50 rounded-lg overflow-hidden flex items-center justify-center my-8">
                 <User className="h-24 w-24 text-gray-400" />
            </div>
            <Button onClick={handleJoinCall} size="lg" className="rounded-full h-16 w-48 text-lg" disabled={isConnecting}>
                {isConnecting ? <Loader2 className="animate-spin" /> : t('join_call_button')}
            </Button>
             <Button onClick={() => router.back()} variant="ghost" className="absolute top-4 left-4 text-white">
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('go_back')}
            </Button>
        </div>
    )
  }

  return (
    <div className="h-screen w-screen bg-black text-white flex flex-col relative">
        <DebugPanel log={debugLog} />
        <video ref={remoteVideoRef} className="w-full h-full object-cover" autoPlay playsInline />
        {!remoteUserJoined && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 z-10">
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="h-12 w-12 animate-spin" />
                <p className="text-xl">{t('waiting_for_other_user')}</p>
              </div>
            </div>
        )}

        <video ref={localVideoRef} className={cn(
            "absolute top-4 right-4 w-1/5 max-w-[250px] aspect-video bg-gray-900 rounded-lg overflow-hidden border-2 border-white/30 z-20 object-cover",
            !isCameraOn && "hidden"
        )} autoPlay muted playsInline />
        
        {!isCameraOn && (
            <div className="absolute top-4 right-4 w-1/fiv max-w-[250px] aspect-video bg-gray-900 rounded-lg border-2 border-white/30 z-20 flex items-center justify-center">
                <User className="h-1/3 w-1/3 text-gray-500" />
            </div>
        )}
            
        {hasCameraPermission === false && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 z-30 p-4">
              <Alert variant="destructive" className="max-w-sm">
                <AlertTitle>{t('access_required')}</AlertTitle>
                <AlertDescription>
                  {t('permission_denied_instructions')}
                </AlertDescription>
              </Alert>
            </div>
        )}
        
        <div className="absolute bottom-0 left-0 right-0 z-30 p-4 bg-gradient-to-t from-black/70 to-transparent">
            <div className="flex justify-center gap-4">
                <Button onClick={toggleMicrophone} variant="outline" size="icon" className={cn("bg-white/10 border-white/20 hover:bg-white/20 h-16 w-16 rounded-full text-white", !isMicOn && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
                    {isMicOn ? <Mic className="h-7 w-7" /> : <MicOff className="h-7 w-7" />}
                </Button>
                <Button onClick={toggleCamera} variant="outline" size="icon" className={cn("bg-white/10 border-white/20 hover:bg-white/20 h-16 w-16 rounded-full text-white", !isCameraOn && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
                    {isCameraOn ? <Video className="h-7 w-7" /> : <VideoOff className="h-7 w-7" />}
                </Button>
                <Button onClick={handleEndCall} variant="destructive" size="icon" className="h-16 w-16 rounded-full">
                    <PhoneOff className="h-7 w-7" />
                </Button>
            </div>
        </div>
    </div>
  );
}
