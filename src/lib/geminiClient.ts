import { AIProviderId, AspectRatioOption, GeminiModelId } from '../types/rpg';

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

export interface ChatResponse {
  text: string;
  thoughtSummary: string;
  model: string;
  estimatedTokens: number;
}

export interface AuditIssue {
  severity: string;
  category: string;
  description: string;
  recommendation: string;
}

export interface ContinuityAuditResult {
  overallStatus: string;
  summary: string;
  issues: AuditIssue[];
}

export interface ExtractedMemoriesResult {
  proposedMemories: Array<{
    title: string;
    content: string;
    memoryType: string;
    fictionalDate?: string;
    locationName?: string;
    consequences?: string;
  }>;
  conflicts: Array<{
    existingTitle: string;
    newClaim: string;
    explanation: string;
  }>;
}

export interface SceneSyncResult {
  currentLocation?: string;
  fictionalDate?: string;
  fictionalTime?: string;
  elapsedTime?: string;
  lastEventSummary: string;
  newMemories: Array<{
    title: string;
    content: string;
    memoryType: string;
    fictionalDate?: string;
    locationName?: string;
    consequences?: string;
  }>;
  openMysteries?: string[];
  pendingThreads?: string[];
  conflicts: Array<{
    existingTitle: string;
    newClaim: string;
    explanation: string;
  }>;
}

async function parseError(res: Response): Promise<never> {
  let msg = `Erro HTTP ${res.status}`;
  try {
    const data = await res.json();
    if (data?.error) msg = data.error;
  } catch {
    // ignore parse failure
  }
  throw new Error(msg);
}

export async function generateChatReply(params: {
  provider?: AIProviderId;
  externalModelId?: string;
  customBaseUrl?: string;
  model: GeminiModelId;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  systemInstruction: string;
  history: ChatTurnInput[];
  userMessage: string;
  signal?: AbortSignal;
}): Promise<ChatResponse> {
  const { signal, ...body } = params;
  const res = await fetch('/api/gemini/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) return parseError(res);
  return res.json();
}

export async function streamChatReply(
  params: {
    provider?: AIProviderId;
    externalModelId?: string;
    customBaseUrl?: string;
    model: GeminiModelId;
    thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
    systemInstruction: string;
    history: ChatTurnInput[];
    userMessage: string;
  },
  callbacks: {
    onDelta: (chunk: string) => void;
    onThought?: (chunk: string) => void;
  },
  signal?: AbortSignal
): Promise<ChatResponse> {
  const res = await fetch('/api/gemini/chat-stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });
  if (!res.ok) return parseError(res);
  if (!res.body) throw new Error('Stream indisponível no navegador.');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResponse: ChatResponse | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const lines = part.split('\n');
      let eventType = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventType = line.slice(6).trim();
        else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      const payload = JSON.parse(dataStr);
      if (eventType === 'delta' && payload.text) {
        callbacks.onDelta(payload.text);
      } else if (eventType === 'thought' && payload.text && callbacks.onThought) {
        callbacks.onThought(payload.text);
      } else if (eventType === 'done') {
        finalResponse = payload as ChatResponse;
      } else if (eventType === 'error') {
        throw new Error(payload.error || 'Erro no streaming Gemini.');
      }
    }
  }

  if (!finalResponse) {
    throw new Error('Conexão encerrada antes da conclusão da resposta.');
  }
  return finalResponse;
}

export async function generateSceneImage(params: {
  prompt: string;
  aspectRatio: AspectRatioOption;
  imageSize?: '1K' | '2K' | '4K';
}): Promise<{ dataUrl: string; mimeType: string; aspectRatio: AspectRatioOption; model: string }> {
  const res = await fetch('/api/gemini/image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) return parseError(res);
  return res.json();
}

export async function runContinuityAudit(params: {
  context: string;
  prompt: string;
}): Promise<{ result: ContinuityAuditResult; model: string }> {
  const res = await fetch('/api/gemini/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task: 'audit', ...params }),
  });
  if (!res.ok) return parseError(res);
  return res.json();
}

