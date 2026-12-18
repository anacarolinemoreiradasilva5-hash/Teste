import React, { useState } from 'react';
import { X, Save, Upload } from 'lucide-react';
import {
  Campaign,
  Character,
  ChatThemeConfig,
  Conversation,
  DEFAULT_CHAT_THEME,
  GeminiModelId,
  MessageRoleType,
  MODEL_CATALOG,
  NARRATIVE_MODE_LABELS,
  NarrativeMode,
  SavedChatTheme,
} from '../types/rpg';
import { compressImageToDataUrl } from '../lib/exportImport';

interface ChatThemeDrawerProps {
  conversation: Conversation;
  characters: Character[];
  campaigns: Campaign[];
  savedThemes: SavedChatTheme[];
  onClose: () => void;
  onSaveConversation: (updated: Conversation) => Promise<void>;
  onSaveThemePreset: (name: string, config: ChatThemeConfig) => Promise<void>;
}

const ROLE_LABELS: Record<MessageRoleType, string> = {
  user: 'Mensagens do Usuário',
  narrator: 'Mensagens do Narrador',
  character: 'Mensagens dos Personagens',
  system: 'Mensagens do Sistema',
  observation: 'Mensagens de Observação',
  ooc: 'Fora da Interpretação (OOC)',
};

