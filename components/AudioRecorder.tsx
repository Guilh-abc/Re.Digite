import React, { useState, useRef, useEffect, useCallback } from 'react';
import { transcribeAudio } from '../services/geminiService';
import { Mic, Square, Trash2, Loader2, Pause, Play, CheckCircle2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface AudioRecorderProps {
  onTranscriptionComplete: (text: string) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
  minDurationSeconds?: number;
  maxDurationSeconds?: number;
}

const AudioRecorder: React.FC<AudioRecorderProps> = ({ 
  onTranscriptionComplete, 
  onError, 
  disabled,
  minDurationSeconds = 1,
  maxDurationSeconds = 600
}) => {
  // --- Estados ---
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [duration, setDuration] = useState(0);
  const [supportedMimeType, setSupportedMimeType] = useState<string>('');
  const [lastRecordingStats, setLastRecordingStats] = useState<{ duration: string; type: string } | null>(null);
  
  // Visualização e Marcador de Som
  const [audioPeaks, setAudioPeaks] = useState<number[]>(new Array(40).fill(0)); // Reduzido para caber melhor
  const [isSpeaking, setIsSpeaking] = useState(false);

  // --- Refs ---
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const startTimeRef = useRef<number>(0);

  // --- Inicialização ---
  useEffect(() => {
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'];
    const supported = types.find(type => MediaRecorder.isTypeSupported(type));
    if (supported) setSupportedMimeType(supported);
  }, []);

  // --- Utilitários ---
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // --- Visualizer Logic ---
  const setupVisualizer = useCallback((stream: MediaStream) => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') ctx.resume();

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128; // Menor para menos barras, mais performático
    analyser.smoothingTimeConstant = 0.5;

    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);

    analyserRef.current = analyser;
    sourceRef.current = source;

    const bufferLength = analyser.fftSize;
    const dataArray = new Uint8Array(bufferLength);
    
    const update = () => {
      if (!analyser) return;
      analyser.getByteTimeDomainData(dataArray);

      // RMS para detectar fala
      let sumSquares = 0;
      for (let i = 0; i < bufferLength; i++) {
        const value = (dataArray[i] - 128) / 128;
        sumSquares += value * value;
      }
      const rms = Math.sqrt(sumSquares / bufferLength);
      setIsSpeaking(rms > 0.03);

      // Peaks para UI
      const step = Math.ceil(bufferLength / 40);
      const newPeaks = [];
      for (let i = 0; i < 40; i++) {
        let max = 0;
        for (let j = 0; j < step; j++) {
            const index = i * step + j;
            if (index < bufferLength) {
                const v = Math.abs((dataArray[index] - 128) / 128);
                if (v > max) max = v;
            }
        }
        newPeaks.push(Math.min(100, Math.max(5, max * 100 * 2))); // Amplificado para visual
      }
      setAudioPeaks(newPeaks);
      animationFrameRef.current = requestAnimationFrame(update);
    };
    update();
  }, []);

  const cleanupAudioContext = useCallback(() => {
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    setAudioPeaks(new Array(40).fill(0));
    setIsSpeaking(false);
  }, []);

  // --- Controles ---
  const startRecording = async () => {
    setLastRecordingStats(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;

      const options = supportedMimeType ? { mimeType: supportedMimeType } : undefined;
      const mediaRecorder = new MediaRecorder(stream, options);
      
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = handleStopProcessing;
      mediaRecorder.start(500); 
      
      setupVisualizer(stream);
      setIsRecording(true);
      setIsPaused(false);
      startTimer();

    } catch (err) {
      if (onError) onError("Erro ao acessar microfone.");
    }
  };

  const togglePause = () => {
    if (!mediaRecorderRef.current || !isRecording) return;
    if (isPaused) {
      mediaRecorderRef.current.resume();
      audioContextRef.current?.resume();
      startTimer();
    } else {
      mediaRecorderRef.current.pause();
      audioContextRef.current?.suspend();
      stopTimer();
    }
    setIsPaused(!isPaused);
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current) mediaRecorderRef.current.stop();
    resetState();
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach(t => t.stop());
    }
  };

  const handleStopProcessing = async () => {
    stopTimer();
    cleanupAudioContext();
    setIsRecording(false);
    setIsPaused(false);

    const finalDuration = Math.floor((Date.now() - startTimeRef.current) / 1000);
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach(track => track.stop());
    }

    if (chunksRef.current.length === 0 || finalDuration < minDurationSeconds) {
      setDuration(0);
      return;
    }

    setIsProcessing(true);
    
    try {
      const blobOptions = supportedMimeType ? { type: supportedMimeType.split(';')[0] } : { type: 'audio/webm' };
      const blob = new Blob(chunksRef.current, blobOptions);
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      
      reader.onloadend = async () => {
        const base64data = reader.result as string;
        const base64Content = base64data.split(',')[1];
        let mimeType = base64data.substring(base64data.indexOf(':') + 1, base64data.indexOf(';'));
        
        try {
          const text = await transcribeAudio(base64Content, mimeType.split(';')[0]);
          onTranscriptionComplete(text);
          setLastRecordingStats({
            duration: formatTime(finalDuration),
            type: 'AUDIO'
          });
        } catch (apiError) {
          if (onError) onError("Erro na transcrição.");
        } finally {
          setIsProcessing(false);
          setDuration(0);
        }
      };
    } catch (e) {
      setIsProcessing(false);
    }
  };

  const startTimer = () => {
    startTimeRef.current = Date.now() - (duration * 1000);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      const now = Date.now();
      const elapsed = Math.floor((now - startTimeRef.current) / 1000);
      setDuration(elapsed);
      if (elapsed >= maxDurationSeconds) stopRecording();
    }, 200);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const resetState = () => {
    stopTimer();
    cleanupAudioContext();
    setIsRecording(false);
    setIsPaused(false);
    setIsProcessing(false);
    setDuration(0);
  };

  useEffect(() => () => { resetState(); }, []);

  const showOverlay = isRecording || isProcessing;

  return (
    <>
      {/* 
        1. BOTÃO "DITAR" (TRIGGER)
        Fica sempre no DOM para manter o layout estável.
        Quando o overlay está ativo, ele fica invisível (opacity-0) mas ocupa espaço se necessário, 
        ou podemos deixá-lo visível e o overlay cobre por cima (z-index maior).
        Neste caso, o overlay cobre o container pai, então este botão será coberto.
      */}
      <div className="flex items-center justify-end gap-3">
         {/* Resumo do Último Áudio (Feedback) */}
         <AnimatePresence>
            {lastRecordingStats && !showOverlay && (
            <motion.div
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="hidden sm:flex items-center gap-1.5 text-[10px] font-medium text-gray-500 bg-white/5 px-2 py-1 rounded-lg border border-white/5 select-none"
            >
                <CheckCircle2 size={12} className="text-green-500" />
                <span>{lastRecordingStats.duration}</span>
            </motion.div>
            )}
        </AnimatePresence>

        <button
            type="button"
            disabled={disabled || showOverlay}
            onClick={startRecording}
            className={`
                group flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide
                transition-all duration-300 border border-transparent
                ${disabled 
                    ? 'opacity-50 cursor-not-allowed text-gray-500' 
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }
            `}
            title="Iniciar Ditado"
        >
            <Mic size={14} className={disabled ? '' : 'group-hover:text-brand-accent'} />
            <span className="hidden sm:inline">Ditar</span>
        </button>
      </div>

      {/* 
        2. OVERLAY TOOLBAR (RECORDING STATE)
        Este elemento é renderizado fora do fluxo normal dos botões, 
        usando absolute inset-0 para cobrir todo o toolbar pai.
      */}
      <AnimatePresence>
        {showOverlay && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 2 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 2 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="absolute inset-0 z-50 bg-[#111214] border border-brand-accent/30 rounded-xl flex items-center justify-between px-2 sm:px-4 shadow-2xl shadow-black/50 overflow-hidden"
          >
            {isProcessing ? (
                // --- ESTADO DE PROCESSAMENTO ---
                <div className="w-full flex items-center justify-center gap-3 animate-pulse">
                    <Loader2 size={18} className="text-brand-accent animate-spin" />
                    <span className="text-sm font-bold text-gray-200">Transcrevendo áudio...</span>
                </div>
            ) : (
                // --- ESTADO DE GRAVAÇÃO (GRID DE 3 PARTES) ---
                <>
                    {/* ESQUERDA: Visualizer */}
                    <div className="flex-1 flex items-center gap-3 overflow-hidden">
                        <div className={`w-2 h-2 rounded-full ${isSpeaking ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]' : 'bg-gray-600'} transition-all duration-150`} />
                        <div className="flex items-center gap-[1px] h-6 flex-grow max-w-[150px] opacity-80">
                            {audioPeaks.map((peak, i) => (
                                <motion.div
                                    key={i}
                                    className={`w-0.5 rounded-full ${isSpeaking ? 'bg-brand-accent' : 'bg-gray-700'}`}
                                    initial={{ height: '10%' }}
                                    animate={{ height: `${Math.max(10, peak)}%` }}
                                    transition={{ type: "tween", duration: 0.05 }}
                                />
                            ))}
                        </div>
                    </div>

                    {/* CENTRO: Timer */}
                    <div className="flex-shrink-0 px-4">
                        <div className={`text-base font-mono font-bold tracking-wider ${isPaused ? 'text-yellow-500' : 'text-gray-100'}`}>
                            {formatTime(duration)}
                        </div>
                    </div>

                    {/* DIREITA: Controles */}
                    <div className="flex-1 flex items-center justify-end gap-2 sm:gap-3">
                        {/* Botão Cancelar */}
                        <button 
                            onClick={cancelRecording}
                            className="p-2 text-gray-500 hover:text-red-400 hover:bg-red-500/10 rounded-full transition-colors"
                            title="Descartar gravação"
                        >
                            <Trash2 size={18} />
                        </button>

                        {/* Botão Pause/Resume */}
                        <button 
                            onClick={togglePause}
                            className={`
                                p-2 rounded-full border transition-all
                                ${isPaused 
                                    ? 'border-yellow-500/50 text-yellow-500 hover:bg-yellow-500/10' 
                                    : 'border-gray-600 text-gray-300 hover:border-white hover:text-white'
                                }
                            `}
                            title={isPaused ? "Retomar" : "Pausar"}
                        >
                            {isPaused ? <Play size={16} fill="currentColor" /> : <Pause size={16} fill="currentColor" />}
                        </button>

                        {/* Botão Concluir */}
                        <button 
                            onClick={stopRecording}
                            disabled={duration < minDurationSeconds}
                            className={`
                                flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wide
                                transition-all shadow-lg
                                ${duration < minDurationSeconds 
                                    ? 'bg-gray-800 text-gray-500 cursor-not-allowed' 
                                    : 'bg-brand-accent text-black hover:bg-brand-accentHover hover:shadow-brand-accent/20 hover:scale-105'
                                }
                            `}
                        >
                            <Square size={10} fill="currentColor" />
                            <span className="hidden sm:inline">Concluir</span>
                        </button>
                    </div>
                </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default AudioRecorder;