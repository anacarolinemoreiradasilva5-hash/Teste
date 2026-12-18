import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Brain,
  CheckCircle2,
  Compass,
  FileText,
  HelpCircle,
  Info,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Swords,
  Users,
  X,
} from 'lucide-react';
import {
  Campaign,
  CampaignEvent,
  Character,
  ChatMessage,
  Conversation,
  LoreEntry,
  Memory,
  Organization,
  Universe,
  UniverseDocument,
  UniverseLocation,
} from '../types/rpg';
import { PWAInstallButton } from './PWAWidgets';

export interface AppToast {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  message: string;
  createdAt: number;
}

/* === Toast Stack === */
export const ToastStack: React.FC<{
  toasts: AppToast[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-[calc(80px+env(safe-area-inset-bottom))] lg:bottom-5 right-3 sm:right-5 z-[65] flex flex-col gap-2 max-w-[calc(100vw-24px)] sm:max-w-sm pointer-events-none">
      {toasts.slice(0, 4).map((t) => {
        const tone =
          t.type === 'success'
            ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-200'
            : t.type === 'warning'
              ? 'border-amber-500/40 text-amber-700 dark:text-amber-200'
              : t.type === 'error'
                ? 'border-rose-500/40 text-rose-700 dark:text-rose-200'
                : 'border-violet-500/40 text-violet-700 dark:text-violet-200';
        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'warning' || t.type === 'error'
              ? AlertTriangle
              : Info;
        return (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto p-3 rounded-2xl border bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-xl flex items-start gap-2.5 text-xs ${tone}`}
          >
            <Icon className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1 leading-relaxed text-[var(--text-primary)]">{t.message}</span>
            <button
              type="button"
              aria-label="Dispensar aviso"
              onClick={() => onDismiss(t.id)}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

/* === Quick Create Modal (+) === */
export type QuickCreateAction =
  | 'universe'
  | 'character'
  | 'campaign'
  | 'conversation'
  | 'document'
  | 'memory';

export const QuickCreateModal: React.FC<{
  open: boolean;
  hasActiveUniverse: boolean;
  onClose: () => void;
  onSelect: (action: QuickCreateAction) => void;
}> = ({ open, hasActiveUniverse, onClose, onSelect }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const items: Array<{
    id: QuickCreateAction;
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    requiresUniverse: boolean;
  }> = [
    {
      id: 'universe',
      label: 'Novo Universo',
      description: 'Criar um mundo independente com regras e memória isoladas',
      icon: Compass,
      requiresUniverse: false,
    },
    {
      id: 'conversation',
      label: 'Nova Conversa',
      description: 'Iniciar uma nova sessão narrativa com a IA',
      icon: MessageSquare,
      requiresUniverse: true,
    },
    {
      id: 'character',
      label: 'Novo Personagem',
      description: 'Adicionar ficha completa de jogador ou NPC',
      icon: Users,
      requiresUniverse: true,
    },
    {
      id: 'campaign',
      label: 'Nova Campanha',
      description: 'Criar mesa com estado atual, data ficcional e perfil de jogador',
      icon: Swords,
      requiresUniverse: true,
    },
    {
      id: 'document',
      label: 'Novo Documento',
      description: 'Registrar texto, regra oficial ou arquivo de referência',
      icon: FileText,
      requiresUniverse: true,
    },
    {
      id: 'memory',
      label: 'Nova Memória',
      description: 'Salvar um fato canônico permanente para continuidade',
      icon: Brain,
      requiresUniverse: true,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] p-5 sm:p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-[var(--border-subtle)] mx-auto sm:hidden" />
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold font-display">Criação Rápida</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Escolha o que deseja adicionar ao seu estúdio narrativo.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar criação rápida"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {items.map((item) => {
            const Icon = item.icon;
            const disabled = item.requiresUniverse && !hasActiveUniverse;
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  onSelect(item.id);
                  onClose();
                }}
                className="min-h-[68px] p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-[#8B3DFF]/60 disabled:opacity-45 disabled:cursor-not-allowed text-left flex items-start gap-3 transition-colors cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-[#8B3DFF]/15 text-[var(--accent-lavender)] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{item.label}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
                    {disabled ? 'Crie ou selecione um universo primeiro' : item.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* === Global Search Modal (Ctrl+K) === */
interface GlobalSearchModalProps {
  open: boolean;
  activeUniverse: Universe | null;
  universes: Universe[];
  characters: Character[];
  campaigns: Campaign[];
  conversations: Conversation[];
  messages: ChatMessage[];
  loreEntries: LoreEntry[];
  documents: UniverseDocument[];
  memories: Memory[];
  locations: UniverseLocation[];
  organizations: Organization[];
  events: CampaignEvent[];
  onClose: () => void;
  onSelectUniverse: (id: string) => void;
  onNavigate: (target: 'chat' | 'library' | 'universes', subTab?: string, convId?: string) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  activeUniverse,
  universes,
  characters,
  campaigns,
  conversations,
  messages,
  loreEntries,
  documents,
  memories,
  locations,
  organizations,
  events,
  onClose,
  onSelectUniverse,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: Array<{
      id: string;
      cat: string;
      typeLabel: string;
      title: string;
      snippet: string;
      action: () => void;
    }> = [];

    const match = (s: string) => !q || s.toLowerCase().includes(q);

    universes.forEach((u) => {
      if (match(`${u.name} ${u.genre} ${u.description}`)) {
        out.push({
          id: `univ-${u.id}`,
          cat: 'universes',
          typeLabel: 'Universo',
          title: u.name,
          snippet: `${u.genre} · ${u.description}`,
          action: () => {
            onSelectUniverse(u.id);
            onNavigate('universes');
          },
        });
      }
    });

    if (activeUniverse) {
      characters.forEach((c) => {
        if (match(`${c.name} ${c.displayName} ${c.identification.occupation || ''} ${c.history.biography || ''}`)) {
          out.push({
            id: `char-${c.id}`,
            cat: 'characters',
            typeLabel: 'Personagem',
            title: c.displayName || c.name,
            snippet: c.identification.occupation || c.history.biography || '',
            action: () => onNavigate('library', 'characters'),
          });
        }
      });

      campaigns.forEach((camp) => {
        if (match(`${camp.name} ${camp.description}`)) {
          out.push({
            id: `camp-${camp.id}`,
            cat: 'campaigns',
            typeLabel: 'Campanha',
            title: camp.name,
            snippet: camp.description,
            action: () => onNavigate('library', 'campaigns'),
          });
        }
      });

      conversations.forEach((conv) => {
        if (match(`${conv.title} ${conv.sessionSummary || ''}`)) {
          out.push({
            id: `conv-${conv.id}`,
            cat: 'chat',
            typeLabel: 'Conversa',
            title: conv.title,
            snippet: conv.sessionSummary || 'Sessão narrativa',
            action: () => onNavigate('chat', undefined, conv.id),
          });
        }
      });

      if (q.length >= 2) {
        messages.forEach((m) => {
          if (match(`${m.speakerName} ${m.content}`)) {
            out.push({
              id: `msg-${m.id}`,
              cat: 'chat',
              typeLabel: 'Mensagem',
              title: `${m.speakerName} · turno #${m.sequence}`,
              snippet: m.content,
              action: () => onNavigate('chat', undefined, m.conversationId),
            });
          }
        });
      }

      memories.forEach((m) => {
        if (match(`${m.title} ${m.content}`)) {
          out.push({
            id: `mem-${m.id}`,
            cat: 'memories',
            typeLabel: 'Memória',
            title: m.title,
            snippet: m.content,
            action: () => onNavigate('library', 'memories'),
          });
        }
      });

      loreEntries.forEach((l) => {
        if (match(`${l.title} ${l.category} ${l.summary} ${l.content}`)) {
          out.push({
            id: `lore-${l.id}`,
            cat: 'lore',
            typeLabel: 'Enciclopédia',
            title: l.title,
            snippet: l.summary || l.content,
            action: () => onNavigate('library', 'lore'),
          });
        }
      });

      documents.forEach((d) => {
        if (match(`${d.title} ${d.extractedContent}`)) {
          out.push({
            id: `doc-${d.id}`,
            cat: 'documents',
            typeLabel: 'Documento',
            title: d.title,
            snippet: d.extractedContent || d.folder,
            action: () => onNavigate('library', 'documents'),
          });
        }
      });

      locations.forEach((loc) => {
        if (match(`${loc.name} ${loc.kind} ${loc.description}`)) {
          out.push({
            id: `loc-${loc.id}`,
            cat: 'world',
            typeLabel: 'Local',
            title: loc.name,
            snippet: loc.description,
            action: () => onNavigate('library', 'world'),
          });
        }
      });

      organizations.forEach((org) => {
        if (match(`${org.name} ${org.kind} ${org.description}`)) {
          out.push({
            id: `org-${org.id}`,
            cat: 'world',
            typeLabel: 'Organização',
            title: org.name,
            snippet: org.description,
            action: () => onNavigate('library', 'world'),
          });
        }
      });

      events.forEach((evt) => {
        if (match(`${evt.title} ${evt.description}`)) {
          out.push({
            id: `evt-${evt.id}`,
            cat: 'campaigns',
            typeLabel: 'Evento',
            title: evt.title,
            snippet: evt.description,
            action: () => onNavigate('library', 'campaigns'),
          });
        }
      });
    }

    return out
      .filter((item) => category === 'all' || item.cat === category)
      .slice(0, 40);
  }, [
    query,
    category,
    universes,
    activeUniverse,
    characters,
    campaigns,
    conversations,
    messages,
    memories,
    loreEntries,
    documents,
    locations,
    organizations,
    events,
    onSelectUniverse,
    onNavigate,
  ]);

  if (!open) return null;

  const filterTabs = [
    { id: 'all', label: 'Tudo' },
    { id: 'universes', label: 'Universos' },
    { id: 'characters', label: 'Personagens' },
    { id: 'campaigns', label: 'Campanhas' },
    { id: 'chat', label: 'Conversas' },
    { id: 'memories', label: 'Memórias' },
    { id: 'lore', label: 'Enciclopédia' },
    { id: 'documents', label: 'Documentos' },
    { id: 'world', label: 'Mundo' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] sm:max-h-[82vh] flex flex-col rounded-b-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-3 sm:p-4 border-b border-[var(--border-subtle)] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              activeUniverse
                ? `Pesquisar em ${activeUniverse.name} e nos seus universos...`
                : 'Pesquisar universos...'
            }
            className="flex-1 min-w-0 min-h-[42px] bg-transparent text-base sm:text-sm focus:outline-none placeholder:text-[var(--text-secondary)] mobile-input-no-zoom"
          />
          <button
            type="button"
            aria-label="Fechar pesquisa global"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 sm:px-4 py-2 border-b border-[var(--border-subtle)] flex items-center gap-1 overflow-x-auto no-scrollbar">
          {filterTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                category === t.id
                  ? 'bg-[#8B3DFF] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-1.5">
          {results.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] text-center py-8">
              Nenhum resultado encontrado para "{query}".
            </p>
          ) : (
            results.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  r.action();
                  onClose();
                }}
                className="w-full p-3 rounded-xl border border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface-alt)] text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-[11px] text-[var(--accent-lavender)] font-medium">
                  <span>{r.typeLabel}</span>
                </div>
                <p className="text-sm font-semibold truncate">{r.title}</p>
                {r.snippet && (
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-1 mt-0.5">
                    {r.snippet}
                  </p>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* === Notifications Panel === */
export const NotificationsModal: React.FC<{
  open: boolean;
  pendingMemories: Memory[];
  conflictMemories: Memory[];
  recentToasts: AppToast[];
  onClose: () => void;
  onOpenMemories: () => void;
  onClearToasts: () => void;
}> = ({
  open,
  pendingMemories,
  conflictMemories,
  recentToasts,
  onClose,
  onOpenMemories,
  onClearToasts,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const hasAlerts =
    pendingMemories.length > 0 || conflictMemories.length > 0 || recentToasts.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[82vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[var(--accent-lavender)]" />
            <h2 className="text-base font-bold font-display">Notificações & Pendências</h2>
          </div>
          <button
            type="button"
            aria-label="Fechar notificações"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {!hasAlerts && (
            <p className="text-center text-[var(--text-secondary)] py-8">
              Tudo em dia. Nenhuma memória pendente ou conflito detectado no universo ativo.
            </p>
          )}

          {conflictMemories.length > 0 && (
            <div className="space-y-2">
              <p className="font-semibold text-rose-500 dark:text-rose-300">
                Conflitos de continuidade ({conflictMemories.length})
              </p>
              {conflictMemories.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onOpenMemories();
                    onClose();
                  }}
                  className="w-full p-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-left space-y-0.5 cursor-pointer"
                >
                  <p className="font-semibold">{m.title}</p>
                  <p className="text-[var(--text-secondary)] line-clamp-2">{m.content}</p>
                </button>
              ))}
            </div>
          )}

          {pendingMemories.length > 0 && (
            <div className="space-y-2">
              <p className="font-semibold text-amber-600 dark:text-amber-300">
                Memórias aguardando aprovação ({pendingMemories.length})
              </p>
              {pendingMemories.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onOpenMemories();
                    onClose();
                  }}
                  className="w-full p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-left space-y-0.5 cursor-pointer"
                >
                  <p className="font-semibold">{m.title}</p>
                  <p className="text-[var(--text-secondary)] line-clamp-2">{m.content}</p>
                </button>
              ))}
            </div>
          )}

          {recentToasts.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-[var(--text-secondary)]">Atividade recente</p>
                <button
                  type="button"
                  onClick={onClearToasts}
                  className="text-[11px] text-[var(--accent-lavender)] hover:underline cursor-pointer"
                >
                  Limpar
                </button>
              </div>
              {recentToasts.map((t) => (
                <div
                  key={t.id}
                  className="p-2.5 rounded-xl bg-[var(--bg-surface-alt)] text-[var(--text-primary)]"
                >
                  {t.message}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* === Help Center Modal === */
export const HelpCenterModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const sections = [
    {
      title: 'Isolamento total de universos',
      text: 'Cada universo possui personagens, campanhas, documentos, enciclopédia, conversas e memórias separados. A IA nunca mistura informações entre mundos diferentes.',
    },
    {
      title: 'Autonomia do personagem do jogador',
      text: 'Por padrão, a IA está bloqueada de inventar falas, pensamentos, sentimentos ou decisões do seu personagem. Ajuste cada regra em Configurações > Motor & Regras da IA.',
    },
    {
      title: 'Ramificações narrativas (Branches)',
      text: 'No chat, clique no ícone de ramificação em qualquer mensagem para explorar um caminho alternativo preservando intacta a história original.',
    },
    {
      title: 'Múltiplos provedores de IA',
      text: 'Alterne entre Gemini API, OpenRouter, Groq ou outro endpoint HTTPS compatível em Configurações. As chaves permanecem seguras no servidor (Settings > Secrets).',
    },
    {
      title: 'Atalhos úteis',
      text: 'Pressione Ctrl+K (ou Cmd+K) em qualquer tela para abrir a Pesquisa Global. No chat, Enter envia a mensagem e Shift+Enter quebra linha.',
    },
    {
      title: 'Backups e exportação',
      text: 'Exporte universos, fichas, enciclopédia ou conversas em JSON, Markdown, TXT, PDF ou DOCX, e salve snapshots em nuvem em Configurações > Exportar & Backups.',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[var(--accent-lavender)]" />
            <h2 className="text-base font-bold font-display">Central de Ajuda</h2>
          </div>
          <button
            type="button"
            aria-label="Fechar central de ajuda"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {sections.map((s) => (
            <div
              key={s.title}
              className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] space-y-1"
            >
              <h3 className="text-sm font-bold font-display">{s.title}</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{s.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* === Mobile More Sheet === */
export const MobileMoreSheet: React.FC<{
  open: boolean;
  isDark: boolean;
  unreadCount: number;
  universes?: Universe[];
  activeUniverseId?: string;
  onSelectUniverse?: (id: string) => void;
  onClose: () => void;
  onNavigateCharacters: () => void;
  onNavigateCampaigns: () => void;
  onNavigateSettings: () => void;
  onOpenSearch: () => void;
  onOpenQuickCreate: () => void;
  onOpenNotifications: () => void;
  onToggleTheme: () => void;
  onOpenHelp: () => void;
}> = ({
  open,
  isDark,
  unreadCount,
  universes = [],
  activeUniverseId = '',
  onSelectUniverse,
  onClose,
  onNavigateCharacters,
  onNavigateCampaigns,
  onNavigateSettings,
  onOpenSearch,
  onOpenQuickCreate,
  onOpenNotifications,
  onToggleTheme,
  onOpenHelp,
}) => {
  if (!open) return null;

  const actions = [
    { label: 'Personagens', icon: Users, onClick: onNavigateCharacters },
    { label: 'Campanhas', icon: Swords, onClick: onNavigateCampaigns },
    { label: 'Configurações', icon: Settings, onClick: onNavigateSettings },
    { label: 'Pesquisa Global', icon: Search, onClick: onOpenSearch },
    { label: 'Criação Rápida', icon: Plus, onClick: onOpenQuickCreate },
    {
      label: unreadCount > 0 ? `Notificações (${unreadCount})` : 'Notificações',
      icon: Bell,
      onClick: onOpenNotifications,
    },
    { label: isDark ? 'Tema Claro' : 'Tema Escuro', icon: isDark ? Sun : Moon, onClick: onToggleTheme },
    { label: 'Central de Ajuda', icon: BookOpen, onClick: onOpenHelp },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="lg:hidden fixed inset-0 z-[55] bg-black/65 backdrop-blur-sm flex items-end"
      onClick={onClose}
    >
      <div
        className="w-full rounded-t-3xl border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-[var(--border-subtle)] mx-auto" />
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold font-display">Menu & Ferramentas</h2>
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {universes.length > 0 && onSelectUniverse && (
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-[var(--text-secondary)] block">
              Universo Ativo (Isolado)
            </label>
            <select
              aria-label="Selecionar universo ativo no menu"
              value={activeUniverseId}
              onChange={(e) => {
                onSelectUniverse(e.target.value);
                onClose();
              }}
              className="w-full min-h-[44px] px-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm font-medium text-[var(--text-primary)] mobile-input-no-zoom"
            >
              {universes.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <PWAInstallButton variant="tile" onInstalled={onClose} />
          {actions.map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.label}
                type="button"
                onClick={() => {
                  onClose();
                  a.onClick();
                }}
                className="min-h-[52px] px-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-[#8B3DFF]/60 flex items-center gap-2.5 text-left text-xs font-medium cursor-pointer"
              >
                <Icon className="w-4 h-4 text-[var(--accent-lavender)] shrink-0" />
                <span className="truncate">{a.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
