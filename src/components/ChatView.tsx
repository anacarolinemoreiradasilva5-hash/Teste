import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Dices,
  Download,
  Edit3,
  FileText,
  GitBranch,
  Image as ImageIcon,
  Layers,
  MapPin,
  MessageSquarePlus,
  MoreVertical,
  Palette,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  StickyNote,
  Swords,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  AI_PROVIDER_CATALOG,
  ASPECT_RATIO_OPTIONS,
  AspectRatioOption,
  Campaign,
  CampaignEvent,
  Character,
  CharacterKnowledge,
  CharacterRelationship,
  ChatMessage,
  ChatThemeConfig,
  Conversation,
  ConversationBranch,
  DEFAULT_CHAT_THEME,
  GeminiModelId,
  LoreEntry,
  Memory,
  MessageRoleType,
  MODEL_CATALOG,
  Organization,
  PlayerProfile,
  SavedChatTheme,
  Universe,
  UniverseDocument,
  UniverseLocation,
  UniverseSettingsPayload,
} from '../types/rpg';
import { buildHierarchicalSystemInstruction } from '../lib/contextBuilder';
import {
  ContinuityAuditResult,
  ExtractedMemoriesResult,
  generateChatReply,
  generateSceneImage,
  generateSessionSummary,
  runContinuityAudit,
  SceneSyncResult,
  streamChatReply,
  syncSceneState,
  extractMemoriesAndConflicts,
} from '../lib/geminiClient';
import { makeId } from '../lib/firestoreService';
import { exportContent, ExportFormat } from '../lib/exportImport';
import { ChatThemeDrawer } from './ChatThemeDrawer';
import { FormattedMessage } from './FormattedMessage';

interface ChatViewProps {
  uid: string;
  universe: Universe;
  settings: UniverseSettingsPayload;
  conversations: Conversation[];
  activeConversation: Conversation | null;
  branches: ConversationBranch[];
  messages: ChatMessage[];
  characters: Character[];
  relationships: CharacterRelationship[];
  knowledge: CharacterKnowledge[];
  locations: UniverseLocation[];
  organizations: Organization[];
  loreEntries: LoreEntry[];
  documents: UniverseDocument[];
  memories: Memory[];
  campaigns: Campaign[];
  playerProfiles?: PlayerProfile[];
  events: CampaignEvent[];
  savedThemes: SavedChatTheme[];
  onSelectConversation: (convId: string) => void;
  onCreateConversation: (initialTitle?: string, seedMessages?: ChatMessage[]) => Promise<void>;
  onSaveConversation: (conv: Conversation) => Promise<void>;
  onSwitchBranch: (branchId: string) => Promise<void>;
  onCreateBranch: (name: string, forkedFromMessage: ChatMessage) => Promise<void>;
  onSaveMessage: (msg: ChatMessage, isNew: boolean) => Promise<void>;
  onDeleteMessage: (msgId: string) => Promise<void>;
  onSaveMemory: (mem: Memory, isNew: boolean) => Promise<void>;
  onSaveEvent: (evt: CampaignEvent, isNew: boolean) => Promise<void>;
  onSaveCampaign?: (camp: Campaign, isNew: boolean) => Promise<void>;
  onSaveThemePreset: (name: string, config: ChatThemeConfig) => Promise<void>;
  onRecordAudit: (action: string, model: string, summary: string, estimatedTokens: number) => Promise<void>;
  onNotify?: (type: 'success' | 'info' | 'warning' | 'error', message: string) => void;
  initialDraftPrompt?: string;
  onClearInitialDraftPrompt?: () => void;
  globalTheme?: 'obsidian-violet' | 'light-grimoire';
}

interface UndoAction {
  type: 'edit' | 'delete';
  previous: ChatMessage;
  nextContent?: string;
}

