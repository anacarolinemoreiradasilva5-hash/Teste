import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AuditLog,
  BackupSnapshot,
  Campaign,
  CampaignEvent,
  Character,
  CharacterKnowledge,
  CharacterRelationship,
  ChatMessage,
  Conversation,
  ConversationBranch,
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
  UniverseSettingDoc,
  UniverseSettingsPayload,
  UniverseTag,
  UserProfile,
} from '../types/rpg';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      out[k] = v.filter((item) => item !== undefined);
    } else if (v && typeof v === 'object' && !(v instanceof Date) && !('_methodName' in (v as object))) {
      out[k] = stripUndefined(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

function clampStr(val: string | undefined, max: number): string | undefined {
  if (val === undefined) return undefined;
  return val.length > max ? val.slice(0, max) : val;
}

export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      uid: user.uid,
      displayName: clampStr(user.displayName || 'Narrador', 120) || 'Narrador',
      email: clampStr(user.email || '', 200) || '',
      photoURL: clampStr(user.photoURL || '', 500) || '',
      platformName: 'Nyxis Chronicles',
      globalTheme: 'obsidian-violet',
      defaultModel: 'gemini-4-hydrogen',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, stripUndefined(profile as unknown as Record<string, unknown>));
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, 'displayName' | 'platformName' | 'globalTheme' | 'defaultModel'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...stripUndefined(patch as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// === Universos ===

export async function listUniverses(uid: string): Promise<Universe[]> {
  const path = `users/${uid}/universes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'universes'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Universe);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUniverse(uid: string, universe: Universe, isNew: boolean): Promise<void> {
  const path = `users/${uid}/universes/${universe.id}`;
  try {
    const ref = doc(db, 'users', uid, 'universes', universe.id);
    const payload = stripUndefined({
      ...universe,
      ownerId: uid,
      name: clampStr(universe.name, 120),
      description: clampStr(universe.description, 4000),
      coverImage: clampStr(universe.coverImage, 500),
      backgroundImage: clampStr(universe.backgroundImage, 500),
      generalInfo: clampStr(universe.generalInfo, 12000),
      specificRules: clampStr(universe.specificRules, 12000),
    } as unknown as Record<string, unknown>);

    if (isNew) {
      const batch = writeBatch(db);
      batch.set(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const settingsRef = doc(db, 'users', uid, 'universes', universe.id, 'settings', 'default');
      batch.set(settingsRef, {
        id: 'default',
        ownerId: uid,
        universeId: universe.id,
        kind: 'universe_settings',
        payload: DEFAULT_UNIVERSE_SETTINGS,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      const { id: _id, ownerId: _ownerId, createdAt: _createdAt, ...updatable } = payload;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteUniverse(uid: string, universeId: string): Promise<void> {
  const path = `users/${uid}/universes/${universeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'universes', universeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Dados Isolados do Universo Ativo ===

export interface LoadedUniverseData {
  settings: UniverseSettingsPayload;
  characters: Character[];
  relationships: CharacterRelationship[];
  knowledge: CharacterKnowledge[];
  locations: UniverseLocation[];
  organizations: Organization[];
  loreEntries: LoreEntry[];
  documents: UniverseDocument[];
  attachments: UniverseAttachment[];
  tags: UniverseTag[];
  campaigns: Campaign[];
  events: CampaignEvent[];
  timelines: Timeline[];
  memories: Memory[];
  conversations: Conversation[];
}

async function listUniverseSubcollection<T>(
  uid: string,
  universeId: string,
  subcollection: string,
  maxItems = 100
): Promise<T[]> {
  const path = `users/${uid}/universes/${universeId}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'users', uid, 'universes', universeId, subcollection),
      where('ownerId', '==', uid),
      where('universeId', '==', universeId),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadUniverseWorkspace(
  uid: string,
  universeId: string
): Promise<LoadedUniverseData> {
  const [
    settingsDocs,
    characters,
    relationships,
    knowledge,
    locations,
    organizations,
    loreEntries,
    documents,
    attachments,
    tags,
    campaigns,
    events,
    timelines,
    memories,
    conversations,
  ] = await Promise.all([
    listUniverseSubcollection<UniverseSettingDoc>(uid, universeId, 'settings', 10),
    listUniverseSubcollection<Character>(uid, universeId, 'characters', 80),
    listUniverseSubcollection<CharacterRelationship>(uid, universeId, 'relationships', 120),
    listUniverseSubcollection<CharacterKnowledge>(uid, universeId, 'characterKnowledge', 150),
    listUniverseSubcollection<UniverseLocation>(uid, universeId, 'locations', 80),
    listUniverseSubcollection<Organization>(uid, universeId, 'organizations', 60),
    listUniverseSubcollection<LoreEntry>(uid, universeId, 'loreEntries', 150),
    listUniverseSubcollection<UniverseDocument>(uid, universeId, 'documents', 80),
    listUniverseSubcollection<UniverseAttachment>(uid, universeId, 'attachments', 80),
    listUniverseSubcollection<UniverseTag>(uid, universeId, 'tags', 60),
    listUniverseSubcollection<Campaign>(uid, universeId, 'campaigns', 40),
    listUniverseSubcollection<CampaignEvent>(uid, universeId, 'campaignEvents', 150),
    listUniverseSubcollection<Timeline>(uid, universeId, 'timelines', 20),
    listUniverseSubcollection<Memory>(uid, universeId, 'memories', 150),
    listUniverseSubcollection<Conversation>(uid, universeId, 'conversations', 60),
  ]);

  const settingsDoc = settingsDocs.find((s) => s.kind === 'universe_settings');
  const settings: UniverseSettingsPayload = settingsDoc?.payload
    ? {
        ...DEFAULT_UNIVERSE_SETTINGS,
        ...settingsDoc.payload,
        sliders: { ...DEFAULT_UNIVERSE_SETTINGS.sliders, ...(settingsDoc.payload.sliders ?? {}) },
        autonomy: { ...DEFAULT_UNIVERSE_SETTINGS.autonomy, ...(settingsDoc.payload.autonomy ?? {}) },
        instructions: {
          ...DEFAULT_UNIVERSE_SETTINGS.instructions,
          ...(settingsDoc.payload.instructions ?? {}),
        },
      }
    : DEFAULT_UNIVERSE_SETTINGS;

  return {
    settings,
    characters,
    relationships,
    knowledge,
    locations,
    organizations,
    loreEntries,
    documents,
    attachments,
    tags,
    campaigns,
    events: events.sort((a, b) => a.orderIndex - b.orderIndex),
    timelines,
    memories,
    conversations,
  };
}

export async function saveUniverseSettings(
  uid: string,
  universeId: string,
  payload: UniverseSettingsPayload
): Promise<void> {
  const path = `users/${uid}/universes/${universeId}/settings/default`;
  try {
    const ref = doc(db, 'users', uid, 'universes', universeId, 'settings', 'default');
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        payload: stripUndefined(payload as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: 'default',
        ownerId: uid,
        universeId,
        kind: 'universe_settings',
        payload: stripUndefined(payload as unknown as Record<string, unknown>),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUniverseSubdoc<T extends { id: string; ownerId: string; universeId: string }>(
  uid: string,
  universeId: string,
  subcollection: string,
  item: T,
  isNew: boolean,
  hasUpdatedAt = true
): Promise<void> {
  const path = `users/${uid}/universes/${universeId}/${subcollection}/${item.id}`;
  try {
    const ref = doc(db, 'users', uid, 'universes', universeId, subcollection, item.id);
    const cleaned = stripUndefined({
      ...item,
      ownerId: uid,
      universeId,
    } as unknown as Record<string, unknown>);

    if (isNew) {
      await setDoc(ref, {
        ...cleaned,
        createdAt: serverTimestamp(),
        ...(hasUpdatedAt ? { updatedAt: serverTimestamp() } : {}),
      });
    } else {
      const { id: _id, ownerId: _o, universeId: _u, createdAt: _c, characterId: _cid, ...updatable } =
        cleaned;
      await updateDoc(ref, {
        ...updatable,
        ...(hasUpdatedAt ? { updatedAt: serverTimestamp() } : {}),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteUniverseSubdoc(
  uid: string,
  universeId: string,
  subcollection: string,
  docId: string
): Promise<void> {
  const path = `users/${uid}/universes/${universeId}/${subcollection}/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'universes', universeId, subcollection, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Conversas, Ramificações e Mensagens ===

export async function saveConversation(
  uid: string,
  universeId: string,
  conv: Conversation,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}/universes/${universeId}/conversations/${conv.id}`;
  try {
    const ref = doc(db, 'users', uid, 'universes', universeId, 'conversations', conv.id);
    const cleaned = stripUndefined({
      ...conv,
      ownerId: uid,
      universeId,
      title: clampStr(conv.title, 140),
      initialContext: clampStr(conv.initialContext, 4000),
      specificRules: clampStr(conv.specificRules, 4000),
      sessionSummary: clampStr(conv.sessionSummary, 12000),
    } as unknown as Record<string, unknown>);

    if (isNew) {
      const batch = writeBatch(db);
      batch.set(ref, {
        ...cleaned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const mainBranchRef = doc(
        db,
        'users',
        uid,
        'universes',
        universeId,
        'conversations',
        conv.id,
        'branches',
        conv.activeBranchId
      );
      batch.set(mainBranchRef, {
        id: conv.activeBranchId,
        ownerId: uid,
        universeId,
        conversationId: conv.id,
        name: 'Linha Principal',
        forkedSequence: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      const { id: _id, ownerId: _o, universeId: _u, createdAt: _c, ...updatable } = cleaned;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function listBranches(
  uid: string,
  universeId: string,
  conversationId: string
): Promise<ConversationBranch[]> {
  const path = `users/${uid}/universes/${universeId}/conversations/${conversationId}/branches`;
  try {
    const q = query(
      collection(db, 'users', uid, 'universes', universeId, 'conversations', conversationId, 'branches'),
      where('ownerId', '==', uid),
      where('universeId', '==', universeId),
      where('conversationId', '==', conversationId),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ConversationBranch);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createBranch(
  uid: string,
  universeId: string,
  conversationId: string,
  branch: ConversationBranch
): Promise<void> {
  const path = `users/${uid}/universes/${universeId}/conversations/${conversationId}/branches/${branch.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'users', uid, 'universes', universeId, 'conversations', conversationId, 'branches', branch.id),
      {
        ...stripUndefined(branch as unknown as Record<string, unknown>),
        ownerId: uid,
        universeId,
        conversationId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
    batch.update(doc(db, 'users', uid, 'universes', universeId, 'conversations', conversationId), {
      activeBranchId: branch.id,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeConversationMessages(
  uid: string,
  universeId: string,
  conversationId: string,
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = `users/${uid}/universes/${universeId}/conversations/${conversationId}/messages`;
  const q = query(
    collection(db, 'users', uid, 'universes', universeId, 'conversations', conversationId, 'messages'),
    where('ownerId', '==', uid),
    where('universeId', '==', universeId),
    where('conversationId', '==', conversationId),
    orderBy('sequence', 'asc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ChatMessage));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function listConversationMessages(
  uid: string,
  universeId: string,
  conversationId: string
): Promise<ChatMessage[]> {
  const path = `users/${uid}/universes/${universeId}/conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'universes', universeId, 'conversations', conversationId, 'messages'),
      where('ownerId', '==', uid),
      where('universeId', '==', universeId),
      where('conversationId', '==', conversationId),
      orderBy('sequence', 'asc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ChatMessage);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMessage(
  uid: string,
  universeId: string,
  conversationId: string,
  message: ChatMessage,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}/universes/${universeId}/conversations/${conversationId}/messages/${message.id}`;
  try {
    const ref = doc(
      db,
      'users',
      uid,
      'universes',
      universeId,
      'conversations',
      conversationId,
      'messages',
      message.id
    );
    const cleaned = stripUndefined({
      ...message,
      ownerId: uid,
      universeId,
      conversationId,
      content: clampStr(message.content, 32000),
      note: clampStr(message.note, 2000),
      thoughtSummary: clampStr(message.thoughtSummary, 4000),
      imageDataUrl: clampStr(message.imageDataUrl, 450000),
    } as unknown as Record<string, unknown>);

    if (isNew) {
      await setDoc(ref, {
        ...cleaned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const {
        id: _id,
        ownerId: _o,
        universeId: _u,
        conversationId: _cid,
        branchId: _bid,
        sequence: _seq,
        roleType: _rt,
        speakerId: _sid,
        speakerName: _sn,
        createdAt: _c,
        ...updatable
      } = cleaned;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteMessage(
  uid: string,
  universeId: string,
  conversationId: string,
  messageId: string
): Promise<void> {
  const path = `users/${uid}/universes/${universeId}/conversations/${conversationId}/messages/${messageId}`;
  try {
    await deleteDoc(
      doc(db, 'users', uid, 'universes', universeId, 'conversations', conversationId, 'messages', messageId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Transferência Manual Entre Universos ===

export async function transferEntityToUniverse(
  uid: string,
  targetUniverseId: string,
  kind: 'character' | 'lore' | 'document' | 'memory',
  entity: Character | LoreEntry | UniverseDocument | Memory
): Promise<void> {
  const newId = makeId(kind.slice(0, 4));
  const subcollectionMap = {
    character: 'characters',
    lore: 'loreEntries',
    document: 'documents',
    memory: 'memories',
  };
  await saveUniverseSubdoc(
    uid,
    targetUniverseId,
    subcollectionMap[kind],
    {
      ...entity,
      id: newId,
      ownerId: uid,
      universeId: targetUniverseId,
    },
    true
  );
}

// === Auditoria, Backups, Temas e Perfis Globais ===

export async function recordAuditLog(
  uid: string,
  entry: Omit<AuditLog, 'id' | 'ownerId' | 'createdAt'>
): Promise<void> {
  const id = makeId('log');
  const path = `users/${uid}/auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'auditLogs', id), {
      id,
      ownerId: uid,
      universeId: clampStr(entry.universeId, 128) || 'global',
      action: clampStr(entry.action, 120) || 'Operação',
      model: clampStr(entry.model, 64) || 'system',
      summary: clampStr(entry.summary, 2000) || '',
      estimatedTokens: Math.max(0, Math.round(entry.estimatedTokens || 0)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listAuditLogs(uid: string): Promise<AuditLog[]> {
  const path = `users/${uid}/auditLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'auditLogs'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AuditLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createBackupSnapshot(
  uid: string,
  universeId: string,
  label: string,
  snapshotObj: unknown,
  entityCount: number
): Promise<void> {
  const id = makeId('bkp');
  const path = `users/${uid}/backups/${id}`;
  const snapshotJson = JSON.stringify(snapshotObj);
  if (snapshotJson.length > 440000) {
    throw new Error('O snapshot excedeu 440KB para armazenamento direto em backup na nuvem. Exporte como arquivo JSON local.');
  }
  try {
    await setDoc(doc(db, 'users', uid, 'backups', id), {
      id,
      ownerId: uid,
      universeId,
      label: clampStr(label, 120) || 'Backup Manual',
      snapshotJson,
      entityCount,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listBackups(uid: string): Promise<BackupSnapshot[]> {
  const path = `users/${uid}/backups`;
  try {
    const q = query(
      collection(db, 'users', uid, 'backups'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as BackupSnapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChatThemePreset(uid: string, theme: SavedChatTheme, isNew: boolean): Promise<void> {
  const path = `users/${uid}/chatThemes/${theme.id}`;
  try {
    const ref = doc(db, 'users', uid, 'chatThemes', theme.id);
    if (isNew) {
      await setDoc(ref, {
        ...stripUndefined(theme as unknown as Record<string, unknown>),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: theme.name,
        mode: theme.mode,
        config: stripUndefined(theme.config as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function listChatThemePresets(uid: string): Promise<SavedChatTheme[]> {
  const path = `users/${uid}/chatThemes`;
  try {
    const q = query(collection(db, 'users', uid, 'chatThemes'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SavedChatTheme);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAIProfilePreset(uid: string, profile: SavedAIProfile, isNew: boolean): Promise<void> {
  const path = `users/${uid}/aiProfiles/${profile.id}`;
  try {
    const ref = doc(db, 'users', uid, 'aiProfiles', profile.id);
    if (isNew) {
      await setDoc(ref, {
        ...stripUndefined(profile as unknown as Record<string, unknown>),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: profile.name,
        model: profile.model,
        narrativeMode: profile.narrativeMode,
        config: stripUndefined(profile.config as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function listAIProfilePresets(uid: string): Promise<SavedAIProfile[]> {
  const path = `users/${uid}/aiProfiles`;
  try {
    const q = query(collection(db, 'users', uid, 'aiProfiles'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SavedAIProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listPlayerProfiles(uid: string): Promise<PlayerProfile[]> {
  const path = `users/${uid}/playerProfiles`;
  try {
    const q = query(collection(db, 'users', uid, 'playerProfiles'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PlayerProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePlayerProfile(
  uid: string,
  profile: PlayerProfile,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}/playerProfiles/${profile.id}`;
  try {
    const ref = doc(db, 'users', uid, 'playerProfiles', profile.id);
    const cleaned = stripUndefined({
      ...profile,
      ownerId: uid,
      name: clampStr(profile.name, 120) || 'Jogador',
      playerAlias: clampStr(profile.playerAlias, 80),
      playStyle: clampStr(profile.playStyle, 240),
      preferences: clampStr(profile.preferences, 1500),
      bio: clampStr(profile.bio, 2000),
      accentColor: clampStr(profile.accentColor, 32),
    } as unknown as Record<string, unknown>);

    if (isNew) {
      await setDoc(ref, {
        ...cleaned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _id, ownerId: _o, createdAt: _c, ...updatable } = cleaned;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deletePlayerProfile(uid: string, profileId: string): Promise<void> {
  const path = `users/${uid}/playerProfiles/${profileId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'playerProfiles', profileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Importação Completa de Universo (Preservando Relacionamentos) ===

export async function importUniverseBundle(
  uid: string,
  bundle: {
    universe: Universe;
    settings?: UniverseSettingsPayload;
    characters?: Character[];
    relationships?: CharacterRelationship[];
    knowledge?: CharacterKnowledge[];
    locations?: UniverseLocation[];
    organizations?: Organization[];
    loreEntries?: LoreEntry[];
    documents?: UniverseDocument[];
    attachments?: UniverseAttachment[];
    campaigns?: Campaign[];
    events?: CampaignEvent[];
    timelines?: Timeline[];
    memories?: Memory[];
    conversations?: Array<{
      conversation: Conversation;
      branches?: ConversationBranch[];
      messages?: ChatMessage[];
    }>;
  },
  preserveName = false
): Promise<string> {
  const newUniverseId = makeId('univ');
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', uid, 'universes', newUniverseId), {
    ...stripUndefined({
      ...bundle.universe,
      id: newUniverseId,
      ownerId: uid,
      name: (preserveName
        ? bundle.universe.name
        : `${bundle.universe.name} (Importado)`
      ).slice(0, 120),
    } as unknown as Record<string, unknown>),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', uid, 'universes', newUniverseId, 'settings', 'default'), {
    id: 'default',
    ownerId: uid,
    universeId: newUniverseId,
    kind: 'universe_settings',
    payload: stripUndefined((bundle.settings || DEFAULT_UNIVERSE_SETTINGS) as unknown as Record<string, unknown>),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const addList = <T extends { id: string }>(sub: string, items?: T[]) => {
    for (const item of items || []) {
      const ref = doc(db, 'users', uid, 'universes', newUniverseId, sub, item.id);
      batch.set(ref, {
        ...stripUndefined({ ...item, ownerId: uid, universeId: newUniverseId } as unknown as Record<string, unknown>),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  addList('characters', bundle.characters);
  addList('relationships', bundle.relationships);
  addList('characterKnowledge', bundle.knowledge);
  addList('locations', bundle.locations);
  addList('organizations', bundle.organizations);
  addList('loreEntries', bundle.loreEntries);
  addList('documents', bundle.documents);
  addList('attachments', bundle.attachments);
  addList('campaigns', bundle.campaigns);
  addList('campaignEvents', bundle.events);
  addList('timelines', bundle.timelines);
  addList('memories', bundle.memories);

  for (const cItem of bundle.conversations || []) {
    const convRef = doc(db, 'users', uid, 'universes', newUniverseId, 'conversations', cItem.conversation.id);
    batch.set(convRef, {
      ...stripUndefined({
        ...cItem.conversation,
        ownerId: uid,
        universeId: newUniverseId,
      } as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const br of cItem.branches || []) {
      const brRef = doc(
        db,
        'users',
        uid,
        'universes',
        newUniverseId,
        'conversations',
        cItem.conversation.id,
        'branches',
        br.id
      );
      batch.set(brRef, {
        ...stripUndefined({
          ...br,
          ownerId: uid,
          universeId: newUniverseId,
          conversationId: cItem.conversation.id,
        } as unknown as Record<string, unknown>),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const msg of (cItem.messages || []).slice(0, 120)) {
      const msgRef = doc(
        db,
        'users',
        uid,
        'universes',
        newUniverseId,
        'conversations',
        cItem.conversation.id,
        'messages',
        msg.id
      );
      batch.set(msgRef, {
        ...stripUndefined({
          ...msg,
          ownerId: uid,
          universeId: newUniverseId,
          conversationId: cItem.conversation.id,
        } as unknown as Record<string, unknown>),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  await batch.commit();
  return newUniverseId;
}
