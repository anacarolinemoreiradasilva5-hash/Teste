/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  BookOpen,
  Compass,
  Home,
  MessageSquare,
  Settings,
  Sparkles,
  UserCog,
} from 'lucide-react';
import { auth, testConnection } from './lib/firebase';
import {
  createBackupSnapshot,
  createBranch,
  deleteMessage,
  deletePlayerProfile,
  deleteUniverse,
  deleteUniverseSubdoc,
  ensureUserProfile,
  importUniverseBundle,
  listAIProfilePresets,
  listAuditLogs,
  listBackups,
  listBranches,
  listChatThemePresets,
  listPlayerProfiles,
  listUniverses,
  LoadedUniverseData,
  loadUniverseWorkspace,
  makeId,
  recordAuditLog,
  saveAIProfilePreset,
  saveChatThemePreset,
  saveConversation,
  saveMessage,
  savePlayerProfile,
  saveUniverse,
  saveUniverseSettings,
  saveUniverseSubdoc,
  subscribeConversationMessages,
  transferEntityToUniverse,
  updateUserProfile,
} from './lib/firestoreService';
import { seedStarterUniverse } from './lib/seedStarterUniverse';
import {
  AuditLog,
  BackupSnapshot,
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
  DEFAULT_UNIVERSE_SETTINGS,
  LoreEntry,
  Memory,
  Organization,
  PlayerProfile,
  SavedAIProfile,
  SavedChatTheme,
  Timeline,
  Universe,
  UniverseAttachment,
  UniverseDocument,
  UniverseLocation,
  UniverseSettingsPayload,
  UserProfile,
} from './types/rpg';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { HomeView } from './components/HomeView';
import { UniversesView } from './components/UniversesView';
import { ChatView } from './components/ChatView';
import { LibrarySubTab, LibraryView } from './components/LibraryView';
import { AISettingsAndToolsView } from './components/AISettingsAndToolsView';
import { PlayerProfilesModal } from './components/PlayerProfilesModal';
import { VesperMark } from './components/VesperMark';

type AppTab = 'home' | 'universes' | 'chat' | 'library' | 'settings';

const EMPTY_WORKSPACE: LoadedUniverseData = {
  settings: DEFAULT_UNIVERSE_SETTINGS,
  characters: [],
  relationships: [],
  knowledge: [],
  locations: [],
  organizations: [],
  loreEntries: [],
  documents: [],
  attachments: [],
  tags: [],
  campaigns: [],
  events: [],
  timelines: [],
  memories: [],
  conversations: [],
};

