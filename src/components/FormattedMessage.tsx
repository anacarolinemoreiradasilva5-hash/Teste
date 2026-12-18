import React from 'react';
import { Dices } from 'lucide-react';

interface FormattedMessageProps {
  text: string;
  accentColor?: string;
}

const INLINE_TOKEN_RE =
  /(\[Rolagem\s+\d*d(\d+)\s*=\s*(\d+)\])|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(`[^`\n]+`)/g;

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let tokenIndex = 0;
  INLINE_TOKEN_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = INLINE_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }

    const full = match[0];
    const key = `${keyPrefix}-${tokenIndex++}`;

    if (match[1]) {
      const sides = Number(match[2]);
      const result = Number(match[3]);
      const isCritMax = sides >= 4 && result === sides;
      const isCritMin = sides >= 4 && result === 1;
      const badgeTone = isCritMax
        ? 'border-emerald-500/60 bg-emerald-500/20 text-inherit'
        : isCritMin
          ? 'border-rose-500/60 bg-rose-500/20 text-inherit'
          : 'border-violet-400/55 bg-violet-500/20 text-inherit';

      nodes.push(
        <span
          key={key}
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 mx-0.5 my-0.5 rounded-full border font-mono-tabular text-[0.84em] font-semibold align-baseline ${badgeTone}`}
        >
          <Dices className="w-3.5 h-3.5 shrink-0 opacity-90" />
          <span>1d{sides}</span>
          <span className="opacity-65">=</span>
          <span className="font-bold">{result}</span>
          {isCritMax && <span className="text-[0.82em] opacity-90">Crítico</span>}
          {isCritMin && <span className="text-[0.82em] opacity-90">Falha</span>}
        </span>
      );
    } else if (match[4]) {
      nodes.push(
        <strong key={key} className="font-bold">
          {full.slice(2, -2)}
        </strong>
      );
    } else if (match[5]) {
      nodes.push(
        <em key={key} className="italic opacity-90">
          {full.slice(1, -1)}
        </em>
      );
    } else if (match[6]) {
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded-md bg-black/15 dark:bg-white/10 font-mono-tabular text-[0.88em]"
        >
          {full.slice(1, -1)}
        </code>
      );
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes;
}

export const FormattedMessage: React.FC<FormattedMessageProps> = ({
  text,
  accentColor = '#B48CFF',
}) => {
  const lines = text.split('\n');

  return (
    <div className="space-y-1.5 break-words">
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();

        if (!trimmed) {
          return <div key={idx} className="h-1.5" aria-hidden="true" />;
        }

        if (trimmed.startsWith('>')) {
          const content = trimmed.replace(/^>\s?/, '');
          return (
            <blockquote
              key={idx}
              className="pl-3 pr-2.5 py-1.5 my-1 rounded-r-xl border-l-2 bg-black/10 dark:bg-white/8 text-[0.94em] opacity-95"
              style={{ borderLeftColor: accentColor }}
            >
              {renderInline(content, `q-${idx}`)}
            </blockquote>
          );
        }

        if (trimmed.startsWith('— ') || trimmed.startsWith('– ') || trimmed.startsWith('—')) {
          return (
            <p
              key={idx}
              className="pl-2.5 border-l-2 leading-relaxed"
              style={{ borderLeftColor: `${accentColor}99` }}
            >
              {renderInline(rawLine, `d-${idx}`)}
            </p>
          );
        }

        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-[1.02em] font-bold font-display pt-1">
              {renderInline(trimmed.slice(4), `h3-${idx}`)}
            </h4>
          );
        }

        return (
          <p key={idx} className="leading-relaxed">
            {renderInline(rawLine, `p-${idx}`)}
          </p>
        );
      })}
    </div>
  );
};