export const ChatThemeDrawer: React.FC<ChatThemeDrawerProps> = ({
  conversation,
  characters,
  campaigns,
  savedThemes,
  onClose,
  onSaveConversation,
  onSaveThemePreset,
}) => {
  const [draft, setDraft] = useState<Conversation>(conversation);
  const [tab, setTab] = useState<'conversation' | 'interface' | 'roles'>('interface');
  const [presetName, setPresetName] = useState('');
  const [saving, setSaving] = useState(false);

  const theme = draft.themeConfig || DEFAULT_CHAT_THEME;

  const updateTheme = (patch: Partial<ChatThemeConfig>) => {
    setDraft({
      ...draft,
      themeConfig: { ...theme, ...patch },
    });
  };

  const applyModePreset = (mode: 'dark' | 'light' | 'custom') => {
    if (mode === 'light') {
      updateTheme({
        mode: 'light',
        backgroundColor: '#F5F3FA',
        primaryColor: '#7C3AED',
        secondaryColor: '#ECE8F8',
        accentColor: '#6D28D9',
        roleStyles: {
          user: { bg: '#EDE9FE', text: '#2E1065', border: '#8B5CF6', align: 'right' },
          narrator: { bg: '#FFFFFF', text: '#1E1B2E', border: '#DDD6FE', align: 'left' },
          character: { bg: '#FAF8FF', text: '#1E1B2E', border: '#C4B5FD', align: 'left' },
          system: { bg: '#F3F0FF', text: '#5B21B6', border: '#DDD6FE', align: 'center' },
          observation: { bg: '#F8FAFC', text: '#334155', border: '#CBD5E1', align: 'left' },
          ooc: { bg: '#EFF6FF', text: '#1E3A8A', border: '#93C5FD', align: 'center' },
        },
      });
    } else if (mode === 'dark') {
      updateTheme({
        ...DEFAULT_CHAT_THEME,
        mode: 'dark',
      });
    } else {
      updateTheme({ mode: 'custom' });
    }
  };

  const handleBgUpload = async (file: File) => {
    const dataUrl = await compressImageToDataUrl(file, 1080, 0.78);
    updateTheme({ backgroundImage: dataUrl });
  };

  const handleApply = async () => {
    setSaving(true);
    try {
      await onSaveConversation(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const toggleParticipant = (charId: string) => {
    const current = new Set(draft.participantIds ?? []);
    if (current.has(charId)) current.delete(charId);
    else current.add(charId);
    setDraft({ ...draft, participantIds: Array.from(current) });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end">
      <div className="w-full sm:max-w-xl h-full bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] flex flex-col">
        <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold font-display">Personalização da Conversa</h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">{draft.title}</p>
          </div>
          <button
            type="button"
            aria-label="Fechar painel"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas */}
        <div className="px-4 pt-3 flex gap-1 border-b border-[var(--border-subtle)]">
          {[
            { id: 'interface', label: 'Aparência & Tipografia' },
            { id: 'roles', label: 'Balões por Papel' },
            { id: 'conversation', label: 'Regras & Participantes' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`min-h-[40px] px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'border-violet-500 text-violet-400'
                  : 'border-transparent text-[var(--text-secondary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {tab === 'interface' && (
            <>
              <div className="space-y-2">
                <p className="text-xs font-semibold">Modo do Tema</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'dark', label: 'Tema Escuro' },
                    { id: 'light', label: 'Tema Claro' },
                    { id: 'custom', label: 'Personalizado' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => applyModePreset(m.id as 'dark' | 'light' | 'custom')}
                      className={`min-h-[40px] rounded-xl border text-xs font-medium cursor-pointer ${
                        theme.mode === m.id
                          ? 'border-violet-500 bg-violet-500/15 text-violet-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {savedThemes.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold">Predefinições Salvas</p>
                  <div className="flex flex-wrap gap-2">
                    {savedThemes.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => updateTheme(preset.config)}
                        className="min-h-[36px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs hover:border-violet-500 cursor-pointer"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span>Cor Principal</span>
                  <input
                    type="color"
                    value={theme.primaryColor}
                    onChange={(e) => updateTheme({ primaryColor: e.target.value, mode: 'custom' })}
                    className="w-full h-10 rounded-lg cursor-pointer bg-transparent"
                  />
                </label>
                <label className="space-y-1">
                  <span>Cor Secundária</span>
                  <input
                    type="color"
                    value={theme.secondaryColor}
                    onChange={(e) => updateTheme({ secondaryColor: e.target.value, mode: 'custom' })}
                    className="w-full h-10 rounded-lg cursor-pointer bg-transparent"
                  />
                </label>
                <label className="space-y-1">
                  <span>Cor de Destaque</span>
                  <input
                    type="color"
                    value={theme.accentColor}
                    onChange={(e) => updateTheme({ accentColor: e.target.value, mode: 'custom' })}
                    className="w-full h-10 rounded-lg cursor-pointer bg-transparent"
                  />
                </label>
                <label className="space-y-1">
                  <span>Cor do Fundo</span>
                  <input
                    type="color"
                    value={theme.backgroundColor}
                    onChange={(e) => updateTheme({ backgroundColor: e.target.value, mode: 'custom' })}
                    className="w-full h-10 rounded-lg cursor-pointer bg-transparent"
                  />
                </label>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium">Imagem de Fundo Personalizada</span>
                  <label className="text-violet-400 hover:underline inline-flex items-center gap-1 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Enviar imagem</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleBgUpload(f);
                      }}
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={theme.backgroundImage || ''}
                  onChange={(e) => updateTheme({ backgroundImage: e.target.value })}
                  placeholder="URL ou caminho /src/assets/images/..."
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="flex justify-between">
                    <span>Opacidade do Fundo</span>
                    <span className="font-mono-tabular">{theme.backgroundOpacity}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={theme.backgroundOpacity}
                    onChange={(e) => updateTheme({ backgroundOpacity: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between">
                    <span>Transparência dos Balões</span>
                    <span className="font-mono-tabular">{theme.elementTransparency}%</span>
                  </span>
                  <input
                    type="range"
                    min={30}
                    max={100}
                    value={theme.elementTransparency}
                    onChange={(e) => updateTheme({ elementTransparency: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between">
                    <span>Arredondamento dos Balões</span>
                    <span className="font-mono-tabular">{theme.borderRadiusPx}px</span>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={28}
                    value={theme.borderRadiusPx}
                    onChange={(e) => updateTheme({ borderRadiusPx: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between">
                    <span>Espaçamento Entre Mensagens</span>
                    <span className="font-mono-tabular">{theme.messageSpacingPx}px</span>
                  </span>
                  <input
                    type="range"
                    min={4}
                    max={32}
                    value={theme.messageSpacingPx}
                    onChange={(e) => updateTheme({ messageSpacingPx: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between">
                    <span>Tamanho da Fonte</span>
                    <span className="font-mono-tabular">{theme.fontSizePx}px</span>
                  </span>
                  <input
                    type="range"
                    min={12}
                    max={21}
                    value={theme.fontSizePx}
                    onChange={(e) => updateTheme({ fontSizePx: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between">
                    <span>Altura das Linhas</span>
                    <span className="font-mono-tabular">{theme.lineHeight}</span>
                  </span>
                  <input
                    type="range"
                    min={1.2}
                    max={2.1}
                    step={0.05}
                    value={theme.lineHeight}
                    onChange={(e) => updateTheme({ lineHeight: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between">
                    <span>Largura Máxima do Texto</span>
                    <span className="font-mono-tabular">{theme.maxWidthCh}ch</span>
                  </span>
                  <input
                    type="range"
                    min={45}
                    max={95}
                    value={theme.maxWidthCh}
                    onChange={(e) => updateTheme({ maxWidthCh: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </label>
                <label className="space-y-1">
                  <span>Família Tipográfica</span>
                  <select
                    value={theme.fontFamily}
                    onChange={(e) =>
                      updateTheme({ fontFamily: e.target.value as 'sans' | 'serif' | 'mono' })
                    }
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                  >
                    <option value="sans">Sans Moderna (Plus Jakarta)</option>
                    <option value="serif">Literária Clássica (Serif)</option>
                    <option value="mono">Monoespaçada (JetBrains Mono)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span>Formato dos Balões</span>
                  <select
                    value={theme.bubbleShape}
                    onChange={(e) =>
                      updateTheme({
                        bubbleShape: e.target.value as ChatThemeConfig['bubbleShape'],
                      })
                    }
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                  >
                    <option value="rounded">Padrão Arredondado</option>
                    <option value="pill-soft">Suave Orgânico</option>
                    <option value="sharp">Reto Estrutural</option>
                    <option value="editorial">Editorial Sem Caixa Forte</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span>Aparência do Campo de Digitação</span>
                  <select
                    value={theme.inputStyle}
                    onChange={(e) =>
                      updateTheme({ inputStyle: e.target.value as ChatThemeConfig['inputStyle'] })
                    }
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                  >
                    <option value="glass">Vidro Translúcido</option>
                    <option value="solid">Sólido Estruturado</option>
                    <option value="minimal">Minimalista</option>
                  </select>
                </label>
              </div>

              <div className="pt-2 border-t border-[var(--border-subtle)] flex gap-2">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Nome para salvar tema como predefinição..."
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                />
                <button
                  type="button"
                  disabled={!presetName.trim()}
                  onClick={async () => {
                    await onSaveThemePreset(presetName.trim(), theme);
                    setPresetName('');
                  }}
                  className="min-h-[40px] px-3 rounded-xl border border-violet-500/40 text-violet-300 text-xs font-medium disabled:opacity-50 cursor-pointer"
                >
                  Salvar Preset
                </button>
              </div>
            </>
          )}

          {tab === 'roles' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--text-secondary)]">
                Personalize individualmente cor de fundo, texto, borda e alinhamento para cada papel da conversa.
              </p>
              {(Object.keys(ROLE_LABELS) as MessageRoleType[]).map((roleKey) => {
                const style = theme.roleStyles[roleKey] || DEFAULT_CHAT_THEME.roleStyles[roleKey];
                const updateRole = (patch: Partial<typeof style>) => {
                  updateTheme({
                    roleStyles: {
                      ...theme.roleStyles,
                      [roleKey]: { ...style, ...patch },
                    },
                  });
                };
                return (
                  <div
                    key={roleKey}
                    className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2.5"
                  >
                    <p className="text-xs font-semibold">{ROLE_LABELS[roleKey]}</p>
                    <div className="grid grid-cols-4 gap-2 text-[11px]">
                      <label className="space-y-1">
                        <span>Fundo</span>
                        <input
                          type="color"
                          value={style.bg}
                          onChange={(e) => updateRole({ bg: e.target.value })}
                          className="w-full h-8 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Texto</span>
                        <input
                          type="color"
                          value={style.text}
                          onChange={(e) => updateRole({ text: e.target.value })}
                          className="w-full h-8 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Borda</span>
                        <input
                          type="color"
                          value={style.border}
                          onChange={(e) => updateRole({ border: e.target.value })}
                          className="w-full h-8 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Alinhamento</span>
                        <select
                          value={style.align}
                          onChange={(e) =>
                            updateRole({ align: e.target.value as 'left' | 'right' | 'center' })
                          }
                          className="w-full h-8 px-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                        >
                          <option value="left">Esquerda</option>
                          <option value="center">Centro</option>
                          <option value="right">Direita</option>
                        </select>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'conversation' && (
            <div className="space-y-4 text-xs">
              <label className="block space-y-1">
                <span className="font-medium">Nome da Conversa</span>
                <input
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium">Modo Narrativo</span>
                  <select
                    value={draft.narrativeMode}
                    onChange={(e) =>
                      setDraft({ ...draft, narrativeMode: e.target.value as NarrativeMode })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                  >
                    {(Object.keys(NARRATIVE_MODE_LABELS) as NarrativeMode[]).map((m) => (
                      <option key={m} value={m}>
                        {NARRATIVE_MODE_LABELS[m].title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium">Modelo Padrão desta Conversa</span>
                  <select
                    value={draft.modelOverride || 'gemini-4-hydrogen'}
                    onChange={(e) =>
                      setDraft({ ...draft, modelOverride: e.target.value as GeminiModelId })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                  >
                    {MODEL_CATALOG.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium">Campanha Vinculada</span>
                  <select
                    value={draft.campaignId || ''}
                    onChange={(e) => setDraft({ ...draft, campaignId: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                  >
                    <option value="">Sem campanha vinculada</option>
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium">Personagem Principal (Jogador)</span>
                  <select
                    value={draft.leadCharacterId || ''}
                    onChange={(e) => setDraft({ ...draft, leadCharacterId: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                  >
                    <option value="">Nenhum selecionado</option>
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.displayName} ({c.controlType})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="font-medium">Personagens Participantes</span>
                <div className="flex flex-wrap gap-2">
                  {characters.map((c) => {
                    const active = (draft.participantIds ?? []).includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleParticipant(c.id)}
                        className={`min-h-[36px] px-3 rounded-lg border text-xs cursor-pointer ${
                          active
                            ? 'border-violet-500 bg-violet-500/15 text-violet-200'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                        }`}
                      >
                        {c.displayName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="font-medium">Contexto Inicial</span>
                <textarea
                  rows={3}
                  value={draft.initialContext || ''}
                  onChange={(e) => setDraft({ ...draft, initialContext: e.target.value })}
                  className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Regras Específicas da Conversa</span>
                <textarea
                  rows={3}
                  value={draft.specificRules || ''}
                  onChange={(e) => setDraft({ ...draft, specificRules: e.target.value })}
                  className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                />
              </label>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[var(--border-subtle)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] text-xs font-medium cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleApply}
            className="min-h-[44px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Aplicando...' : 'Aplicar na Conversa'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
