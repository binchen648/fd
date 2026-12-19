import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GrailCeremony } from './grail-victory';
import './v3-grail-victory.css';

const PARTICLE_COUNT = 30;

/** Deterministic spark layout so the ceremony renders identically every time (no Math.random). */
const PARTICLES = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
  const angle = (i * 137.508) % 360;
  return {
    left: 8 + ((i * 29) % 84),
    delay: ((i * 0.37) % 3.2).toFixed(2),
    duration: (3.6 + ((i * 0.53) % 2.4)).toFixed(2),
    drift: Math.round(Math.sin((angle * Math.PI) / 180) * 46),
    size: 3 + (i % 4),
  };
});

function GrailChalice({ cracked }: { cracked: boolean }) {
  return (
    <svg className="v3-grail__chalice" viewBox="0 0 160 200" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="grail-gold" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#95602c" />
          <stop offset=".16" stopColor="#ffe58b" />
          <stop offset=".29" stopColor="#fffbe1" />
          <stop offset=".47" stopColor="#df9e36" />
          <stop offset=".72" stopColor="#9a521e" />
          <stop offset=".92" stopColor="#ffdf79" />
          <stop offset="1" stopColor="#9a6a16" />
        </linearGradient>
        <radialGradient id="grail-liquid" cx="0.5" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#fffbe8" stopOpacity="0.95" />
          <stop offset="1" stopColor="#f6c64f" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M30 56C-6 25 1 96 57 100M130 56C166 25 159 96 103 100" fill="none" stroke="url(#grail-gold)" strokeWidth="7" />
      <path
        d="M24 40 Q24 112 80 124 Q136 112 136 40 Z"
        fill="url(#grail-gold)"
        stroke="#5b3d0a"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M72 124 L72 160 Q72 170 56 178 L104 178 Q88 170 88 160 L88 124 Z" fill="url(#grail-gold)" stroke="#5b3d0a" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="44" y="178" width="72" height="12" rx="5" fill="url(#grail-gold)" stroke="#5b3d0a" strokeWidth="2.5" />
      <path d="M40 58 Q44 100 78 114" fill="none" stroke="#fffbe8" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="80" cy="40" rx="56" ry="9" fill="#83401e" stroke="#ffe897" strokeWidth="3" />
      {!cracked && <ellipse className="v3-grail__liquid" cx="80" cy="39" rx="56" ry="9" fill="url(#grail-liquid)" />}
      <path d="M26 57Q80 75 134 57M33 82Q80 103 127 82M51 178H109" stroke="#ffeb9b" strokeWidth="3" fill="none" />
      <path d="M80 56L96 78 80 107 64 78Z" fill="#642919" stroke="#ffe6a0" strokeWidth="3" />
      <path d="M80 64L90 78 80 96 70 78Z" fill={cracked ? '#24192f' : '#ef5631'} />
      <path d="M80 64L80 79 70 78Z" fill="#fff1ba" />
      <path d="M80 116L94 132 80 148 66 132Z" fill="url(#grail-gold)" stroke="#ffecaa" />
      {cracked && (
        <path d="M92 40 L84 66 L98 82 L86 112" fill="none" stroke="#20150a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

export interface V3GrailVictoryOverlayProps {
  ceremony: GrailCeremony;
  reduceMotion?: boolean;
  /** Animation speed multiplier (1 = normal). 0 behaves like reduced motion. */
  speed?: number;
  onClose: () => void;
}

/**
 * Final-battle victory ceremony: announces who lifted the Holy Grail.
 * Purely presentational — driven by authoritative `outcome` + `finalRanking`,
 * never blocks Runtime commands, dismissible with the button or Esc.
 */
export function V3GrailVictoryOverlay({ ceremony, reduceMotion = false, speed = 1, onClose }: V3GrailVictoryOverlayProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [skipped, setSkipped] = useState(false);
  const [finished, setFinished] = useState(false);
  const motionOff = skipped || reduceMotion || speed === 0;
  const overflow = ceremony.kind === 'grail_overflow';
  const scale = motionOff ? 1 : 1 / Math.max(0.25, speed);

  useLayoutEffect(() => {
    const el = dialog.current!;
    if (el.showModal) el.showModal();
    else el.open = true;
    closeRef.current?.focus({ preventScroll: true });
    return () => el.close?.();
  }, []);

  // Keep the listener stable across parent re-renders (Runtime updates) so focus is never re-stolen.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <dialog ref={dialog}
      className={`v3-grail${overflow ? ' is-overflow' : ''}${ceremony.viewerWon ? ' is-viewer-win' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={ceremony.headlineZh}
      data-grail-ceremony={ceremony.kind}
      data-motion={motionOff ? 'off' : 'on'}
      style={{ ['--grail-t' as string]: String(scale) }}
    >
      <div className="v3-grail__fx" aria-hidden="true">
        <div className="v3-grail__backdrop" />

        <div className="v3-grail__sparks">
          {!overflow &&
            PARTICLES.map((p, i) => (
              <i
                key={i}
                style={{
                  left: `${p.left}%`,
                  width: p.size,
                  height: p.size,
                  animationDelay: `-${Number(p.delay) * scale}s`,
                  animationDuration: `${Number(p.duration) * scale}s`,
                  ['--drift' as string]: `${p.drift}px`,
                }}
              />
            ))}
        </div>
      </div>

      <div className="v3-grail__stage" onAnimationEnd={event => {
        const last = ceremony.standings.length
          ? '.v3-grail__standings li:last-child'
          : '.v3-grail__winner:last-child, .v3-grail__overflow-note';
        if ((event.target as Element).matches(last)) {
          if (document.activeElement?.classList.contains('v3-grail__skip')) closeRef.current?.focus();
          setFinished(true);
        }
      }}>
        <section className="v3-grail__hero">
          <div className="v3-grail__crest">
            <div className="v3-grail__rays" aria-hidden="true" />
            <div className="v3-grail__seal" aria-hidden="true" />
            <div className="v3-grail__halo" aria-hidden="true" />
            <GrailChalice cracked={overflow} />
          </div>

          <p className="v3-grail__kicker">圣 杯 战 争  ·  终 幕</p>
          <h2 className="v3-grail__title" aria-label={ceremony.headlineZh}>
            {overflow ? '圣杯溢出' : ceremony.kind === 'co_winners' ? '圣杯共鸣' : '圣杯归属'}
          </h2>
          <p className="v3-grail__reason">{ceremony.reasonZh}</p>
          {!overflow && <p className="v3-grail__self">
            {ceremony.kind === 'co_winners' ? '共同捧杯' : ceremony.viewerWon ? '你捧起了圣杯！' : '捧杯者'}
          </p>}

          {overflow ? (
            <p className="v3-grail__overflow-note">
              {ceremony.tiedTopLabels.length > 0
                ? `顶端并列：${ceremony.tiedTopLabels.join('、')}。圣杯无人可得。`
                : '圣杯溢出，本场无人捧杯。'}
            </p>
          ) : (
            <div className="v3-grail__winners" data-count={ceremony.winners.length}>
              {ceremony.winners.map((winner) => (
                <article key={winner.playerId} className={`v3-grail__winner${winner.isSelf ? ' is-self' : ''}`} data-winner-id={winner.playerId}>
                  <div className="v3-grail__portrait">
                    {winner.imageUrl ? <img src={winner.imageUrl} alt="" draggable={false} /> : <span>{winner.masterName.slice(0, 1)}</span>}
                  </div>
                  <div className="v3-grail__winner-text">
                    <strong>{winner.label}</strong>
                    <span>
                      {winner.masterName}
                      {winner.servantName ? ` · ${winner.servantName}` : ''}
                    </span>
                    {winner.vp !== undefined && <em>战果 {winner.vp}</em>}
                  </div>
                </article>
              ))}
            </div>
          )}

        </section>
        {ceremony.standings.length > 0 && (
          <section className="v3-grail__ledger">
            <h3>终局排名</h3>
            <div className="v3-grail__columns"><span>名次</span><span>玩家</span><span>御主</span><span>战果</span></div>
            <ol className="v3-grail__standings" aria-label="终局排名">
              {ceremony.standings.slice(0, 7).map((entry, i) => (
                <li style={{ ['--row' as string]: i }} key={entry.playerId} className={`${entry.isWinner ? 'is-winner' : ''}${entry.isSelf ? ' is-self' : ''}`}>
                  <b>{entry.rank}</b>
                  <span>
                    {entry.label}
                    {entry.isSelf && entry.label !== '你' && <i className="v3-grail__you"> ·你</i>}
                  </span>
                  <small>{entry.masterName}</small>
                  <em>{entry.vp}</em>
                </li>
              ))}
            </ol>
          </section>
        )}

      </div>
      <footer className="v3-grail__actions">
        {!motionOff && !finished && <button type="button" className="v3-grail__skip" onClick={() => {
          setSkipped(true);
          closeRef.current?.focus();
        }}>跳过动画</button>}
        <button ref={closeRef} type="button" className="v3-grail__close" onClick={onClose}>
          查看终局牌桌
        </button>
      </footer>
    </dialog>
  );
}

/** Small persistent entry shown after the ceremony is dismissed (or when joining an already-ended room). */
export function V3GrailReplayButton({ ceremony, onOpen }: { ceremony: GrailCeremony; onOpen: () => void }) {
  return (
    <button
      type="button"
      className={`v3-grail-replay${ceremony.kind === 'grail_overflow' ? ' is-overflow' : ''}`}
      onClick={onOpen}
      title={ceremony.headlineZh}
    >
      <span aria-hidden="true">✧</span> {ceremony.kind === 'grail_overflow' ? '圣杯溢出' : '查看捧杯'}
    </button>
  );
}
