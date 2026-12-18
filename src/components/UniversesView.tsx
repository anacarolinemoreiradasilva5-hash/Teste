import React, { useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  Check,
  Compass,
  Copy,
  Download,
  FolderOpen,
  Grid,
  List,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Edit3,
} from 'lucide-react';
import {
  Character,
  LoreEntry,
  Memory,
  Universe,
  UniverseDocument,
} from '../types/rpg';
import { makeId } from '../lib/firestoreService';
import { assistCreateContent } from '../lib/geminiClient';
import { ASSET_NOIR_COVER, ASSET_TAISO_COVER } from '../lib/seedStarterUniverse';
import { AIAssistBar } from './AIAssistBar';
import { UniverseArchitectBundle, UniverseArchitectModal } from './UniverseArchitectModal';
import { ConfirmDialog } from './ConfirmDialog';

interface UniversesViewProps {
  uid: string;
  universes: Universe[];
  activeUniverse: Universe | null;
  activeStats: {
    charactersCount: number;
    campaignsCount: number;
    conversationsCount: number;
    memoriesCount: number;
    loreCount: number;
    docsCount: number;
    locationsCount: number;
    orgsCount: number;
  };
  characters: Character[];
  loreEntries: LoreEntry[];
  documents: UniverseDocument[];
  memories: Memory[];
  onSelectUniverse: (universeId: string) => void;
  onSaveUniverse: (u: Universe, isNew: boolean) => Promise<void>;
  onDeleteUniverse: (universeId: string) => Promise<void>;
  onOpenLibraryTab: (subTab: string) => void;
  onOpenChat: () => void;
  onOpenSettings: () => void;
  onTransferEntity: (
    targetUniverseId: string,
    kind: 'character' | 'lore' | 'document' | 'memory',
    entity: Character | LoreEntry | UniverseDocument | Memory
  ) => Promise<void>;
  onImportUniverseJson: (file: File) => Promise<void>;
  onCreateUniverseBundleWithAI: (bundle: UniverseArchitectBundle) => Promise<void>;
  onRecordAudit: (action: string, model: string, summary: string, estimatedTokens: number) => Promise<void>;
}

const EMPTY_UNIVERSE = (uid: string): Universe => ({
  id: makeId('univ'),
  ownerId: uid,
  name: '',
  description: '',
  coverImage: ASSET_NOIR_COVER,
  backgroundImage: '',
  genre: 'Fantasia Sombria',
  theme: '',
  visualStyle: '',
  language: 'Português (Brasil)',
  setting: '',
  historicalPeriod: '',
  realismLevel: 'Moderado',
  originType: 'original',
  originWork: '',
  generalInfo: '',
  specificRules: '',
});

