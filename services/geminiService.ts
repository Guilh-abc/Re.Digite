// Arquivo: services/geminiService.ts
import { GoogleGenAI, Type, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { ToneOption, ConversionResult, SmartAction, ConversionContext } from "../types";

// --- CONFIGURAÇÕES GLOBAIS ---

// Inicialização do Cliente
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const MODELS = {
  FAST: 'gemini-2.5-flash',     // Rápido, multimodal, excelente para tarefas estruturadas
  SMART: 'gemini-3-pro-preview' // Raciocínio complexo, nuância e análise profunda
};

// Configurações de Segurança
const SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
];

// Perfis de Geração
const GENERATION_CONFIG = {
  CREATIVE: {
    temperature: 0.8,
    topP: 0.95,
    topK: 40,
  },
  DETERMINISTIC: {
    temperature: 0.2,
    topP: 0.95,
    topK: 20,
  }
};

// Schema para Ações Inteligentes
const SMART_ACTION_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      type: { type: Type.STRING, enum: ["email", "task", "calendar", "meeting", "note"] },
      label: { type: Type.STRING },
      description: { type: Type.STRING, nullable: true }
    },
    required: ["type", "label"]
  }
};

// --- DIRETRIZES GLOBAIS DE FORMATAÇÃO (Anti-Markdown) ---
const CLEAN_TEXT_RULE = `
REGRA DE FORMATAÇÃO ESTRITA (CRÍTICO):
1. NÃO use asteriscos (*) para negrito, itálico ou listas sob nenhuma circunstância.
2. Se precisar fazer uma lista, use APENAS hífens (-) ou números (1.).
3. Se precisar dar ênfase, use palavras diretas ou CAIXA ALTA, mas nunca símbolos de formatação.
4. O output deve ser TEXTO PURO (Plain Text), pronto para colar no Bloco de Notas.
`;

// --- MAPA DE PROMPTS DE CONTEXTO ---

const CONTEXT_PROMPTS: Record<ConversionContext, string> = {
  [ConversionContext.GENERAL]: `
    Objetivo: Reescrever o texto mantendo o significado original.
    Foco: Melhorar gramática, fluidez e adequação ao tom solicitado.
    Instrução: Mantenha o formato original (parágrafos). Não invente informações.
  `,
  [ConversionContext.EMAIL]: `
    Atue como um Executivo Corporativo Eficiente.
    Objetivo: Transformar o texto rascunhado em um Email Profissional Completo.
    Estrutura Obrigatória:
    1. Assunto: Crie um assunto claro.
    2. Saudação: Adequada ao tom.
    3. Corpo: Mensagem clara em parágrafos curtos.
    4. Assinatura: Assinatura profissional genérica.
  `,
  [ConversionContext.SUMMARY]: `
    Atue como um Analista de Negócios Sênior.
    Objetivo: Transformar anotações soltas em um Relatório/Ata estruturado.
    Estrutura Obrigatória (Use apenas hífens e quebras de linha):
    - Resumo Executivo: 1-2 frases sintetizando o tema.
    - Pontos Principais: Lista de tópicos.
    - Decisões Tomadas: O que foi definido.
    - Próximos Passos (Action Items): Tarefas com responsáveis e prazos.
  `,
  [ConversionContext.LINKEDIN]: `
    Atue como um Top Voice do LinkedIn e Especialista em Personal Branding.
    Objetivo: Criar um post viral e engajador baseado no rascunho.
    Estrutura Obrigatória:
    1. HOOK: Frase de impacto (1 linha).
    2. DESENVOLVIMENTO: Espaçamento generoso (1 frase por parágrafo).
    3. LIÇÃO/INSIGHT: Conclusão valiosa.
    4. HASHTAGS: 3 a 5 hashtags ao final.
    Obs: Use emojis com moderação para dar cor, mas NÃO use negrito com asteriscos.
  `
};

// --- HELPERS ---

