import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, BookOpen, Compass, Layers, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import vesperWireframeImg from '../assets/images/vesper_wireframe_topography_1797548236252.jpg';
import { VesperMark } from './VesperMark';

export const LoginScreen: React.FC<{ platformName?: string }> = ({
  platformName = 'Nyxis Chronicles',
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(
        msg.includes('popup-closed')
          ? 'Janela de login fechada antes da conclusão.'
          : `Não foi possível autenticar com o Google: ${msg}`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0712] bg-vesper-aura text-[#F1ECFF] flex flex-col lg:flex-row">
      <div className="relative lg:w-1/2 min-h-[300px] lg:min-h-screen overflow-hidden bg-[#110D1D]">
        {!imgFailed && (
          <img
            src={vesperWireframeImg}
            alt="Topografia violeta em wireframe sob céu obsidiana"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0712] via-[#0A0712]/60 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-[#0A0712]/50 lg:to-[#0A0712]" />
        <div className="relative z-10 h-full flex flex-col justify-between p-6 sm:p-10 lg:p-12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#17112B]/90 border border-[#B48CFF]/25 flex items-center justify-center">
              <VesperMark className="w-6 h-6" />
            </div>
            <span className="text-base font-bold font-display tracking-tight text-[#F1ECFF]">
              {platformName}
            </span>
          </div>

          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#B48CFF] mb-2">
              Estúdio Narrativo & RPG com IA
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display text-[#F1ECFF] leading-tight">
              O que a sua mesa vai fazer hoje?
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[#A79CC9] max-w-md leading-relaxed">
              Construa universos ficcionais independentes, administre campanhas extensas e interprete personagens com memória persistente.
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold font-display text-[#F1ECFF]">
              Acesse seu acervo narrativo
            </h2>
            <p className="text-sm text-[#A79CC9] leading-relaxed">
              Seus universos, personagens, memórias e ramificações de história são salvos na nuvem com isolamento estrito por conta.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <Layers className="w-5 h-5 text-[#B48CFF] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-[#F1ECFF]">Isolamento absoluto entre universos</p>
                <p className="text-xs text-[#A79CC9]">Cada mundo mantém memórias, regras, cronologia e enciclopédia próprias.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#B48CFF] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-[#F1ECFF]">Autonomia protegida do jogador</p>
                <p className="text-xs text-[#A79CC9]">A IA nunca decide falas, pensamentos ou escolhas do seu personagem sem permissão.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <BookOpen className="w-5 h-5 text-[#B48CFF] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-[#F1ECFF]">Personalização visual e ramificações</p>
                <p className="text-xs text-[#A79CC9]">Configure balões por personagem, estilo literário e crie linhas alternativas.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Compass className="w-5 h-5 text-[#B48CFF] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-[#F1ECFF]">Múltiplos provedores de IA + Cenas</p>
                <p className="text-xs text-[#A79CC9]">Alterne entre Gemini, OpenRouter, Groq ou endpoints compatíveis e gere cenas.</p>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#8B3DFF] hover:bg-[#7A2CF0] disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <span>{loading ? 'Conectando...' : 'Entrar com Google'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