export const UniversesView: React.FC<UniversesViewProps> = ({
  uid,
  universes,
  activeUniverse,
  activeStats,
  characters,
  loreEntries,
  documents,
  memories,
  onSelectUniverse,
  onSaveUniverse,
  onDeleteUniverse,
  onOpenLibraryTab,
  onOpenChat,
  onOpenSettings,
  onTransferEntity,
  onImportUniverseJson,
  onCreateUniverseBundleWithAI,
  onRecordAudit,
}) => {
  const [layoutMode, setLayoutMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingUniverse, setEditingUniverse] = useState<Universe | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiAssisting, setAiAssisting] = useState(false);
  const [aiAssistError, setAiAssistError] = useState<string | null>(null);

  // Chat Assistente Arquiteto de Universos com IA
  const [aiWizardOpen, setAiWizardOpen] = useState(false);

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferKind, setTransferKind] = useState<'character' | 'lore' | 'document' | 'memory'>('character');
  const [transferItemId, setTransferItemId] = useState('');
  const [transferTargetId, setTransferTargetId] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDeleteUniverse, setConfirmDeleteUniverse] = useState<Universe | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [archivedIds, setArchivedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('nyxis_archived_universes');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const toggleArchive = (universeId: string) => {
    setArchivedIds((prev) => {
      const isArch = prev.includes(universeId);
      const next = isArch ? prev.filter((id) => id !== universeId) : [...prev, universeId];
      try {
        localStorage.setItem('nyxis_archived_universes', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      setStatusMessage(isArch ? 'Universo restaurado dos arquivados.' : 'Universo arquivado na lista.');
      return next;
    });
  };

  const handleDuplicateUniverse = async (u: Universe) => {
    const copy: Universe = {
      ...u,
      id: makeId('univ'),
      name: `${u.name} (Cópia)`.slice(0, 120),
    };
    await onSaveUniverse(copy, true);
    setStatusMessage(`Cópia "${copy.name}" criada com sucesso.`);
  };

  const handleExportUniverseJson = (u: Universe) => {
    const payload =
      activeUniverse?.id === u.id
        ? { universe: u, characters, loreEntries, documents, memories }
        : { universe: u };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${u.name.toLowerCase().replace(/[^a-z0-9]+/gi, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`Universo "${u.name}" exportado em JSON.`);
  };

  const filtered = universes.filter((u) => {
    const isArch = archivedIds.includes(u.id);
    if (!showArchived && isArch) return false;
    if (showArchived && !isArch) return false;
    const q = searchQuery.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.genre.toLowerCase().includes(q) ||
      u.description.toLowerCase().includes(q)
    );
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUniverse || !editingUniverse.name.trim()) return;
    setSaving(true);
    try {
      await onSaveUniverse(editingUniverse, isNew);
      setEditingUniverse(null);
      setStatusMessage('Universo salvo com isolamento garantido.');
    } finally {
      setSaving(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTargetId || !transferItemId) return;
    let entity: Character | LoreEntry | UniverseDocument | Memory | undefined;
    if (transferKind === 'character') entity = characters.find((c) => c.id === transferItemId);
    if (transferKind === 'lore') entity = loreEntries.find((l) => l.id === transferItemId);
    if (transferKind === 'document') entity = documents.find((d) => d.id === transferItemId);
    if (transferKind === 'memory') entity = memories.find((m) => m.id === transferItemId);
    if (!entity) return;

    await onTransferEntity(transferTargetId, transferKind, entity);
    setTransferModalOpen(false);
    setStatusMessage('Cópia transferida manualmente para o universo selecionado.');
  };

  const currentPool =
    transferKind === 'character'
      ? characters
      : transferKind === 'lore'
        ? loreEntries
        : transferKind === 'document'
          ? documents
          : memories;

  return (
    <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display">Biblioteca de Universos</h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Cada universo é um espaço independente com memória, personagens, regras e enciclopédia isolados.
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
          <label className="min-h-[42px] px-3 sm:px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-violet-500/40 text-xs font-medium inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-4 h-4 text-violet-400 shrink-0" />
            <span>Importar JSON</span>
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportUniverseJson(file);
                e.currentTarget.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => setAiWizardOpen(true)}
            className="min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl border border-violet-500/40 bg-violet-500/15 hover:bg-violet-600 hover:text-white text-violet-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Criar com IA</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsNew(true);
              setAiAssistError(null);
              setEditingUniverse(EMPTY_UNIVERSE(uid));
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Universo</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-300 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* Barra de Busca, Arquivados e Layout */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar universos por nome, gênero ou descrição..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm focus:outline-none focus:border-violet-500"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowArchived((prev) => !prev)}
          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            showArchived
              ? 'border-violet-500 bg-violet-500/15 text-violet-600 dark:text-violet-300'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          }`}
        >
          <Archive className="w-3.5 h-3.5" />
          <span>{showArchived ? `Arquivados (${archivedIds.length})` : `Ver arquivados (${archivedIds.length})`}</span>
        </button>
        <div className="flex items-center p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <button
            type="button"
            aria-label="Visualização em grade"
            onClick={() => setLayoutMode('grid')}
            className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg cursor-pointer ${
              layoutMode === 'grid' ? 'bg-violet-600 text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Grid className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Visualização em lista"
            onClick={() => setLayoutMode('list')}
            className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg cursor-pointer ${
              layoutMode === 'list' ? 'bg-violet-600 text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Painel Central do Universo Ativo (11 categorias de acesso rápido) */}
      {activeUniverse && (
        <section className="p-5 rounded-2xl border border-violet-500/30 bg-[var(--bg-surface)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-violet-400">Painel de Gerenciamento do Universo Ativo</p>
              <h2 className="text-lg font-bold font-display">{activeUniverse.name}</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsNew(false);
                  setEditingUniverse(activeUniverse);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium inline-flex items-center gap-1.5 hover:border-violet-500/40 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar Universo</span>
              </button>
              {universes.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const other = universes.find((u) => u.id !== activeUniverse.id);
                    setTransferTargetId(other?.id || '');
                    setTransferItemId(characters[0]?.id || '');
                    setTransferModalOpen(true);
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium inline-flex items-center gap-1.5 hover:border-violet-500/40 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-violet-400" />
                  <span>Transferir para Outro Universo</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {[
              { label: 'Visão Geral', count: 'Ativo', action: () => setEditingUniverse(activeUniverse) },
              { label: 'Personagens', count: activeStats.charactersCount, action: () => onOpenLibraryTab('characters') },
              { label: 'Conversas', count: activeStats.conversationsCount, action: onOpenChat },
              { label: 'Campanhas', count: activeStats.campaignsCount, action: () => onOpenLibraryTab('campaigns') },
              { label: 'Locais', count: activeStats.locationsCount, action: () => onOpenLibraryTab('world') },
              { label: 'Organizações', count: activeStats.orgsCount, action: () => onOpenLibraryTab('world') },
              { label: 'Cronologia', count: 'Timeline', action: () => onOpenLibraryTab('campaigns') },
              { label: 'Enciclopédia', count: activeStats.loreCount, action: () => onOpenLibraryTab('lore') },
              { label: 'Documentos', count: activeStats.docsCount, action: () => onOpenLibraryTab('documents') },
              { label: 'Memória IA', count: activeStats.memoriesCount, action: () => onOpenLibraryTab('memories') },
              { label: 'Configurações', count: 'Regras IA', action: onOpenSettings },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.action}
                className="min-h-[48px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-violet-500/50 text-left transition-colors cursor-pointer"
              >
                <p className="text-xs font-medium truncate">{item.label}</p>
                <p className="text-[11px] text-violet-400 font-mono-tabular truncate">{item.count}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Lista ou Grade de Universos */}
      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl border border-dashed border-[var(--border-subtle)] text-center space-y-2">
          <FolderOpen className="w-8 h-8 text-violet-400 mx-auto" />
          <p className="text-sm text-[var(--text-secondary)]">Nenhum universo encontrado para o filtro atual.</p>
        </div>
      ) : (
        <div
          className={
            layoutMode === 'grid'
              ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
              : 'space-y-3'
          }
        >
          {filtered.map((u) => {
            const isActive = activeUniverse?.id === u.id;
            return (
              <div
                key={u.id}
                className={`rounded-2xl border overflow-hidden bg-[var(--bg-surface)] transition-colors flex ${
                  layoutMode === 'grid' ? 'flex-col' : 'flex-row items-center'
                } ${isActive ? 'border-violet-500' : 'border-[var(--border-subtle)]'}`}
              >
                <div
                  className={
                    layoutMode === 'grid'
                      ? 'h-40 w-full relative bg-[var(--bg-surface-alt)]'
                      : 'w-28 h-28 shrink-0 relative bg-[var(--bg-surface-alt)]'
                  }
                >
                  {u.coverImage ? (
                    <img
                      src={u.coverImage}
                      alt={u.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-violet-400">
                      <Compass className="w-7 h-7" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold font-display truncate">{u.name}</h3>
                      {isActive && (
                        <span className="text-xs font-medium text-violet-400 inline-flex items-center gap-1 shrink-0">
                          <Check className="w-3.5 h-3.5" /> Ativo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {u.genre} · {u.originType === 'original' ? 'Original' : `Obra: ${u.originWork || 'Adaptada'}`}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                      {u.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectUniverse(u.id)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-violet-600 text-white'
                          : 'bg-[var(--bg-surface-alt)] hover:bg-violet-600 hover:text-white'
                      }`}
                    >
                      {isActive ? 'Selecionado' : 'Entrar no Universo'}
                    </button>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        title="Duplicar universo"
                        aria-label="Duplicar universo"
                        onClick={() => handleDuplicateUniverse(u)}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Exportar universo JSON"
                        aria-label="Exportar universo"
                        onClick={() => handleExportUniverseJson(u)}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title={archivedIds.includes(u.id) ? 'Restaurar universo' : 'Arquivar universo'}
                        aria-label={archivedIds.includes(u.id) ? 'Restaurar universo' : 'Arquivar universo'}
                        onClick={() => toggleArchive(u.id)}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Editar universo"
                        aria-label="Editar universo"
                        onClick={() => {
                          setIsNew(false);
                          setEditingUniverse(u);
                        }}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Excluir universo"
                        aria-label="Excluir universo"
                        onClick={() => setConfirmDeleteUniverse(u)}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-rose-500/15 text-rose-500 dark:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Criação / Edição de Universo */}
      {editingUniverse && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            className="w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold font-display">
                {isNew ? 'Criar Novo Universo' : `Editar Universo: ${editingUniverse.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setEditingUniverse(null)}
                className="min-h-[40px] px-3 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] cursor-pointer"
              >
                Cancelar
              </button>
            </div>

            <AIAssistBar
              title="Preencher ou expandir universo com IA"
              placeholder="Ex.: Império subaquático movido a bioluminescência com intrigas políticas..."
              buttonLabel="Preencher com IA"
              loading={aiAssisting}
              error={aiAssistError}
              onGenerate={async (idea) => {
                setAiAssisting(true);
                setAiAssistError(null);
                try {
                  const res = await assistCreateContent<Partial<Universe>>({
                    entityType: 'universe',
                    prompt: idea,
                  });
                  const d = res.result;
                  setEditingUniverse((prev) =>
                    prev
                      ? {
                          ...prev,
                          name: d.name || prev.name,
                          genre: d.genre || prev.genre,
                          theme: d.theme || prev.theme,
                          visualStyle: d.visualStyle || prev.visualStyle,
                          language: d.language || prev.language,
                          setting: d.setting || prev.setting,
                          historicalPeriod: d.historicalPeriod || prev.historicalPeriod,
                          realismLevel: d.realismLevel || prev.realismLevel,
                          originType: d.originType === 'adapted' ? 'adapted' : 'original',
                          originWork: d.originWork || prev.originWork,
                          description: d.description || prev.description,
                          generalInfo: d.generalInfo || prev.generalInfo,
                          specificRules: d.specificRules || prev.specificRules,
                        }
                      : prev
                  );
                  await onRecordAudit('Preenchimento de Universo com IA', res.model, d.name || idea, 400);
                } catch (err) {
                  setAiAssistError(err instanceof Error ? err.message : String(err));
                } finally {
                  setAiAssisting(false);
                }
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="font-medium">Nome do Universo *</span>
                <input
                  required
                  value={editingUniverse.name}
                  onChange={(e) => setEditingUniverse({ ...editingUniverse, name: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                  placeholder="Ex.: Império de Cinzas"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium">Gênero Narrativo *</span>
                <input
                  required
                  value={editingUniverse.genre}
                  onChange={(e) => setEditingUniverse({ ...editingUniverse, genre: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                  placeholder="Ex.: Ficção Científica, Fantasia Sombria"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium">Temática</span>
                <input
                  value={editingUniverse.theme || ''}
                  onChange={(e) => setEditingUniverse({ ...editingUniverse, theme: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium">Idioma</span>
                <input
                  value={editingUniverse.language}
                  onChange={(e) => setEditingUniverse({ ...editingUniverse, language: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium">Ambientação</span>
                <input
                  value={editingUniverse.setting || ''}
                  onChange={(e) => setEditingUniverse({ ...editingUniverse, setting: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium">Período Histórico</span>
                <input
                  value={editingUniverse.historicalPeriod || ''}
                  onChange={(e) =>
                    setEditingUniverse({ ...editingUniverse, historicalPeriod: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium">Nível de Realismo</span>
                <input
                  value={editingUniverse.realismLevel || ''}
                  onChange={(e) => setEditingUniverse({ ...editingUniverse, realismLevel: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium">Estilo Visual</span>
                <input
                  value={editingUniverse.visualStyle || ''}
                  onChange={(e) => setEditingUniverse({ ...editingUniverse, visualStyle: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium">Origem</span>
                <select
                  value={editingUniverse.originType}
                  onChange={(e) =>
                    setEditingUniverse({
                      ...editingUniverse,
                      originType: e.target.value as 'original' | 'adapted',
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                >
                  <option value="original">Universo Original</option>
                  <option value="adapted">Baseado em Obra Existente</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium">Obra de Referência (se aplicável)</span>
                <input
                  value={editingUniverse.originWork || ''}
                  onChange={(e) => setEditingUniverse({ ...editingUniverse, originWork: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </label>
            </div>

            <div className="space-y-1 text-xs">
              <span className="font-medium">Capa (selecione ou cole caminho local)</span>
              <div className="flex gap-2">
                <input
                  value={editingUniverse.coverImage || ''}
                  onChange={(e) => setEditingUniverse({ ...editingUniverse, coverImage: e.target.value })}
                  className="flex-1 min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
                <button
                  type="button"
                  onClick={() => setEditingUniverse({ ...editingUniverse, coverImage: ASSET_TAISO_COVER })}
                  className="px-3 rounded-xl border border-[var(--border-subtle)] text-xs cursor-pointer"
                >
                  Taiso
                </button>
                <button
                  type="button"
                  onClick={() => setEditingUniverse({ ...editingUniverse, coverImage: ASSET_NOIR_COVER })}
                  className="px-3 rounded-xl border border-[var(--border-subtle)] text-xs cursor-pointer"
                >
                  Noir
                </button>
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium">Descrição *</span>
              <textarea
                required
                rows={3}
                value={editingUniverse.description}
                onChange={(e) => setEditingUniverse({ ...editingUniverse, description: e.target.value })}
                className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium">Informações Gerais</span>
              <textarea
                rows={3}
                value={editingUniverse.generalInfo || ''}
                onChange={(e) => setEditingUniverse({ ...editingUniverse, generalInfo: e.target.value })}
                className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium">Regras Específicas do Universo</span>
              <textarea
                rows={3}
                value={editingUniverse.specificRules || ''}
                onChange={(e) => setEditingUniverse({ ...editingUniverse, specificRules: e.target.value })}
                className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              />
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium cursor-pointer"
              >
                {saving ? 'Salvando...' : 'Salvar Universo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Transferência Manual Entre Universos */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleTransferSubmit}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4"
          >
            <h2 className="text-lg font-bold font-display">Transferir Registro Entre Universos</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Os universos permanecem isolados; esta ação cria uma cópia explícita no universo de destino após sua confirmação.
            </p>

            <label className="block space-y-1 text-xs">
              <span className="font-medium">Tipo de Registro</span>
              <select
                value={transferKind}
                onChange={(e) => {
                  const k = e.target.value as 'character' | 'lore' | 'document' | 'memory';
                  setTransferKind(k);
                  setTransferItemId('');
                }}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              >
                <option value="character">Personagem</option>
                <option value="lore">Entrada da Enciclopédia</option>
                <option value="document">Documento</option>
                <option value="memory">Memória</option>
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium">Item de Origem</span>
              <select
                required
                value={transferItemId}
                onChange={(e) => setTransferItemId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              >
                <option value="">Selecione...</option>
                {currentPool.map((item) => (
                  <option key={item.id} value={item.id}>
                    {'name' in item ? item.name : item.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium">Universo de Destino</span>
              <select
                required
                value={transferTargetId}
                onChange={(e) => setTransferTargetId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              >
                {universes
                  .filter((u) => u.id !== activeUniverse?.id)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
              </select>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-violet-600 text-white text-xs font-medium cursor-pointer"
              >
                Confirmar Transferência
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Chat Assistente Completo de Criação de Universo com IA */}
      <UniverseArchitectModal
        uid={uid}
        open={aiWizardOpen}
        onClose={() => setAiWizardOpen(false)}
        onCreateUniverseBundleWithAI={async (bundle) => {
          await onCreateUniverseBundleWithAI(bundle);
          setStatusMessage(`Universo "${bundle.universe.name}" criado com auxílio do Chat Arquiteto IA!`);
        }}
        onRecordAudit={onRecordAudit}
      />
      <ConfirmDialog
        open={Boolean(confirmDeleteUniverse)}
        title={`Excluir "${confirmDeleteUniverse?.name || ''}"?`}
        description="Esta ação remove o universo selecionado da sua biblioteca. Considere exportar um JSON ou criar um backup antes de prosseguir."
        confirmLabel="Excluir universo"
        danger
        onCancel={() => setConfirmDeleteUniverse(null)}
        onConfirm={async () => {
          if (confirmDeleteUniverse) {
            await onDeleteUniverse(confirmDeleteUniverse.id);
          }
          setConfirmDeleteUniverse(null);
        }}
      />
    </div>
  );
};
