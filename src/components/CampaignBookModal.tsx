import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Download, FileText, X } from 'lucide-react';
import {
  Campaign,
  CampaignEvent,
  Character,
  Conversation,
  LoreEntry,
  Memory,
  Organization,
  PlayerProfile,
  Universe,
  UniverseLocation,
} from '../types/rpg';
import {
  BookThemeEdition,
  CampaignBookChapters,
  generateCampaignBookPdf,
} from '../lib/campaignBookPdf';

interface CampaignBookModalProps {
  open: boolean;
  universe: Universe;
  campaigns: Campaign[];
  initialCampaignId?: string;
  playerProfiles: PlayerProfile[];
  characters: Character[];
  locations: UniverseLocation[];
  organizations: Organization[];
  loreEntries: LoreEntry[];
  events: CampaignEvent[];
  memories: Memory[];
  conversations: Conversation[];
  onClose: () => void;
  onExported?: (message: string) => void;
}

export const CampaignBookModal: React.FC<CampaignBookModalProps> = ({
  open,
  universe,
  campaigns,
  initialCampaignId,
  playerProfiles,
  characters,
  locations,
  organizations,
  loreEntries,
  events,
  memories,
  conversations,
  onClose,
  onExported,
}) => {
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    initialCampaignId || campaigns[0]?.id || ''
  );
  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.id === selectedCampaignId) || null,
    [campaigns, selectedCampaignId]
  );

  const [title, setTitle] = useState<string>(
    selectedCampaign?.name || `Crônicas de ${universe.name}`
  );
  const [subtitle, setSubtitle] = useState<string>(
    selectedCampaign?.description || universe.description || ''
  );
  const [edition, setEdition] = useState<BookThemeEdition>('light');
  const [generating, setGenerating] = useState(false);
  const [chapters, setChapters] = useState<CampaignBookChapters>({
    synopsis: true,
    characters: true,
    includeSecrets: false,
    world: true,
    lore: true,
    timeline: true,
    memories: true,
    sessions: true,
  });

  if (!open) return null;

  const filteredEvents = selectedCampaign
    ? events.filter((e) => !e.campaignId || e.campaignId === selectedCampaign.id)
    : events;
  const filteredConvs = selectedCampaign
    ? conversations.filter((c) => !c.campaignId || c.campaignId === selectedCampaign.id)
    : conversations;
  const approvedMemoriesCount = memories.filter((m) => m.status === 'approved' || m.pinned).length;

  const estimatedEntries =
    (chapters.characters ? characters.length : 0) +
    (chapters.world ? locations.length + organizations.length : 0) +
    (chapters.lore ? loreEntries.length : 0) +
    (chapters.timeline ? filteredEvents.length : 0) +
    (chapters.memories ? approvedMemoriesCount : 0) +
    (chapters.sessions ? filteredConvs.length : 0);

  const toggleChapter = (key: keyof CampaignBookChapters) => {
    setChapters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCampaignChange = (id: string) => {
    setSelectedCampaignId(id);
    const found = campaigns.find((c) => c.id === id);
    if (found) {
      setTitle(found.name);
      setSubtitle(found.description || universe.description || '');
    } else {
      setTitle(`Crônicas de ${universe.name}`);
      setSubtitle(universe.description || '');
    }
  };

  const handleGenerate = () => {
    setGenerating(true);
    try {
      const playerProfile = selectedCampaign?.playerProfileId
        ? playerProfiles.find((p) => p.id === selectedCampaign.playerProfileId)
        : undefined;
      const res = generateCampaignBookPdf({
        universe,
        campaign: selectedCampaign,
        playerProfile,
        title: title.trim() || universe.name,
        subtitle: subtitle.trim(),
        edition,
        chapters,
        characters,
        locations,
        organizations,
        loreEntries,
        events: filteredEvents,
        memories,
        conversations: filteredConvs,
      });
      onExported?.(`Livro "${res.filename}" gerado (${res.pageCount} páginas).`);
      onClose();
    } finally {
      setGenerating(false);
    }
  };

  const chapterOptions: Array<{
    key: keyof CampaignBookChapters;
    label: string;
    meta: string;
  }> = [
    { key: 'synopsis', label: 'Sinopse & Perfil do Jogador', meta: selectedCampaign ? 'Com objetivos e regras' : 'Resumo do mundo' },
    { key: 'characters', label: 'Elenco & Personagens', meta: `${characters.length} fichas` },
    { key: 'world', label: 'Locais & Organizações', meta: `${locations.length + organizations.length} entradas` },
    { key: 'lore', label: 'Enciclopédia & Cânone', meta: `${loreEntries.length} verbetes` },
    { key: 'timeline', label: 'Cronologia & Eventos', meta: `${filteredEvents.length} eventos` },
    { key: 'memories', label: 'Memórias Aprovadas', meta: `${approvedMemoriesCount || memories.length} memórias` },
    { key: 'sessions', label: 'Resumo das Sessões', meta: `${filteredConvs.length} conversas` },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[65] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-lavender)] flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold font-display truncate">Exportar Livro da Campanha</h2>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                PDF editorial com capa, sumário e capítulos organizados
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar exportador de livro"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-medium text-[var(--text-secondary)]">Campanha base</span>
              <select
                value={selectedCampaignId}
                onChange={(e) => handleCampaignChange(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm sm:text-xs text-[var(--text-primary)] mobile-input-no-zoom"
              >
                <option value="">Universo completo ({universe.name})</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <span className="font-medium text-[var(--text-secondary)] block">Edição visual</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setEdition('light')}
                  className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                    edition === 'light'
                      ? 'border-[#8B3DFF] bg-[var(--accent-soft)] text-[var(--accent-lavender)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                  }`}
                >
                  Grimório Claro
                </button>
                <button
                  type="button"
                  onClick={() => setEdition('obsidian')}
                  className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                    edition === 'obsidian'
                      ? 'border-[#8B3DFF] bg-[#161028] text-violet-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                  }`}
                >
                  Obsidiana
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-medium text-[var(--text-secondary)]">Título na capa</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm sm:text-xs text-[var(--text-primary)] mobile-input-no-zoom"
                placeholder="Ex.: As Crônicas de Vesper"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[var(--text-secondary)]">Subtítulo</span>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm sm:text-xs text-[var(--text-primary)] mobile-input-no-zoom"
                placeholder="Breve descrição da edição..."
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">Capítulos incluídos</span>
              <span className="text-[11px] font-mono-tabular text-[var(--accent-lavender)]">
                {estimatedEntries} registros selecionados
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {chapterOptions.map((opt) => {
                const active = chapters[opt.key];
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleChapter(opt.key)}
                    className={`min-h-[48px] p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#8B3DFF]/55 bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {opt.label}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">{opt.meta}</p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                        active
                          ? 'bg-[#8B3DFF] border-[#8B3DFF] text-white'
                          : 'border-[var(--border-subtle)]'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {chapters.characters && (
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={chapters.includeSecrets}
                  onChange={() => toggleChapter('includeSecrets')}
                  className="accent-[#8B3DFF] w-4 h-4"
                />
                <span className="text-xs text-[var(--text-secondary)]">
                  Incluir segredos de personagens (edição para o Mestre)
                </span>
              </label>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <p className="text-[11px] text-[var(--text-secondary)] inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[var(--accent-lavender)] shrink-0" />
            <span>Inclui capa, sumário automático e numeração de páginas</span>
          </p>
          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] text-xs font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerate}
              className="min-h-[44px] px-5 rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{generating ? 'Gerando PDF...' : 'Gerar Livro em PDF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
