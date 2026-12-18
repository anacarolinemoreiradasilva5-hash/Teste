import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    timeout: 180_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ALLOWED_TEXT_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
]);

const ALLOWED_ASPECT_RATIOS = new Set([
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
  '21:9',
]);

function mapGeminiError(err: unknown): { status: number; code: string; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (!process.env.GEMINI_API_KEY || lower.includes('api_key_invalid') || lower.includes('api key')) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      message: 'Chave da API Gemini ausente ou inválida. Verifique sua chave no painel Settings > Secrets.',
    };
  }
  if (lower.includes('permission_denied') || lower.includes('403') || lower.includes('paid')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Este modelo requer uma chave de API compatível (tier pago) configurada em Settings > Secrets, ou selecione gemini-4-hydrogen / gemini-3.5-flash-lite.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'Limite de cota da API Gemini atingido no momento. Tente novamente em instantes ou use uma chave com faturamento ativo em Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      code: 'NOT_FOUND',
      message: `Modelo ou recurso não encontrado na API Gemini: ${rawMessage}`,
    };
  }

  return {
    status: 500,
    code: 'GEMINI_ERROR',
    message: rawMessage || 'Erro inesperado ao consultar a API Gemini.',
  };
}

function extractThoughtSummary(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const chunks: string[] = [];
  for (const step of steps) {
    if (step && typeof step === 'object' && (step as { type?: string }).type === 'thought') {
      const summary = (step as { summary?: Array<{ type?: string; text?: string }> }).summary;
      if (Array.isArray(summary)) {
        const text = summary
          .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
          .map((c) => c.text)
          .join('');
        if (text) chunks.push(text);
      }
    }
  }
  return chunks.join('\n').trim();
}

function buildConversationInput(
  history: Array<{ role: 'user' | 'model'; text: string }>,
  userMessage: string
) {
  const cleanedHistory = (Array.isArray(history) ? history : [])
    .filter((turn) => turn && typeof turn.text === 'string' && turn.text.trim().length > 0)
    .slice(-28);

  if (cleanedHistory.length === 0) {
    return userMessage;
  }

  const turns = cleanedHistory.map((turn) => ({
    type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
    content: [{ type: 'text' as const, text: turn.text }],
  }));

  turns.push({
    type: 'user_input' as const,
    content: [{ type: 'text' as const, text: userMessage }],
  });

  return turns;
}

function resolveGenerationConfig(model: string, requestedThinking?: string) {
  if (model === 'gemini-4-carbon') {
    return { thinking_level: 'high' as const };
  }
  if (model === 'gemini-3.5-flash-lite') {
    return { thinking_level: 'minimal' as const };
  }
  if (requestedThinking === 'low' || requestedThinking === 'medium' || requestedThinking === 'high') {
    return { thinking_level: requestedThinking as 'low' | 'medium' | 'high' };
  }
  return undefined;
}

type ExternalProviderId = 'openrouter' | 'groq' | 'other';

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '::1' ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80')
  ) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

function validatePublicHttpsUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('Informe uma URL HTTPS válida para o provedor externo.');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL da API externa inválida.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('A URL do provedor externo deve usar protocolo HTTPS.');
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new Error('Endereços locais ou privados não são permitidos para a API externa.');
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (!cleanPath) {
    parsed.pathname = '/v1/chat/completions';
  } else if (cleanPath.endsWith('/v1')) {
    parsed.pathname = `${cleanPath}/chat/completions`;
  }
  return parsed.toString();
}

function resolveExternalProviderConfig(
  provider: ExternalProviderId,
  externalModelId?: unknown,
  customBaseUrl?: unknown
): { endpoint: string; apiKey: string; modelName: string; headers: Record<string, string> } {
  const requestedModel = typeof externalModelId === 'string' ? externalModelId.trim() : '';

  if (provider === 'openrouter') {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim() || '';
    if (!apiKey) {
      throw new Error(
        'Chave OPENROUTER_API_KEY não configurada no servidor. Adicione-a em Settings > Secrets para usar o Router (OpenRouter).'
      );
    }
    return {
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey,
      modelName: requestedModel || 'openai/gpt-4o-mini',
      headers: {
        'HTTP-Referer': process.env.APP_URL || 'https://nyxis-chronicles.app',
        'X-Title': 'Nyxis Chronicles',
      },
    };
  }

  if (provider === 'groq') {
    const apiKey = process.env.GROQ_API_KEY?.trim() || '';
    if (!apiKey) {
      throw new Error(
        'Chave GROQ_API_KEY não configurada no servidor. Adicione-a em Settings > Secrets para usar o Groq.'
      );
    }
    return {
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey,
      modelName: requestedModel || 'llama-3.3-70b-versatile',
      headers: {},
    };
  }

  const endpoint = validatePublicHttpsUrl(customBaseUrl);
  const apiKey = process.env.CUSTOM_AI_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new Error(
      'Chave CUSTOM_AI_API_KEY não configurada no servidor. Adicione-a em Settings > Secrets para usar Outras APIs.'
    );
  }
  return {
    endpoint,
    apiKey,
    modelName: requestedModel || 'gpt-4o-mini',
    headers: {},
  };
}

