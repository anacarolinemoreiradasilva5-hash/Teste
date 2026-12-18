import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  Clock,
  Compass,
  FileText,
  Grid,
  Image as ImageIcon,
  Lightbulb,
  List,
  MapPin,
  MessageSquare,
  Paperclip,
  Pin,
  Plus,
  Search,
  Sliders,
  Sparkles,
  Swords,
  UserCog,
  Users,
} from 'lucide-react';
import {
  AI_PROVIDER_CATALOG,
  AuditLog,
  Campaign,
  Character,
  Conversation,
  MODEL_CATALOG,
  PlayerProfile,
  Universe,
  UniverseSettingsPayload,
} from '../types/rpg';
import violetGlassOrbImg from '../assets/images/violet_glass_orb_showcase_1797626720428.jpg';
import { VesperMark } from './VesperMark';

interface HomeViewProps {
  platformName: string;
  userName: string;
  universes: Universe[];
  activeUniverse: Universe | null;
  settings: UniverseSettingsPayload;
  conversations: Conversation[];
  campaigns: Campaign[];
  playerProfiles: PlayerProfile[];
  characters: Character[];
  auditLogs: AuditLog[];
  onSelectUniverse: (universeId: string) => void;
  onOpenConversation: (conversationId: string) => void;
  onCreateUniverse: () => void;
  onCreateConversation: () => void;
  onStartScenePrompt: (prompt: string) => void;
  onNavigateTab: (tab: 'universes' | 'chat' | 'library' | 'settings', subTab?: string) => void;
  onOpenPlayerProfile: () => void;
  onOpenPlayerProfiles: (campaign?: Campaign) => void;
  onSeedStarter: () => void;
  seeding: boolean;
}

