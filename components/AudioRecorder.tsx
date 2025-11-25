import React, { useState, useRef, useEffect, useCallback } from 'react';
import { transcribeAudio } from '../services/geminiService';
import { Mic, Square, Trash2, Loader2, Pause, Play, CheckCircle2 } from 'lucide-react';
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
  const [audioPeaks, setAudioPeaks] = useState<number[]>(new Array(60).fill(0));
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [silenceDetectedAlert, setSilenceDetectedAlert] = useState(false);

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

  // --- Inicialização: Detectar MIME Type suportado ---
  useEffect(() => {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/aac',
      'audio/ogg'
    ];
    const supported = types.find(type => MediaRecorder.isTypeSupported(type));
    if (supported) {
      setSupportedMimeType(supported);
    } else {
      console.warn("Nenhum formato de áudio padrão suportado detectado. Tentando default.");
    }
  }, []);

  // --- Utilitários ---
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // --- Visualizer & Sound Marker Logic ---
  const setupVisualizer = useCallback((stream: MediaStream) => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') ctx.resume();

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.5;

    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);

    analyserRef.current = analyser;
    sourceRef.current = source;

    const bufferLength = analyser.fftSize;
    const dataArray = new Uint8Array(bufferLength);
    
    let lastPeaks: number[] = new Array(60).fill(0);

    const update = () => {
      if (!analyser) return;
      
      analyser.getByteTimeDomainData(dataArray);

      // 1. Cálculo do Marcador de Som (RMS)
      let sumSquares = 0;
      for (let i = 0; i < bufferLength; i++) {
        const value = (dataArray[i] - 128) / 128;
        sumSquares += value * value;
      }
      const rms = Math.sqrt(sumSquares / bufferLength);
      
      const speakingThreshold = 0.04;
      setIsSpeaking(rms > speakingThreshold);

      // 2. Cálculo para Waveform
      const step = Math.floor(bufferLength / 60);
      const newPeaks = [];
      for (let i = 0; i < 60; i++) {
        let maxPeak = 0;
        for (let j = 0; j < step; j++) {
          const value = Math.abs((dataArray[i * step + j] - 128) / 128);
          if (value > maxPeak) maxPeak = value;
        }
        newPeaks.push(Math.max(0, maxPeak * 100));
      }

      lastPeaks = newPeaks.map((peak, i) => (lastPeaks[i] * 0.7 + peak * 0.3));
      setAudioPeaks(lastPeaks);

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
    setAudioPeaks(new Array(60).fill(0));
    setIsSpeaking(false);
    setSilenceDetectedAlert(false);
  }, []);

  // --- Controles de Gravação ---
  const startRecording = async () => {
    setLastRecordingStats(null); // Limpa resumo anterior

    if (!supportedMimeType && !MediaRecorder.isTypeSupported('audio/webm')) {
      if (onError) onError("Seu navegador não suporta gravação de áudio.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;

      // Usa o tipo suportado ou fallback vazio para default do navegador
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
      console.error("Microphone access error:", err);
      if (onError) onError("Não foi possível acessar o microfone. Verifique as permissões.");
    }
  };

  const togglePause = () => {
    if (!mediaRecorderRef.current || !isRecording) return;

    if (isPaused) {
      mediaRecorderRef.current.resume();
      audioContextRef.current?.resume();
      startTimer(); // Resume timer logic
      setSilenceDetectedAlert(false);
    } else {
      mediaRecorderRef.current.pause();
      audioContextRef.current?.suspend();
      stopTimer(); // Pause timer logic
    }
    setIsPaused(!isPaused);
  };

  const stopRecording = () => {
    // Validação baseada no tempo real decorrido
    const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
    
    if (elapsed < minDurationSeconds) {
      if (onError) onError(`A gravação deve ter no mínimo ${minDurationSeconds} segundo(s).`);
      cancelRecording(); // Cancela se for muito curto
      return;
    }
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current) {
      chunksRef.current = []; 
      mediaRecorderRef.current.stop();
    }
    resetState();
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach(t => t.stop());
      audioStreamRef.current = null;
    }
  };

  const handleStopProcessing = async () => {
    stopTimer();
    cleanupAudioContext();
    setIsRecording(false);
    setIsPaused(false);

    // Captura a duração final antes de resetar
    const finalDuration = Math.floor((Date.now() - startTimeRef.current) / 1000);

    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach(track => track.stop());
      audioStreamRef.current = null;
    }

    if (chunksRef.current.length === 0 || finalDuration < minDurationSeconds) {
      setDuration(0);
      return;
    }

    setIsProcessing(true);
    
    try {
      // CRÍTICO: Criar o blob com o MESMO mimeType usado na gravação
      // Removendo parâmetros de codecs para compatibilidade com o Blob constructor se necessário, 
      // mas geralmente passar o mimeType completo é ok. O importante é o que vai pra API.
      const blobOptions = supportedMimeType ? { type: supportedMimeType.split(';')[0] } : { type: 'audio/webm' };
      const blob = new Blob(chunksRef.current, blobOptions);
      
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      
      reader.onloadend = async () => {
        const base64data = reader.result as string;
        // Extrair apenas o conteúdo base64
        const base64Content = base64data.split(',')[1];
        
        // Tenta detectar o mimeType real do header do DataURL, ou usa o supported
        let realMimeType = base64data.substring(base64data.indexOf(':') + 1, base64data.indexOf(';'));
        
        // Sanitização: A API do Gemini as vezes rejeita codecs no mimeType
        // Ex: "audio/webm;codecs=opus" -> "audio/webm"
        const cleanMimeType = realMimeType.split(';')[0];

        try {
          const text = await transcribeAudio(base64Content, cleanMimeType);
          onTranscriptionComplete(text);
          
          // Atualiza o resumo da gravação
          setLastRecordingStats({
            duration: formatTime(finalDuration),
            type: cleanMimeType.replace('audio/', '')
          });

        } catch (apiError) {
          console.error(apiError);
          if (onError) onError("Erro ao transcrever áudio. Tente novamente.");
        } finally {
          setIsProcessing(false);
          setDuration(0);
        }
      };
    } catch (e) {
      console.error(e);
      setIsProcessing(false);
      if (onError) onError("Erro ao processar arquivo de áudio.");
    }
  };

  // --- Timer Logic ---
  const startTimer = () => {
    startTimeRef.current = Date.now() - (duration * 1000); // Ajusta start time se foi pausado
    if (timerRef.current) clearInterval(timerRef.current);
    
    timerRef.current = window.setInterval(() => {
      const now = Date.now();
      const elapsed = Math.floor((now - startTimeRef.current) / 1000);
      
      setDuration(elapsed);

      if (elapsed >= maxDurationSeconds) {
        stopRecording(); 
        if (onError) onError(`Gravação parada: limite de ${formatTime(maxDurationSeconds)} atingido.`);
      }
    }, 200); // Update mais frequente para UI, mas duration é em segundos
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

  useEffect(() => {
    if (isRecording && !isPaused && !isSpeaking) {
      const timeout = setTimeout(() => {
        setSilenceDetectedAlert(true);
      }, 3000); 
      return () => clearTimeout(timeout);
    } else {
      setSilenceDetectedAlert(false);
    }
  }, [isRecording, isPaused, isSpeaking]);

  useEffect(() => {
    return () => {
      resetState();
      if (audioContextRef.current) audioContextRef.current.close();
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, [cleanupAudioContext]);

  const isBelowMinDuration = isRecording && !isPaused && duration < minDurationSeconds;
  const isAboveMaxDuration = isRecording && !isPaused && duration >= maxDurationSeconds;

  return (
    <div className="relative flex items-center justify-end gap-3">
      
      {/* Resumo do Último Áudio */}
      <AnimatePresence>
        {lastRecordingStats && !isRecording && !isProcessing && (
          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            className="hidden sm:flex items-center gap-1.5 text-[10px] font-medium text-gray-500 bg-white/5 px-2 py-1 rounded-lg border border-white/5 select-none"
          >
            <CheckCircle2 size={12} className="text-green-500" />
            <span>{lastRecordingStats.duration}</span>
            <span className="text-gray-600">•</span>
            <span className="uppercase">{lastRecordingStats.type}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait" initial={false}>
        {!isRecording && !isProcessing ? (
          <motion.button
            key="start-btn"
            initial={{ opacity: 0, scale: 0.8, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 10 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
            type="button"
            disabled={disabled}
            onClick={startRecording}
            className={`
               group flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold uppercase tracking-wide
               bg-gradient-to-br from-[#1a1b1e] to-[#25262b] border border-white/5 
               shadow-lg transition-all duration-300 relative overflow-hidden
               ${disabled 
                 ? 'opacity-50 cursor-not-allowed text-gray-500' 
                 : 'text-gray-300 hover:text-white hover:border-brand-accent/50 hover:shadow-brand-accent/20'
               }
            `}
            title="Iniciar Ditado de Áudio"
          >
            {!disabled && (
              <motion.span 
                className="absolute inset-0 bg-brand-accent/10 rounded-xl"
                initial={{ scale: 0, opacity: 0 }}
                whileHover={{ scale: 1, opacity: 1, transition: { duration: 0.5, ease: "easeOut" } }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                style={{ originX: 0.5, originY: 0.5 }}
              />
            )}
            <Mic size={18} className={`relative z-10 transition-transform duration-300 ${disabled ? 'text-gray-500' : 'group-hover:scale-110 group-hover:text-brand-accent'}`} />
            <span className="relative z-10">Ditar</span>
          </motion.button>
        ) : (
          <motion.div
            key="controls"
            initial={{ width: 0, opacity: 0, scale: 0.8 }}
            animate={{ width: 'auto', opacity: 1, scale: 1 }}
            exit={{ width: 0, opacity: 0, scale: 0.8 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
            className={`
                flex items-center gap-4 border rounded-xl p-2 pl-4 shadow-2xl overflow-hidden min-w-[320px]
                bg-gradient-to-r from-[#111214] to-[#1a1b1e]
                ${isSpeaking ? 'border-brand-accent/40 shadow-brand-accent/20' : 'border-white/10'}
                transition-all duration-500 ease-out
                ${isBelowMinDuration ? 'border-red-500/50 shadow-red-500/20' : ''}
                ${isAboveMaxDuration ? 'border-red-500/50 shadow-red-500/20' : ''}
            `}
          >
            {isProcessing ? (
               <div className="flex items-center gap-3 pr-2 py-1">
                  <motion.div
                    initial={{ rotate: 0 }}
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  >
                    <Loader2 size={20} className="text-brand-accent" />
                  </motion.div>
                  <div className="flex flex-col">
                    <span className="text-sm font-bold text-gray-200">Processando Áudio...</span>
                    <span className="text-xs text-gray-500">Transcrevendo com a IA</span>
                  </div>
               </div>
            ) : (
               <>
                 <div className="flex items-center gap-3">
                    <motion.div
                        className={`w-2.5 h-2.5 rounded-full`}
                        animate={{ 
                            backgroundColor: silenceDetectedAlert ? 'rgb(239, 68, 68)' : isSpeaking ? 'rgb(34, 197, 94)' : 'rgb(107, 114, 128)', 
                            boxShadow: silenceDetectedAlert ? '0 0 10px rgb(239, 68, 68, 0.6)' : isSpeaking ? '0 0 10px rgb(34, 197, 94, 0.6)' : 'none',
                            scale: silenceDetectedAlert ? [1, 1.2, 1] : isSpeaking ? [1, 1.1, 1] : 1
                        }}
                        transition={{ duration: silenceDetectedAlert ? 0.8 : isSpeaking ? 0.3 : 0.5, repeat: silenceDetectedAlert ? Infinity : 0, ease: "easeOut" }}
                    />
                    
                    <div className="flex items-center justify-between gap-[1px] h-6 w-24 overflow-hidden">
                       {audioPeaks.map((peak, i) => (
                           <motion.div
                               key={i}
                               className={`w-0.5 rounded-full ${isSpeaking ? 'bg-brand-accent' : 'bg-gray-700'}`}
                               initial={{ height: '0%' }}
                               animate={{ height: `${Math.min(100, peak * 0.8 + 10)}%` }}
                               transition={{ type: "tween", duration: 0.1, ease: "linear" }}
                           />
                       ))}
                    </div>
                 </div>

                 <div className={`text-sm font-mono font-medium min-w-[50px] text-center
                     ${isAboveMaxDuration || isBelowMinDuration ? 'text-red-400' : 'text-gray-300'}`}>
                    {formatTime(duration)}
                 </div>

                 <div className="h-6 w-px bg-white/10" />

                 <div className="flex items-center gap-2 ml-auto">
                    <button
                        onClick={togglePause}
                        className="p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-full transition-colors relative group"
                        title={isPaused ? "Retomar" : "Pausar"}
                    >
                        {isPaused ? <Play size={18} fill="currentColor" /> : <Pause size={18} fill="currentColor" />}
                    </button>

                    <button
                        onClick={cancelRecording}
                        className="p-2 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded-full transition-colors"
                        title="Descartar"
                    >
                        <Trash2 size={18} />
                    </button>
                    
                    <motion.button
                        onClick={stopRecording}
                        disabled={isBelowMinDuration || isProcessing}
                        className={`p-2 px-4 ml-2 rounded-full text-sm font-bold flex items-center gap-2 relative overflow-hidden group
                            ${isBelowMinDuration || isProcessing 
                                ? 'bg-gray-700 text-gray-400 cursor-not-allowed' 
                                : 'bg-gradient-to-br from-brand-accent to-orange-500 text-black shadow-lg hover:shadow-brand-accent/30 hover:scale-105 transition-all duration-300'}
                        `}
                        title={isBelowMinDuration ? `Mínimo ${minDurationSeconds}s` : "Finalizar"}
                    >
                        <Square size={12} fill="currentColor" className="relative z-10" />
                        <span className="relative z-10">Concluir</span>
                        {!isBelowMinDuration && !isProcessing && (
                            <motion.span 
                                className="absolute inset-0 bg-white/30 rounded-full"
                                initial={{ scale: 0, opacity: 0 }}
                                whileHover={{ scale: 1.5, opacity: 1, transition: { duration: 0.8, ease: "easeOut" } }}
                                transition={{ duration: 0.8, ease: "easeOut" }}
                                style={{ originX: 0.5, originY: 0.5 }}
                            />
                        )}
                    </motion.button>
                 </div>
               </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AudioRecorder;