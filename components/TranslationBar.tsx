import React from 'react';
import { Globe, ArrowRight } from 'lucide-react';

interface TranslationBarProps {
  onTranslate: (targetLang: 'PT-BR' | 'EN-US' | 'ES') => void;
  disabled?: boolean;
}

const TranslationBar: React.FC<TranslationBarProps> = ({ onTranslate, disabled }) => {
  return (
    <div className="flex items-center gap-2 mt-3 bg-[#111214] border border-white/5 p-1.5 rounded-lg w-fit">
      <div className="flex items-center gap-1.5 px-2 text-[10px] font-bold text-gray-500 uppercase tracking-wide border-r border-white/10 mr-1">
        <Globe size={12} className="text-brand-accent" />
        <span>Traduzir</span>
      </div>
      
      <div className="flex gap-1">
        <button
          onClick={() => onTranslate('PT-BR')}
          disabled={disabled}
          className="px-3 py-1.5 rounded-md text-xs font-medium text-gray-300 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
          title="Traduzir para Português Corporativo"
        >
          <span>EN</span> <ArrowRight size={10} className="text-gray-500" /> <span className="text-brand-accent font-bold">PT</span>
        </button>

        <div className="w-px h-4 bg-white/10 self-center" />

        <button
          onClick={() => onTranslate('EN-US')}
          disabled={disabled}
          className="px-3 py-1.5 rounded-md text-xs font-medium text-gray-300 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
          title="Traduzir para Inglês (Business English)"
        >
          <span>PT</span> <ArrowRight size={10} className="text-gray-500" /> <span className="text-brand-accent font-bold">EN</span>
        </button>

        <div className="w-px h-4 bg-white/10 self-center" />

        <button
          onClick={() => onTranslate('PT-BR')} // ES > PT
          disabled={disabled}
          className="px-3 py-1.5 rounded-md text-xs font-medium text-gray-300 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
          title="Espanhol para Português"
        >
          <span>ES</span> <ArrowRight size={10} className="text-gray-500" /> <span className="text-brand-accent font-bold">PT</span>
        </button>
      </div>
    </div>
  );
};

export default TranslationBar;
