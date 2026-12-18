import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface AIAssistBarProps {
  title?: string;
  placeholder: string;
  buttonLabel?: string;
  loading: boolean;
  error?: string | null;
  onGenerate: (prompt: string) => Promise<void>;
}

export const AIAssistBar: React.FC<AIAssistBarProps> = ({
  title = 'Criar ou preencher com auxílio da IA',
  placeholder,
  buttonLabel = 'Gerar com IA',
  loading,
  error,
  onGenerate,
}) => {
  const [prompt, setPrompt] = useState('');

  const triggerGenerate = async () => {
    if (!prompt.trim() || loading) return;
    await onGenerate(prompt.trim());
  };

  return (
    <div className="p-3.5 rounded-xl border border-violet-500/30 bg-violet-500/10 space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-300">
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        <span>{title}</span>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              triggerGenerate();
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-h-[40px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)]"
        />
        <button
          type="button"
          disabled={loading || !prompt.trim()}
          onClick={triggerGenerate}
          className="min-h-[40px] px-4 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Sparkles className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Gerando...' : buttonLabel}</span>
        </button>
      </div>
      {error && <p className="text-[11px] text-rose-300">{error}</p>}
    </div>
  );
};