export async function extractMemoriesAndConflicts(params: {
  context: string;
  prompt: string;
}): Promise<{ result: ExtractedMemoriesResult; model: string }> {
  const res = await fetch('/api/gemini/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task: 'extract_memories', ...params }),
  });
  if (!res.ok) return parseError(res);
  return res.json();
}

export async function syncSceneState(params: {
  context: string;
  prompt: string;
}): Promise<{ result: SceneSyncResult; model: string }> {
  const res = await fetch('/api/gemini/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task: 'sync_scene', ...params }),
  });
  if (!res.ok) return parseError(res);
  return res.json();
}

export async function generateSessionSummary(params: {
  context: string;
  prompt: string;
}): Promise<{ result: string; model: string }> {
  const res = await fetch('/api/gemini/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task: 'summarize_session', ...params }),
  });
  if (!res.ok) return parseError(res);
  return res.json();
}

export async function extractDocumentWithGemini(params: {
  base64Data: string;
  mimeType: string;
  fileName: string;
}): Promise<{ text: string; model: string }> {
  const res = await fetch('/api/gemini/extract-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) return parseError(res);
  return res.json();
}

export type AssistCreateEntityType =
  | 'universe'
  | 'character'
  | 'lore'
  | 'location'
  | 'organization'
  | 'document'
  | 'memory'
  | 'campaign'
  | 'event';

export async function assistCreateContent<T = Record<string, unknown>>(params: {
  entityType: AssistCreateEntityType;
  prompt: string;
  universeContext?: string;
  includeStarterPack?: boolean;
}): Promise<{ result: T; model: string }> {
  const res = await fetch('/api/gemini/assist-create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) return parseError(res);
  return res.json();
}

export interface ArchitectAttachmentInput {
  name: string;
  kind: 'image' | 'pdf' | 'audio' | 'text';
  mimeType: string;
  base64Data?: string;
  extractedText?: string;
}

export interface ArchitectFormField {
  id: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'multiselect';
  placeholder?: string;
  options?: string[];
  defaultValue?: string;
}

export interface ArchitectForm {
  title: string;
  description?: string;
  fields: ArchitectFormField[];
}

export interface ArchitectDraftPack {
  universe: {
    name?: string;
    genre?: string;
    theme?: string;
    visualStyle?: string;
    language?: string;
    setting?: string;
    historicalPeriod?: string;
    realismLevel?: string;
    originType?: string;
    originWork?: string;
    description?: string;
    generalInfo?: string;
    specificRules?: string;
  };
  characters: Array<{
    name: string;
    displayName: string;
    controlType: string;
    occupation: string;
    speechTag?: string;
    accentColor?: string;
    appearance?: string;
    personality: string;
    biography: string;
    secrets?: string;
  }>;
  locations: Array<{
    name: string;
    kind: string;
    description: string;
    atmosphere?: string;
  }>;
  loreEntries: Array<{
    title: string;
    category: string;
    summary: string;
    content: string;
    importance?: string;
  }>;
  campaign: {
    name: string;
    description: string;
    currentLocation: string;
    fictionalDate?: string;
    fictionalTime?: string;
    objectives?: string[];
    openMysteries?: string[];
    openingNarration: string;
  };
}

export interface UniverseArchitectResponse {
  reply: string;
  analysisHighlights?: string[];
  readyToCreate: boolean;
  shouldShowForm: boolean;
  form?: ArchitectForm;
  draftPack?: ArchitectDraftPack;
}

export async function runUniverseArchitectTurn(params: {
  history: ChatTurnInput[];
  message: string;
  attachments: ArchitectAttachmentInput[];
  currentDraft: ArchitectDraftPack | null;
  requestMode?: 'chat' | 'request_form' | 'finalize';
}): Promise<{ result: UniverseArchitectResponse; model: string }> {
  const res = await fetch('/api/gemini/universe-architect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) return parseError(res);
  return res.json();
}
