
'use client';

import { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { PhoneOff, Video, VideoOff, Mic, MicOff, Loader2, User, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { initializeFirebase } from '@/firebase';
import { doc, getDoc, setDoc, addDoc, collection, onSnapshot, updateDoc } from 'firebase/firestore';
import { useTranslation } from '@/hooks/use-translation';

const servers = {
  iceServers: [
    {
      urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'],
    },
  ],
  iceCandidatePoolSize: 10,
};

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

function CallComponent() {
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
  const [hasMicPermission, setHasMicPermission] = useState<boolean | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isJoined, setIsJoined] = useState(false);
  const [remoteUserJoined, setRemoteUserJoined] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const [debugLog, setDebugLog] = useState<string[]>([]);
  
  const addLog = useCallback((message: string) => {
      console.log(`[CallPage Debug] ${message}`);
      setDebugLog(prev => [`[${new Date().toLocaleTimeString()}] ${message}`, ...prev]);
  }, []);

  // Effect to initialize and cleanup the PeerConnection
  useEffect(() => {
    addLog('Initializing PeerConnection...');
    pc.current = new RTCPeerConnection(servers);
    remoteStreamRef.current = new MediaStream();
    
    // Assign the remote stream to the video element early
    if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }

    pc.current.ontrack = (event) => {
        addLog(`Remote track received: ${event.track.kind}`);
        event.track.onunmute = () => {
          addLog(`Remote track ${event.track.kind} unmuted`);
          setRemoteUserJoined(true);
        };
        remoteStreamRef.current?.addTrack(event.track);
    };

    pc.current.onconnectionstatechange = () => addLog(`Connection State: ${pc.current?.connectionState}`);
    pc.current.oniceconnectionstatechange = () => addLog(`ICE Connection State: ${pc.current?.iceConnectionState}`);
    pc.current.onsignalingstatechange = () => addLog(`Signaling State: ${pc.current?.signalingState}`);

    return () => {
      addLog('Cleaning up call component.');
      if (pc.current) {
        pc.current.ontrack = null;
        pc.current.onicecandidate = null;
        pc.current.close();
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
        localStreamRef.current = null;
      }
    };
  }, [addLog]);

  const setupLocalStream = useCallback(async (audio: boolean, video: boolean) => {
    addLog(`Requesting media: audio=${audio}, video=${video}`);
    try {
        if (!localStreamRef.current) {
            localStreamRef.current = new MediaStream();
        }

        if (audio && localStreamRef.current.getAudioTracks().length === 0) {
            const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            audioStream.getAudioTracks().forEach(track => {
                localStreamRef.current!.addTrack(track);
                addLog('Audio track added.');
            });
            setIsMicOn(true);
            setHasMicPermission(true);
        }

        if (video && localStreamRef.current.getVideoTracks().length === 0) {
            const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
            videoStream.getVideoTracks().forEach(track => {
                localStreamRef.current!.addTrack(track);
                addLog('Video track added.');
            });
            setIsCameraOn(true);
            setHasCameraPermission(true);
        }
        
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
        }

        localStreamRef.current.getTracks().forEach(track => {
            if (pc.current && !pc.current.getSenders().find(s => s.track === track)) {
                pc.current.addTrack(track, localStreamRef.current!);
                addLog(`Track of kind ${track.kind} added to PeerConnection.`);
            }
        });
        return true;
    } catch (error) {
        console.error('Error getting media devices.', error);
        addLog(`Error getting media devices: ${(error as Error).message}`);
        if ((error as Error).name === 'NotAllowedError') {
             toast({ variant: 'destructive', title: t('device_access_error'), description: t('grant_device_permission') });
        }
        if (video) setHasCameraPermission(false);
        if (audio) setHasMicPermission(false);
        return false;
    }
  }, [t, toast, addLog]);

  const handleJoinCall = useCallback(async () => {
    if (!user || !pc.current) {
        addLog('Join failed: user or pc not available.');
        return;
    }
    setIsConnecting(true);

    const mediaSuccess = await setupLocalStream(true, false);
    if (!mediaSuccess) {
      addLog("Mic permission denied, cannot join call.");
      setHasMicPermission(false);
      setIsConnecting(false);
      return;
    }

    addLog('Joining call...');
    setIsJoined(true);
    setIsConnecting(false); 
    
  }, [user, addLog, setupLocalStream]);
  
  // Effect for Renegotiation when tracks are added
  useEffect(() => {
    if (!pc.current) return;
    const peerConnection = pc.current;

    const handleNegotiation = async () => {
        addLog('Negotiation needed.');
        if (peerConnection.signalingState === 'stable') {
            const offer = await peerConnection.createOffer();
            await peerConnection.setLocalDescription(offer);
            const { firestore } = initializeFirebase();
            const callDoc = doc(firestore, 'calls', callId);
            await updateDoc(callDoc, { offer: { sdp: offer.sdp, type: offer.type } });
            addLog('Sent new offer due to renegotiation.');
        }
    };

    peerConnection.addEventListener('negotiationneeded', handleNegotiation);

    return () => {
        peerConnection.removeEventListener('negotiationneeded', handleNegotiation);
    };
  }, [callId, addLog]);

  // Dedicated useEffect for handling all Firestore listeners and signaling
  useEffect(() => {
    if (!isJoined || !user || !pc.current) return;
    addLog('Main signaling useEffect triggered.');

    const { firestore } = initializeFirebase();
    const callDoc = doc(firestore, 'calls', callId);
    const offerCandidates = collection(callDoc, 'offerCandidates');
    const answerCandidates = collection(callDoc, 'answerCandidates');
    
    pc.current.onicecandidate = async (event) => {
        if (event.candidate) {
            addLog('Generated ICE candidate.');
            const callData = (await getDoc(callDoc)).data();
            const isCaller = !!callData?.offer && !callData.answer;
            const targetCollection = isCaller ? offerCandidates : answerCandidates;
            await addDoc(targetCollection, event.candidate.toJSON());
        }
    };
    
    const unsubscribeOfferCandidates = onSnapshot(offerCandidates, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
                addLog('Received an ICE candidate from offerer.');
                pc.current?.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            }
        });
    });

    const unsubscribeAnswerCandidates = onSnapshot(answerCandidates, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
                addLog('Received an ICE candidate from answerer.');
                pc.current?.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            }
        });
    });

    const initiateSignaling = async () => {
        const callSnapshot = await getDoc(callDoc);
        if (!callSnapshot.exists() || !callSnapshot.data()?.offer) {
            addLog('Caller: Creating offer.');
            const offerDescription = await pc.current!.createOffer();
            await pc.current!.setLocalDescription(offerDescription);
            await setDoc(callDoc, { offer: { sdp: offerDescription.sdp, type: offerDescription.type } }, { merge: true });
            addLog('Caller: Offer sent to Firestore.');
        } 
    };

    const unsubscribeCallDoc = onSnapshot(callDoc, async (snapshot) => {
      const data = snapshot.data();
      const pcInstance = pc.current;
      if (!pcInstance) return;

      // Caller receives answer
      if (!pcInstance.currentRemoteDescription && data?.answer) {
        addLog('Caller received answer.');
        await pcInstance.setRemoteDescription(new RTCSessionDescription(data.answer));
        addLog('Remote description (answer) set.');
      }
      
      // Callee logic
      if (pcInstance.signalingState === 'have-remote-offer' && !data?.answer) {
          addLog('Callee: have-remote-offer, creating answer.');
          const answerDescription = await pcInstance.createAnswer();
          await pcInstance.setLocalDescription(answerDescription);
          await updateDoc(callDoc, { answer: { sdp: answerDescription.sdp, type: answerDescription.type } });
          addLog('Callee: Answer sent to Firestore.');
      }
    });

    // This handles the callee case
    getDoc(callDoc).then(async (callSnapshot) => {
      if (callSnapshot.exists() && callSnapshot.data()?.offer && !pc.current?.currentRemoteDescription) {
        addLog('Callee: Found initial offer on join.');
        await pc.current!.setRemoteDescription(new RTCSessionDescription(callSnapshot.data()!.offer));
      } else {
        // If no offer exists, we are the caller.
        initiateSignaling().catch(e => addLog(`Error in initiateSignaling: ${e.message}`));
      }
    });

    return () => {
        addLog('Cleaning up signaling listeners.');
        unsubscribeCallDoc();
        unsubscribeOfferCandidates();
        unsubscribeAnswerCandidates();
    };
  }, [isJoined, user, callId, addLog]);

  const toggleCamera = async () => {
    if (!localStreamRef.current) return;
    
    let videoTrack = localStreamRef.current.getVideoTracks()[0];
    if (!videoTrack) {
        const success = await setupLocalStream(false, true);
        if(!success) return;
    } else {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOn(videoTrack.enabled);
        addLog(`Camera toggled: ${videoTrack.enabled ? 'ON' : 'OFF'}`);
    }
  };

  const toggleMicrophone = async () => {
     if (!localStreamRef.current) return;
     let audioTrack = localStreamRef.current.getAudioTracks()[0];

     if(!audioTrack) {
        const success = await setupLocalStream(true, false);
        if(!success) return;
    } else {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMicOn(audioTrack.enabled);
        addLog(`Mic toggled: ${audioTrack.enabled ? 'ON' : 'OFF'}`);
    }
  };

  const handleEndCall = async () => {
    addLog('Ending call...');
    router.back();
  };
  
  if (!isJoined) {
    return (
        <div className="h-screen w-screen flex flex-col items-center justify-center bg-gray-800 text-white p-4">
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
            <div className="absolute top-4 right-4 w-1/5 max-w-[250px] aspect-video bg-gray-900 rounded-lg border-2 border-white/30 z-20 flex items-center justify-center">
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


export default function CallPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <CallComponent />
        </Suspense>
    )
}
