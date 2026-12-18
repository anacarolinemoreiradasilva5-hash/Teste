import React, { useMemo, useRef, useState } from 'react';
import { BookOpen, Check, Download, FileText, Image as ImageIcon, MessageSquare, Trash2, Upload, X } from 'lucide-react';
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
  ConversationTranscript,
  generateCampaignBookPdf,
} from '../lib/campaignBookPdf';
import { listConversationMessages } from '../lib/firestoreService';

interface CampaignBookModalProps {
  open: boolean;
  uid: string;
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

async function resizeImageToJpegDataUrl(file: File, maxWidth = 1000, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Imagem inválida.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Não foi possível processar esta imagem.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.fillStyle = '#0D0919';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

async function loadExternalImageAsDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:image/')) return url;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Não foi possível baixar a capa do universo.');
  const blob = await res.blob();
  const file = new File([blob], 'cover.jpg', { type: blob.type || 'image/jpeg' });
  return resizeImageToJpegDataUrl(file);
}

export const CampaignBookModal: React.FC<CampaignBookModalProps> = ({
  open,
  uid,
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

  const filteredConvs = useMemo(
    () =>
      selectedCampaign
        ? conversations.filter((c) => !c.campaignId || c.campaignId === selectedCampaign.id)
        : conversations,
    [conversations, selectedCampaign]
  );

  const [title, setTitle] = useState<string>(
    selectedCampaign?.name || `Crônicas de ${universe.name}`
  );
  const [subtitle, setSubtitle] = useState<string>(
    selectedCampaign?.description || universe.description || ''
  );
  const [edition, setEdition] = useState<BookThemeEdition>('light');
  const [coverImageDataUrl, setCoverImageDataUrl] = useState<string>('');
  const [coverBusy, setCoverBusy] = useState(false);
  const [selectedConvIds, setSelectedConvIds] = useState<string[]>(() =>
    filteredConvs.map((c) => c.id)
  );
  const [generating, setGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [chapters, setChapters] = useState<CampaignBookChapters>({
    synopsis: true,
    characters: true,
    includeSecrets: false,
    world: true,
    lore: true,
    timeline: true,
    memories: true,
    sessions: true,
    transcripts: false,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const filteredEvents = selectedCampaign
    ? events.filter((e) => !e.campaignId || e.campaignId === selectedCampaign.id)
    : events;
  const approvedMemoriesCount = memories.filter((m) => m.status === 'approved' || m.pinned).length;

  const activeTranscriptConvs = filteredConvs.filter((c) => selectedConvIds.includes(c.id));

  const estimatedEntries =
    (chapters.characters ? characters.length : 0) +
    (chapters.world ? locations.length + organizations.length : 0) +
    (chapters.lore ? loreEntries.length : 0) +
    (chapters.timeline ? filteredEvents.length : 0) +
    (chapters.memories ? approvedMemoriesCount : 0) +
    (chapters.sessions ? filteredConvs.length : 0) +
    (chapters.transcripts ? activeTranscriptConvs.length : 0);

  const toggleChapter = (key: keyof CampaignBookChapters) => {
    setChapters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleConvId = (id: string) => {
    setSelectedConvIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCampaignChange = (id: string) => {
    setSelectedCampaignId(id);
    const found = campaigns.find((c) => c.id === id);
    const nextConvs = found
      ? conversations.filter((c) => !c.campaignId || c.campaignId === found.id)
      : conversations;
    setSelectedConvIds(nextConvs.map((c) => c.id));
    if (found) {
      setTitle(found.name);
      setSubtitle(found.description || universe.description || '');
    } else {
      setTitle(`Crônicas de ${universe.name}`);
      setSubtitle(universe.description || '');
    }
  };

  const handleApplyPreset = (preset: 'compendium' | 'full') => {
    if (preset === 'compendium') {
      setChapters((prev) => ({
        ...prev,
        synopsis: true,
        characters: true,
        world: true,
        lore: true,
        timeline: true,
        memories: true,
        sessions: false,
        transcripts: false,
      }));
    } else {
      setSelectedConvIds(filteredConvs.map((c) => c.id));
      setChapters((prev) => ({
        ...prev,
        synopsis: true,
        characters: true,
        world: true,
        lore: true,
        timeline: true,
        memories: true,
        sessions: true,
        transcripts: true,
      }));
    }
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    setCoverBusy(true);
    setErrorMessage(null);
    try {
      const dataUrl = await resizeImageToJpegDataUrl(file);
      setCoverImageDataUrl(dataUrl);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao carregar capa.');
    } finally {
      setCoverBusy(false);
    }
  };

  const handleUseUniverseCover = async () => {
    if (!universe.coverImage) return;
    setCoverBusy(true);
    setErrorMessage(null);
    try {
      const dataUrl = await loadExternalImageAsDataUrl(universe.coverImage);
      setCoverImageDataUrl(dataUrl);
    } catch {
      setErrorMessage(
        'Não foi possível importar a imagem remota do universo por restrição de origem. Envie um arquivo do seu dispositivo.'
      );
    } finally {
      setCoverBusy(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setErrorMessage(null);
    try {
      let loadedTranscripts: ConversationTranscript[] = [];
      if (chapters.transcripts && activeTranscriptConvs.length > 0) {
        setStatusMessage(`Carregando ${activeTranscriptConvs.length} conversa(s)...`);
        loadedTranscripts = await Promise.all(
          activeTranscriptConvs.map(async (conv) => {
            const msgs = await listConversationMessages(uid, universe.id, conv.id);
            return { conversation: conv, messages: msgs };
          })
        );
      }

      setStatusMessage('Diagramando PDF...');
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
        coverImageDataUrl: coverImageDataUrl || undefined,
        chapters,
        characters,
        locations,
        organizations,
        loreEntries,
        events: filteredEvents,
        memories,
        conversations: filteredConvs,
        transcripts: loadedTranscripts,
      });
      onExported?.(`Livro "${res.filename}" gerado (${res.pageCount} páginas).`);
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Falha ao gerar o livro em PDF.');
    } finally {
      setGenerating(false);
      setStatusMessage('');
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
    {
      key: 'transcripts',
      label: 'Transcrição das Conversas',
      meta: `${activeTranscriptConvs.length} de ${filteredConvs.length} selecionadas`,
    },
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
                Capa personalizada, fichas, lore e transcrição opcional das conversas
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
          {errorMessage && (
            <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-200 text-xs">
              {errorMessage}
            </div>
          )}

          {/* Presets rápidos de edição */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">
              Modelo rápido:
            </span>
            <button
              type="button"
              onClick={() => handleApplyPreset('compendium')}
              className="min-h-[34px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[#8B3DFF]/60 text-[11px] font-medium text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              Só fichas &amp; lore
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('full')}
              className="min-h-[34px] px-3 rounded-lg border border-[#8B3DFF]/45 bg-[var(--accent-soft)] hover:bg-[#8B3DFF] hover:text-white text-[11px] font-medium text-[var(--accent-lavender)] cursor-pointer transition-colors"
            >
              Livro completo (+ transcrições)
            </button>
          </div>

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

          {/* Imagem de Capa Personalizada */}
          <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="w-full sm:w-28 h-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] overflow-hidden flex items-center justify-center shrink-0">
              {coverImageDataUrl ? (
                <img
                  src={coverImageDataUrl}
                  alt="Prévia da capa"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center text-[10px] text-[var(--text-secondary)] px-2 space-y-1">
                  <ImageIcon className="w-5 h-5 mx-auto opacity-60" />
                  <span>Emblema padrão</span>
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div>
                <p className="font-semibold text-[var(--text-primary)]">Imagem de capa personalizada</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Envie uma arte em PNG, JPG ou WebP para ilustrar a página de abertura do PDF.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadCover}
                />
                <button
                  type="button"
                  disabled={coverBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[36px] px-3 rounded-lg bg-[#8B3DFF] hover:bg-[#7A2CF0] disabled:opacity-60 text-white text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{coverBusy ? 'Carregando...' : coverImageDataUrl ? 'Trocar imagem' : 'Enviar imagem'}</span>
                </button>
                {universe.coverImage && (
                  <button
                    type="button"
                    disabled={coverBusy}
                    onClick={handleUseUniverseCover}
                    className="min-h-[36px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8B3DFF]/55 text-[11px] font-medium text-[var(--text-primary)] cursor-pointer"
                  >
                    Usar capa do universo
                  </button>
                )}
                {coverImageDataUrl && (
                  <button
                    type="button"
                    onClick={() => setCoverImageDataUrl('')}
                    className="min-h-[36px] px-2.5 rounded-lg border border-rose-500/35 text-rose-500 dark:text-rose-300 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remover
                  </button>
                )}
              </div>
            </div>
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

            {chapters.transcripts && (
              <div className="p-3.5 rounded-2xl border border-[#8B3DFF]/35 bg-[var(--bg-canvas)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-[var(--accent-lavender)]" />
                    <span>Conversas para transcrever ({activeTranscriptConvs.length})</span>
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedConvIds(filteredConvs.map((c) => c.id))}
                      className="text-[var(--accent-lavender)] hover:underline cursor-pointer"
                    >
                      Todas
                    </button>
                    <span className="text-[var(--text-secondary)]">·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedConvIds([])}
                      className="text-[var(--text-secondary)] hover:underline cursor-pointer"
                    >
                      Limpar
                    </button>
                  </div>
                </div>
                {filteredConvs.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Nenhuma conversa disponível para esta campanha.
                  </p>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {filteredConvs.map((conv) => {
                      const checked = selectedConvIds.includes(conv.id);
                      return (
                        <label
                          key={conv.id}
                          className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'border-[#8B3DFF]/45 bg-[var(--accent-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleConvId(conv.id)}
                            className="accent-[#8B3DFF] w-4 h-4 shrink-0"
                          />
                          <span className="truncate font-medium text-[var(--text-primary)]">
                            {conv.title}
                          </span>
                          <span className="ml-auto text-[10px] text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                            {conv.narrativeMode.replace('_', ' ')}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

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
            <span>{statusMessage || 'Inclui capa, sumário automático e numeração de páginas'}</span>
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
              <span>{generating ? statusMessage || 'Gerando PDF...' : 'Gerar Livro em PDF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
