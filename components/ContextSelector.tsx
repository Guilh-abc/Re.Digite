import React from 'react';
import { ConversionContext } from '../types';
import { 
  Type, Mail, FileText, Linkedin 
} from 'lucide-react';
import { motion } from 'framer-motion';

// Metadados dos Contextos
const CONTEXT_META: Record<ConversionContext, { label: string, icon: any, desc: string }> = {
  [ConversionContext.GENERAL]: {
    label: "Reescrita Padrão",
    icon: Type,
    desc: "Melhora gramática e clareza mantendo o formato original."
  },
  [ConversionContext.EMAIL]: {
    label: "Email Corporativo",
    icon: Mail,
    desc: "Estrutura formal com Assunto, Saudação e Assinatura."
  },
  [ConversionContext.SUMMARY]: {
    label: "Resumo / Ata",
    icon: FileText,
    desc: "Organiza em Bullet Points, Decisões e Action Items."
  },
  [ConversionContext.LINKEDIN]: {
    label: "Post LinkedIn",
    icon: Linkedin,
    desc: "Formato viral com Hook, Espaçamento e Hashtags."
  }
};

interface ContextSelectorProps {
  selectedContext: ConversionContext;
  onSelect: (context: ConversionContext) => void;
  disabled?: boolean;
}

const ContextSelector: React.FC<ContextSelectorProps> = ({ selectedContext, onSelect, disabled }) => {
  const contexts = Object.values(ConversionContext);

  return (
    <div className="mb-4 space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-2">
           Modo de Escrita
        </label>
        {/* Descrição dinâmica do contexto selecionado */}
        <motion.span 
            key={selectedContext}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-[10px] text-brand-accent font-medium truncate hidden sm:block"
        >
            {CONTEXT_META[selectedContext].desc}
        </motion.span>
      </div>

      <div className="flex flex-wrap gap-2">
        {contexts.map((ctx) => {
          const meta = CONTEXT_META[ctx];
          const Icon = meta.icon;
          const isSelected = selectedContext === ctx;

          return (
            <button
              key={ctx}
              onClick={() => onSelect(ctx)}
              disabled={disabled}
              className={`
                relative flex items-center gap-2 px-4 py-2 rounded-full border text-xs font-bold transition-all duration-200
                ${isSelected 
                    ? 'bg-brand-accent text-white border-brand-accent shadow-[0_0_15px_rgba(249,115,22,0.25)] scale-[1.02]' 
                    : 'bg-[#1a1b1e] text-gray-400 border-white/5 hover:bg-[#25262b] hover:text-gray-200 hover:border-white/10'
                }
                ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
            >
              {isSelected && (
                 <motion.div
                    layoutId="context-pill-active"
                    className="absolute inset-0 bg-brand-accent rounded-full -z-10"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                 />
              )}
              <Icon size={14} className={isSelected ? "text-white" : "text-gray-500"} />
              <span className="relative z-10">{meta.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ContextSelector;