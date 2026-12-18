import React, { useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  Bookmark,
  BookOpen,
  Brain,
  Check,
  Database,
  Download,
  LogOut,
  Moon,
  Save,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import {
  AI_PROVIDER_CATALOG,
  AIPersonalitySliders,
  AIProviderId,
  AuditLog,
  BackupSnapshot,
  Campaign,
  CampaignEvent,
  Character,
  CharacterKnowledge,
  CharacterRelationship,
  ChatMessage,
  Conversation,
  DEFAULT_UNIVERSE_SETTINGS,
  GeminiModelId,
  InstructionHierarchyConfig,
  LoreEntry,
  Memory,
  MODEL_CATALOG,
  NARRATIVE_MODE_LABELS,
  NarrativeMode,
  Organization,
  PlayerAutonomyRules,
  PlayerProfile,
  SavedAIProfile,
  Timeline,
  Universe,
  UniverseDocument,
  UniverseLocation,
  UniverseSettingsPayload,
  UserProfile,
} from '../types/rpg';
import { ContinuityAuditResult, runContinuityAudit } from '../lib/geminiClient';
import { buildHierarchicalSystemInstruction } from '../lib/contextBuilder';
import { makeId } from '../lib/firestoreService';
import { exportContent, ExportFormat } from '../lib/exportImport';
import { PWAInstallButton } from './PWAWidgets';

interface AISettingsAndToolsViewProps {
  uid: string;
  userProfile: UserProfile;
  universe: Universe | null;
  initialSubTab?: 'ai' | 'audit' | 'search' | 'export' | 'general';
  settings: UniverseSettingsPayload;
  characters: Character[];
  relationships: CharacterRelationship[];
  knowledge: CharacterKnowledge[];
  locations: UniverseLocation[];
  organizations: Organization[];
  loreEntries: LoreEntry[];
  documents: UniverseDocument[];
  memories: Memory[];
  campaigns: Campaign[];
  events: CampaignEvent[];
  timelines: Timeline[];
  conversations: Conversation[];
  activeMessages: ChatMessage[];
  aiProfiles: SavedAIProfile[];
  playerProfiles?: PlayerProfile[];
  auditLogs: AuditLog[];
  backups: BackupSnapshot[];
  onSaveSettings: (payload: UniverseSettingsPayload) => Promise<void>;
  onSaveAIProfile: (profile: SavedAIProfile) => Promise<void>;
  onOpenPlayerProfiles?: () => void;
  onOpenCampaignBook?: (campaignId?: string) => void;
  onUpdateUserProfile: (
    patch: Partial<Pick<UserProfile, 'displayName' | 'platformName' | 'globalTheme' | 'defaultModel'>>
  ) => Promise<void>;
  onCreateBackup: (label: string) => Promise<void>;
  onRestoreBackup: (snapshotJson: string) => Promise<void>;
  onImportUniverseJson: (file: File) => Promise<void>;
  onRecordAudit: (action: string, model: string, summary: string, estimatedTokens: number) => Promise<void>;
  onNavigateToEntity: (target: 'chat' | 'library', subTab?: string, convId?: string) => void;
  onSignOut: () => Promise<void>;
}

const SLIDER_FIELDS: Array<{ key: keyof AIPersonalitySliders; label: string }> = [
  { key: 'formality', label: 'Formalidade' },
  { key: 'vocabulary', label: 'Riqueza de Vocabulário' },
  { key: 'textualComplexity', label: 'Complexidade Textual' },
  { key: 'pacing', label: 'Ritmo Narrativo' },
  { key: 'descriptionLevel', label: 'Nível Descritivo' },
  { key: 'dramaticIntensity', label: 'Intensidade Dramática' },
  { key: 'dialogueFrequency', label: 'Frequência de Diálogos' },
  { key: 'environmentFrequency', label: 'Foco Ambiental' },
  { key: 'metaphorUsage', label: 'Uso de Metáforas' },
  { key: 'figurativeLanguage', label: 'Linguagem Figurada' },
  { key: 'realism', label: 'Realismo e Coerência' },
  { key: 'creativity', label: 'Criatividade' },
  { key: 'unpredictability', label: 'Imprevisibilidade' },
  { key: 'emotionalIntensity', label: 'Intensidade Emocional' },
];

const AUTONOMY_FIELDS: Array<{ key: keyof PlayerAutonomyRules; label: string }> = [
  { key: 'forbidSpeech', label: 'Proibido gerar falas do personagem do usuário' },
  { key: 'forbidThoughts', label: 'Proibido gerar pensamentos do personagem do usuário' },
  { key: 'forbidFeelings', label: 'Proibido atribuir sentimentos não declarados' },
  { key: 'forbidIntentions', label: 'Proibido assumir intenções internas do jogador' },
  { key: 'forbidDecisions', label: 'Proibido tomar decisões pelo jogador' },
  { key: 'forbidVoluntaryReactions', label: 'Proibido inventar reações voluntárias' },
  { key: 'forbidVoluntaryMovements', label: 'Proibido descrever movimentos voluntários não informados' },
  { key: 'forbidUnauthorizedActions', label: 'Proibido executar ações sem comando explícito' },
  { key: 'requireOpenEndingForPlayer', label: 'Encerrar cena em ponto aberto para resposta do jogador' },
];

const INSTRUCTION_FIELDS: Array<{ key: keyof InstructionHierarchyConfig; label: string }> = [
  { key: 'platformDirectives', label: '1. Diretivas Fundamentais da Plataforma' },
  { key: 'narrativeRules', label: '2. Regras de Narração e Mundo' },
  { key: 'interpretationRules', label: '3. Regras de Interpretação de Personagens' },
  { key: 'aiLimitations', label: '4. Limitações Rígidas da IA' },
  { key: 'forbiddenInfo', label: '5. Informações Proibidas / Bloqueadas' },
  { key: 'continuityRules', label: '6. Regras de Continuidade e Física' },
  { key: 'characterKnowledgeRules', label: '7. Regras de Conhecimento Individual' },
  { key: 'styleInstructions', label: '8. Estilo de Escrita Preferido' },
  { key: 'mandatoryFormatting', label: '9. Formatação Obrigatória' },
  { key: 'desiredBehaviors', label: '10. Comportamentos Desejados' },
  { key: 'forbiddenBehaviors', label: '11. Comportamentos Proibidos' },
];

export const AISettingsAndToolsView: React.FC<AISettingsAndToolsViewProps> = ({
  uid,
  userProfile,
  universe,
  initialSubTab = 'ai',
  settings,
  characters,
  relationships,
  knowledge,
  locations,
  organizations,
  loreEntries,
  documents,
  memories,
  campaigns,
  events,
  timelines,
  conversations,
  activeMessages,
  aiProfiles,
  playerProfiles = [],
  auditLogs,
  backups,
  onSaveSettings,
  onSaveAIProfile,
  onOpenPlayerProfiles,
  onOpenCampaignBook,
  onUpdateUserProfile,
  onCreateBackup,
  onRestoreBackup,
  onImportUniverseJson,
  onRecordAudit,
  onNavigateToEntity,
  onSignOut,
}) => {
  const [subTab, setSubTab] = useState<'ai' | 'audit' | 'search' | 'export' | 'general'>(initialSubTab);
  const [draft, setDraft] = useState<UniverseSettingsPayload>(settings);
  const [profileName, setProfileName] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [testingProviders, setTestingProviders] = useState(false);
  const [providerStatus, setProviderStatus] = useState<Record<string, boolean> | null>(null);

  const handleTestProviders = async () => {
    setTestingProviders(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error(`Falha ao consultar servidor (HTTP ${res.status})`);
      const data = await res.json();
      if (data?.providers && typeof data.providers === 'object') {
        setProviderStatus(data.providers as Record<string, boolean>);
      }
      const activeList = Object.entries(data?.providers || {})
        .filter(([, ok]) => Boolean(ok))
        .map(([name]) => name);
      setStatusMsg(
        activeList.length > 0
          ? `Conexão verificada. Provedores ativos no servidor: ${activeList.join(', ')}.`
          : 'Servidor respondeu, mas nenhuma chave de API foi detectada.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setTestingProviders(false);
    }
  };

  // Auditoria
  const [auditing, setAuditing] = useState(false);
  const [auditReport, setAuditReport] = useState<ContinuityAuditResult | null>(null);

  // Pesquisa global
  const [globalQuery, setGlobalQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Exportação e Backup
  const [exportScope, setExportScope] = useState<
    'universe' | 'characters' | 'lore' | 'memories' | 'campaigns' | 'ai_settings'
  >('universe');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('json');
  const [backupLabel, setBackupLabel] = useState('');

  // Configurações gerais & perfil do jogador
  const [platformNameDraft, setPlatformNameDraft] = useState(userProfile.platformName);
  const [displayNameDraft, setDisplayNameDraft] = useState(userProfile.displayName);

  // Preferências visuais locais (densidade, fonte e animações)
  const [uiDensity, setUiDensity] = useState<'compact' | 'normal' | 'spacious'>(() => {
    try {
      const v = localStorage.getItem('nyxis_ui_density');
      return v === 'compact' || v === 'spacious' ? v : 'normal';
    } catch {
      return 'normal';
    }
  });
  const [uiFontScale, setUiFontScale] = useState<'normal' | 'large'>(() => {
    try {
      return localStorage.getItem('nyxis_ui_font_scale') === 'large' ? 'large' : 'normal';
    } catch {
      return 'normal';
    }
  });
  const [uiSerif, setUiSerif] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nyxis_ui_serif') === '1';
    } catch {
      return false;
    }
  });
  const [reduceMotion, setReduceMotion] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nyxis_reduce_motion') === '1';
    } catch {
      return false;
    }
  });

  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('ui-density-compact', uiDensity === 'compact');
    root.classList.toggle('ui-density-spacious', uiDensity === 'spacious');
    root.classList.toggle('ui-font-large', uiFontScale === 'large');
    root.classList.toggle('ui-font-serif', uiSerif);
    root.classList.toggle('reduce-motion', reduceMotion);
    try {
      localStorage.setItem('nyxis_ui_density', uiDensity);
      localStorage.setItem('nyxis_ui_font_scale', uiFontScale);
      localStorage.setItem('nyxis_ui_serif', uiSerif ? '1' : '0');
      localStorage.setItem('nyxis_reduce_motion', reduceMotion ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [uiDensity, uiFontScale, uiSerif, reduceMotion]);

  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  React.useEffect(() => {
    setDraft({ ...DEFAULT_UNIVERSE_SETTINGS, ...settings });
  }, [settings]);

  React.useEffect(() => {
    setPlatformNameDraft(userProfile.platformName);
    setDisplayNameDraft(userProfile.displayName);
  }, [userProfile.platformName, userProfile.displayName]);

  const handleSaveSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!universe) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveSettings(draft);
      setStatusMsg('Configurações avançadas da IA salvas para este universo.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfilePreset = async () => {
    if (!profileName.trim()) return;
    await onSaveAIProfile({
      id: makeId('prof'),
      ownerId: uid,
      name: profileName.trim().slice(0, 80),
      model: draft.defaultModel,
      narrativeMode: draft.defaultNarrativeMode,
      config: draft,
    });
    setProfileName('');
    setStatusMsg('Perfil de comportamento da IA salvo na sua biblioteca global.');
  };

  const handleRunFullAudit = async () => {
    if (!universe || auditing) return;
    setAuditing(true);
    setErrorMsg(null);
    try {
      const dummyConv: Conversation = conversations[0] || {
        id: 'audit',
        ownerId: uid,
        universeId: universe.id,
        title: 'Auditoria Geral',
        narrativeMode: draft.defaultNarrativeMode,
        activeBranchId: 'main',
        themeConfig: {} as Conversation['themeConfig'],
        aiConfig: draft,
      };
      const context = buildHierarchicalSystemInstruction(
        {
          universe,
          settings: draft,
          conversation: dummyConv,
          campaign: campaigns[0],
          characters,
          relationships,
          knowledge,
          locations,
          organizations,
          loreEntries,
          documents,
          memories,
          recentEvents: events,
        },
        'auditoria completa do universo'
      );
      const res = await runContinuityAudit({
        context,
        prompt:
          'Realize uma auditoria rigorosa de continuidade entre ficha dos personagens, conhecimento individual, memórias, documentos oficiais, cronologia e estado atual das campanhas. Liste incoerências, conflitos ou lacunas.',
      });
      setAuditReport(res.result);
      await onRecordAudit('Auditoria Completa do Universo', res.model, res.result.summary, 900);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setAuditing(false);
    }
  };

  // Pesquisa global estritamente isolada no universo ativo
  const searchResults = useMemo(() => {
    if (!universe || !globalQuery.trim()) return [];
    const q = globalQuery.toLowerCase();
    const results: Array<{
      id: string;
      type: string;
      categoryKey: string;
      title: string;
      snippet: string;
      target: 'chat' | 'library';
      subTab?: string;
      convId?: string;
    }> = [];

    characters.forEach((c) => {
      const hay = `${c.name} ${c.displayName} ${c.identification.occupation || ''} ${c.history.biography || ''}`.toLowerCase();
      if (hay.includes(q)) {
        results.push({
          id: c.id,
          type: 'Personagem',
          categoryKey: 'characters',
          title: c.name,
          snippet: c.identification.occupation || c.history.biography || c.displayName,
          target: 'library',
          subTab: 'characters',
        });
      }
    });

    loreEntries.forEach((l) => {
      if (`${l.title} ${l.category} ${l.summary} ${l.content}`.toLowerCase().includes(q)) {
        results.push({
          id: l.id,
          type: 'Enciclopédia',
          categoryKey: 'lore',
          title: l.title,
          snippet: l.summary || l.content,
          target: 'library',
          subTab: 'lore',
        });
      }
    });

    memories.forEach((m) => {
      if (`${m.title} ${m.content} ${m.locationName || ''}`.toLowerCase().includes(q)) {
        results.push({
          id: m.id,
          type: 'Memória IA',
          categoryKey: 'memories',
          title: m.title,
          snippet: m.content,
          target: 'library',
          subTab: 'memories',
        });
      }
    });

    documents.forEach((d) => {
      if (`${d.title} ${d.folder} ${d.extractedContent}`.toLowerCase().includes(q)) {
        results.push({
          id: d.id,
          type: 'Documento',
          categoryKey: 'documents',
          title: d.title,
          snippet: d.extractedContent,
          target: 'library',
          subTab: 'documents',
        });
      }
    });

    locations.forEach((loc) => {
      if (`${loc.name} ${loc.kind} ${loc.description}`.toLowerCase().includes(q)) {
        results.push({
          id: loc.id,
          type: 'Local',
          categoryKey: 'world',
          title: loc.name,
          snippet: loc.description,
          target: 'library',
          subTab: 'world',
        });
      }
    });

    organizations.forEach((org) => {
      if (`${org.name} ${org.kind} ${org.description}`.toLowerCase().includes(q)) {
        results.push({
          id: org.id,
          type: 'Organização',
          categoryKey: 'world',
          title: org.name,
          snippet: org.description,
          target: 'library',
          subTab: 'world',
        });
      }
    });

    campaigns.forEach((camp) => {
      if (`${camp.name} ${camp.description}`.toLowerCase().includes(q)) {
        results.push({
          id: camp.id,
          type: 'Campanha',
          categoryKey: 'campaigns',
          title: camp.name,
          snippet: camp.description,
          target: 'library',
          subTab: 'campaigns',
        });
      }
    });

    events.forEach((evt) => {
      if (`${evt.title} ${evt.description} ${evt.locationName || ''}`.toLowerCase().includes(q)) {
        results.push({
          id: evt.id,
          type: 'Evento',
          categoryKey: 'campaigns',
          title: evt.title,
          snippet: evt.description,
          target: 'library',
          subTab: 'campaigns',
        });
      }
    });

    conversations.forEach((conv) => {
      if (`${conv.title} ${conv.sessionSummary || ''}`.toLowerCase().includes(q)) {
        results.push({
          id: conv.id,
          type: 'Conversa',
          categoryKey: 'chat',
          title: conv.title,
          snippet: conv.sessionSummary || conv.initialContext || 'Sessão narrativa',
          target: 'chat',
          convId: conv.id,
        });
      }
    });

    activeMessages.forEach((msg) => {
      if (`${msg.speakerName} ${msg.content}`.toLowerCase().includes(q)) {
        results.push({
          id: msg.id,
          type: 'Mensagem',
          categoryKey: 'chat',
          title: `${msg.speakerName} (#${msg.sequence})`,
          snippet: msg.content,
          target: 'chat',
          convId: msg.conversationId,
        });
      }
    });

    return results.filter((r) => categoryFilter === 'all' || r.categoryKey === categoryFilter);
  }, [
    universe,
    globalQuery,
    categoryFilter,
    characters,
    loreEntries,
    memories,
    documents,
    locations,
    organizations,
    campaigns,
    events,
    conversations,
    activeMessages,
  ]);

  const handleExport = async () => {
    if (!universe) return;
    let payload: unknown = {};
    let md = '';
    let title = universe.name;

    if (exportScope === 'universe') {
      payload = {
        universe,
        settings: draft,
        characters,
        relationships,
        knowledge,
        locations,
        organizations,
        loreEntries,
        documents,
        campaigns,
        events,
        timelines,
        memories,
      };
      md = [
        `# ${universe.name}`,
        universe.description,
        `## Personagens (${characters.length})`,
        ...characters.map((c) => `- **${c.name}** (${c.displayName}): ${c.history.biography || ''}`),
        `## Enciclopédia (${loreEntries.length})`,
        ...loreEntries.map((l) => `### ${l.title}\n${l.content}`),
        `## Memórias (${memories.length})`,
        ...memories.map((m) => `- **${m.title}**: ${m.content}`),
      ].join('\n\n');
    } else if (exportScope === 'characters') {
      title = `${universe.name} — Personagens`;
      payload = { universeId: universe.id, characters, relationships, knowledge };
      md = characters
        .map((c) => `## ${c.name} (${c.displayName})\n${c.history.biography || c.personality.dominantTraits || ''}`)
        .join('\n\n');
    } else if (exportScope === 'lore') {
      title = `${universe.name} — Enciclopédia`;
      payload = { universeId: universe.id, loreEntries, locations, organizations };
      md = loreEntries.map((l) => `## ${l.title} (${l.category})\n${l.content}`).join('\n\n');
    } else if (exportScope === 'memories') {
      title = `${universe.name} — Memórias`;
      payload = { universeId: universe.id, memories };
      md = memories.map((m) => `## ${m.title}\n${m.content}`).join('\n\n');
    } else if (exportScope === 'campaigns') {
      title = `${universe.name} — Campanhas e Cronologia`;
      payload = { universeId: universe.id, campaigns, events, timelines };
      md = [
        ...campaigns.map((c) => `## ${c.name}\n${c.description}`),
        ...events.map((e) => `- [${e.fictionalDate}] **${e.title}**: ${e.description}`),
      ].join('\n\n');
    } else {
      title = `${universe.name} — Configurações da IA`;
      payload = draft;
      md = JSON.stringify(draft, null, 2);
    }

    await exportContent({
      baseFilename: `${universe.name}_${exportScope}`,
      title,
      format: exportFormat,
      jsonPayload: payload,
      markdownText: md,
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div>
        <p className="text-xs text-violet-400 font-medium">
          {universe ? `Universo Ativo: ${universe.name}` : 'Configurações da Conta'}
        </p>
        <h1 className="text-2xl font-bold font-display">IA, Auditoria, Busca & Exportação</h1>
      </div>

      {/* Sub-abas */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-[var(--border-subtle)]">
        {[
          { id: 'ai', label: 'Motor & Regras da IA', icon: Sliders },
          { id: 'audit', label: 'Auditoria de Continuidade', icon: ShieldCheck },
          { id: 'search', label: 'Pesquisa no Universo', icon: Search },
          { id: 'export', label: 'Exportar & Backups', icon: Archive },
          { id: 'general', label: 'Perfil do Usuário & Conta', icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                subTab === tab.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-300 flex items-center justify-between">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* === 1. EDITOR AVANÇADO DA IA === */}
      {subTab === 'ai' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          {/* Modelo e Perfis */}
          <section className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-base font-bold font-display">Modelo Padrão & Modos Narrativos</h2>
              <button
                type="submit"
                disabled={saving || !universe}
                className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Salvando...' : 'Salvar Regras do Universo'}</span>
              </button>
            </div>

            {/* Seleção de Provedor de IA (Gemini API, Router, Groq, Outras) */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                    Provedor de API Narrativa
                  </p>
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Credenciais são lidas no servidor via Settings &gt; Secrets
                  </span>
                </div>
                <button
                  type="button"
                  disabled={testingProviders}
                  onClick={handleTestProviders}
                  className="self-start sm:self-auto min-h-[36px] px-3 rounded-xl border border-violet-500/40 bg-[var(--accent-soft)] hover:bg-[#8B3DFF] hover:text-white text-xs font-medium text-[var(--accent-lavender)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>{testingProviders ? 'Testando...' : 'Testar conexão'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {AI_PROVIDER_CATALOG.map((p) => {
                  const selected = (draft.aiProvider || 'gemini') === p.id;
                  const configured = providerStatus ? Boolean(providerStatus[p.id]) : null;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setDraft({ ...draft, aiProvider: p.id as AIProviderId })}
                      className={`p-3 rounded-xl border text-left space-y-1 cursor-pointer ${
                        selected
                          ? 'border-violet-500 bg-violet-500/15'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold truncate">{p.label}</p>
                        {configured !== null && (
                          <span
                            className={`text-[10px] font-medium shrink-0 ${
                              configured
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {configured ? 'Ativo' : 'Sem chave'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-violet-400 font-mono-tabular">{p.secretEnvName}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">{p.description}</p>
                    </button>
                  );
                })}
              </div>

              {(draft.aiProvider || 'gemini') !== 'gemini' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl border border-violet-500/30 bg-[var(--bg-surface-alt)] text-xs">
                  <label className="space-y-1">
                    <span>Modelo no Provedor ({AI_PROVIDER_CATALOG.find((p) => p.id === (draft.aiProvider || 'gemini'))?.shortLabel})</span>
                    <input
                      type="text"
                      value={draft.externalModelId || ''}
                      onChange={(e) => setDraft({ ...draft, externalModelId: e.target.value })}
                      placeholder={
                        AI_PROVIDER_CATALOG.find((p) => p.id === (draft.aiProvider || 'gemini'))
                          ?.defaultModelPlaceholder || 'modelo-id'
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </label>

                  {(draft.aiProvider || 'gemini') === 'other' && (
                    <label className="space-y-1">
                      <span>URL do Endpoint Compatível (HTTPS)</span>
                      <input
                        type="url"
                        value={draft.customBaseUrl || ''}
                        onChange={(e) => setDraft({ ...draft, customBaseUrl: e.target.value })}
                        placeholder="https://api.exemplo.com/v1/chat/completions"
                        className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>

            {(draft.aiProvider || 'gemini') === 'gemini' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {MODEL_CATALOG.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDraft({ ...draft, defaultModel: m.id as GeminiModelId })}
                    className={`p-3 rounded-xl border text-left space-y-1 cursor-pointer ${
                      draft.defaultModel === m.id
                        ? 'border-violet-500 bg-violet-500/15'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]'
                    }`}
                  >
                    <p className="text-xs font-bold">{m.shortLabel}</p>
                    <p className="text-[11px] text-violet-400">{m.badgeText}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">{m.description}</p>
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(Object.keys(NARRATIVE_MODE_LABELS) as NarrativeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDraft({ ...draft, defaultNarrativeMode: mode })}
                  className={`p-3 rounded-xl border text-left space-y-1 cursor-pointer ${
                    draft.defaultNarrativeMode === mode
                      ? 'border-violet-500 bg-violet-500/15'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]'
                  }`}
                >
                  <p className="text-xs font-bold">{NARRATIVE_MODE_LABELS[mode].title}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {NARRATIVE_MODE_LABELS[mode].summary}
                  </p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.continuityCheckBeforeReply}
                  onChange={(e) =>
                    setDraft({ ...draft, continuityCheckBeforeReply: e.target.checked })
                  }
                  className="accent-violet-500"
                />
                <span>Verificação prévia de continuidade</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.autoProposeMemories}
                  onChange={(e) =>
                    setDraft({ ...draft, autoProposeMemories: e.target.checked })
                  }
                  className="accent-violet-500"
                />
                <span>Sugerir memórias automaticamente</span>
              </label>
              <label className="flex items-center gap-2">
                <span>Itens de contexto ({draft.maxContextItems}):</span>
                <input
                  type="range"
                  min={3}
                  max={20}
                  value={draft.maxContextItems}
                  onChange={(e) =>
                    setDraft({ ...draft, maxContextItems: Number(e.target.value) })
                  }
                  className="accent-violet-500"
                />
              </label>
            </div>
          </section>

          {/* 18 Sliders & Parâmetros de Escrita */}
          <section className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <h2 className="text-base font-bold font-display">Personalidade, Estilo & 18 Controles Narrativos</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span>Personalidade do Narrador</span>
                <input
                  value={draft.sliders.personality}
                  onChange={(e) =>
                    setDraft({ ...draft, sliders: { ...draft.sliders, personality: e.target.value } })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </label>
              <label className="space-y-1">
                <span>Tom Geral</span>
                <input
                  value={draft.sliders.tone}
                  onChange={(e) =>
                    setDraft({ ...draft, sliders: { ...draft.sliders, tone: e.target.value } })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </label>
              <label className="space-y-1">
                <span>Estilo Literário</span>
                <input
                  value={draft.sliders.literaryStyle}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      sliders: { ...draft.sliders, literaryStyle: e.target.value },
                    })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </label>
              <label className="space-y-1">
                <span>Tamanho Médio de Resposta</span>
                <select
                  value={draft.sliders.responseLength}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      sliders: {
                        ...draft.sliders,
                        responseLength: e.target.value as AIPersonalitySliders['responseLength'],
                      },
                    })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  <option value="curta">Curta (2-4 parágrafos)</option>
                  <option value="media">Média (equilibrada)</option>
                  <option value="longa">Longa (rica em detalhes)</option>
                  <option value="epica">Épica (cenas extensas)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {SLIDER_FIELDS.map((sf) => {
                const val = Number(draft.sliders[sf.key]);
                return (
                  <label key={sf.key} className="space-y-1">
                    <div className="flex justify-between">
                      <span>{sf.label}</span>
                      <span className="font-mono-tabular text-violet-400">{val}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={val}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          sliders: { ...draft.sliders, [sf.key]: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-violet-500"
                    />
                  </label>
                );
              })}
            </div>
          </section>

          {/* Matriz de Autonomia do Jogador */}
          <section className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <h2 className="text-base font-bold font-display">Proteção Absoluta de Autonomia do Jogador</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {AUTONOMY_FIELDS.map((af) => (
                <label
                  key={af.key}
                  className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] flex items-center gap-2.5 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={draft.autonomy[af.key]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        autonomy: { ...draft.autonomy, [af.key]: e.target.checked },
                      })
                    }
                    className="accent-violet-500"
                  />
                  <span>{af.label}</span>
                </label>
              ))}
            </div>
          </section>

          {/* Hierarquia Completa de Instruções (11 campos) */}
          <section className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <h2 className="text-base font-bold font-display">Hierarquia Avançada de Instruções</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {INSTRUCTION_FIELDS.map((inf) => (
                <label key={inf.key} className="space-y-1">
                  <span className="font-medium text-violet-300">{inf.label}</span>
                  <textarea
                    rows={2}
                    value={draft.instructions[inf.key]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        instructions: { ...draft.instructions, [inf.key]: e.target.value },
                      })
                    }
                    className="w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Perfis Reutilizáveis */}
          <section className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3 text-xs">
            <h2 className="text-base font-bold font-display">Perfis de IA Reutilizáveis</h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Nome do perfil (ex.: Narrador Noir Investigativo)..."
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <button
                type="button"
                onClick={handleSaveProfilePreset}
                className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Salvar Perfil Global
              </button>
            </div>
            {aiProfiles.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {aiProfiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDraft(p.config)}
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-violet-500 cursor-pointer"
                  >
                    Aplicar: <strong>{p.name}</strong> ({p.model})
                  </button>
                ))}
              </div>
            )}
          </section>
        </form>
      )}

      {/* === 2. AUDITORIA COMPLETA === */}
      {subTab === 'audit' && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold font-display flex items-center gap-2">
                <Brain className="w-5 h-5 text-violet-400" />
                <span>Auditoria Profunda de Continuidade</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Executa gemini-4-carbon (Pensamento Profundo) verificando fichas, segredos, memórias, documentos oficiais e linha do tempo de {universe?.name}.
              </p>
            </div>
            <button
              type="button"
              disabled={!universe || auditing}
              onClick={handleRunFullAudit}
              className="min-h-[44px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{auditing ? 'Auditando com Thinking HIGH...' : 'Executar Auditoria Completa'}</span>
            </button>
          </div>

          {auditReport && (
            <div className="p-5 rounded-2xl border border-violet-500/30 bg-[var(--bg-surface)] space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">Resultado: {auditReport.overallStatus}</span>
              </div>
              <p className="text-[var(--text-primary)] leading-relaxed">{auditReport.summary}</p>
              {auditReport.issues.length === 0 ? (
                <p className="text-emerald-400 font-medium">Nenhuma inconsistência encontrada.</p>
              ) : (
                <div className="space-y-2.5">
                  {auditReport.issues.map((issue, i) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-1"
                    >
                      <p className="font-bold text-amber-300">
                        [{issue.severity}] {issue.category}
                      </p>
                      <p>{issue.description}</p>
                      <p className="text-emerald-300">
                        <strong>Recomendação:</strong> {issue.recommendation}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* === 3. PESQUISA GLOBAL ISOLADA === */}
      {subTab === 'search' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder={`Pesquisar em tudo dentro de ${universe?.name || 'universo'}...`}
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
            >
              <option value="all">Todas as categorias</option>
              <option value="characters">Personagens</option>
              <option value="chat">Conversas & Mensagens</option>
              <option value="lore">Enciclopédia</option>
              <option value="memories">Memórias</option>
              <option value="documents">Documentos</option>
              <option value="world">Locais & Organizações</option>
              <option value="campaigns">Campanhas & Eventos</option>
            </select>
          </div>

          {!globalQuery.trim() ? (
            <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
              Digite um termo para pesquisar em todo o universo ativo com isolamento completo.
            </p>
          ) : searchResults.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
              Nenhum registro correspondente em {universe?.name}.
            </p>
          ) : (
            <div className="space-y-2">
              {searchResults.map((res) => (
                <button
                  key={`${res.categoryKey}-${res.id}`}
                  type="button"
                  onClick={() => onNavigateToEntity(res.target, res.subTab, res.convId)}
                  className="w-full p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-violet-500/50 text-left space-y-1 cursor-pointer"
                >
                  <p className="text-[11px] text-violet-400 font-medium">{res.type}</p>
                  <p className="text-sm font-bold">{res.title}</p>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{res.snippet}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* === 4. EXPORTAÇÃO, IMPORTAÇÃO & BACKUPS === */}
      {subTab === 'export' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4 text-xs">
            <h2 className="text-base font-bold font-display">Exportar & Importar Dados</h2>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span>Escopo da Exportação</span>
                <select
                  value={exportScope}
                  onChange={(e) => setExportScope(e.target.value as typeof exportScope)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  <option value="universe">Universo Completo</option>
                  <option value="characters">Personagens & Relações</option>
                  <option value="lore">Enciclopédia & Mundo</option>
                  <option value="memories">Memórias da IA</option>
                  <option value="campaigns">Campanhas & Cronologia</option>
                  <option value="ai_settings">Configurações da IA</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>Formato</span>
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  <option value="json">JSON (Estruturado)</option>
                  <option value="md">Markdown (.md)</option>
                  <option value="txt">Texto Puro (.txt)</option>
                  <option value="pdf">PDF (.pdf)</option>
                  <option value="docx">Word (.docx)</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!universe}
                onClick={handleExport}
                className="min-h-[42px] px-4 rounded-xl bg-violet-600 text-white font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Exportar Agora
              </button>
              <label className="min-h-[42px] px-4 rounded-xl border border-[var(--border-subtle)] font-medium inline-flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-violet-400" />
                <span>Importar Universo JSON</span>
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportUniverseJson(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            </div>
          </section>

          <section className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4 text-xs">
            <h2 className="text-base font-bold font-display flex items-center gap-2">
              <Database className="w-4 h-4 text-violet-400" />
              <span>Backups em Nuvem</span>
            </h2>
            <div className="flex gap-2">
              <input
                value={backupLabel}
                onChange={(e) => setBackupLabel(e.target.value)}
                placeholder="Rótulo do snapshot (ex.: Antes do arco final)..."
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <button
                type="button"
                disabled={!universe}
                onClick={async () => {
                  try {
                    await onCreateBackup(backupLabel.trim() || `Backup ${universe?.name}`);
                    setBackupLabel('');
                    setStatusMsg('Snapshot salvo na nuvem com sucesso.');
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : String(err));
                  }
                }}
                className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Criar Backup
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {backups.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{b.label}</p>
                    <p className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                      {b.entityCount} registros
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestoreBackup(b.snapshotJson)}
                    className="px-3 py-1.5 rounded-lg border border-violet-500/40 text-violet-300 hover:bg-violet-600 hover:text-white shrink-0 cursor-pointer"
                  >
                    Restaurar Cópia
                  </button>
                </div>
              ))}
            </div>
          </section>

          {onOpenCampaignBook && (
            <section className="lg:col-span-2 p-5 rounded-2xl border border-violet-500/35 bg-[var(--accent-soft)]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <h2 className="text-base font-bold font-display flex items-center gap-2 text-[var(--text-primary)]">
                  <BookOpen className="w-4 h-4 text-[var(--accent-lavender)]" />
                  <span>Livro da Campanha (PDF Editorial)</span>
                </h2>
                <p className="text-[var(--text-secondary)] max-w-2xl">
                  Monte um grimório ou livro diagramado com capa, sumário, sinopse, fichas de personagens, mundo, enciclopédia, cronologia, memórias canônicas e sessões.
                </p>
              </div>
              <button
                type="button"
                disabled={!universe}
                onClick={() => onOpenCampaignBook(campaigns[0]?.id)}
                className="min-h-[42px] px-4 rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors"
              >
                <BookOpen className="w-4 h-4" />
                <span>Abrir Painel do Livro</span>
              </button>
            </section>
          )}
        </div>
      )}

      {/* === 5. PERFIL DO USUÁRIO, CONTA, TEMA GLOBAL & MONITORAMENTO DE CONSUMO === */}
      {subTab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4 text-xs">
            <h2 className="text-base font-bold font-display">Perfil do Usuário & Preferências</h2>

            <label className="block space-y-1">
              <span>Nome do Usuário</span>
              <div className="flex gap-2">
                <input
                  value={displayNameDraft}
                  onChange={(e) => setDisplayNameDraft(e.target.value)}
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                  placeholder="Seu nome exibido na conta"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdateUserProfile({
                      displayName: displayNameDraft.trim() || userProfile.displayName,
                    });
                    setStatusMsg('Nome do usuário atualizado.');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </label>

            <label className="block space-y-1">
              <span>Nome da Plataforma</span>
              <div className="flex gap-2">
                <input
                  value={platformNameDraft}
                  onChange={(e) => setPlatformNameDraft(e.target.value)}
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdateUserProfile({
                      platformName: platformNameDraft.trim() || 'Nyxis Chronicles',
                    });
                    setStatusMsg('Nome da plataforma atualizado.');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
                >
                  Aplicar
                </button>
              </div>
            </label>

            <label className="block space-y-1">
              <span>Modelo Padrão da Conta</span>
              <select
                value={userProfile.defaultModel}
                onChange={(e) =>
                  onUpdateUserProfile({ defaultModel: e.target.value as GeminiModelId })
                }
                className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                {MODEL_CATALOG.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <span>Tema Global da Interface</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateUserProfile({ globalTheme: 'obsidian-violet' })}
                  className={`min-h-[44px] px-3 rounded-xl border flex items-center justify-center gap-2 cursor-pointer ${
                    userProfile.globalTheme === 'obsidian-violet'
                      ? 'border-violet-500 bg-violet-500/15 text-violet-300'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <Moon className="w-4 h-4" /> Obsidiana & Violeta
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateUserProfile({ globalTheme: 'light-grimoire' })}
                  className={`min-h-[44px] px-3 rounded-xl border flex items-center justify-center gap-2 cursor-pointer ${
                    userProfile.globalTheme === 'light-grimoire'
                      ? 'border-violet-500 bg-violet-500/15 text-violet-500'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <Sun className="w-4 h-4" /> Grimório Claro
                </button>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
              <p className="font-semibold">Espaçamento, Tipografia & Movimento</p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'compact', label: 'Compacto' },
                    { id: 'normal', label: 'Equilibrado' },
                    { id: 'spacious', label: 'Amplo' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setUiDensity(opt.id)}
                    className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-medium cursor-pointer ${
                      uiDensity === opt.id
                        ? 'border-violet-500 bg-violet-500/15 text-[var(--accent-lavender)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setUiFontScale((prev) => (prev === 'large' ? 'normal' : 'large'))}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                    uiFontScale === 'large'
                      ? 'border-violet-500 bg-violet-500/15 text-[var(--accent-lavender)]'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  Fonte maior: {uiFontScale === 'large' ? 'Ativada' : 'Padrão'}
                </button>
                <button
                  type="button"
                  onClick={() => setUiSerif((prev) => !prev)}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                    uiSerif
                      ? 'border-violet-500 bg-violet-500/15 text-[var(--accent-lavender)]'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  Leitura serifada: {uiSerif ? 'Sim' : 'Não'}
                </button>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reduceMotion}
                  onChange={(e) => setReduceMotion(e.target.checked)}
                  className="accent-violet-500"
                />
                <span>Reduzir animações da interface</span>
              </label>
            </div>

            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
              <p className="font-semibold">Aplicativo Mobile / Offline (PWA)</p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Instale o Nyxis Chronicles na tela inicial para abrir em tela cheia com cache offline.
              </p>
              <PWAInstallButton variant="full" />
            </div>

            {onOpenPlayerProfiles && (
              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">Perfis do Jogador ({playerProfiles.length})</p>
                  <p className="text-[var(--text-secondary)]">
                    Crie múltiplos perfis de jogador para alternar estilos nas campanhas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenPlayerProfiles}
                  className="min-h-[38px] px-3.5 rounded-xl border border-violet-500/40 bg-violet-500/15 hover:bg-violet-600 hover:text-white text-violet-200 font-medium whitespace-nowrap cursor-pointer transition-colors"
                >
                  Gerenciar Perfis
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
              <div>
                <p className="font-semibold">{userProfile.displayName}</p>
                <p className="text-[var(--text-secondary)]">{userProfile.email}</p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[40px] px-4 rounded-xl border border-rose-500/40 text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Sair
              </button>
            </div>
          </section>

          <section className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3 text-xs">
            <h2 className="text-base font-bold font-display flex items-center gap-2">
              <Activity className="w-4 h-4 text-violet-400" />
              <span>Monitoramento de Uso & Auditoria ({auditLogs.length})</span>
            </h2>
            <div className="space-y-2 max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {auditLogs.map((log) => (
                <div key={log.id} className="pt-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{log.action}</p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">{log.summary}</p>
                  </div>
                  <span className="font-mono-tabular text-violet-400 shrink-0">
                    {log.model} · ~{log.estimatedTokens} tok
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