export const ChatView: React.FC<ChatViewProps> = ({
  uid,
  universe,
  settings,
  conversations,
  activeConversation,
  branches,
  messages,
  characters,
  relationships,
  knowledge,
  locations,
  organizations,
  loreEntries,
  documents,
  memories,
  campaigns,
  playerProfiles = [],
  events,
  savedThemes,
  onSelectConversation,
  onCreateConversation,
  onSaveConversation,
  onSwitchBranch,
  onCreateBranch,
  onSaveMessage,
  onDeleteMessage,
  onSaveMemory,
  onSaveEvent,
  onSaveCampaign,
  onSaveThemePreset,
  onRecordAudit,
  onNotify,
  initialDraftPrompt,
  onClearInitialDraftPrompt,
  globalTheme = 'obsidian-violet',
}) => {
  const [input, setInput] = useState('');
  const [inputRole, setInputRole] = useState<MessageRoleType>('user');
  const [selectedModel, setSelectedModel] = useState<GeminiModelId>(
    activeConversation?.modelOverride || settings.defaultModel || 'gemini-4-hydrogen'
  );
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingThought, setStreamingThought] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);

  // Ferramentas e gavetas
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);
  const [sideInspector, setSideInspector] = useState<
    null | 'campaign' | 'memories' | 'characters' | 'history' | 'audit' | 'image'
  >(null);

  // Pesquisa & filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [onlyPinned, setOnlyPinned] = useState(false);

  // Edição, notas, ramificação
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [noteModalMsg, setNoteModalMsg] = useState<ChatMessage | null>(null);
  const [noteText, setNoteText] = useState('');
  const [branchModalMsg, setBranchModalMsg] = useState<ChatMessage | null>(null);
  const [branchName, setBranchName] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Undo / Redo
  const [undoStack, setUndoStack] = useState<UndoAction[]>([]);
  const [redoStack, setRedoStack] = useState<UndoAction[]>([]);

  // Gerador de imagem nano-banana-3
  const [imgPrompt, setImgPrompt] = useState('');
  const [imgAspect, setImgAspect] = useState<AspectRatioOption>('16:9');
  const [generatingImg, setGeneratingImg] = useState(false);

  // Auditoria & Memória automática
  const [auditing, setAuditing] = useState(false);
  const [auditResult, setAuditResult] = useState<ContinuityAuditResult | null>(null);
  const [extractingMem, setExtractingMem] = useState(false);
  const [extractedMem, setExtractedMem] = useState<ExtractedMemoriesResult | null>(null);
  const [syncingScene, setSyncingScene] = useState(false);
  const [lastSyncReport, setLastSyncReport] = useState<{
    location?: string;
    dateTime?: string;
    summary: string;
    savedMemories: number;
    conflicts: SceneSyncResult['conflicts'];
  } | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('md');
  const [memoryFilterTerm, setMemoryFilterTerm] = useState('');
  const [showDiceStrip, setShowDiceStrip] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const streamingTextRef = useRef<string>('');

  const insertFormat = (prefix: string, suffix = '') => {
    const el = composerRef.current;
    if (!el) {
      setInput((prev) => `${prev}${prefix}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? input.length;
    const end = el.selectionEnd ?? input.length;
    const selected = input.slice(start, end);
    const next = `${input.slice(0, start)}${prefix}${selected}${suffix}${input.slice(end)}`;
    setInput(next);
    requestAnimationFrame(() => {
      el.focus();
      const caret = start + prefix.length + selected.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const rollDie = (sides: number) => {
    const value = Math.floor(Math.random() * sides) + 1;
    const tag = `[Rolagem 1d${sides} = ${value}]`;
    setInput((prev) => (prev.trim() ? `${prev.trim()} ${tag}` : tag));
    onNotify?.('info', `Você rolou 1d${sides} e tirou ${value}.`);
    composerRef.current?.focus();
  };

  useEffect(() => {
    if (activeConversation?.modelOverride) {
      setSelectedModel(activeConversation.modelOverride);
    }
  }, [activeConversation?.id, activeConversation?.modelOverride]);

  const linkedCampaign = useMemo(
    () => campaigns.find((c) => c.id === activeConversation?.campaignId) || campaigns[0],
    [campaigns, activeConversation?.campaignId]
  );

  // Filtragem por ramificação preservando mensagens anteriores ao ponto de ramificação!
  const visibleBranchMessages = useMemo(() => {
    if (!activeConversation) return [];
    const activeBranchId = activeConversation.activeBranchId;
    const branchObj = branches.find((b) => b.id === activeBranchId);

    // Cadeia de ramificações ancestrais
    const lineage: Array<{ branchId: string; maxSeq: number }> = [];
    let cursor = branchObj;
    let guard = 0;
    while (cursor && guard < 15) {
      guard++;
      const currentMax =
        cursor.id === activeBranchId
          ? Number.MAX_SAFE_INTEGER
          : cursor.forkedSequence;
      lineage.push({ branchId: cursor.id, maxSeq: currentMax });
      cursor = cursor.parentBranchId
        ? branches.find((b) => b.id === cursor?.parentBranchId)
        : undefined;
    }

    // Fallback se branchObj não carregou ainda
    if (lineage.length === 0) {
      return messages.filter((m) => m.branchId === activeBranchId);
    }

    // Coleta mensagens de cada ancestral até o ponto de fork, sem duplicar sequências
    const byBranch = new Map<string, ChatMessage[]>();
    for (const m of messages) {
      const list = byBranch.get(m.branchId) || [];
      list.push(m);
      byBranch.set(m.branchId, list);
    }

    const collected: ChatMessage[] = [];
    // Percorre do mais antigo para o ativo
    const orderedLineage = [...lineage].reverse();
    let cutoffForChild = Number.MAX_SAFE_INTEGER;

    for (let i = 0; i < orderedLineage.length; i++) {
      const entry = orderedLineage[i];
      const nextChild = orderedLineage[i + 1];
      const nextChildBranch = nextChild ? branches.find((b) => b.id === nextChild.branchId) : undefined;
      cutoffForChild = nextChildBranch ? nextChildBranch.forkedSequence : Number.MAX_SAFE_INTEGER;

      const branchMsgs = byBranch.get(entry.branchId) || [];
      for (const m of branchMsgs) {
        if (m.sequence <= cutoffForChild) {
          collected.push(m);
        }
      }
    }

    return collected.sort((a, b) => a.sequence - b.sequence);
  }, [messages, branches, activeConversation]);

  const filteredMessages = useMemo(() => {
    return visibleBranchMessages.filter((m) => {
      if (onlyPinned && !m.pinned) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (
          !m.content.toLowerCase().includes(q) &&
          !m.speakerName.toLowerCase().includes(q) &&
          !(m.note || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      if (dateFilter && m.createdAt && typeof (m.createdAt as { toDate?: () => Date }).toDate === 'function') {
        const iso = (m.createdAt as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
        if (iso !== dateFilter) return false;
      }
      return true;
    });
  }, [visibleBranchMessages, onlyPinned, searchTerm, dateFilter]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleBranchMessages.length, streamingText]);

  const theme = activeConversation?.themeConfig || DEFAULT_CHAT_THEME;

  const fontClass =
    theme.fontFamily === 'serif'
      ? 'font-serif'
      : theme.fontFamily === 'mono'
        ? 'font-mono-tabular'
        : '';

  const buildSystemPrompt = (promptText: string) => {
    if (!activeConversation) return '';
    const linkedPlayerProfile = linkedCampaign?.playerProfileId
      ? playerProfiles.find((p) => p.id === linkedCampaign.playerProfileId)
      : undefined;
    return buildHierarchicalSystemInstruction(
      {
        universe,
        settings,
        conversation: activeConversation,
        campaign: linkedCampaign,
        playerProfile: linkedPlayerProfile,
        characters,
        relationships,
        knowledge,
        locations,
        organizations,
        loreEntries,
        documents,
        memories,
        recentEvents: events,
      },
      promptText
    );
  };

  const toHistoryTurns = (list: ChatMessage[]) =>
    list
      .filter((m) => m.roleType !== 'system')
      .map((m) => ({
        role: m.roleType === 'user' || m.roleType === 'ooc' ? ('user' as const) : ('model' as const),
        text: `[${m.speakerName} | ${m.roleType}]: ${m.content}`,
      }));

  const sendPromptText = async (rawText: string) => {
    const text = rawText.trim();
    if (!activeConversation || !text || sending) return;

    setChatError(null);
    setSending(true);
    setStreamingText('');
    setStreamingThought('');

    const nextSeq =
      visibleBranchMessages.length > 0
        ? Math.max(...visibleBranchMessages.map((m) => m.sequence)) + 1
        : 1;

    const leadChar = characters.find((c) => c.id === activeConversation.leadCharacterId);
    const speakerName =
      inputRole === 'user'
        ? leadChar?.displayName || 'Jogador'
        : inputRole === 'narrator'
          ? 'Narrador'
          : inputRole === 'ooc'
            ? 'Fora da Interpretação (OOC)'
            : 'Observação';

    const userMsg: ChatMessage = {
      id: makeId('msg'),
      ownerId: uid,
      universeId: universe.id,
      conversationId: activeConversation.id,
      branchId: activeConversation.activeBranchId,
      sequence: nextSeq,
      roleType: inputRole,
      speakerId: inputRole === 'user' ? leadChar?.id : undefined,
      speakerName,
      content: text,
      alternatives: [],
      activeAlternativeIndex: 0,
      pinned: false,
      isImportantEvent: false,
    };

    try {
      await onSaveMessage(userMsg, true);

      // Se o usuário enviou apenas uma observação manual ou nota de narrador sem pedir resposta, ainda assim respondemos se for 'user' ou 'ooc'
      const systemInstruction = buildSystemPrompt(text);
      const historyTurns = toHistoryTurns(visibleBranchMessages);

      const controller = new AbortController();
      abortControllerRef.current = controller;
      streamingTextRef.current = '';

      const response = await streamChatReply(
        {
          provider: settings.aiProvider || 'gemini',
          externalModelId: settings.externalModelId,
          customBaseUrl: settings.customBaseUrl,
          model: selectedModel,
          thinkingLevel: selectedModel === 'gemini-4-carbon' ? 'high' : undefined,
          systemInstruction,
          history: historyTurns,
          userMessage: `[${speakerName} | ${inputRole}]: ${text}`,
        },
        {
          onDelta: (chunk) => {
            streamingTextRef.current += chunk;
            setStreamingText((prev) => prev + chunk);
          },
          onThought: (chunk) => setStreamingThought((prev) => prev + chunk),
        },
        controller.signal
      );

      // Detecta se um personagem específico iniciou a fala ou usa Narrador
      const activeParticipants = characters.filter(
        (c) => (activeConversation.participantIds ?? []).includes(c.id) && c.controlType !== 'user'
      );
      const matchedSpeaker = activeParticipants.find((c) =>
        response.text.trimStart().startsWith(`${c.displayName}:`) ||
        response.text.trimStart().startsWith(`**${c.displayName}`)
      );

      const aiMsg: ChatMessage = {
        id: makeId('msg'),
        ownerId: uid,
        universeId: universe.id,
        conversationId: activeConversation.id,
        branchId: activeConversation.activeBranchId,
        sequence: nextSeq + 1,
        roleType: matchedSpeaker ? 'character' : 'narrator',
        speakerId: matchedSpeaker?.id,
        speakerName: matchedSpeaker?.displayName || 'Narrador',
        content: response.text || '...',
        alternatives: [response.text || '...'],
        activeAlternativeIndex: 0,
        pinned: false,
        isImportantEvent: false,
        modelUsed: response.model,
        thoughtSummary: response.thoughtSummary || undefined,
      };

      await onSaveMessage(aiMsg, true);
      await onRecordAudit(
        `Turno de RPG (${activeConversation.title})`,
        response.model,
        text.slice(0, 140),
        response.estimatedTokens
      );
    } catch (err) {
      const isAbort =
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError');
      if (isAbort) {
        const partial = streamingTextRef.current.trim();
        if (partial && activeConversation) {
          await onSaveMessage(
            {
              id: makeId('msg'),
              ownerId: uid,
              universeId: universe.id,
              conversationId: activeConversation.id,
              branchId: activeConversation.activeBranchId,
              sequence: nextSeq + 1,
              roleType: 'narrator',
              speakerName: 'Narrador',
              content: partial,
              alternatives: [partial],
              activeAlternativeIndex: 0,
              pinned: false,
              isImportantEvent: false,
              modelUsed: `${selectedModel} (interrompida)`,
            },
            true
          );
        }
        onNotify?.('info', 'Geração interrompida pelo usuário.');
      } else {
        setChatError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      abortControllerRef.current = null;
      streamingTextRef.current = '';
      setSending(false);
      setStreamingText('');
      setStreamingThought('');
    }
  };

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || !activeConversation || sending) return;
    const text = input;
    setInput('');
    await sendPromptText(text);
  };

  useEffect(() => {
    if (!initialDraftPrompt || !activeConversation || sending) return;
    const promptToRun = initialDraftPrompt;
    onClearInitialDraftPrompt?.();
    void sendPromptText(promptToRun);
  }, [initialDraftPrompt, activeConversation?.id]);

  const handleRegenerateOrAlt = async (targetMsg: ChatMessage, asAlternative: boolean) => {
    if (!activeConversation || sending) return;
    setSending(true);
    setChatError(null);
    try {
      const prior = visibleBranchMessages.filter((m) => m.sequence < targetMsg.sequence);
      const lastUser = [...prior].reverse().find((m) => m.roleType === 'user' || m.roleType === 'ooc');
      const promptText = lastUser?.content || 'Continue a cena respeitando o contexto.';
      const systemInstruction = buildSystemPrompt(promptText);
      const historyTurns = toHistoryTurns(prior.slice(0, -1));

      const res = await generateChatReply({
        provider: settings.aiProvider || 'gemini',
        externalModelId: settings.externalModelId,
        customBaseUrl: settings.customBaseUrl,
        model: selectedModel,
        thinkingLevel: selectedModel === 'gemini-4-carbon' ? 'high' : undefined,
        systemInstruction: asAlternative
          ? `${systemInstruction}\n\nGere uma abordagem narrativa alternativa distinta mantendo total coerência com o cânone.`
          : systemInstruction,
        history: historyTurns,
        userMessage: promptText,
      });

      const existingAlts = targetMsg.alternatives?.length ? [...targetMsg.alternatives] : [targetMsg.content];
      const updatedAlts = asAlternative ? [...existingAlts, res.text] : [res.text, ...existingAlts.slice(1)];
      const newIdx = asAlternative ? updatedAlts.length - 1 : 0;

      await onSaveMessage(
        {
          ...targetMsg,
          content: res.text,
          alternatives: updatedAlts.slice(0, 10),
          activeAlternativeIndex: Math.min(newIdx, 9),
          modelUsed: res.model,
          thoughtSummary: res.thoughtSummary || targetMsg.thoughtSummary,
        },
        false
      );
    } catch (err) {
      setChatError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const handleContinueMessage = async (targetMsg: ChatMessage) => {
    if (!activeConversation || sending) return;
    setSending(true);
    setChatError(null);
    try {
      const prior = visibleBranchMessages.filter((m) => m.sequence <= targetMsg.sequence);
      const res = await generateChatReply({
        provider: settings.aiProvider || 'gemini',
        externalModelId: settings.externalModelId,
        customBaseUrl: settings.customBaseUrl,
        model: selectedModel,
        systemInstruction: buildSystemPrompt(targetMsg.content),
        history: toHistoryTurns(prior),
        userMessage:
          'Continue exatamente de onde a última resposta parou, sem repetir frases anteriores, encerrando em um ponto aberto para o jogador.',
      });
      await onSaveMessage(
        {
          ...targetMsg,
          content: `${targetMsg.content}\n\n${res.text}`,
          modelUsed: res.model,
        },
        false
      );
    } catch (err) {
      setChatError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const handleGenerateImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !imgPrompt.trim() || generatingImg) return;
    setGeneratingImg(true);
    setChatError(null);
    try {
      const res = await generateSceneImage({
        prompt: `${imgPrompt.trim()}. Estilo visual do universo "${universe.name}": ${universe.visualStyle || universe.genre}.`,
        aspectRatio: imgAspect,
        imageSize: '1K',
      });

      const nextSeq =
        visibleBranchMessages.length > 0
          ? Math.max(...visibleBranchMessages.map((m) => m.sequence)) + 1
          : 1;

      const imgMsg: ChatMessage = {
        id: makeId('msg'),
        ownerId: uid,
        universeId: universe.id,
        conversationId: activeConversation.id,
        branchId: activeConversation.activeBranchId,
        sequence: nextSeq,
        roleType: 'system',
        speakerName: 'Ilustração de Cena',
        content: imgPrompt.trim(),
        imageDataUrl: res.dataUrl,
        imageAspectRatio: res.aspectRatio,
        pinned: false,
        isImportantEvent: false,
        modelUsed: res.model,
      };
      await onSaveMessage(imgMsg, true);
      await onRecordAudit('Geração de Imagem de Cena', res.model, `${imgAspect} · ${imgPrompt}`, 250);
      setImgPrompt('');
      setSideInspector(null);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : String(err));
    } finally {
      setGeneratingImg(false);
    }
  };

  const handleRunAudit = async () => {
    if (!activeConversation || auditing) return;
    setAuditing(true);
    setChatError(null);
    setSideInspector('audit');
    try {
      const transcript = visibleBranchMessages
        .slice(-24)
        .map((m) => `[${m.sequence}] ${m.speakerName} (${m.roleType}): ${m.content}`)
        .join('\n');
      const res = await runContinuityAudit({
        context: buildSystemPrompt('auditoria completa'),
        prompt: `Audite a continuidade narrativa dos últimos turnos:\n\n${transcript}`,
      });
      setAuditResult(res.result);
      await onRecordAudit('Auditoria de Continuidade', res.model, res.result.summary, 600);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : String(err));
    } finally {
      setAuditing(false);
    }
  };

  const handleExtractMemories = async () => {
    if (!activeConversation || extractingMem) return;
    setExtractingMem(true);
    setChatError(null);
    setSideInspector('memories');
    try {
      const existingMemSummary = memories
        .slice(0, 20)
        .map((m) => `- ${m.title}: ${m.content}`)
        .join('\n');
      const transcript = visibleBranchMessages
        .slice(-12)
        .map((m) => `${m.speakerName}: ${m.content}`)
        .join('\n');

      const res = await extractMemoriesAndConflicts({
        context: existingMemSummary,
        prompt: `Extraia eventos importantes e conflitos potenciais desta cena:\n\n${transcript}`,
      });
      setExtractedMem(res.result);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : String(err));
    } finally {
      setExtractingMem(false);
    }
  };

  const handleSyncScene = async () => {
    if (!activeConversation || syncingScene) return;
    if (visibleBranchMessages.length === 0) {
      onNotify?.('info', 'Envie ou gere ao menos uma mensagem antes de atualizar a cena.');
      return;
    }
    setSyncingScene(true);
    setChatError(null);
    try {
      const existingMemSummary = memories
        .slice(0, 20)
        .map((m) => `- ${m.title}: ${m.content}`)
        .join('\n');
      const stateBlock = linkedCampaign
        ? `CAMPANHA: ${linkedCampaign.name}\nLOCAL ATUAL: ${linkedCampaign.currentState.currentLocation}\nDATA FICCIONAL: ${linkedCampaign.currentState.fictionalDate}\nHORA FICCIONAL: ${linkedCampaign.currentState.fictionalTime}\nPENDÊNCIAS: ${(linkedCampaign.currentState.pendingThreads ?? []).join('; ')}\nMISTÉRIOS: ${(linkedCampaign.currentState.openMysteries ?? []).join('; ')}`
        : 'CAMPANHA: Avulsa (sem campanha vinculada)';
      const transcript = visibleBranchMessages
        .slice(-14)
        .map((m) => `[${m.speakerName}]: ${m.content}`)
        .join('\n');

      const { result, model } = await syncSceneState({
        context: `${stateBlock}\n\nMEMÓRIAS JÁ SALVAS:\n${existingMemSummary || '(nenhuma)'}`,
        prompt: `Analise a cena abaixo e atualize local, data/hora ficcional, resumo do último acontecimento e novas memórias canônicas:\n\n${transcript}`,
      });

      const nextLocation =
        result.currentLocation?.trim() || linkedCampaign?.currentState.currentLocation || '';
      const nextDate =
        result.fictionalDate?.trim() || linkedCampaign?.currentState.fictionalDate || '';
      const nextTime =
        result.fictionalTime?.trim() || linkedCampaign?.currentState.fictionalTime || '';

      if (linkedCampaign && onSaveCampaign) {
        const mergeUnique = (base: string[], extra?: string[]) => {
          const seen = new Set(base.map((x) => x.trim().toLowerCase()));
          const out = [...base];
          for (const item of extra ?? []) {
            const clean = item.trim();
            if (clean && !seen.has(clean.toLowerCase())) {
              seen.add(clean.toLowerCase());
              out.push(clean);
            }
          }
          return out.slice(0, 25);
        };

        await onSaveCampaign(
          {
            ...linkedCampaign,
            currentState: {
              ...linkedCampaign.currentState,
              currentLocation: nextLocation || linkedCampaign.currentState.currentLocation,
              fictionalDate: nextDate || linkedCampaign.currentState.fictionalDate,
              fictionalTime: nextTime || linkedCampaign.currentState.fictionalTime,
              elapsedTime: result.elapsedTime?.trim() || linkedCampaign.currentState.elapsedTime,
              lastEventSummary:
                result.lastEventSummary?.trim() || linkedCampaign.currentState.lastEventSummary,
              openMysteries: mergeUnique(
                linkedCampaign.currentState.openMysteries ?? [],
                result.openMysteries
              ),
              pendingThreads: mergeUnique(
                linkedCampaign.currentState.pendingThreads ?? [],
                result.pendingThreads
              ),
            },
          },
          false
        );
      }

      let savedCount = 0;
      for (const pm of (result.newMemories ?? []).slice(0, 4)) {
        if (!pm.title?.trim() || !pm.content?.trim()) continue;
        const alreadyExists = memories.some(
          (m) => m.title.trim().toLowerCase() === pm.title.trim().toLowerCase()
        );
        if (alreadyExists) continue;
        await onSaveMemory(
          {
            id: makeId('mem'),
            ownerId: uid,
            universeId: universe.id,
            memoryType: (pm.memoryType as Memory['memoryType']) || 'campaign',
            title: pm.title.trim(),
            content: pm.content.trim(),
            fictionalDate: pm.fictionalDate || nextDate || undefined,
            locationName: pm.locationName || nextLocation || undefined,
            consequences: pm.consequences || undefined,
            status: 'approved',
            pinned: false,
            locked: false,
            previousVersions: [],
          },
          true
        );
        savedCount++;
      }

      await onRecordAudit(
        'Atualizar Cena',
        model,
        `Local: ${nextLocation || 'N/A'} · ${savedCount} nova(s) memória(s)`,
        Math.ceil(transcript.length / 4)
      );

      setLastSyncReport({
        location: nextLocation || undefined,
        dateTime: [nextDate, nextTime].filter(Boolean).join(' · ') || undefined,
        summary: result.lastEventSummary || '',
        savedMemories: savedCount,
        conflicts: result.conflicts ?? [],
      });
      setSideInspector(linkedCampaign ? 'campaign' : 'memories');
      onNotify?.(
        'success',
        linkedCampaign
          ? `Cena atualizada! Local: ${nextLocation || 'mantido'} · ${savedCount} memória(s) salva(s).`
          : `Memórias atualizadas! ${savedCount} memória(s) salva(s).`
      );
    } catch (err) {
      setChatError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncingScene(false);
    }
  };

  const handleSummarizeSession = async () => {
    if (!activeConversation || summarizing) return;
    setSummarizing(true);
    setChatError(null);
    try {
      const transcript = visibleBranchMessages
        .map((m) => `[${m.speakerName}]: ${m.content}`)
        .join('\n');
      const res = await generateSessionSummary({
        context: `Campanha: ${linkedCampaign?.name || 'Avulsa'} · Local: ${linkedCampaign?.currentState.currentLocation || 'N/A'}`,
        prompt: `Gere o resumo estruturado da conversa preservando todos os elementos-chave:\n\n${transcript}`,
      });
      await onSaveConversation({
        ...activeConversation,
        sessionSummary: res.result,
      });
      setSideInspector('history');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : String(err));
    } finally {
      setSummarizing(false);
    }
  };

  const handleEditSave = async (msg: ChatMessage) => {
    if (!editingText.trim()) return;
    setUndoStack((prev) => [...prev, { type: 'edit', previous: msg, nextContent: editingText.trim() }]);
    setRedoStack([]);
    await onSaveMessage({ ...msg, content: editingText.trim() }, false);
    setEditingMsgId(null);
  };

  const handleDeleteWithUndo = async (msg: ChatMessage) => {
    setUndoStack((prev) => [...prev, { type: 'delete', previous: msg }]);
    setRedoStack([]);
    await onDeleteMessage(msg.id);
  };

  const handleUndo = async () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, last]);
    if (last.type === 'edit') {
      await onSaveMessage(last.previous, false);
    } else if (last.type === 'delete') {
      await onSaveMessage(last.previous, true);
    }
  };

  const handleRedo = async () => {
    const last = redoStack[redoStack.length - 1];
    if (!last) return;
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, last]);
    if (last.type === 'edit' && last.nextContent !== undefined) {
      await onSaveMessage({ ...last.previous, content: last.nextContent }, false);
    } else if (last.type === 'delete') {
      await onDeleteMessage(last.previous.id);
    }
  };

  const handleExportConversation = async () => {
    if (!activeConversation) return;
    const md = [
      `# ${activeConversation.title}`,
      `Universo: ${universe.name}`,
      '',
      ...visibleBranchMessages.map(
        (m) => `### ${m.speakerName} (${m.roleType})\n${m.content}\n${m.note ? `> Nota: ${m.note}\n` : ''}`
      ),
    ].join('\n');

    await exportContent({
      baseFilename: activeConversation.title,
      title: activeConversation.title,
      format: exportFormat,
      jsonPayload: {
        universeId: universe.id,
        conversation: activeConversation,
        branches,
        messages: visibleBranchMessages,
      },
      markdownText: md,
    });
  };

  const handleImportHistoryFile = async (file: File) => {
    const text = await file.text();
    try {
      const parsed = JSON.parse(text);
      const importedMsgs: ChatMessage[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.messages)
          ? parsed.messages
          : [];
      if (importedMsgs.length > 0) {
        await onCreateConversation(`Importada — ${file.name}`, importedMsgs);
      }
    } catch {
      const lines = text.split(/\n\n+/).filter(Boolean);
      const msgs: ChatMessage[] = lines.map((line, i) => ({
        id: makeId('msg'),
        ownerId: uid,
        universeId: universe.id,
        conversationId: '',
        branchId: 'branch_main',
        sequence: i + 1,
        roleType: i % 2 === 0 ? 'narrator' : 'user',
        speakerName: i % 2 === 0 ? 'Narrador' : 'Jogador',
        content: line,
        pinned: false,
        isImportantEvent: false,
      }));
      await onCreateConversation(`Importada — ${file.name}`, msgs);
    }
  };

  if (!activeConversation) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <h2 className="text-xl font-bold font-display">Nenhuma conversa ativa em {universe.name}</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Crie uma nova sessão de RPG narrativo para interagir com seus personagens e memórias deste universo.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => onCreateConversation()}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Iniciar Nova Conversa</span>
          </button>
          <label className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4 text-violet-400" />
            <span>Importar Histórico</span>
            <input
              type="file"
              accept=".json,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportHistoryFile(f);
              }}
            />
          </label>
        </div>
      </div>
    );
  }

  const isLightMode = globalTheme === 'light-grimoire';
  const defaultDarkBgs = new Set(['#09080e', '#0a0712', '#0b0816', '#0e0b1a']);
  const effectiveCanvasBg =
    isLightMode && defaultDarkBgs.has((theme.backgroundColor || '').toLowerCase())
      ? '#F7F5FC'
      : theme.backgroundColor;

  return (
    <div
      className="relative flex flex-col h-[calc(100dvh-56px-76px-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-56px)] overflow-hidden transition-colors"
      style={{ backgroundColor: effectiveCanvasBg }}
    >
      {/* Imagem de fundo personalizada com opacidade */}
      {theme.backgroundImage && (
        <div
          className="absolute inset-0 pointer-events-none bg-cover bg-center"
          style={{
            backgroundImage: `url(${theme.backgroundImage})`,
            opacity: theme.backgroundOpacity / 100,
          }}
        />
      )}

      {/* Barra Superior Compacta do Chat (2 linhas ergonômicas no mobile, 1 linha no desktop) */}
      <div className="relative z-10 px-2.5 sm:px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 dark:bg-black/50 backdrop-blur-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 transition-colors">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 w-full sm:w-auto">
          <select
            aria-label="Conversa ativa"
            value={activeConversation.id}
            onChange={(e) => onSelectConversation(e.target.value)}
            className="flex-1 sm:flex-none min-w-0 sm:max-w-[230px] min-h-[40px] sm:min-h-[38px] px-2.5 rounded-xl sm:rounded-lg bg-[var(--bg-surface-alt)] dark:bg-white/10 border border-[var(--border-subtle)] dark:border-white/10 text-xs font-semibold text-[var(--text-primary)] dark:text-white truncate"
          >
            {conversations.map((c) => (
              <option key={c.id} value={c.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)] dark:bg-[#12101C] dark:text-white">
                {c.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Ramificação ativa"
            value={activeConversation.activeBranchId}
            onChange={(e) => onSwitchBranch(e.target.value)}
            className="max-w-[112px] sm:max-w-[138px] min-h-[40px] sm:min-h-[38px] px-2 rounded-xl sm:rounded-lg bg-[var(--accent-soft)] dark:bg-violet-500/20 border border-violet-500/35 dark:border-violet-400/30 text-xs text-[var(--accent-lavender)] dark:text-violet-200 truncate shrink-0"
          >
            {branches.length === 0 ? (
              <option value={activeConversation.activeBranchId}>Linha Principal</option>
            ) : (
              branches.map((b) => (
                <option key={b.id} value={b.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)] dark:bg-[#12101C] dark:text-white">
                  {b.name}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            title="Nova conversa"
            aria-label="Nova conversa"
            onClick={() => onCreateConversation()}
            className="min-h-[40px] min-w-[40px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-xl sm:rounded-lg bg-[#8B3DFF] sm:bg-[var(--accent-soft)] sm:dark:bg-white/10 hover:bg-[#7A2CF0] text-white sm:text-[var(--accent-lavender)] sm:dark:text-white sm:hover:text-white cursor-pointer shrink-0 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0 -mx-0.5 px-0.5">
          {[
            { id: 'campaign' as const, label: 'Campanha', icon: Swords },
            { id: 'characters' as const, label: 'Elenco', icon: Users },
            { id: 'memories' as const, label: 'Memória', icon: Layers },
            { id: 'history' as const, label: 'Buscar', icon: Search },
          ].map((btn) => {
            const Icon = btn.icon;
            const active = sideInspector === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                title={btn.label}
                aria-label={btn.label}
                onClick={() => setSideInspector(active ? null : btn.id)}
                className={`min-h-[38px] px-2.5 sm:px-0 sm:min-w-[38px] flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-violet-600 text-white'
                    : 'bg-[var(--bg-surface-alt)]/70 sm:bg-transparent dark:bg-white/5 sm:dark:bg-transparent text-[var(--text-primary)] dark:text-slate-200 hover:bg-[var(--bg-surface-alt)] dark:hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="sm:hidden">{btn.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            title="Personalização visual do chat"
            aria-label="Personalização visual do chat"
            onClick={() => setThemeDrawerOpen(true)}
            className="min-h-[38px] px-2.5 sm:px-0 sm:min-w-[38px] flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg bg-[var(--accent-soft)] sm:bg-transparent dark:bg-violet-500/15 sm:dark:bg-transparent text-[11px] font-medium text-[var(--accent-lavender)] dark:text-violet-300 hover:bg-[var(--bg-surface-alt)] dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="sm:hidden">Tema</span>
          </button>
        </div>
      </div>

      {/* Área Principal: Thread + Inspetor Lateral */}
      <div className="relative z-10 flex-1 flex overflow-hidden">
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4">
          <div
            className={`mx-auto ${fontClass}`}
            style={{
              maxWidth: `${theme.maxWidthCh}ch`,
              display: 'flex',
              flexDirection: 'column',
              gap: `${theme.messageSpacingPx}px`,
            }}
          >
            {filteredMessages.map((msg) => {
              const speakerChar = msg.speakerId
                ? characters.find((c) => c.id === msg.speakerId)
                : undefined;
              const roleStyle = theme.roleStyles[msg.roleType] || theme.roleStyles.narrator;

              const rawBg = speakerChar
                ? speakerChar.visualIdentity.bubbleBg
                : roleStyle.bg;
              const rawText = speakerChar
                ? speakerChar.visualIdentity.bubbleText
                : roleStyle.text;
              const rawBorder = speakerChar
                ? speakerChar.visualIdentity.bubbleBorder
                : roleStyle.border;
              const isDefaultDarkBubble =
                isLightMode &&
                msg.roleType !== 'user' &&
                !speakerChar &&
                ['#161226', '#130e24', '#161324', '#12101c', '#1a152e', '#1c1630'].includes(
                  (rawBg || '').toLowerCase()
                );

              const bg = isDefaultDarkBubble ? '#FFFFFF' : rawBg;
              const textColor = isDefaultDarkBubble ? '#141024' : rawText;
              const borderColor = isDefaultDarkBubble ? 'rgba(20, 16, 36, 0.12)' : rawBorder;
              const accent = speakerChar
                ? speakerChar.visualIdentity.accentColor
                : isLightMode && theme.accentColor.toLowerCase() === '#b48cff'
                  ? '#7C3AED'
                  : theme.accentColor;

              const alignClass =
                roleStyle.align === 'right'
                  ? 'ml-auto items-end'
                  : roleStyle.align === 'center'
                    ? 'mx-auto items-center'
                    : 'mr-auto items-start';

              const radiusPx =
                theme.bubbleShape === 'sharp'
                  ? 4
                  : theme.bubbleShape === 'pill-soft'
                    ? Math.min(28, theme.borderRadiusPx + 6)
                    : theme.borderRadiusPx;

              const alts = msg.alternatives || [];
              const altIdx = msg.activeAlternativeIndex ?? 0;

              return (
                <div key={msg.id} className={`flex flex-col max-w-[95%] sm:max-w-[85%] ${alignClass}`}>
                  {/* Identidade de Fala */}
                  {msg.roleType !== 'narrator' && (
                    <div className="flex items-center gap-2 mb-1 px-1">
                      {speakerChar?.avatarUrl && (
                        <img
                          src={speakerChar.avatarUrl}
                          alt={msg.speakerName}
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-cover border"
                          style={{ borderColor: accent }}
                        />
                      )}
                      <span className="text-xs font-semibold" style={{ color: accent }}>
                        {msg.speakerName}
                      </span>
                      {speakerChar?.visualIdentity.speechTag && (
                        <span className="text-[11px] text-slate-400">
                          · {speakerChar.visualIdentity.speechTag}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Balão da Mensagem */}
                  <div
                    className="relative group w-full px-4 py-3 border transition-colors"
                    style={{
                      backgroundColor: bg,
                      color: textColor,
                      borderColor: theme.bubbleShape === 'editorial' ? 'transparent' : borderColor,
                      borderRadius: `${radiusPx}px`,
                      opacity: theme.elementTransparency / 100,
                      fontSize: `${theme.fontSizePx}px`,
                      lineHeight: theme.lineHeight,
                    }}
                  >
                    {msg.imageDataUrl && (
                      <div className="mb-3 rounded-xl overflow-hidden border border-white/10">
                        <img
                          src={msg.imageDataUrl}
                          alt={msg.content}
                          referrerPolicy="no-referrer"
                          className="w-full h-auto object-cover"
                        />
                        {msg.imageAspectRatio && (
                          <p className="px-2.5 py-1 text-[11px] text-slate-300 bg-black/50 font-mono-tabular">
                            Proporção {msg.imageAspectRatio} · gemini-nano-banana-3
                          </p>
                        )}
                      </div>
                    )}

                    {editingMsgId === msg.id ? (
                      <div className="space-y-2">
                        <textarea
                          rows={4}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="w-full p-2.5 rounded-lg bg-black/30 border border-violet-500 text-sm text-white"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="px-3 py-1.5 rounded-lg text-xs border border-white/15 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditSave(msg)}
                            className="px-3 py-1.5 rounded-lg text-xs bg-violet-600 text-white cursor-pointer"
                          >
                            Salvar Edição
                          </button>
                        </div>
                      </div>
                    ) : (
                      <FormattedMessage text={msg.content} accentColor={accent} />
                    )}

                    {msg.note && (
                      <div className="mt-2 pt-2 border-t border-white/10 text-xs text-amber-200/90 flex items-center gap-1.5">
                        <StickyNote className="w-3.5 h-3.5 shrink-0" />
                        <span>{msg.note}</span>
                      </div>
                    )}

                    {msg.thoughtSummary && (
                      <details className="mt-2 pt-2 border-t border-white/10 text-xs text-violet-200/80">
                        <summary className="cursor-pointer font-medium">
                          Linha de raciocínio ({msg.modelUsed})
                        </summary>
                        <p className="mt-1 whitespace-pre-wrap">{msg.thoughtSummary}</p>
                      </details>
                    )}

                    {/* Rodapé de Metadados + Controles Rápidos */}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-75">
                      <div className="flex items-center gap-2 font-mono-tabular">
                        {msg.pinned && <span className="text-amber-300">Fixada</span>}
                        {msg.isImportantEvent && <span className="text-violet-300">Evento Relevante</span>}
                        {msg.modelUsed && <span>{msg.modelUsed}</span>}
                        {alts.length > 1 && (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="Alternativa anterior"
                              disabled={altIdx <= 0}
                              onClick={() => {
                                const prevIdx = Math.max(0, altIdx - 1);
                                onSaveMessage(
                                  { ...msg, content: alts[prevIdx], activeAlternativeIndex: prevIdx },
                                  false
                                );
                              }}
                              className="p-0.5 hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <span>
                              {altIdx + 1}/{alts.length}
                            </span>
                            <button
                              type="button"
                              aria-label="Próxima alternativa"
                              disabled={altIdx >= alts.length - 1}
                              onClick={() => {
                                const nextIdx = Math.min(alts.length - 1, altIdx + 1);
                                onSaveMessage(
                                  { ...msg, content: alts[nextIdx], activeAlternativeIndex: nextIdx },
                                  false
                                );
                              }}
                              className="p-0.5 hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 sm:gap-1">
                        {/* Botão direto de Ramificar */}
                        <button
                          type="button"
                          title="Ramificar história a partir desta mensagem"
                          aria-label="Ramificar história"
                          onClick={() => {
                            setBranchModalMsg(msg);
                            setBranchName(`Ramificação #${msg.sequence}`);
                          }}
                          className="min-h-[36px] min-w-[36px] sm:min-h-[30px] sm:min-w-[30px] flex items-center justify-center rounded-lg hover:bg-white/10 text-violet-300 cursor-pointer"
                        >
                          <GitBranch className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Mais ações da mensagem"
                          aria-label="Mais ações"
                          onClick={() => setOpenMenuId(openMenuId === msg.id ? null : msg.id)}
                          className="min-h-[36px] min-w-[36px] sm:min-h-[30px] sm:min-w-[30px] flex items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer"
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Menu de Ações da Mensagem */}
                    {openMenuId === msg.id && (
                      <div className="mt-2 p-2 rounded-xl border border-violet-500/30 bg-[var(--bg-surface)] text-[var(--text-primary)] dark:bg-[#0F0D18] dark:text-slate-100 text-xs grid grid-cols-2 sm:grid-cols-3 gap-1.5 shadow-xl">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(msg.id);
                            setEditingText(msg.content);
                            setOpenMenuId(null);
                          }}
                          className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(msg.content);
                            onNotify?.('success', 'Mensagem copiada para a área de transferência.');
                            setOpenMenuId(null);
                          }}
                          className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copiar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSaveMessage({ ...msg, pinned: !msg.pinned }, false);
                            onNotify?.('info', msg.pinned ? 'Mensagem desafixada.' : 'Mensagem fixada.');
                            setOpenMenuId(null);
                          }}
                          className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <Pin className="w-3.5 h-3.5" /> {msg.pinned ? 'Desafixar' : 'Fixar'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextVal = !msg.isImportantEvent;
                            await onSaveMessage({ ...msg, isImportantEvent: nextVal }, false);
                            if (nextVal) {
                              await onSaveEvent(
                                {
                                  id: makeId('evt'),
                                  ownerId: uid,
                                  universeId: universe.id,
                                  campaignId: linkedCampaign?.id,
                                  title: `Evento: ${msg.speakerName}`,
                                  description: msg.content.slice(0, 500),
                                  eventType: 'major',
                                  fictionalDate: linkedCampaign?.currentState.fictionalDate || 'Data atual',
                                  fictionalTime: linkedCampaign?.currentState.fictionalTime || '',
                                  locationName: linkedCampaign?.currentState.currentLocation || '',
                                  sourceMessageId: msg.id,
                                  orderIndex: events.length + 1,
                                },
                                true
                              );
                              onNotify?.('success', 'Marcada como acontecimento importante.');
                            }
                            setOpenMenuId(null);
                          }}
                          className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <Bookmark className="w-3.5 h-3.5" /> Evento
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNoteModalMsg(msg);
                            setNoteText(msg.note || '');
                            setOpenMenuId(null);
                          }}
                          className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <StickyNote className="w-3.5 h-3.5" /> Nota
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            handleRegenerateOrAlt(msg, false);
                          }}
                          className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Regenerar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            handleRegenerateOrAlt(msg, true);
                          }}
                          className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" /> Alternativa
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            handleContinueMessage(msg);
                          }}
                          className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" /> Continuar
                        </button>
                        {alts.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const targetIdx = altIdx > 0 ? altIdx - 1 : alts.length - 1;
                              onSaveMessage(
                                { ...msg, content: alts[targetIdx], activeAlternativeIndex: targetIdx },
                                false
                              );
                              onNotify?.('info', `Versão ${targetIdx + 1}/${alts.length} restaurada.`);
                              setOpenMenuId(null);
                            }}
                            className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Restaurar versão
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const keyword = msg.content
                              .replace(/[^\p{L}\p{N}\s]/gu, ' ')
                              .split(/\s+/)
                              .find((w) => w.length >= 5) || '';
                            setMemoryFilterTerm(keyword);
                            setSideInspector('memories');
                            setOpenMenuId(null);
                          }}
                          className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <Brain className="w-3.5 h-3.5" /> Memória ligada
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const seed = visibleBranchMessages.filter((m) => m.sequence <= msg.sequence);
                            onCreateConversation(`Derivada — ${activeConversation.title}`, seed);
                            setOpenMenuId(null);
                          }}
                          className="p-2 rounded-lg hover:bg-white/10 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" /> Nova Conversa
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            handleDeleteWithUndo(msg);
                            onNotify?.('info', 'Mensagem excluída. Use Desfazer para restaurar.');
                          }}
                          className="p-2 rounded-lg hover:bg-rose-500/20 text-rose-300 flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Excluir
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Ação rápida: Continuar última resposta da IA */}
            {!sending &&
              filteredMessages.length > 0 &&
              (filteredMessages[filteredMessages.length - 1].roleType === 'narrator' ||
                filteredMessages[filteredMessages.length - 1].roleType === 'character') && (
                <div className="mr-auto">
                  <button
                    type="button"
                    onClick={() => handleContinueMessage(filteredMessages[filteredMessages.length - 1])}
                    className="min-h-[36px] px-3.5 rounded-xl border border-violet-500/35 bg-[var(--accent-soft)] hover:bg-[#8B3DFF] text-[var(--accent-lavender)] hover:text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span>Continuar resposta</span>
                  </button>
                </div>
              )}

            {/* Stream em tempo real com opção de interromper */}
            {sending && (
              <div className="mr-auto max-w-[92%] sm:max-w-[85%] rounded-2xl border border-violet-500/35 bg-[var(--bg-surface)] dark:bg-[#161226] px-4 py-3 text-sm text-[var(--text-primary)] dark:text-slate-100 space-y-2 shadow-lg shadow-violet-950/15 dark:shadow-violet-950/30">
                {streamingThought && (
                  <p className="text-xs text-[var(--accent-lavender)] italic border-b border-[var(--border-subtle)] pb-1.5">
                    Raciocínio: {streamingThought}
                  </p>
                )}
                <div>
                  {streamingText ? (
                    <FormattedMessage
                      text={streamingText}
                      accentColor={isLightMode ? '#7C3AED' : '#B48CFF'}
                    />
                  ) : (
                    <span className="inline-flex items-center gap-2 text-[var(--accent-lavender)]">
                      <span>Tecendo narrativa</span>
                      <span className="inline-flex gap-1" aria-hidden="true">
                        <span className="w-1.5 h-1.5 rounded-full bg-violet-500 dark:bg-violet-400 animate-bounce" />
                        <span className="w-1.5 h-1.5 rounded-full bg-violet-500 dark:bg-violet-400 animate-bounce [animation-delay:120ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-violet-500 dark:bg-violet-400 animate-bounce [animation-delay:240ms]" />
                      </span>
                    </span>
                  )}
                </div>
                {abortControllerRef.current && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={handleStopGeneration}
                      className="min-h-[32px] px-2.5 rounded-lg border border-rose-400/40 bg-rose-500/15 hover:bg-rose-600 text-rose-200 hover:text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Interromper geração</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Painel / Gaveta Lateral de Contexto Rápido */}
        {sideInspector && (
          <aside className="chat-inspector-panel fixed inset-y-0 right-0 z-40 w-full sm:w-96 lg:static bg-[var(--bg-surface)] text-[var(--text-primary)] dark:bg-[#110E1B] dark:text-slate-100 border-l border-[var(--border-subtle)] dark:border-violet-500/20 flex flex-col">
            <div className="p-4 border-b border-[var(--border-subtle)] dark:border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-bold font-display">
                {sideInspector === 'campaign' && 'Estado Atual da Campanha'}
                {sideInspector === 'characters' && 'Personagens Participantes'}
                {sideInspector === 'memories' && 'Memória & Documentos'}
                {sideInspector === 'history' && 'Histórico, Resumo & Exportação'}
                {sideInspector === 'audit' && 'Auditoria de Continuidade'}
                {sideInspector === 'image' && 'Gerar Cena (nano-banana-3)'}
              </h3>
              <button
                type="button"
                aria-label="Fechar inspetor"
                onClick={() => setSideInspector(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-alt)] dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {sideInspector === 'image' && (
                <form onSubmit={handleGenerateImage} className="space-y-4">
                  <p className="text-slate-300 leading-relaxed">
                    Gere ilustrações de cena, retratos ou paisagens usando <span className="text-violet-300 font-medium">gemini-nano-banana-3</span>.
                  </p>
                  <label className="block space-y-1.5">
                    <span className="font-medium text-slate-200">Descrição da Cena</span>
                    <textarea
                      required
                      rows={4}
                      value={imgPrompt}
                      onChange={(e) => setImgPrompt(e.target.value)}
                      placeholder="Ex.: Lyra segurando um astrolábio brilhante entre estantes de obsidiana..."
                      className="w-full p-3 rounded-xl border border-white/15 bg-black/40 text-sm text-white"
                    />
                  </label>
                  <div className="space-y-1.5">
                    <span className="font-medium text-slate-200">Proporção (Aspect Ratio)</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {ASPECT_RATIO_OPTIONS.map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => setImgAspect(ratio)}
                          className={`min-h-[38px] rounded-lg border font-mono-tabular text-xs cursor-pointer ${
                            imgAspect === ratio
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-white/15 bg-black/30 text-slate-300'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={generatingImg}
                    className="w-full min-h-[44px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium cursor-pointer"
                  >
                    {generatingImg ? 'Gerando ilustração...' : 'Gerar e Inserir no Chat'}
                  </button>
                </form>
              )}

              {sideInspector === 'audit' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={auditing}
                    onClick={handleRunAudit}
                    className="w-full min-h-[42px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium cursor-pointer"
                  >
                    {auditing ? 'Analisando com Gemini 4 Carbon (Thinking HIGH)...' : 'Executar Nova Auditoria'}
                  </button>
                  {auditResult && (
                    <div className="space-y-3">
                      <div className="p-3 rounded-xl border border-violet-500/30 bg-violet-500/10">
                        <p className="font-semibold text-violet-200">Status: {auditResult.overallStatus.toUpperCase()}</p>
                        <p className="mt-1 text-slate-300 leading-relaxed">{auditResult.summary}</p>
                      </div>
                      {auditResult.issues.map((iss, idx) => (
                        <div key={idx} className="p-3 rounded-xl border border-white/10 bg-black/30 space-y-1">
                          <p className="font-semibold text-amber-300">
                            {iss.severity} · {iss.category}
                          </p>
                          <p className="text-slate-200">{iss.description}</p>
                          <p className="text-slate-400">Recomendação: {iss.recommendation}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {sideInspector === 'memories' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      disabled={syncingScene}
                      onClick={handleSyncScene}
                      className="w-full min-h-[42px] rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] disabled:opacity-60 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-4 h-4 ${syncingScene ? 'animate-spin' : ''}`} />
                      <span>
                        {syncingScene ? 'Atualizando cena...' : 'Atualizar Memórias e Local (1 clique)'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={extractingMem}
                      onClick={handleExtractMemories}
                      className="w-full min-h-[40px] rounded-xl border border-violet-500/40 bg-[var(--accent-soft)] hover:bg-[#8B3DFF] hover:text-white text-[var(--accent-lavender)] font-medium cursor-pointer transition-colors"
                    >
                      {extractingMem ? 'Analisando cena...' : 'Apenas Propor Memórias para Revisão'}
                    </button>
                  </div>

                  {extractedMem && (
                    <div className="space-y-2">
                      {extractedMem.conflicts.map((conf, idx) => (
                        <div key={idx} className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 space-y-1">
                          <p className="font-semibold text-rose-300">Conflito Detectado: {conf.existingTitle}</p>
                          <p className="text-slate-200">{conf.newClaim}</p>
                          <p className="text-slate-400">{conf.explanation}</p>
                        </div>
                      ))}
                      {extractedMem.proposedMemories.map((pm, idx) => (
                        <div key={idx} className="p-3 rounded-xl border border-violet-500/30 bg-black/40 space-y-2">
                          <p className="font-semibold text-white">{pm.title}</p>
                          <p className="text-slate-300">{pm.content}</p>
                          <button
                            type="button"
                            onClick={async () => {
                              await onSaveMemory(
                                {
                                  id: makeId('mem'),
                                  ownerId: uid,
                                  universeId: universe.id,
                                  memoryType: (pm.memoryType as Memory['memoryType']) || 'campaign',
                                  title: pm.title,
                                  content: pm.content,
                                  fictionalDate: pm.fictionalDate || linkedCampaign?.currentState.fictionalDate,
                                  locationName: pm.locationName || linkedCampaign?.currentState.currentLocation,
                                  consequences: pm.consequences,
                                  status: 'approved',
                                  pinned: false,
                                  locked: false,
                                  previousVersions: [],
                                },
                                true
                              );
                              setExtractedMem({
                                ...extractedMem,
                                proposedMemories: extractedMem.proposedMemories.filter((_, i) => i !== idx),
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Aprovar Memória
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-slate-200">Memórias Ativas ({memories.length})</p>
                      {memoryFilterTerm && (
                        <button
                          type="button"
                          onClick={() => setMemoryFilterTerm('')}
                          className="text-[11px] text-violet-300 hover:underline cursor-pointer"
                        >
                          Limpar filtro
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={memoryFilterTerm}
                      onChange={(e) => setMemoryFilterTerm(e.target.value)}
                      placeholder="Filtrar memórias relacionadas..."
                      className="w-full min-h-[36px] px-3 rounded-lg border border-white/15 bg-black/40 text-xs text-white"
                    />
                    {memories
                      .filter((m) => {
                        const q = memoryFilterTerm.trim().toLowerCase();
                        if (!q) return true;
                        return `${m.title} ${m.content} ${m.locationName || ''}`.toLowerCase().includes(q);
                      })
                      .slice(0, 12)
                      .map((m) => (
                        <div key={m.id} className="p-2.5 rounded-lg border border-white/10 bg-black/30">
                          <p className="font-medium text-violet-300">{m.title}</p>
                          <p className="text-slate-300 mt-0.5">{m.content}</p>
                        </div>
                      ))}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <p className="font-semibold text-slate-200">Documentos ({documents.length})</p>
                    {documents.slice(0, 5).map((d) => (
                      <div key={d.id} className="p-2.5 rounded-lg border border-white/10 bg-black/30 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-violet-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium text-white truncate">{d.title}</p>
                          <p className="text-slate-400">
                            {d.isOfficialReference ? 'Referência Oficial' : 'Documento'} · Prioridade {d.priority}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {sideInspector === 'campaign' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={syncingScene}
                    onClick={handleSyncScene}
                    className="w-full min-h-[42px] rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncingScene ? 'animate-spin' : ''}`} />
                    <span>
                      {syncingScene ? 'Atualizando estado e memórias...' : 'Atualizar Memórias e Local'}
                    </span>
                  </button>

                  {lastSyncReport && (
                    <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-1.5">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5" />
                        <span>Sincronização concluída</span>
                      </p>
                      {lastSyncReport.location && (
                        <p className="text-[var(--text-primary)] dark:text-slate-100">
                          Local: {lastSyncReport.location}
                        </p>
                      )}
                      {lastSyncReport.dateTime && (
                        <p className="text-[var(--text-secondary)] dark:text-slate-300 font-mono-tabular">
                          {lastSyncReport.dateTime}
                        </p>
                      )}
                      <p className="text-[var(--text-secondary)] dark:text-slate-300">
                        {lastSyncReport.savedMemories} nova(s) memória(s) canônica(s) salva(s).
                      </p>
                      {lastSyncReport.summary && (
                        <p className="text-[var(--text-secondary)] dark:text-slate-300 italic pt-1 border-t border-emerald-500/20">
                          {lastSyncReport.summary}
                        </p>
                      )}
                      {lastSyncReport.conflicts.length > 0 && (
                        <div className="pt-1.5 space-y-1">
                          <p className="font-semibold text-rose-500 dark:text-rose-300">
                            {lastSyncReport.conflicts.length} possível(is) conflito(s)
                          </p>
                          {lastSyncReport.conflicts.map((c, idx) => (
                            <p key={idx} className="text-[var(--text-secondary)] dark:text-slate-300">
                              • {c.existingTitle}: {c.explanation}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {linkedCampaign ? (
                    <>
                      <div className="p-3 rounded-xl border border-white/10 bg-black/30 space-y-1.5">
                        <p className="font-semibold text-violet-300">{linkedCampaign.name}</p>
                        <p className="text-slate-300 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-violet-400" />
                          {linkedCampaign.currentState.currentLocation}
                        </p>
                        <p className="font-mono-tabular text-slate-400">
                          {linkedCampaign.currentState.fictionalDate} · {linkedCampaign.currentState.fictionalTime}
                        </p>
                        {linkedCampaign.currentState.lastEventSummary && (
                          <p className="text-[11px] text-slate-300 pt-1.5 border-t border-white/10 leading-relaxed">
                            {linkedCampaign.currentState.lastEventSummary}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="font-semibold text-slate-200">Objetivos Ativos</p>
                        {(linkedCampaign.objectives ?? []).map((obj, i) => (
                          <p key={i} className="text-slate-300">• {obj}</p>
                        ))}
                      </div>
                      <div className="space-y-1">
                        <p className="font-semibold text-slate-200">Pendências</p>
                        {(linkedCampaign.currentState.pendingThreads ?? []).map((t, i) => (
                          <p key={i} className="text-amber-300">• {t}</p>
                        ))}
                      </div>
                      {(linkedCampaign.currentState.openMysteries ?? []).length > 0 && (
                        <div className="space-y-1">
                          <p className="font-semibold text-slate-200">Mistérios em Aberto</p>
                          {linkedCampaign.currentState.openMysteries.map((m, i) => (
                            <p key={i} className="text-violet-300">• {m}</p>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-slate-400">Nenhuma campanha vinculada a esta conversa.</p>
                  )}
                </div>
              )}

              {sideInspector === 'characters' && (
                <div className="space-y-2.5">
                  {characters.map((ch) => {
                    const participating = (activeConversation.participantIds ?? []).includes(ch.id);
                    return (
                      <div key={ch.id} className="p-3 rounded-xl border border-white/10 bg-black/30 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {ch.avatarUrl && (
                            <img
                              src={ch.avatarUrl}
                              alt={ch.displayName}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">{ch.displayName}</p>
                            <p className="text-slate-400 truncate">{ch.identification.occupation || ch.controlType}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const set = new Set(activeConversation.participantIds ?? []);
                            if (set.has(ch.id)) set.delete(ch.id);
                            else set.add(ch.id);
                            onSaveConversation({ ...activeConversation, participantIds: Array.from(set) });
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer ${
                            participating ? 'bg-violet-600 text-white' : 'border border-white/15 text-slate-300'
                          }`}
                        >
                          {participating ? 'Em cena' : 'Adicionar'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {sideInspector === 'history' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="font-semibold text-slate-200">Pesquisar no Histórico</p>
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Buscar palavras ou falas..."
                      className="w-full min-h-[38px] px-3 rounded-lg border border-white/15 bg-black/40 text-white"
                    />
                    <div className="flex gap-2 items-center">
                      <input
                        type="date"
                        value={dateFilter}
                        onChange={(e) => setDateFilter(e.target.value)}
                        className="flex-1 min-h-[38px] px-2 rounded-lg border border-white/15 bg-black/40 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setOnlyPinned(!onlyPinned)}
                        className={`min-h-[38px] px-3 rounded-lg border cursor-pointer ${
                          onlyPinned ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-white/15 text-slate-300'
                        }`}
                      >
                        Fixadas
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <p className="font-semibold text-slate-200">Resumo Estruturado da Sessão</p>
                    <button
                      type="button"
                      disabled={summarizing}
                      onClick={handleSummarizeSession}
                      className="w-full min-h-[40px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium cursor-pointer"
                    >
                      {summarizing ? 'Gerando resumo...' : 'Gerar Resumo (Preserva Histórico)'}
                    </button>
                    {activeConversation.sessionSummary && (
                      <div className="p-3 rounded-xl border border-white/10 bg-black/40 text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {activeConversation.sessionSummary}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <p className="font-semibold text-slate-200">Exportar & Importar Conversa</p>
                    <div className="flex gap-2">
                      <select
                        value={exportFormat}
                        onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
                        className="flex-1 min-h-[40px] px-2.5 rounded-xl border border-white/15 bg-black/40 text-white"
                      >
                        <option value="md">Markdown (.md)</option>
                        <option value="txt">Texto (.txt)</option>
                        <option value="json">JSON Completo (.json)</option>
                        <option value="pdf">PDF (.pdf)</option>
                        <option value="docx">Word (.docx)</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleExportConversation}
                        className="min-h-[40px] px-3 rounded-xl bg-violet-600 text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-4 h-4" /> Exportar
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Erro Visível */}
      {chatError && (
        <div className="relative z-10 mx-3 mb-2 p-3 rounded-xl border border-rose-500/40 bg-rose-950/90 text-xs text-rose-100 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {chatError}
          </span>
          <button type="button" onClick={() => setChatError(null)} className="underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* Barra Rápida de Ferramentas & Campo de Digitação (claro & escuro + mobile) */}
      <div className="relative z-10 px-2.5 sm:px-6 pb-2.5 pt-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 dark:bg-black/65 backdrop-blur-md space-y-1.5 sm:space-y-2 transition-colors">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2 overflow-x-auto no-scrollbar py-0.5">
          {/* Seletor Rápido de Modelo / Pensamento */}
          <div className="flex items-center gap-1 shrink-0">
            {(settings.aiProvider || 'gemini') === 'gemini' ? (
              MODEL_CATALOG.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  title={m.description}
                  onClick={() => setSelectedModel(m.id)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    selectedModel === m.id
                      ? 'bg-[#8B3DFF] text-white'
                      : 'bg-[var(--bg-surface-alt)] dark:bg-white/10 text-[var(--text-secondary)] dark:text-slate-300 hover:text-[var(--text-primary)] dark:hover:bg-white/20'
                  }`}
                >
                  {m.shortLabel}
                </button>
              ))
            ) : (
              <span className="min-h-[34px] px-2.5 rounded-lg bg-[var(--accent-soft)] border border-violet-500/35 text-[11px] font-medium text-[var(--accent-lavender)] inline-flex items-center whitespace-nowrap shrink-0">
                {AI_PROVIDER_CATALOG.find((p) => p.id === settings.aiProvider)?.shortLabel}
                {settings.externalModelId ? ` · ${settings.externalModelId}` : ''}
              </span>
            )}
          </div>

          {/* Ferramentas Rápidas */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSideInspector(sideInspector === 'image' ? null : 'image')}
              className="min-h-[34px] px-2.5 rounded-lg bg-[var(--bg-surface-alt)] dark:bg-white/10 hover:bg-[#8B3DFF] hover:text-white text-xs text-[var(--text-primary)] dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-lavender)]" />
              <span>Cena IA</span>
            </button>
            <button
              type="button"
              onClick={handleRunAudit}
              className="min-h-[34px] px-2.5 rounded-lg bg-[var(--bg-surface-alt)] dark:bg-white/10 hover:bg-[#8B3DFF] hover:text-white text-xs text-[var(--text-primary)] dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-lavender)]" />
              <span>Auditar</span>
            </button>
            <button
              type="button"
              disabled={syncingScene}
              onClick={handleSyncScene}
              title="Atualizar memórias, local e estado da campanha com 1 clique"
              className="min-h-[34px] px-2.5 rounded-lg border border-violet-500/35 bg-[var(--accent-soft)] hover:bg-[#8B3DFF] hover:text-white disabled:opacity-60 text-xs font-medium text-[var(--accent-lavender)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingScene ? 'animate-spin' : ''}`} />
              <span>{syncingScene ? 'Sincronizando...' : 'Atualizar cena'}</span>
            </button>
            <button
              type="button"
              onClick={handleExtractMemories}
              className="min-h-[34px] px-2.5 rounded-lg bg-[var(--bg-surface-alt)] dark:bg-white/10 hover:bg-[#8B3DFF] hover:text-white text-xs text-[var(--text-primary)] dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
            >
              <Brain className="w-3.5 h-3.5 text-[var(--accent-lavender)]" />
              <span>Memória</span>
            </button>
            <button
              type="button"
              title="Desfazer última edição/exclusão"
              aria-label="Desfazer"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[var(--bg-surface-alt)] dark:bg-white/10 disabled:opacity-30 text-[var(--text-primary)] dark:text-white cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Refazer"
              aria-label="Refazer"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[var(--bg-surface-alt)] dark:bg-white/10 disabled:opacity-30 text-[var(--text-primary)] dark:text-white cursor-pointer shrink-0"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Ferramentas de Formatação Rápida & Rolador de Dados (1 linha rolável no mobile) */}
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              title="Inserir ação em itálico"
              onClick={() => insertFormat('*', '*')}
              className="min-h-[32px] px-2.5 rounded-lg bg-[var(--bg-surface-alt)]/80 dark:bg-white/8 hover:bg-[var(--bg-surface-alt)] dark:hover:bg-white/15 text-[11px] text-[var(--text-secondary)] dark:text-slate-300 whitespace-nowrap cursor-pointer shrink-0"
            >
              *Ação*
            </button>
            <button
              type="button"
              title="Inserir negrito"
              onClick={() => insertFormat('**', '**')}
              className="min-h-[32px] px-2.5 rounded-lg bg-[var(--bg-surface-alt)]/80 dark:bg-white/8 hover:bg-[var(--bg-surface-alt)] dark:hover:bg-white/15 text-[11px] font-semibold text-[var(--text-secondary)] dark:text-slate-300 whitespace-nowrap cursor-pointer shrink-0"
            >
              **Negrito**
            </button>
            <button
              type="button"
              title="Inserir travessão de diálogo"
              onClick={() => insertFormat('— ')}
              className="min-h-[32px] px-2.5 rounded-lg bg-[var(--bg-surface-alt)]/80 dark:bg-white/8 hover:bg-[var(--bg-surface-alt)] dark:hover:bg-white/15 text-[11px] text-[var(--text-secondary)] dark:text-slate-300 whitespace-nowrap cursor-pointer shrink-0"
            >
              — Fala
            </button>
            <button
              type="button"
              title="Inserir citação"
              onClick={() => insertFormat('> ')}
              className="min-h-[32px] px-2.5 rounded-lg bg-[var(--bg-surface-alt)]/80 dark:bg-white/8 hover:bg-[var(--bg-surface-alt)] dark:hover:bg-white/15 text-[11px] text-[var(--text-secondary)] dark:text-slate-300 whitespace-nowrap cursor-pointer shrink-0"
            >
              &gt; Nota
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowDiceStrip((prev) => !prev)}
              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                showDiceStrip
                  ? 'bg-[#8B3DFF] text-white'
                  : 'bg-[var(--accent-soft)] dark:bg-white/8 hover:bg-[#8B3DFF] hover:text-white text-[var(--accent-lavender)]'
              }`}
            >
              <Dices className="w-3.5 h-3.5" />
              <span>Dados</span>
            </button>
            {showDiceStrip &&
              [4, 6, 8, 10, 12, 20].map((sides) => (
                <button
                  key={sides}
                  type="button"
                  onClick={() => rollDie(sides)}
                  className="min-h-[32px] px-2.5 rounded-lg border border-violet-500/35 bg-[var(--accent-soft)] dark:bg-violet-500/20 hover:bg-[#8B3DFF] hover:text-white text-[11px] font-mono-tabular text-[var(--accent-lavender)] dark:text-white cursor-pointer shrink-0 transition-colors"
                >
                  d{sides}
                </button>
              ))}
          </div>
        </div>

        <form onSubmit={handleSend} className="max-w-4xl mx-auto flex items-end gap-1.5 sm:gap-2">
          <select
            aria-label="Papel da mensagem"
            value={inputRole}
            onChange={(e) => setInputRole(e.target.value as MessageRoleType)}
            className="min-h-[46px] max-w-[92px] sm:max-w-none px-2 sm:px-2.5 rounded-xl border border-[var(--border-subtle)] dark:border-white/15 bg-[var(--bg-canvas)] dark:bg-black/50 text-xs text-[var(--text-primary)] dark:text-slate-200 shrink-0"
          >
            <option value="user">Jogador</option>
            <option value="narrator">Narrador</option>
            <option value="observation">Obs.</option>
            <option value="ooc">OOC</option>
          </select>

          <textarea
            ref={composerRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Fala ou ação..."
            className={`flex-1 min-w-0 min-h-[46px] max-h-36 px-3.5 py-2.5 rounded-xl text-base sm:text-sm text-[var(--text-primary)] dark:text-white placeholder:text-[var(--text-secondary)] resize-none focus:outline-none mobile-input-no-zoom ${
              theme.inputStyle === 'minimal'
                ? 'bg-transparent border-b border-[var(--border-subtle)] dark:border-white/25 rounded-none'
                : theme.inputStyle === 'solid'
                  ? 'bg-[var(--bg-canvas)] dark:bg-[#161324] border border-violet-500/30'
                  : 'bg-[var(--bg-canvas)]/90 dark:bg-white/10 backdrop-blur-md border border-[var(--border-subtle)] dark:border-white/15 focus:border-[#8B3DFF]'
            }`}
          />

          {sending && abortControllerRef.current ? (
            <button
              type="button"
              onClick={handleStopGeneration}
              aria-label="Interromper geração"
              title="Interromper geração"
              className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Enviar mensagem"
              className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] disabled:opacity-50 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </form>
      </div>

      {/* Modal de Ramificação (bottom sheet no mobile, claro & escuro) */}
      {branchModalMsg && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] dark:border-violet-500/30 bg-[var(--bg-surface)] dark:bg-[#12101C] text-[var(--text-primary)] dark:text-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
            <div className="w-10 h-1.5 rounded-full bg-[var(--border-subtle)] dark:bg-white/15 mx-auto sm:hidden" />
            <h3 className="text-base font-bold font-display">
              Criar Ramificação Narrativa
            </h3>
            <p className="text-xs text-[var(--text-secondary)] dark:text-slate-300 leading-relaxed">
              O histórico até a mensagem #{branchModalMsg.sequence} será preservado intacto. Os novos acontecimentos seguirão apenas nesta ramificação alternativa sem alterar a linha original.
            </p>
            <input
              type="text"
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] dark:border-white/15 bg-[var(--bg-canvas)] dark:bg-black/40 text-base sm:text-sm text-[var(--text-primary)] dark:text-white mobile-input-no-zoom"
              placeholder="Nome da ramificação..."
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBranchModalMsg(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] dark:border-white/15 text-xs text-[var(--text-secondary)] dark:text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!branchName.trim()) return;
                  await onCreateBranch(branchName.trim(), branchModalMsg);
                  setBranchModalMsg(null);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] text-white text-xs font-medium cursor-pointer"
              >
                Ramificar Aqui
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Nota Vinculada (bottom sheet no mobile, claro & escuro) */}
      {noteModalMsg && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] dark:border-violet-500/30 bg-[var(--bg-surface)] dark:bg-[#12101C] text-[var(--text-primary)] dark:text-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
            <div className="w-10 h-1.5 rounded-full bg-[var(--border-subtle)] dark:bg-white/15 mx-auto sm:hidden" />
            <h3 className="text-base font-bold font-display">Nota Vinculada à Mensagem</h3>
            <textarea
              rows={4}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              className="w-full p-3 rounded-xl border border-[var(--border-subtle)] dark:border-white/15 bg-[var(--bg-canvas)] dark:bg-black/40 text-base sm:text-sm text-[var(--text-primary)] dark:text-white mobile-input-no-zoom"
              placeholder="Anote pistas, intenções ou lembretes desta fala..."
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteModalMsg(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] dark:border-white/15 text-xs text-[var(--text-secondary)] dark:text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onSaveMessage({ ...noteModalMsg, note: noteText }, false);
                  setNoteModalMsg(null);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] text-white text-xs font-medium cursor-pointer"
              >
                Salvar Nota
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer de Personalização Visual */}
      {themeDrawerOpen && (
        <ChatThemeDrawer
          conversation={activeConversation}
          characters={characters}
          campaigns={campaigns}
          savedThemes={savedThemes}
          onClose={() => setThemeDrawerOpen(false)}
          onSaveConversation={onSaveConversation}
          onSaveThemePreset={onSaveThemePreset}
        />
      )}
    </div>
  );
};
