
import React, { useState, useRef, useEffect } from 'react';
import { 
  Share2, Copy, Check, Mail, Linkedin, 
  MessageCircle, MoreHorizontal, FileText, CheckCircle2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ActionToolbarProps {
  text: string;
  disabled?: boolean;
}

const ActionToolbar: React.FC<ActionToolbarProps> = ({ text, disabled }) => {
  const [isCopied, setIsCopied] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Fecha o menu ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowShareMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // --- 1. LÓGICA DE CÓPIA HÍBRIDA (Plain + HTML) ---
  const generateHtmlFromText = (inputText: string): string => {
    // Parser simples para transformar texto plano em HTML básico para Outlook/Word
    const lines = inputText.split('\n');
    let html = '<div style="font-family: Arial, sans-serif; font-size: 11pt; color: #000000;">';
    let listOpen = false;

    lines.forEach(line => {
      const trimmed = line.trim();
      
      // Detecta Item de Lista (hífen)
      if (trimmed.startsWith('- ')) {
        if (!listOpen) {
          html += '<ul>';
          listOpen = true;
        }
        html += `<li>${trimmed.substring(2)}</li>`;
      } 
      // Detecta fim de lista ou linha normal
      else {
        if (listOpen) {
          html += '</ul>';
          listOpen = false;
        }
        if (trimmed === '') {
          html += '<br/>';
        } else {
          html += `<p style="margin: 0 0 10px 0;">${line}</p>`;
        }
      }
    });

    if (listOpen) html += '</ul>';
    html += '</div>';
    return html;
  };

  const handleHybridCopy = async () => {
    if (!text) return;

    try {
      const plainTextBlob = new Blob([text], { type: 'text/plain' });
      const htmlBlob = new Blob([generateHtmlFromText(text)], { type: 'text/html' });

      // Tenta usar a ClipboardItem API para gravar ambos os formatos
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': plainTextBlob,
            'text/html': htmlBlob,
          }),
        ]);
      } else {
        // Fallback para navegadores antigos
        await navigator.clipboard.writeText(text);
      }

      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      console.error('Falha ao copiar:', err);
      // Fallback final
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  // --- 2. LÓGICA DE SMART SHARE ---
  const handleSmartShare = async () => {
    if (!text) return;

    // Tenta compartilhamento nativo (Mobile/OS)
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Texto Revisado - [Re.Digite]',
          text: text,
        });
        return;
      } catch (err) {
        console.log('Share cancelado ou falhou, abrindo menu fallback.');
      }
    }

    // Se falhar ou não existir, abre o menu customizado
    setShowShareMenu(!showShareMenu);
  };

  const openUrl = (url: string) => {
    window.open(url, '_blank');
    setShowShareMenu(false);
  };

  const shareOptions = [
    {
      label: 'WhatsApp',
      icon: MessageCircle,
      color: 'text-[#25D366]',
      bg: 'hover:bg-[#25D366]/10',
      action: () => openUrl(`https://wa.me/?text=${encodeURIComponent(text)}`)
    },
    {
      label: 'LinkedIn',
      icon: Linkedin,
      color: 'text-[#0A66C2]',
      bg: 'hover:bg-[#0A66C2]/10',
      action: () => openUrl(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`) // Link simplificado de share
    },
    {
      label: 'E-mail',
      icon: Mail,
      color: 'text-gray-200',
      bg: 'hover:bg-white/10',
      action: () => openUrl(`mailto:?subject=Texto Revisado&body=${encodeURIComponent(text)}`)
    }
  ];

  return (
    <div className="px-4 py-3 bg-[#18191b] border-t border-white/5 flex flex-col sm:flex-row justify-between items-center gap-3">
      
      {/* Contador e Status */}
      <div className="flex items-center gap-3 w-full sm:w-auto">
        <span className="text-[10px] font-mono text-gray-500 bg-white/5 px-2 py-1 rounded">
          {text.length} caracteres
        </span>
        {isCopied && (
          <motion.span 
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            className="text-[10px] font-bold text-green-400 flex items-center gap-1"
          >
            <CheckCircle2 size={12} /> Copiado para colar no Email/Word!
          </motion.span>
        )}
      </div>

      {/* Botões de Ação */}
      <div className="flex items-center gap-2 w-full sm:w-auto justify-end relative">
        
        {/* SHARE BUTTON & MENU */}
        <div className="relative" ref={menuRef}>
            <button
                onClick={handleSmartShare}
                disabled={disabled || !text}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold uppercase transition-all bg-[#2563eb]/10 text-blue-400 hover:bg-[#2563eb]/20 disabled:opacity-50 disabled:cursor-not-allowed border border-blue-500/20"
                title="Compartilhar"
            >
                <Share2 size={14} />
                <span className="hidden sm:inline">Compartilhar</span>
            </button>

            {/* Dropdown Fallback */}
            <AnimatePresence>
                {showShareMenu && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute bottom-full right-0 mb-2 w-48 bg-[#1f2023] border border-white/10 rounded-xl shadow-2xl z-50 overflow-hidden"
                    >
                        <div className="p-1">
                            {shareOptions.map((opt) => (
                                <button
                                    key={opt.label}
                                    onClick={opt.action}
                                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${opt.bg} text-gray-300`}
                                >
                                    <opt.icon size={16} className={opt.color} />
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>

        {/* COPY BUTTON */}
        <button
            onClick={handleHybridCopy}
            disabled={disabled || !text}
            className={`
                flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all border
                ${isCopied 
                    ? 'bg-green-500/10 text-green-400 border-green-500/30' 
                    : 'bg-brand-accent/10 text-brand-accent hover:bg-brand-accent/20 border-brand-accent/20 hover:border-brand-accent/40'
                }
                disabled:opacity-50 disabled:cursor-not-allowed
            `}
            title="Copia formato Rico (HTML) e Texto Puro ao mesmo tempo"
        >
            {isCopied ? <Check size={14} /> : <Copy size={14} />}
            <span>{isCopied ? 'Copiado!' : 'Copiar'}</span>
        </button>
      </div>
    </div>
  );
};

export default ActionToolbar;
