import React, { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { ToneOption } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Briefcase, Heart, Zap, 
  Scale, UserCheck, Sparkles, Info, Check,
  BookOpen, Shield, Coffee, Flame
} from 'lucide-react';

// --- MELHORIA 1: Tipagem Estrita e Constantes Externas ---
// Garante que se você adicionar um tom no Enum, o TypeScript avisa que falta descrição aqui.
const TONE_METADATA: Record<ToneOption, { icon: any, desc: string, example: string }> = {
  [ToneOption.PROFESSIONAL]: { 
    icon: Briefcase, 
    desc: "Ideal para clientes, executivos e situações corporativas.", 
    example: "De: 'Tá pronto.' → Para: 'O projeto foi concluído conforme o cronograma.'" 
  },
  [ToneOption.FORMAL]: {
    icon: Shield,
    desc: "Protocolar, cerimonioso e distante.",
    example: "De: 'E aí?' → Para: 'Prezado(a), cumprimento-o(a).'"
  },
  [ToneOption.DIPLOMATIC]: { 
    icon: Scale, 
    desc: "Extremamente cortês, ideal para situações delicadas.", 
    example: "De: 'Manda o arquivo.' → Para: 'Poderia, por gentileza, enviar o arquivo?'" 
  },
  [ToneOption.ACCESSIBLE]: { 
    icon: UserCheck, 
    desc: "Linguagem simples e inclusiva para qualquer público.", 
    example: "De: 'Sinergias.' → Para: 'Equipes trabalhando juntas.'" 
  },
  [ToneOption.EASY_TO_READ]: {
    icon: BookOpen,
    desc: "Frases curtas, ordem direta e vocabulário simples (Nível 5ª série).",
    example: "De: 'Consoante o exposto...' → Para: 'Como mostramos...'"
  },
  [ToneOption.EMPATHETIC]: {
    icon: Heart,
    desc: "Acolhedor e compreensivo.",
    example: "De: 'Erro seu.' → Para: 'Entendo que houve um contratempo.'"
  },
  [ToneOption.DIRECT]: { 
    icon: Zap, 
    desc: "Sem rodeios. Vai direto ao ponto. Economiza tempo.", 
    example: "De: 'Eu queria ver se...' → Para: 'Preciso da aprovação até as 14h.'" 
  },
  [ToneOption.ENTHUSIASTIC]: {
    icon: Flame,
    desc: "Energético, persuasivo e vendedor.",
    example: "De: 'É bom.' → Para: 'É absolutamente incrível!'"
  },
  [ToneOption.WITTY]: {
    icon: Sparkles,
    desc: "Sagaz e espirituoso (substituto útil para sarcasmo).",
    example: "De: 'Errou.' → Para: 'Uma abordagem criativa para o fracasso.'"
  },
  [ToneOption.STORYTELLER]: {
    icon: Coffee,
    desc: "Narrativo, envolve o leitor com storytelling.",
    example: "Dados brutos → Uma história envolvente sobre os números."
  }
};

const INTENSITY_GUIDE: Record<number, { label: string, desc: string }> = {
  1: { label: "Sutil", desc: "Correções gramaticais e pontuação. Mantém suas palavras exatas." },
  2: { label: "Leve", desc: "Melhora a fluidez e remove redundâncias óbvias." },
  3: { label: "Equilibrado", desc: "O ponto ideal. Ajusta o tom sem perder a essência." },
  4: { label: "Forte", desc: "Reestrutura frases complexas e altera vocabulário." },
  5: { label: "Intenso", desc: "Reescrita total focada apenas na intenção da mensagem." },
};

// --- MELHORIA 2: Hook Reutilizável (pode mover para hooks/useOnClickOutside.ts) ---
function useOnClickOutside(ref: React.RefObject<HTMLElement>, handler: (event: MouseEvent | TouchEvent) => void) {
  useEffect(() => {
    const listener = (event: MouseEvent | TouchEvent) => {
      if (!ref.current || ref.current.contains(event.target as Node)) return;
      handler(event);
    };
    document.addEventListener("mousedown", listener);
    document.addEventListener("touchstart", listener);
    return () => {
      document.removeEventListener("mousedown", listener);
      document.removeEventListener("touchstart", listener);
    };
  }, [ref, handler]);
}

