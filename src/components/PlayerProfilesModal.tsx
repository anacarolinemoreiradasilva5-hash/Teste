import React, { useState } from 'react';
import { Check, Edit3, Plus, Trash2, UserCheck, X } from 'lucide-react';
import { Campaign, PlayerProfile } from '../types/rpg';
import { makeId } from '../lib/firestoreService';

interface PlayerProfilesModalProps {
  uid: string;
  playerProfiles: PlayerProfile[];
  campaign?: Campaign | null;
  onSavePlayerProfile: (profile: PlayerProfile, isNew: boolean) => Promise<void>;
  onDeletePlayerProfile: (profileId: string) => Promise<void>;
  onAssignToCampaign?: (campaign: Campaign, playerProfileId: string) => Promise<void>;
  onClose: () => void;
}

const ACCENT_PRESETS = ['#8B5CF6', '#EC4899', '#10B981', '#F59E0B', '#38BDF8', '#EF4444'];

export const PlayerProfilesModal: React.FC<PlayerProfilesModalProps> = ({
  uid,
  playerProfiles,
  campaign,
  onSavePlayerProfile,
  onDeletePlayerProfile,
  onAssignToCampaign,
  onClose,
}) => {
  const [editing, setEditing] = useState<PlayerProfile | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const startCreate = () => {
    setErrorMsg(null);
    setIsNew(true);
    setEditing({
      id: makeId('plr'),
      ownerId: uid,
      name: '',
      playerAlias: '',
      playStyle: '',
      preferences: '',
      bio: '',
      accentColor: '#8B5CF6',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSavePlayerProfile(editing, isNew);
      if (isNew && campaign && onAssignToCampaign) {
        await onAssignToCampaign(campaign, editing.id);
      }
      setEditing(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-violet-500/30 bg-[var(--bg-surface)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold font-display flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-violet-400 shrink-0" />
              <span>Perfis do Jogador</span>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">
              {campaign
                ? `Selecione ou crie um perfil de jogador para a campanha "${campaign.name}".`
                : 'Crie e gerencie múltiplos perfis de jogador para usar em suas campanhas.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de perfis do jogador"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300">
              {errorMsg}
            </div>
          )}

          {editing ? (
            <form onSubmit={handleSubmit} className="space-y-3 p-4 rounded-2xl border border-violet-500/30 bg-[var(--bg-surface-alt)]">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold font-display">
                  {isNew ? 'Novo Perfil de Jogador' : `Editar Perfil: ${editing.name}`}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="text-[var(--text-secondary)] hover:underline cursor-pointer"
                >
                  Voltar à lista
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span>Nome do Perfil do Jogador *</span>
                  <input
                    required
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    placeholder="Ex.: Investigador Tático, Cronista Poético..."
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span>Assinatura / Apelido em Mesa</span>
                  <input
                    value={editing.playerAlias || ''}
                    onChange={(e) => setEditing({ ...editing, playerAlias: e.target.value })}
                    placeholder="Como deseja ser identificado nas sessões"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span>Estilo de Jogo & Interpretação</span>
                <input
                  value={editing.playStyle || ''}
                  onChange={(e) => setEditing({ ...editing, playStyle: e.target.value })}
                  placeholder="Ex.: Foco em intriga política, escolhas difíceis e diálogos realistas"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </label>

              <label className="block space-y-1">
                <span>Preferências e Limites Narrativos</span>
                <textarea
                  rows={2}
                  value={editing.preferences || ''}
                  onChange={(e) => setEditing({ ...editing, preferences: e.target.value })}
                  placeholder="Temas favoritos, ritmo de combate vs. interpretação, limites..."
                  className="w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </label>

              <label className="block space-y-1">
                <span>Notas / Biografia do Perfil</span>
                <textarea
                  rows={2}
                  value={editing.bio || ''}
                  onChange={(e) => setEditing({ ...editing, bio: e.target.value })}
                  placeholder="Detalhes extras deste perfil de jogador..."
                  className="w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </label>

              <div className="space-y-1.5">
                <span>Cor de Identificação</span>
                <div className="flex items-center gap-2">
                  {ACCENT_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditing({ ...editing, accentColor: c })}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        editing.accentColor === c ? 'border-white scale-110' : 'border-transparent opacity-75'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium cursor-pointer"
                >
                  {saving ? 'Salvando...' : isNew && campaign ? 'Criar e Vincular' : 'Salvar Perfil'}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[var(--text-secondary)]">
                  {playerProfiles.length}{' '}
                  {playerProfiles.length === 1 ? 'perfil cadastrado' : 'perfis cadastrados'}
                </p>
                <button
                  type="button"
                  onClick={startCreate}
                  className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Novo Perfil de Jogador</span>
                </button>
              </div>

              {playerProfiles.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-[var(--border-subtle)] text-center space-y-2">
                  <p className="text-sm font-medium">Nenhum perfil de jogador criado ainda</p>
                  <p className="text-[var(--text-secondary)]">
                    Crie quantos perfis de jogador desejar para alternar estilos e personas entre campanhas.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {playerProfiles.map((prof) => {
                    const isLinked = Boolean(campaign && campaign.playerProfileId === prof.id);
                    return (
                      <div
                        key={prof.id}
                        className={`p-4 rounded-xl border transition-colors space-y-2 ${
                          isLinked
                            ? 'border-violet-500 bg-violet-500/10'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: prof.accentColor || '#8B5CF6' }}
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate">{prof.name}</p>
                              {prof.playerAlias && (
                                <p className="text-[11px] text-violet-400 truncate">
                                  Apelido: {prof.playerAlias}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {campaign && onAssignToCampaign && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onAssignToCampaign(campaign, isLinked ? '' : prof.id);
                                }}
                                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                                  isLinked
                                    ? 'bg-violet-600 text-white'
                                    : 'border border-violet-500/40 text-violet-300 hover:bg-violet-600 hover:text-white'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{isLinked ? 'Vinculado' : 'Usar na Campanha'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Editar ${prof.name}`}
                              onClick={() => {
                                setIsNew(false);
                                setErrorMsg(null);
                                setEditing(prof);
                              }}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:border-violet-500/40 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Excluir ${prof.name}`}
                              onClick={async () => {
                                if (campaign && campaign.playerProfileId === prof.id && onAssignToCampaign) {
                                  await onAssignToCampaign(campaign, '');
                                }
                                await onDeletePlayerProfile(prof.id);
                              }}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {prof.playStyle && (
                          <p className="text-[var(--text-secondary)]">
                            <strong className="text-[var(--text-primary)]">Estilo:</strong> {prof.playStyle}
                          </p>
                        )}
                        {prof.preferences && (
                          <p className="text-[var(--text-secondary)]">
                            <strong className="text-[var(--text-primary)]">Preferências:</strong> {prof.preferences}
                          </p>
                        )}
                        {prof.bio && (
                          <p className="text-[var(--text-secondary)]">{prof.bio}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
