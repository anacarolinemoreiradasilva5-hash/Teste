import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  GitMerge,
  History,
  Layers,
  Lock,
  MapPin,
  Pin,
  Plus,
  Search,
  Shield,
  Swords,
  Trash2,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  Campaign,
  CampaignEvent,
  CampaignEventType,
  Character,
  CharacterKnowledge,
  CharacterRelationship,
  LORE_CLASSIFICATION_LABELS,
  LoreClassification,
  LoreEntry,
  Memory,
  MemoryType,
  Organization,
  PlayerProfile,
  Timeline,
  Universe,
  UniverseAttachment,
  UniverseDocument,
  UniverseLocation,
} from '../types/rpg';
import { makeId } from '../lib/firestoreService';
import { assistCreateContent } from '../lib/geminiClient';
import { parseImportedFile } from '../lib/exportImport';
import { CharactersPanel } from './CharactersPanel';
import { AIAssistBar } from './AIAssistBar';

export type LibrarySubTab =
  | 'characters'
  | 'lore'
  | 'world'
  | 'documents'
  | 'memories'
  | 'campaigns';

interface LibraryViewProps {
  uid: string;
  universe: Universe;
  initialSubTab?: LibrarySubTab;
  characters: Character[];
  relationships: CharacterRelationship[];
  knowledge: CharacterKnowledge[];
  attachments: UniverseAttachment[];
  locations: UniverseLocation[];
  organizations: Organization[];
  loreEntries: LoreEntry[];
  documents: UniverseDocument[];
  memories: Memory[];
  campaigns: Campaign[];
  playerProfiles: PlayerProfile[];
  events: CampaignEvent[];
  timelines: Timeline[];
  onOpenPlayerProfiles: (campaign?: Campaign) => void;
  onOpenCampaignBook?: (campaignId?: string) => void;
  onSaveCharacter: (char: Character, isNew: boolean) => Promise<void>;
  onDeleteCharacter: (charId: string) => Promise<void>;
  onSaveRelationship: (rel: CharacterRelationship, isNew: boolean) => Promise<void>;
  onDeleteRelationship: (relId: string) => Promise<void>;
  onSaveKnowledge: (item: CharacterKnowledge, isNew: boolean) => Promise<void>;
  onDeleteKnowledge: (knowId: string) => Promise<void>;
  onSaveAttachment: (att: UniverseAttachment) => Promise<void>;
  onDeleteAttachment: (attId: string) => Promise<void>;
  onSaveLocation: (loc: UniverseLocation, isNew: boolean) => Promise<void>;
  onDeleteLocation: (locId: string) => Promise<void>;
  onSaveOrganization: (org: Organization, isNew: boolean) => Promise<void>;
  onDeleteOrganization: (orgId: string) => Promise<void>;
  onSaveLore: (entry: LoreEntry, isNew: boolean) => Promise<void>;
  onDeleteLore: (entryId: string) => Promise<void>;
  onSaveDocument: (docItem: UniverseDocument, isNew: boolean) => Promise<void>;
  onDeleteDocument: (docId: string) => Promise<void>;
  onSaveMemory: (mem: Memory, isNew: boolean) => Promise<void>;
  onDeleteMemory: (memId: string) => Promise<void>;
  onSaveCampaign: (camp: Campaign, isNew: boolean) => Promise<void>;
  onDeleteCampaign: (campId: string) => Promise<void>;
  onSaveEvent: (evt: CampaignEvent, isNew: boolean) => Promise<void>;
  onDeleteEvent: (evtId: string) => Promise<void>;
  onSaveTimeline: (tl: Timeline, isNew: boolean) => Promise<void>;
  onDeleteTimeline: (tlId: string) => Promise<void>;
  onRecordAudit: (action: string, model: string, summary: string, estimatedTokens: number) => Promise<void>;
}

const MEMORY_TYPE_LABELS: Record<MemoryType, string> = {
  universe: 'Memória do Universo',
  character: 'Memória de Personagem',
  campaign: 'Memória da Campanha',
  conversation: 'Memória da Conversa',
  permanent: 'Fato Permanente',
  temporary: 'Nota Temporária',
};

const EVENT_TYPE_LABELS: Record<CampaignEventType, string> = {
  major: 'Evento Principal',
  secondary: 'Evento Secundário',
  location_change: 'Mudança de Local',
  encounter: 'Encontro',
  conflict: 'Conflito',
  relationship_shift: 'Mudança de Relação',
  revelation: 'Revelação',
  consequence: 'Consequência',
};

