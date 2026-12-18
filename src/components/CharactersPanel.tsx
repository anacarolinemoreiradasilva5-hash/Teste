import React, { useMemo, useState } from 'react';
import {
  Brain,
  Edit3,
  Heart,
  Image as ImageIcon,
  Palette,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  Character,
  CharacterControlType,
  CharacterKnowledge,
  CharacterRelationship,
  KnowledgeCategory,
  Universe,
  UniverseAttachment,
} from '../types/rpg';
import { makeId } from '../lib/firestoreService';
import { assistCreateContent, generateSceneImage } from '../lib/geminiClient';
import { compressImageToDataUrl } from '../lib/exportImport';
import {
  ASSET_KAEL_AVATAR,
  ASSET_LYRA_AVATAR,
  ASSET_REN_AVATAR,
} from '../lib/seedStarterUniverse';
import { AIAssistBar } from './AIAssistBar';
import { ConfirmDialog } from './ConfirmDialog';

interface CharactersPanelProps {
  uid: string;
  universe: Universe;
  characters: Character[];
  relationships: CharacterRelationship[];
  knowledge: CharacterKnowledge[];
  attachments: UniverseAttachment[];
  onSaveCharacter: (char: Character, isNew: boolean) => Promise<void>;
  onDeleteCharacter: (charId: string) => Promise<void>;
  onSaveRelationship: (rel: CharacterRelationship, isNew: boolean) => Promise<void>;
  onDeleteRelationship: (relId: string) => Promise<void>;
  onSaveKnowledge: (item: CharacterKnowledge, isNew: boolean) => Promise<void>;
  onDeleteKnowledge: (knowId: string) => Promise<void>;
  onSaveAttachment: (att: UniverseAttachment) => Promise<void>;
  onDeleteAttachment: (attId: string) => Promise<void>;
  onRecordAudit: (action: string, model: string, summary: string, estimatedTokens: number) => Promise<void>;
}

const CONTROL_TYPE_LABELS: Record<CharacterControlType, string> = {
  user: 'Controlado pelo Usuário',
  ai: 'Controlado pela IA',
  shared: 'Compartilhado',
  secondary: 'NPC Secundário',
  temporary: 'Temporário',
};

const KNOWLEDGE_CATEGORY_LABELS: Record<KnowledgeCategory, { label: string; hint: string }> = {
  knows: { label: 'Sabe com certeza', hint: 'Fatos confirmados que este personagem conhece.' },
  believes: { label: 'Acredita ser verdade', hint: 'Crenças ou interpretações (podem estar erradas).' },
  suspects: { label: 'Suspeita', hint: 'Desconfianças e hipóteses em aberto.' },
  unaware: { label: 'Desconhece', hint: 'Fatos do mundo que este personagem NÃO pode citar ou saber.' },
  discovered: { label: 'Descobriu recentemente', hint: 'Revelações recém-adquiridas na narrativa.' },
  secret: { label: 'Segredo que guarda', hint: 'Informações que oculta dos outros personagens.' },
};

function createEmptyCharacter(uid: string, universeId: string): Character {
  return {
    id: makeId('char'),
    ownerId: uid,
    universeId,
    name: '',
    displayName: '',
    avatarUrl: ASSET_KAEL_AVATAR,
    controlType: 'ai',
    isFavorite: false,
    visualIdentity: {
      accentColor: '#8B5CF6',
      bubbleBg: '#181526',
      bubbleText: '#F8FAFC',
      bubbleBorder: '#6D28D9',
      iconName: 'Sparkles',
      speechTag: 'Personagem',
      bubbleShape: 'rounded',
    },
    identification: {},
    appearance: {},
    personality: {},
    history: {},
    referenceImages: [],
  };
}