export const HomeView: React.FC<HomeViewProps> = ({
  platformName,
  userName,
  universes,
  activeUniverse,
  settings,
  conversations,
  campaigns,
  playerProfiles,
  characters,
  auditLogs,
  onSelectUniverse,
  onOpenConversation,
  onCreateUniverse,
  onCreateConversation,
  onStartScenePrompt,
  onNavigateTab,
  onOpenPlayerProfiles,
  onSeedStarter,
  seeding,
}) => {
  const [sceneDraft, setSceneDraft] = useState('');
  const [orbError, setOrbError] = useState(false);
  const [dashQuery, setDashQuery] = useState('');
  const [dashSort, setDashSort] = useState<'recent' | 'name'>('recent');
  const [dashView, setDashView] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('nyxis_home_view') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('nyxis_home_pinned');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const sceneInputRef = useRef<HTMLTextAreaElement | null>(null);

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        localStorage.setItem('nyxis_home_pinned', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const setViewAndPersist = (mode: 'grid' | 'list') => {
    setDashView(mode);
    try {
      localStorage.setItem('nyxis_home_view', mode);
    } catch {
      // ignore storage errors
    }
  };

  const sortAndFilter = <T extends { id: string }>(
    list: T[],
    getName: (item: T) => string,
    getDesc: (item: T) => string
  ): T[] => {
    const q = dashQuery.trim().toLowerCase();
    const filtered = q
      ? list.filter((it) => `${getName(it)} ${getDesc(it)}`.toLowerCase().includes(q))
      : [...list];
    return filtered.sort((a, b) => {
      const aPin = pinnedIds.includes(a.id) ? 1 : 0;
      const bPin = pinnedIds.includes(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      if (dashSort === 'name') return getName(a).localeCompare(getName(b), 'pt-BR');
      return 0;
    });
  };

  const displayedUniverses = sortAndFilter(
    universes,
    (u) => u.name,
    (u) => `${u.genre} ${u.description}`
  ).slice(0, dashQuery ? 6 : 3);

  const displayedConversations = sortAndFilter(
    conversations,
    (c) => c.title,
    (c) => `${c.narrativeMode} ${c.sessionSummary || ''}`
  ).slice(0, dashQuery ? 6 : 3);

  const showcaseCharacters = (characters.filter((c) => c.isFavorite).length > 0
    ? characters.filter((c) => c.isFavorite)
    : characters
  ).slice(0, 4);
  const activeCampaigns = campaigns.filter((c) => c.status === 'active');

  const creativityPct = Math.min(100, Math.max(0, Math.round(settings.sliders?.creativity ?? 68)));
  const descriptionPct = Math.min(100, Math.max(0, Math.round(settings.sliders?.descriptionLevel ?? 70)));

  const activeProviderMeta = AI_PROVIDER_CATALOG.find(
    (p) => p.id === (settings.aiProvider || 'gemini')
  );
  const activeModelMeta = MODEL_CATALOG.find((m) => m.id === settings.defaultModel);
  const modelCardTitle =
    (settings.aiProvider || 'gemini') === 'gemini'
      ? activeModelMeta?.shortLabel || 'Gemini 4'
      : activeProviderMeta?.shortLabel || 'Provedor IA';
  const modelCardSubtitle =
    (settings.aiProvider || 'gemini') === 'gemini'
      ? activeModelMeta?.description || 'Narrativa rápida e memória isolada para suas campanhas.'
      : settings.externalModelId || activeProviderMeta?.description || 'Modelo externo configurado.';

  const sparklinePoints = useMemo(() => {
    const bins = [2, 3, 2, 5, 4, 6, 5, 8, 6, 9];
    if (auditLogs.length > 0) {
      const scaled = Math.min(10, Math.max(1, auditLogs.length));
      bins[bins.length - 1] = Math.max(bins[bins.length - 1], scaled);
      bins[bins.length - 2] = Math.max(3, Math.round(scaled * 0.7));
    }
    return bins
      .map((val, i) => {
        const x = (i / (bins.length - 1)) * 220;
        const y = 38 - (val / 10) * 32;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [auditLogs.length]);

  const handleSceneSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = sceneDraft.trim();
    if (!trimmed) {
      if (activeUniverse) {
        onCreateConversation();
      } else {
        onCreateUniverse();
      }
      return;
    }
    setSceneDraft('');
    onStartScenePrompt(trimmed);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-6 sm:space-y-8">
      {/* === 1. HERO WORKSPACE + RIGHT GLASS RAIL (Referência Desktop + Mobile) === */}
      <section className="grid grid-cols-1 xl:grid-cols-[1fr_296px] gap-5 sm:gap-6 items-start">
        {/* Centro: Saudação, Composer Glass, 4 ações em linha e 4 cards altos */}
        <div className="space-y-4 sm:space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--accent-lavender)] truncate max-w-full sm:max-w-[65%]">
              {activeUniverse ? activeUniverse.name : platformName} · {userName}
            </p>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
              {universes.length > 0 && (
                <select
                  aria-label="Trocar universo ativo"
                  value={activeUniverse?.id || ''}
                  onChange={(e) => onSelectUniverse(e.target.value)}
                  className="lg:hidden flex-1 min-w-0 max-w-[58%] min-h-[38px] px-2.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] truncate"
                >
                  {universes.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => onOpenPlayerProfiles()}
                className="min-h-[38px] px-3 py-1 rounded-full border border-violet-500/35 bg-[var(--accent-soft)] hover:bg-[#8B3DFF] hover:text-white text-xs font-medium text-[var(--accent-lavender)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <UserCog className="w-3.5 h-3.5 shrink-0" />
                <span>Perfil do Jogador</span>
              </button>
            </div>
          </div>

          <div className="text-center space-y-2 pt-1 sm:pt-4">
            <h1 className="text-[26px] sm:text-4xl lg:text-[42px] font-bold font-display leading-[1.12] tracking-tight text-[var(--text-primary)] max-w-2xl mx-auto">
              O que a sua mesa vai fazer hoje?
            </h1>
            <p className="text-[13px] sm:text-sm text-[var(--text-secondary)] leading-relaxed max-w-lg mx-auto line-clamp-2 sm:line-clamp-none">
              {activeUniverse
                ? activeUniverse.description
                : 'Crie um universo independente ou carregue o exemplo para iniciar sua primeira cena.'}
            </p>
          </div>

          {/* Caixa Composer Glassmórfica */}
          <div className="max-w-2xl mx-auto space-y-3.5">
            <form
              onSubmit={handleSceneSubmit}
              className="glass-composer rounded-3xl p-3 sm:p-4 flex flex-col gap-3 transition-colors focus-within:border-[#8B3DFF]/70"
            >
              <textarea
                ref={sceneInputRef}
                rows={2}
                value={sceneDraft}
                onChange={(e) => setSceneDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSceneSubmit();
                  }
                }}
                placeholder="Descreva a próxima cena..."
                className="w-full min-h-[48px] bg-transparent text-base sm:text-sm leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] resize-none focus:outline-none px-1 mobile-input-no-zoom"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  title="Abrir documentos do universo"
                  aria-label="Abrir documentos do universo"
                  onClick={() => onNavigateTab('library', 'documents')}
                  className="min-h-[42px] min-w-[42px] px-2.5 rounded-xl hover:bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 text-xs transition-colors cursor-pointer"
                >
                  <Paperclip className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Anexos</span>
                </button>

                <button
                  type="submit"
                  aria-label="Iniciar cena no chat"
                  className="min-h-[42px] min-w-[44px] px-4 rounded-2xl bg-[#8B3DFF] hover:bg-[#7A2CF0] active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all shadow-lg shadow-violet-950/35 cursor-pointer shrink-0"
                >
                  <span>Narrar</span>
                  <ArrowUp className="w-4 h-4" />
                </button>
              </div>
            </form>

            {/* 4 ações rápidas sem corte lateral em 360px */}
            <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto no-scrollbar py-0.5 -mx-1 px-1">
              <button
                type="button"
                onClick={() => {
                  if (sceneDraft.trim()) {
                    onStartScenePrompt(sceneDraft.trim());
                    setSceneDraft('');
                  } else {
                    sceneInputRef.current?.focus();
                  }
                }}
                className="glass-panel min-h-[40px] px-3 sm:px-3.5 rounded-full hover:border-[#8B3DFF]/60 active:scale-[0.98] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-lavender)] shrink-0" />
                <span>Criar cena</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  conversations[0]
                    ? onOpenConversation(conversations[0].id)
                    : onNavigateTab('library', 'campaigns')
                }
                className="glass-panel min-h-[40px] px-3 sm:px-3.5 rounded-full hover:border-[#8B3DFF]/60 active:scale-[0.98] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all"
              >
                <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Resumir</span>
              </button>
              <button
                type="button"
                onClick={onCreateUniverse}
                className="glass-panel min-h-[40px] px-3 sm:px-3.5 rounded-full hover:border-[#8B3DFF]/60 active:scale-[0.98] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all"
              >
                <Lightbulb className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Brainstorm</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('library', 'lore')}
                className="glass-panel min-h-[40px] px-3 sm:px-3.5 rounded-full hover:border-[#8B3DFF]/60 active:scale-[0.98] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all"
              >
                <Compass className="w-3.5 h-3.5 text-[var(--accent-lavender)] shrink-0" />
                <span>Mais</span>
              </button>
            </div>
          </div>

          {/* 4 Cards Altos Glassmórficos (inspirados diretamente na referência desktop) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2">
            {[
              {
                title: activeUniverse ? 'Nova Sessão' : 'Universo Exemplo',
                subtitle: activeUniverse ? 'Retomar narrativa com IA' : 'Começar mundo pronto',
                icon: MessageSquare,
                onClick: activeUniverse ? onCreateConversation : onSeedStarter,
              },
              {
                title: 'Criar Personagem',
                subtitle: 'Fichas, segredos e relações',
                icon: Users,
                onClick: () => onNavigateTab('library', 'characters'),
              },
              {
                title: 'Explorar Lore',
                subtitle: 'Enciclopédia e regras',
                icon: BookOpen,
                onClick: () => onNavigateTab('library', 'lore'),
              },
              {
                title: 'Abrir Campanha',
                subtitle: 'Cronologia e perfil',
                icon: Swords,
                onClick: () => onNavigateTab('library', 'campaigns'),
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  disabled={seeding && !activeUniverse && card.title === 'Universo Exemplo'}
                  onClick={card.onClick}
                  className="glass-panel min-h-[124px] sm:min-h-[164px] p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl hover:border-[#8B3DFF]/60 active:scale-[0.98] text-left flex flex-col justify-between gap-3 sm:gap-4 transition-all hover:-translate-y-0.5 cursor-pointer"
                >
                  <div className="space-y-1">
                    <p className="text-[13px] sm:text-base font-bold font-display text-[var(--text-primary)] leading-snug">
                      {card.title}
                    </p>
                    <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] leading-snug">
                      {card.subtitle}
                    </p>
                  </div>
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[var(--accent-soft)] border border-violet-500/25 flex items-center justify-center text-[var(--accent-lavender)]">
                    <Icon className="w-4 h-4" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Coluna Direita Glassmórfica (Modelo IA + Capacidades + Atividade) */}
        <aside className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-1 gap-3 sm:gap-4">
          {/* Card do Modelo Ativo com Orbe Glass 3D */}
          <button
            type="button"
            onClick={() => onNavigateTab('settings')}
            className="col-span-2 sm:col-span-1 glass-panel rounded-3xl overflow-hidden text-left hover:border-[#8B3DFF]/60 transition-colors cursor-pointer group flex sm:flex-col items-stretch"
          >
            <div className="relative w-28 sm:w-full h-auto sm:h-28 bg-[#0b0718] overflow-hidden shrink-0">
              {!orbError ? (
                <img
                  src={violetGlassOrbImg}
                  alt="Orbe de cristal violeta representando o motor de IA"
                  referrerPolicy="no-referrer"
                  onError={() => setOrbError(true)}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#2d1a5e] via-[#150e2b] to-[#0a0712]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#130e24] via-transparent to-transparent" />
            </div>
            <div className="p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold font-display text-[var(--text-primary)] truncate">
                  {modelCardTitle}
                </p>
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-lavender)] shrink-0" />
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                {modelCardSubtitle}
              </p>
            </div>
          </button>

          {/* Capacidades Ativas (valores reais do universo) */}
          <div className="glass-panel rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold font-display text-[var(--text-primary)]">
                Capacidades
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                className="text-[11px] text-[var(--accent-lavender)] hover:underline cursor-pointer"
              >
                Ajustar
              </button>
            </div>
            <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
              {[
                { label: 'Universo isolado', enabled: Boolean(activeUniverse) },
                { label: 'Autonomia protegida', enabled: settings.autonomy?.forbidSpeech ?? true },
                {
                  label: 'Auditoria de continuidade',
                  enabled: settings.continuityCheckBeforeReply ?? true,
                },
                { label: 'Memória automática', enabled: settings.autoProposeMemories ?? true },
              ].map((cap) => (
                <li key={cap.label} className="flex items-center justify-between gap-2">
                  <span className="truncate">{cap.label}</span>
                  <Check
                    className={`w-3.5 h-3.5 shrink-0 ${
                      cap.enabled ? 'text-[var(--accent-lavender)]' : 'opacity-25'
                    }`}
                  />
                </li>
              ))}
            </ul>
          </div>

          {/* Sua Atividade Real + Sparkline */}
          <div className="glass-panel rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 space-y-2.5 sm:space-y-3">
            <p className="text-xs font-bold font-display text-[var(--text-primary)]">
              Sua Atividade
            </p>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Sessões ativas</span>
                <span className="font-semibold font-mono-tabular">{conversations.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Personagens</span>
                <span className="font-semibold font-mono-tabular">{characters.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Campanhas</span>
                <span className="font-semibold font-mono-tabular">{campaigns.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Ações da IA</span>
                <span className="font-semibold font-mono-tabular">{auditLogs.length}</span>
              </div>
            </div>
            <svg
              viewBox="0 0 220 42"
              className="w-full h-10 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="nyxisSparkFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8B3DFF" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#8B3DFF" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polyline
                fill="none"
                stroke="#B48CFF"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={sparklinePoints}
              />
              <polygon
                fill="url(#nyxisSparkFill)"
                points={`0,42 ${sparklinePoints} 220,42`}
              />
            </svg>
          </div>
        </aside>
      </section>

      {/* === 2. UNIVERSOS & CONVERSAS RECENTES (com Filtro, Ordenação, Grade/Lista e Fixar) === */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 space-y-3">
          <div>
            <p className="text-xs font-medium text-[var(--accent-lavender)]">Seu universo</p>
            <h2 className="text-xl font-bold font-display">Atalhos do Mundo</h2>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="glass-panel w-full p-4 rounded-2xl hover:border-[#8B3DFF]/60 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold font-display">Regras & Autonomia</p>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  Tom da narração, provedores e limites da IA
                </p>
              </div>
              <Sliders className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('library', 'world')}
              className="glass-panel w-full p-4 rounded-2xl hover:border-[#8B3DFF]/60 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold font-display">Locais & Organizações</p>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  Cenários, mapas mentais e facções do mundo ativo
                </p>
              </div>
              <MapPin className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('library', 'documents')}
              className="glass-panel w-full p-4 rounded-2xl hover:border-[#8B3DFF]/60 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold font-display">Lore & Documentos</p>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  Enciclopédia e arquivos de referência
                </p>
              </div>
              <FileText className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
            </button>
          </div>
        </section>

        <section className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:flex-1 sm:min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dashQuery}
                onChange={(e) => setDashQuery(e.target.value)}
                placeholder="Filtrar universos e conversas..."
                className="w-full min-h-[42px] sm:min-h-[38px] pl-8 pr-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm sm:text-xs focus:outline-none focus:border-[#8B3DFF] mobile-input-no-zoom"
              />
            </div>
            <select
              aria-label="Ordenar itens do painel"
              value={dashSort}
              onChange={(e) => setDashSort(e.target.value as 'recent' | 'name')}
              className="min-h-[38px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium"
            >
              <option value="recent">Recentes / Fixados</option>
              <option value="name">Ordem alfabética</option>
            </select>
            <div className="flex items-center p-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <button
                type="button"
                aria-label="Visualizar em grade"
                onClick={() => setViewAndPersist('grid')}
                className={`min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg cursor-pointer ${
                  dashView === 'grid' ? 'bg-[#8B3DFF] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Visualizar em lista"
                onClick={() => setViewAndPersist('list')}
                className={`min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg cursor-pointer ${
                  dashView === 'list' ? 'bg-[#8B3DFF] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className={dashView === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 gap-5' : 'space-y-5'}>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold font-display">Universos Recentes</h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('universes')}
                  className="text-xs font-medium text-[var(--accent-lavender)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Gerenciar</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {displayedUniverses.length === 0 ? (
                <div className="glass-panel p-5 rounded-2xl text-center space-y-2">
                  <p className="text-xs text-[var(--text-secondary)]">
                    {universes.length === 0 ? 'Nenhum universo criado ainda.' : 'Nenhum universo corresponde ao filtro.'}
                  </p>
                  {universes.length === 0 && (
                    <button
                      type="button"
                      onClick={onCreateUniverse}
                      className="min-h-[38px] px-4 rounded-xl bg-[#8B3DFF] text-white text-xs font-medium cursor-pointer"
                    >
                      Criar Universo
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {displayedUniverses.map((u) => {
                    const isSelected = activeUniverse?.id === u.id;
                    const isPinned = pinnedIds.includes(u.id);
                    return (
                      <div
                        key={u.id}
                        className={`w-full p-3 rounded-2xl flex items-center gap-3 transition-colors ${
                          isSelected
                            ? 'glass-nav-active'
                            : 'glass-panel hover:border-[#8B3DFF]/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectUniverse(u.id)}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-[var(--bg-surface-alt)] shrink-0">
                            {u.coverImage ? (
                              <img
                                src={u.coverImage}
                                alt={u.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--accent-lavender)]">
                                <Compass className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold truncate">{u.name}</p>
                            <p className="text-[11px] opacity-80 truncate">
                              {u.genre} · {isSelected ? 'Ativo' : 'Selecionar'}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label={isPinned ? 'Desafixar universo' : 'Fixar universo'}
                          onClick={() => togglePin(u.id)}
                          className={`min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer shrink-0 ${
                            isPinned ? 'text-[#B48CFF]' : 'opacity-60'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold font-display">Conversas Recentes</h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('chat')}
                  className="text-xs font-medium text-[var(--accent-lavender)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Abrir Chat</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {displayedConversations.length === 0 ? (
                <div className="glass-panel p-5 rounded-2xl text-center space-y-2">
                  <p className="text-xs text-[var(--text-secondary)]">
                    {conversations.length > 0 ? 'Nenhuma conversa corresponde ao filtro.' : 'Nenhuma sessão iniciada ainda.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {displayedConversations.map((c) => {
                    const isPinned = pinnedIds.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        className="glass-panel w-full p-3 rounded-2xl hover:border-[#8B3DFF]/50 flex items-center justify-between gap-2 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenConversation(c.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <p className="text-sm font-semibold truncate">{c.title}</p>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                            {c.narrativeMode.replace('_', ' ')} · {c.modelOverride || 'padrão'}
                          </p>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label={isPinned ? 'Desafixar conversa' : 'Fixar conversa'}
                            onClick={() => togglePin(c.id)}
                            className={`min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer ${
                              isPinned ? 'text-[#8B3DFF] dark:text-[#B48CFF]' : 'opacity-60'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-lavender)]" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* === 3. PERSONAGENS, CAMPANHAS & PERSONALIDADE DO MESTRE === */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--accent-lavender)]">Fichas vivas</p>
              <h2 className="text-xl font-bold font-display">Personagens</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('library', 'characters')}
              className="text-xs font-medium text-[var(--accent-lavender)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Ver todos</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {showcaseCharacters.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-3">
              Adicione personagens na Biblioteca para acompanhá-los aqui.
            </p>
          ) : (
            <div className="space-y-2.5">
              {showcaseCharacters.map((ch) => {
                const initial = (ch.displayName || 'P').trim().charAt(0).toUpperCase();
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onNavigateTab('library', 'characters')}
                    className="glass-panel w-full p-3.5 rounded-2xl hover:border-[#8B3DFF]/50 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-[var(--bg-surface-alt)] flex items-center justify-center shrink-0">
                      {ch.avatarUrl ? (
                        <img
                          src={ch.avatarUrl}
                          alt={ch.displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-base font-bold font-display text-[var(--accent-lavender)]">
                          {initial}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold truncate">{ch.displayName}</p>
                      <p className="text-xs text-[var(--text-secondary)] truncate">
                        {ch.identification.occupation || ch.controlType.toUpperCase()}
                        {ch.isFavorite ? ' · Favorito' : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--accent-lavender)]">Mesas em andamento</p>
              <h2 className="text-xl font-bold font-display">Campanhas</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('library', 'campaigns')}
              className="text-xs font-medium text-[var(--accent-lavender)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Cronologia</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {activeCampaigns.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-2">
              Nenhuma campanha ativa no universo selecionado.
            </p>
          ) : (
            <div className="space-y-3">
              {activeCampaigns.map((camp) => {
                const linkedPlayer = playerProfiles.find((p) => p.id === camp.playerProfileId);
                return (
                  <div
                    key={camp.id}
                    className="glass-panel p-5 rounded-2xl space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Swords className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
                        <p className="text-base font-bold font-display truncate">{camp.name}</p>
                      </div>
                      <span className="text-xs text-emerald-500 dark:text-emerald-400 shrink-0">Em andamento</span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{camp.description}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-secondary)] font-mono-tabular">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[var(--accent-lavender)]" />
                          {camp.currentState.fictionalDate} · {camp.currentState.fictionalTime}
                        </span>
                        <span>/</span>
                        <span>{camp.currentState.currentLocation}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenPlayerProfiles(camp)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl border border-violet-500/35 bg-[var(--accent-soft)] hover:bg-[#8B3DFF] hover:text-white text-xs font-medium text-[var(--accent-lavender)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <UserCog className="w-3.5 h-3.5" />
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

          {/* Personalidade do Mestre */}
          <div className="glass-panel p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--accent-lavender)]">
                Personalidade do Mestre
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline cursor-pointer"
              >
                Ajustar estilo
              </button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">Criatividade</span>
                  <span className="font-bold font-mono-tabular text-[var(--accent-lavender)]">
                    {creativityPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-surface-alt)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#B48CFF] transition-all"
                    style={{ width: `${creativityPct}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">Detalhe descritivo</span>
                  <span className="font-bold font-mono-tabular text-[var(--accent-lavender)]">
                    {descriptionPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-surface-alt)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#8B3DFF] transition-all"
                    style={{ width: `${descriptionPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* === 4. CTA FINAL === */}
      <section className="glass-panel p-6 sm:p-10 rounded-3xl text-center flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] flex items-center justify-center">
          <VesperMark className="w-7 h-7" />
        </div>
        <div className="space-y-2 max-w-lg">
          <p className="text-xs font-medium text-[var(--accent-lavender)]">Pronto para jogar</p>
          <h2 className="text-2xl sm:text-3xl font-bold font-display leading-tight">
            Sua próxima sessão começa hoje.
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Crie um universo, convide a IA para narrar e veja a história se formar cena a cena.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 pt-1 w-full sm:w-auto">
          <button
            type="button"
            onClick={activeUniverse ? onCreateConversation : onCreateUniverse}
            className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#8B3DFF] hover:bg-[#7A2CF0] active:scale-[0.98] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{activeUniverse ? 'Iniciar nova sessão' : 'Criar minha campanha'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('library', 'characters')}
            className="min-h-[46px] px-5 py-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-[#8B3DFF]/50 active:scale-[0.98] text-sm font-medium inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>Explorar Biblioteca</span>
          </button>
        </div>
      </section>
    </div>
  );
};
