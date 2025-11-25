import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { ToneOption, HistoryItem, SmartAction, DiffChange, ConversionContext } from './types';
import { 
  rewriteTextStream, 
  smartOptimize, 
  analyzeText, 
  suggestNextActions, 
  compactText,
  transcribeImage,
  sanitizeText,
  translateText, // Novo Import
  simplifyTechnicalJargon // Novo Import
} from './services/geminiService';
import ToneSelector from './components/ToneSelector';
import HistoryCard from './components/HistoryCard';
import AudioRecorder from './components/AudioRecorder';
import ContextSelector from './components/ContextSelector';
import TranslationBar from './components/TranslationBar'; // Novo Import
import { diffWords } from 'diff';
import { 
  Loader2, Sparkles, History as HistoryIcon, Wand2, AlertCircle, 
  Check, Copy, Columns, Split, X, Scale, 
  Info, Mail, Calendar, CheckSquare, ArrowRight, Shrink,
  Image as ImageIcon, Volume2, Square, MessageCircle, Eraser, Quote,
  BrainCircuit // Ícone para Jargon Buster
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// --- Componentes Auxiliares ---

const Toast: React.FC<{ data: { message: string; type: 'success' | 'error' }; onClose: () => void }> = ({ data, onClose }) => (
  <motion.div 
    initial={{ opacity: 0, y: 50, scale: 0.95 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={{ opacity: 0, y: 20, scale: 0.95 }}
    className={`fixed bottom-6 right-6 z-[100] px-4 py-3 rounded-lg shadow-2xl border flex items-center gap-3 ${
      data.type === 'success' 
        ? 'bg-green-950/90 border-green-500/30 text-green-100' 
        : 'bg-red-950/90 border-red-500/30 text-red-100'
    } backdrop-blur-md`}
  >
    {data.type === 'success' ? <Check size={18} /> : <AlertCircle size={18} />}
    <span className="text-sm font-medium">{data.message}</span>
    <button onClick={onClose}><X size={14} /></button>
  </motion.div>
);

const ActionTooltip: React.FC<{ title: string; description: string; children: React.ReactNode }> = ({ title, description, children }) => {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <div className="relative flex flex-col" onMouseEnter={() => setIsVisible(true)} onMouseLeave={() => setIsVisible(false)}>
      {children}
      <AnimatePresence>
        {isVisible && (
          <motion.div
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 4 }} exit={{ opacity: 0 }}
            className="absolute top-full mt-2 w-64 p-3 bg-[#1f2023] border border-white/10 rounded-lg shadow-2xl z-50 left-1/2 -translate-x-1/2 pointer-events-none"
          >
            <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#1f2023] border-t border-l border-white/10 rotate-45"></div>
            <h4 className="text-xs font-bold text-gray-100 mb-1 flex items-center gap-1.5"><Info size={10} className="text-brand-accent" />{title}</h4>
            <p className="text-[11px] text-gray-400">{description}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// --- App Principal ---

const App: React.FC = () => {
  // --- Estados ---
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [smartActions, setSmartActions] = useState<SmartAction[]>([]);
  
  const [loadingOperation, setLoadingOperation] = useState<'convert' | 'smart' | 'analyze' | 'compact' | 'linkedin' | 'translate' | 'jargon' | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false); 
  const [isSanitizing, setIsSanitizing] = useState(false);
  
  const isLoading = loadingOperation !== null || isProcessingImage || isSanitizing;
  
  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [selectedTone, setSelectedTone] = useState<ToneOption>(ToneOption.PROFESSIONAL);
  
  // Estado de Contexto
  const [selectedContext, setSelectedContext] = useState<ConversionContext>(ConversionContext.GENERAL);
  
  // NOVO: Referência de Estilo
  const [showReference, setShowReference] = useState(false);
  const [referenceText, setReferenceText] = useState('');

  const [showDiff, setShowDiff] = useState(false);
  const [viewMode, setViewMode] = useState<'inline' | 'split'>('inline');
  const [lastSubmittedInput, setLastSubmittedInput] = useState('');
  const [lastOperationType, setLastOperationType] = useState<'rewrite' | 'smart' | 'analyze' | 'compact' | 'linkedin' | 'translate' | 'jargon'>('rewrite');
  const [isCopied, setIsCopied] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Estado de Speech
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Persistência
  const [toneIntensities, setToneIntensities] = useState<Record<string, number>>(() => {
    if (typeof window === 'undefined') return {};
    const saved = localStorage.getItem('toneIntensities');
    return saved ? JSON.parse(saved) : {};
  });

  const [history, setHistory] = useState<HistoryItem[]>(() => {
    if (typeof window === 'undefined') return [];
    const saved = localStorage.getItem('conversionHistory');
    return saved ? JSON.parse(saved) : [];
  });

  const resultRef = useRef<HTMLDivElement>(null);
  const currentIntensity = toneIntensities[selectedTone] || 3;

  // --- Effects ---
  useEffect(() => { localStorage.setItem('toneIntensities', JSON.stringify(toneIntensities)); }, [toneIntensities]);
  useEffect(() => { localStorage.setItem('conversionHistory', JSON.stringify(history)); }, [history]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); } }, [toast]);

  // Clean speech synthesis on unmount
  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
    };
  }, []);

  const showToast = useCallback((message: string, type: 'success' | 'error') => setToast({ message, type }), []);

  const handleDeleteHistory = (id: string) => {
    setHistory(prev => prev.filter(item => item.id !== id));
  };

  // --- Manipulação de Imagem ---
  const handleImageUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      showToast("Apenas arquivos JPEG ou PNG são permitidos.", "error");
      return;
    }

    const maxSize = 5 * 1024 * 1024; 
    if (file.size > maxSize) {
      showToast("O arquivo excede o limite de 5MB.", "error");
      return;
    }

    setIsProcessingImage(true);
    try {
      const text = await transcribeImage(file);
      if (text) {
        setInput(prev => prev ? `${prev}\n\n[Texto da Imagem]: ${text}` : text);
        showToast("Imagem processada com sucesso.", "success");
      }
    } catch (error: any) {
      showToast(error.message || "Erro ao ler a imagem. Tente novamente.", "error");
    } finally {
      setIsProcessingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = ''; 
    }
  };
  
  // --- Sanitização de Texto (Limpeza) ---
  const handleSanitize = async () => {
    if (!input.trim()) return showToast("Sem texto para limpar.", "error");
    
    setIsSanitizing(true);
    try {
      const cleanText = await sanitizeText(input);
      setInput(cleanText);
      showToast("Texto formatado e higienizado!", "success");
    } catch (error: any) {
      showToast("Erro ao limpar texto.", "error");
    } finally {
      setIsSanitizing(false);
    }
  };

  // --- Clear Input ---
  const handleClearInput = () => {
    setInput('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    setShowDiff(false);
    setSmartActions([]);
    setSelectedContext(ConversionContext.GENERAL);
    setReferenceText('');
    setShowReference(false);
  };

  // --- Lógica de Processamento (Texto) ---
  
  const handleStreamConvert = async () => {
    if (!input.trim()) return showToast("Insira algum texto ou anotação.", "error");
    
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();
    
    setLoadingOperation('convert');
    setShowDiff(false);
    setLastSubmittedInput(input);
    setLastOperationType('rewrite');
    setOutput('');
    setSmartActions([]);
    
    // Stop any speech
    window.speechSynthesis.cancel();
    setIsSpeaking(false);

    try {
      const finalText = await rewriteTextStream(
        input, 
        selectedContext, // Passa o contexto selecionado
        selectedTone, 
        currentIntensity,
        showReference ? referenceText : undefined, // Passa Referência de Estilo se visível
        (chunk) => setOutput(chunk),
        abortControllerRef.current.signal
      );

      // Label para o Histórico (Mostra Contexto se não for Geral)
      let historyLabel = selectedContext === ConversionContext.GENERAL 
         ? selectedTone 
         : `${selectedContext.toUpperCase()} (${selectedTone})`;
      
      if (showReference && referenceText) {
        historyLabel += " + Clone Style";
      }

      const newItem: HistoryItem = {
        id: Date.now().toString(),
        original: input,
        converted: finalText,
        label: historyLabel,
        settings: {
          tone: selectedTone,
          intensity: currentIntensity,
          context: selectedContext
        },
        timestamp: new Date(),
        modelUsed: 'gemini-2.5-flash'
      };
      setHistory(prev => [newItem, ...prev]);
      suggestNextActions(finalText).then(setSmartActions);

    } catch (error: any) {
      if (error.message !== "Aborted") {
        console.error(error);
        showToast(error.message || "Erro ao processar.", "error");
      }
    } finally {
      setLoadingOperation(null);
      abortControllerRef.current = null;
    }
  };

  // Função genérica para operações padrão
  const handleStandardOperation = async (
    type: 'smart' | 'analyze' | 'compact' | 'linkedin' | 'jargon',
    fn: () => Promise<{ text: string }>
  ) => {
    if (!input.trim()) return showToast("Insira algum texto.", "error");
    setLoadingOperation(type);
    setLastSubmittedInput(input);
    setLastOperationType(type);
    setSmartActions([]);
    
    try {
      const res = await fn();
      setOutput(res.text);
      
      let toneLabel = "Otimização Inteligente";
      if (type === 'analyze') toneLabel = "Análise Crítica";
      if (type === 'compact') toneLabel = "Compactação";
      if (type === 'linkedin') toneLabel = "Post LinkedIn";
      if (type === 'jargon') toneLabel = "Simplificação Técnica";

      setHistory(prev => [{
        id: Date.now().toString(),
        original: input,
        converted: res.text,
        label: toneLabel,
        settings: {},
        timestamp: new Date(),
        modelUsed: type === 'jargon' ? 'gemini-3-pro-preview' : 'gemini-2.5-flash'
      }, ...prev]);

      if (type !== 'linkedin') {
         suggestNextActions(res.text).then(setSmartActions);
      }

    } catch (e: any) {
      showToast(e.message || "Erro na operação.", "error");
    } finally {
      setLoadingOperation(null);
    }
  };

  // NOVO: Handle Translate
  const handleTranslate = async (targetLang: 'PT-BR' | 'EN-US' | 'ES') => {
    if (!input.trim()) return showToast("Insira algum texto para traduzir.", "error");
    setLoadingOperation('translate');
    setLastSubmittedInput(input);
    setLastOperationType('translate');
    setSmartActions([]);

    try {
        const res = await translateText(input, targetLang, selectedTone);
        setOutput(res.text);
        
        setHistory(prev => [{
            id: Date.now().toString(),
            original: input,
            converted: res.text,
            label: `Tradução > ${targetLang}`,
            settings: { tone: selectedTone },
            timestamp: new Date(),
            modelUsed: 'gemini-2.5-flash'
        }, ...prev]);

        suggestNextActions(res.text).then(setSmartActions);
    } catch (e: any) {
        showToast(e.message || "Erro na tradução.", "error");
    } finally {
        setLoadingOperation(null);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(output);
    setIsCopied(true);
    showToast("Copiado!", "success");
    setTimeout(() => setIsCopied(false), 2000);
  };

  // --- NOVO: Text-to-Speech ---
  const handleSpeak = () => {
    if (!output) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(output);
    utterance.lang = 'pt-BR';
    utterance.rate = 1.1; // Um pouco mais rápido para produtividade
    
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => {
      setIsSpeaking(false);
      showToast("Erro ao reproduzir áudio.", "error");
    };

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  // --- NOVO: WhatsApp Click-to-Chat ---
  const handleWhatsAppShare = () => {
    if (!output) return;
    const url = `https://wa.me/?text=${encodeURIComponent(output)}`;
    window.open(url, '_blank');
  };

  // --- Renderização Auxiliar ---
  const getActionIcon = (type: string) => {
    switch(type) {
      case 'email': return <Mail size={14} />;
      case 'calendar': return <Calendar size={14} />;
      case 'task': return <CheckSquare size={14} />;
      default: return <Sparkles size={14} />;
    }
  };

  const diffResult = useMemo(() => {
    if (showDiff && lastSubmittedInput && output && lastOperationType === 'rewrite') {
      return diffWords(lastSubmittedInput, output) as DiffChange[];
    }
    return null;
  }, [showDiff, lastSubmittedInput, output, lastOperationType]);

  return (
    <div className="min-h-screen bg-[#0e0e10] text-gray-100 pb-20 font-sans selection:bg-brand-accent/30">
      <AnimatePresence>{toast && <Toast data={toast} onClose={() => setToast(null)} />}</AnimatePresence>

      {/* Header Atualizado */}
      <header className="bg-[#131416]/80 backdrop-blur-xl sticky top-0 z-50 border-b border-white/5 h-16 flex items-center justify-between px-4 md:px-6">
        <div className="flex items-center gap-3">
           <img src="logo.jpg" alt="Logo" className="w-8 h-8 rounded-lg shadow-lg shadow-[rgba(249,115,22,0.3)] object-cover" />
           <h1 className="text-xl font-bold tracking-tight text-brand-accent">[Re.Digite]</h1>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 md:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Coluna Esquerda: Input */}
        <div className="lg:col-span-6 xl:col-span-5 space-y-5">
          <div className="bg-[#1a1b1e] rounded-2xl p-1 border border-white/5 shadow-xl">
            
            {/* Container do Input */}
            <div 
                className={`bg-[#111214] rounded-xl border transition-all duration-500 p-4 relative group overflow-hidden
                    ${isProcessingImage 
                        ? 'border-brand-accent/60 shadow-[0_0_20px_rgba(249,115,22,0.15)]' 
                        : 'border-white/5 focus-within:border-white/10'}
                `}
            >
               
               {/* Loading Overlay para Imagem */}
               <AnimatePresence>
                  {isProcessingImage && (
                    <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute inset-0 z-30 bg-[#111214]/80 backdrop-blur-sm flex flex-col items-center justify-center text-brand-accent"
                    >
                        <div className="relative mb-3">
                            <div className="absolute inset-0 bg-brand-accent blur-xl opacity-30 rounded-full animate-pulse" />
                            <Loader2 size={48} className="animate-spin relative z-10" />
                        </div>
                        <span className="text-xs font-bold uppercase tracking-widest text-white/90 animate-pulse">Processando Visual...</span>
                    </motion.div>
                  )}
               </AnimatePresence>

               {/* Toolbar de Entrada */}
               <div className="flex justify-between mb-4 relative z-20">
                 <div className="flex items-center gap-3">
                   <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-2">Entrada</label>
                   
                   {/* Botão de Upload de Imagem */}
                   <input 
                     type="file" 
                     ref={fileInputRef} 
                     className="hidden" 
                     accept="image/png, image/jpeg" 
                     onChange={handleFileChange} 
                   />
                   <button 
                     onClick={handleImageUploadClick}
                     disabled={isLoading}
                     className="p-1.5 hover:bg-white/5 rounded-md text-gray-400 hover:text-brand-accent transition-colors flex items-center gap-1.5 disabled:opacity-50"
                     title="Upload de Imagem (JPEG/PNG - Max 5MB)"
                   >
                     {isProcessingImage ? <Loader2 size={14} className="animate-spin text-brand-accent"/> : <ImageIcon size={14} />}
                   </button>
                   
                   {/* Botão Sanitizer (Limpeza de Texto) */}
                   <button
                      onClick={handleSanitize}
                      disabled={isLoading || !input}
                      className="p-1.5 hover:bg-white/5 rounded-md text-gray-400 hover:text-brand-accent transition-colors flex items-center gap-1.5 disabled:opacity-50"
                      title="Sanitizar Texto (Limpar PDF/Quebras de Linha)"
                   >
                      {isSanitizing ? <Loader2 size={14} className="animate-spin text-brand-accent"/> : <Eraser size={14} />}
                   </button>

                   {/* Clear Button */}
                   {input && (
                     <button
                        onClick={handleClearInput}
                        className="p-1.5 hover:bg-white/5 rounded-md text-gray-400 hover:text-red-400 transition-colors"
                        title="Limpar entrada"
                     >
                        <X size={14} />
                     </button>
                   )}
                 </div>

                 <AudioRecorder 
                   onTranscriptionComplete={(t) => setInput(p => (p ? p + ' ' + t : t))} 
                   onError={(msg) => showToast(msg, "error")}
                 />
               </div>

               {/* Seletor de Contexto */}
               <ContextSelector selectedContext={selectedContext} onSelect={setSelectedContext} disabled={isLoading} />

               {/* TextArea */}
               <textarea 
                 value={input} 
                 onChange={(e) => setInput(e.target.value)}
                 onKeyDown={(e) => {
                     if (e.ctrlKey && e.key === 'Enter') handleStreamConvert();
                 }}
                 placeholder={isProcessingImage ? "Analisando imagem..." : "Digite seus rascunhos, anotações ou textos aqui..."}
                 disabled={isProcessingImage}
                 className={`
                    w-full min-h-[150px] bg-[#1a1b1e] border border-white/10 rounded-lg p-3
                    resize-y focus:outline-none focus:border-brand-accent/50 focus:ring-1 focus:ring-brand-accent/20
                    text-gray-200 text-sm font-sans leading-relaxed
                    placeholder:text-gray-600 disabled:opacity-50 transition-all duration-300
                    custom-scrollbar
                    ${isProcessingImage ? 'opacity-30' : 'opacity-100'}
                 `}
                 style={{ minWidth: '100%' }} 
               />
               
               {/* Barra de Tradução (NOVO) */}
               <TranslationBar onTranslate={handleTranslate} disabled={isLoading || !input} />

               <div className="flex justify-between items-center pt-2 relative z-20 mt-1">
                 
                 {/* Toggle de Referência de Estilo */}
                 <button 
                   onClick={() => setShowReference(!showReference)}
                   className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors 
                     ${showReference ? 'text-brand-accent' : 'text-gray-500 hover:text-gray-300'}`}
                 >
                    <Quote size={12} className={showReference ? "fill-current" : ""} />
                    {showReference ? 'Ocultar Referência' : 'Adicionar Estilo (Clone)'}
                 </button>

                 <div className="text-[10px] text-gray-600 flex gap-3">
                    <span>{isProcessingImage && <span className="text-brand-accent flex items-center gap-1"><Sparkles size={10}/> Visual AI</span>}</span>
                    <span>{input.length} chars</span>
                 </div>
               </div>

               {/* Área de Input de Referência */}
               <AnimatePresence>
                 {showReference && (
                   <motion.div
                     initial={{ height: 0, opacity: 0, marginTop: 0 }}
                     animate={{ height: 'auto', opacity: 1, marginTop: 12 }}
                     exit={{ height: 0, opacity: 0, marginTop: 0 }}
                     className="overflow-hidden"
                   >
                     <div className="bg-[#1a1b1e] border border-brand-accent/30 rounded-lg p-3 shadow-inner">
                        <label className="text-[10px] font-bold text-brand-accent uppercase mb-2 block">
                           Texto de Exemplo (Para IA imitar)
                        </label>
                        <textarea
                          value={referenceText}
                          onChange={(e) => setReferenceText(e.target.value)}
                          placeholder="Cole aqui um email ou texto antigo seu. A IA analisará seu vocabulário e estrutura para imitar seu estilo..."
                          className="w-full h-20 bg-[#111214] border border-white/5 rounded text-xs text-gray-300 p-2 focus:outline-none focus:border-brand-accent/30 resize-none placeholder:text-gray-600"
                        />
                     </div>
                   </motion.div>
                 )}
               </AnimatePresence>

            </div>
          </div>

          <div className={isLoading ? 'opacity-50 pointer-events-none transition-opacity duration-300' : 'transition-opacity duration-300'}>
            <ToneSelector 
              selectedTone={selectedTone} onSelect={setSelectedTone} 
              intensity={currentIntensity} onIntensityChange={(v) => setToneIntensities(p => ({...p, [selectedTone]: v}))} 
            />
          </div>

          {/* Grid de Ações */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-3">
             {/* Streaming Principal */}
             <ActionTooltip title="Streaming" description={`Gera o conteúdo usando o contexto: ${selectedContext.toUpperCase()}`}>
               <button onClick={handleStreamConvert} disabled={isLoading || !input} className="w-full h-12 bg-brand-accent hover:bg-brand-accentHover text-white font-bold rounded-xl flex items-center justify-center gap-2 text-sm disabled:opacity-50 transition-all shadow-lg shadow-brand-accent/20 border-none col-span-1 sm:col-span-2 xl:col-span-3">
                 {loadingOperation === 'convert' ? <Loader2 className="animate-spin" /> : <>Processar <ArrowRight size={16}/></>}
               </button>
             </ActionTooltip>
             
             <ActionTooltip title="Smart" description="Polimento automático rápido (apenas correções).">
               <button onClick={() => handleStandardOperation('smart', () => smartOptimize(input))} disabled={isLoading || !input} className="w-full h-12 bg-[#1e1b2e] border border-indigo-500/20 text-indigo-300 font-bold rounded-xl hover:bg-indigo-500/10 flex items-center justify-center gap-2 text-sm disabled:opacity-50">
                 {loadingOperation === 'smart' ? <Loader2 className="animate-spin" /> : <><Sparkles size={16} /> Smart</>}
               </button>
             </ActionTooltip>

             <ActionTooltip title="Compactar" description="Resumo direto e objetivo sem perder contexto.">
               <button onClick={() => handleStandardOperation('compact', () => compactText(input))} disabled={isLoading || !input} className="w-full h-12 bg-[#1b2e2e] border border-teal-500/20 text-teal-300 font-bold rounded-xl hover:bg-teal-500/10 flex items-center justify-center gap-2 text-sm disabled:opacity-50">
                 {loadingOperation === 'compact' ? <Loader2 className="animate-spin" /> : <><Shrink size={16} /> Compactar</>}
               </button>
             </ActionTooltip>

             <ActionTooltip title="Análise" description="Diagnóstico estrutural e riscos.">
               <button onClick={() => handleStandardOperation('analyze', () => analyzeText(input))} disabled={isLoading || !input} className="w-full h-12 bg-[#2e1b1b] border border-amber-500/20 text-amber-300 font-bold rounded-xl hover:bg-amber-500/10 flex items-center justify-center gap-2 text-sm disabled:opacity-50">
                 {loadingOperation === 'analyze' ? <Loader2 className="animate-spin" /> : <><Scale size={16} /> Análise</>}
               </button>
             </ActionTooltip>
             
             {/* NOVO BOTÃO: Jargon Buster */}
             <ActionTooltip title="Explicar Técnico" description="Simplifica termos complexos para leigos (C-Level).">
               <button onClick={() => handleStandardOperation('jargon', () => simplifyTechnicalJargon(input))} disabled={isLoading || !input} className="w-full h-12 bg-[#2e1b2e] border border-purple-500/20 text-purple-300 font-bold rounded-xl hover:bg-purple-500/10 flex items-center justify-center gap-2 text-sm disabled:opacity-50 col-span-1 sm:col-span-2 xl:col-span-3">
                 {loadingOperation === 'jargon' ? <Loader2 className="animate-spin" /> : <><BrainCircuit size={16} /> Simplificar Técnico</>}
               </button>
             </ActionTooltip>
          </div>
        </div>

        {/* Coluna Direita: Output */}
        <div className="lg:col-span-6 xl:col-span-7 sticky top-24">
           <div ref={resultRef} className={`bg-[#1a1b1e] border border-gray-800 rounded-2xl overflow-hidden flex flex-col min-h-[500px] shadow-2xl ${isLoading ? 'ring-1 ring-brand-accent/30' : ''}`}>
             
             {/* Toolbar Output */}
             <div className="bg-[#18191b] px-4 py-3 border-b border-white/5 flex justify-between items-center">
                 <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${isLoading ? 'bg-brand-accent animate-pulse' : 'bg-green-500'}`} />
                    <span className="text-sm font-bold text-gray-200">Resultado</span>
                 </div>
                 
                 <div className="flex items-center gap-2">
                    {/* Botão Ouvir */}
                    {output && !isLoading && (
                       <button 
                         onClick={handleSpeak}
                         className={`p-1.5 rounded-lg transition-colors flex items-center gap-2 text-xs font-bold
                           ${isSpeaking ? 'bg-brand-accent text-white animate-pulse' : 'text-gray-400 hover:text-white hover:bg-gray-700'}`}
                         title={isSpeaking ? "Parar leitura" : "Ouvir texto"}
                       >
                         {isSpeaking ? <Square size={14} fill="currentColor"/> : <Volume2 size={16} />}
                         <span className="hidden sm:inline">{isSpeaking ? 'Parar' : 'Ouvir'}</span>
                       </button>
                    )}

                    {output && !isLoading && !['analyze', 'linkedin', 'translate', 'jargon'].includes(lastOperationType) && (
                      <div className="flex bg-[#111214] rounded-lg p-1 gap-1">
                          <button onClick={() => setShowDiff(!showDiff)} className={`p-1.5 rounded ${showDiff ? 'text-blue-400 bg-blue-500/10' : 'text-gray-500'}`}><Wand2 size={14} /></button>
                          {showDiff && (
                            <>
                              <button onClick={() => setViewMode('inline')} className={`p-1.5 rounded ${viewMode === 'inline' ? 'bg-gray-700 text-white' : 'text-gray-500'}`}><Split size={14} /></button>
                              <button onClick={() => setViewMode('split')} className={`p-1.5 rounded ${viewMode === 'split' ? 'bg-gray-700 text-white' : 'text-gray-500'}`}><Columns size={14} /></button>
                            </>
                          )}
                      </div>
                    )}
                 </div>
             </div>

             {/* Área de Texto */}
             <div className="p-6 flex-grow bg-[#111214] overflow-y-auto custom-scrollbar font-sans text-gray-200 leading-relaxed whitespace-pre-wrap">
                 {!output && !isLoading ? (
                   <div className="h-full flex flex-col items-center justify-center text-gray-600 opacity-50 gap-2">
                     <Sparkles size={32} strokeWidth={1} />
                     <p className="text-sm">O resultado aparecerá aqui em tempo real</p>
                   </div>
                 ) : (
                   <>
                     {showDiff && diffResult && viewMode === 'inline' ? (
                        diffResult.map((part, i) => (
                          <span key={i} className={part.added ? 'bg-green-500/20 text-green-100' : part.removed ? 'bg-red-500/20 text-red-300 line-through opacity-60' : ''}>{part.value}</span>
                        ))
                     ) : (
                       <span className="animate-in fade-in">{output}</span>
                     )}
                     {isLoading && loadingOperation === 'convert' && (
                       <span className="inline-block w-2 h-5 ml-1 bg-brand-accent align-middle animate-pulse"></span>
                     )}
                   </>
                 )}
             </div>

             {/* Smart Actions Area */}
             {!isLoading && smartActions.length > 0 && (
               <div className="bg-[#151618] px-6 py-3 border-t border-white/5">
                 <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-2 font-bold">Sugestões da IA</p>
                 <div className="flex flex-wrap gap-2">
                   {smartActions.map((action, idx) => (
                     <button key={idx} className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-accent/10 hover:bg-brand-accent/20 border border-brand-accent/20 text-brand-accent text-xs font-medium transition-all hover:scale-105">
                       {getActionIcon(action.type)}
                       {action.label}
                     </button>
                   ))}
                 </div>
               </div>
             )}

             {/* Footer Output */}
             <div className="px-4 py-3 bg-[#18191b] border-t border-white/5 flex justify-between items-center">
                 <span className="text-[10px] text-gray-500 font-mono hidden sm:inline">{output.length} caracteres</span>
                 
                 <div className="flex items-center gap-3">
                   {/* WhatsApp Button */}
                   <button 
                      onClick={handleWhatsAppShare} 
                      disabled={!output}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold uppercase transition-all bg-[#25D366]/10 text-[#25D366] hover:bg-[#25D366]/20 disabled:opacity-50 disabled:cursor-not-allowed"
                   >
                     <MessageCircle size={14}/> <span className="hidden sm:inline">WhatsApp</span>
                   </button>

                   <button onClick={handleCopy} disabled={!output} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all ${isCopied ? 'bg-green-500/10 text-green-400' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>
                     {isCopied ? <Check size={14}/> : <Copy size={14}/>} {isCopied ? 'Copiado' : 'Copiar'}
                   </button>
                 </div>
             </div>
           </div>
        </div>
      </main>

      {/* Histórico (Se houver) */}
      {history.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 md:px-6 mt-12 border-t border-white/5 pt-8 pb-20">
           <h2 className="text-lg font-bold text-gray-200 mb-6 flex items-center gap-2"><HistoryIcon size={18} className="text-brand-accent"/> Histórico Recente</h2>
           <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {history.map(item => (
                <HistoryCard 
                  key={item.id} 
                  item={item} 
                  onRestore={(i) => { setInput(i.original); setOutput(i.converted); window.scrollTo({top:0, behavior:'smooth'}); }} 
                  onDelete={handleDeleteHistory}
                />
              ))}
           </div>
        </div>
      )}
    </div>
  );
};

export default App;