import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full' | 'tile';
  onInstalled?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  onInstalled,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) onInstalled?.();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'tile' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="col-span-2 min-h-[50px] px-4 rounded-2xl border border-[#8B3DFF]/40 bg-[#8B3DFF]/12 hover:bg-[#8B3DFF] hover:text-white text-xs font-semibold text-[var(--accent-lavender)] flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{isIOS ? 'Instalar no iPhone / iPad' : 'Instalar App no Celular'}</span>
        </button>
      ) : variant === 'full' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isIOS ? 'Instalar no iOS' : 'Instalar App'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleInstallClick}
          title={isIOS ? 'Como instalar no iPhone / iPad' : 'Instalar Nyxis Chronicles como app'}
          className="hidden sm:inline-flex min-h-[36px] px-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:border-[#8B3DFF]/50 text-xs font-medium text-[var(--text-primary)] items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5 text-[var(--accent-lavender)] shrink-0" />
          <span className="hidden md:inline">Instalar</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-[var(--border-subtle)] mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[var(--accent-lavender)]" />
                <h3 className="text-base font-bold font-display">Instalar no iPhone / iPad</h3>
              </div>
              <button
                type="button"
                aria-label="Fechar guia"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-alt)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-lavender)] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  Toque no botão <strong className="text-[var(--text-primary)] inline-flex items-center gap-1"><Share className="w-3 h-3" /> Compartilhar</strong> na barra do Safari.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-lavender)] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  Role as opções e toque em <strong className="text-[var(--text-primary)]">Adicionar à Tela de Início</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-lavender)] font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span>
                  Confirme tocando em <strong className="text-[var(--text-primary)]">Adicionar</strong> para abrir o Nyxis em tela cheia.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] text-white text-xs font-semibold cursor-pointer"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[calc(82px+env(safe-area-inset-bottom))] lg:bottom-5 left-3 sm:left-5 z-[68] px-3.5 py-2 rounded-2xl border border-amber-500/50 bg-amber-950/90 text-amber-100 backdrop-blur-md shadow-xl flex items-center gap-2 text-xs font-medium"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
      <span>Modo offline — exibindo recursos em cache.</span>
    </div>
  );
};