// Função de Retry com Backoff Exponencial
const retryWithBackoff = async <T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 2000
): Promise<T> => {
  let lastError: any;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;
      const msg = error?.message || JSON.stringify(error);
      const isQuota = error.status === 429 || error.code === 429 || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota");
      const isServer = msg.includes("503") || msg.includes("unavailable") || msg.includes("Overloaded");
      
      // Se não for erro de cota ou servidor, lança direto
      if (!isQuota && !isServer) throw error;
      
      // Se for a última tentativa, não espera
      if (i === maxRetries - 1) break;

      // Backoff exponencial: 2s, 4s, 8s... + jitter
      const delay = baseDelay * Math.pow(2, i) + (Math.random() * 1000);
      console.warn(`[GeminiService] Tentativa ${i + 1}/${maxRetries} falhou (Cota/Servidor). Retentando em ${Math.round(delay)}ms...`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
  throw lastError;
};

const handleApiError = (error: any) => {
  console.error("Gemini API Error Details:", error);
  const msg = error?.message || JSON.stringify(error);
  if (
    error.status === 429 || 
    error.code === 429 ||
    msg.includes("429") || 
    msg.includes("quota") ||
    msg.includes("RESOURCE_EXHAUSTED")
  ) {
    throw new Error("⚠️ Cota de uso da API excedida (429). Aguardando liberação de recursos...");
  }
  if (msg.includes("503") || msg.includes("unavailable")) {
    throw new Error("⚠️ O serviço está temporariamente indisponível. Tente novamente.");
  }
  throw error;
};

const fileToGenerativePart = (file: File): Promise<{ inlineData: { data: string; mimeType: string } }> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const base64Data = base64String.split(',')[1] || base64String; 
      resolve({
        inlineData: {
          data: base64Data,
          mimeType: file.type,
        },
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// --- FUNÇÕES CORE ---

/**
 * Reescreve o texto usando STREAMING.
 * Suporta Style Reference (Clonagem de Estilo).
 */
export const rewriteTextStream = async (
  input: string,
  context: ConversionContext,
  tone: ToneOption,
  intensity: number,
  referenceText: string | undefined,
  onChunk: (text: string) => void,
  signal?: AbortSignal
): Promise<string> => {
  try {
    const contextInstruction = CONTEXT_PROMPTS[context] || CONTEXT_PROMPTS[ConversionContext.GENERAL];

    let styleInstruction = "";
    if (referenceText && referenceText.trim().length > 10) {
      styleInstruction = `
      ---
      ESTILO DE REFERÊNCIA (IMPORTANTE):
      O usuário forneceu um texto de exemplo para você imitar.
      Analise o estilo deste texto (vocabulário, ritmo, tamanho das frases, formalidade):
      "${referenceText.substring(0, 1500)}"
      
      DIRETIVA: REESCREVA o input do usuário aplicando EXATAMENTE esse estilo/personalidade detectado no exemplo acima.
      ---
      `;
    }

    const systemPrompt = `
      ${contextInstruction}
      
      ---
      PARÂMETROS BÁSICOS:
      - Tom de voz alvo: "${tone}"
      - Intensidade da adaptação (1-5): ${intensity}/5.
      ${styleInstruction}
      
      ${CLEAN_TEXT_RULE}

      INPUT DO USUÁRIO PARA REESCREVER: 
      "${input}"
      
      SUA RESPOSTA (Apenas o texto final):
    `;

    // Wrapper de retry para a conexão inicial do stream
    const result = await retryWithBackoff(() => ai.models.generateContentStream({
      model: MODELS.FAST,
      contents: [{ role: 'user', parts: [{ text: input }] }],
      config: {
        systemInstruction: systemPrompt,
        ...GENERATION_CONFIG.CREATIVE, 
        safetySettings: SAFETY_SETTINGS
      }
    }));

    let fullText = '';
    for await (const chunk of result) {
      if (signal?.aborted) throw new Error("Aborted");
      const chunkText = chunk.text;
      if (chunkText) {
        fullText += chunkText;
        onChunk(fullText);
      }
    }
    return fullText;

  } catch (error) {
    if ((error as any).message === "Aborted") throw error;
    handleApiError(error);
    return ""; 
  }
};

/**
 * Sanitização de Texto (Limpeza de PDF/Copy-Paste).
 */
export const sanitizeText = async (input: string): Promise<string> => {
  try {
    const prompt = `
      Tarefa: Sanitizar Texto (Limpeza Técnica).
      O usuário copiou este texto de um PDF ou fonte quebrada.
      
      SUAS INSTRUÇÕES:
      1. Remova quebras de linha desnecessárias que cortam frases no meio.
      2. Corrija espaçamentos duplos ou irregulares.
      3. Remova caracteres de codificação estranhos (mojibake).
      4. Mantenha parágrafos reais e listas se existirem.
      5. NÃO altere o conteúdo, as palavras ou o estilo. Apenas conserte a "estrutura visual".
      
      ${CLEAN_TEXT_RULE}

      Texto Sujo:
      "${input}"
    `;

    const result = await retryWithBackoff(() => ai.models.generateContent({
      model: MODELS.FAST,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        temperature: 0.1,
        safetySettings: SAFETY_SETTINGS
      }
    }));

    return result.text || input;
  } catch (error) {
    handleApiError(error);
    return input;
  }
};

/**
 * Tradução Corporativa com Adaptação Cultural.
 */
export const translateText = async (
  text: string, 
  targetLang: 'PT-BR' | 'EN-US' | 'ES',
  tone: string
): Promise<ConversionResult> => {
  try {
    const prompt = `
      TASK: Translate the following text to ${targetLang}.
      
      CRITICAL INSTRUCTIONS:
      1. TONE: Adapt the translation to be "${tone}".
      2. FLUENCY: Do NOT translate strictly literally. Prioritize native fluency and professional business terminology suitable for the target culture.
      3. FORMAT: Keep the original paragraph structure.
      
      ${CLEAN_TEXT_RULE}
      
      TEXT TO TRANSLATE:
      "${text}"
    `;

    const result = await retryWithBackoff(() => ai.models.generateContent({
      model: MODELS.FAST,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        temperature: 0.3,
        safetySettings: SAFETY_SETTINGS
      }
    }));

    return { text: result.text || "Erro na tradução." };
  } catch (error) {
    handleApiError(error);
    return { text: "" };
  }
};

/**
 * Jargon Buster (Simplificador Técnico para C-Level).
 */
export const simplifyTechnicalJargon = async (text: string): Promise<ConversionResult> => {
  try {
    const prompt = `
      ROLE: You are a CTO explaining technical concepts to a non-technical CEO.
      
      TASK: Rewrite the text below to make it clear, high-level, and business-focused ("Jargon Buster").
      
      INSTRUCTIONS:
      1. Identify complex technical terms and acronyms.
      2. Explain them using simple business analogies.
      3. KEEP exact numbers, metrics, and dates (do not simplify data).
      4. Focus on the VALUE/IMPACT, not the implementation details.
      5. Output Format: Plain text, short paragraphs.
      
      ${CLEAN_TEXT_RULE}
      
      TECHNICAL TEXT:
      "${text}"
    `;

    const result = await retryWithBackoff(() => ai.models.generateContent({
      model: MODELS.SMART,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        temperature: 0.4,
        safetySettings: SAFETY_SETTINGS
      }
    }));

    return { text: result.text || "Erro na simplificação." };
  } catch (error) {
    handleApiError(error);
    return { text: "" };
  }
};

