import React, { useState, useMemo, memo } from 'react';
import { HistoryItem, DiffChange } from '../types';
import { diffWords } from 'diff';
import { 
  Trash2, Copy, Check, RotateCcw, ChevronDown, ChevronUp, 
  Download, Share2, FileText 
} from 'lucide-react';

interface HistoryCardProps {
  item: HistoryItem;
  onRestore: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
}

const HistoryCard: React.FC<HistoryCardProps> = ({ item, onRestore, onDelete }) => {
  const [showDiff, setShowDiff] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [copiedState, setCopiedState] = useState<'original' | 'converted' | null>(null);

  const CHAR_LIMIT = 300;
  const shouldTruncate = item.original.length > CHAR_LIMIT || item.converted.length > CHAR_LIMIT;

  const diff = useMemo(() => {
    if (!showDiff) return [];
    try {
      return diffWords(item.original, item.converted) as DiffChange[];
    } catch (e) {
      console.error("Erro diff", e);
      return [];
    }
  }, [showDiff, item.original, item.converted]);

  const dateObj = new Date(item.timestamp);

  // --- Função 1: Download do Resultado ---
  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    const element = document.createElement("a");
    const file = new Blob([item.converted], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `garrancho-${dateObj.toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  // --- Função 2: Compartilhamento Nativo ---
  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Texto Corrigido por Garrancho AI',
          text: item.converted,
        });
      } catch (err) {
        console.log('Compartilhamento cancelado');
      }
    } else {
      handleCopy(item.converted, 'converted');
    }
  };

  const handleCopy = async (text: string, type: 'original' | 'converted') => {
    await navigator.clipboard.writeText(text);
    setCopiedState(type);
    setTimeout(() => setCopiedState(null), 2000);
  };

  return (
    <div className="bg-[#1a1b1e] border border-gray-800 rounded-xl overflow-hidden hover:border-gray-600 transition-all duration-300 shadow-lg group flex flex-col h-full">
      
      {/* --- Cabeçalho --- */}
      <div className="bg-[#151619] px-5 py-3 border-b border-gray-800 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg bg-gray-800/50 text-gray-400`}>
            <FileText size={18} />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-200 capitalize">
                {item.label || item.settings.tone}
              </span>
              {/* Badge de Intensidade Melhorado */}
              {item.settings.intensity && (
                <div className="flex gap-0.5">
                  {[...Array(5)].map((_, i) => (
                    <div 
                      key={i} 
                      className={`h-1.5 w-1.5 rounded-full ${i < item.settings.intensity ? 'bg-brand-accent shadow-[0_0_5px_rgba(var(--brand-accent),0.5)]' : 'bg-gray-700'}`}
                    />
                  ))}
                </div>
              )}
            </div>
            <span className="text-[10px] text-gray-500 font-mono">
              {dateObj.toLocaleDateString()} • {dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        </div>
        
        <div className="flex gap-1">
          <button onClick={handleDownload} className="p-2 text-gray-500 hover:text-white hover:bg-gray-700 rounded-lg transition-colors" title="Baixar .txt">
            <Download size={16} />
          </button>
          <button onClick={handleShare} className="p-2 text-gray-500 hover:text-white hover:bg-gray-700 rounded-lg transition-colors" title="Compartilhar">
            <Share2 size={16} />
          </button>
          <div className="w-px h-6 bg-gray-800 mx-1 self-center" />
          <button onClick={() => onDelete(item.id)} className="p-2 text-gray-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors">
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {/* --- Corpo do Conteúdo --- */}
      <div className="p-5 flex-grow relative">
        <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 transition-all duration-500 ${!isExpanded && shouldTruncate ? 'max-h-[180px] overflow-hidden mask-linear-gradient' : ''}`}>
          
          {/* Coluna Original */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-center px-1">
               <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Original</span>
               <button onClick={() => handleCopy(item.original, 'original')} className="text-gray-600 hover:text-white transition-colors">
                 {copiedState === 'original' ? <Check size={12} className="text-green-500"/> : <Copy size={12}/>}
               </button>
            </div>
            <div className={`rounded-lg bg-[#0f1012] border border-gray-800 p-3 text-sm font-mono leading-6 ${showDiff ? 'text-gray-600' : 'text-gray-400'}`}>
               {showDiff ? (
                  <div className="whitespace-pre-wrap break-words">
                    {diff.map((part, i) => !part.added && (
                      <span key={i} className={part.removed ? 'bg-red-900/40 text-red-200/70 decoration-red-500/40 line-through px-0.5 rounded-sm' : ''}>
                        {part.value}
                      </span>
                    ))}
                  </div>
               ) : item.original}
            </div>
          </div>

          {/* Coluna Resultado */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-center px-1">
               <span className="text-[10px] font-bold text-brand-accent uppercase tracking-widest">Garrancho Fix</span>
               <button onClick={() => handleCopy(item.converted, 'converted')} className="text-gray-600 hover:text-brand-accent transition-colors">
                 {copiedState === 'converted' ? <Check size={12} className="text-green-500"/> : <Copy size={12}/>}
               </button>
            </div>
            <div className="rounded-lg bg-[#0f1012] border border-gray-800 p-3 text-sm font-mono leading-6 text-gray-200 shadow-inner shadow-black/50">
               {showDiff ? (
                  <div className="whitespace-pre-wrap break-words">
                    {diff.map((part, i) => !part.removed && (
                      <span key={i} className={part.added ? 'bg-green-500/20 text-green-200 border-b border-green-500/30 px-0.5' : ''}>
                        {part.value}
                      </span>
                    ))}
                  </div>
               ) : item.converted}
            </div>
          </div>
        </div>

        {/* Botão Ver Mais (Overlay) */}
        {shouldTruncate && !isExpanded && (
           <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-[#1a1b1e] to-transparent flex items-end justify-center pb-2 z-10 pointer-events-none">
             <button 
                onClick={() => setIsExpanded(true)}
                className="pointer-events-auto flex items-center gap-2 text-xs font-medium text-white bg-gray-800 hover:bg-gray-700 px-4 py-1.5 rounded-full shadow-lg border border-gray-700 transition-all"
             >
                <ChevronDown size={14}/> Expandir
             </button>
           </div>
        )}
      </div>

      {/* --- Footer --- */}
      <div className="bg-[#151619]/50 px-5 py-3 border-t border-gray-800 flex justify-between items-center">
        <button
          onClick={() => setShowDiff(!showDiff)}
          className={`text-xs font-medium px-3 py-1.5 rounded transition-all flex items-center gap-2 border ${showDiff ? 'bg-brand-secondary/10 text-brand-secondary border-brand-secondary/30' : 'text-gray-500 border-transparent hover:text-gray-300'}`}
        >
           {showDiff ? "Ocultar Diferenças" : "Comparar Mudanças"}
        </button>

        {shouldTruncate && isExpanded && (
           <button onClick={() => setIsExpanded(false)} className="text-xs text-gray-500 hover:text-white flex items-center gap-1">
             <ChevronUp size={12}/> Colapsar
           </button>
        )}

        <button
          onClick={() => onRestore(item)}
          className="text-xs font-medium text-brand-accent hover:text-white flex items-center gap-1.5 transition-colors"
        >
          <RotateCcw size={14} /> Restaurar
        </button>
      </div>
    </div>
  );
};

export default memo(HistoryCard);