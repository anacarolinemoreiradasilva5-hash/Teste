import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardList,
  FileAudio,
  FileText,
  Image as ImageIcon,
  Layers,
  Paperclip,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  Campaign,
  Character,
  Conversation,
  ConversationBranch,
  DEFAULT_CHAT_THEME,
  LoreEntry,
  Universe,
  UniverseAttachment,
  UniverseDocument,
  UniverseLocation,
} from '../types/rpg';
import { makeId } from '../lib/firestoreService';
import { compressImageToDataUrl, parseImportedFile } from '../lib/exportImport';
import {
  ArchitectAttachmentInput,
  ArchitectDraftPack,
  ArchitectForm,
  runUniverseArchitectTurn,
} from '../lib/geminiClient';
import {
  ASSET_KAEL_AVATAR,
  ASSET_LYRA_AVATAR,
  ASSET_NOIR_COVER,
  ASSET_REN_AVATAR,
} from '../lib/seedStarterUniverse';

interface StagedAttachment extends ArchitectAttachmentInput {
  id: string;
  sizeLabel: string;
  previewDataUrl?: string;
}

interface ArchitectMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  attachments?: Array<{ name: string; kind: StagedAttachment['kind']; previewDataUrl?: string }>;
  analysisHighlights?: string[];
  form?: ArchitectForm;
  formSubmitted?: boolean;
  submittedSummary?: string;
}

export interface UniverseArchitectBundle {
  universe: Universe;
  characters: Character[];
  locations: UniverseLocation[];
  loreEntries: LoreEntry[];
  documents: UniverseDocument[];
  attachments: UniverseAttachment[];
  campaigns: Campaign[];
  conversations: Array<{
    conversation: Conversation;
    branches?: ConversationBranch[];
    messages: Array<{
      id: string;
      ownerId: string;
      universeId: string;
      conversationId: string;
      branchId: string;
      sequence: number;
      roleType: 'narrator';
      speakerName: string;
      content: string;
      pinned: boolean;
      isImportantEvent: boolean;
    }>;
  }>;
}

