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
    
    // Default to undefined to signify "not yet determined"
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | undefined>(undefined);
    const [hasMicPermission, setHasMicPermission] = useState<boolean | undefined>(undefined);

    const pc = useRef<RTCPeerConnection | null>(null);
    const localStreamRef = useRef<MediaStream | null>(null);
    const remoteStreamRef = useRef<MediaStream | null>(null);
    const localVideoRef = useRef<HTMLVideoElement>(null);
    const remoteVideoRef = useRef<HTMLVideoElement>(null);

    const setupCall = useCallback(async (isCaller: boolean) => {
        if (!user || !callId || !localStreamRef.current) return;

        setCallStatus('connecting');
        const { firestore } = initializeFirebase();
        const callDocRef = doc(firestore, 'calls', callId);
        
        pc.current = new RTCPeerConnection(iceServers);

        // Add local tracks to the connection
        localStreamRef.current.getTracks().forEach(track => {
            pc.current?.addTrack(track, localStreamRef.current!);
        });

        // Handle remote tracks
        if (!remoteStreamRef.current) {
            remoteStreamRef.current = new MediaStream();
        }
        pc.current.ontrack = (event) => {
             event.streams[0].getTracks().forEach(track => {
                remoteStreamRef.current?.addTrack(track)
            })
            if(remoteVideoRef.current){
                remoteVideoRef.current.srcObject = remoteStreamRef.current;
            }
        };

        const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
        const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

        pc.current.onicecandidate = event => {
            if (event.candidate) {
                if (isCaller) {
                    addDoc(offerCandidatesCol, event.candidate.toJSON());
                } else {
                    addDoc(answerCandidatesCol, event.candidate.toJSON());
                }
            }
        };

        if (isCaller) {
            const offerDescription = await pc.current.createOffer();
            await pc.current.setLocalDescription(offerDescription);
            const offer = { sdp: offerDescription.sdp, type: offerDescription.type };
            await setDoc(callDocRef, { offer });

            onSnapshot(callDocRef, (snapshot) => {
                const data = snapshot.data();
                if (!pc.current?.currentRemoteDescription && data?.answer) {
                    const answerDescription = new RTCSessionDescription(data.answer);
                    pc.current?.setRemoteDescription(answerDescription);
                }
            });

            onSnapshot(answerCandidatesCol, (snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === 'added') {
                        pc.current?.addIceCandidate(new RTCIceCandidate(change.doc.data()));
                    }
                });
            });
        } else { // Is answering
            const callData = (await getDoc(callDocRef)).data();
            if (callData?.offer) {
                await pc.current.setRemoteDescription(new RTCSessionDescription(callData.offer));
                const answerDescription = await pc.current.createAnswer();
                await pc.current.setLocalDescription(answerDescription);
                const answer = { type: answerDescription.type, sdp: answerDescription.sdp };
                await updateDoc(callDocRef, { answer });

                onSnapshot(offerCandidatesCol, (snapshot) => {
                    snapshot.docChanges().forEach((change) => {
                        if (change.type === 'added') {
                            pc.current?.addIceCandidate(new RTCIceCandidate(change.doc.data()));
                        }
                    });
                });
            }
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
            // Request audio first
            const stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
            setHasMicPermission(true);
            setMicActive(true); // Mic is active by default
            setCameraActive(false); // Camera is off by default
            
            localStreamRef.current = stream;
            if (localVideoRef.current) {
                localVideoRef.current.srcObject = stream;
            }
            
            const { firestore } = initializeFirebase();
            const callDocRef = doc(firestore, 'calls', callId);
            const callDocSnap = await getDoc(callDocRef);

            await setupCall(!callDocSnap.exists());
        } catch (err) {
            console.error("Error getting media:", err);
            setHasMicPermission(false);
            toast({
                variant: "destructive",
                title: t('device_access_error'),
                description: t('grant_device_permission'),
            });
        }
    }, [callId, setupCall, t, toast]);

    const toggleCamera = useCallback(async () => {
        if (!localStreamRef.current || !pc.current) return;

        const videoTrack = localStreamRef.current.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !cameraActive;
            setCameraActive(!cameraActive);
        } else {
            try {
                const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
                const newVideoTrack = videoStream.getVideoTracks()[0];
                setHasCameraPermission(true);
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

    const toggleMic = useCallback(() => {
        if (!localStreamRef.current) return;
        localStreamRef.current.getAudioTracks().forEach(track => {
            track.enabled = !micActive;
        });
        setMicActive(!micActive);
    }, [micActive]);

    const handleHangUp = useCallback(async () => {
        localStreamRef.current?.getTracks().forEach(track => track.stop());
        pc.current?.close();

        if (callId) {
            const { firestore } = initializeFirebase();
            const callDocRef = doc(firestore, 'calls', callId);
            
            const batch = writeBatch(firestore);
            const offerCandidatesSnap = await getDocs(collection(callDocRef, 'offerCandidates'));
            offerCandidatesSnap.forEach(doc => batch.delete(doc.ref));
            const answerCandidatesSnap = await getDocs(collection(callDocRef, 'answerCandidates'));
            answerCandidatesSnap.forEach(doc => batch.delete(doc.ref));
            batch.delete(callDocRef);
            
            await batch.commit();
        }

        pc.current = null;
        localStreamRef.current = null;
        remoteStreamRef.current = null;
        router.back();
    }, [callId, router]);

    if (authLoading) return <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin"/></div>;
    
    // Explicitly check for false to show error screen
    if (hasMicPermission === false) {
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
