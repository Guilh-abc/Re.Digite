// Arquivo: types.ts

// 1. SEGMENTAÇÃO DE CONCEITOS
// Separa "Como falar" (Tom) de "Como apresentar" (Formato)

export enum ToneOption {
  // Estilo Profissional
  PROFESSIONAL = "Profissional e Corporativo",
  FORMAL = "Formal e Respeitoso",
  DIPLOMATIC = "Diplomático e Polido",
  
  // Estilo Acessível
  ACCESSIBLE = "Simples e Didático",
  EASY_TO_READ = "Fácil Leitura (Nível 5ª série)",
  EMPATHETIC = "Empático e Acolhedor",
  
  // Estilo Personalidade
  DIRECT = "Direto ao Ponto",
  ENTHUSIASTIC = "Entusiasta e Vendedor",
  WITTY = "Sagaz e Espirituoso", 
  STORYTELLER = "Narrativo (Storytelling)"
}

export enum FormatOption {
  TEXT = "Texto Corrido",
  BULLETS = "Lista de Tópicos (Bullets)",
  EMAIL = "Estrutura de Email",
  TWEET = "Curto para Redes Sociais",
  TABLE = "Tabela Comparativa"
}

export enum OptimizationType {
  GRAMMAR = "Correção Gramatical",
  CLARITY = "Clareza e Coesão",
  COMPACT = "Resumo Executivo"
}

// NOVO: Contextos de Conversão Simplificados
// Define o formato final e a persona da IA
export enum ConversionContext {
  GENERAL = 'general',
  EMAIL = 'email',
  SUMMARY = 'summary',
  LINKEDIN = 'linkedin'
}

// 2. AÇÕES INTELIGENTES ESTRUTURADAS (Discriminated Union)

export type SmartActionType = 'email' | 'calendar' | 'task' | 'copy';

interface BaseAction {
  label: string;
  reason: string;
}

export interface EmailAction extends BaseAction {
  type: 'email';
  payload: {
    subject: string;
    body: string;
    recipient?: string;
  };
}

export interface CalendarAction extends BaseAction {
  type: 'calendar';
  payload: {
    title: string;
    dateISO?: string;
    durationMinutes?: number;
  };
}

export interface TaskAction extends BaseAction {
  type: 'task';
  payload: {
    title: string;
    priority: 'high' | 'medium' | 'low';
    dueDate?: string;
  };
}

export interface CopyAction extends BaseAction {
  type: 'copy';
  payload: {
    text: string;
  };
}

export type SmartAction = EmailAction | CalendarAction | TaskAction | CopyAction;

// 3. RESULTADOS E METADADOS

export interface UsageMetrics {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  processingTimeMs: number;
}

export interface ConversionResult {
  text: string;
  usage?: UsageMetrics;
  finishReason?: string;
}

// 4. HISTÓRICO RICO

export interface HistoryItem {
  id: string;
  original: string;
  converted: string;
  
  label?: string;

  // Metadados de Configuração
  settings: {
    tone?: ToneOption;
    format?: FormatOption;
    optimization?: OptimizationType;
    intensity?: number;
    context?: ConversionContext;
  };

  // Feedback do Usuário
  feedback?: {
    rating: 1 | 2 | 3 | 4 | 5;
    comment?: string;
  };

  timestamp: Date;
  modelUsed: string;
}

// 5. TIPOS AUXILIARES PARA DIFF

export interface DiffChange {
  value: string;
  count?: number;
  added?: boolean;
  removed?: boolean;
}

// 6. TEMPLATES

export type TemplateId = string;

export interface Template {
  id: TemplateId;
  label: string;
  icon: any;
  placeholder: string;
  systemInstruction: string;
}