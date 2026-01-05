'use client';

import { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { PhoneOff, Video, VideoOff, Mic, MicOff, Loader2, RefreshCcw, Smile, User, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { initializeFirebase } from '@/firebase';
import { doc, getDoc, setDoc, addDoc, collection, onSnapshot, updateDoc, deleteDoc, getDocs, serverTimestamp, query, where } from 'firebase/firestore';
import { useTranslation } from '@/hooks/use-translation';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

const servers = {
  iceServers: [
    {
      urls: [
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
      ],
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

  const [callStatus, setCallStatus] = useState<'connecting' | 'connected' | 'error' | 'disconnected'>('connecting');
  const [hasPermissions, setHasPermissions] = useState<boolean | null>(null);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(true);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | undefined>(undefined);
  const [flyingEmojis, setFlyingEmojis] = useState<{ id: number; emoji: string }[]>([]);
  const notificationSentRef = useRef(false);

  useEffect(() => {
    if (!callId || !user?.uid) return;

    const callDocRef = doc(initializeFirebase().firestore, 'calls', callId);
    const emojisCollectionRef = collection(callDocRef, 'emojis');
    const q = query(emojisCollectionRef, where('createdAt', '>', new Date()));

    const unsubscribe = onSnapshot(q, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const emojiData = change.doc.data();
            if (emojiData.senderId !== user.uid) {
              setFlyingEmojis((prev) => [...prev, { id: Date.now() + Math.random(), emoji: emojiData.emoji }]);
            }
          }
        });
      }, (error) => {
        console.error('Error listening for emojis:', error);
      }
    );

    return () => unsubscribe();
  }, [callId, user?.uid]);


  const setupCall = useCallback(
    async (stream: MediaStream) => {
      pc.current = new RTCPeerConnection(servers);
      remoteStreamRef.current = new MediaStream();

      stream.getTracks().forEach((track) => {
        pc.current?.addTrack(track, stream);
      });

      pc.current.ontrack = (event) => {
        event.streams[0].getTracks().forEach((track) => {
          remoteStreamRef.current?.addTrack(track);
        });
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
      };

      if (!callId || !pc.current || !user) return;
      const peerConnection = pc.current;
      const { firestore } = initializeFirebase();

      const callDoc = doc(firestore, 'calls', callId);
      const offerCandidates = collection(callDoc, 'offerCandidates');
      const answerCandidates = collection(callDoc, 'answerCandidates');

      peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
          getDoc(callDoc).then((docSnap) => {
            if (docSnap.exists() && docSnap.data()?.answer) {
              addDoc(answerCandidates, event.candidate!.toJSON());
            } else {
              addDoc(offerCandidates, event.candidate!.toJSON());
            }
          });
        }
      };

      peerConnection.onconnectionstatechange = () => {
        const state = peerConnection.connectionState;
        if (state === 'connected') setCallStatus('connected');
        else if (state === 'disconnected' || state === 'closed' || state === 'failed') setCallStatus('disconnected');
      };

      const callSnapshot = await getDoc(callDoc);

      if (callSnapshot.exists() && callSnapshot.data()?.offer) { // Callee logic
        if (peerConnection.signalingState !== 'closed') {
          const { offer } = callSnapshot.data() as { offer: RTCSessionDescriptionInit };
          await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
          const answerDescription = await peerConnection.createAnswer();
          await peerConnection.setLocalDescription(answerDescription);
          await updateDoc(callDoc, { answer: { type: answerDescription.type, sdp: answerDescription.sdp } });

          onSnapshot(offerCandidates, (snapshot) => {
            snapshot.docChanges().forEach((change) => {
              if (change.type === 'added' && peerConnection.signalingState !== 'closed') {
                peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
              }
            });
          });
        }
      } else { // Caller logic
        const offerDescription = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offerDescription);
        await setDoc(callDoc, { offer: { sdp: offerDescription.sdp, type: offerDescription.type } });

        onSnapshot(callDoc, (snapshot) => {
          const data = snapshot.data();
          if (peerConnection.signalingState !== 'closed' && !peerConnection.currentRemoteDescription && data?.answer) {
            const answerDescription = new RTCSessionDescription(data.answer);
            peerConnection.setRemoteDescription(answerDescription);
          }
        });

        onSnapshot(answerCandidates, (snapshot) => {
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added' && peerConnection.signalingState !== 'closed') {
              peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
            }
          });
        });
      }
    },
    [callId, user, toast, t]
  );
  
  const getPermissionsAndSetup = useCallback(async (deviceId?: string) => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: deviceId ? { deviceId: { exact: deviceId } } : true,
          audio: true,
        });
        localStreamRef.current = stream;

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        setHasPermissions(true);
        setIsCameraOn(true);
        setIsMicOn(true);

        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = allDevices.filter((d) => d.kind === 'videoinput');
        setDevices(videoDevices);
        setActiveDeviceId(stream.getVideoTracks()[0]?.getSettings().deviceId);
        
        await setupCall(stream);

      } catch (error) {
        console.error('Error accessing media devices:', error);
        setHasPermissions(false);
      }
    },[setupCall]);


  useEffect(() => {
    getPermissionsAndSetup();
    return () => {
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      if (pc.current && pc.current.signalingState !== 'closed') {
        pc.current.close();
      }
    };
  }, [getPermissionsAndSetup]);


  const toggleMic = () => {
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !track.enabled;
      setIsMicOn(track.enabled);
    });
  };

  const toggleCamera = () => {
    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = !track.enabled;
      setIsCameraOn(track.enabled);
    });
  };

  const handleSwitchCamera = () => {
    if (devices.length < 2) return;
    const currentIndex = devices.findIndex((d) => d.deviceId === activeDeviceId);
    const nextIndex = (currentIndex + 1) % devices.length;
    getPermissionsAndSetup(devices[nextIndex].deviceId);
  };
  
  const handleHangUp = async () => {
    if (pc.current) pc.current.close();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    router.back();
  };

  const handleSendEmoji = async (emoji: string) => {
    if (!user || !callId) return;

    setFlyingEmojis((prev) => [...prev, { id: Date.now() + Math.random(), emoji: emoji }]);

    const { firestore } = initializeFirebase();
    const emojisCollection = collection(doc(firestore, 'calls', callId), 'emojis');
    await addDoc(emojisCollection, { emoji, senderId: user.uid, createdAt: serverTimestamp() });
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
            !isCameraOn && "hidden"
        )} autoPlay playsInline muted />
        
        {!isCameraOn && (
            <div className="absolute top-4 right-4 w-1/4 max-w-[200px] aspect-video bg-gray-900 rounded-lg border-2 border-white/30 z-20 flex items-center justify-center">
                <User className="h-1/3 w-1/3 text-gray-500" />
            </div>
        )}
            
        <div className="absolute bottom-0 left-0 right-0 z-30 p-4 bg-gradient-to-t from-black/70 to-transparent">
            <div className="flex justify-center gap-4">
                <Button onClick={toggleMic} variant="outline" size="icon" className={cn("bg-white/10 border-white/20 hover:bg-white/20 h-16 w-16 rounded-full text-white", !isMicOn && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
                    {isMicOn ? <Mic className="h-7 w-7" /> : <MicOff className="h-7 w-7" />}
                </Button>
                <Button onClick={toggleCamera} variant="outline" size="icon" className={cn("bg-white/10 border-white/20 hover:bg-white/20 h-16 w-16 rounded-full text-white", !isCameraOn && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
                    {isCameraOn ? <Video className="h-7 w-7" /> : <VideoOff className="h-7 w-7" />}
                </Button>
                <Popover>
                    <PopoverTrigger asChild>
                        <Button variant="outline" size="icon" className="bg-white/10 border-white/20 hover:bg-white/20 h-16 w-16 rounded-full text-white">
                            <Smile className="h-7 w-7" />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-2 bg-slate-800 border-slate-700">
                        <div className="flex gap-1">
                            {['❤️', '👍', '😂', '😮', '😢', '👏'].map(emoji => (
                                <Button key={emoji} variant="ghost" size="icon" onClick={() => handleSendEmoji(emoji)} className="text-2xl hover:bg-slate-700"><span role="img" aria-label="emoji">{emoji}</span></Button>
                            ))}
                        </div>
                    </PopoverContent>
                </Popover>
                <Button onClick={handleHangUp} variant="destructive" size="icon" className="h-16 w-16 rounded-full">
                    <PhoneOff className="h-7 w-7" />
                </Button>
            </div>
        </div>
    </div>
  );
}

export default function CallPage() {
    return (
        <Suspense fallback={<div className="flex h-screen w-screen items-center justify-center bg-gray-800"><Loader2 className="h-12 w-12 animate-spin text-white"/></div>}>
            <CallComponent />
        </Suspense>
    )
}