function buildOpenAIMessages(
  systemInstruction: string,
  history: Array<{ role: 'user' | 'model'; text: string }>,
  userMessage: string
) {
  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
  if (systemInstruction.trim()) {
    messages.push({ role: 'system', content: systemInstruction });
  }
  const cleanedHistory = (Array.isArray(history) ? history : [])
    .filter((turn) => turn && typeof turn.text === 'string' && turn.text.trim().length > 0)
    .slice(-28);
  for (const turn of cleanedHistory) {
    messages.push({
      role: turn.role === 'user' ? 'user' : 'assistant',
      content: turn.text,
    });
  }
  messages.push({ role: 'user', content: userMessage });
  return messages;
}

async function callOpenAICompatibleChat(params: {
  provider: ExternalProviderId;
  externalModelId?: unknown;
  customBaseUrl?: unknown;
  systemInstruction: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  userMessage: string;
}): Promise<{ text: string; model: string }> {
  const cfg = resolveExternalProviderConfig(
    params.provider,
    params.externalModelId,
    params.customBaseUrl
  );
  const response = await fetch(cfg.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
      ...cfg.headers,
    },
    body: JSON.stringify({
      model: cfg.modelName,
      messages: buildOpenAIMessages(params.systemInstruction, params.history, params.userMessage),
      stream: false,
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Provedor ${params.provider} retornou HTTP ${response.status}${errText ? `: ${errText.slice(0, 200)}` : ''}`
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
  };
  const rawContent = data?.choices?.[0]?.message?.content;
  const text = Array.isArray(rawContent)
    ? rawContent.map((part) => part?.text || '').join('')
    : typeof rawContent === 'string'
      ? rawContent
      : '';

  return { text, model: `${params.provider}:${cfg.modelName}` };
}

async function streamOpenAICompatibleChat(
  params: {
    provider: ExternalProviderId;
    externalModelId?: unknown;
    customBaseUrl?: unknown;
    systemInstruction: string;
    history: Array<{ role: 'user' | 'model'; text: string }>;
    userMessage: string;
  },
  onDelta: (chunk: string) => void
): Promise<{ text: string; model: string }> {
  const cfg = resolveExternalProviderConfig(
    params.provider,
    params.externalModelId,
    params.customBaseUrl
  );
  const response = await fetch(cfg.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
      ...cfg.headers,
    },
    body: JSON.stringify({
      model: cfg.modelName,
      messages: buildOpenAIMessages(params.systemInstruction, params.history, params.userMessage),
      stream: true,
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Provedor ${params.provider} retornou HTTP ${response.status}${errText ? `: ${errText.slice(0, 200)}` : ''}`
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if (!response.body || contentType.includes('application/json')) {
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data?.choices?.[0]?.message?.content || '';
    if (text) onDelta(text);
    return { text, model: `${params.provider}:${cfg.modelName}` };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payloadStr = line.slice(5).trim();
      if (!payloadStr || payloadStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payloadStr) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const deltaText = parsed?.choices?.[0]?.delta?.content;
        if (typeof deltaText === 'string' && deltaText.length > 0) {
          fullText += deltaText;
          onDelta(deltaText);
        }
      } catch {
        // ignore partial keepalive JSON
      }
    }
  }

  return { text: fullText, model: `${params.provider}:${cfg.modelName}` };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasKey: Boolean(process.env.GEMINI_API_KEY),
      providers: {
        gemini: Boolean(process.env.GEMINI_API_KEY),
        openrouter: Boolean(process.env.OPENROUTER_API_KEY),
        groq: Boolean(process.env.GROQ_API_KEY),
        other: Boolean(process.env.CUSTOM_AI_API_KEY),
      },
    });
  });

  // Geração de turno de chat (JSON)
  app.post('/api/gemini/chat', async (req: Request, res: Response) => {
    try {
      const {
        provider = 'gemini',
        externalModelId,
        customBaseUrl,
        model = 'gemini-4-hydrogen',
        thinkingLevel,
        systemInstruction = '',
        history = [],
        userMessage = '',
      } = req.body ?? {};

      if (typeof userMessage !== 'string' || !userMessage.trim()) {
        res.status(400).json({ error: 'Mensagem de entrada vazia.', code: 'BAD_REQUEST' });
        return;
      }

      if (provider === 'openrouter' || provider === 'groq' || provider === 'other') {
        try {
          const ext = await callOpenAICompatibleChat({
            provider,
            externalModelId,
            customBaseUrl,
            systemInstruction: typeof systemInstruction === 'string' ? systemInstruction : '',
            history,
            userMessage,
          });
          const estimatedTokens = Math.ceil(
            ((typeof systemInstruction === 'string' ? systemInstruction.length : 0) +
              userMessage.length +
              ext.text.length) /
              4
          );
          res.json({
            text: ext.text,
            thoughtSummary: '',
            model: ext.model,
            estimatedTokens,
          });
        } catch (extErr) {
          res.status(400).json({
            error: extErr instanceof Error ? extErr.message : String(extErr),
            code: 'EXTERNAL_PROVIDER_ERROR',
          });
        }
        return;
      }

      const selectedModel = ALLOWED_TEXT_MODELS.has(model) ? model : 'gemini-4-hydrogen';
      const generationConfig = resolveGenerationConfig(selectedModel, thinkingLevel);
      const input = buildConversationInput(history, userMessage);

      const interaction = await ai.interactions.create({
        model: selectedModel,
        input,
        system_instruction: typeof systemInstruction === 'string' ? systemInstruction : undefined,
        generation_config: generationConfig,
        store: false,
      });

      const text = interaction.output_text ?? '';
      const thoughtSummary = extractThoughtSummary(interaction.steps);
      const estimatedTokens = Math.ceil(
        ((typeof systemInstruction === 'string' ? systemInstruction.length : 0) +
          userMessage.length +
          text.length) /
          4
      );

      res.json({
        text,
        thoughtSummary,
        model: selectedModel,
        estimatedTokens,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Geração de turno de chat com Streaming SSE
  app.post('/api/gemini/chat-stream', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const {
        provider = 'gemini',
        externalModelId,
        customBaseUrl,
        model = 'gemini-4-hydrogen',
        thinkingLevel,
        systemInstruction = '',
        history = [],
        userMessage = '',
      } = req.body ?? {};

      if (typeof userMessage !== 'string' || !userMessage.trim()) {
        sendEvent('error', { error: 'Mensagem vazia.', code: 'BAD_REQUEST' });
        res.end();
        return;
      }

      if (provider === 'openrouter' || provider === 'groq' || provider === 'other') {
        try {
          const ext = await streamOpenAICompatibleChat(
            {
              provider,
              externalModelId,
              customBaseUrl,
              systemInstruction: typeof systemInstruction === 'string' ? systemInstruction : '',
              history,
              userMessage,
            },
            (chunk) => sendEvent('delta', { text: chunk })
          );
          const estimatedTokens = Math.ceil(
            ((typeof systemInstruction === 'string' ? systemInstruction.length : 0) +
              userMessage.length +
              ext.text.length) /
              4
          );
          sendEvent('done', {
            text: ext.text,
            thoughtSummary: '',
            model: ext.model,
            estimatedTokens,
          });
        } catch (extErr) {
          sendEvent('error', {
            error: extErr instanceof Error ? extErr.message : String(extErr),
            code: 'EXTERNAL_PROVIDER_ERROR',
          });
        }
        res.end();
        return;
      }

      const selectedModel = ALLOWED_TEXT_MODELS.has(model) ? model : 'gemini-4-hydrogen';
      const generationConfig = resolveGenerationConfig(selectedModel, thinkingLevel);
      const input = buildConversationInput(history, userMessage);

      const stream = await ai.interactions.create({
        model: selectedModel,
        input,
        system_instruction: typeof systemInstruction === 'string' ? systemInstruction : undefined,
        generation_config: generationConfig,
        stream: true,
        store: false,
      });

      let fullText = '';
      let thoughtSummary = '';

      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta) {
          if (event.delta.type === 'text' && event.delta.text) {
            fullText += event.delta.text;
            sendEvent('delta', { text: event.delta.text });
          } else if (event.delta.type === 'thought_summary' && event.delta.content) {
            const c = event.delta.content as { type?: string; text?: string };
            if (c.type === 'text' && c.text) {
              thoughtSummary += c.text;
              sendEvent('thought', { text: c.text });
            }
          }
        }
      }

      const estimatedTokens = Math.ceil(
        ((typeof systemInstruction === 'string' ? systemInstruction.length : 0) +
          userMessage.length +
          fullText.length) /
          4
      );

      sendEvent('done', {
        text: fullText,
        thoughtSummary,
        model: selectedModel,
        estimatedTokens,
      });
      res.end();
    } catch (err) {
      const mapped = mapGeminiError(err);
      sendEvent('error', { error: mapped.message, code: mapped.code });
      res.end();
    }
  });

  // Geração de imagem de cena / retrato com gemini-nano-banana-3 e proporções configuráveis
  app.post('/api/gemini/image', async (req: Request, res: Response) => {
    try {
      const { prompt = '', aspectRatio = '16:9', imageSize = '1K' } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Descreva a cena ou personagem para gerar a imagem.', code: 'BAD_REQUEST' });
        return;
      }

      const safeRatio = ALLOWED_ASPECT_RATIOS.has(aspectRatio) ? aspectRatio : '16:9';
      const safeSize = imageSize === '2K' || imageSize === '4K' ? imageSize : '1K';

      const interaction = await ai.interactions.create({
        model: 'gemini-nano-banana-3',
        input: prompt.trim(),
        response_format: {
          type: 'image',
          aspect_ratio: safeRatio as '1:1' | '2:3' | '3:2' | '3:4' | '4:3' | '9:16' | '16:9' | '21:9',
          image_size: safeSize,
        },
        store: false,
      });

      const img = interaction.output_image;
      if (!img?.data) {
        res.status(502).json({ error: 'O modelo não retornou dados de imagem.', code: 'EMPTY_IMAGE' });
        return;
      }

      const mimeType = img.mime_type || 'image/png';
      res.json({
        dataUrl: `data:${mimeType};base64,${img.data}`,
        mimeType,
        aspectRatio: safeRatio,
        model: 'gemini-nano-banana-3',
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Análises estruturadas: memória automática, conflitos, auditoria de continuidade e resumo de sessão
  app.post('/api/gemini/analyze', async (req: Request, res: Response) => {
    try {
      const { task, prompt, context } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Conteúdo insuficiente para análise.', code: 'BAD_REQUEST' });
        return;
      }

      if (task === 'audit') {
        const interaction = await ai.interactions.create({
          model: 'gemini-4-carbon',
          input: `${context ? `CONTEXTO DO UNIVERSO E CAMPANHA:\n${context}\n\n` : ''}${prompt}`,
          system_instruction:
            'Você é um auditor rigoroso de continuidade narrativa para RPGs. Analise contradições de fatos, erros de localização, quebra de conhecimento individual dos personagens, desvios de personalidade, lacunas temporais e violações de autonomia do jogador. Responda exclusivamente em JSON válido no idioma português.',
          generation_config: { thinking_level: 'high' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                overallStatus: { type: 'string', description: 'ok, atencao ou critico' },
                summary: { type: 'string' },
                issues: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      severity: { type: 'string' },
                      category: { type: 'string' },
                      description: { type: 'string' },
                      recommendation: { type: 'string' },
                    },
                    required: ['severity', 'category', 'description', 'recommendation'],
                  },
                },
              },
              required: ['overallStatus', 'summary', 'issues'],
            },
          },
          store: false,
        });

        const raw = interaction.output_text?.trim() || '{}';
        res.json({ result: JSON.parse(raw), model: 'gemini-4-carbon' });
        return;
      }

      if (task === 'extract_memories') {
        const interaction = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: `${context ? `MEMÓRIAS E CONTEXTO ATUAL:\n${context}\n\n` : ''}${prompt}`,
          system_instruction:
            'Extraia acontecimentos importantes da cena recente e detecte possíveis contradições com memórias existentes. Retorne JSON válido em português.',
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                proposedMemories: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      content: { type: 'string' },
                      memoryType: { type: 'string' },
                      fictionalDate: { type: 'string' },
                      locationName: { type: 'string' },
                      consequences: { type: 'string' },
                    },
                    required: ['title', 'content', 'memoryType'],
                  },
                },
                conflicts: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      existingTitle: { type: 'string' },
                      newClaim: { type: 'string' },
                      explanation: { type: 'string' },
                    },
                    required: ['existingTitle', 'newClaim', 'explanation'],
                  },
                },
              },
              required: ['proposedMemories', 'conflicts'],
            },
          },
          store: false,
        });

        const raw = interaction.output_text?.trim() || '{"proposedMemories":[],"conflicts":[]}';
        res.json({ result: JSON.parse(raw), model: 'gemini-3.5-flash-lite' });
        return;
      }

      if (task === 'sync_scene') {
        const interaction = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: `${context ? `ESTADO ATUAL E MEMÓRIAS EXISTENTES:\n${context}\n\n` : ''}${prompt}`,
          system_instruction:
            'Você é o cronista oficial de um RPG narrativo. Analise apenas a cena recente e extraia: (1) atualização objetiva de local, data/hora ficcional e resumo do último acontecimento (mantenha os valores atuais caso não tenham mudado); (2) até 4 novas memórias canônicas relevantes (sem duplicar as já existentes); (3) novos mistérios ou pendências abertas; (4) conflitos com o cânone existente. Retorne exclusivamente JSON válido em português.',
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                currentLocation: { type: 'string' },
                fictionalDate: { type: 'string' },
                fictionalTime: { type: 'string' },
                elapsedTime: { type: 'string' },
                lastEventSummary: { type: 'string' },
                newMemories: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      content: { type: 'string' },
                      memoryType: { type: 'string' },
                      fictionalDate: { type: 'string' },
                      locationName: { type: 'string' },
                      consequences: { type: 'string' },
                    },
                    required: ['title', 'content', 'memoryType'],
                  },
                },
                openMysteries: { type: 'array', items: { type: 'string' } },
                pendingThreads: { type: 'array', items: { type: 'string' } },
                conflicts: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      existingTitle: { type: 'string' },
                      newClaim: { type: 'string' },
                      explanation: { type: 'string' },
                    },
                    required: ['existingTitle', 'newClaim', 'explanation'],
                  },
                },
              },
              required: ['lastEventSummary', 'newMemories', 'conflicts'],
            },
          },
          store: false,
        });

        const raw =
          interaction.output_text?.trim() ||
          '{"lastEventSummary":"","newMemories":[],"openMysteries":[],"pendingThreads":[],"conflicts":[]}';
        res.json({ result: JSON.parse(raw), model: 'gemini-3.5-flash-lite' });
        return;
      }

      if (task === 'summarize_session') {
        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: `${context ? `CONTEXTO DA CAMPANHA:\n${context}\n\n` : ''}${prompt}`,
          system_instruction:
            'Crie um resumo estruturado da sessão em português preservando: acontecimentos principais, diálogos relevantes, decisões do usuário, mudanças de relacionamento, informações descobertas, estado atual dos personagens, localização, tempo decorrido e pendências narrativas.',
          store: false,
        });

        res.json({ result: interaction.output_text ?? '', model: 'gemini-4-hydrogen' });
        return;
      }

      res.status(400).json({ error: 'Tipo de análise não reconhecido.', code: 'BAD_REQUEST' });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Extração de texto de PDFs enviados pelo usuário
  app.post('/api/gemini/extract-document', async (req: Request, res: Response) => {
    try {
      const { base64Data, mimeType, fileName } = req.body ?? {};
      if (typeof base64Data !== 'string' || !base64Data) {
        res.status(400).json({ error: 'Arquivo inválido.', code: 'BAD_REQUEST' });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: [
          {
            type: 'document',
            mime_type: typeof mimeType === 'string' ? mimeType : 'application/pdf',
            data: base64Data,
          },
          {
            type: 'text',
            text: `Extraia fielmente todo o conteúdo textual e estrutural relevante do arquivo "${fileName || 'documento'}" em formato Markdown limpo, preservando títulos, listas, nomes próprios e regras.`,
          },
        ],
        store: false,
      });

      res.json({ text: interaction.output_text ?? '', model: 'gemini-3.5-flash-lite' });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Criação assistida por IA para Universos e demais conteúdos (personagens, lore, locais, facções, documentos, memórias, campanhas, eventos)
  app.post('/api/gemini/assist-create', async (req: Request, res: Response) => {
    try {
      const { entityType, prompt, universeContext = '', includeStarterPack = false } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Descreva sua ideia para a IA gerar o conteúdo.', code: 'BAD_REQUEST' });
        return;
      }

      const contextHeader = universeContext
        ? `CONTEXTO ISOLADO DO UNIVERSO ATIVO (respeite rigorosamente o cânone e não misture outros universos):\n${universeContext}\n\n`
        : '';

      if (entityType === 'universe') {
        const universeProps = {
          name: { type: 'string' },
          genre: { type: 'string' },
          theme: { type: 'string' },
          visualStyle: { type: 'string' },
          language: { type: 'string' },
          setting: { type: 'string' },
          historicalPeriod: { type: 'string' },
          realismLevel: { type: 'string' },
          originType: { type: 'string', description: 'original ou adapted' },
          originWork: { type: 'string' },
          description: { type: 'string' },
          generalInfo: { type: 'string' },
          specificRules: { type: 'string' },
        };

        const schema = includeStarterPack
          ? {
              type: 'object',
              properties: {
                universe: {
                  type: 'object',
                  properties: universeProps,
                  required: ['name', 'genre', 'description', 'generalInfo', 'specificRules'],
                },
                characters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      displayName: { type: 'string' },
                      controlType: { type: 'string', description: 'user ou ai' },
                      occupation: { type: 'string' },
                      speechTag: { type: 'string' },
                      accentColor: { type: 'string' },
                      appearance: { type: 'string' },
                      personality: { type: 'string' },
                      biography: { type: 'string' },
                      secrets: { type: 'string' },
                    },
                    required: ['name', 'displayName', 'controlType', 'occupation', 'personality', 'biography'],
                  },
                },
                locations: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      kind: { type: 'string' },
                      description: { type: 'string' },
                      atmosphere: { type: 'string' },
                    },
                    required: ['name', 'kind', 'description'],
                  },
                },
                loreEntries: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      category: { type: 'string' },
                      summary: { type: 'string' },
                      content: { type: 'string' },
                      importance: { type: 'string', description: 'critical, high, medium ou low' },
                    },
                    required: ['title', 'category', 'summary', 'content'],
                  },
                },
                campaign: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    description: { type: 'string' },
                    currentLocation: { type: 'string' },
                    fictionalDate: { type: 'string' },
                    fictionalTime: { type: 'string' },
                    objectives: { type: 'array', items: { type: 'string' } },
                    openMysteries: { type: 'array', items: { type: 'string' } },
                    openingNarration: { type: 'string' },
                  },
                  required: ['name', 'description', 'currentLocation', 'openingNarration'],
                },
              },
              required: ['universe', 'characters', 'locations', 'loreEntries', 'campaign'],
            }
          : {
              type: 'object',
              properties: universeProps,
              required: ['name', 'genre', 'description', 'generalInfo', 'specificRules'],
            };

        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: `${contextHeader}Ideia do usuário para o novo universo:\n${prompt.trim()}`,
          system_instruction: includeStarterPack
            ? 'Você é um arquiteto de mundos de RPG narrativo em português (Brasil). Crie um universo original, coeso e profundo a partir da ideia fornecida, incluindo 3 personagens marcantes (1 controlado pelo usuário e 2 pela IA), 2 locais atmosféricos, 2 verbetes fundamentais de lore e 1 campanha inicial com narração de abertura. Retorne apenas JSON válido.'
            : 'Você é um arquiteto de mundos de RPG narrativo em português (Brasil). Preencha todos os campos de definição de um universo ficcional coeso, original e envolvente a partir da ideia do usuário. Retorne apenas JSON válido.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
          store: false,
        });

        const raw = interaction.output_text?.trim() || '{}';
        res.json({ result: JSON.parse(raw), model: 'gemini-4-hydrogen' });
        return;
      }

      const schemasByType: Record<string, { sys: string; schema: Record<string, unknown> }> = {
        character: {
          sys: 'Crie uma ficha completa e coerente de personagem de RPG em português (Brasil) respeitando rigorosamente o universo ativo. Use cores hexadecimais válidas em accentColor (ex.: #8B5CF6). Retorne apenas JSON válido.',
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              displayName: { type: 'string' },
              controlType: { type: 'string', description: 'ai, user, shared, secondary ou temporary' },
              accentColor: { type: 'string' },
              speechTag: { type: 'string' },
              identification: {
                type: 'object',
                properties: {
                  nicknames: { type: 'string' },
                  age: { type: 'string' },
                  species: { type: 'string' },
                  nationality: { type: 'string' },
                  occupation: { type: 'string' },
                  affiliation: { type: 'string' },
                  role: { type: 'string' },
                  currentStatus: { type: 'string' },
                },
                required: ['occupation', 'role'],
              },
              appearance: {
                type: 'object',
                properties: {
                  height: { type: 'string' },
                  build: { type: 'string' },
                  hair: { type: 'string' },
                  eyes: { type: 'string' },
                  scars: { type: 'string' },
                  attire: { type: 'string' },
                  distinctiveFeatures: { type: 'string' },
                },
                required: ['hair', 'eyes', 'attire'],
              },
              personality: {
                type: 'object',
                properties: {
                  dominantTraits: { type: 'string' },
                  virtues: { type: 'string' },
                  flaws: { type: 'string' },
                  fears: { type: 'string' },
                  motivations: { type: 'string' },
                  speechPattern: { type: 'string' },
                  conflictBehavior: { type: 'string' },
                },
                required: ['dominantTraits', 'motivations', 'speechPattern'],
              },
              history: {
                type: 'object',
                properties: {
                  biography: { type: 'string' },
                  secrets: { type: 'string' },
                  goals: { type: 'string' },
                },
                required: ['biography', 'goals'],
              },
            },
            required: ['name', 'displayName', 'controlType', 'identification', 'appearance', 'personality', 'history'],
          },
        },
        lore: {
          sys: 'Crie um verbete rico para a enciclopédia do universo em português (Brasil). Em classification use apenas: confirmed_canon, user_established, experimental, hypothesis, plausible_inference ou unresolved_mystery. Em importance use: critical, high, medium ou low. Retorne apenas JSON válido.',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              category: { type: 'string' },
              classification: { type: 'string' },
              importance: { type: 'string' },
              summary: { type: 'string' },
              content: { type: 'string' },
              keywords: { type: 'array', items: { type: 'string' } },
            },
            required: ['title', 'category', 'classification', 'importance', 'summary', 'content'],
          },
        },
        location: {
          sys: 'Crie um local/cenário detalhado e atmosférico em português (Brasil) coerente com o universo ativo. Retorne apenas JSON válido.',
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              kind: { type: 'string' },
              description: { type: 'string' },
              atmosphere: { type: 'string' },
            },
            required: ['name', 'kind', 'description', 'atmosphere'],
          },
        },
        organization: {
          sys: 'Crie uma organização, ordem, guilda ou facção coerente com o universo ativo em português (Brasil). Retorne apenas JSON válido.',
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              kind: { type: 'string' },
              alignment: { type: 'string' },
              description: { type: 'string' },
              goals: { type: 'string' },
            },
            required: ['name', 'kind', 'description', 'goals'],
          },
        },
        document: {
          sys: 'Redija um documento oficial ou texto de referência completo em Markdown em português (Brasil) compatível com o universo ativo. Retorne apenas JSON válido.',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              folder: { type: 'string' },
              extractedContent: { type: 'string' },
              priority: { type: 'integer' },
            },
            required: ['title', 'folder', 'extractedContent', 'priority'],
          },
        },
        memory: {
          sys: 'Crie uma memória estruturada de longo prazo em português (Brasil). Em memoryType use: universe, character, campaign, conversation, permanent ou temporary. Retorne apenas JSON válido.',
          schema: {
            type: 'object',
            properties: {
              memoryType: { type: 'string' },
              title: { type: 'string' },
              content: { type: 'string' },
              fictionalDate: { type: 'string' },
              locationName: { type: 'string' },
              consequences: { type: 'string' },
            },
            required: ['memoryType', 'title', 'content'],
          },
        },
        campaign: {
          sys: 'Crie uma campanha de RPG estruturada em português (Brasil) dentro do universo ativo. Retorne apenas JSON válido.',
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              description: { type: 'string' },
              currentLocation: { type: 'string' },
              fictionalDate: { type: 'string' },
              fictionalTime: { type: 'string' },
              objectives: { type: 'array', items: { type: 'string' } },
              openMysteries: { type: 'array', items: { type: 'string' } },
              lastEventSummary: { type: 'string' },
              particularRules: { type: 'string' },
            },
            required: ['name', 'description', 'currentLocation', 'fictionalDate', 'fictionalTime'],
          },
        },
        event: {
          sys: 'Crie um evento cronológico marcante em português (Brasil). Em eventType use apenas: major, secondary, location_change, encounter, conflict, relationship_shift, revelation ou consequence. Retorne apenas JSON válido.',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              eventType: { type: 'string' },
              fictionalDate: { type: 'string' },
              fictionalTime: { type: 'string' },
              locationName: { type: 'string' },
              description: { type: 'string' },
              consequences: { type: 'string' },
            },
            required: ['title', 'eventType', 'fictionalDate', 'description'],
          },
        },
      };

      const spec = schemasByType[String(entityType)];
      if (!spec) {
        res.status(400).json({ error: 'Tipo de conteúdo inválido para geração.', code: 'BAD_REQUEST' });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `${contextHeader}Solicitação do usuário (${entityType}):\n${prompt.trim()}`,
        system_instruction: spec.sys,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: spec.schema,
        },
        store: false,
      });

      const raw = interaction.output_text?.trim() || '{}';
      res.json({ result: JSON.parse(raw), model: 'gemini-4-hydrogen' });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Chat assistente interativo para criação de universos (com análise de arquivos/documentos e formulários dinâmicos)
  app.post('/api/gemini/universe-architect', async (req: Request, res: Response) => {
    try {
      const {
        history = [],
        message = '',
        attachments = [],
        currentDraft = null,
        requestMode = 'chat',
      } = req.body ?? {};

      const safeMessage = typeof message === 'string' ? message.trim() : '';
      const safeAttachments = Array.isArray(attachments) ? attachments : [];
      if (!safeMessage && safeAttachments.length === 0 && requestMode === 'chat') {
        res.status(400).json({ error: 'Envie uma mensagem ou anexe um arquivo para continuar.', code: 'BAD_REQUEST' });
        return;
      }

      type ArchitectContentBlock =
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
        | { type: 'audio'; mime_type: string; data: string };

      const currentBlocks: ArchitectContentBlock[] = [];

      for (const att of safeAttachments.slice(0, 6)) {
        if (!att || typeof att !== 'object') continue;
        const name = typeof att.name === 'string' ? att.name : 'arquivo';
        const kind = typeof att.kind === 'string' ? att.kind : 'text';
        const mimeType = typeof att.mimeType === 'string' ? att.mimeType : '';

        if (kind === 'image' && typeof att.base64Data === 'string' && att.base64Data) {
          currentBlocks.push({
            type: 'image',
            mime_type: mimeType || 'image/jpeg',
            data: att.base64Data,
          });
          currentBlocks.push({
            type: 'text',
            text: `[Imagem anexada pelo usuário: "${name}"]`,
          });
        } else if (kind === 'pdf' && typeof att.base64Data === 'string' && att.base64Data) {
          currentBlocks.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: att.base64Data,
          });
          currentBlocks.push({
            type: 'text',
            text: `[Documento PDF anexado pelo usuário: "${name}"]`,
          });
        } else if (kind === 'audio' && typeof att.base64Data === 'string' && att.base64Data) {
          currentBlocks.push({
            type: 'audio',
            mime_type: mimeType || 'audio/mpeg',
            data: att.base64Data,
          });
          currentBlocks.push({
            type: 'text',
            text: `[Áudio anexado pelo usuário: "${name}"]`,
          });
        } else if (typeof att.extractedText === 'string' && att.extractedText.trim()) {
          currentBlocks.push({
            type: 'text',
            text: `[Conteúdo extraído do documento "${name}"]:\n${att.extractedText.slice(0, 24000)}`,
          });
        }
      }

      const draftSummaryBlock = currentDraft
        ? `RASCUNHO ATUAL DO UNIVERSO EM CONSTRUÇÃO:\n${JSON.stringify(currentDraft).slice(0, 12000)}\n\n`
        : '';

      const modeInstruction =
        requestMode === 'request_form'
          ? 'O usuário solicitou explicitamente um formulário interativo agora. Crie um formulário útil (shouldShowForm: true) com 4 a 6 campos claros para coletar escolhas criativas ou detalhes faltantes deste universo.'
          : requestMode === 'finalize'
            ? 'O usuário deseja consolidar agora o rascunho completo do universo com base em toda a conversa e nos arquivos enviados. Preencha completamente draftPack (universo, 3 personagens, 2 locais, 2 verbetes de lore e 1 campanha inicial com narração de abertura) e defina readyToCreate: true.'
            : 'Responda naturalmente em português (Brasil), analise detalhadamente quaisquer arquivos/imagens/áudios anexados listando insights em analysisHighlights, atualize draftPack sempre que houver material suficiente (ou preserve/evolua o rascunho anterior), e gere um formulário interativo (shouldShowForm: true) sempre que fizer sentido coletar decisões estruturadas do usuário.';

      currentBlocks.push({
        type: 'text',
        text: `${draftSummaryBlock}${modeInstruction}\n\nMensagem do usuário: ${safeMessage || '(Arquivos anexados para análise)'}`,
      });

      const cleanedHistory = (Array.isArray(history) ? history : [])
        .filter((t) => t && typeof t.text === 'string' && t.text.trim().length > 0)
        .slice(-20);

      const input =
        cleanedHistory.length === 0
          ? currentBlocks
          : [
              ...cleanedHistory.map((turn) => ({
                type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
                content: [{ type: 'text' as const, text: String(turn.text) }],
              })),
              {
                type: 'user_input' as const,
                content: currentBlocks,
              },
            ];

      const architectSchema = {
        type: 'object',
        properties: {
          reply: { type: 'string' },
          analysisHighlights: {
            type: 'array',
            items: { type: 'string' },
          },
          readyToCreate: { type: 'boolean' },
          shouldShowForm: { type: 'boolean' },
          form: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              fields: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    label: { type: 'string' },
                    type: {
                      type: 'string',
                      description: 'text, textarea, select ou multiselect',
                    },
                    placeholder: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    defaultValue: { type: 'string' },
                  },
                  required: ['id', 'label', 'type'],
                },
              },
            },
            required: ['title', 'fields'],
          },
          draftPack: {
            type: 'object',
            properties: {
              universe: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  genre: { type: 'string' },
                  theme: { type: 'string' },
                  visualStyle: { type: 'string' },
                  language: { type: 'string' },
                  setting: { type: 'string' },
                  historicalPeriod: { type: 'string' },
                  realismLevel: { type: 'string' },
                  originType: { type: 'string', description: 'original ou adapted' },
                  originWork: { type: 'string' },
                  description: { type: 'string' },
                  generalInfo: { type: 'string' },
                  specificRules: { type: 'string' },
                },
                required: ['name', 'genre', 'description', 'generalInfo', 'specificRules'],
              },
              characters: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    displayName: { type: 'string' },
                    controlType: { type: 'string', description: 'user ou ai' },
                    occupation: { type: 'string' },
                    speechTag: { type: 'string' },
                    accentColor: { type: 'string' },
                    appearance: { type: 'string' },
                    personality: { type: 'string' },
                    biography: { type: 'string' },
                    secrets: { type: 'string' },
                  },
                  required: ['name', 'displayName', 'controlType', 'occupation', 'personality', 'biography'],
                },
              },
              locations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    kind: { type: 'string' },
                    description: { type: 'string' },
                    atmosphere: { type: 'string' },
                  },
                  required: ['name', 'kind', 'description'],
                },
              },
              loreEntries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    category: { type: 'string' },
                    summary: { type: 'string' },
                    content: { type: 'string' },
                    importance: { type: 'string', description: 'critical, high, medium ou low' },
                  },
                  required: ['title', 'category', 'summary', 'content'],
                },
              },
              campaign: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  description: { type: 'string' },
                  currentLocation: { type: 'string' },
                  fictionalDate: { type: 'string' },
                  fictionalTime: { type: 'string' },
                  objectives: { type: 'array', items: { type: 'string' } },
                  openMysteries: { type: 'array', items: { type: 'string' } },
                  openingNarration: { type: 'string' },
                },
                required: ['name', 'description', 'currentLocation', 'openingNarration'],
              },
            },
            required: ['universe', 'characters', 'locations', 'loreEntries', 'campaign'],
          },
        },
        required: ['reply', 'readyToCreate', 'shouldShowForm'],
      };

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input,
        system_instruction:
          'Você é o Arquiteto de Universos da plataforma Nyxis Chronicles, um assistente criativo especializado em RPG narrativo em português (Brasil). Você conversa com o criador, analisa arquivos enviados (PDFs, DOCX, textos, roteiros, tabelas JSON/CSV, imagens de mapas/personagens e áudios), extrai ideias e cânone desses arquivos, propõe formulários interativos práticos quando útil para o usuário preencher preferências ou detalhes, e constrói progressivamente o pacote completo do universo em draftPack. Retorne apenas JSON válido.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: architectSchema,
        },
        store: false,
      });

      const raw = interaction.output_text?.trim() || '{}';
      res.json({ result: JSON.parse(raw), model: 'gemini-4-hydrogen' });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nyxis Chronicles server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
