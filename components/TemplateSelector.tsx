import React from 'react';
import { Template, TemplateId } from '../types';
import { Mail, ShieldAlert, Calendar, FileText } from 'lucide-react';

export const SALES_TEMPLATES: Template[] = [
  {
    id: 'sales_followup',
    label: 'Follow-up Comercial',
    icon: Mail,
    placeholder: "[Nome do Cliente], conversamos na semana passada sobre [Produto/Serviço]. Gostaria de saber se você teve tempo de avaliar a proposta...",
    systemInstruction: "Atue como um Executivo de Vendas Sênior. Escreva um email de follow-up persuasivo e não intrusivo. Use gatilhos mentais de escassez ou autoridade se apropriado para o contexto. Objetivo: Obter uma resposta."
  },
  {
    id: 'sales_objection',
    label: 'Contornar Objeção',
    icon: ShieldAlert,
    placeholder: "O cliente disse que 'o preço está muito alto' e que 'precisa pensar mais'. O produto é [Seu Produto].",
    systemInstruction: "Atue como um Especialista em Negociação. Escreva uma resposta empática que valide a preocupação do cliente (preço/tempo), mas refoque imediatamente no ROI e Valor Agregado. Use a técnica 'Feel, Felt, Found'."
  },
  {
    id: 'meeting_request',
    label: 'Solicitar Reunião',
    icon: Calendar,
    placeholder: "Quero agendar uma demo com [Nome do Lead] da empresa [Empresa]. Identifiquei que eles têm problema com [Dor do Cliente].",
    systemInstruction: "Escreva uma mensagem curta e direta para agendamento de reunião (Cold Call ou Warm Email). Foco total na dor do cliente e como podemos resolver em 15 minutos. Termine com duas opções de horário."
  },
  {
    id: 'meeting_minutes',
    label: 'Resumo de Reunião',
    icon: FileText,
    placeholder: "[Cole aqui suas anotações bagunçadas da reunião... ex: Cliente gostou da feature X, ficou em dúvida sobre Y, próximo passo enviar contrato dia 10]",
    systemInstruction: "Transforme as anotações do usuário em uma Ata de Reunião Formal e Estruturada. Inclua: 1. Participantes (se citados), 2. Pontos Discutidos, 3. Decisões Tomadas, 4. Próximos Passos (Action Items) com responsáveis e datas."
  }
];

interface TemplateSelectorProps {
  onSelect: (template: Template) => void;
  disabled?: boolean;
}

const TemplateSelector: React.FC<TemplateSelectorProps> = ({ onSelect, disabled }) => {
  return (
    <div className="mb-4">
      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2 block">
        Modelos Rápidos (Vendas)
      </label>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {SALES_TEMPLATES.map((template) => {
          const Icon = template.icon;
          return (
            <button
              key={template.id}
              onClick={() => onSelect(template)}
              disabled={disabled}
              className="flex flex-col items-center justify-center p-3 rounded-xl border border-white/5 bg-[#1a1b1e] hover:bg-[#25262b] hover:border-brand-accent/30 transition-all group text-center gap-2"
            >
              <div className="p-2 rounded-full bg-white/5 group-hover:bg-brand-accent/10 text-gray-400 group-hover:text-brand-accent transition-colors">
                <Icon size={16} />
              </div>
              <span className="text-xs font-medium text-gray-300 group-hover:text-white">
                {template.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default TemplateSelector;