function MainStudio() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [connectionWarning, setConnectionWarning] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [librarySubTab, setLibrarySubTab] = useState<LibrarySubTab>('characters');
  const [settingsSubTab, setSettingsSubTab] = useState<'ai' | 'audit' | 'search' | 'export' | 'general'>('ai');

  // Dados globais da conta
  const [universes, setUniverses] = useState<Universe[]>([]);
  const [activeUniverseId, setActiveUniverseId] = useState<string>('');
  const [savedThemes, setSavedThemes] = useState<SavedChatTheme[]>([]);
  const [aiProfiles, setAiProfiles] = useState<SavedAIProfile[]>([]);
  const [playerProfiles, setPlayerProfiles] = useState<PlayerProfile[]>([]);
  const [playerProfilesModal, setPlayerProfilesModal] = useState<{
    open: boolean;
    campaign: Campaign | null;
  }>({ open: false, campaign: null });
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [backups, setBackups] = useState<BackupSnapshot[]>([]);

  // Workspace estritamente isolado por universo
  const [workspace, setWorkspace] = useState<LoadedUniverseData>(EMPTY_WORKSPACE);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Conversa e ramificação ativas
  const [activeConversationId, setActiveConversationId] = useState<string>('');
  const [branches, setBranches] = useState<ConversationBranch[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingScenePrompt, setPendingScenePrompt] = useState<string>('');

  const autoSeededRef = useRef(false);

  // Aplica tema global (.dark no <html>)
  useEffect(() => {
    const isDark = (userProfile?.globalTheme || 'obsidian-violet') === 'obsidian-violet';
    document.documentElement.classList.toggle('dark', isDark);
  }, [userProfile?.globalTheme]);

  // Verifica conexão Firebase e observa Auth
  useEffect(() => {
    testConnection().then((res) => {
      if (!res.ok && res.error) setConnectionWarning(res.error);
    });

    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setUserProfile(null);
        setUniverses([]);
        setActiveUniverseId('');
        setWorkspace(EMPTY_WORKSPACE);
        setMessages([]);
        setBranches([]);
        autoSeededRef.current = false;
      }
    });
    return () => unsub();
  }, []);

  const refreshAccountData = useCallback(async (uid: string, preferredUniverseId?: string) => {
    const [univList, logs, bkps, themes, profiles, players] = await Promise.all([
      listUniverses(uid),
      listAuditLogs(uid),
      listBackups(uid),
      listChatThemePresets(uid),
      listAIProfilePresets(uid),
      listPlayerProfiles(uid),
    ]);
    setAuditLogs(logs);
    setBackups(bkps);
    setSavedThemes(themes);
    setAiProfiles(profiles);
    setPlayerProfiles(players);

    if (univList.length === 0 && !autoSeededRef.current) {
      autoSeededRef.current = true;
      setSeeding(true);
      try {
        const seededId = await seedStarterUniverse(uid);
        const reloaded = await listUniverses(uid);
        setUniverses(reloaded);
        setActiveUniverseId(seededId);
      } finally {
        setSeeding(false);
      }
      return;
    }

    setUniverses(univList);
    setActiveUniverseId((prev) => {
      if (preferredUniverseId && univList.some((u) => u.id === preferredUniverseId)) {
        return preferredUniverseId;
      }
      if (prev && univList.some((u) => u.id === prev)) return prev;
      return univList[0]?.id || '';
    });
  }, []);

  // Carrega perfil e dados iniciais após login
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const prof = await ensureUserProfile(user);
      if (cancelled) return;
      setUserProfile(prof);
      await refreshAccountData(user.uid);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, refreshAccountData]);

  // Carrega workspace isolado sempre que activeUniverseId muda
  useEffect(() => {
    if (!user || !activeUniverseId) {
      setWorkspace(EMPTY_WORKSPACE);
      setActiveConversationId('');
      setMessages([]);
      setBranches([]);
      return;
    }

    let cancelled = false;
    setLoadingWorkspace(true);
    // Zera imediatamente para impedir qualquer resíduo visual de outro universo
    setWorkspace(EMPTY_WORKSPACE);
    setMessages([]);
    setBranches([]);

    loadUniverseWorkspace(user.uid, activeUniverseId)
      .then((data) => {
        if (cancelled) return;
        setWorkspace(data);
        setActiveConversationId((prev) =>
          prev && data.conversations.some((c) => c.id === prev)
            ? prev
            : data.conversations[0]?.id || ''
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingWorkspace(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, activeUniverseId]);

  // Assina mensagens e ramificações da conversa ativa
  useEffect(() => {
    if (!user || !activeUniverseId || !activeConversationId) {
      setMessages([]);
      setBranches([]);
      return;
    }
    listBranches(user.uid, activeUniverseId, activeConversationId).then(setBranches);
    const unsub = subscribeConversationMessages(
      user.uid,
      activeUniverseId,
      activeConversationId,
      setMessages
    );
    return () => unsub();
  }, [user, activeUniverseId, activeConversationId]);

  const activeUniverse = useMemo(
    () => universes.find((u) => u.id === activeUniverseId) || null,
    [universes, activeUniverseId]
  );

  const activeConversation = useMemo(
    () => workspace.conversations.find((c) => c.id === activeConversationId) || null,
    [workspace.conversations, activeConversationId]
  );

  const handleSeedStarter = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    try {
      const id = await seedStarterUniverse(user.uid);
      await refreshAccountData(user.uid, id);
    } finally {
      setSeeding(false);
    }
  };

  // === Handlers de Universo ===
  const handleSaveUniverse = async (u: Universe, isNew: boolean) => {
    if (!user) return;
    await saveUniverse(user.uid, u, isNew);
    await refreshAccountData(user.uid, u.id);
  };

  const handleDeleteUniverse = async (universeId: string) => {
    if (!user) return;
    await deleteUniverse(user.uid, universeId);
    const remaining = universes.filter((u) => u.id !== universeId);
    setUniverses(remaining);
    if (activeUniverseId === universeId) {
      setActiveUniverseId(remaining[0]?.id || '');
    }
  };

  const handleTransferEntity = async (
    targetUniverseId: string,
    kind: 'character' | 'lore' | 'document' | 'memory',
    entity: Character | LoreEntry | UniverseDocument | Memory
  ) => {
    if (!user) return;
    await transferEntityToUniverse(user.uid, targetUniverseId, kind, entity);
  };

  const handleImportUniverseJson = async (file: File) => {
    if (!user) return;
    const text = await file.text();
    const parsed = JSON.parse(text);
    const bundle = parsed?.universe
      ? parsed
      : {
          universe: {
            id: makeId('univ'),
            ownerId: user.uid,
            name: parsed?.name || file.name.replace(/\.json$/i, ''),
            description: parsed?.description || 'Universo importado de arquivo JSON.',
            genre: parsed?.genre || 'Fantasia',
            language: parsed?.language || 'Português (Brasil)',
            originType: 'original' as const,
          },
        };
    const newId = await importUniverseBundle(user.uid, bundle);
    await refreshAccountData(user.uid, newId);
  };

  const handleCreateUniverseBundleWithAI = async (
    bundle: Parameters<typeof importUniverseBundle>[1]
  ) => {
    if (!user) return;
    const newId = await importUniverseBundle(user.uid, bundle, true);
    await refreshAccountData(user.uid, newId);
  };

  const openUserProfile = () => {
    setSettingsSubTab('general');
    setActiveTab('settings');
  };

  const openPlayerProfiles = (campaign?: Campaign) => {
    setPlayerProfilesModal({ open: true, campaign: campaign || null });
  };

  const handleSavePlayerProfile = async (profile: PlayerProfile, isNew: boolean) => {
    if (!user) return;
    await savePlayerProfile(user.uid, profile, isNew);
    setPlayerProfiles((prev) =>
      isNew ? [profile, ...prev] : prev.map((p) => (p.id === profile.id ? profile : p))
    );
  };

  const handleDeletePlayerProfile = async (profileId: string) => {
    if (!user) return;
    await deletePlayerProfile(user.uid, profileId);
    setPlayerProfiles((prev) => prev.filter((p) => p.id !== profileId));
  };

  const handleAssignPlayerProfileToCampaign = async (campaign: Campaign, playerProfileId: string) => {
    if (!user || !activeUniverse) return;
    if (!workspace.campaigns.some((c) => c.id === campaign.id)) return;
    const updated: Campaign = { ...campaign, playerProfileId: playerProfileId || '' };
    await handleSaveCampaign(updated, false);
    setPlayerProfilesModal((prev) =>
      prev.campaign?.id === campaign.id ? { ...prev, campaign: updated } : prev
    );
  };

  // === Handlers de Conversas, Ramificações & Mensagens ===
  const handleCreateConversation = async (initialTitle?: string, seedMsgs?: ChatMessage[]) => {
    if (!user || !activeUniverse) return;
    const convId = makeId('conv');
    const branchId = makeId('br_main');
    const conv: Conversation = {
      id: convId,
      ownerId: user.uid,
      universeId: activeUniverse.id,
      campaignId: workspace.campaigns[0]?.id,
      title: initialTitle || `Sessão ${workspace.conversations.length + 1} — ${activeUniverse.name}`.slice(0, 140),
      leadCharacterId: workspace.characters.find((c) => c.controlType === 'user')?.id,
      participantIds: workspace.characters.map((c) => c.id),
      narrativeMode: workspace.settings.defaultNarrativeMode,
      modelOverride: workspace.settings.defaultModel,
      activeBranchId: branchId,
      themeConfig: DEFAULT_CHAT_THEME,
      aiConfig: {},
    };
    await saveConversation(user.uid, activeUniverse.id, conv, true);
    if (seedMsgs && seedMsgs.length > 0) {
      for (let i = 0; i < seedMsgs.length; i++) {
        await saveMessage(
          user.uid,
          activeUniverse.id,
          convId,
          {
            ...seedMsgs[i],
            id: makeId('msg'),
            ownerId: user.uid,
            universeId: activeUniverse.id,
            conversationId: convId,
            branchId,
            sequence: i + 1,
          },
          true
        );
      }
    }
    setWorkspace((prev) => ({
      ...prev,
      conversations: [conv, ...prev.conversations],
    }));
    setActiveConversationId(convId);
    setActiveTab('chat');
  };

  const handleStartScenePrompt = async (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    if (!activeUniverse) {
      setActiveTab('universes');
      return;
    }
    setPendingScenePrompt(trimmed);
    await handleCreateConversation(trimmed.slice(0, 64));
  };

  const handleSaveConversation = async (conv: Conversation) => {
    if (!user || !activeUniverse) return;
    await saveConversation(user.uid, activeUniverse.id, conv, false);
    setWorkspace((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) => (c.id === conv.id ? conv : c)),
    }));
  };

  const handleSwitchBranch = async (branchId: string) => {
    if (!activeConversation) return;
    await handleSaveConversation({ ...activeConversation, activeBranchId: branchId });
  };

  const handleCreateBranch = async (name: string, forkedFromMessage: ChatMessage) => {
    if (!user || !activeUniverse || !activeConversation) return;
    const branch: ConversationBranch = {
      id: makeId('br'),
      ownerId: user.uid,
      universeId: activeUniverse.id,
      conversationId: activeConversation.id,
      name: name.slice(0, 120),
      parentBranchId: forkedFromMessage.branchId,
      forkedFromMessageId: forkedFromMessage.id,
      forkedSequence: forkedFromMessage.sequence,
    };
    await createBranch(user.uid, activeUniverse.id, activeConversation.id, branch);
    setBranches((prev) => [...prev, branch]);
    setWorkspace((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === activeConversation.id ? { ...c, activeBranchId: branch.id } : c
      ),
    }));
  };

  const handleSaveMessage = async (msg: ChatMessage, isNew: boolean) => {
    if (!user || !activeUniverse || !activeConversation) return;
    await saveMessage(user.uid, activeUniverse.id, activeConversation.id, msg, isNew);
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!user || !activeUniverse || !activeConversation) return;
    await deleteMessage(user.uid, activeUniverse.id, activeConversation.id, msgId);
  };

  // === Handlers de Subcoleções do Universo ===
  const upsertList = <T extends { id: string }>(list: T[], item: T, isNew: boolean): T[] =>
    isNew ? [item, ...list] : list.map((x) => (x.id === item.id ? item : x));

  const handleSaveCharacter = async (char: Character, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'characters', char, isNew);
    setWorkspace((prev) => ({ ...prev, characters: upsertList(prev.characters, char, isNew) }));
  };

  const handleDeleteCharacter = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'characters', id);
    setWorkspace((prev) => ({
      ...prev,
      characters: prev.characters.filter((c) => c.id !== id),
    }));
  };

  const handleSaveRelationship = async (rel: CharacterRelationship, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'relationships', rel, isNew);
    setWorkspace((prev) => ({
      ...prev,
      relationships: upsertList(prev.relationships, rel, isNew),
    }));
  };

  const handleDeleteRelationship = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'relationships', id);
    setWorkspace((prev) => ({
      ...prev,
      relationships: prev.relationships.filter((r) => r.id !== id),
    }));
  };

  const handleSaveKnowledge = async (item: CharacterKnowledge, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'characterKnowledge', item, isNew);
    setWorkspace((prev) => ({ ...prev, knowledge: upsertList(prev.knowledge, item, isNew) }));
  };

  const handleDeleteKnowledge = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'characterKnowledge', id);
    setWorkspace((prev) => ({ ...prev, knowledge: prev.knowledge.filter((k) => k.id !== id) }));
  };

  const handleSaveAttachment = async (att: UniverseAttachment) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'attachments', att, true, false);
    setWorkspace((prev) => ({ ...prev, attachments: [att, ...prev.attachments] }));
  };

  const handleDeleteAttachment = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'attachments', id);
    setWorkspace((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((a) => a.id !== id),
    }));
  };

  const handleSaveLocation = async (loc: UniverseLocation, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'locations', loc, isNew);
    setWorkspace((prev) => ({ ...prev, locations: upsertList(prev.locations, loc, isNew) }));
  };

  const handleDeleteLocation = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'locations', id);
    setWorkspace((prev) => ({ ...prev, locations: prev.locations.filter((l) => l.id !== id) }));
  };

  const handleSaveOrganization = async (org: Organization, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'organizations', org, isNew);
    setWorkspace((prev) => ({
      ...prev,
      organizations: upsertList(prev.organizations, org, isNew),
    }));
  };

  const handleDeleteOrganization = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'organizations', id);
    setWorkspace((prev) => ({
      ...prev,
      organizations: prev.organizations.filter((o) => o.id !== id),
    }));
  };

  const handleSaveLore = async (entry: LoreEntry, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'loreEntries', entry, isNew);
    setWorkspace((prev) => ({
      ...prev,
      loreEntries: upsertList(prev.loreEntries, entry, isNew),
    }));
  };

  const handleDeleteLore = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'loreEntries', id);
    setWorkspace((prev) => ({
      ...prev,
      loreEntries: prev.loreEntries.filter((l) => l.id !== id),
    }));
  };

  const handleSaveDocument = async (docItem: UniverseDocument, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'documents', docItem, isNew);
    setWorkspace((prev) => ({
      ...prev,
      documents: upsertList(prev.documents, docItem, isNew),
    }));
  };

  const handleDeleteDocument = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'documents', id);
    setWorkspace((prev) => ({ ...prev, documents: prev.documents.filter((d) => d.id !== id) }));
  };

  const handleSaveMemory = async (mem: Memory, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'memories', mem, isNew);
    setWorkspace((prev) => ({ ...prev, memories: upsertList(prev.memories, mem, isNew) }));
  };

  const handleDeleteMemory = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'memories', id);
    setWorkspace((prev) => ({ ...prev, memories: prev.memories.filter((m) => m.id !== id) }));
  };

  const handleSaveCampaign = async (camp: Campaign, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'campaigns', camp, isNew);
    setWorkspace((prev) => ({ ...prev, campaigns: upsertList(prev.campaigns, camp, isNew) }));
  };

  const handleDeleteCampaign = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'campaigns', id);
    setWorkspace((prev) => ({ ...prev, campaigns: prev.campaigns.filter((c) => c.id !== id) }));
  };

  const handleSaveEvent = async (evt: CampaignEvent, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'campaignEvents', evt, isNew);
    setWorkspace((prev) => ({
      ...prev,
      events: upsertList(prev.events, evt, isNew).sort((a, b) => a.orderIndex - b.orderIndex),
    }));
  };

  const handleDeleteEvent = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'campaignEvents', id);
    setWorkspace((prev) => ({ ...prev, events: prev.events.filter((e) => e.id !== id) }));
  };

  const handleSaveTimeline = async (tl: Timeline, isNew: boolean) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSubdoc(user.uid, activeUniverse.id, 'timelines', tl, isNew);
    setWorkspace((prev) => ({ ...prev, timelines: upsertList(prev.timelines, tl, isNew) }));
  };

  const handleDeleteTimeline = async (id: string) => {
    if (!user || !activeUniverse) return;
    await deleteUniverseSubdoc(user.uid, activeUniverse.id, 'timelines', id);
    setWorkspace((prev) => ({ ...prev, timelines: prev.timelines.filter((t) => t.id !== id) }));
  };

  // === Conta, Configurações & Auditoria ===
  const handleRecordAudit = async (
    action: string,
    model: string,
    summary: string,
    estimatedTokens: number
  ) => {
    if (!user) return;
    await recordAuditLog(user.uid, {
      universeId: activeUniverse?.id || 'global',
      action,
      model,
      summary,
      estimatedTokens,
    });
    const logs = await listAuditLogs(user.uid);
    setAuditLogs(logs);
  };

  const handleSaveThemePreset = async (name: string, config: ChatThemeConfig) => {
    if (!user) return;
    const preset: SavedChatTheme = {
      id: makeId('thm'),
      ownerId: user.uid,
      name,
      mode: config.mode,
      config,
    };
    await saveChatThemePreset(user.uid, preset, true);
    setSavedThemes((prev) => [preset, ...prev]);
  };

  const handleSaveAIProfile = async (profile: SavedAIProfile) => {
    if (!user) return;
    await saveAIProfilePreset(user.uid, profile, true);
    setAiProfiles((prev) => [profile, ...prev]);
  };

  const handleSaveUniverseSettings = async (payload: UniverseSettingsPayload) => {
    if (!user || !activeUniverse) return;
    await saveUniverseSettings(user.uid, activeUniverse.id, payload);
    setWorkspace((prev) => ({ ...prev, settings: payload }));
  };

  const handleUpdateUserProfile = async (
    patch: Partial<Pick<UserProfile, 'displayName' | 'platformName' | 'globalTheme' | 'defaultModel'>>
  ) => {
    if (!user || !userProfile) return;
    await updateUserProfile(user.uid, patch);
    setUserProfile({ ...userProfile, ...patch });
  };

  const handleCreateBackup = async (label: string) => {
    if (!user || !activeUniverse) return;
    const snapshotObj = {
      universe: activeUniverse,
      settings: workspace.settings,
      characters: workspace.characters,
      relationships: workspace.relationships,
      knowledge: workspace.knowledge,
      locations: workspace.locations,
      organizations: workspace.organizations,
      loreEntries: workspace.loreEntries,
      documents: workspace.documents,
      campaigns: workspace.campaigns,
      events: workspace.events,
      timelines: workspace.timelines,
      memories: workspace.memories,
    };
    const count =
      workspace.characters.length +
      workspace.loreEntries.length +
      workspace.memories.length +
      workspace.campaigns.length +
      workspace.documents.length;
    await createBackupSnapshot(user.uid, activeUniverse.id, label, snapshotObj, count);
    const bkps = await listBackups(user.uid);
    setBackups(bkps);
  };

  const handleRestoreBackup = async (snapshotJson: string) => {
    if (!user) return;
    const bundle = JSON.parse(snapshotJson);
    const newId = await importUniverseBundle(user.uid, bundle);
    await refreshAccountData(user.uid, newId);
    setActiveTab('universes');
  };

  // === Gate de Carregamento / Login ===
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#09080E] text-slate-100 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Sparkles className="w-7 h-7 text-violet-400 mx-auto animate-spin" />
          <p className="text-sm text-slate-300">Inicializando estúdio narrativo...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen platformName="Nyxis Chronicles" />;
  }

  if (!userProfile) {
    return (
      <div className="min-h-screen bg-[#09080E] text-slate-100 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Sparkles className="w-7 h-7 text-violet-400 mx-auto animate-spin" />
          <p className="text-sm text-slate-300">Carregando seu acervo e universos...</p>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Início', icon: Home },
    { id: 'universes', label: 'Universos', icon: Compass },
    { id: 'chat', label: 'Conversas', icon: MessageSquare },
    { id: 'library', label: 'Biblioteca', icon: BookOpen },
    { id: 'settings', label: 'IA & Config', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] bg-vesper-aura text-[var(--text-primary)] flex flex-col lg:flex-row">
      {/* Sidebar fixa para Desktop (256px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] z-30">
        <div className="p-5 border-b border-[var(--border-subtle)] space-y-1">
          <div className="flex items-center gap-2.5">
            <VesperMark className="w-6 h-6 shrink-0" />
            <span className="text-base font-bold font-display text-[var(--text-primary)] truncate">
              {userProfile.platformName}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] truncate">{userProfile.displayName}</p>
        </div>

        <div className="p-4 border-b border-[var(--border-subtle)] space-y-1.5">
          <label className="text-[11px] font-medium text-[var(--text-secondary)] block">
            Universo Ativo (Isolado)
          </label>
          <select
            aria-label="Selecionar universo ativo"
            value={activeUniverseId}
            onChange={(e) => setActiveUniverseId(e.target.value)}
            className="w-full min-h-[40px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-medium"
          >
            {universes.length === 0 ? (
              <option value="">Nenhum universo</option>
            ) : (
              universes.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))
            )}
          </select>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'settings') setSettingsSubTab('ai');
                  setActiveTab(item.id);
                }}
                className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer ${
                  active
                    ? 'bg-violet-600 text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
          {loadingWorkspace ? 'Sincronizando universo...' : `${workspace.characters.length} personagens · ${workspace.memories.length} memórias`}
        </div>
      </aside>

      {/* Conteúdo Principal */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-20 lg:pb-0">
        {/* Top Bar compacta (Mobile + Desktop) */}
        <header className="sticky top-0 z-20 h-14 px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 lg:hidden min-w-0">
            <VesperMark className="w-5 h-5 shrink-0" />
            <span className="text-sm font-bold font-display truncate">{userProfile.platformName}</span>
          </div>

          <div className="flex items-center gap-2 min-w-0 flex-1 lg:flex-initial justify-end lg:justify-start">
            <span className="hidden lg:inline text-xs text-[var(--text-secondary)]">
              Espaço ativo:
            </span>
            <span className="hidden sm:inline text-xs lg:text-sm font-semibold text-[var(--accent-lavender)] truncate">
              {activeUniverse ? activeUniverse.name : 'Sem universo selecionado'}
            </span>
            <button
              type="button"
              onClick={openUserProfile}
              title="Abrir configurações do perfil do usuário"
              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-violet-500/35 bg-violet-500/10 hover:bg-violet-600 hover:text-white text-xs font-medium text-violet-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <UserCog className="w-3.5 h-3.5" />
              <span>Perfil do Usuário</span>
            </button>
          </div>

          {connectionWarning && (
            <span className="text-xs text-amber-400 truncate">{connectionWarning}</span>
          )}
        </header>

        <main className="flex-1">
          {activeTab === 'home' && (
            <HomeView
              platformName={userProfile.platformName}
              userName={userProfile.displayName}
              universes={universes}
              activeUniverse={activeUniverse}
              settings={workspace.settings}
              conversations={workspace.conversations}
              campaigns={workspace.campaigns}
              playerProfiles={playerProfiles}
              characters={workspace.characters}
              auditLogs={auditLogs}
              onSelectUniverse={(id) => setActiveUniverseId(id)}
              onOpenConversation={(convId) => {
                setActiveConversationId(convId);
                setActiveTab('chat');
              }}
              onCreateUniverse={() => setActiveTab('universes')}
              onCreateConversation={() => handleCreateConversation()}
              onStartScenePrompt={handleStartScenePrompt}
              onNavigateTab={(tab, sub) => {
                if (tab === 'library' && sub) {
                  setLibrarySubTab(sub as LibrarySubTab);
                }
                if (tab === 'settings') {
                  setSettingsSubTab('ai');
                }
                setActiveTab(tab);
              }}
              onOpenPlayerProfile={openUserProfile}
              onOpenPlayerProfiles={openPlayerProfiles}
              onSeedStarter={handleSeedStarter}
              seeding={seeding}
            />
          )}

          {activeTab === 'universes' && (
            <UniversesView
              uid={user.uid}
              universes={universes}
              activeUniverse={activeUniverse}
              activeStats={{
                charactersCount: workspace.characters.length,
                campaignsCount: workspace.campaigns.length,
                conversationsCount: workspace.conversations.length,
                memoriesCount: workspace.memories.length,
                loreCount: workspace.loreEntries.length,
                docsCount: workspace.documents.length,
                locationsCount: workspace.locations.length,
                orgsCount: workspace.organizations.length,
              }}
              characters={workspace.characters}
              loreEntries={workspace.loreEntries}
              documents={workspace.documents}
              memories={workspace.memories}
              onSelectUniverse={(id) => setActiveUniverseId(id)}
              onSaveUniverse={handleSaveUniverse}
              onDeleteUniverse={handleDeleteUniverse}
              onOpenLibraryTab={(sub) => {
                setLibrarySubTab(sub as LibrarySubTab);
                setActiveTab('library');
              }}
              onOpenChat={() => setActiveTab('chat')}
              onOpenSettings={() => {
                setSettingsSubTab('ai');
                setActiveTab('settings');
              }}
              onTransferEntity={handleTransferEntity}
              onImportUniverseJson={handleImportUniverseJson}
              onCreateUniverseBundleWithAI={handleCreateUniverseBundleWithAI}
              onRecordAudit={handleRecordAudit}
            />
          )}

          {activeTab === 'chat' && activeUniverse && (
            <ChatView
              uid={user.uid}
              universe={activeUniverse}
              settings={workspace.settings}
              conversations={workspace.conversations}
              activeConversation={activeConversation}
              branches={branches}
              messages={messages}
              characters={workspace.characters}
              relationships={workspace.relationships}
              knowledge={workspace.knowledge}
              locations={workspace.locations}
              organizations={workspace.organizations}
              loreEntries={workspace.loreEntries}
              documents={workspace.documents}
              memories={workspace.memories}
              campaigns={workspace.campaigns}
              playerProfiles={playerProfiles}
              events={workspace.events}
              savedThemes={savedThemes}
              onSelectConversation={(id) => setActiveConversationId(id)}
              onCreateConversation={handleCreateConversation}
              onSaveConversation={handleSaveConversation}
              onSwitchBranch={handleSwitchBranch}
              onCreateBranch={handleCreateBranch}
              onSaveMessage={handleSaveMessage}
              onDeleteMessage={handleDeleteMessage}
              onSaveMemory={handleSaveMemory}
              onSaveEvent={handleSaveEvent}
              onSaveThemePreset={handleSaveThemePreset}
              onRecordAudit={handleRecordAudit}
              initialDraftPrompt={pendingScenePrompt}
              onClearInitialDraftPrompt={() => setPendingScenePrompt('')}
            />
          )}

          {activeTab === 'chat' && !activeUniverse && (
            <div className="max-w-xl mx-auto p-8 text-center space-y-3">
              <h2 className="text-lg font-bold font-display">Selecione ou crie um universo primeiro</h2>
              <button
                type="button"
                onClick={() => setActiveTab('universes')}
                className="min-h-[44px] px-4 rounded-xl bg-violet-600 text-white text-xs font-medium cursor-pointer"
              >
                Ir para Universos
              </button>
            </div>
          )}

          {activeTab === 'library' && activeUniverse && (
            <LibraryView
              uid={user.uid}
              universe={activeUniverse}
              initialSubTab={librarySubTab}
              characters={workspace.characters}
              relationships={workspace.relationships}
              knowledge={workspace.knowledge}
              attachments={workspace.attachments}
              locations={workspace.locations}
              organizations={workspace.organizations}
              loreEntries={workspace.loreEntries}
              documents={workspace.documents}
              memories={workspace.memories}
              campaigns={workspace.campaigns}
              playerProfiles={playerProfiles}
              events={workspace.events}
              timelines={workspace.timelines}
              onOpenPlayerProfiles={openPlayerProfiles}
              onSaveCharacter={handleSaveCharacter}
              onDeleteCharacter={handleDeleteCharacter}
              onSaveRelationship={handleSaveRelationship}
              onDeleteRelationship={handleDeleteRelationship}
              onSaveKnowledge={handleSaveKnowledge}
              onDeleteKnowledge={handleDeleteKnowledge}
              onSaveAttachment={handleSaveAttachment}
              onDeleteAttachment={handleDeleteAttachment}
              onSaveLocation={handleSaveLocation}
              onDeleteLocation={handleDeleteLocation}
              onSaveOrganization={handleSaveOrganization}
              onDeleteOrganization={handleDeleteOrganization}
              onSaveLore={handleSaveLore}
              onDeleteLore={handleDeleteLore}
              onSaveDocument={handleSaveDocument}
              onDeleteDocument={handleDeleteDocument}
              onSaveMemory={handleSaveMemory}
              onDeleteMemory={handleDeleteMemory}
              onSaveCampaign={handleSaveCampaign}
              onDeleteCampaign={handleDeleteCampaign}
              onSaveEvent={handleSaveEvent}
              onDeleteEvent={handleDeleteEvent}
              onSaveTimeline={handleSaveTimeline}
              onDeleteTimeline={handleDeleteTimeline}
              onRecordAudit={handleRecordAudit}
            />
          )}

          {activeTab === 'library' && !activeUniverse && (
            <div className="max-w-xl mx-auto p-8 text-center space-y-3">
              <h2 className="text-lg font-bold font-display">Nenhum universo selecionado</h2>
              <button
                type="button"
                onClick={() => setActiveTab('universes')}
                className="min-h-[44px] px-4 rounded-xl bg-violet-600 text-white text-xs font-medium cursor-pointer"
              >
                Abrir Biblioteca de Universos
              </button>
            </div>
          )}

          {activeTab === 'settings' && (
            <AISettingsAndToolsView
              uid={user.uid}
              userProfile={userProfile}
              universe={activeUniverse}
              initialSubTab={settingsSubTab}
              settings={workspace.settings}
              characters={workspace.characters}
              relationships={workspace.relationships}
              knowledge={workspace.knowledge}
              locations={workspace.locations}
              organizations={workspace.organizations}
              loreEntries={workspace.loreEntries}
              documents={workspace.documents}
              memories={workspace.memories}
              campaigns={workspace.campaigns}
              events={workspace.events}
              timelines={workspace.timelines}
              conversations={workspace.conversations}
              activeMessages={messages}
              aiProfiles={aiProfiles}
              playerProfiles={playerProfiles}
              auditLogs={auditLogs}
              backups={backups}
              onSaveSettings={handleSaveUniverseSettings}
              onSaveAIProfile={handleSaveAIProfile}
              onOpenPlayerProfiles={() => openPlayerProfiles()}
              onUpdateUserProfile={handleUpdateUserProfile}
              onCreateBackup={handleCreateBackup}
              onRestoreBackup={handleRestoreBackup}
              onImportUniverseJson={handleImportUniverseJson}
              onRecordAudit={handleRecordAudit}
              onNavigateToEntity={(target, subTab, convId) => {
                if (target === 'chat') {
                  if (convId) setActiveConversationId(convId);
                  setActiveTab('chat');
                } else {
                  if (subTab) setLibrarySubTab(subTab as LibrarySubTab);
                  setActiveTab('library');
                }
              }}
              onSignOut={() => signOut(auth)}
            />
          )}
        </main>
      </div>

      {playerProfilesModal.open && user && (
        <PlayerProfilesModal
          uid={user.uid}
          playerProfiles={playerProfiles}
          campaign={playerProfilesModal.campaign}
          onSavePlayerProfile={handleSavePlayerProfile}
          onDeletePlayerProfile={handleDeletePlayerProfile}
          onAssignToCampaign={handleAssignPlayerProfileToCampaign}
          onClose={() => setPlayerProfilesModal({ open: false, campaign: null })}
        />
      )}

      {/* Bottom Navigation Bar estilo dock flutuante Vésper no Mobile */}
      <nav className="lg:hidden fixed bottom-2 inset-x-3 z-30 h-14 pb-[env(safe-area-inset-bottom)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-xl shadow-black/40 grid grid-cols-5 items-center px-1">
        {(['home', 'universes', 'chat', 'library', 'settings'] as AppTab[]).map((tabId) => {
          const item = navItems.find((n) => n.id === tabId)!;
          const Icon = item.icon;
          const active = activeTab === item.id;
          if (tabId === 'chat') {
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                onClick={() => setActiveTab('chat')}
                className="flex items-center justify-center cursor-pointer"
              >
                <span
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-transform shadow-lg ${
                    active
                      ? 'bg-[#8B3DFF] ring-4 ring-[#8B3DFF]/25 scale-105'
                      : 'bg-[#8B3DFF]/90 ring-4 ring-[#8B3DFF]/15'
                  }`}
                >
                  <VesperMark variant="white" className="w-5 h-5" />
                </span>
              </button>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'settings') setSettingsSubTab('ai');
                setActiveTab(item.id);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                active ? 'text-[var(--accent-lavender)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[64px] whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainStudio />
    </ErrorBoundary>
  );
}