interface UniverseArchitectModalProps {
  uid: string;
  open: boolean;
  onClose: () => void;
  onCreateUniverseBundleWithAI: (bundle: UniverseArchitectBundle) => Promise<void>;
  onRecordAudit: (action: string, model: string, summary: string, estimatedTokens: number) => Promise<void>;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function prepareArchitectAttachment(file: File): Promise<StagedAttachment> {
  const id = makeId('att_stage');
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const sizeLabel = formatFileSize(file.size);

  if (file.type.startsWith('image/')) {
    const dataUrl = await compressImageToDataUrl(file, 960, 0.8);
    const base64Data = dataUrl.split(',')[1] || '';
    return {
      id,
      name: file.name,
      kind: 'image',
      mimeType: 'image/jpeg',
      base64Data,
      previewDataUrl: dataUrl,
      sizeLabel,
    };
  }

  if (ext === 'pdf' || file.type === 'application/pdf') {
    if (file.size > 8 * 1024 * 1024) {
      throw new Error(`O PDF "${file.name}" excede o limite de 8 MB para análise direta.`);
    }
    const buffer = await file.arrayBuffer();
    return {
      id,
      name: file.name,
      kind: 'pdf',
      mimeType: 'application/pdf',
      base64Data: arrayBufferToBase64(buffer),
      sizeLabel,
    };
  }

  if (file.type.startsWith('audio/')) {
    if (file.size > 8 * 1024 * 1024) {
      throw new Error(`O áudio "${file.name}" excede o limite de 8 MB.`);
    }
    const buffer = await file.arrayBuffer();
    return {
      id,
      name: file.name,
      kind: 'audio',
      mimeType: file.type || 'audio/mpeg',
      base64Data: arrayBufferToBase64(buffer),
      sizeLabel,
    };
  }

  const parsed = await parseImportedFile(file);
  return {
    id,
    name: file.name,
    kind: 'text',
    mimeType: file.type || 'text/plain',
    extractedText: parsed.extractedContent,
    sizeLabel,
  };
}

const InlineArchitectFormCard: React.FC<{
  form: ArchitectForm;
  submitted?: boolean;
  submittedSummary?: string;
  disabled?: boolean;
  onSubmit: (formattedAnswer: string) => void;
}> = ({ form, submitted, submittedSummary, disabled, onSubmit }) => {
  const [values, setValues] = useState<Record<string, string | string[]>>(() => {
    const init: Record<string, string | string[]> = {};
    for (const f of form.fields) {
      init[f.id] = f.type === 'multiselect' ? (f.defaultValue ? [f.defaultValue] : []) : f.defaultValue || '';
    }
    return init;
  });

  if (submitted) {
    return (
      <div className="mt-3 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs space-y-1">
        <p className="font-semibold text-emerald-300 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5" /> Formulário enviado: {form.title}
        </p>
        {submittedSummary && (
          <p className="text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap">{submittedSummary}</p>
        )}
      </div>
    );
  }

  const handleToggleMulti = (fieldId: string, option: string) => {
    setValues((prev) => {
      const curr = Array.isArray(prev[fieldId]) ? (prev[fieldId] as string[]) : [];
      const exists = curr.includes(option);
      return {
        ...prev,
        [fieldId]: exists ? curr.filter((o) => o !== option) : [...curr, option],
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lines: string[] = [];
    for (const f of form.fields) {
      const val = values[f.id];
      const str = Array.isArray(val) ? val.join(', ') : (val || '').trim();
      if (str) lines.push(`- ${f.label}: ${str}`);
    }
    if (lines.length === 0) return;
    onSubmit(`Respostas ao formulário "${form.title}":\n${lines.join('\n')}`);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-3 p-4 rounded-xl border border-violet-500/35 bg-[var(--bg-canvas)] space-y-3 text-xs"
    >
      <div className="space-y-0.5">
        <p className="font-bold text-sm text-violet-300 flex items-center gap-1.5">
          <ClipboardList className="w-4 h-4 shrink-0" />
          <span>{form.title}</span>
        </p>
        {form.description && <p className="text-[var(--text-secondary)]">{form.description}</p>}
      </div>

      <div className="space-y-3">
        {form.fields.map((field) => {
          const val = values[field.id];
          return (
            <div key={field.id} className="space-y-1.5">
              <label className="block font-medium text-[var(--text-primary)]">{field.label}</label>

              {field.type === 'textarea' && (
                <textarea
                  rows={2}
                  value={typeof val === 'string' ? val : ''}
                  onChange={(e) => setValues({ ...values, [field.id]: e.target.value })}
                  placeholder={field.placeholder || 'Escreva sua resposta...'}
                  className="w-full p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                />
              )}

              {field.type === 'text' && (
                <input
                  type="text"
                  value={typeof val === 'string' ? val : ''}
                  onChange={(e) => setValues({ ...values, [field.id]: e.target.value })}
                  placeholder={field.placeholder || 'Digite aqui...'}
                  className="w-full min-h-[38px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                />
              )}

              {field.type === 'select' && field.options && field.options.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {field.options.map((opt) => {
                    const selected = val === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setValues({ ...values, [field.id]: opt })}
                        className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs transition-colors cursor-pointer ${
                          selected
                            ? 'border-violet-500 bg-violet-600 text-white font-medium'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-violet-500/40'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {field.type === 'multiselect' && field.options && field.options.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {field.options.map((opt) => {
                    const arr = Array.isArray(val) ? val : [];
                    const checked = arr.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleToggleMulti(field.id, opt)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          checked
                            ? 'border-violet-500 bg-violet-600 text-white font-medium'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-violet-500/40'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="submit"
          disabled={disabled}
          className="min-h-[38px] px-4 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Enviar Respostas</span>
        </button>
      </div>
    </form>
  );
};

export const UniverseArchitectModal: React.FC<UniverseArchitectModalProps> = ({
  uid,
  open,
  onClose,
  onCreateUniverseBundleWithAI,
  onRecordAudit,
}) => {
  const [mobilePane, setMobilePane] = useState<'chat' | 'draft'>('chat');
  const [messages, setMessages] = useState<ArchitectMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: 'Olá! Sou o **Arquiteto de Universos**. Você pode conversar comigo livremente, enviar documentos e arquivos (PDF, DOCX, TXT, Markdown, JSON, CSV, imagens ou áudios) para eu analisar e transformar em cânone, ou pedir um formulário guiado para definirmos o mundo juntos.',
    },
  ]);
  const [input, setInput] = useState('');
  const [stagedAttachments, setStagedAttachments] = useState<StagedAttachment[]>([]);
  const [sentDocuments, setSentDocuments] = useState<Array<{ title: string; fileType: string; content: string }>>([]);
  const [sentImageAttachments, setSentImageAttachments] = useState<Array<{ label: string; dataUrl: string }>>([]);
  const [draftPack, setDraftPack] = useState<ArchitectDraftPack | null>(null);
  const [sending, setSending] = useState(false);
  const [savingUniverse, setSavingUniverse] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  if (!open) return null;

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const results: StagedAttachment[] = [];
    for (const file of Array.from(fileList).slice(0, 6)) {
      try {
        const prepared = await prepareArchitectAttachment(file);
        results.push(prepared);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    }
    if (results.length > 0) {
      setStagedAttachments((prev) => [...prev, ...results].slice(0, 6));
    }
  };

  const sendTurn = async (params: {
    userText: string;
    requestMode?: 'chat' | 'request_form' | 'finalize';
    formMessageIdToMark?: string;
    submittedSummary?: string;
  }) => {
    if (sending) return;
    const trimmed = params.userText.trim();
    const attachmentsToSend = params.requestMode === 'chat' || !params.requestMode ? stagedAttachments : [];

    if (!trimmed && attachmentsToSend.length === 0 && params.requestMode === 'chat') {
      return;
    }

    setSending(true);
    setError(null);

    const historyForApi = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, text: m.text }));

    const userDisplayText =
      trimmed ||
      (attachmentsToSend.length > 0
        ? `Analise os arquivos anexados (${attachmentsToSend.map((a) => a.name).join(', ')}) e proponha a estrutura do universo.`
        : 'Continue');

    const userMsg: ArchitectMessage = {
      id: makeId('arch_u'),
      role: 'user',
      text: userDisplayText,
      attachments: attachmentsToSend.map((a) => ({
        name: a.name,
        kind: a.kind,
        previewDataUrl: a.previewDataUrl,
      })),
    };

    setMessages((prev) => [
      ...prev.map((m) =>
        m.id === params.formMessageIdToMark
          ? { ...m, formSubmitted: true, submittedSummary: params.submittedSummary }
          : m
      ),
      userMsg,
    ]);

    if (attachmentsToSend.length > 0) {
      for (const att of attachmentsToSend) {
        if (att.kind === 'image' && att.previewDataUrl) {
          setSentImageAttachments((prev) => [...prev, { label: att.name, dataUrl: att.previewDataUrl! }]);
        } else if (att.extractedText) {
          setSentDocuments((prev) => [
            ...prev,
            {
              title: att.name,
              fileType: att.name.split('.').pop()?.toLowerCase() || 'txt',
              content: att.extractedText!,
            },
          ]);
        }
      }
      setStagedAttachments([]);
    }
    if (params.requestMode === 'chat' || !params.requestMode) {
      setInput('');
    }

    try {
      const res = await runUniverseArchitectTurn({
        history: historyForApi,
        message: userDisplayText,
        attachments: attachmentsToSend.map(({ name, kind, mimeType, base64Data, extractedText }) => ({
          name,
          kind,
          mimeType,
          base64Data,
          extractedText,
        })),
        currentDraft: draftPack,
        requestMode: params.requestMode || 'chat',
      });

      const r = res.result;
      if (r.draftPack?.universe?.name) {
        setDraftPack(r.draftPack);
      }

      if (r.analysisHighlights && r.analysisHighlights.length > 0 && attachmentsToSend.length > 0) {
        const pdfOrAudioNames = attachmentsToSend
          .filter((a) => a.kind === 'pdf' || a.kind === 'audio')
          .map((a) => a.name);
        if (pdfOrAudioNames.length > 0) {
          setSentDocuments((prev) => [
            ...prev,
            {
              title: `Análise IA · ${pdfOrAudioNames.join(', ')}`.slice(0, 140),
              fileType: 'md',
              content: r.analysisHighlights!.map((h) => `- ${h}`).join('\n'),
            },
          ]);
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: makeId('arch_m'),
          role: 'model',
          text: r.reply,
          analysisHighlights: r.analysisHighlights,
          form: r.shouldShowForm && r.form?.fields?.length ? r.form : undefined,
        },
      ]);

      await onRecordAudit(
        'Chat Arquiteto de Universos IA',
        res.model,
        r.draftPack?.universe?.name || userDisplayText.slice(0, 80),
        520
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const handleFinalizeAndCreate = async () => {
    if (!draftPack || savingUniverse) return;
    setSavingUniverse(true);
    setError(null);
    try {
      const univId = makeId('univ');
      const avatars = [ASSET_KAEL_AVATAR, ASSET_LYRA_AVATAR, ASSET_REN_AVATAR];
      const univ: Universe = {
        id: univId,
        ownerId: uid,
        name: (draftPack.universe.name || 'Novo Universo IA').slice(0, 120),
        description: (draftPack.universe.description || '').slice(0, 4000),
        coverImage: sentImageAttachments[0]?.dataUrl || ASSET_NOIR_COVER,
        backgroundImage: sentImageAttachments[0]?.dataUrl || ASSET_NOIR_COVER,
        genre: (draftPack.universe.genre || 'Fantasia').slice(0, 80),
        theme: draftPack.universe.theme || '',
        visualStyle: draftPack.universe.visualStyle || '',
        language: draftPack.universe.language || 'Português (Brasil)',
        setting: draftPack.universe.setting || '',
        historicalPeriod: draftPack.universe.historicalPeriod || '',
        realismLevel: draftPack.universe.realismLevel || 'Moderado',
        originType: draftPack.universe.originType === 'adapted' ? 'adapted' : 'original',
        originWork: draftPack.universe.originWork || '',
        generalInfo: draftPack.universe.generalInfo || '',
        specificRules: draftPack.universe.specificRules || '',
      };

      const builtChars: Character[] = (draftPack.characters || []).map((c, idx) => ({
        id: makeId('char'),
        ownerId: uid,
        universeId: univId,
        name: c.name.slice(0, 120),
        displayName: (c.displayName || c.name).slice(0, 80),
        avatarUrl: avatars[idx % avatars.length],
        controlType: c.controlType === 'user' ? 'user' : 'ai',
        isFavorite: idx < 2,
        visualIdentity: {
          accentColor: c.accentColor?.startsWith('#') ? c.accentColor : '#8B5CF6',
          bubbleBg: c.controlType === 'user' ? '#1E293B' : '#1E1633',
          bubbleText: '#F8FAFC',
          bubbleBorder: c.controlType === 'user' ? '#38BDF8' : '#7C3AED',
          iconName: 'Sparkles',
          speechTag: c.speechTag || c.occupation || 'Personagem',
          bubbleShape: 'rounded',
        },
        identification: { occupation: c.occupation, currentStatus: 'Ativo' },
        appearance: { distinctiveFeatures: c.appearance || '' },
        personality: { dominantTraits: c.personality },
        history: { biography: c.biography, secrets: c.secrets || '' },
        referenceImages: [],
      }));

      const builtLocs: UniverseLocation[] = (draftPack.locations || []).map((l) => ({
        id: makeId('loc'),
        ownerId: uid,
        universeId: univId,
        name: l.name.slice(0, 120),
        kind: l.kind.slice(0, 60),
        description: l.description.slice(0, 4000),
        atmosphere: l.atmosphere || '',
      }));

      const builtLore: LoreEntry[] = (draftPack.loreEntries || []).map((l) => ({
        id: makeId('lore'),
        ownerId: uid,
        universeId: univId,
        title: l.title.slice(0, 140),
        category: l.category.slice(0, 80),
        summary: l.summary.slice(0, 600),
        content: l.content.slice(0, 20000),
        keywords: [],
        tags: [],
        classification: 'confirmed_canon',
        importance:
          l.importance === 'critical' || l.importance === 'high' || l.importance === 'low'
            ? l.importance
            : 'medium',
        visibleToAI: true,
        validationStatus: 'Gerado pelo Arquiteto IA',
      }));

      const builtDocs: UniverseDocument[] = sentDocuments.map((d) => ({
        id: makeId('doc'),
        ownerId: uid,
        universeId: univId,
        title: d.title.slice(0, 160),
        folder: 'Arquivos de Criação',
        fileType: d.fileType.slice(0, 32),
        extractedContent: d.content.slice(0, 75000),
        tags: ['importado-ia'],
        linkedCharacterIds: [],
        linkedCampaignIds: [],
        priority: 9,
        isOfficialReference: true,
        version: 1,
      }));

      const builtAttachments: UniverseAttachment[] = sentImageAttachments.map((img) => ({
        id: makeId('att'),
        ownerId: uid,
        universeId: univId,
        label: img.label.slice(0, 120),
        mimeType: 'image/jpeg',
        urlOrData: img.dataUrl,
        targetType: 'universe',
        targetId: univId,
      }));

      const campId = makeId('camp');
      const leadChar = builtChars.find((c) => c.controlType === 'user');
      const builtCamp: Campaign = {
        id: campId,
        ownerId: uid,
        universeId: univId,
        name: (draftPack.campaign?.name || `Crônica de ${univ.name}`).slice(0, 120),
        description: (draftPack.campaign?.description || univ.description).slice(0, 3000),
        playerCharacterId: leadChar?.id,
        participantIds: builtChars.map((c) => c.id),
        status: 'active',
        objectives: draftPack.campaign?.objectives || [],
        arcs: ['Ato I'],
        currentState: {
          currentLocation: draftPack.campaign?.currentLocation || builtLocs[0]?.name || 'Ponto Inicial',
          fictionalDate: draftPack.campaign?.fictionalDate || 'Dia 1',
          fictionalTime: draftPack.campaign?.fictionalTime || '20:00',
          fictionalTimezone: 'Horário Local',
          elapsedTime: 'Início',
          presentCharacterIds: builtChars.map((c) => c.id),
          characterStatuses: {},
          pendingThreads: [],
          openMysteries: draftPack.campaign?.openMysteries || [],
          lastEventSummary: (draftPack.campaign?.openingNarration || '').slice(0, 240),
        },
      };

      const convId = makeId('conv');
      const branchId = 'branch_main';
      const builtConv: Conversation = {
        id: convId,
        ownerId: uid,
        universeId: univId,
        campaignId: campId,
        title: `Sessão 01 — ${builtCamp.name}`.slice(0, 140),
        leadCharacterId: leadChar?.id,
        participantIds: builtChars.map((c) => c.id),
        narrativeMode: 'rpg_narrativo',
        modelOverride: 'gemini-4-hydrogen',
        activeBranchId: branchId,
        themeConfig: DEFAULT_CHAT_THEME,
        aiConfig: {},
      };

      await onCreateUniverseBundleWithAI({
        universe: univ,
        characters: builtChars,
        locations: builtLocs,
        loreEntries: builtLore,
        documents: builtDocs,
        attachments: builtAttachments,
        campaigns: [builtCamp],
        conversations: [
          {
            conversation: builtConv,
            branches: [
              {
                id: branchId,
                ownerId: uid,
                universeId: univId,
                conversationId: convId,
                name: 'Linha Principal',
                forkedSequence: 0,
              },
            ],
            messages: [
              {
                id: makeId('msg'),
                ownerId: uid,
                universeId: univId,
                conversationId: convId,
                branchId,
                sequence: 1,
                roleType: 'narrator',
                speakerName: 'Narrador',
                content:
                  draftPack.campaign?.openingNarration ||
                  `Bem-vindo ao universo **${univ.name}**. Sua história começa agora.`,
                pinned: false,
                isImportantEvent: true,
              },
            ],
          },
        ],
      });

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingUniverse(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4">
      <div className="w-full h-full sm:h-[90vh] sm:max-w-6xl sm:rounded-2xl border border-violet-500/35 bg-[var(--bg-surface)] flex flex-col overflow-hidden">
        {/* Cabeçalho do Arquiteto */}
        <header className="px-4 sm:px-6 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 bg-[var(--bg-surface-alt)]">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold font-display flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-violet-400 shrink-0" />
              <span className="truncate">Chat Arquiteto de Universos com IA</span>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">
              Envie PDFs, DOCX, TXT, MD, JSON, imagens ou áudios e preencha formulários gerados pela IA.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={sending}
              onClick={() =>
                sendTurn({
                  userText: 'Gere um formulário estruturado para eu preencher as principais escolhas do meu universo.',
                  requestMode: 'request_form',
                })
              }
              className="min-h-[38px] px-3 rounded-xl border border-violet-500/40 bg-violet-500/15 hover:bg-violet-600 hover:text-white text-xs font-medium text-violet-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Pedir Formulário</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar assistente"
              className="min-h-[38px] min-w-[38px] px-3 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-canvas)] text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Fechar</span>
            </button>
          </div>
        </header>

        {/* Seletor Mobile Chat vs Rascunho */}
        <div className="lg:hidden grid grid-cols-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium">
          <button
            type="button"
            onClick={() => setMobilePane('chat')}
            className={`min-h-[42px] cursor-pointer ${
              mobilePane === 'chat' ? 'bg-violet-600 text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            Chat Assistente
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('draft')}
            className={`min-h-[42px] cursor-pointer ${
              mobilePane === 'draft' ? 'bg-violet-600 text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            Rascunho ({draftPack ? 'Pronto' : 'Vazio'})
          </button>
        </div>

        {/* Corpo Dual-Pane */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          {/* Coluna Esquerda: Chat + Upload + Formulários Inline */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFilesSelected(e.dataTransfer.files);
            }}
            className={`lg:col-span-8 flex flex-col min-h-0 border-r border-[var(--border-subtle)] relative ${
              mobilePane === 'draft' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {isDragging && (
              <div className="absolute inset-0 z-20 bg-violet-950/85 border-2 border-dashed border-violet-400 flex flex-col items-center justify-center gap-2 p-6 text-center pointer-events-none">
                <Upload className="w-8 h-8 text-violet-300" />
                <p className="text-sm font-semibold text-white">Solte arquivos e documentos aqui para a IA analisar</p>
              </div>
            )}

            {/* Mensagens */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[85%] rounded-2xl p-4 text-sm space-y-2 ${
                      msg.role === 'user'
                        ? 'bg-violet-600/25 border border-violet-500/40 text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <p className="text-[11px] font-semibold text-violet-300">
                      {msg.role === 'user' ? 'Você' : 'Arquiteto de Universos IA'}
                    </p>

                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {msg.attachments.map((att, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs flex items-center gap-2"
                          >
                            {att.previewDataUrl ? (
                              <img
                                src={att.previewDataUrl}
                                alt={att.name}
                                className="w-8 h-8 rounded object-cover"
                              />
                            ) : att.kind === 'audio' ? (
                              <FileAudio className="w-4 h-4 text-violet-400" />
                            ) : (
                              <FileText className="w-4 h-4 text-violet-400" />
                            )}
                            <span className="truncate max-w-[180px]">{att.name}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <p className="whitespace-pre-wrap leading-relaxed text-[13px]">{msg.text}</p>

                    {msg.analysisHighlights && msg.analysisHighlights.length > 0 && (
                      <div className="p-3 rounded-xl border border-violet-500/30 bg-violet-500/10 text-xs space-y-1">
                        <p className="font-semibold text-violet-300">Elementos extraídos dos arquivos:</p>
                        <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
                          {msg.analysisHighlights.map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {msg.form && (
                      <InlineArchitectFormCard
                        form={msg.form}
                        submitted={msg.formSubmitted}
                        submittedSummary={msg.submittedSummary}
                        disabled={sending}
                        onSubmit={(formattedAnswer) =>
                          sendTurn({
                            userText: formattedAnswer,
                            requestMode: 'chat',
                            formMessageIdToMark: msg.id,
                            submittedSummary: formattedAnswer,
                          })
                        }
                      />
                    )}
                  </div>
                </div>
              ))}

              {messages.length === 1 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      sendTurn({
                        userText:
                          'Quero criar um universo novo do zero. Monte um formulário inicial para eu escolher gênero, clima, nível de magia/tecnologia e conflito principal.',
                        requestMode: 'request_form',
                      })
                    }
                    className="min-h-[38px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-violet-500/50 text-xs cursor-pointer"
                  >
                    Começar com formulário guiado
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      sendTurn({
                        userText:
                          'Sugira 3 conceitos originais de universo sombrio e me dê um formulário rápido para escolher ou combinar ideias.',
                        requestMode: 'request_form',
                      })
                    }
                    className="min-h-[38px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-violet-500/50 text-xs cursor-pointer"
                  >
                    Explorar ideias com a IA
                  </button>
                </div>
              )}

              {sending && (
                <div className="flex justify-start">
                  <div className="px-4 py-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-xs text-violet-300 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 animate-spin" />
                    <span>Analisando arquivos e estruturando seu universo...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {error && (
              <div className="mx-4 mb-2 p-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 flex items-center justify-between gap-2">
                <span>{error}</span>
                <button type="button" onClick={() => setError(null)} className="underline cursor-pointer">
                  Fechar
                </button>
              </div>
            )}

            {/* Barra de Anexos Pendentes & Composer */}
            <div className="p-3 sm:p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] space-y-2.5">
              {stagedAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {stagedAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="px-2.5 py-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 text-xs flex items-center gap-2"
                    >
                      {att.previewDataUrl ? (
                        <ImageIcon className="w-3.5 h-3.5 text-violet-300" />
                      ) : att.kind === 'audio' ? (
                        <FileAudio className="w-3.5 h-3.5 text-violet-300" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-violet-300" />
                      )}
                      <span className="truncate max-w-[160px]">{att.name}</span>
                      <span className="text-[10px] text-[var(--text-secondary)]">{att.sizeLabel}</span>
                      <button
                        type="button"
                        aria-label={`Remover ${att.name}`}
                        onClick={() =>
                          setStagedAttachments((prev) => prev.filter((item) => item.id !== att.id))
                        }
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendTurn({ userText: input, requestMode: 'chat' });
                }}
                className="flex items-end gap-2"
              >
                <label
                  title="Anexar PDF, DOCX, TXT, MD, JSON, CSV, imagem ou áudio"
                  className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-violet-500/50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Paperclip className="w-4 h-4 text-violet-400" />
                  <span className="hidden sm:inline">Anexar Arquivos</span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.docx,.txt,.md,.markdown,.json,.csv,.html,image/*,audio/*"
                    className="hidden"
                    onChange={(e) => {
                      handleFilesSelected(e.target.files);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>

                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendTurn({ userText: input, requestMode: 'chat' });
                    }
                  }}
                  placeholder="Converse com a IA, peça um formulário ou envie arquivos..."
                  className="flex-1 min-h-[44px] max-h-32 p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm resize-none focus:outline-none focus:border-violet-500"
                />

                <button
                  type="submit"
                  disabled={sending || (!input.trim() && stagedAttachments.length === 0)}
                  className="min-h-[44px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Enviar</span>
                </button>
              </form>
            </div>
          </div>

          {/* Coluna Direita: Rascunho Vivo do Universo + Criação */}
          <aside
            className={`lg:col-span-4 flex flex-col min-h-0 bg-[var(--bg-canvas)] ${
              mobilePane === 'chat' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold font-display flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-violet-400" />
                <span>Rascunho do Universo</span>
              </h3>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {sentDocuments.length + sentImageAttachments.length} arquivo(s)
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {!draftPack ? (
                <div className="p-5 rounded-xl border border-dashed border-[var(--border-subtle)] text-center space-y-2 text-[var(--text-secondary)]">
                  <Wand2 className="w-7 h-7 text-violet-400 mx-auto" />
                  <p>
                    Conforme você conversa, envia arquivos ou responde formulários, o rascunho estruturado do seu universo aparece aqui em tempo real.
                  </p>
                </div>
              ) : (
                <>
                  <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-violet-400 font-semibold">Nome do Universo</span>
                      <input
                        value={draftPack.universe.name || ''}
                        onChange={(e) =>
                          setDraftPack({
                            ...draftPack,
                            universe: { ...draftPack.universe, name: e.target.value },
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-bold"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[var(--text-secondary)]">Gênero</span>
                      <input
                        value={draftPack.universe.genre || ''}
                        onChange={(e) =>
                          setDraftPack({
                            ...draftPack,
                            universe: { ...draftPack.universe, genre: e.target.value },
                          })
                        }
                        className="w-full min-h-[34px] px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[var(--text-secondary)]">Descrição</span>
                      <textarea
                        rows={3}
                        value={draftPack.universe.description || ''}
                        onChange={(e) =>
                          setDraftPack({
                            ...draftPack,
                            universe: { ...draftPack.universe, description: e.target.value },
                          })
                        }
                        className="w-full p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                      />
                    </label>
                  </div>

                  <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1">
                    <p className="font-semibold text-violet-300">
                      Personagens ({draftPack.characters?.length || 0})
                    </p>
                    {(draftPack.characters || []).map((c, idx) => (
                      <p key={idx} className="text-[var(--text-secondary)]">
                        • <strong className="text-[var(--text-primary)]">{c.displayName}</strong> ({c.occupation})
                      </p>
                    ))}
                  </div>

                  <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1">
                    <p className="font-semibold text-violet-300">
                      Locais ({draftPack.locations?.length || 0}) & Lore ({draftPack.loreEntries?.length || 0})
                    </p>
                    {(draftPack.locations || []).map((l, idx) => (
                      <p key={idx} className="text-[var(--text-secondary)]">
                        • Local: <strong className="text-[var(--text-primary)]">{l.name}</strong>
                      </p>
                    ))}
                    {(draftPack.loreEntries || []).map((l, idx) => (
                      <p key={idx} className="text-[var(--text-secondary)]">
                        • Lore: <strong className="text-[var(--text-primary)]">{l.title}</strong>
                      </p>
                    ))}
                  </div>

                  {draftPack.campaign && (
                    <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1">
                      <p className="font-semibold text-violet-300">
                        Campanha: {draftPack.campaign.name}
                      </p>
                      <p className="text-[var(--text-secondary)] line-clamp-3">
                        {draftPack.campaign.openingNarration}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
              <button
                type="button"
                disabled={sending || messages.length <= 1}
                onClick={() =>
                  sendTurn({
                    userText:
                      'Consolide tudo o que conversamos e analisamos dos arquivos até aqui em um pacote completo de universo pronto para criar.',
                    requestMode: 'finalize',
                  })
                }
                className="w-full min-h-[40px] px-4 rounded-xl border border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 disabled:opacity-40 text-violet-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Consolidar Rascunho com IA</span>
              </button>

              <button
                type="button"
                disabled={!draftPack || savingUniverse}
                onClick={handleFinalizeAndCreate}
                className="w-full min-h-[44px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{savingUniverse ? 'Salvando Universo...' : 'Criar e Entrar no Universo'}</span>
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
