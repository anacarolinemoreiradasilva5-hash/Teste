import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Clock,
  Compass,
  FileText,
  MapPin,
  MessageSquare,
  Plus,
  Sliders,
  Sparkles,
  Swords,
  UserCog,
  Users,
} from 'lucide-react';
import {
  AuditLog,
  Campaign,
  Character,
  Conversation,
  PlayerProfile,
  Universe,
  UniverseSettingsPayload,
} from '../types/rpg';
import vesperWireframeImg from '../assets/images/vesper_wireframe_topography_1797548236252.jpg';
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
  const [wireframeError, setWireframeError] = useState(false);
  const sceneInputRef = useRef<HTMLInputElement | null>(null);

  const showcaseCharacters = (characters.filter((c) => c.isFavorite).length > 0
    ? characters.filter((c) => c.isFavorite)
    : characters
  ).slice(0, 4);
  const activeCampaigns = campaigns.filter((c) => c.status === 'active');

  const creativityPct = Math.round(((settings.sliders?.creativity ?? 7) / 10) * 100);
  const descriptionPct = Math.round(((settings.sliders?.descriptionLevel ?? 7) / 10) * 100);

  const handleSceneSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10">
      {/* === 1. HERO STAGE: Prompt de Cena + Topografia Wireframe === */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium text-[var(--accent-lavender)]">
                {platformName} · RPG narrativo com IA · {userName}
              </p>
              <button
                type="button"
                onClick={() => onOpenPlayerProfiles()}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-violet-500/40 bg-[var(--accent-soft)] hover:bg-[#8B3DFF] hover:text-white text-xs font-medium text-[var(--accent-lavender)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserCog className="w-3.5 h-3.5" />
                <span>Perfil do Jogador</span>
              </button>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold font-display leading-[1.12] tracking-tight text-[var(--text-primary)]">
              O que a sua mesa vai fazer hoje?
            </h1>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-xl">
              {activeUniverse
                ? `${activeUniverse.name} — ${activeUniverse.description}`
                : 'Crie um universo independente ou carregue o universo de exemplo para começar sua próxima cena.'}
            </p>
          </div>

          {/* Barra interativa de cena */}
          <div className="space-y-3">
            <form
              onSubmit={handleSceneSubmit}
              className="flex items-center gap-2 p-2 pl-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] focus-within:border-[#8B3DFF] transition-colors"
            >
              <input
                ref={sceneInputRef}
                type="text"
                value={sceneDraft}
                onChange={(e) => setSceneDraft(e.target.value)}
                placeholder="Descreva a próxima cena..."
                className="flex-1 min-w-0 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Iniciar cena no chat"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </form>

            {/* Ações rápidas inspiradas no fluxo Vésper */}
            <div className="flex flex-wrap gap-2">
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
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-[#8B3DFF]/60 text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Criar cena
              </button>
              <button
                type="button"
                onClick={() =>
                  conversations[0]
                    ? onOpenConversation(conversations[0].id)
                    : onNavigateTab('library', 'campaigns')
                }
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-[#8B3DFF]/60 text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Resumir
              </button>
              <button
                type="button"
                onClick={onCreateUniverse}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-[#8B3DFF]/60 text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Brainstorm
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('library', 'lore')}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-[#8B3DFF]/60 text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Mais
              </button>
            </div>
          </div>
        </div>

        {/* Showcase visual Topografia Roxa Wireframe + Universo Ativo */}
        <div className="lg:col-span-5 relative rounded-3xl overflow-hidden border border-[var(--border-subtle)] bg-[#110D1D] min-h-[260px] flex flex-col justify-end">
          {!wireframeError ? (
            <img
              src={activeUniverse?.coverImage || vesperWireframeImg}
              alt={activeUniverse ? activeUniverse.name : 'Topografia roxa em wireframe'}
              referrerPolicy="no-referrer"
              onError={() => setWireframeError(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#1A1432] via-[#110D1D] to-[#0A0712]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0712] via-[#0A0712]/65 to-transparent" />

          <div className="relative z-10 p-6 space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#B48CFF]">
                {activeUniverse ? `${activeUniverse.genre} · ${activeUniverse.language}` : 'Universo ativo'}
              </p>
              <h2 className="text-xl font-bold font-display text-[#F1ECFF]">
                {activeUniverse ? activeUniverse.name : 'Seu estúdio de mundos'}
              </h2>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {activeUniverse ? (
                <button
                  type="button"
                  onClick={onCreateConversation}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Nova Conversa</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={onSeedStarter}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{seeding ? 'Preparando...' : 'Carregar Universo Exemplo'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onCreateUniverse}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/15 bg-[#17112B]/85 hover:border-[#B48CFF]/50 text-[#F1ECFF] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Criar Universo</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* === 2. COMO FUNCIONA: Três pilares que a IA lembra + Métricas reais === */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[var(--accent-lavender)]">Como funciona</p>
            <h2 className="text-xl sm:text-2xl font-bold font-display">
              Três pilares que a IA não esquece
            </h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)] font-mono-tabular">
            {conversations.length} sessões · {characters.length} personagens · {campaigns.length} campanhas · {auditLogs.length} registros de IA
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('library', 'lore')}
            className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8B3DFF]/60 text-left space-y-2 transition-colors cursor-pointer"
          >
            <p className="text-lg font-bold font-mono-tabular text-[var(--accent-lavender)]">01</p>
            <h3 className="text-base font-bold font-display text-[var(--text-primary)]">Mundos</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Regras, lugares e lore guardados e lembrados entre as sessões.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('library', 'characters')}
            className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8B3DFF]/60 text-left space-y-2 transition-colors cursor-pointer"
          >
            <p className="text-lg font-bold font-mono-tabular text-[var(--accent-lavender)]">02</p>
            <h3 className="text-base font-bold font-display text-[var(--text-primary)]">Personagens</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Fichas vivas que evoluem conforme a história acontece.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('library', 'campaigns')}
            className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8B3DFF]/60 text-left space-y-2 transition-colors cursor-pointer"
          >
            <p className="text-lg font-bold font-mono-tabular text-[var(--accent-lavender)]">03</p>
            <h3 className="text-base font-bold font-display text-[var(--text-primary)]">Campanhas</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Cada mesa guarda seu resumo, tempo ficcional e perfil de jogador.
            </p>
          </button>
        </div>
      </section>

      {/* === 3. SEU UNIVERSO (Regras / Lugares / Lore) + Universos & Conversas === */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 space-y-3">
          <div>
            <p className="text-xs font-medium text-[var(--accent-lavender)]">Seu universo</p>
            <h2 className="text-xl font-bold font-display">Mundos</h2>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="w-full p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8B3DFF]/60 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold font-display">Regras</p>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  Dados, combate, autonomia e tom da narração
                </p>
              </div>
              <Sliders className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('library', 'world')}
              className="w-full p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8B3DFF]/60 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold font-display">Lugares</p>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  Locais, cenários e facções do mundo ativo
                </p>
              </div>
              <MapPin className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('library', 'documents')}
              className="w-full p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8B3DFF]/60 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold font-display">Lore & Documentos</p>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  Enciclopédia e documentos escritos com a IA
                </p>
              </div>
              <FileText className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
            </button>
          </div>
        </section>

        <section className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* Universos Recentes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold font-display">Universos Recentes</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('universes')}
                className="text-xs font-medium text-[var(--accent-lavender)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Gerenciar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {universes.length === 0 ? (
              <div className="p-5 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
                <p className="text-xs text-[var(--text-secondary)]">Nenhum universo criado ainda.</p>
                <button
                  type="button"
                  onClick={onCreateUniverse}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#8B3DFF] text-white text-xs font-medium cursor-pointer"
                >
                  Criar Primeiro Universo
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {universes.slice(0, 3).map((u) => {
                  const isSelected = activeUniverse?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onSelectUniverse(u.id)}
                      className={`w-full p-3.5 rounded-2xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#8B3DFF] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8B3DFF]/50'
                      }`}
                    >
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-[var(--bg-surface-alt)] shrink-0">
                        {u.coverImage ? (
                          <img
                            src={u.coverImage}
                            alt={u.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[var(--accent-lavender)]">
                            <Compass className="w-5 h-5" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate">{u.name}</p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {u.genre} · {isSelected ? 'Ativo' : 'Selecionar'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Conversas Recentes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold font-display">Conversas Recentes</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('chat')}
                className="text-xs font-medium text-[var(--accent-lavender)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Abrir Chat</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {conversations.length === 0 ? (
              <div className="p-5 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
                <p className="text-xs text-[var(--text-secondary)]">
                  {activeUniverse
                    ? 'Nenhuma sessão iniciada neste universo.'
                    : 'Selecione um universo para ver suas sessões.'}
                </p>
                {activeUniverse && (
                  <button
                    type="button"
                    onClick={onCreateConversation}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#8B3DFF] text-white text-xs font-medium cursor-pointer"
                  >
                    Iniciar Sessão
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {conversations.slice(0, 3).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOpenConversation(c.id)}
                    className="w-full p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8B3DFF]/50 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{c.title}</p>
                      <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                        {c.narrativeMode.replace('_', ' ')} · {c.modelOverride || 'padrão'}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* === 4. FICHAS VIVAS (Personagens) & MESAS EM ANDAMENTO (Campanhas + Personalidade do Mestre) === */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Personagens */}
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
                    className="w-full p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#8B3DFF]/50 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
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

        {/* Campanhas & Personalidade do Mestre */}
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
                    className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Swords className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
                        <p className="text-base font-bold font-display truncate">{camp.name}</p>
                      </div>
                      <span className="text-xs text-emerald-400 shrink-0">Em andamento</span>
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

          {/* Personalidade do Mestre (espelha os sliders reais do universo) */}
          <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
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

      {/* === 5. CALL TO ACTION FINAL === */}
      <section className="p-6 sm:p-10 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-4">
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
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={activeUniverse ? onCreateConversation : onCreateUniverse}
            className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#8B3DFF] hover:bg-[#7A2CF0] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>{activeUniverse ? 'Iniciar nova sessão' : 'Criar minha campanha'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('library', 'characters')}
            className="min-h-[46px] px-5 py-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-[#8B3DFF]/50 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>Explorar Biblioteca</span>
          </button>
        </div>
      </section>
    </div>
  );
};
