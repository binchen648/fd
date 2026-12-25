import { useEffect, useRef, useState } from 'react';
import { animationManager, type AnimationManager } from './AnimationManager';
import { clampBezierPoints, getStageTransform, viewportRectToStageRect } from './stage-coords';
import type {
  AnimationSettings,
  CardFlightVfxItem,
  CausalLinkTone,
  CausalLinkVfxItem,
  CommandSpellBurstItem,
  FdResourceKind,
  MergedResourceFloater,
  MoonCellVfxItem,
  SkillEffectFeedbackItem,
  TrueNameCutInItem,
} from './vfx-types';
import './vfx.css';

const RESOURCE_LABEL: Record<FdResourceKind, string> = {
  MANA: '魔力',
  VP: '战果',
  POWER: '威力',
};

const TONE_COLORS: Record<CausalLinkTone, { glow: string; core: string }> = {
  BUFF: { glow: 'rgba(250, 204, 21, 0.65)', core: '#fef08a' },
  DEBUFF: { glow: 'rgba(239, 68, 68, 0.72)', core: '#fecaca' },
  SITUATION: { glow: 'rgba(192, 132, 252, 0.72)', core: '#f3e8ff' },
};

interface MeasuredArc {
  id: string;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  x2: number;
  y2: number;
  tone: CausalLinkTone;
}

interface MeasuredRect {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  tone: CausalLinkTone;
  label?: string;
}

