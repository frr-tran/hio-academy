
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
        {
            urls: [
                "stun:stun1.l.google.com:19302",
                "stun:stun2.l.google.com:19302",
                "stun:stun.l.google.com:19302",
                "stun:stun3.l.google.com:19302",
                "stun:stun4.l.google.com:19302",
            ],
        },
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

    const [callStatus, setCallStatus] = useState<'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'>('idle');
    const [micActive, setMicActive] = useState(false);
    const [cameraActive, setCameraActive] = useState(false);
    const [hasMicPermission, setHasMicPermission] = useState<boolean | undefined>(undefined);
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | undefined>(undefined);
    
    const pc = useRef<RTCPeerConnection | null>(null);
    const localStreamRef = useRef<MediaStream>(new MediaStream());
    const remoteStreamRef = useRef<MediaStream>(new MediaStream());
    const localVideoRef = useRef<HTMLVideoElement>(null);
    const remoteVideoRef = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
        }
        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
    }, []);

    const setupCall = useCallback(async (isCaller: boolean) => {
        if (!user || !callId) return;

        setCallStatus('connecting');
        const { firestore } = initializeFirebase();
        const callDocRef = doc(firestore, 'calls', callId);

        pc.current = new RTCPeerConnection(iceServers);

        // Add local tracks to the peer connection
        localStreamRef.current.getTracks().forEach(track => {
            if (pc.current) {
                pc.current.addTrack(track, localStreamRef.current);
            }
        });

        // Handle remote tracks
        pc.current.ontrack = (event) => {
            event.streams[0].getTracks().forEach((track) => {
                if (remoteStreamRef.current && !remoteStreamRef.current.getTrackById(track.id)) {
                    remoteStreamRef.current.addTrack(track);
                }
            });
        };

        const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
        const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

        pc.current.onicecandidate = event => {
            if (event.candidate) {
                addDoc(isCaller ? offerCandidatesCol : answerCandidatesCol, event.candidate.toJSON());
            }
        };

        if (isCaller) {
            const offerDescription = await pc.current.createOffer();
            await pc.current.setLocalDescription(offerDescription);
            await setDoc(callDocRef, { offer: { sdp: offerDescription.sdp, type: offerDescription.type } });

            onSnapshot(callDocRef, (snapshot) => {
                const data = snapshot.data();
                if (pc.current && !pc.current.currentRemoteDescription && data?.answer) {
                    pc.current.setRemoteDescription(new RTCSessionDescription(data.answer));
                }
            });

            onSnapshot(answerCandidatesCol, (snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === 'added' && pc.current?.signalingState !== 'closed') {
                        pc.current.addIceCandidate(new RTCIceCandidate(change.doc.data()));
                    }
                });
            });
        } else {
            const callData = (await getDoc(callDocRef)).data();
            if (callData?.offer) {
                await pc.current.setRemoteDescription(new RTCSessionDescription(callData.offer));
                const answerDescription = await pc.current.createAnswer();
                await pc.current.setLocalDescription(answerDescription);
                await updateDoc(callDocRef, { answer: { type: answerDescription.type, sdp: answerDescription.sdp } });

                onSnapshot(offerCandidatesCol, (snapshot) => {
                    snapshot.docChanges().forEach((change) => {
                        if (change.type === 'added' && pc.current?.signalingState !== 'closed') {
                            pc.current.addIceCandidate(new RTCIceCandidate(change.doc.data()));
                        }
                    });
                });
            }
        }

        pc.current.onconnectionstatechange = () => {
            if (pc.current?.connectionState === 'connected') {
                setCallStatus('connected');
            } else if (['disconnected', 'closed', 'failed'].includes(pc.current?.connectionState || '')) {
                setCallStatus('disconnected');
            }
        };

    }, [callId, user]);

    const handleJoinCall = useCallback(async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
            setHasMicPermission(true);
            setHasCameraPermission(true);
            stream.getTracks().forEach(track => {
                localStreamRef.current?.addTrack(track);
                if (track.kind === 'audio') {
                    setMicActive(true);
                }
                if(track.kind === 'video') {
                    setCameraActive(true);
                }
            });
            
            const { firestore } = initializeFirebase();
            const callDocRef = doc(firestore, 'calls', callId);
            const callDocSnap = await getDoc(callDocRef);
            await setupCall(!callDocSnap.exists() || !callDocSnap.data()?.offer);

        } catch (err) {
            console.error("Error getting media:", err);
            setHasMicPermission(false);
            setHasCameraPermission(false);
            setCallStatus('error');
            toast({ variant: "destructive", title: t('device_access_error'), description: t('grant_device_permission') });
        }
    }, [callId, setupCall, t, toast]);

    const toggleMic = useCallback(() => {
        if (!localStreamRef.current) return;
        localStreamRef.current.getAudioTracks().forEach(track => {
            track.enabled = !micActive;
        });
        setMicActive(!micActive);
    }, [micActive]);

    const toggleCamera = useCallback(async () => {
        if (!localStreamRef.current || !pc.current) return;
        const videoTrack = localStreamRef.current.getVideoTracks()[0];

        if (videoTrack) {
            videoTrack.enabled = !cameraActive;
            setCameraActive(!cameraActive);
        } else {
            try {
                const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
                setHasCameraPermission(true);
                const newVideoTrack = videoStream.getVideoTracks()[0];
                localStreamRef.current.addTrack(newVideoTrack);
                
                const sender = pc.current.getSenders().find(s => s.track?.kind === 'video');
                if (sender) {
                    sender.replaceTrack(newVideoTrack);
                } else {
                    pc.current.addTrack(newVideoTrack, localStreamRef.current);
                }
                setCameraActive(true);
            } catch (err) {
                console.error("Camera access denied:", err);
                setHasCameraPermission(false);
                toast({ variant: 'destructive', title: "Lỗi Camera", description: "Không thể truy cập camera. Vui lòng kiểm tra quyền truy cập." });
            }
        }
    }, [cameraActive, toast]);

    const handleHangUp = useCallback(async () => {
        localStreamRef.current?.getTracks().forEach(track => track.stop());
        pc.current?.close();

        if (callId) {
            const { firestore } = initializeFirebase();
            const callDocRef = doc(firestore, 'calls', callId);
            
            try {
                const batch = writeBatch(firestore);
                const offerCandidatesSnap = await getDocs(collection(callDocRef, 'offerCandidates'));
                offerCandidatesSnap.forEach(d => batch.delete(d.ref));
                const answerCandidatesSnap = await getDocs(collection(callDocRef, 'answerCandidates'));
                answerCandidatesSnap.forEach(d => batch.delete(d.ref));
                batch.delete(callDocRef);
                
                await batch.commit();
            } catch (error) {
                console.error("Error cleaning up call documents:", error);
            }
        }

        pc.current = null;
        setCallStatus('disconnected');
        router.back();
    }, [callId, router]);

    useEffect(() => {
        return () => {
             // Cleanup on unmount
            localStreamRef.current?.getTracks().forEach(track => track.stop());
            if (pc.current && pc.current.signalingState !== 'closed') {
                pc.current.close();
            }
        }
    }, []);

    if (authLoading) {
        return <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin"/></div>;
    }

    if (callStatus === 'error') {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center bg-destructive p-8 text-center text-destructive-foreground">
                <AlertTriangle className="h-16 w-16" />
                <h1 className="mt-4 text-2xl font-bold">{t('access_required')}</h1>
                <p className="mt-2">{t('permission_denied_instructions')}</p>
                <Button variant="secondary" className="mt-6" onClick={() => router.back()}><ArrowLeft className="mr-2"/> Trở lại</Button>
            </div>
        );
    }
    
    if (callStatus === 'idle') {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center p-8">
                <div className="relative mb-6 h-64 w-64">
                    <div className="absolute inset-0 animate-pulse rounded-full bg-blue-500/30"></div>
                    <div className="absolute inset-4 animate-pulse rounded-full bg-blue-500/50 delay-75"></div>
                    <div className="absolute inset-8 flex items-center justify-center rounded-full bg-blue-500">
                        <Phone className="h-24 w-24 text-white" />
                    </div>
                </div>
                <h1 className="text-2xl font-bold">{t('video_call_title')}</h1>
                <p className="text-muted-foreground mb-6">{t('call_for_appointment', {id: callId})}</p>
                <Button size="lg" onClick={handleJoinCall}>
                    {t('join_call_button')}
                </Button>
            </div>
        );
    }

    return (
        <div className="relative h-full w-full overflow-hidden bg-gray-800">
            <video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-cover" />
            <video ref={localVideoRef} autoPlay playsInline muted className="absolute bottom-4 right-4 h-40 w-auto rounded-lg border-2 border-white shadow-lg" />
            
            {callStatus === 'connecting' && 
                <div className="absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/50 px-4 py-2 text-white">
                    <Loader2 className="animate-spin"/> {t('initializing_call')}
                </div>
            }

            <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-full bg-black/50 p-3">
                <Button variant="secondary" size="icon" className="rounded-full" onClick={toggleMic}>
                    {micActive ? <Mic /> : <MicOff className="text-red-500" />}
                </Button>
                <Button variant="secondary" size="icon" className="rounded-full" onClick={toggleCamera}>
                    {cameraActive ? <Video /> : <VideoOff className="text-red-500" />}
                </Button>
                <Button variant="destructive" size="icon" className="rounded-full" onClick={handleHangUp}>
                    <Phone />
                </Button>
            </div>
        </div>
    );
}