function advanceFictionalClock(
  currentDate: string,
  currentTime: string,
  addMinutes: number
): { date: string; time: string } {
  const match = /^(\d{1,2}):(\d{2})$/.exec((currentTime || '08:00').trim());
  const baseH = match ? Number(match[1]) : 8;
  const baseM = match ? Number(match[2]) : 0;
  const total = baseH * 60 + baseM + addMinutes;
  const dayDelta = Math.floor(total / 1440);
  const rem = ((total % 1440) + 1440) % 1440;
  const hh = String(Math.floor(rem / 60)).padStart(2, '0');
  const mm = String(rem % 60).padStart(2, '0');

  let nextDate = currentDate || 'Dia 1';
  if (dayDelta !== 0) {
    const dayMatch = /^(.*?)(\d+)\s*$/.exec(nextDate);
    if (dayMatch) {
      nextDate = `${dayMatch[1]}${Number(dayMatch[2]) + dayDelta}`;
    } else {
      nextDate = `${nextDate} (+${dayDelta}d)`;
    }
  }
  return { date: nextDate, time: `${hh}:${mm}` };
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  uid,
  universe,
  initialSubTab = 'characters',
  characters,
  relationships,
  knowledge,
  attachments,
  locations,
  organizations,
  loreEntries,
  documents,
  memories,
  campaigns,
  playerProfiles,
  events,
  timelines,
  onOpenPlayerProfiles,
  onOpenCampaignBook,
  onSaveCharacter,
  onDeleteCharacter,
  onSaveRelationship,
  onDeleteRelationship,
  onSaveKnowledge,
  onDeleteKnowledge,
  onSaveAttachment,
  onDeleteAttachment,
  onSaveLocation,
  onDeleteLocation,
  onSaveOrganization,
  onDeleteOrganization,
  onSaveLore,
  onDeleteLore,
  onSaveDocument,
  onDeleteDocument,
  onSaveMemory,
  onDeleteMemory,
  onSaveCampaign,
  onDeleteCampaign,
  onSaveEvent,
  onDeleteEvent,
  onSaveTimeline,
  onDeleteTimeline,
  onRecordAudit,
}) => {
  const [subTab, setSubTab] = useState<LibrarySubTab>(initialSubTab);
  const [libError, setLibError] = useState<string | null>(null);

  // === Enciclopédia ===
  const [loreSearch, setLoreSearch] = useState('');
  const [loreClassFilter, setLoreClassFilter] = useState<'all' | LoreClassification>('all');
  const [editingLore, setEditingLore] = useState<LoreEntry | null>(null);
  const [isNewLore, setIsNewLore] = useState(false);

  // === Locais & Organizações ===
  const [editingLoc, setEditingLoc] = useState<UniverseLocation | null>(null);
  const [isNewLoc, setIsNewLoc] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [isNewOrg, setIsNewOrg] = useState(false);

  // === Documentos ===
  const [docFolderFilter, setDocFolderFilter] = useState('all');
  const [importingDoc, setImportingDoc] = useState(false);
  const [editingDoc, setEditingDoc] = useState<UniverseDocument | null>(null);
  const [isNewDoc, setIsNewDoc] = useState(false);

  // === Memórias ===
  const [memTypeFilter, setMemTypeFilter] = useState<'all' | MemoryType>('all');
  const [memStatusFilter, setMemStatusFilter] = useState<'all' | Memory['status']>('all');
  const [editingMem, setEditingMem] = useState<Memory | null>(null);
  const [isNewMem, setIsNewMem] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');

  // === Campanhas & Cronologia ===
  const [selectedCampaignId, setSelectedCampaignId] = useState(campaigns[0]?.id || '');
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [isNewCampaign, setIsNewCampaign] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CampaignEvent | null>(null);
  const [isNewEvent, setIsNewEvent] = useState(false);
  const [editingTimeline, setEditingTimeline] = useState<Timeline | null>(null);
  const [isNewTimeline, setIsNewTimeline] = useState(false);

  // Assistente de IA nos modais
  const [aiAssisting, setAiAssisting] = useState(false);
  const [aiAssistError, setAiAssistError] = useState<string | null>(null);

  // Expansão dos cards da biblioteca ao clicar
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});
  const toggleCardExpand = (id: string) => {
    setExpandedCardIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const universeContext = useMemo(
    () =>
      `Universo: ${universe.name} | Gênero: ${universe.genre} | Ambientação: ${universe.setting || universe.description} | Regras: ${universe.specificRules || ''}`,
    [universe]
  );

  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.id === selectedCampaignId) || campaigns[0] || null,
    [campaigns, selectedCampaignId]
  );

  // === Enciclopédia filtrada e hierárquica ===
  const filteredLore = useMemo(() => {
    return loreEntries.filter((e) => {
      if (loreClassFilter !== 'all' && e.classification !== loreClassFilter) return false;
      if (loreSearch.trim()) {
        const q = loreSearch.toLowerCase();
        return (
          e.title.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          e.summary.toLowerCase().includes(q) ||
          e.content.toLowerCase().includes(q) ||
          (e.keywords || []).some((k) => k.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [loreEntries, loreClassFilter, loreSearch]);

  // === Pastas de Documentos ===
  const docFolders = useMemo(() => {
    const set = new Set<string>(['Geral', 'Regras Oficiais', 'Personagens', 'Crônicas']);
    documents.forEach((d) => {
      if (d.folder) set.add(d.folder);
    });
    return Array.from(set);
  }, [documents]);

  const filteredDocs = useMemo(() => {
    return documents.filter((d) => docFolderFilter === 'all' || d.folder === docFolderFilter);
  }, [documents, docFolderFilter]);

  const handleImportDocumentFile = async (file: File) => {
    setImportingDoc(true);
    setLibError(null);
    try {
      const parsed = await parseImportedFile(file);
      if (parsed.imageDataUrl) {
        await onSaveAttachment({
          id: makeId('att'),
          ownerId: uid,
          universeId: universe.id,
          label: parsed.title.slice(0, 120),
          mimeType: file.type || 'image/jpeg',
          urlOrData: parsed.imageDataUrl,
          targetType: 'document',
        });
      }
      const docItem: UniverseDocument = {
        id: makeId('doc'),
        ownerId: uid,
        universeId: universe.id,
        title: parsed.title.slice(0, 160),
        folder: docFolderFilter === 'all' ? 'Geral' : docFolderFilter,
        fileType: parsed.fileType.slice(0, 32),
        extractedContent: parsed.extractedContent,
        tags: [],
        linkedCharacterIds: [],
        linkedCampaignIds: [],
        priority: 7,
        isOfficialReference: false,
        version: 1,
      };
      await onSaveDocument(docItem, true);
    } catch (err) {
      setLibError(err instanceof Error ? err.message : String(err));
    } finally {
      setImportingDoc(false);
    }
  };

  // === Memórias filtradas ===
  const filteredMemories = useMemo(() => {
    return memories
      .filter((m) => {
        if (memTypeFilter !== 'all' && m.memoryType !== memTypeFilter) return false;
        if (memStatusFilter !== 'all' && m.status !== memStatusFilter) return false;
        return true;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [memories, memTypeFilter, memStatusFilter]);

  const handleMergeMemories = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId) return;
    const src = memories.find((m) => m.id === mergeSourceId);
    const dst = memories.find((m) => m.id === mergeTargetId);
    if (!src || !dst) return;

    const history = [...(dst.previousVersions || []), `${dst.title}: ${dst.content}`].slice(-18);
    await onSaveMemory(
      {
        ...dst,
        content: `${dst.content}\n\n[Mesclado de "${src.title}"]: ${src.content}`.slice(0, 4000),
        consequences: [dst.consequences, src.consequences].filter(Boolean).join(' | ').slice(0, 1500),
        previousVersions: history,
        status: 'approved',
      },
      false
    );
    await onDeleteMemory(src.id);
    setMergeSourceId('');
    setMergeTargetId('');
  };

  return (
    <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
        <div>
          <p className="text-xs text-violet-400 font-medium truncate">Universo Ativo: {universe.name}</p>
          <h1 className="text-xl sm:text-2xl font-bold font-display">Biblioteca & Crônicas</h1>
        </div>
      </div>

      {/* Navegação por Sub-abas da Biblioteca */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1.5 -mx-1 px-1 border-b border-[var(--border-subtle)]">
        {[
          { id: 'characters', label: `Personagens (${characters.length})`, icon: Users },
          { id: 'lore', label: `Enciclopédia (${loreEntries.length})`, icon: BookOpen },
          { id: 'world', label: `Locais & Facções (${locations.length + organizations.length})`, icon: MapPin },
          { id: 'documents', label: `Documentos (${documents.length})`, icon: FileText },
          { id: 'memories', label: `Memória IA (${memories.length})`, icon: Layers },
          { id: 'campaigns', label: `Campanhas (${campaigns.length})`, icon: Swords },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as LibrarySubTab)}
              className={`min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                subTab === tab.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {libError && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 flex items-center justify-between">
          <span>{libError}</span>
          <button type="button" onClick={() => setLibError(null)} className="underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* === 1. PERSONAGENS === */}
      {subTab === 'characters' && (
        <CharactersPanel
          uid={uid}
          universe={universe}
          characters={characters}
          relationships={relationships}
          knowledge={knowledge}
          attachments={attachments}
          onSaveCharacter={onSaveCharacter}
          onDeleteCharacter={onDeleteCharacter}
          onSaveRelationship={onSaveRelationship}
          onDeleteRelationship={onDeleteRelationship}
          onSaveKnowledge={onSaveKnowledge}
          onDeleteKnowledge={onDeleteKnowledge}
          onSaveAttachment={onSaveAttachment}
          onDeleteAttachment={onDeleteAttachment}
          onRecordAudit={onRecordAudit}
        />
      )}

      {/* === 2. ENCICLOPÉDIA DO UNIVERSO === */}
      {subTab === 'lore' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2 justify-between">
            <div className="flex flex-1 gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={loreSearch}
                  onChange={(e) => setLoreSearch(e.target.value)}
                  placeholder="Pesquisar verbetes, categorias, palavras-chave..."
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
                />
              </div>
              <select
                value={loreClassFilter}
                onChange={(e) => setLoreClassFilter(e.target.value as 'all' | LoreClassification)}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              >
                <option value="all">Todas as classificações</option>
                {(Object.keys(LORE_CLASSIFICATION_LABELS) as LoreClassification[]).map((k) => (
                  <option key={k} value={k}>
                    {LORE_CLASSIFICATION_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsNewLore(true);
                setEditingLore({
                  id: makeId('lore'),
                  ownerId: uid,
                  universeId: universe.id,
                  title: '',
                  category: 'Sistemas e Leis',
                  summary: '',
                  content: '',
                  keywords: [],
                  tags: [],
                  classification: 'confirmed_canon',
                  importance: 'high',
                  visibleToAI: true,
                  validationStatus: 'Validado pelo criador',
                });
              }}
              className="min-h-[44px] px-4 rounded-xl bg-violet-600 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Verbete</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredLore.map((entry) => {
              const parent = entry.parentId ? loreEntries.find((p) => p.id === entry.parentId) : undefined;
              const isExpanded = Boolean(expandedCardIds[entry.id]);
              return (
                <div
                  key={entry.id}
                  onClick={() => toggleCardExpand(entry.id)}
                  className={`p-4 rounded-2xl border bg-[var(--bg-surface)] space-y-2.5 cursor-pointer transition-all ${
                    isExpanded
                      ? 'md:col-span-2 border-violet-500/60 shadow-lg shadow-violet-950/20'
                      : 'border-[var(--border-subtle)] hover:border-violet-500/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className={`text-[11px] text-violet-400 ${isExpanded ? '' : 'truncate'}`}>
                        {parent ? `${parent.title} / ` : ''}
                        {entry.category} · {LORE_CLASSIFICATION_LABELS[entry.classification]}
                      </p>
                      <h3 className="text-base font-bold font-display">{entry.title}</h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title={entry.visibleToAI ? 'Visível para IA' : 'Oculto da IA'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSaveLore({ ...entry, visibleToAI: !entry.visibleToAI }, false);
                        }}
                        className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        {entry.visibleToAI ? <Eye className="w-4 h-4 text-emerald-400" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsNewLore(false);
                          setEditingLore(entry);
                        }}
                        className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-alt)] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteLore(entry.id);
                        }}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <span
                        className="p-1.5 text-[var(--text-secondary)]"
                        aria-label={isExpanded ? 'Recolher verbete' : 'Expandir verbete'}
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-violet-400" /> : <ChevronDown className="w-4 h-4" />}
                      </span>
                    </div>
                  </div>
                  <p className={`text-xs font-medium text-[var(--text-primary)] ${isExpanded ? '' : 'line-clamp-2'}`}>
                    {entry.summary}
                  </p>
                  <p
                    className={`text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed ${
                      isExpanded ? '' : 'line-clamp-4'
                    }`}
                  >
                    {entry.content}
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                    <span>Importância: {entry.importance}</span>
                    {entry.keywords && entry.keywords.length > 0 && (
                      <span>Chaves: {entry.keywords.join(', ')}</span>
                    )}
                    {isExpanded && entry.tags && entry.tags.length > 0 && (
                      <span>Tags: {entry.tags.join(', ')}</span>
                    )}
                    {isExpanded && entry.validationStatus && (
                      <span className="text-violet-300">Status: {entry.validationStatus}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === 3. LOCAIS & ORGANIZAÇÕES === */}
      {subTab === 'world' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Locais */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold font-display flex items-center gap-2">
                <MapPin className="w-4 h-4 text-violet-400" />
                <span>Locais e Cenários ({locations.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsNewLoc(true);
                  setEditingLoc({
                    id: makeId('loc'),
                    ownerId: uid,
                    universeId: universe.id,
                    name: '',
                    kind: 'Cidade / Distrito',
                    description: '',
                    atmosphere: '',
                  });
                }}
                className="min-h-[38px] px-3 rounded-xl bg-violet-600 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Novo Local
              </button>
            </div>
            <div className="space-y-2.5">
              {locations.map((loc) => {
                const parentLoc = loc.parentLocationId
                  ? locations.find((l) => l.id === loc.parentLocationId)
                  : undefined;
                const isExpanded = Boolean(expandedCardIds[loc.id]);
                return (
                  <div
                    key={loc.id}
                    onClick={() => toggleCardExpand(loc.id)}
                    className={`p-4 rounded-xl border bg-[var(--bg-surface)] space-y-1.5 text-xs cursor-pointer transition-all ${
                      isExpanded
                        ? 'border-violet-500/60 shadow-lg shadow-violet-950/20'
                        : 'border-[var(--border-subtle)] hover:border-violet-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-violet-400">
                          {parentLoc ? `${parentLoc.name} / ` : ''}
                          {loc.kind}
                        </p>
                        <h3 className="text-sm font-bold">{loc.name}</h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsNewLoc(false);
                            setEditingLoc(loc);
                          }}
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-alt)] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteLocation(loc.id);
                          }}
                          className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <span className="p-1 text-[var(--text-secondary)]">
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-violet-400" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </span>
                      </div>
                    </div>
                    <p
                      className={`text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed ${
                        isExpanded ? '' : 'line-clamp-3'
                      }`}
                    >
                      {loc.description}
                    </p>
                    {loc.atmosphere && (
                      <p className={`text-[11px] italic text-violet-300 ${isExpanded ? '' : 'line-clamp-2'}`}>
                        Atmosfera: {loc.atmosphere}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Organizações */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold font-display flex items-center gap-2">
                <Building2 className="w-4 h-4 text-violet-400" />
                <span>Organizações & Facções ({organizations.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsNewOrg(true);
                  setEditingOrg({
                    id: makeId('org'),
                    ownerId: uid,
                    universeId: universe.id,
                    name: '',
                    kind: 'Ordem / Guilda',
                    alignment: '',
                    description: '',
                    goals: '',
                  });
                }}
                className="min-h-[38px] px-3 rounded-xl bg-violet-600 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Nova Facção
              </button>
            </div>
            <div className="space-y-2.5">
              {organizations.map((org) => {
                const isExpanded = Boolean(expandedCardIds[org.id]);
                return (
                  <div
                    key={org.id}
                    onClick={() => toggleCardExpand(org.id)}
                    className={`p-4 rounded-xl border bg-[var(--bg-surface)] space-y-1.5 text-xs cursor-pointer transition-all ${
                      isExpanded
                        ? 'border-violet-500/60 shadow-lg shadow-violet-950/20'
                        : 'border-[var(--border-subtle)] hover:border-violet-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-violet-400">
                          {org.kind} {org.alignment ? `· ${org.alignment}` : ''}
                        </p>
                        <h3 className="text-sm font-bold">{org.name}</h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsNewOrg(false);
                            setEditingOrg(org);
                          }}
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-alt)] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteOrganization(org.id);
                          }}
                          className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <span className="p-1 text-[var(--text-secondary)]">
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-violet-400" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </span>
                      </div>
                    </div>
                    <p
                      className={`text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed ${
                        isExpanded ? '' : 'line-clamp-3'
                      }`}
                    >
                      {org.description}
                    </p>
                    {org.goals && (
                      <p className={`text-[11px] text-amber-300/90 ${isExpanded ? '' : 'line-clamp-2'}`}>
                        Objetivos: {org.goals}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* === 4. DOCUMENTOS & REFERÊNCIAS === */}
      {subTab === 'documents' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setDocFolderFilter('all')}
                className={`min-h-[38px] px-3 rounded-xl text-xs whitespace-nowrap cursor-pointer ${
                  docFolderFilter === 'all'
                    ? 'bg-violet-600 text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                Todas as pastas
              </button>
              {docFolders.map((folder) => (
                <button
                  key={folder}
                  type="button"
                  onClick={() => setDocFolderFilter(folder)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                    docFolderFilter === folder
                      ? 'bg-violet-600 text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>{folder}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <label className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium inline-flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-violet-400" />
                <span>{importingDoc ? 'Extraindo arquivo...' : 'Importar PDF / DOCX / TXT / Imagem'}</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.json,.csv,image/*"
                  disabled={importingDoc}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportDocumentFile(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setIsNewDoc(true);
                  setEditingDoc({
                    id: makeId('doc'),
                    ownerId: uid,
                    universeId: universe.id,
                    title: '',
                    folder: docFolderFilter === 'all' ? 'Geral' : docFolderFilter,
                    fileType: 'md',
                    extractedContent: '',
                    tags: [],
                    linkedCharacterIds: [],
                    linkedCampaignIds: [],
                    priority: 8,
                    isOfficialReference: true,
                    version: 1,
                  });
                }}
                className="min-h-[42px] px-4 rounded-xl bg-violet-600 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Novo Documento
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredDocs.map((d) => {
              const isExpanded = Boolean(expandedCardIds[d.id]);
              return (
                <div
                  key={d.id}
                  onClick={() => toggleCardExpand(d.id)}
                  className={`p-4 rounded-2xl border bg-[var(--bg-surface)] space-y-2.5 text-xs cursor-pointer transition-all ${
                    isExpanded
                      ? 'md:col-span-2 border-violet-500/60 shadow-lg shadow-violet-950/20'
                      : 'border-[var(--border-subtle)] hover:border-violet-500/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-violet-400 font-mono-tabular">
                        {d.folder} · {d.fileType.toUpperCase()} · Prioridade {d.priority}/10 · v{d.version}
                      </p>
                      <h3 className={`text-base font-bold font-display ${isExpanded ? '' : 'truncate'}`}>
                        {d.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Alternar referência oficial da IA"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSaveDocument({ ...d, isOfficialReference: !d.isOfficialReference }, false);
                        }}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          d.isOfficialReference ? 'text-emerald-400 bg-emerald-500/10' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        <Shield className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsNewDoc(false);
                          setEditingDoc(d);
                        }}
                        className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-alt)] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteDocument(d.id);
                        }}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <span
                        className="p-1.5 text-[var(--text-secondary)]"
                        aria-label={isExpanded ? 'Recolher documento' : 'Expandir documento'}
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-violet-400" /> : <ChevronDown className="w-4 h-4" />}
                      </span>
                    </div>
                  </div>
                  <p
                    className={`text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed ${
                      isExpanded ? 'max-h-[65vh] overflow-y-auto pr-1' : 'line-clamp-5'
                    }`}
                  >
                    {d.extractedContent}
                  </p>
                  {isExpanded && d.tags && d.tags.length > 0 && (
                    <p className="text-[11px] text-[var(--text-secondary)]">Tags: {d.tags.join(', ')}</p>
                  )}
                  {d.isOfficialReference && (
                    <p className="text-[11px] text-emerald-400">
                      Referência oficial ativa na hierarquia de consulta da IA
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === 5. MEMÓRIA DA IA === */}
      {subTab === 'memories' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={memTypeFilter}
                onChange={(e) => setMemTypeFilter(e.target.value as 'all' | MemoryType)}
                className="min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              >
                <option value="all">Todas as camadas de memória</option>
                {(Object.keys(MEMORY_TYPE_LABELS) as MemoryType[]).map((k) => (
                  <option key={k} value={k}>
                    {MEMORY_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
              <select
                value={memStatusFilter}
                onChange={(e) => setMemStatusFilter(e.target.value as 'all' | Memory['status'])}
                className="min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              >
                <option value="all">Todos os status</option>
                <option value="approved">Aprovadas</option>
                <option value="pending_approval">Pendentes de aprovação</option>
                <option value="conflict">Em conflito</option>
                <option value="archived">Arquivadas</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsNewMem(true);
                setEditingMem({
                  id: makeId('mem'),
                  ownerId: uid,
                  universeId: universe.id,
                  memoryType: 'universe',
                  title: '',
                  content: '',
                  status: 'approved',
                  pinned: false,
                  locked: false,
                  previousVersions: [],
                });
              }}
              className="min-h-[42px] px-4 rounded-xl bg-violet-600 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Nova Memória
            </button>
          </div>

          {/* Mesclagem rápida de memórias duplicadas */}
          {memories.length >= 2 && (
            <form
              onSubmit={handleMergeMemories}
              className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col sm:flex-row items-center gap-2 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 font-medium shrink-0">
                <GitMerge className="w-4 h-4 text-violet-400" />
                Mesclar duplicadas:
              </span>
              <select
                value={mergeSourceId}
                onChange={(e) => setMergeSourceId(e.target.value)}
                className="w-full sm:flex-1 min-h-[38px] px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Origem (será incorporada)...</option>
                {memories.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
              <select
                value={mergeTargetId}
                onChange={(e) => setMergeTargetId(e.target.value)}
                className="w-full sm:flex-1 min-h-[38px] px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Destino (será mantida)...</option>
                {memories.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId}
                className="min-h-[38px] px-3.5 rounded-lg bg-violet-600 disabled:opacity-40 text-white font-medium shrink-0 cursor-pointer"
              >
                Mesclar
              </button>
            </form>
          )}

          <div className="space-y-3">
            {filteredMemories.map((mem) => {
              const conflictingMem = mem.conflictWithId
                ? memories.find((x) => x.id === mem.conflictWithId)
                : undefined;
              const isExpanded = Boolean(expandedCardIds[mem.id]);
              return (
                <div
                  key={mem.id}
                  onClick={() => toggleCardExpand(mem.id)}
                  className={`p-4 rounded-2xl border bg-[var(--bg-surface)] space-y-2.5 text-xs cursor-pointer transition-all ${
                    mem.status === 'conflict'
                      ? 'border-amber-500/60'
                      : mem.status === 'pending_approval'
                        ? 'border-violet-500/60'
                        : isExpanded
                          ? 'border-violet-500/60 shadow-lg shadow-violet-950/20'
                          : 'border-[var(--border-subtle)] hover:border-violet-500/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-violet-400">
                        {MEMORY_TYPE_LABELS[mem.memoryType]} ·{' '}
                        {mem.status === 'approved'
                          ? 'Aprovada'
                          : mem.status === 'pending_approval'
                            ? 'Aguardando aprovação'
                            : mem.status === 'conflict'
                              ? 'Conflito detectado'
                              : 'Arquivada'}
                        {mem.fictionalDate ? ` · ${mem.fictionalDate}` : ''}
                        {mem.locationName ? ` · ${mem.locationName}` : ''}
                      </p>
                      <h3 className="text-base font-bold font-display">{mem.title}</h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {mem.status === 'pending_approval' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSaveMemory({ ...mem, status: 'approved' }, false);
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 text-white font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Aprovar
                        </button>
                      )}
                      <button
                        type="button"
                        title={mem.pinned ? 'Desafixar' : 'Fixar prioridade'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSaveMemory({ ...mem, pinned: !mem.pinned }, false);
                        }}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          mem.pinned ? 'text-amber-400 bg-amber-500/10' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        <Pin className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title={mem.locked ? 'Destravar memória' : 'Travar contra alterações automáticas'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSaveMemory({ ...mem, locked: !mem.locked }, false);
                        }}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          mem.locked ? 'text-violet-400 bg-violet-500/10' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {mem.locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsNewMem(false);
                          setEditingMem(mem);
                        }}
                        className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-alt)] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteMemory(mem.id);
                        }}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <span
                        className="p-1.5 text-[var(--text-secondary)]"
                        aria-label={isExpanded ? 'Recolher memória' : 'Expandir memória'}
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-violet-400" /> : <ChevronDown className="w-4 h-4" />}
                      </span>
                    </div>
                  </div>

                  <p
                    className={`text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed ${
                      isExpanded ? '' : 'line-clamp-3'
                    }`}
                  >
                    {mem.content}
                  </p>
                  {mem.consequences && (
                    <p className={`text-[var(--text-secondary)] ${isExpanded ? '' : 'line-clamp-2'}`}>
                      <strong>Consequências:</strong> {mem.consequences}
                    </p>
                  )}

                  {/* Resolução de conflito lado a lado */}
                  {mem.status === 'conflict' && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-2 cursor-default"
                    >
                      <p className="font-semibold text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" /> Conflito com registro anterior
                      </p>
                      {conflictingMem && (
                        <p className="text-[var(--text-secondary)]">
                          <strong>Registro prévio ({conflictingMem.title}):</strong> {conflictingMem.content}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onSaveMemory({ ...mem, status: 'approved', conflictWithId: '' }, false)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-medium cursor-pointer"
                        >
                          Manter esta como canônica
                        </button>
                        <button
                          type="button"
                          onClick={() => onSaveMemory({ ...mem, status: 'archived' }, false)}
                          className="px-3 py-1.5 rounded-lg border border-amber-400/40 text-amber-200 cursor-pointer"
                        >
                          Arquivar em favor da anterior
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Histórico de versões anteriores */}
                  {isExpanded && mem.previousVersions && mem.previousVersions.length > 0 && (
                    <details
                      onClick={(e) => e.stopPropagation()}
                      className="pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]"
                    >
                      <summary className="cursor-pointer inline-flex items-center gap-1">
                        <History className="w-3.5 h-3.5" /> Histórico de revisões ({mem.previousVersions.length})
                      </summary>
                      <div className="mt-2 space-y-1.5">
                        {mem.previousVersions.map((ver, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-lg bg-[var(--bg-surface-alt)] flex items-center justify-between gap-2"
                          >
                            <span className="truncate">{ver}</span>
                            <button
                              type="button"
                              onClick={() =>
                                onSaveMemory(
                                  {
                                    ...mem,
                                    content: ver,
                                    previousVersions: [...(mem.previousVersions || []), mem.content].slice(-18),
                                  },
                                  false
                                )
                              }
                              className="text-violet-400 hover:underline shrink-0 cursor-pointer"
                            >
                              Restaurar
                            </button>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === 6. CAMPANHAS, TEMPO FICCIONAL & CRONOLOGIA === */}
      {subTab === 'campaigns' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display">Campanhas do Universo ({campaigns.length})</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Vincule ou crie múltiplos perfis de jogador para cada campanha.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenCampaignBook && campaigns.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenCampaignBook(activeCampaign?.id)}
                  className="min-h-[42px] px-3.5 rounded-xl border border-violet-500/40 bg-[var(--accent-soft)] hover:bg-[#8B3DFF] hover:text-white text-[var(--accent-lavender)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Livro PDF</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenPlayerProfiles(activeCampaign || undefined)}
                className="min-h-[42px] px-3.5 rounded-xl border border-violet-500/40 bg-[var(--accent-soft)] hover:bg-violet-600 hover:text-white text-[var(--accent-lavender)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Users className="w-4 h-4" />
                <span>Perfis do Jogador ({playerProfiles.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsNewCampaign(true);
                  setEditingCampaign({
                    id: makeId('camp'),
                    ownerId: uid,
                    universeId: universe.id,
                    name: '',
                    description: '',
                    status: 'active',
                    participantIds: [],
                    objectives: [],
                    arcs: [],
                    currentState: {
                      currentLocation: locations[0]?.name || 'Local inicial',
                      fictionalDate: 'Dia 1',
                      fictionalTime: '08:00',
                      fictionalTimezone: 'Horário Local',
                      elapsedTime: '0h',
                      presentCharacterIds: [],
                      characterStatuses: {},
                      pendingThreads: [],
                      openMysteries: [],
                      lastEventSummary: '',
                    },
                  });
                }}
                className="min-h-[42px] px-4 rounded-xl bg-violet-600 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Nova Campanha
              </button>
            </div>
          </div>

          {campaigns.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {campaigns.map((camp) => {
                const isSelected = activeCampaign?.id === camp.id;
                const isExpanded = Boolean(expandedCardIds[camp.id]);
                const linkedPlayer = playerProfiles.find((p) => p.id === camp.playerProfileId);
                return (
                  <div
                    key={camp.id}
                    onClick={() => {
                      setSelectedCampaignId(camp.id);
                      toggleCardExpand(camp.id);
                    }}
                    className={`p-4 rounded-2xl border transition-all space-y-2.5 cursor-pointer ${
                      isExpanded ? 'md:col-span-2 shadow-lg shadow-violet-950/20' : ''
                    } ${
                      isSelected
                        ? 'border-violet-500 bg-violet-500/10'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-violet-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Swords className="w-4 h-4 text-violet-400 shrink-0" />
                        <p className={`text-sm font-bold ${isExpanded ? '' : 'truncate'}`}>{camp.name}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] text-violet-300">{camp.status}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-violet-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[var(--text-secondary)]" />
                        )}
                      </div>
                    </div>
                    <p
                      className={`text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed ${
                        isExpanded ? '' : 'line-clamp-2'
                      }`}
                    >
                      {camp.description}
                    </p>
                    {isExpanded && (
                      <div className="pt-2 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        {camp.objectives && camp.objectives.length > 0 && (
                          <div className="space-y-0.5">
                            <p className="text-[11px] text-violet-400 font-semibold">Objetivos</p>
                            {camp.objectives.map((o, idx) => (
                              <p key={idx} className="text-[var(--text-secondary)]">
                                • {o}
                              </p>
                            ))}
                          </div>
                        )}
                        {camp.currentState.openMysteries.length > 0 && (
                          <div className="space-y-0.5">
                            <p className="text-[11px] text-violet-400 font-semibold">Mistérios em Aberto</p>
                            {camp.currentState.openMysteries.map((m, idx) => (
                              <p key={idx} className="text-[var(--text-secondary)]">
                                • {m}
                              </p>
                            ))}
                          </div>
                        )}
                        {camp.currentState.lastEventSummary && (
                          <div className="sm:col-span-2">
                            <p className="text-[11px] text-violet-400 font-semibold">Último Acontecimento</p>
                            <p className="text-[var(--text-secondary)]">{camp.currentState.lastEventSummary}</p>
                          </div>
                        )}
                        {camp.particularRules && (
                          <div className="sm:col-span-2">
                            <p className="text-[11px] text-violet-400 font-semibold">Regras Particulares</p>
                            <p className="text-[var(--text-secondary)] whitespace-pre-wrap">{camp.particularRules}</p>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                        {camp.currentState.fictionalDate} · {camp.currentState.fictionalTime} ·{' '}
                        {camp.currentState.currentLocation}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenPlayerProfiles(camp);
                        }}
                        className="min-h-[34px] px-3 py-1 rounded-lg border border-violet-500/35 bg-[var(--accent-soft)] hover:bg-violet-600 hover:text-white text-xs font-medium text-[var(--accent-lavender)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>
                          Perfil do Jogador{linkedPlayer ? `: ${linkedPlayer.name}` : ''}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeCampaign && (
            <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold font-display">{activeCampaign.name}</h2>
                  <p className="text-xs text-[var(--text-secondary)]">{activeCampaign.description}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {onOpenCampaignBook && (
                    <button
                      type="button"
                      onClick={() => onOpenCampaignBook(activeCampaign.id)}
                      className="min-h-[38px] px-3 rounded-xl border border-violet-500/40 bg-[var(--accent-soft)] hover:bg-[#8B3DFF] hover:text-white text-[var(--accent-lavender)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Livro PDF</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenPlayerProfiles(activeCampaign)}
                    className="min-h-[38px] px-3 rounded-xl border border-violet-500/40 bg-[var(--accent-soft)] hover:bg-violet-600 hover:text-white text-[var(--accent-lavender)] text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      Perfil do Jogador
                      {(() => {
                        const lp = playerProfiles.find((p) => p.id === activeCampaign.playerProfileId);
                        return lp ? `: ${lp.name}` : '';
                      })()}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewCampaign(false);
                      setEditingCampaign(activeCampaign);
                    }}
                    className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Editar Estado / Regras
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCampaign(activeCampaign.id)}
                    className="min-h-[38px] px-3 rounded-xl border border-rose-500/30 text-rose-400 text-xs cursor-pointer"
                  >
                    Excluir
                  </button>
                </div>
              </div>

              {/* Relógio Ficcional & Avanço Temporal */}
              <div className="p-4 rounded-xl border border-violet-500/30 bg-[var(--bg-surface-alt)] flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[11px] text-violet-400 font-medium inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Tempo Ficcional Atual
                  </p>
                  <p className="text-sm font-bold font-mono-tabular">
                    {activeCampaign.currentState.fictionalDate} · {activeCampaign.currentState.fictionalTime} (
                    {activeCampaign.currentState.fictionalTimezone})
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Local: {activeCampaign.currentState.currentLocation} · Decorrido:{' '}
                    {activeCampaign.currentState.elapsedTime}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '+15 min', mins: 15 },
                    { label: '+1 hora', mins: 60 },
                    { label: '+6 horas', mins: 360 },
                    { label: '+1 dia', mins: 1440 },
                  ].map((step) => (
                    <button
                      key={step.label}
                      type="button"
                      onClick={() => {
                        const next = advanceFictionalClock(
                          activeCampaign.currentState.fictionalDate,
                          activeCampaign.currentState.fictionalTime,
                          step.mins
                        );
                        onSaveCampaign(
                          {
                            ...activeCampaign,
                            currentState: {
                              ...activeCampaign.currentState,
                              fictionalDate: next.date,
                              fictionalTime: next.time,
                            },
                          },
                          false
                        );
                      }}
                      className="min-h-[36px] px-2.5 rounded-lg border border-violet-500/30 bg-violet-500/10 hover:bg-violet-600 hover:text-white text-xs font-mono-tabular cursor-pointer"
                    >
                      {step.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] space-y-1">
                  <p className="text-[11px] text-violet-400 font-semibold">Objetivos Ativos</p>
                  {(activeCampaign.objectives || []).length === 0 ? (
                    <p className="text-[var(--text-secondary)]">Nenhum definido</p>
                  ) : (
                    (activeCampaign.objectives || []).map((o, i) => <p key={i}>• {o}</p>)
                  )}
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] space-y-1">
                  <p className="text-[11px] text-violet-400 font-semibold">Mistérios em Aberto</p>
                  {activeCampaign.currentState.openMysteries.length === 0 ? (
                    <p className="text-[var(--text-secondary)]">Nenhum listado</p>
                  ) : (
                    activeCampaign.currentState.openMysteries.map((m, i) => <p key={i}>• {m}</p>)
                  )}
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] space-y-1">
                  <p className="text-[11px] text-violet-400 font-semibold">Último Acontecimento</p>
                  <p className="text-[var(--text-secondary)]">
                    {activeCampaign.currentState.lastEventSummary || 'Sem registro recente.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Linhas do Tempo (Eras) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold font-display">Linhas do Tempo & Eras ({timelines.length})</h3>
              <button
                type="button"
                onClick={() => {
                  setIsNewTimeline(true);
                  setEditingTimeline({
                    id: makeId('tl'),
                    ownerId: uid,
                    universeId: universe.id,
                    name: '',
                    era: '',
                    description: '',
                  });
                }}
                className="min-h-[36px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Nova Era
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {timelines.map((tl) => {
                const isExpanded = Boolean(expandedCardIds[tl.id]);
                return (
                  <div
                    key={tl.id}
                    onClick={() => toggleCardExpand(tl.id)}
                    className={`p-3.5 rounded-xl border bg-[var(--bg-surface)] text-xs space-y-1 cursor-pointer transition-all ${
                      isExpanded
                        ? 'sm:col-span-2 lg:col-span-3 border-violet-500/60 shadow-lg shadow-violet-950/20'
                        : 'border-[var(--border-subtle)] hover:border-violet-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-violet-400 font-medium">{tl.era}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteTimeline(tl.id);
                          }}
                          className="text-rose-400 hover:underline cursor-pointer"
                        >
                          Remover
                        </button>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-violet-400" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        )}
                      </div>
                    </div>
                    <p className="text-sm font-bold">{tl.name}</p>
                    {tl.description && (
                      <p
                        className={`text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed ${
                          isExpanded ? '' : 'line-clamp-2'
                        }`}
                      >
                        {tl.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cronologia Visual de Eventos */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold font-display">Cronologia de Eventos ({events.length})</h3>
              <button
                type="button"
                onClick={() => {
                  setIsNewEvent(true);
                  setEditingEvent({
                    id: makeId('evt'),
                    ownerId: uid,
                    universeId: universe.id,
                    campaignId: activeCampaign?.id,
                    title: '',
                    description: '',
                    eventType: 'major',
                    fictionalDate: activeCampaign?.currentState.fictionalDate || 'Dia 1',
                    fictionalTime: activeCampaign?.currentState.fictionalTime || '08:00',
                    locationName: activeCampaign?.currentState.currentLocation || '',
                    consequences: '',
                    orderIndex: events.length + 1,
                  });
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-violet-600 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Registrar Evento
              </button>
            </div>

            <div className="space-y-2.5 pl-4 border-l border-violet-500/40">
              {events.map((evt) => {
                const isExpanded = Boolean(expandedCardIds[evt.id]);
                return (
                  <div
                    key={evt.id}
                    onClick={() => toggleCardExpand(evt.id)}
                    className={`p-4 rounded-xl border bg-[var(--bg-surface)] text-xs space-y-1.5 cursor-pointer transition-all ${
                      isExpanded
                        ? 'border-violet-500/60 shadow-lg shadow-violet-950/20'
                        : 'border-[var(--border-subtle)] hover:border-violet-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] text-violet-400 font-mono-tabular">
                        #{evt.orderIndex} · {EVENT_TYPE_LABELS[evt.eventType]} · {evt.fictionalDate}{' '}
                        {evt.fictionalTime || ''}
                        {evt.locationName ? ` · ${evt.locationName}` : ''}
                      </p>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsNewEvent(false);
                            setEditingEvent(evt);
                          }}
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-alt)] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteEvent(evt.id);
                          }}
                          className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <span className="p-1 text-[var(--text-secondary)]">
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-violet-400" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </span>
                      </div>
                    </div>
                    <h4 className="text-sm font-bold">{evt.title}</h4>
                    <p
                      className={`text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed ${
                        isExpanded ? '' : 'line-clamp-3'
                      }`}
                    >
                      {evt.description}
                    </p>
                    {evt.consequences && (
                      <p className={`text-amber-300/90 ${isExpanded ? '' : 'line-clamp-2'}`}>
                        <strong>Consequência:</strong> {evt.consequences}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* === MODAIS === */}

      {/* Modal Verbete Enciclopédia */}
      {editingLore && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveLore(editingLore, isNewLore);
              setEditingLore(null);
            }}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold font-display">Verbete da Enciclopédia</h3>
              <button type="button" onClick={() => setEditingLore(null)} className="p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <AIAssistBar
              title="Gerar verbete de lore com IA"
              placeholder="Ex.: Sistema de magia proibido ou guerra antiga do continente..."
              loading={aiAssisting}
              error={aiAssistError}
              onGenerate={async (idea) => {
                setAiAssisting(true);
                setAiAssistError(null);
                try {
                  const res = await assistCreateContent<{
                    title?: string;
                    category?: string;
                    classification?: LoreClassification;
                    importance?: LoreEntry['importance'];
                    summary?: string;
                    content?: string;
                    keywords?: string[];
                  }>({
                    entityType: 'lore',
                    universeContext,
                    prompt: idea,
                  });
                  const d = res.result;
                  const validClass = Object.keys(LORE_CLASSIFICATION_LABELS) as LoreClassification[];
                  const validImp: LoreEntry['importance'][] = ['critical', 'high', 'medium', 'low'];
                  setEditingLore((prev) =>
                    prev
                      ? {
                          ...prev,
                          title: d.title || prev.title,
                          category: d.category || prev.category,
                          classification:
                            d.classification && validClass.includes(d.classification)
                              ? d.classification
                              : prev.classification,
                          importance:
                            d.importance && validImp.includes(d.importance)
                              ? d.importance
                              : prev.importance,
                          summary: d.summary || prev.summary,
                          content: d.content || prev.content,
                          keywords: Array.isArray(d.keywords) ? d.keywords : prev.keywords,
                        }
                      : prev
                  );
                  await onRecordAudit('Geração de Lore com IA', res.model, d.title || idea, 380);
                } catch (err) {
                  setAiAssistError(err instanceof Error ? err.message : String(err));
                } finally {
                  setAiAssisting(false);
                }
              }}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                placeholder="Título *"
                value={editingLore.title}
                onChange={(e) => setEditingLore({ ...editingLore, title: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              />
              <input
                required
                placeholder="Categoria (ex.: Magia, História, Geografia) *"
                value={editingLore.category}
                onChange={(e) => setEditingLore({ ...editingLore, category: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              />
              <select
                value={editingLore.classification}
                onChange={(e) =>
                  setEditingLore({
                    ...editingLore,
                    classification: e.target.value as LoreClassification,
                  })
                }
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                {(Object.keys(LORE_CLASSIFICATION_LABELS) as LoreClassification[]).map((k) => (
                  <option key={k} value={k}>
                    {LORE_CLASSIFICATION_LABELS[k]}
                  </option>
                ))}
              </select>
              <select
                value={editingLore.importance}
                onChange={(e) =>
                  setEditingLore({
                    ...editingLore,
                    importance: e.target.value as LoreEntry['importance'],
                  })
                }
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="critical">Importância Crítica</option>
                <option value="high">Importância Alta</option>
                <option value="medium">Importância Média</option>
                <option value="low">Importância Baixa</option>
              </select>
            </div>
            <select
              value={editingLore.parentId || ''}
              onChange={(e) =>
                setEditingLore({ ...editingLore, parentId: e.target.value || undefined })
              }
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            >
              <option value="">Sem verbete pai (nível raiz)</option>
              {loreEntries
                .filter((l) => l.id !== editingLore.id)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    Sub-verbete de: {l.title}
                  </option>
                ))}
            </select>
            <input
              required
              placeholder="Resumo curto *"
              value={editingLore.summary}
              onChange={(e) => setEditingLore({ ...editingLore, summary: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <textarea
              required
              rows={5}
              placeholder="Conteúdo completo do cânone..."
              value={editingLore.content}
              onChange={(e) => setEditingLore({ ...editingLore, content: e.target.value })}
              className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              placeholder="Palavras-chave separadas por vírgula..."
              value={(editingLore.keywords || []).join(', ')}
              onChange={(e) =>
                setEditingLore({
                  ...editingLore,
                  keywords: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={editingLore.visibleToAI}
                onChange={(e) => setEditingLore({ ...editingLore, visibleToAI: e.target.checked })}
                className="accent-violet-500"
              />
              <span>Visível no contexto da IA</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingLore(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Salvar Verbete
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Local */}
      {editingLoc && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveLocation(editingLoc, isNewLoc);
              setEditingLoc(null);
            }}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold font-display">Local / Cenário</h3>
            <AIAssistBar
              title="Gerar local atmosférico com IA"
              placeholder="Ex.: Mercado flutuante coberto por neblina violeta..."
              loading={aiAssisting}
              error={aiAssistError}
              onGenerate={async (idea) => {
                setAiAssisting(true);
                setAiAssistError(null);
                try {
                  const res = await assistCreateContent<{
                    name?: string;
                    kind?: string;
                    description?: string;
                    atmosphere?: string;
                  }>({
                    entityType: 'location',
                    universeContext,
                    prompt: idea,
                  });
                  const d = res.result;
                  setEditingLoc((prev) =>
                    prev
                      ? {
                          ...prev,
                          name: d.name || prev.name,
                          kind: d.kind || prev.kind,
                          description: d.description || prev.description,
                          atmosphere: d.atmosphere || prev.atmosphere,
                        }
                      : prev
                  );
                  await onRecordAudit('Geração de Local com IA', res.model, d.name || idea, 300);
                } catch (err) {
                  setAiAssistError(err instanceof Error ? err.message : String(err));
                } finally {
                  setAiAssisting(false);
                }
              }}
            />
            <input
              required
              placeholder="Nome do local *"
              value={editingLoc.name}
              onChange={(e) => setEditingLoc({ ...editingLoc, name: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
            />
            <input
              required
              placeholder="Tipo (ex.: Cidade, Academia, Distrito) *"
              value={editingLoc.kind}
              onChange={(e) => setEditingLoc({ ...editingLoc, kind: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <select
              value={editingLoc.parentLocationId || ''}
              onChange={(e) =>
                setEditingLoc({ ...editingLoc, parentLocationId: e.target.value || undefined })
              }
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            >
              <option value="">Sem local pai</option>
              {locations
                .filter((l) => l.id !== editingLoc.id)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    Dentro de: {l.name}
                  </option>
                ))}
            </select>
            <textarea
              required
              rows={3}
              placeholder="Descrição..."
              value={editingLoc.description}
              onChange={(e) => setEditingLoc({ ...editingLoc, description: e.target.value })}
              className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              placeholder="Atmosfera / clima / detalhes sensoriais..."
              value={editingLoc.atmosphere || ''}
              onChange={(e) => setEditingLoc({ ...editingLoc, atmosphere: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingLoc(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Salvar Local
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Organização */}
      {editingOrg && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveOrganization(editingOrg, isNewOrg);
              setEditingOrg(null);
            }}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold font-display">Organização / Facção</h3>
            <AIAssistBar
              title="Gerar facção ou ordem com IA"
              placeholder="Ex.: Guilda clandestina de cartógrafos de dimensões..."
              loading={aiAssisting}
              error={aiAssistError}
              onGenerate={async (idea) => {
                setAiAssisting(true);
                setAiAssistError(null);
                try {
                  const res = await assistCreateContent<{
                    name?: string;
                    kind?: string;
                    alignment?: string;
                    description?: string;
                    goals?: string;
                  }>({
                    entityType: 'organization',
                    universeContext,
                    prompt: idea,
                  });
                  const d = res.result;
                  setEditingOrg((prev) =>
                    prev
                      ? {
                          ...prev,
                          name: d.name || prev.name,
                          kind: d.kind || prev.kind,
                          alignment: d.alignment || prev.alignment,
                          description: d.description || prev.description,
                          goals: d.goals || prev.goals,
                        }
                      : prev
                  );
                  await onRecordAudit('Geração de Facção com IA', res.model, d.name || idea, 300);
                } catch (err) {
                  setAiAssistError(err instanceof Error ? err.message : String(err));
                } finally {
                  setAiAssisting(false);
                }
              }}
            />
            <input
              required
              placeholder="Nome *"
              value={editingOrg.name}
              onChange={(e) => setEditingOrg({ ...editingOrg, name: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Tipo *"
                value={editingOrg.kind}
                onChange={(e) => setEditingOrg({ ...editingOrg, kind: e.target.value })}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                placeholder="Alinhamento"
                value={editingOrg.alignment || ''}
                onChange={(e) => setEditingOrg({ ...editingOrg, alignment: e.target.value })}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Descrição..."
              value={editingOrg.description}
              onChange={(e) => setEditingOrg({ ...editingOrg, description: e.target.value })}
              className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              placeholder="Objetivos principais..."
              value={editingOrg.goals || ''}
              onChange={(e) => setEditingOrg({ ...editingOrg, goals: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingOrg(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Salvar Facção
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Documento */}
      {editingDoc && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveDocument(
                { ...editingDoc, version: isNewDoc ? 1 : editingDoc.version + 1 },
                isNewDoc
              );
              setEditingDoc(null);
            }}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold font-display">Documento do Universo</h3>
            <AIAssistBar
              title="Redigir documento ou registro com IA"
              placeholder="Ex.: Tratado diplomático ou diário encontrado em ruínas..."
              loading={aiAssisting}
              error={aiAssistError}
              onGenerate={async (idea) => {
                setAiAssisting(true);
                setAiAssistError(null);
                try {
                  const res = await assistCreateContent<{
                    title?: string;
                    folder?: string;
                    extractedContent?: string;
                    priority?: number;
                  }>({
                    entityType: 'document',
                    universeContext,
                    prompt: idea,
                  });
                  const d = res.result;
                  setEditingDoc((prev) =>
                    prev
                      ? {
                          ...prev,
                          title: d.title || prev.title,
                          folder: d.folder || prev.folder,
                          extractedContent: d.extractedContent || prev.extractedContent,
                          priority:
                            typeof d.priority === 'number'
                              ? Math.min(10, Math.max(1, Math.round(d.priority)))
                              : prev.priority,
                        }
                      : prev
                  );
                  await onRecordAudit('Geração de Documento com IA', res.model, d.title || idea, 400);
                } catch (err) {
                  setAiAssistError(err instanceof Error ? err.message : String(err));
                } finally {
                  setAiAssisting(false);
                }
              }}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                required
                placeholder="Título *"
                value={editingDoc.title}
                onChange={(e) => setEditingDoc({ ...editingDoc, title: e.target.value })}
                className="sm:col-span-2 min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              />
              <input
                required
                placeholder="Pasta"
                value={editingDoc.folder}
                onChange={(e) => setEditingDoc({ ...editingDoc, folder: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="space-y-1">
                <span>Prioridade na IA ({editingDoc.priority}/10)</span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={editingDoc.priority}
                  onChange={(e) =>
                    setEditingDoc({ ...editingDoc, priority: Number(e.target.value) })
                  }
                  className="accent-violet-500 block"
                />
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingDoc.isOfficialReference}
                  onChange={(e) =>
                    setEditingDoc({ ...editingDoc, isOfficialReference: e.target.checked })
                  }
                  className="accent-violet-500"
                />
                <span>Marcar como Referência Oficial Prioritária</span>
              </label>
            </div>
            <textarea
              required
              rows={8}
              placeholder="Conteúdo extraído / texto de referência..."
              value={editingDoc.extractedContent}
              onChange={(e) =>
                setEditingDoc({ ...editingDoc, extractedContent: e.target.value })
              }
              className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Salvar Documento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Memória */}
      {editingMem && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveMemory(editingMem, isNewMem);
              setEditingMem(null);
            }}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold font-display">Memória de Longo Prazo</h3>
            <AIAssistBar
              title="Estruturar memória canônica com IA"
              placeholder="Ex.: Pacto secreto firmado após a queda da torre norte..."
              loading={aiAssisting}
              error={aiAssistError}
              onGenerate={async (idea) => {
                setAiAssisting(true);
                setAiAssistError(null);
                try {
                  const res = await assistCreateContent<{
                    memoryType?: MemoryType;
                    title?: string;
                    content?: string;
                    fictionalDate?: string;
                    locationName?: string;
                    consequences?: string;
                  }>({
                    entityType: 'memory',
                    universeContext,
                    prompt: idea,
                  });
                  const d = res.result;
                  const validMemTypes = Object.keys(MEMORY_TYPE_LABELS) as MemoryType[];
                  setEditingMem((prev) =>
                    prev
                      ? {
                          ...prev,
                          memoryType:
                            d.memoryType && validMemTypes.includes(d.memoryType)
                              ? d.memoryType
                              : prev.memoryType,
                          title: d.title || prev.title,
                          content: d.content || prev.content,
                          fictionalDate: d.fictionalDate || prev.fictionalDate,
                          locationName: d.locationName || prev.locationName,
                          consequences: d.consequences || prev.consequences,
                        }
                      : prev
                  );
                  await onRecordAudit('Geração de Memória com IA', res.model, d.title || idea, 300);
                } catch (err) {
                  setAiAssistError(err instanceof Error ? err.message : String(err));
                } finally {
                  setAiAssisting(false);
                }
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={editingMem.memoryType}
                onChange={(e) =>
                  setEditingMem({ ...editingMem, memoryType: e.target.value as MemoryType })
                }
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                {(Object.keys(MEMORY_TYPE_LABELS) as MemoryType[]).map((k) => (
                  <option key={k} value={k}>
                    {MEMORY_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
              <select
                value={editingMem.status}
                onChange={(e) =>
                  setEditingMem({ ...editingMem, status: e.target.value as Memory['status'] })
                }
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="approved">Aprovada</option>
                <option value="pending_approval">Pendente</option>
                <option value="conflict">Conflito</option>
                <option value="archived">Arquivada</option>
              </select>
            </div>
            <input
              required
              placeholder="Título da memória *"
              value={editingMem.title}
              onChange={(e) => setEditingMem({ ...editingMem, title: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
            />
            <textarea
              required
              rows={4}
              placeholder="Fato ou acontecimento consolidado..."
              value={editingMem.content}
              onChange={(e) => setEditingMem({ ...editingMem, content: e.target.value })}
              className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Data ficcional"
                value={editingMem.fictionalDate || ''}
                onChange={(e) => setEditingMem({ ...editingMem, fictionalDate: e.target.value })}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                placeholder="Local"
                value={editingMem.locationName || ''}
                onChange={(e) => setEditingMem({ ...editingMem, locationName: e.target.value })}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <input
              placeholder="Consequências futuras..."
              value={editingMem.consequences || ''}
              onChange={(e) => setEditingMem({ ...editingMem, consequences: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMem(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Salvar Memória
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Campanha */}
      {editingCampaign && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveCampaign(editingCampaign, isNewCampaign);
              setSelectedCampaignId(editingCampaign.id);
              setEditingCampaign(null);
            }}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold font-display">Campanha & Estado Atual</h3>
            <AIAssistBar
              title="Gerar premissa e objetivos da campanha com IA"
              placeholder="Ex.: Investigação de desaparecimentos durante o eclipse de inverno..."
              loading={aiAssisting}
              error={aiAssistError}
              onGenerate={async (idea) => {
                setAiAssisting(true);
                setAiAssistError(null);
                try {
                  const res = await assistCreateContent<{
                    name?: string;
                    description?: string;
                    currentLocation?: string;
                    fictionalDate?: string;
                    fictionalTime?: string;
                    objectives?: string[];
                    openMysteries?: string[];
                    lastEventSummary?: string;
                    particularRules?: string;
                  }>({
                    entityType: 'campaign',
                    universeContext,
                    prompt: idea,
                  });
                  const d = res.result;
                  setEditingCampaign((prev) =>
                    prev
                      ? {
                          ...prev,
                          name: d.name || prev.name,
                          description: d.description || prev.description,
                          objectives: Array.isArray(d.objectives) ? d.objectives : prev.objectives,
                          particularRules: d.particularRules || prev.particularRules,
                          currentState: {
                            ...prev.currentState,
                            currentLocation: d.currentLocation || prev.currentState.currentLocation,
                            fictionalDate: d.fictionalDate || prev.currentState.fictionalDate,
                            fictionalTime: d.fictionalTime || prev.currentState.fictionalTime,
                            openMysteries: Array.isArray(d.openMysteries)
                              ? d.openMysteries
                              : prev.currentState.openMysteries,
                            lastEventSummary: d.lastEventSummary || prev.currentState.lastEventSummary,
                          },
                        }
                      : prev
                  );
                  await onRecordAudit('Geração de Campanha com IA', res.model, d.name || idea, 400);
                } catch (err) {
                  setAiAssistError(err instanceof Error ? err.message : String(err));
                } finally {
                  setAiAssisting(false);
                }
              }}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                required
                placeholder="Nome da campanha *"
                value={editingCampaign.name}
                onChange={(e) => setEditingCampaign({ ...editingCampaign, name: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              />
              <select
                value={editingCampaign.status}
                onChange={(e) =>
                  setEditingCampaign({
                    ...editingCampaign,
                    status: e.target.value as Campaign['status'],
                  })
                }
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="active">Em andamento</option>
                <option value="paused">Pausada</option>
                <option value="completed">Concluída</option>
                <option value="archived">Arquivada</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                aria-label="Perfil do Jogador da campanha"
                value={editingCampaign.playerProfileId || ''}
                onChange={(e) =>
                  setEditingCampaign({
                    ...editingCampaign,
                    playerProfileId: e.target.value || '',
                  })
                }
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Perfil do Jogador: Padrão da conta</option>
                {playerProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    Perfil do Jogador: {p.name}{p.playerAlias ? ` (${p.playerAlias})` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onOpenPlayerProfiles(isNewCampaign ? undefined : editingCampaign)}
                className="min-h-[40px] px-3.5 rounded-xl border border-violet-500/40 bg-violet-500/15 hover:bg-violet-600 hover:text-white text-violet-200 font-medium whitespace-nowrap cursor-pointer"
              >
                Criar / Gerenciar Perfis
              </button>
            </div>
            <textarea
              required
              rows={2}
              placeholder="Premissa da campanha..."
              value={editingCampaign.description}
              onChange={(e) =>
                setEditingCampaign({ ...editingCampaign, description: e.target.value })
              }
              className="w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input
                placeholder="Local atual"
                value={editingCampaign.currentState.currentLocation}
                onChange={(e) =>
                  setEditingCampaign({
                    ...editingCampaign,
                    currentState: {
                      ...editingCampaign.currentState,
                      currentLocation: e.target.value,
                    },
                  })
                }
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                placeholder="Data ficcional"
                value={editingCampaign.currentState.fictionalDate}
                onChange={(e) =>
                  setEditingCampaign({
                    ...editingCampaign,
                    currentState: {
                      ...editingCampaign.currentState,
                      fictionalDate: e.target.value,
                    },
                  })
                }
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                placeholder="Hora (HH:MM)"
                value={editingCampaign.currentState.fictionalTime}
                onChange={(e) =>
                  setEditingCampaign({
                    ...editingCampaign,
                    currentState: {
                      ...editingCampaign.currentState,
                      fictionalTime: e.target.value,
                    },
                  })
                }
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                placeholder="Tempo decorrido"
                value={editingCampaign.currentState.elapsedTime}
                onChange={(e) =>
                  setEditingCampaign({
                    ...editingCampaign,
                    currentState: {
                      ...editingCampaign.currentState,
                      elapsedTime: e.target.value,
                    },
                  })
                }
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <input
              placeholder="Objetivos ativos (um por linha ou separados por ;)..."
              value={(editingCampaign.objectives || []).join('; ')}
              onChange={(e) =>
                setEditingCampaign({
                  ...editingCampaign,
                  objectives: e.target.value
                    .split(';')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              placeholder="Mistérios em aberto (separados por ;)..."
              value={editingCampaign.currentState.openMysteries.join('; ')}
              onChange={(e) =>
                setEditingCampaign({
                  ...editingCampaign,
                  currentState: {
                    ...editingCampaign.currentState,
                    openMysteries: e.target.value
                      .split(';')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  },
                })
              }
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <textarea
              rows={2}
              placeholder="Último acontecimento relevante..."
              value={editingCampaign.currentState.lastEventSummary}
              onChange={(e) =>
                setEditingCampaign({
                  ...editingCampaign,
                  currentState: {
                    ...editingCampaign.currentState,
                    lastEventSummary: e.target.value,
                  },
                })
              }
              className="w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <textarea
              rows={2}
              placeholder="Regras particulares desta campanha..."
              value={editingCampaign.particularRules || ''}
              onChange={(e) =>
                setEditingCampaign({ ...editingCampaign, particularRules: e.target.value })
              }
              className="w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Salvar Campanha
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Evento */}
      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveEvent(editingEvent, isNewEvent);
              setEditingEvent(null);
            }}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold font-display">Evento na Cronologia</h3>
            <AIAssistBar
              title="Gerar evento cronológico com IA"
              placeholder="Ex.: Invasão surpresa ao conselho ou descoberta de relíquia..."
              loading={aiAssisting}
              error={aiAssistError}
              onGenerate={async (idea) => {
                setAiAssisting(true);
                setAiAssistError(null);
                try {
                  const res = await assistCreateContent<{
                    title?: string;
                    eventType?: CampaignEventType;
                    fictionalDate?: string;
                    fictionalTime?: string;
                    locationName?: string;
                    description?: string;
                    consequences?: string;
                  }>({
                    entityType: 'event',
                    universeContext,
                    prompt: idea,
                  });
                  const d = res.result;
                  const validEventTypes = Object.keys(EVENT_TYPE_LABELS) as CampaignEventType[];
                  setEditingEvent((prev) =>
                    prev
                      ? {
                          ...prev,
                          title: d.title || prev.title,
                          eventType:
                            d.eventType && validEventTypes.includes(d.eventType)
                              ? d.eventType
                              : prev.eventType,
                          fictionalDate: d.fictionalDate || prev.fictionalDate,
                          fictionalTime: d.fictionalTime || prev.fictionalTime,
                          locationName: d.locationName || prev.locationName,
                          description: d.description || prev.description,
                          consequences: d.consequences || prev.consequences,
                        }
                      : prev
                  );
                  await onRecordAudit('Geração de Evento com IA', res.model, d.title || idea, 300);
                } catch (err) {
                  setAiAssistError(err instanceof Error ? err.message : String(err));
                } finally {
                  setAiAssisting(false);
                }
              }}
            />
            <input
              required
              placeholder="Título do evento *"
              value={editingEvent.title}
              onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={editingEvent.eventType}
                onChange={(e) =>
                  setEditingEvent({
                    ...editingEvent,
                    eventType: e.target.value as CampaignEventType,
                  })
                }
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                {(Object.keys(EVENT_TYPE_LABELS) as CampaignEventType[]).map((k) => (
                  <option key={k} value={k}>
                    {EVENT_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
              <input
                placeholder="Data ficcional"
                value={editingEvent.fictionalDate}
                onChange={(e) => setEditingEvent({ ...editingEvent, fictionalDate: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="O que aconteceu..."
              value={editingEvent.description}
              onChange={(e) => setEditingEvent({ ...editingEvent, description: e.target.value })}
              className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              placeholder="Consequências..."
              value={editingEvent.consequences || ''}
              onChange={(e) => setEditingEvent({ ...editingEvent, consequences: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Salvar Evento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Timeline / Era */}
      {editingTimeline && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveTimeline(editingTimeline, isNewTimeline);
              setEditingTimeline(null);
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold font-display">Era / Linha do Tempo</h3>
            <input
              required
              placeholder="Nome da linha do tempo *"
              value={editingTimeline.name}
              onChange={(e) => setEditingTimeline({ ...editingTimeline, name: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
            />
            <input
              required
              placeholder="Era / Período *"
              value={editingTimeline.era}
              onChange={(e) => setEditingTimeline({ ...editingTimeline, era: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <textarea
              rows={2}
              placeholder="Descrição..."
              value={editingTimeline.description || ''}
              onChange={(e) =>
                setEditingTimeline({ ...editingTimeline, description: e.target.value })
              }
              className="w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTimeline(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Salvar Era
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