function getAnchorCenter(selector: string): { x: number; y: number } | null {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const raw = el.getBoundingClientRect();
  if (raw.width === 0 && raw.height === 0) return null;
  const rect = viewportRectToStageRect(raw);
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function getAnchorRect(selector: string): { left: number; top: number; width: number; height: number } | null {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const raw = el.getBoundingClientRect();
  return raw.width > 0 && raw.height > 0 ? viewportRectToStageRect(raw) : null;
}

const MAX_CAUSAL_ARCS = 12;
const MAX_AOE_HALOS = 12;

/**
 * Non-blocking VFX overlay layer (`pointer-events: none`, unified z-index `var(--v3-z-micro-vfx, 52)`).
 * Subscribes exclusively to `AnimationManager` — never mutates game state.
 */
export function V3VfxOverlay({
  manager = animationManager,
}: {
  manager?: AnimationManager;
} = {}) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const [stageBounds, setStageBounds] = useState<{ width: number; height: number }>(() => {
    const t = getStageTransform();
    return { width: t.logicalWidth, height: t.logicalHeight };
  });
  const [settings, setSettings] = useState<AnimationSettings>(() => manager.getSettings());
  const [floaters, setFloaters] = useState<MergedResourceFloater[]>([]);
  const [activeCutIn, setActiveCutIn] = useState<TrueNameCutInItem | null>(null);
  const [activeSealBurst, setActiveSealBurst] = useState<CommandSpellBurstItem | null>(null);
  const [activeMoonCell, setActiveMoonCell] = useState<MoonCellVfxItem | null>(null);
  const [causalArcs, setCausalArcs] = useState<MeasuredArc[]>([]);
  const [aoeHalos, setAoeHalos] = useState<MeasuredRect[]>([]);
  const [skillFeedbacks, setSkillFeedbacks] = useState<SkillEffectFeedbackItem[]>([]);
  const [cardFlights, setCardFlights] = useState<CardFlightVfxItem[]>([]);

  useEffect(() => {
    const syncBounds = () => {
      const el = layerRef.current;
      if (el && el.clientWidth > 0 && el.clientHeight > 0) {
        setStageBounds({ width: el.clientWidth, height: el.clientHeight });
        return;
      }
      const t = getStageTransform();
      setStageBounds({ width: t.logicalWidth, height: t.logicalHeight });
    };
    syncBounds();
    const el = layerRef.current;
    const ro = typeof ResizeObserver === 'function' && el ? new ResizeObserver(syncBounds) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener('resize', syncBounds);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncBounds);
    };
  }, []);

  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const schedule = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };

    const offSettings = manager.onSettingsChange((next) => {
      setSettings(next);
    });

    const offResource = manager.onResourceFloater((floater) => {
      const ms = manager.duration(1050);
      if (ms <= 0) return;
      setFloaters((prev) => [...prev.slice(-5), floater]);
      schedule(() => {
        setFloaters((prev) => prev.filter((item) => item.id !== floater.id));
      }, ms + 60);
    });

    const offCutIn = manager.onTrueNameCutIn((cutIn) => {
      const ms = manager.staticBannerDuration(2100);
      if (ms <= 0) return;
      setActiveCutIn(cutIn);
      schedule(() => {
        setActiveCutIn((curr) => (curr?.id === cutIn.id ? null : curr));
      }, ms + 60);
    });

    const offSeal = manager.onCommandSpellBurst((burst) => {
      const ms = manager.staticBannerDuration(900);
      if (ms <= 0) return;
      setActiveSealBurst(burst);
      schedule(() => {
        setActiveSealBurst((curr) => (curr?.id === burst.id ? null : curr));
      }, ms + 60);
    });

    const offMoon = manager.onMoonCellState((moon) => {
      const ms = manager.staticBannerDuration(1400);
      if (ms <= 0) return;
      setActiveMoonCell(moon);
      schedule(() => {
        setActiveMoonCell((curr) => (curr?.id === moon.id ? null : curr));
      }, ms + 60);
    });

    const offCausal = manager.onCausalLink((link: CausalLinkVfxItem) => {
      const ms = manager.duration(1100);
      if (ms <= 0) return;

      // Tier 1: SINGLE (1-2 targets) -> SVG quadratic Bezier energy arcs
      if (link.scope === 'SINGLE') {
        const src = link.sourcePlayerId
          ? getAnchorCenter(`[data-vfx-anchor="player:${link.sourcePlayerId}"]`)
          : link.sourceLocationId
            ? getAnchorCenter(`[data-location-id="${link.sourceLocationId}"]`)
            : null;
        if (!src) return;

        const targetSelectors = [
          ...link.targetPlayerIds.map((pid) => `[data-vfx-anchor="player:${pid}"]`),
          ...(link.targetLocationId ? [`[data-location-id="${link.targetLocationId}"]`] : []),
        ];
        const newArcs: MeasuredArc[] = [];
        const stageEl = layerRef.current;
        const stage = getStageTransform();
        const bounds =
          stageEl && stageEl.clientWidth > 0 && stageEl.clientHeight > 0
            ? { width: stageEl.clientWidth, height: stageEl.clientHeight }
            : { width: stage.logicalWidth, height: stage.logicalHeight };
        targetSelectors.forEach((sel, idx) => {
          const dst = getAnchorCenter(sel);
          if (!dst) return;
          const mx = (src.x + dst.x) / 2;
          const my = Math.min(src.y, dst.y) - 56;
          const clamped = clampBezierPoints(
            { x1: src.x, y1: src.y, cx: mx, cy: my, x2: dst.x, y2: dst.y },
            bounds,
            8,
          );
          newArcs.push({
            id: `${link.id}:arc:${idx}`,
            x1: clamped.x1,
            y1: clamped.y1,
            cx: clamped.cx,
            cy: clamped.cy,
            x2: clamped.x2,
            y2: clamped.y2,
            tone: link.tone,
          });
        });

        if (newArcs.length > 0) {
          setCausalArcs((prev) => {
            const next = [...prev, ...newArcs];
            return next.length > MAX_CAUSAL_ARCS ? next.slice(next.length - MAX_CAUSAL_ARCS) : next;
          });
          schedule(() => {
            const ids = new Set(newArcs.map((a) => a.id));
            setCausalArcs((prev) => prev.filter((a) => !ids.has(a.id)));
          }, ms + 60);
        }
        return;
      }

      // Tier 2 (AOE_LOCATION) & Tier 3 (GLOBAL): Halo rings on location / affected player seats
      const rects: MeasuredRect[] = [];
      if (link.scope === 'AOE_LOCATION' && link.targetLocationId) {
        const rect = getAnchorRect(`[data-location-id="${link.targetLocationId}"]`);
        if (rect) {
          rects.push({
            id: `${link.id}:loc`,
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
            tone: link.tone,
            label: link.label,
          });
        }
      } else if (link.scope === 'GLOBAL') {
        link.targetPlayerIds.forEach((pid) => {
          const rect = getAnchorRect(`[data-vfx-anchor="player:${pid}"]`);
          if (rect) {
            rects.push({
              id: `${link.id}:p:${pid}`,
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
              tone: link.tone,
            });
          }
        });
      }

      if (rects.length > 0) {
        setAoeHalos((prev) => {
          const next = [...prev, ...rects];
          return next.length > MAX_AOE_HALOS ? next.slice(next.length - MAX_AOE_HALOS) : next;
        });
        schedule(() => {
          const ids = new Set(rects.map((r) => r.id));
          setAoeHalos((prev) => prev.filter((r) => !ids.has(r.id)));
        }, ms + 60);
      }
    });

    const offSkillFeedback = manager.onSkillEffectFeedback((item) => {
      const ms = manager.staticBannerDuration(3600);
      if (ms <= 0) return;
      setSkillFeedbacks((prev) => [...prev.slice(-2), item]);
      schedule(() => {
        setSkillFeedbacks((prev) => prev.filter((entry) => entry.id !== item.id));
      }, ms + 60);
    });

    const offCardFlight = manager.onCardFlight((flight) => {
      const baseMs = flight.kind === 'draw' || flight.kind === 'special_draw' ? 280 : flight.kind === 'shuffle' ? 260 : 210;
      const ms = manager.duration(baseMs);
      if (ms <= 0) return;
      const delayMs = flight.delayMs ? manager.duration(flight.delayMs) : 0;
      const runFlight = () => {
        setCardFlights((prev) => [...prev.slice(-9), flight]);
        schedule(() => {
          setCardFlights((prev) => prev.filter((item) => item.id !== flight.id));
        }, ms + 40);
      };
      if (delayMs > 0) {
        schedule(runFlight, delayMs);
      } else {
        runFlight();
      }
    });

    const offFlush = manager.onFlush(() => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
      setFloaters([]);
      setActiveCutIn(null);
      setActiveSealBurst(null);
      setActiveMoonCell(null);
      setCausalArcs([]);
      setAoeHalos([]);
      setSkillFeedbacks([]);
      setCardFlights([]);
    });

    return () => {
      offSettings();
      offResource();
      offCutIn();
      offSeal();
      offMoon();
      offCausal();
      offSkillFeedback();
      offCardFlight();
      offFlush();
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, [manager]);

  const floatMs = manager.duration(1050);
  const cutInMs = manager.staticBannerDuration(2100);
  const aoeMs = manager.duration(1100);
  const flightMs = manager.duration(210);
  const reducedMotion = manager.isReducedMotion();
  const speedScale = settings.speed > 0 ? Number((1 / settings.speed).toFixed(3)) : 0;

  return (
    <div
      ref={layerRef}
      className="v3-vfx-layer"
      aria-hidden="true"
      data-vfx-speed={settings.speed}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      style={{ '--v3-vfx-speed-scale': String(speedScale) } as React.CSSProperties}
    >
      {/* F05-01: Pure CSS/DOM Physical Card Flight (180–280ms, pointer-events: none) */}
      {cardFlights.map((flight) => {
        const dx = flight.toRect.left - flight.fromRect.left;
        const dy = flight.toRect.top - flight.fromRect.top;
        const durationForFlight =
          flight.kind === 'draw' || flight.kind === 'special_draw'
            ? manager.duration(280)
            : flight.kind === 'shuffle'
              ? manager.duration(260)
              : flightMs;
        const tagText =
          flight.kind === 'route' ||
          flight.kind === 'draw' ||
          flight.kind === 'special_draw' ||
          flight.kind === 'shuffle'
            ? (flight.label ?? (flight.kind === 'special_draw' ? '专属抽牌' : flight.kind === 'shuffle' ? '洗牌' : '补牌'))
            : flight.isFaceDown
              ? '暗置'
              : (flight.label ?? '卡牌');
        return (
          <div
            key={flight.id}
            className={`v3-vfx-card-flight is-${flight.kind} ${flight.isFaceDown ? 'is-face-down' : 'is-face-up'}`}
            style={
              {
                left: `${flight.fromRect.left}px`,
                top: `${flight.fromRect.top}px`,
                width: `${Math.max(52, Math.min(96, flight.fromRect.width))}px`,
                height: `${Math.max(40, Math.min(126, flight.fromRect.height))}px`,
                '--v3-flight-dx': `${dx}px`,
                '--v3-flight-dy': `${dy}px`,
                '--v3-flight-ms': `${durationForFlight}ms`,
              } as React.CSSProperties
            }
          >
            <span className="v3-vfx-card-flight__tag">{tagText}</span>
          </div>
        );
      })}

      {/* Batch 3 Tier 1: Single-Target SVG Energy Arcs */}
      {causalArcs.length > 0 && (
        <svg
          className="v3-vfx-causal-svg"
          viewBox={`0 0 ${stageBounds.width} ${stageBounds.height}`}
          preserveAspectRatio="none"
        >
          {causalArcs.map((arc) => {
            const palette = TONE_COLORS[arc.tone];
            const d = `M ${arc.x1} ${arc.y1} Q ${arc.cx} ${arc.cy} ${arc.x2} ${arc.y2}`;
            return (
              <g key={arc.id}>
                <path d={d} fill="none" stroke={palette.glow} strokeWidth="7" strokeLinecap="round" />
                <path d={d} fill="none" stroke={palette.core} strokeWidth="2" strokeLinecap="round" />
                <path
                  d={d}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="2"
                  className="v3-vfx-causal-arc-flow"
                />
                <circle
                  cx={arc.x2}
                  cy={arc.y2}
                  r="14"
                  fill="none"
                  stroke={palette.core}
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
              </g>
            );
          })}
        </svg>
      )}

      {/* Batch 3 Tier 2 & 3: Location AOE / Global Resonance Halos */}
      {aoeHalos.map((halo) => (
        <div
          key={halo.id}
          className={`v3-vfx-aoe-halo is-${halo.tone.toLowerCase()}`}
          style={{
            left: halo.left,
            top: halo.top,
            width: halo.width,
            height: halo.height,
            '--v3-aoe-ms': `${aoeMs}ms`,
          } as React.CSSProperties}
        >
          {halo.label && <span className="v3-vfx-aoe-halo__tag">{halo.label}</span>}
        </div>
      ))}

      {/* Batch 2: Moon Cell Materialization / Prism Flip Banner */}
      {activeMoonCell && (
        <div
          className={`v3-vfx-mooncell-banner ${activeMoonCell.side === 'BACK' ? 'is-back' : ''}`}
          key={activeMoonCell.id}
        >
          <div className="v3-vfx-mooncell-banner__scan" />
          <strong>
            {activeMoonCell.side === 'BACK'
              ? '◈ 月之背面 · 虚数空间具现化'
              : '◈ 月之圣杯 · 灵子矩阵展开'}
          </strong>
        </div>
      )}

      {/* Batch 1: Merged Resource Floaters */}
      {floaters.length > 0 && (
        <div className="v3-vfx-floater-dock">
          {floaters.map((item) => {
            const isGain = item.totalDelta > 0;
            const sign = isGain ? `▲ +${item.totalDelta}` : `▼ ${item.totalDelta}`;
            return (
              <div
                key={item.id}
                className={`v3-vfx-floater ${isGain ? 'is-gain' : 'is-loss'}`}
                style={{ '--v3-vfx-float-ms': `${floatMs}ms` } as React.CSSProperties}
              >
                {item.playerName ? `${item.playerName} ` : ''}
                {sign} {RESOURCE_LABEL[item.resource]}
                {item.hitCount > 1 && (
                  <span className="v3-vfx-floater__merge">合并×{item.hitCount}</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Batch 1: Command Spell Burst */}
      {activeSealBurst && (
        <div className="v3-vfx-seal-burst" key={activeSealBurst.id}>
          ✦ 令咒发动 · {activeSealBurst.playerName ?? activeSealBurst.playerId} ·{' '}
          {activeSealBurst.effectLabel}
        </div>
      )}

      {/* Skill Effect Response / Top-Deck Discard Feedback */}
      {skillFeedbacks.length > 0 && (
        <div className="v3-vfx-skill-feedback-dock" role="status" aria-live="polite">
          {skillFeedbacks.map((item) => (
            <div className="v3-vfx-skill-feedback" key={item.id}>
              <div className="v3-vfx-skill-feedback__header">
                <strong>✦ 技能响应 · {item.cardName ?? '技能结算'}</strong>
                {item.playerName && (
                  <span className="v3-vfx-skill-feedback__actor">{item.playerName}</span>
                )}
              </div>
              {item.revealedDiscardCards && item.revealedDiscardCards.length > 0 && (
                <div className="v3-vfx-skill-feedback__cards">
                  <span className="v3-vfx-skill-feedback__label">展示并弃置牌堆顶：</span>
                  {item.revealedDiscardCards.map((c) => (
                    <span
                      key={c.cardInstanceId}
                      className={`v3-vfx-skill-feedback__chip ${c.matched ? 'is-matched' : ''}`}
                    >
                      {c.cardName}
                      {c.basePower !== undefined ? ` (威${c.basePower})` : ''}
                      {c.matched ? ' ✓' : ''}
                    </span>
                  ))}
                </div>
              )}
              <div className="v3-vfx-skill-feedback__outcomes">
                {typeof item.costDelta === 'number' && item.costDelta !== 0 && (
                  <span className="v3-vfx-skill-feedback__badge is-cost">
                    魔力消耗 {item.costDelta > 0 ? `+${item.costDelta}` : item.costDelta}
                    {item.newCost !== undefined ? ` (当前费 ${item.newCost})` : ''}
                  </span>
                )}
                {typeof item.powerDelta === 'number' && (
                  <span
                    className={`v3-vfx-skill-feedback__badge ${item.powerDelta > 0 ? 'is-power-hit' : 'is-power-miss'}`}
                  >
                    {item.powerDelta > 0
                      ? `响应加战 +${item.powerDelta} 威力`
                      : '未命中条件 · 未触发加战'}
                  </span>
                )}
                {item.summaryZh && (
                  <span className="v3-vfx-skill-feedback__badge">{item.summaryZh}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Batch 1: FGO-Style True Name Release Cut-In */}
      {activeCutIn && (
        <div
          className="v3-vfx-cutin"
          key={activeCutIn.id}
          style={{ '--v3-vfx-cutin-ms': `${cutInMs}ms` } as React.CSSProperties}
        >
          <svg className="v3-vfx-cutin__crest" viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="28" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 3" />
            <polygon points="32,6 54,46 10,46" stroke="currentColor" strokeWidth="1.4" fill="none" />
            <polygon points="32,58 10,18 54,18" stroke="currentColor" strokeWidth="1.4" fill="none" />
          </svg>
          <div className="v3-vfx-cutin__body">
            <span className="v3-vfx-cutin__kicker">
              TRUE NAME RELEASE · {activeCutIn.servantClass}
            </span>
            <h2 className="v3-vfx-cutin__title">
              {activeCutIn.noblePhantasmName ?? activeCutIn.servantName}
            </h2>
            <span className="v3-vfx-cutin__sub">
              {activeCutIn.playerName ? `${activeCutIn.playerName} · ` : ''}
              {activeCutIn.servantName}
            </span>
          </div>
          <svg className="v3-vfx-cutin__crest" viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="28" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 3" />
            <polygon points="32,6 54,46 10,46" stroke="currentColor" strokeWidth="1.4" fill="none" />
            <polygon points="32,58 10,18 54,18" stroke="currentColor" strokeWidth="1.4" fill="none" />
          </svg>
        </div>
      )}
    </div>
  );
}
