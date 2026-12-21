import type { Qcm } from '../domain/types';
import { AUCUNE_INDEX, AUCUNE_LABEL, ZONE_LABEL } from '../domain/types';
import { Icon } from './icons';

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface Props {
  q: Qcm;
  contexte: string;
  /** Indices cochés (0-3), ou [4] pour « aucune » (exclusive). */
  selected: number[];
  revealed: boolean;
  onSelect?: (i: number) => void;
}

/** Carte question, même interface sobre que Nebila Prépa. */
export default function QuestionCard({ q, contexte, selected, revealed, onSelect }: Props) {
  return (
    <>
      <div className="q-context">
        <b>{ZONE_LABEL[q.zone]}</b>{contexte ? ` · ${contexte}` : ''}
      </div>
      <p className="statement" style={{ marginTop: 8 }}>{q.question}</p>
      {!revealed && (
        <p className="q-consigne">Choisis toutes les réponses justes.</p>
      )}
      {[...q.propositions, AUCUNE_LABEL].map((prop, i) => {
        let cls = 'opt';
        let mark: string | null = null;
        const coche = selected.includes(i);
        const juste = i === AUCUNE_INDEX
          ? q.bonnesReponses.length === 0
          : q.bonnesReponses.includes(i);
        if (revealed) {
          if (juste) { cls += ' good'; mark = 'check'; }
          else if (coche) { cls += ' bad'; mark = 'x'; }
          else cls += ' dim';
        } else if (coche) cls += ' sel';
        const aucune = i === AUCUNE_INDEX;
        return (
          <button key={i} className={cls + (aucune ? ' opt-none' : '')}
            disabled={revealed || !onSelect}
            aria-pressed={coche} onClick={() => onSelect?.(i)}>
            <span className={aucune ? 'letter none-letter' : 'letter'}>
              {aucune ? '—' : LETTERS[i]}
            </span>
            <span className="opt-body">{prop}</span>
            {mark && <span className="mark"><Icon name={mark} /></span>}
          </button>
        );
      })}
    </>
  );
}

const RING_TONES: Record<string, [string, string]> = {
  excellent: ['#17806a', '#0a3d34'],
  'tres-bien': ['#2e8a63', '#0e5546'],
  bien: ['#7ba05b', '#3f6b45'],
  'en-progres': ['#d8b26a', '#c98a2d'],
  debut: ['#e0c184', '#b98a3e'],
};

/** Anneau de score du bilan, même composant que Nebila Prépa. */
export function Ring({ pctVal, size, label, sub, tone }: {
  pctVal: number; size: number; label: string; sub: string; tone?: string;
}) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const [from, to] = RING_TONES[tone ?? ''] ?? RING_TONES.excellent;
  const gradId = `ringGrad-${tone ?? 'excellent'}`;
  return (
    <div className={`ring${tone ? ` tone-${tone}` : ''}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 118 118" style={{ width: size, height: size }} aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={from} />
            <stop offset="100%" stopColor={to} />
          </linearGradient>
        </defs>
        <circle className="track" cx="59" cy="59" r={r} />
        <circle className="prog" cx="59" cy="59" r={r}
          stroke={`url(#${gradId})`} strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(100, pctVal)) / 100)} />
      </svg>
      <div className="center">
        <span className="pct">{label}</span>
        <span className="pct-l">{sub}</span>
      </div>
    </div>
  );
}