export const CharactersPanel: React.FC<CharactersPanelProps> = ({
  uid,
  universe,
  characters,
  relationships,
  knowledge,
  attachments,
  onSaveCharacter,
  onDeleteCharacter,
  onSaveRelationship,
  onDeleteRelationship,
  onSaveKnowledge,
  onDeleteKnowledge,
  onSaveAttachment,
  onDeleteAttachment,
  onRecordAudit,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterControl, setFilterControl] = useState<'all' | CharacterControlType>('all');
  const [selectedId, setSelectedId] = useState<string>(characters[0]?.id || '');
  const [detailTab, setDetailTab] = useState<
    'ficha' | 'visual' | 'relacoes' | 'conhecimento' | 'galeria'
  >('ficha');
  const [sheetSection, setSheetSection] = useState<'id' | 'appearance' | 'personality' | 'history'>('id');

  // Editor de Personagem
  const [editingChar, setEditingChar] = useState<Character | null>(null);
  const [isNewChar, setIsNewChar] = useState(false);
  const [savingChar, setSavingChar] = useState(false);

  // Novo Relacionamento
  const [relModalOpen, setRelModalOpen] = useState(false);
  const [editingRel, setEditingRel] = useState<CharacterRelationship | null>(null);
  const [isNewRel, setIsNewRel] = useState(true);

  // Novo Conhecimento
  const [knowCategory, setKnowCategory] = useState<KnowledgeCategory>('knows');
  const [knowFact, setKnowFact] = useState('');
  const [knowSource, setKnowSource] = useState('');

  // Geração de retrato IA
  const [portraitPrompt, setPortraitPrompt] = useState('');
  const [generatingPortrait, setGeneratingPortrait] = useState(false);
  const [aiCharAssisting, setAiCharAssisting] = useState(false);
  const [aiCharError, setAiCharError] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [confirmDeleteChar, setConfirmDeleteChar] = useState<Character | null>(null);

  const filteredChars = useMemo(() => {
    return characters.filter((c) => {
      if (filterControl !== 'all' && c.controlType !== filterControl) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.displayName.toLowerCase().includes(q) ||
          (c.identification.occupation || '').toLowerCase().includes(q) ||
          (c.identification.affiliation || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [characters, filterControl, searchTerm]);

  const activeChar = useMemo(
    () => characters.find((c) => c.id === selectedId) || filteredChars[0] || null,
    [characters, selectedId, filteredChars]
  );

  const charRelationships = useMemo(() => {
    if (!activeChar) return [];
    return relationships.filter(
      (r) => r.sourceCharacterId === activeChar.id || r.targetCharacterId === activeChar.id
    );
  }, [relationships, activeChar]);

  const charKnowledge = useMemo(() => {
    if (!activeChar) return [];
    return knowledge.filter((k) => k.characterId === activeChar.id);
  }, [knowledge, activeChar]);

  const charAttachments = useMemo(() => {
    if (!activeChar) return [];
    return attachments.filter((a) => a.targetType === 'character' && a.targetId === activeChar.id);
  }, [attachments, activeChar]);

  const handleSaveEditedChar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChar || !editingChar.name.trim()) return;
    setSavingChar(true);
    setPanelError(null);
    try {
      const normalized: Character = {
        ...editingChar,
        displayName: editingChar.displayName.trim() || editingChar.name.trim(),
        avatarUrl: (editingChar.avatarUrl || '').slice(0, 500),
      };
      await onSaveCharacter(normalized, isNewChar);
      setSelectedId(normalized.id);
      setEditingChar(null);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingChar(false);
    }
  };

  const handleAddKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChar || !knowFact.trim()) return;
    setPanelError(null);
    try {
      await onSaveKnowledge(
        {
          id: makeId('know'),
          ownerId: uid,
          universeId: universe.id,
          characterId: activeChar.id,
          category: knowCategory,
          fact: knowFact.trim(),
          sourceNote: knowSource.trim() || undefined,
        },
        true
      );
      setKnowFact('');
      setKnowSource('');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUploadReferenceImage = async (file: File) => {
    if (!activeChar) return;
    setPanelError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.78);
      await onSaveAttachment({
        id: makeId('att'),
        ownerId: uid,
        universeId: universe.id,
        label: `${activeChar.displayName} — ${file.name}`.slice(0, 120),
        mimeType: 'image/jpeg',
        urlOrData: dataUrl,
        aspectRatio: '1:1',
        targetType: 'character',
        targetId: activeChar.id,
      });
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleGeneratePortrait = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChar || generatingPortrait) return;
    setGeneratingPortrait(true);
    setPanelError(null);
    try {
      const baseDesc = [
        activeChar.name,
        activeChar.appearance.hair,
        activeChar.appearance.eyes,
        activeChar.appearance.attire,
        activeChar.appearance.distinctiveFeatures,
        portraitPrompt.trim(),
      ]
        .filter(Boolean)
        .join(', ');
      const res = await generateSceneImage({
        prompt: `Retrato de personagem de RPG: ${baseDesc}. Universo ${universe.name} (${universe.visualStyle || universe.genre}).`,
        aspectRatio: '1:1',
        imageSize: '1K',
      });
      await onSaveAttachment({
        id: makeId('att'),
        ownerId: uid,
        universeId: universe.id,
        label: `Retrato IA · ${activeChar.displayName}`.slice(0, 120),
        mimeType: res.mimeType,
        urlOrData: res.dataUrl,
        aspectRatio: '1:1',
        targetType: 'character',
        targetId: activeChar.id,
      });
      await onRecordAudit('Retrato de Personagem IA', res.model, activeChar.displayName, 250);
      setPortraitPrompt('');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : String(err));
    } finally {
      setGeneratingPortrait(false);
    }
  };

  const openRelationshipModal = (existing?: CharacterRelationship) => {
    if (!activeChar) return;
    if (existing) {
      setIsNewRel(false);
      setEditingRel(existing);
    } else {
      const fallbackTarget = characters.find((c) => c.id !== activeChar.id)?.id || activeChar.id;
      setIsNewRel(true);
      setEditingRel({
        id: makeId('rel'),
        ownerId: uid,
        universeId: universe.id,
        sourceCharacterId: activeChar.id,
        targetCharacterId: fallbackTarget,
        relationType: 'Aliado',
        closeness: 50,
        trust: 50,
        currentState: 'Convivência cautelosa',
      });
    }
    setRelModalOpen(true);
  };

  return (
    <div className="space-y-4">
      {panelError && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 flex items-center justify-between gap-2">
          <span>{panelError}</span>
          <button type="button" onClick={() => setPanelError(null)} className="underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* Barra Superior de Filtros e Criação */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar personagem por nome, ocupação ou facção..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
          </div>
          <select
            aria-label="Filtrar por controle"
            value={filterControl}
            onChange={(e) => setFilterControl(e.target.value as 'all' | CharacterControlType)}
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
          >
            <option value="all">Todos os papéis</option>
            <option value="user">Usuário</option>
            <option value="ai">IA</option>
            <option value="shared">Compartilhado</option>
            <option value="secondary">NPC Secundário</option>
            <option value="temporary">Temporário</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsNewChar(true);
            setAiCharError(null);
            setEditingChar(createEmptyCharacter(uid, universe.id));
          }}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Personagem</span>
        </button>
      </div>

      {/* Layout Mestre-Detalhe */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Lista de Personagens */}
        <div className="lg:col-span-4 space-y-2">
          {filteredChars.length === 0 ? (
            <div className="p-6 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-2">
              <Users className="w-7 h-7 text-violet-400 mx-auto" />
              <p className="text-xs text-[var(--text-secondary)]">Nenhum personagem encontrado.</p>
            </div>
          ) : (
            filteredChars.map((ch) => {
              const selected = activeChar?.id === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedId(ch.id)}
                  className={`w-full p-3 rounded-2xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    selected
                      ? 'border-violet-500 bg-violet-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-violet-500/40'
                  }`}
                >
                  <div
                    className="w-12 h-12 rounded-full overflow-hidden shrink-0 border-2 bg-[var(--bg-surface-alt)]"
                    style={{ borderColor: ch.visualIdentity.accentColor || '#8B5CF6' }}
                  >
                    {ch.avatarUrl ? (
                      <img
                        src={ch.avatarUrl}
                        alt={ch.displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-violet-400">
                        <UserCheck className="w-5 h-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-sm font-semibold truncate">{ch.displayName}</p>
                      {ch.isFavorite && <Star className="w-3.5 h-3.5 text-amber-400 shrink-0 fill-amber-400" />}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {CONTROL_TYPE_LABELS[ch.controlType]}
                    </p>
                    <p className="text-[11px] text-violet-400 truncate">
                      {ch.identification.occupation || ch.identification.role || ch.visualIdentity.speechTag}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Detalhe do Personagem Selecionado */}
        <div className="lg:col-span-8">
          {!activeChar ? (
            <div className="p-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-sm text-[var(--text-secondary)]">
              Selecione ou crie um personagem para editar sua ficha completa, relações e conhecimento individual.
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              {/* Cabeçalho do Personagem */}
              <div className="p-5 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-16 h-16 rounded-full overflow-hidden shrink-0 border-2 bg-[var(--bg-surface-alt)]"
                    style={{ borderColor: activeChar.visualIdentity.accentColor }}
                  >
                    {activeChar.avatarUrl ? (
                      <img
                        src={activeChar.avatarUrl}
                        alt={activeChar.displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-violet-400">
                        <Users className="w-6 h-6" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold font-display truncate">{activeChar.name}</h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Exibição no chat: <strong className="text-[var(--text-primary)]">{activeChar.displayName}</strong> ·{' '}
                      {CONTROL_TYPE_LABELS[activeChar.controlType]}
                    </p>
                    <p className="text-xs text-violet-400 mt-0.5">
                      {activeChar.identification.occupation || 'Sem ocupação'}
                      {activeChar.identification.affiliation ? ` · ${activeChar.identification.affiliation}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveCharacter({ ...activeChar, isFavorite: !activeChar.isFavorite }, false)
                    }
                    className={`min-h-[40px] px-3 rounded-xl border text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                      activeChar.isFavorite
                        ? 'border-amber-400/50 text-amber-300 bg-amber-500/10'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${activeChar.isFavorite ? 'fill-amber-400' : ''}`} />
                    <span>Favorito</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewChar(false);
                      setEditingChar(activeChar);
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar Ficha</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Excluir personagem"
                    onClick={() => setConfirmDeleteChar(activeChar)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Sub-abas do Personagem */}
              <div className="px-4 py-2 border-b border-[var(--border-subtle)] flex gap-1 overflow-x-auto bg-[var(--bg-surface-alt)]">
                {[
                  { id: 'ficha', label: 'Ficha Completa', icon: UserCheck },
                  { id: 'visual', label: 'Identidade no Chat', icon: Palette },
                  { id: 'relacoes', label: `Relações (${charRelationships.length})`, icon: Heart },
                  { id: 'conhecimento', label: `Conhecimento (${charKnowledge.length})`, icon: Brain },
                  { id: 'galeria', label: `Referências (${charAttachments.length})`, icon: ImageIcon },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDetailTab(tab.id as typeof detailTab)}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        detailTab === tab.id
                          ? 'bg-violet-600 text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Conteúdo da Sub-aba */}
              <div className="p-5 space-y-4">
                {detailTab === 'ficha' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: 'id', label: 'Identificação' },
                        { id: 'appearance', label: 'Aparência Física' },
                        { id: 'personality', label: 'Personalidade' },
                        { id: 'history', label: 'História & Segredos' },
                      ].map((sec) => (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => setSheetSection(sec.id as typeof sheetSection)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                            sheetSection === sec.id
                              ? 'border-violet-500 bg-violet-500/15 text-violet-300'
                              : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {sec.label}
                        </button>
                      ))}
                    </div>

                    {sheetSection === 'id' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        {[
                          ['Apelidos', activeChar.identification.nicknames],
                          ['Idade', activeChar.identification.age],
                          ['Nascimento', activeChar.identification.birthDate],
                          ['Gênero', activeChar.identification.gender],
                          ['Espécie / Raça', activeChar.identification.species],
                          ['Nacionalidade / Origem', activeChar.identification.nationality],
                          ['Ocupação / Função', activeChar.identification.occupation],
                          ['Afiliação / Facção', activeChar.identification.affiliation],
                          ['Papel na História', activeChar.identification.role],
                          ['Hierarquia / Cargo', activeChar.identification.hierarchy],
                          ['Status Atual', activeChar.identification.currentStatus],
                          ['Primeira Aparição', activeChar.identification.firstAppearance],
                        ].map(([lbl, val]) => (
                          <div key={lbl} className="p-3 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
                            <p className="text-[11px] text-[var(--text-secondary)]">{lbl}</p>
                            <p className="mt-0.5 font-medium">{val || 'Não informado'}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {sheetSection === 'appearance' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        {[
                          ['Altura', activeChar.appearance.height],
                          ['Peso / Massa', activeChar.appearance.weight],
                          ['Porte Físico', activeChar.appearance.build],
                          ['Tom de Pele', activeChar.appearance.skinTone],
                          ['Cabelos', activeChar.appearance.hair],
                          ['Olhos', activeChar.appearance.eyes],
                          ['Rosto', activeChar.appearance.face],
                          ['Marcas', activeChar.appearance.marks],
                          ['Cicatrizes', activeChar.appearance.scars],
                          ['Vestimenta Típica', activeChar.appearance.attire],
                          ['Acessórios', activeChar.appearance.accessories],
                          ['Traços Distintivos', activeChar.appearance.distinctiveFeatures],
                        ].map(([lbl, val]) => (
                          <div key={lbl} className="p-3 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
                            <p className="text-[11px] text-[var(--text-secondary)]">{lbl}</p>
                            <p className="mt-0.5 font-medium">{val || 'Não informado'}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {sheetSection === 'personality' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        {[
                          ['Traços Dominantes', activeChar.personality.dominantTraits],
                          ['Virtudes', activeChar.personality.virtues],
                          ['Defeitos', activeChar.personality.flaws],
                          ['Medos', activeChar.personality.fears],
                          ['Inseguranças', activeChar.personality.insecurities],
                          ['Desejos', activeChar.personality.desires],
                          ['Motivações', activeChar.personality.motivations],
                          ['Valores', activeChar.personality.values],
                          ['Princípios', activeChar.personality.principles],
                          ['Crenças', activeChar.personality.beliefs],
                          ['Temperamento', activeChar.personality.temperament],
                          ['Hábitos', activeChar.personality.habits],
                          ['Manias', activeChar.personality.quirks],
                          ['Linguagem Corporal', activeChar.personality.bodyLanguage],
                          ['Maneirismos', activeChar.personality.mannerisms],
                          ['Forma de Falar', activeChar.personality.speechPattern],
                          ['Comportamento Social', activeChar.personality.socialBehavior],
                          ['Comportamento em Conflito', activeChar.personality.conflictBehavior],
                        ].map(([lbl, val]) => (
                          <div key={lbl} className="p-3 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
                            <p className="text-[11px] text-[var(--text-secondary)]">{lbl}</p>
                            <p className="mt-0.5 font-medium">{val || 'Não informado'}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {sheetSection === 'history' && (
                      <div className="space-y-3 text-xs">
                        {[
                          ['Biografia', activeChar.history.biography],
                          ['Infância', activeChar.history.childhood],
                          ['Família', activeChar.history.family],
                          ['Formação', activeChar.history.education],
                          ['Experiências Marcantes', activeChar.history.experiences],
                          ['Traumas', activeChar.history.traumas],
                          ['Conquistas', activeChar.history.achievements],
                          ['Segredos', activeChar.history.secrets],
                          ['Objetivos Pessoais', activeChar.history.goals],
                          ['Eventos Importantes', activeChar.history.importantEvents],
                        ].map(([lbl, val]) => (
                          <div key={lbl} className="p-3 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
                            <p className="text-[11px] text-[var(--text-secondary)]">{lbl}</p>
                            <p className="mt-1 whitespace-pre-wrap leading-relaxed">{val || 'Não informado'}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {detailTab === 'visual' && (
                  <div className="space-y-4">
                    <p className="text-xs text-[var(--text-secondary)]">
                      Prévia e configuração de como as mensagens de <strong>{activeChar.displayName}</strong> aparecem no chat narrativo.
                    </p>

                    <div
                      className="p-4 border max-w-md"
                      style={{
                        backgroundColor: activeChar.visualIdentity.bubbleBg,
                        color: activeChar.visualIdentity.bubbleText,
                        borderColor: activeChar.visualIdentity.bubbleBorder,
                        borderRadius:
                          activeChar.visualIdentity.bubbleShape === 'sharp'
                            ? '4px'
                            : activeChar.visualIdentity.bubbleShape === 'editorial'
                              ? '0px'
                              : '16px',
                      }}
                    >
                      <p className="text-xs font-semibold mb-1" style={{ color: activeChar.visualIdentity.accentColor }}>
                        {activeChar.displayName} · {activeChar.visualIdentity.speechTag}
                      </p>
                      <p className="text-sm leading-relaxed">
                        &ldquo;Cada escolha deixa uma marca neste universo. Qual será o seu próximo passo?&rdquo;
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="space-y-1">
                        <span>Rótulo de Fala</span>
                        <input
                          value={activeChar.visualIdentity.speechTag}
                          onChange={(e) =>
                            onSaveCharacter(
                              {
                                ...activeChar,
                                visualIdentity: { ...activeChar.visualIdentity, speechTag: e.target.value },
                              },
                              false
                            )
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Formato do Balão</span>
                        <select
                          value={activeChar.visualIdentity.bubbleShape}
                          onChange={(e) =>
                            onSaveCharacter(
                              {
                                ...activeChar,
                                visualIdentity: {
                                  ...activeChar.visualIdentity,
                                  bubbleShape: e.target.value as 'rounded' | 'sharp' | 'editorial',
                                },
                              },
                              false
                            )
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                        >
                          <option value="rounded">Arredondado</option>
                          <option value="sharp">Reto</option>
                          <option value="editorial">Editorial</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      {[
                        { key: 'accentColor', label: 'Cor do Nome' },
                        { key: 'bubbleBg', label: 'Fundo do Balão' },
                        { key: 'bubbleText', label: 'Cor do Texto' },
                        { key: 'bubbleBorder', label: 'Borda do Balão' },
                      ].map((item) => (
                        <label key={item.key} className="space-y-1">
                          <span>{item.label}</span>
                          <input
                            type="color"
                            value={activeChar.visualIdentity[item.key as 'accentColor' | 'bubbleBg' | 'bubbleText' | 'bubbleBorder']}
                            onChange={(e) =>
                              onSaveCharacter(
                                {
                                  ...activeChar,
                                  visualIdentity: {
                                    ...activeChar.visualIdentity,
                                    [item.key]: e.target.value,
                                  },
                                },
                                false
                              )
                            }
                            className="w-full h-10 rounded-lg border border-[var(--border-subtle)] bg-transparent cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {detailTab === 'relacoes' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-[var(--text-secondary)]">
                        Vínculos, confiança e tensões entre personagens dentro de {universe.name}.
                      </p>
                      <button
                        type="button"
                        disabled={characters.length < 2}
                        onClick={() => openRelationshipModal()}
                        className="min-h-[38px] px-3 rounded-xl bg-violet-600 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Nova Relação</span>
                      </button>
                    </div>

                    {charRelationships.length === 0 ? (
                      <p className="text-xs text-[var(--text-secondary)] py-4">
                        Nenhuma relação registrada para {activeChar.displayName}.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {charRelationships.map((rel) => {
                          const otherId =
                            rel.sourceCharacterId === activeChar.id
                              ? rel.targetCharacterId
                              : rel.sourceCharacterId;
                          const other = characters.find((c) => c.id === otherId);
                          return (
                            <div
                              key={rel.id}
                              className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] space-y-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <p className="text-sm font-semibold">
                                    {other?.displayName || 'Outro personagem'} ·{' '}
                                    <span className="text-violet-400">{rel.relationType}</span>
                                  </p>
                                  <p className="text-[11px] text-[var(--text-secondary)]">
                                    Estado atual: {rel.currentState}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openRelationshipModal(rel)}
                                    className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteRelationship(rel.id)}
                                    className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-3 font-mono-tabular">
                                <div>
                                  <div className="flex justify-between text-[11px]">
                                    <span>Proximidade</span>
                                    <span>{rel.closeness}%</span>
                                  </div>
                                  <div className="h-1.5 rounded-full bg-black/30 mt-1 overflow-hidden">
                                    <div className="h-full bg-violet-500" style={{ width: `${rel.closeness}%` }} />
                                  </div>
                                </div>
                                <div>
                                  <div className="flex justify-between text-[11px]">
                                    <span>Confiança</span>
                                    <span>{rel.trust}%</span>
                                  </div>
                                  <div className="h-1.5 rounded-full bg-black/30 mt-1 overflow-hidden">
                                    <div className="h-full bg-emerald-500" style={{ width: `${rel.trust}%` }} />
                                  </div>
                                </div>
                              </div>

                              {rel.knownFeelings && (
                                <p>
                                  <strong>Sentimentos explícitos:</strong> {rel.knownFeelings}
                                </p>
                              )}
                              {rel.hiddenInfo && (
                                <p className="text-amber-300/90">
                                  <strong>Oculto entre ambos:</strong> {rel.hiddenInfo}
                                </p>
                              )}
                              {rel.conflicts && (
                                <p className="text-rose-300/90">
                                  <strong>Conflitos:</strong> {rel.conflicts}
                                </p>
                              )}
                              {rel.history && (
                                <p className="text-[var(--text-secondary)]">{rel.history}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {detailTab === 'conhecimento' && (
                  <div className="space-y-4">
                    <p className="text-xs text-[var(--text-secondary)]">
                      Controle epistêmico: a IA consulta esta lista para impedir que {activeChar.displayName} mencione fatos marcados como <strong>Desconhece</strong> ou que revele segredos sem justificativa em cena.
                    </p>

                    <form
                      onSubmit={handleAddKnowledge}
                      className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={knowCategory}
                          onChange={(e) => setKnowCategory(e.target.value as KnowledgeCategory)}
                          className="min-h-[40px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                        >
                          {(Object.keys(KNOWLEDGE_CATEGORY_LABELS) as KnowledgeCategory[]).map((k) => (
                            <option key={k} value={k}>
                              {KNOWLEDGE_CATEGORY_LABELS[k].label}
                            </option>
                          ))}
                        </select>
                        <input
                          required
                          value={knowFact}
                          onChange={(e) => setKnowFact(e.target.value)}
                          placeholder="Descreva o fato, crença, suspeita ou segredo..."
                          className="sm:col-span-2 min-h-[40px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          value={knowSource}
                          onChange={(e) => setKnowSource(e.target.value)}
                          placeholder="Nota de origem (ex.: Cena do laboratório, Cap. 2)..."
                          className="flex-1 min-h-[38px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                        />
                        <button
                          type="submit"
                          className="min-h-[38px] px-4 rounded-lg bg-violet-600 text-white text-xs font-medium cursor-pointer"
                        >
                          Registrar Conhecimento
                        </button>
                      </div>
                    </form>

                    <div className="space-y-2">
                      {charKnowledge.map((item) => (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <p className="font-semibold text-violet-300">
                              {KNOWLEDGE_CATEGORY_LABELS[item.category].label}
                            </p>
                            <p>{item.fact}</p>
                            {item.sourceNote && (
                              <p className="text-[11px] text-[var(--text-secondary)]">Origem: {item.sourceNote}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteKnowledge(item.id)}
                            className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {detailTab === 'galeria' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-xs font-medium inline-flex items-center gap-2 cursor-pointer">
                        <Upload className="w-4 h-4 text-violet-400" />
                        <span>Enviar Imagem de Referência</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadReferenceImage(f);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    </div>

                    <form
                      onSubmit={handleGeneratePortrait}
                      className="p-3.5 rounded-xl border border-violet-500/30 bg-[var(--bg-surface-alt)] flex flex-col sm:flex-row gap-2"
                    >
                      <input
                        value={portraitPrompt}
                        onChange={(e) => setPortraitPrompt(e.target.value)}
                        placeholder="Detalhes extras para gerar retrato 1:1 com nano-banana-3..."
                        className="flex-1 min-h-[40px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                      />
                      <button
                        type="submit"
                        disabled={generatingPortrait}
                        className="min-h-[40px] px-4 rounded-lg bg-violet-600 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{generatingPortrait ? 'Gerando...' : 'Gerar Retrato IA'}</span>
                      </button>
                    </form>

                    {charAttachments.length === 0 ? (
                      <p className="text-xs text-[var(--text-secondary)]">
                        Nenhuma imagem de referência salva na galeria deste personagem.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {charAttachments.map((att) => (
                          <div
                            key={att.id}
                            className="rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]"
                          >
                            <img
                              src={att.urlOrData}
                              alt={att.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-36 object-cover"
                            />
                            <div className="p-2 flex items-center justify-between gap-2 text-[11px]">
                              <span className="truncate">{att.label}</span>
                              <button
                                type="button"
                                onClick={() => onDeleteAttachment(att.id)}
                                className="text-rose-400 hover:underline shrink-0 cursor-pointer"
                              >
                                Remover
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Criação / Edição de Ficha Completa */}
      {editingChar && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveEditedChar}
            className="w-full sm:max-w-3xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold font-display">
                {isNewChar ? 'Criar Novo Personagem' : `Editar: ${editingChar.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingChar(null)}
                className="p-2 rounded-lg hover:bg-[var(--bg-surface-alt)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <AIAssistBar
              title="Criar ou expandir ficha do personagem com IA"
              placeholder="Ex.: Alquimista exilada com cicatriz arcana que esconde uma traição..."
              buttonLabel="Gerar Ficha IA"
              loading={aiCharAssisting}
              error={aiCharError}
              onGenerate={async (idea) => {
                setAiCharAssisting(true);
                setAiCharError(null);
                try {
                  const universeContext = `Universo: ${universe.name} | Gênero: ${universe.genre} | Ambientação: ${universe.setting || universe.description} | Regras: ${universe.specificRules || ''}`;
                  const res = await assistCreateContent<{
                    name?: string;
                    displayName?: string;
                    controlType?: string;
                    accentColor?: string;
                    speechTag?: string;
                    identification?: Character['identification'];
                    appearance?: Character['appearance'];
                    personality?: Character['personality'];
                    history?: Character['history'];
                  }>({
                    entityType: 'character',
                    universeContext,
                    prompt: idea,
                  });
                  const d = res.result;
                  const validControls: CharacterControlType[] = ['user', 'ai', 'shared', 'secondary', 'temporary'];
                  const nextControl: CharacterControlType = validControls.includes(d.controlType as CharacterControlType)
                    ? (d.controlType as CharacterControlType)
                    : editingChar.controlType;
                  setEditingChar((prev) =>
                    prev
                      ? {
                          ...prev,
                          name: d.name || prev.name,
                          displayName: d.displayName || d.name || prev.displayName,
                          controlType: nextControl,
                          visualIdentity: {
                            ...prev.visualIdentity,
                            accentColor: d.accentColor?.startsWith('#') ? d.accentColor : prev.visualIdentity.accentColor,
                            speechTag: d.speechTag || prev.visualIdentity.speechTag,
                          },
                          identification: { ...prev.identification, ...(d.identification || {}) },
                          appearance: { ...prev.appearance, ...(d.appearance || {}) },
                          personality: { ...prev.personality, ...(d.personality || {}) },
                          history: { ...prev.history, ...(d.history || {}) },
                        }
                      : prev
                  );
                  await onRecordAudit('Criação de Personagem com IA', res.model, d.name || idea, 420);
                } catch (err) {
                  setAiCharError(err instanceof Error ? err.message : String(err));
                } finally {
                  setAiCharAssisting(false);
                }
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span>Nome Completo *</span>
                <input
                  required
                  value={editingChar.name}
                  onChange={(e) => setEditingChar({ ...editingChar, name: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1">
                <span>Nome de Exibição no Chat *</span>
                <input
                  required
                  value={editingChar.displayName}
                  onChange={(e) => setEditingChar({ ...editingChar, displayName: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1">
                <span>Tipo de Controle</span>
                <select
                  value={editingChar.controlType}
                  onChange={(e) =>
                    setEditingChar({ ...editingChar, controlType: e.target.value as CharacterControlType })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                >
                  {(Object.keys(CONTROL_TYPE_LABELS) as CharacterControlType[]).map((k) => (
                    <option key={k} value={k}>
                      {CONTROL_TYPE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="space-y-1">
                <span>Avatar (URL ou predefinição)</span>
                <div className="flex gap-1.5">
                  <input
                    value={editingChar.avatarUrl || ''}
                    onChange={(e) => setEditingChar({ ...editingChar, avatarUrl: e.target.value })}
                    className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setEditingChar({ ...editingChar, avatarUrl: ASSET_KAEL_AVATAR })}
                    className="px-2 rounded-lg border border-[var(--border-subtle)] text-[11px] cursor-pointer"
                  >
                    Kael
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingChar({ ...editingChar, avatarUrl: ASSET_LYRA_AVATAR })}
                    className="px-2 rounded-lg border border-[var(--border-subtle)] text-[11px] cursor-pointer"
                  >
                    Lyra
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingChar({ ...editingChar, avatarUrl: ASSET_REN_AVATAR })}
                    className="px-2 rounded-lg border border-[var(--border-subtle)] text-[11px] cursor-pointer"
                  >
                    Ren
                  </button>
                </div>
              </div>
            </div>

            <fieldset className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <legend className="text-xs font-semibold text-violet-400">Identificação</legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {(
                  [
                    ['nicknames', 'Apelidos'],
                    ['age', 'Idade'],
                    ['birthDate', 'Nascimento'],
                    ['gender', 'Gênero'],
                    ['species', 'Espécie'],
                    ['nationality', 'Origem'],
                    ['occupation', 'Ocupação'],
                    ['affiliation', 'Afiliação'],
                    ['role', 'Papel na História'],
                    ['hierarchy', 'Hierarquia'],
                    ['currentStatus', 'Status Atual'],
                    ['firstAppearance', '1ª Aparição'],
                  ] as const
                ).map(([key, label]) => (
                  <input
                    key={key}
                    placeholder={label}
                    value={editingChar.identification[key] || ''}
                    onChange={(e) =>
                      setEditingChar({
                        ...editingChar,
                        identification: { ...editingChar.identification, [key]: e.target.value },
                      })
                    }
                    className="min-h-[38px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <legend className="text-xs font-semibold text-violet-400">Aparência Física</legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {(
                  [
                    ['height', 'Altura'],
                    ['weight', 'Peso'],
                    ['build', 'Porte físico'],
                    ['skinTone', 'Tom de pele'],
                    ['hair', 'Cabelos'],
                    ['eyes', 'Olhos'],
                    ['face', 'Rosto'],
                    ['marks', 'Marcas'],
                    ['scars', 'Cicatrizes'],
                    ['attire', 'Vestimenta'],
                    ['accessories', 'Acessórios'],
                    ['distinctiveFeatures', 'Traços distintivos'],
                  ] as const
                ).map(([key, label]) => (
                  <input
                    key={key}
                    placeholder={label}
                    value={editingChar.appearance[key] || ''}
                    onChange={(e) =>
                      setEditingChar({
                        ...editingChar,
                        appearance: { ...editingChar.appearance, [key]: e.target.value },
                      })
                    }
                    className="min-h-[38px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <legend className="text-xs font-semibold text-violet-400">Personalidade & Fala</legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {(
                  [
                    ['dominantTraits', 'Traços dominantes'],
                    ['virtues', 'Virtudes'],
                    ['flaws', 'Defeitos'],
                    ['fears', 'Medos'],
                    ['insecurities', 'Inseguranças'],
                    ['desires', 'Desejos'],
                    ['motivations', 'Motivações'],
                    ['values', 'Valores'],
                    ['principles', 'Princípios'],
                    ['beliefs', 'Crenças'],
                    ['temperament', 'Temperamento'],
                    ['habits', 'Hábitos'],
                    ['quirks', 'Manias'],
                    ['bodyLanguage', 'Linguagem corporal'],
                    ['mannerisms', 'Maneirismos'],
                    ['speechPattern', 'Forma de falar'],
                    ['socialBehavior', 'Comportamento social'],
                    ['conflictBehavior', 'Em conflito'],
                  ] as const
                ).map(([key, label]) => (
                  <input
                    key={key}
                    placeholder={label}
                    value={editingChar.personality[key] || ''}
                    onChange={(e) =>
                      setEditingChar({
                        ...editingChar,
                        personality: { ...editingChar.personality, [key]: e.target.value },
                      })
                    }
                    className="min-h-[38px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <legend className="text-xs font-semibold text-violet-400">História & Segredos</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {(
                  [
                    ['biography', 'Biografia'],
                    ['childhood', 'Infância'],
                    ['family', 'Família'],
                    ['education', 'Formação'],
                    ['experiences', 'Experiências'],
                    ['traumas', 'Traumas'],
                    ['achievements', 'Conquistas'],
                    ['secrets', 'Segredos'],
                    ['goals', 'Objetivos'],
                    ['importantEvents', 'Eventos importantes'],
                  ] as const
                ).map(([key, label]) => (
                  <textarea
                    key={key}
                    rows={2}
                    placeholder={label}
                    value={editingChar.history[key] || ''}
                    onChange={(e) =>
                      setEditingChar({
                        ...editingChar,
                        history: { ...editingChar.history, [key]: e.target.value },
                      })
                    }
                    className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                ))}
              </div>
            </fieldset>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingChar(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingChar}
                className="min-h-[44px] px-5 rounded-xl bg-violet-600 text-white text-xs font-medium cursor-pointer"
              >
                {savingChar ? 'Salvando...' : 'Salvar Personagem'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Relacionamento */}
      {relModalOpen && editingRel && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveRelationship(editingRel, isNewRel);
              setRelModalOpen(false);
            }}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold font-display">
              {isNewRel ? 'Nova Relação entre Personagens' : 'Editar Relação'}
            </h3>

            {isNewRel && (
              <label className="block space-y-1">
                <span>Personagem Alvo</span>
                <select
                  value={editingRel.targetCharacterId}
                  onChange={(e) =>
                    setEditingRel({ ...editingRel, targetCharacterId: e.target.value })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  {characters
                    .filter((c) => c.id !== activeChar?.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.displayName}
                      </option>
                    ))}
                </select>
              </label>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span>Tipo de Relação</span>
                <input
                  required
                  value={editingRel.relationType}
                  onChange={(e) => setEditingRel({ ...editingRel, relationType: e.target.value })}
                  className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </label>
              <label className="space-y-1">
                <span>Estado Atual</span>
                <input
                  required
                  value={editingRel.currentState}
                  onChange={(e) => setEditingRel({ ...editingRel, currentState: e.target.value })}
                  className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span>Proximidade ({editingRel.closeness}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={editingRel.closeness}
                  onChange={(e) =>
                    setEditingRel({ ...editingRel, closeness: Number(e.target.value) })
                  }
                  className="w-full accent-violet-500"
                />
              </label>
              <label className="space-y-1">
                <span>Confiança ({editingRel.trust}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={editingRel.trust}
                  onChange={(e) => setEditingRel({ ...editingRel, trust: Number(e.target.value) })}
                  className="w-full accent-emerald-500"
                />
              </label>
            </div>

            <input
              placeholder="Sentimentos conhecidos..."
              value={editingRel.knownFeelings || ''}
              onChange={(e) => setEditingRel({ ...editingRel, knownFeelings: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              placeholder="Informações ocultas entre ambos..."
              value={editingRel.hiddenInfo || ''}
              onChange={(e) => setEditingRel({ ...editingRel, hiddenInfo: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              placeholder="Conflitos ativos..."
              value={editingRel.conflicts || ''}
              onChange={(e) => setEditingRel({ ...editingRel, conflicts: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <textarea
              rows={2}
              placeholder="Histórico e evolução da relação..."
              value={editingRel.history || ''}
              onChange={(e) => setEditingRel({ ...editingRel, history: e.target.value })}
              className="w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRelModalOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-violet-600 text-white font-medium cursor-pointer"
              >
                Salvar Relação
              </button>
            </div>
          </form>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(confirmDeleteChar)}
        title={`Excluir "${confirmDeleteChar?.name || ''}"?`}
        description="Esta ação remove o personagem selecionado deste universo."
        confirmLabel="Excluir personagem"
        danger
        onCancel={() => setConfirmDeleteChar(null)}
        onConfirm={async () => {
          if (confirmDeleteChar) {
            await onDeleteCharacter(confirmDeleteChar.id);
          }
          setConfirmDeleteChar(null);
        }}
      />
    </div>
  );
};