interface ToneSelectorProps {
  selectedTone: ToneOption;
  onSelect: (tone: ToneOption) => void;
  intensity: number;
  onIntensityChange: (intensity: number) => void;
  disabled?: boolean;
}

const ToneSelector: React.FC<ToneSelectorProps> = ({ 
  selectedTone, 
  onSelect, 
  intensity, 
  onIntensityChange, 
  disabled 
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [hoveredTone, setHoveredTone] = useState<ToneOption | null>(null);
  const [hoveredIntensity, setHoveredIntensity] = useState<number | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  
  // Uso do Hook
  useOnClickOutside(dropdownRef, () => setIsOpen(false));

  const options = Object.values(ToneOption);
  // Adicionado fallback para evitar crash se o tom não tiver metadata
  const activeToneInfo = TONE_METADATA[hoveredTone || selectedTone] || TONE_METADATA[ToneOption.PROFESSIONAL];
  const activeIntensityInfo = INTENSITY_GUIDE[hoveredIntensity || intensity] || INTENSITY_GUIDE[3];
  const SelectedIcon = (TONE_METADATA[selectedTone] || TONE_METADATA[ToneOption.PROFESSIONAL]).icon;

  // --- MELHORIA 3: Navegação por Teclado ---
  const handleKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setIsOpen(!isOpen);
    } else if (isOpen) {
      const currentIndex = options.indexOf(selectedTone);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIndex = (currentIndex + 1) % options.length;
        onSelect(options[nextIndex]);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIndex = (currentIndex - 1 + options.length) % options.length;
        onSelect(options[prevIndex]);
      } else if (e.key === 'Escape') {
        setIsOpen(false);
      }
    }
  };

  return (
    <div className="space-y-6">
        
        {/* --- SELETOR DE TOM --- */}
        <div className="relative" ref={dropdownRef}>
            <label className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase mb-2 tracking-wider">
                <Briefcase size={12} className="text-brand-accent" /> Tom da Mensagem
            </label>
            
            <button
                type="button"
                disabled={disabled}
                onClick={() => setIsOpen(!isOpen)}
                onKeyDown={handleKeyDown}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                className={`
                w-full flex items-center justify-between px-4 py-3.5 rounded-xl text-left border transition-all duration-200 outline-none focus:ring-2 focus:ring-brand-accent/50
                ${isOpen 
                    ? 'border-brand-accent bg-[#1a1b1e]' 
                    : 'border-white/10 bg-[#1a1b1e] hover:border-white/20 hover:bg-[#25262b]'
                }
                text-gray-100 font-medium shadow-sm group
                `}
            >
                <div className="flex items-center gap-3">
                    <div className={`p-1.5 rounded-md ${isOpen ? 'bg-brand-accent text-black' : 'bg-white/5 text-gray-400 group-hover:text-white'} transition-colors`}>
                        <SelectedIcon size={18} />
                    </div>
                    <span className="truncate text-sm">{selectedTone}</span>
                </div>
                <svg className={`w-4 h-4 transition-transform duration-300 text-gray-500 ${isOpen ? 'rotate-180 text-brand-accent' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
            </button>

            {/* Dropdown Menu */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div 
                        initial={{ opacity: 0, y: -8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.98 }}
                        transition={{ duration: 0.15 }}
                        className="absolute z-50 w-full mt-2 max-h-[320px] overflow-y-auto rounded-xl border border-white/10 bg-[#1a1b1e] shadow-2xl shadow-black/50 custom-scrollbar p-1.5"
                        role="listbox"
                    >
                    {options.map((tone) => {
                        const Meta = TONE_METADATA[tone] || TONE_METADATA[ToneOption.PROFESSIONAL];
                        const Icon = Meta.icon;
                        const isSelected = selectedTone === tone;
                        return (
                            <button
                                key={tone}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                    onSelect(tone);
                                    setIsOpen(false);
                                    setHoveredTone(null);
                                }}
                                onMouseEnter={() => setHoveredTone(tone)}
                                onMouseLeave={() => setHoveredTone(null)}
                                className={`
                                    w-full flex items-center justify-between px-3 py-3 rounded-lg transition-all duration-200 mb-1 last:mb-0 group outline-none focus:bg-white/5
                                    ${isSelected 
                                    ? 'bg-brand-accent text-black font-bold' 
                                    : 'text-gray-400 hover:bg-white/5 hover:text-gray-100'
                                    }
                                `}
                            >
                                <div className="flex items-center gap-3">
                                    <Icon size={16} className={isSelected ? 'text-black' : 'text-gray-500 group-hover:text-brand-accent'} />
                                    <span className="text-sm">{tone}</span>
                                </div>
                                {isSelected && <Check size={14} />}
                            </button>
                        );
                    })}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>

        {/* --- SELETOR DE INTENSIDADE --- */}
        <div>
             <div className="flex justify-between items-end mb-3">
                <label className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <Scale size={12} className="text-brand-accent" /> Nível de Alteração
                </label>
                <AnimatePresence mode='wait'>
                    <motion.span 
                        key={activeIntensityInfo.label}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        className={`text-xs font-bold px-2 py-0.5 rounded bg-white/5 ${disabled ? 'text-gray-600' : 'text-brand-accent'}`}
                    >
                        {activeIntensityInfo.label}
                    </motion.span>
                </AnimatePresence>
             </div>
             
             <div className="flex items-center gap-1.5 bg-[#111214] p-1.5 rounded-xl border border-white/10">
                {[1, 2, 3, 4, 5].map((level) => {
                    const isSelected = intensity === level;
                    return (
                        <button
                            key={level}
                            type="button"
                            onClick={() => onIntensityChange(level)}
                            onMouseEnter={() => setHoveredIntensity(level)}
                            onMouseLeave={() => setHoveredIntensity(null)}
                            disabled={disabled}
                            className={`
                                flex-1 h-10 rounded-lg text-sm font-bold transition-colors duration-200 relative
                                ${isSelected ? 'text-black' : 'text-gray-500 hover:text-gray-200 hover:bg-white/5'}
                            `}
                        >
                            {/* MELHORIA 4: Fundo Animado com LayoutId */}
                            {isSelected && (
                                <motion.div 
                                    layoutId="intensity-highlight"
                                    className="absolute inset-0 bg-brand-accent rounded-lg shadow-[0_0_10px_rgba(249,115,22,0.4)]"
                                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                                />
                            )}
                            
                            {/* Número (Z-Index para ficar acima do background animado) */}
                            <span className="relative z-10">{level}</span>
                        </button>
                    );
                })}
             </div>
        </div>

        {/* --- CARD DE INFORMAÇÃO DINÂMICA --- */}
        <motion.div 
            className="bg-white/5 border border-white/5 rounded-xl p-4 text-sm text-gray-300 relative overflow-hidden"
            initial={false}
            animate={{ height: 'auto', opacity: 1 }}
        >
            <div className="absolute -top-10 -right-10 w-20 h-20 bg-brand-accent/5 blur-xl rounded-full pointer-events-none" />

            <div className="relative z-10 space-y-4">
                {/* Informação do Tom */}
                <div className="flex gap-3">
                   <div className="mt-0.5 text-brand-accent shrink-0 p-1 bg-brand-accent/10 rounded-md">
                      <Info size={14} />
                   </div>
                   <div>
                      <h4 className="text-white font-bold text-xs uppercase tracking-wide mb-1">
                         {hoveredTone || selectedTone}
                      </h4>
                      <p className="text-xs leading-relaxed text-gray-400 mb-2">
                         {activeToneInfo.desc}
                      </p>
                      <div className="pl-2 border-l-2 border-brand-accent/30 text-xs text-gray-500 italic">
                         "{activeToneInfo.example}"
                      </div>
                   </div>
                </div>
                
                {/* Separador sutil */}
                <div className="h-px w-full bg-gradient-to-r from-transparent via-white/10 to-transparent" />

                {/* Informação da Intensidade */}
                <div className="flex gap-3">
                   <div className="mt-0.5 text-brand-secondary shrink-0 p-1 bg-brand-secondary/10 rounded-md">
                      <Scale size={14} />
                   </div>
                   <div>
                      <h4 className="text-white font-bold text-xs uppercase tracking-wide mb-1">
                         Intensidade {hoveredIntensity || intensity} - {activeIntensityInfo.label}
                      </h4>
                      <p className="text-xs leading-relaxed text-gray-400">
                         {activeIntensityInfo.desc}
                      </p>
                   </div>
                </div>
            </div>
        </motion.div>
    </div>
  );
};

export default ToneSelector;