/**
 * Gera sugestões de ação (JSON).
 */
export const suggestNextActions = async (text: string): Promise<SmartAction[]> => {
  try {
    const prompt = `
      Analise o texto fornecido e identifique até 3 ações seguintes lógicas.
      Texto: "${text.substring(0, 2000)}..." 
    `;

    const result = await retryWithBackoff(() => ai.models.generateContent({
      model: MODELS.FAST,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        responseMimeType: 'application/json',
        responseSchema: SMART_ACTION_SCHEMA,
        ...GENERATION_CONFIG.DETERMINISTIC,
        safetySettings: SAFETY_SETTINGS
      }
    }));

    const responseText = result.text;
    if (!responseText) return [];
    return JSON.parse(responseText) as SmartAction[];
  } catch (e) {
    // Apenas loga erro de ações automáticas para não bloquear UX, mas o retry já tentou resolver
    console.error("Erro ao gerar ações (Silencioso):", e);
    return [];
  }
};

/**
 * Otimização de texto (Legado/Atalho).
 */
export const smartOptimize = async (input: string): Promise<ConversionResult> => {
  try {
    const result = await retryWithBackoff(() => ai.models.generateContent({
      model: MODELS.FAST,
      contents: [{ role: 'user', parts: [{ text: `
        Atue como um editor profissional. Otimize o texto a seguir para clareza e correção, mantendo o tom profissional.
        ${CLEAN_TEXT_RULE}
        Texto: "${input}"
      ` }] }],
      config: {
        temperature: 0.4, 
        safetySettings: SAFETY_SETTINGS
      }
    }));
    return { text: result.text || "Erro na otimização." };
  } catch (error) {
    handleApiError(error);
    return { text: "" };
  }
};

