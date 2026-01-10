
'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Phone, Mic, MicOff, Video, VideoOff, Loader2, RefreshCcw, Smile, Gamepad2, BrainCircuit, Check, X, Award, Timer, Undo, Eraser, Settings, LogOut, Edit, MessageSquare } from 'lucide-react';
import { doc, getDoc, setDoc, addDoc, collection, onSnapshot, updateDoc, deleteDoc, getDocs, serverTimestamp, query, where, increment, Firestore } from 'firebase/firestore';

import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { initializeFirebase } from '@/firebase';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useAuth } from '@/hooks/use-auth';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useTranslation } from '@/hooks/use-translation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import React from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import Link from 'next/link';


async function getIceServers(): Promise<RTCConfiguration> {
  try {
    const res = await fetch('/api/turn', { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Failed to fetch TURN credentials. Status: ${res.status}`);
    }
    const data = await res.json();
    if (data.error) {
      throw new Error(`API returned an error: ${data.error}`);
    }
    return {
      iceServers: [
        { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
        { urls: data.urls, username: data.username, credential: data.credential },
      ],
      iceCandidatePoolSize: 10,
    };
  } catch (error: any) {
    console.error(`FATAL Exception in getIceServers: ${error.message}`);
    // Fallback to STUN only if TURN fails
    return {
      iceServers: [
        { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
      ],
    };
  }
}


interface EmojiEvent {
  id: string;
  emoji: string;
  senderId: string;
  createdAt: any;
}

// --- Sudoku Game Logic ---
type Board = (number | null)[][];
type Difficulty = 'easy' | 'medium' | 'hard';
const EMPTY_CELL = null;

const generateSudoku = () => {
    const board: Board = Array(9).fill(null).map(() => Array(9).fill(EMPTY_CELL));
    
    function solve(board: Board): boolean {
        for (let row = 0; row < 9; row++) {
            for (let col = 0; col < 9; col++) {
                if (board[row][col] === EMPTY_CELL) {
                    const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - 0.5);
                    for (const num of numbers) {
                        if (isValid(board, row, col, num)) {
                            board[row][col] = num;
                            if (solve(board)) {
                                return true;
                            }
                            board[row][col] = EMPTY_CELL;
                        }
                    }
                    return false;
                }
            }
        }
        return true;
    }

    solve(board);
    return board;
};

const isValid = (board: Board, row: number, col: number, num: number): boolean => {
    // Check row
    for (let i = 0; i < 9; i++) {
        if (i !== col && board[row][i] === num) {
            return false;
        }
    }
    // Check column
    for (let i = 0; i < 9; i++) {
        if (i !== row && board[i][col] === num) {
            return false;
        }
    }
    // Check 3x3 square
    const startRow = Math.floor(row / 3) * 3;
    const startCol = Math.floor(col / 3) * 3;
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
            const r = startRow + i;
            const c = startCol + j;
            if (r !== row && c !== col && board[r][c] === num) {
                return false;
            }
        }
    }
    return true;
};



const createPuzzle = (solution: Board, difficulty: Difficulty): Board => {
    const puzzle = solution.map(row => [...row]);
    const removals: Record<Difficulty, number> = { easy: 30, medium: 45, hard: 55 };
    let attempts = removals[difficulty];
    
    while (attempts > 0) {
        const row = Math.floor(Math.random() * 9);
        const col = Math.floor(Math.random() * 9);
        if (puzzle[row][col] !== EMPTY_CELL) {
            puzzle[row][col] = EMPTY_CELL;
            attempts--;
        }
    }
    return puzzle;
};

interface SudokuGameState {
  creatorId: string;
  difficulty: Difficulty;
  solution: Board;
  board: Board;
  initialBoard: Board;
  mistakes: number;
  score: number;
  timer: number;
  history: { board: (number | null)[], cell: { row: number; col: number } }[];
  playerSelections: { [userId: string]: { row: number, col: number } | null };
}

interface FirestoreSudokuState {
  creatorId: string;
  difficulty: Difficulty;
  solution: (number | null)[];
  board: (number | null)[];
  initialBoard: (number | null)[];
  mistakes: number;
  score: number;
  timer: number;
  history: { board: (number | null)[], cell: { row: number; col: number } }[];
  playerSelections: { [userId: string]: { row: number, col: number } | null };
}


const flattenBoard = (board: Board): (number | null)[] => board.flat();
const unflattenBoard = (flatBoard: (number | null)[]): Board => {
  const board: Board = [];
  if (!flatBoard || flatBoard.length !== 81) {
    // Return an empty board if data is invalid
    return Array(9).fill(null).map(() => Array(9).fill(null));
  }
  for (let i = 0; i < 9; i++) {
    board.push(flatBoard.slice(i * 9, i * 9 + 9));
  }
  return board;
};


function SudokuGame({ callId, onClose }: { callId: string; onClose: () => void; }) {
    const { user } = useAuth();
    const { t } = useTranslation();
    const { firestore: db } = initializeFirebase();
    const gameDocRef = doc(db, 'calls', callId, 'sudokuGame', 'live');
    
    const [gameState, setGameState] = useState<SudokuGameState | null>(null);
    const [selectedCell, setSelectedCell] = useState<{ row: number; col: number } | null>(null);
    const [isFinished, setIsFinished] = useState(false);
    const [isCorrect, setIsCorrect] = useState(false);
    const [timerActive, setTimerActive] = useState(false);
    const [incorrectCell, setIncorrectCell] = useState<{ row: number, col: number} | null>(null);
    const [lastUpdatedCell, setLastUpdatedCell] = useState<{row: number, col: number} | null>(null);

    const otherPlayerId = useMemo(() => {
        if (!user || !gameState?.playerSelections) return null;
        return Object.keys(gameState.playerSelections).find(id => id !== user.uid);
    }, [user, gameState]);

    const otherPlayerSelection = useMemo(() => {
        if (!otherPlayerId || !gameState?.playerSelections) return null;
        return gameState.playerSelections[otherPlayerId];
    }, [otherPlayerId, gameState]);
    
    useEffect(() => {
        const unsubscribe = onSnapshot(gameDocRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data() as FirestoreSudokuState;
                const unflattenedState: SudokuGameState = {
                  ...data,
                  board: unflattenBoard(data.board),
                  solution: unflattenBoard(data.solution),
                  initialBoard: unflattenBoard(data.initialBoard),
                  history: (data.history || []).map(h => ({ ...h, board: h.board })),
                  playerSelections: data.playerSelections || {},
                };
                
                // Track last updated cell
                if (gameState) {
                    for (let r = 0; r < 9; r++) {
                        for (let c = 0; c < 9; c++) {
                            if (gameState.board[r][c] !== unflattenedState.board[r][c]) {
                                setLastUpdatedCell({row: r, col: c});
                                setTimeout(() => setLastUpdatedCell(null), 1000);
                                break;
                            }
                        }
                         if (lastUpdatedCell) break;
                    }
                }
                
                setGameState(unflattenedState);
                
                const boardIsFull = unflattenedState.board.flat().every(cell => cell !== EMPTY_CELL);
                if (unflattenedState.mistakes >= 3 || boardIsFull) {
                    setIsFinished(true);
                    setTimerActive(false);
                    const isWin = unflattenedState.board.flat().every((cell, index) => {
                        const row = Math.floor(index / 9);
                        const col = index % 9;
                        return cell === unflattenedState.solution[row][col];
                    });
                    setIsCorrect(isWin);
                } else {
                  setTimerActive(true); // Resume timer if game is ongoing
                }
            } else {
                setGameState(null); // No game started
            }
        });
        return unsubscribe;
    }, [gameDocRef, gameState, lastUpdatedCell]);


    useEffect(() => {
        let interval: NodeJS.Timeout | null = null;
        // Only the creator of the game runs the timer interval
        if (timerActive && !isFinished && user?.uid === gameState?.creatorId) {
            interval = setInterval(async () => {
                const docSnap = await getDoc(gameDocRef);
                if (docSnap.exists()) { // Check if doc exists before updating
                    await updateDoc(gameDocRef, { timer: increment(1) });
                }
            }, 1000);
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [timerActive, isFinished, gameDocRef, user?.uid, gameState?.creatorId]);
    
    const startNewGame = async (diff: Difficulty) => {
        if (!user) return;
        const newSolution = generateSudoku();
        const newPuzzle = createPuzzle(newSolution, diff);
        const newState: FirestoreSudokuState = {
            creatorId: user.uid,
            difficulty: diff,
            solution: flattenBoard(newSolution),
            board: flattenBoard(newPuzzle),
            initialBoard: flattenBoard(newPuzzle),
            mistakes: 0,
            score: 0,
            timer: 0,
            history: [],
            playerSelections: {},
        };
        await setDoc(gameDocRef, newState);
        setIsFinished(false);
        setIsCorrect(false);
        setTimerActive(true);
        setSelectedCell(null);
    };
    
    const handleCellClick = async (row: number, col: number) => {
        if (isFinished || (gameState?.initialBoard && gameState.initialBoard[row][col] !== EMPTY_CELL)) {
            setSelectedCell(null);
            return;
        };
        setIncorrectCell(null);
        setSelectedCell({ row, col });

        if (user?.uid) {
            await updateDoc(gameDocRef, {
                [`playerSelections.${user.uid}`]: { row, col }
            });
        }
    };

    const handleNumberInput = async (num: number) => {
        if (!selectedCell || !gameState || isFinished) return;
        const { row, col } = selectedCell;

        if (gameState.board[row][col] !== null) return;

        const correctValue = gameState.solution[row][col];
        const newBoard = gameState.board.map(r => [...r]);
        newBoard[row][col] = num;
        
        let newMistakes = gameState.mistakes;
        let newScore = gameState.score;
        
        if (num !== correctValue) {
            newMistakes += 1;
            setIncorrectCell({ row, col });
        } else {
            setIncorrectCell(null);
            newScore += 10;
        }

        const newHistory = [...gameState.history, { board: flattenBoard(gameState.board), cell: { row, col } }];
        
        await updateDoc(gameDocRef, {
            board: flattenBoard(newBoard),
            mistakes: newMistakes,
            score: newScore,
            history: newHistory,
        });

        if (newMistakes >= 3 || !newBoard.flat().includes(EMPTY_CELL)) {
            checkSolution();
        }
    };
    
    const handleUndo = async () => {
        if (!gameState || gameState.history.length === 0 || isFinished) return;
        
        const lastState = gameState.history[gameState.history.length - 1];
        const newHistory = gameState.history.slice(0, -1);
        
        await updateDoc(gameDocRef, {
          board: lastState.board,
          history: newHistory,
        });
        
        setSelectedCell(lastState.cell);
        setIncorrectCell(null);
    };

    const handleErase = async () => {
        if (!selectedCell || !gameState || isFinished) return;
        const { row, col } = selectedCell;
        
        if (gameState.initialBoard[row][col] === EMPTY_CELL && gameState.board[row][col] !== EMPTY_CELL) {
            const newBoard = gameState.board.map(r => [...r]);
            newBoard[row][col] = EMPTY_CELL;
            await updateDoc(gameDocRef, { board: flattenBoard(newBoard) });
            setIncorrectCell(null);
        }
    };
    
    const checkSolution = () => {
       if (!gameState) return;
       // The onSnapshot listener will handle the game end logic
       // This function can be used to trigger a check if needed, but the listener is more robust
       const boardIsFull = gameState.board.flat().every(cell => cell !== EMPTY_CELL);
       if (gameState.mistakes >= 3 || boardIsFull) {
           setIsFinished(true);
           setTimerActive(false);
       }
    };

    
    if (!gameState) {
        return (
             <div className="absolute inset-0 bg-slate-800/90 flex items-center justify-center z-20">
                <Card className="max-w-md mx-auto text-center relative">
                    <Button variant="ghost" size="icon" className="absolute top-2 right-2 text-muted-foreground z-10" onClick={onClose}>
                        <X className="w-5 h-5" />
                    </Button>
                    <CardHeader>
                        <CardTitle>{t('memory_game_select_difficulty')}</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                        <Button onClick={() => startNewGame('easy')}>{t('difficulty_easy')}</Button>
                        <Button onClick={() => startNewGame('medium')}>{t('difficulty_medium')}</Button>
                        <Button onClick={() => startNewGame('hard')}>{t('difficulty_hard')}</Button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    return (
        <div className="absolute inset-0 bg-slate-800/90 flex items-center justify-center z-20">
          <div className="bg-background text-foreground p-4 rounded-lg shadow-xl w-full max-w-sm relative">
            <Button variant="ghost" size="icon" className="absolute top-2 right-2 text-muted-foreground z-10" onClick={onClose}>
                <X className="w-5 h-5" />
            </Button>
            {isFinished ? (
              <div className="text-center">
                {isCorrect ? <Award className="w-16 h-16 text-amber-500 mx-auto"/> : <X className="w-16 h-16 text-destructive mx-auto"/>}
                <h2 className="text-2xl font-bold mt-2">{isCorrect ? t('sudoku_result_correct') : t('sudoku_result_incorrect')}</h2>
                <p>{t('sudoku_result_time', { time: format(new Date(0, 0, 0, 0, 0, gameState.timer), 'mm:ss') })}</p>
                <p>{t('sudoku_mistakes')}: {gameState.mistakes}</p>
                <Button onClick={() => startNewGame(gameState.difficulty)} className="mt-4">{t('memory_game_play_again')}</Button>
              </div>
            ) : (
              <>
                <div className="flex justify-between items-center mb-2 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">{t('difficulty')}</p>
                      <p className="font-semibold capitalize">{t(`difficulty_${gameState.difficulty}` as any)}</p>
                    </div>
                    <div className="text-center">
                        <p className="text-xs text-muted-foreground">{t('sudoku_mistakes')}</p>
                        <p className="font-semibold">{gameState.mistakes}/{3}</p>
                    </div>
                    <div className="text-center">
                        <p className="text-xs text-muted-foreground">{t('memory_game_time')}</p>
                        <p className="font-semibold">{format(new Date(0, 0, 0, 0, 0, gameState.timer), 'mm:ss')}</p>
                    </div>
                </div>
                <div className="aspect-square bg-border grid grid-cols-9 gap-px">
                  {gameState.board.map((row, rowIndex) =>
                    row.map((cell, colIndex) => {
                      const isInitial = gameState.initialBoard?.[rowIndex][colIndex] !== EMPTY_CELL;
                      const isSelected = selectedCell?.row === rowIndex && selectedCell?.col === colIndex;
                      const isOtherSelected = otherPlayerSelection?.row === rowIndex && otherPlayerSelection?.col === colIndex;
                      const isIncorrectInput = incorrectCell?.row === rowIndex && incorrectCell?.col === colIndex;
                      const isLastUpdated = lastUpdatedCell?.row === rowIndex && lastUpdatedCell?.col === colIndex;

                      return (
                        <button
                          key={`${rowIndex}-${colIndex}`}
                          onClick={() => handleCellClick(rowIndex, colIndex)}
                          className={cn(
                            "flex items-center justify-center text-xl md:text-2xl transition-colors bg-card",
                            "focus:outline-none focus:ring-1 focus:ring-primary focus:z-10",
                            (rowIndex === 2 || rowIndex === 5) && "border-b-2 border-b-foreground/50",
                            (colIndex === 2 || colIndex === 5) && "border-r-2 border-r-foreground/50",
                            isOtherSelected && "bg-amber-200",
                            isSelected && "bg-blue-200",
                            isLastUpdated && "bg-green-200 transition-colors duration-500",
                            isInitial ? "text-foreground font-bold" : "text-blue-600",
                            isIncorrectInput && "bg-red-200 text-red-700"
                          )}
                        >
                          {cell !== EMPTY_CELL ? cell : ''}
                        </button>
                      )
                    })
                  )}
                </div>
                 <div className="flex justify-around items-center my-4">
                    <Button variant="outline" onClick={() => startNewGame(gameState.difficulty)}>{t('sudoku_new_game')}</Button>
                    <Button variant="ghost" onClick={handleUndo} className="flex flex-col h-auto">
                        <Undo />
                        <span className="text-xs mt-1">{t('sudoku_undo')}</span>
                    </Button>
                     <Button variant="ghost" onClick={handleErase} className="flex flex-col h-auto">
                        <Eraser />
                        <span className="text-xs mt-1">{t('sudoku_erase')}</span>
                    </Button>
                </div>
                 <div className="grid grid-cols-9 gap-1 sm:gap-2">
                    {Array.from({ length: 9 }, (_, i) => i + 1).map(num => (
                        <Button key={num} variant="ghost" size="lg" className="text-2xl aspect-square h-auto" onClick={() => handleNumberInput(num)}>
                            {num}
                        </Button>
                    ))}
                </div>
              </>
            )}
          </div>
        </div>
    );
}

// --- End Sudoku Game Logic ---

export default function CallPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  const callId = params.id as string;
  const { firestore: db } = initializeFirebase();

  const pc = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const [callStatus, setCallStatus] = useState<'idle' | 'connecting' | 'connected' | 'error' | 'disconnected'>('connecting');
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | undefined>(undefined);
  const [flyingEmojis, setFlyingEmojis] = useState<{ id: number; emoji: string }[]>([]);
  const notificationSentRef = useRef(false);
  const [isGameActive, setIsGameActive] = useState(false);
  const [debugLog, setDebugLog] = useState<string[]>([]);

  const addLog = useCallback((message: string) => {
    console.log(`[CALL DEBUG] ${message}`);
    setDebugLog(prev => [`[${new Date().toLocaleTimeString()}] ${message}`, ...prev].slice(0, 100));
  }, []);


  // Ensure inline attributes are present immediately after ref mounts
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    el.setAttribute('playsinline', '');
    el.setAttribute('muted', '');
    el.setAttribute('autoplay', '');
  }, []);

  const setupCall = useCallback(
    async (stream: MediaStream) => {
      const { firestore: db } = initializeFirebase();
      addLog('1. `setupCall` invoked.');
      
      if (pc.current && pc.current.connectionState !== 'closed') {
        addLog('   - Closing existing peer connection.');
        pc.current.close();
      }
      
      try {
        addLog('2. Fetching ICE servers from /api/turn...');
        const rtcConfig = await getIceServers();
        addLog('   - ICE servers fetched successfully.');
        
        pc.current = new RTCPeerConnection(rtcConfig);
        addLog('3. New RTCPeerConnection created.');
  
        remoteStreamRef.current = new MediaStream();
    
        stream.getTracks().forEach((track) => {
          if (pc.current) pc.current.addTrack(track, stream);
        });
        addLog('4. Local stream tracks added to peer connection.');
    
        pc.current.ontrack = (event) => {
          addLog('`ontrack` event fired. Receiving remote stream.');
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = event.streams[0];
            addLog('   - Remote stream attached to video element.');
          }
        };
    
        if (!callId || !pc.current || !user) {
          addLog(`Error: callId, pc, or user is missing. Aborting. user: ${!!user?.uid}, callId: ${!!callId}, pc: ${!!pc.current}`);
          return;
        }

        const peerConnection = pc.current;
    
        const callDoc = doc(db, 'calls', callId);
        const offerCandidates = collection(callDoc, 'offerCandidates');
        const answerCandidates = collection(callDoc, 'answerCandidates');
    
        peerConnection.onicecandidate = (event) => {
          if (event.candidate) {
            addLog('`onicecandidate` event fired. Sending candidate.');
            getDoc(callDoc).then((docSnap) => {
              const collectionRef = docSnap.exists() && docSnap.data()?.answer ? answerCandidates : offerCandidates;
              addDoc(collectionRef, event.candidate!.toJSON());
            });
          }
        };
    
        peerConnection.onconnectionstatechange = async () => {
          if (!peerConnection) return;
          const state = peerConnection.connectionState;
          addLog(`Connection state changed: ${state}`);
          if (state === 'connected') setCallStatus('connected');
          else if (state === 'disconnected' || state === 'closed' || state === 'failed') setCallStatus('disconnected');
        };
    
        addLog('5. Checking for existing call document...');
        const callSnapshot = await getDoc(callDoc);
    
        if (callSnapshot.exists() && callSnapshot.data()?.offer) {
          addLog('   - Call document with offer found. Joining as answerer.');
          if (peerConnection.signalingState === 'closed') {
              addLog('   - Peer connection closed. Aborting join.');
              return;
          }
          const { offer } = callSnapshot.data() as { offer: RTCSessionDescriptionInit };
          await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
          addLog('   - Remote description (offer) set.');
    
          if (peerConnection.signalingState === 'closed') return;
          const answerDescription = await peerConnection.createAnswer();
          if (peerConnection.signalingState === 'closed') return;
          await peerConnection.setLocalDescription(answerDescription);
          addLog('   - Local description (answer) created and set.');
    
          const answer = { type: answerDescription.type, sdp: answerDescription.sdp };
          addLog('   - Updating document with answer...');
          await updateDoc(callDoc, { answer });
          addLog('   - Answer sent.');
    
          onSnapshot(offerCandidates, (snapshot) => {
            snapshot.docChanges().forEach((change) => {
              if (change.type === 'added' && peerConnection.signalingState !== 'closed') {
                  addLog('   - Added offer ICE candidate.');
                  peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
              }
            });
          });
        } else { 
          addLog('   - No offer found. Cleaning up and creating a new offer.');
          const subcollections = ['offerCandidates', 'answerCandidates', 'emojis', 'sudokuGame'];
          for (const sub of subcollections) {
              const subCollectionRef = collection(callDoc, sub);
              const snapshot = await getDocs(subCollectionRef);
              snapshot.forEach(async (doc) => await deleteDoc(doc.ref));
          }
          addLog('   - Old subcollections cleared.');

          if (peerConnection.signalingState === 'closed') return;
          const offerDescription = await peerConnection.createOffer();
          if (peerConnection.signalingState === 'closed') return;
          await peerConnection.setLocalDescription(offerDescription);
          addLog('   - Local description (offer) created and set.');
    
          const offer = { sdp: offerDescription.sdp, type: offerDescription.type };
          addLog(`   - Setting new call document for user ${user.uid}...`);
          try {
            await setDoc(callDoc, { offer });
            addLog('   - New offer created successfully.');
          } catch (e: any) {
            addLog(`   - ERROR during setDoc: ${e.message}`);
            throw e;
          }
    
          onSnapshot(callDoc, (snapshot) => {
            const data = snapshot.data();
            if (peerConnection.signalingState !== 'closed' && !peerConnection.currentRemoteDescription && data?.answer) {
              addLog('   - Received answer. Setting remote description.');
              const answerDescription = new RTCSessionDescription(data.answer);
              peerConnection.setRemoteDescription(answerDescription);
            }
          });
    
          onSnapshot(answerCandidates, (snapshot) => {
            snapshot.docChanges().forEach((change) => {
              if (change.type === 'added' && peerConnection.signalingState !== 'closed') {
                addLog('   - Added answer ICE candidate.');
                peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data()));
              }
            });
          });
        }
      } catch (error: any) {
        addLog(`ERROR in setupCall: ${error.message}`);
        console.error('Error during call setup:', error);
      }
    },
    [callId, user, addLog]
  );

  const getCameraPermission = useCallback(
    async (deviceId?: string) => {
      addLog(`Requesting camera permission... (Device ID: ${deviceId || 'default'})`);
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
        setHasCameraPermission(true);
        setIsCameraOff(false);
        addLog('   - Camera and Mic permission GRANTED.');

        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = allDevices.filter((d) => d.kind === 'videoinput');
        setDevices(videoDevices);
        setActiveDeviceId(stream.getVideoTracks()[0]?.getSettings().deviceId);
        addLog(`   - Found ${videoDevices.length} video devices.`);

        await setupCall(stream);
      } catch (error) {
        addLog('   - Error accessing camera. Trying audio only.');
        console.warn('Error accessing camera, trying audio only:', error);
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
          });
          localStreamRef.current = audioStream;
          setHasCameraPermission(false);
          setIsCameraOff(true);
          addLog('   - Mic permission GRANTED. Camera is off.');

          if (localVideoRef.current) {
            localVideoRef.current.srcObject = null;
          }

          await setupCall(audioStream);
        } catch (audioError) {
          addLog('   - ERROR: Mic permission denied.');
          console.error('Error accessing microphone:', audioError);
          setHasCameraPermission(false);
        }
      }
    },
    [setupCall, addLog]
  );

  useEffect(() => {
    if (!user) return; // Wait for user object to be available

    getCameraPermission();

    const callDocRef = doc(db, 'calls', callId);
    const unsubscribe = onSnapshot(callDocRef, (docSnap) => {
        if (!docSnap.exists() && pc.current?.connectionState === 'connected') {
            addLog('Call document deleted by other user. Re-initializing call...');
            if (localStreamRef.current) {
                setupCall(localStreamRef.current);
            }
        }
    });

    const emojisCollectionRef = collection(callDocRef, 'emojis');
    const q = query(emojisCollectionRef, where('createdAt', '>', new Date()));
    const unsubscribeEmojis = onSnapshot(q, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
                const emojiData = change.doc.data();
                if (emojiData.senderId !== user?.uid) {
                    setFlyingEmojis((prev) => [...prev, { id: Date.now() + Math.random(), emoji: emojiData.emoji }]);
                }
            }
        });
    });

    return () => {
        unsubscribe();
        unsubscribeEmojis();
        localStreamRef.current?.getTracks().forEach((track) => track.stop());
        if (pc.current && pc.current.signalingState !== 'closed') {
            pc.current.close();
        }
    };
  }, [user, getCameraPermission, callId, db, addLog, setupCall]);

  const toggleMic = () => {
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !track.enabled;
      setIsMicMuted(!track.enabled);
    });
  };

  const toggleCamera = () => {
    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = !track.enabled;
      setIsCameraOff(!track.enabled);
    });
  };

  const handleSwitchCamera = () => {
    if (devices.length < 2) return;
    const currentIndex = devices.findIndex((d) => d.deviceId === activeDeviceId);
    const nextIndex = (currentIndex + 1) % devices.length;
    getCameraPermission(devices[nextIndex].deviceId);
  };

  const handleHangUp = async () => {
    addLog('Hang up initiated.');
    if (pc.current) {
      pc.current.close();
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());

    const callDoc = doc(db, 'calls', callId);
    try {
      addLog('   - Cleaning up subcollections...');
      const subcollections = ['offerCandidates', 'answerCandidates', 'emojis', 'sudokuGame'];
      for (const sub of subcollections) {
        const subCollectionRef = collection(callDoc, sub);
        const snapshot = await getDocs(subCollectionRef);
        snapshot.forEach(async (doc) => {
          addLog(`     - Deleting doc ${doc.id} from ${sub}`);
          await deleteDoc(doc.ref);
        });
      }
      addLog('   - Deleting main call document...');
      await deleteDoc(callDoc);
      addLog('   - Call document and subcollections deleted.');
    } catch (error: any) {
      addLog(`   - Error cleaning up call documents: ${error.message}`);
      console.error('Error cleaning up call documents:', error);
    }

    router.back();
  };

  const handleSendEmoji = async (emoji: string) => {
    if (!user || !callId) return;

    setFlyingEmojis((prev) => [
      ...prev,
      { id: Date.now() + Math.random(), emoji: emoji },
    ]);
    
    const emojisCollection = collection(doc(db, 'calls', callId), 'emojis');
    await addDoc(emojisCollection, {
      emoji,
      senderId: user.uid,
      createdAt: serverTimestamp(),
    });
  };

  const EMOJI_OPTIONS = ['❤️', '👍', '😂', '😮', '😢', '👏'];

  return (
    <div className="min-h-dvh flex flex-col bg-slate-900 text-white pb-safe-bottom">
      <div className="absolute inset-0 w-full h-full">
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          disablePictureInPicture
          className="w-full h-full object-cover"
        />

        {isGameActive && <SudokuGame callId={callId} onClose={() => setIsGameActive(false)} />}

        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {flyingEmojis.map((e) => (
            <span
              key={e.id}
              className="absolute text-4xl animate-float-up"
              style={{
                left: `${Math.random() * 80 + 10}%`,
                animationDuration: `${Math.random() * 2 + 3}s`,
              }}
              onAnimationEnd={() =>
                setFlyingEmojis((prev) => prev.filter((p) => p.id !== e.id))
              }
            >
              {e.emoji}
            </span>
          ))}
        </div>

        {callStatus !== 'connected' && !isGameActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <div className="text-center space-y-2">
              <Loader2 className="w-8 h-8 animate-spin mx-auto" />
              <p className="text-muted-foreground">
                {callStatus === 'connecting'
                  ? 'Connecting...'
                  : 'Waiting for other user to reconnect...'}
              </p>
            </div>
          </div>
        )}

        <div className="absolute top-4 right-4 w-32 h-48 md:w-48 md:h-64 rounded-lg overflow-hidden border-2 border-slate-700 bg-black">
          <video
            ref={localVideoRef}
            className="w-full h-full object-cover"
            autoPlay
            playsInline
            muted
            disablePictureInPicture
          />
          {devices.length > 1 && (
            <Button
              onClick={handleSwitchCamera}
              variant="outline"
              size="icon"
              className="absolute bottom-1 right-1 rounded-full h-8 w-8 bg-black/30 text-white border-none hover:bg-black/50"
            >
              <RefreshCcw className="h-4 w-4" />
              <span className="sr-only">Switch Camera</span>
            </Button>
          )}
        </div>
      </div>
      
      {/* Debug UI */}
      <div className="absolute top-4 left-4 bg-black/50 p-2 rounded-lg max-w-sm max-h-48 overflow-y-auto text-xs z-30">
          <h4 className="font-bold border-b mb-1 pb-1">Debug Log</h4>
          <pre className="whitespace-pre-wrap">
            {debugLog.join('\n')}
          </pre>
      </div>

      <div className="fixed bottom-0 left-0 right-0 py-4 px-6 bg-slate-900/80 backdrop-blur-sm flex justify-center items-center gap-2 sm:gap-4 flex-wrap">
        <Button
          onClick={toggleMic}
          variant="secondary"
          size="icon"
          className={cn(
            'rounded-full h-12 w-12 sm:h-14 sm:w-14',
            isMicMuted && 'bg-destructive'
          )}
        >
          {isMicMuted ? (
            <MicOff className="h-6 w-6" />
          ) : (
            <Mic className="h-6 w-6" />
          )}
        </Button>
        <Button
          onClick={toggleCamera}
          variant="secondary"
          size="icon"
          className={cn(
            'rounded-full h-12 w-12 sm:h-14 sm:w-14',
            isCameraOff && 'bg-destructive'
          )}
        >
          {isCameraOff ? (
            <VideoOff className="h-6 w-6" />
          ) : (
            <Video className="h-6 w-6" />
          )}
        </Button>
         <Button
            onClick={() => setIsGameActive(!isGameActive)}
            variant="secondary"
            size="icon"
            className={cn('rounded-full h-12 w-12 sm:h-14 sm:w-14', isGameActive && "bg-blue-600 hover:bg-blue-700")}
        >
            <Gamepad2 className="h-6 w-6" />
        </Button>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="secondary"
              size="icon"
              className="rounded-full h-12 w-12 sm:h-14 sm:w-14"
            >
              <Smile className="h-6 w-6" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-2 bg-slate-800 border-slate-700">
            <div className="flex gap-1">
              {EMOJI_OPTIONS.map((emoji) => (
                <Button
                  key={emoji}
                  variant="ghost"
                  size="icon"
                  onClick={() => handleSendEmoji(emoji)}
                  className="text-2xl"
                >
                  {emoji}
                </Button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
        <Button
          onClick={handleHangUp}
          variant="destructive"
          size="icon"
          className="rounded-full h-12 w-12 sm:h-14 sm:w-14"
        >
          <Phone className="h-6 w-6" />
        </Button>
      </div>

      <style jsx global>{`
        @keyframes float-up {
          from {
            bottom: -20%;
            opacity: 1;
            transform: translateX(-50%) scale(0.5);
          }
          to {
            bottom: 100%;
            opacity: 0;
            transform: translateX(-50%) scale(1.5);
          }
        }
        .animate-float-up {
          animation: float-up linear forwards;
          position: absolute;
          bottom: 0;
        }
        html,
        body,
        #__next {
          height: 100%;
        }
        .pb-safe-bottom {
          padding-bottom: env(safe-area-inset-bottom, 1rem);
        }
      `}</style>
    </div>
  );
}