/**
 * Compactação de texto.
 */
export const compactText = async (input: string): Promise<ConversionResult> => {
  try {
    const result = await retryWithBackoff(() => ai.models.generateContent({
      model: MODELS.FAST,
      contents: [{ role: 'user', parts: [{ text: `
        Resuma este texto em tópicos curtos ou um parágrafo.
        ${CLEAN_TEXT_RULE}
        Texto: "${input}"
      ` }] }],
      config: {
        ...GENERATION_CONFIG.DETERMINISTIC,
        safetySettings: SAFETY_SETTINGS
      }
    }));
    return { text: result.text || "Erro na compactação." };
  } catch (error) {
    handleApiError(error);
    return { text: "" };
  }
};

/**
 * Análise crítica.
 */
export const analyzeText = async (input: string): Promise<ConversionResult> => {
  try {
    const result = await retryWithBackoff(() => ai.models.generateContent({
      model: MODELS.SMART,
      contents: [{ role: 'user', parts: [{ text: `
        Faça uma análise crítica detalhada deste texto. Identifique: 1. Pontos Fortes, 2. Pontos Fracos/Riscos, 3. Sugestões de Melhoria.
        ${CLEAN_TEXT_RULE}
        Texto: "${input}"
      ` }] }],
      config: {
        temperature: 0.3,
        safetySettings: SAFETY_SETTINGS
      }
    }));
    return { text: result.text || "Erro na análise." };
  } catch (error) {
    handleApiError(error);
    return { text: "" };
  }
};

/**
 * Transcrição de Áudio.
 */
export const transcribeAudio = async (audioBase64: string, mimeType: string): Promise<string> => {
  try {
    const result = await retryWithBackoff(() => ai.models.generateContent({
      model: MODELS.FAST,
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: mimeType, data: audioBase64 } },
            { text: `Transcreva este áudio palavra por palavra. Não resuma. Identifique falantes se houver. ${CLEAN_TEXT_RULE}` }
          ]
        }
      ],
      config: {
        temperature: 0.1, 
        safetySettings: SAFETY_SETTINGS
      }
    }));
    return result.text || "";
  } catch (error) {
    handleApiError(error);
    return "";
  }
};

/**
 * Transcrição de Imagem (OCR).
 */
export const transcribeImage = async (file: File): Promise<string> => {
  try {
    const imagePart = await fileToGenerativePart(file);
    const result = await retryWithBackoff(() => ai.models.generateContent({
      model: MODELS.FAST,
      contents: [
        {
          role: 'user',
          parts: [
            imagePart,
            { text: `Extraia todo o texto legível desta imagem. Mantenha a estrutura visual (quebras de linha). ${CLEAN_TEXT_RULE}` }
          ]
        }
      ],
      config: {
        ...GENERATION_CONFIG.DETERMINISTIC,
        safetySettings: SAFETY_SETTINGS
      }
    }));
    return result.text || "";
  } catch (error) {
    handleApiError(error);
    return "";
  }
};
