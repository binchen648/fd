import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  MICRO_VFX_DURATIONS,
  microVfxController,
  type MicroVfxController,
  type MicroVfxRect,
  type MicroVfxSnapshot,
} from './MicroVfxController';
import { clampBezierPoints, getStageTransform } from './stage-coords';
import './micro-vfx.css';

interface CometGeometry {
  d: string;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
}

export function buildCometGeometry(
  fromRect: MicroVfxRect,
  toRect: MicroVfxRect,
  bounds: { width: number; height: number } = { width: 1920, height: 1080 },
): CometGeometry {
  const sx = fromRect.left + fromRect.width / 2;
  const sy = fromRect.top + fromRect.height / 2;
  const ex = toRect.left + toRect.width / 2;
  const ey = toRect.top + toRect.height / 2;
  const mx = (sx + ex) / 2;
  const arcLift = Math.max(44, Math.min(120, Math.hypot(ex - sx, ey - sy) * 0.24));
  const cy = Math.min(sy, ey) - arcLift;
  const clamped = clampBezierPoints({ x1: sx, y1: sy, cx: mx, cy, x2: ex, y2: ey }, bounds, 8);
  return {
    d: `M ${clamped.x1.toFixed(1)} ${clamped.y1.toFixed(1)} Q ${clamped.cx.toFixed(1)} ${clamped.cy.toFixed(1)} ${clamped.x2.toFixed(1)} ${clamped.y2.toFixed(1)}`,
    sx: clamped.x1,
    sy: clamped.y1,
    ex: clamped.x2,
    ey: clamped.y2,
  };
}

/**
 * Unified Micro-VFX Overlay (fd-micro-vfx-v1 + F05-C.1 polish).
 * Mounted ONCE at root level in V3LiveRuntimeTable.
 * Strictly pointer-events: none; z-index sits above Action Log (25) & Hand Active (35)
 * and below Popovers (80) & Modals (90).
 */
export function V3MicroVfxOverlay({
  controller = microVfxController,
}: {
  controller?: MicroVfxController;
}) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const [snapshot, setSnapshot] = useState<MicroVfxSnapshot>(() => controller.getSnapshot());
  const [stageBounds, setStageBounds] = useState<{ width: number; height: number }>(() => {
    const t = getStageTransform();
    return { width: t.logicalWidth, height: t.logicalHeight };
  });

  useEffect(() => {
    return controller.subscribe(setSnapshot);
  }, [controller]);

  useEffect(() => {
    const syncBounds = () => {
      const el = overlayRef.current;
      if (el && el.clientWidth > 0 && el.clientHeight > 0) {
        setStageBounds({ width: el.clientWidth, height: el.clientHeight });
        return;
      }
      const t = getStageTransform();
      setStageBounds({ width: t.logicalWidth, height: t.logicalHeight });
    };
    syncBounds();
    const el = overlayRef.current;
    const ro = typeof ResizeObserver === 'function' && el ? new ResizeObserver(syncBounds) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener('resize', syncBounds);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncBounds);
    };
  }, []);

  const speedScale = snapshot.speed > 0 ? Number((1 / snapshot.speed).toFixed(3)) : 0;
  const overlayStyle = {
    '--fd-vfx-speed-scale': String(speedScale),
  } as CSSProperties;

  if (snapshot.items.length === 0) {
    return (
      <div
        ref={overlayRef}
        className="fd-vfx-overlay"
        aria-hidden="true"
        data-vfx-count="0"
        data-vfx-speed={snapshot.speed}
        data-reduced-motion={snapshot.reducedMotion ? 'true' : 'false'}
        style={overlayStyle}
      />
    );
  }

  const comets = snapshot.items.filter((i) => i.kind === 'comet');
  const directionalArcs = snapshot.items.filter(
    (i): i is
      | (Extract<typeof i, { kind: 'skill_burst' }> & { sourceRect: MicroVfxRect; destinationRect: MicroVfxRect })
      | (Extract<typeof i, { kind: 'command_spell_burst' }> & { destinationRect: MicroVfxRect }) =>
      (i.kind === 'skill_burst' && Boolean(i.sourceRect && i.destinationRect)) ||
      (i.kind === 'command_spell_burst' && Boolean(i.destinationRect)),
  );
  const paced = (pace=1) => ({'--fd-vfx-speed-scale': String((speedScale || 1)*pace)} as React.CSSProperties);

  return (
    <div
      ref={overlayRef}
      className="fd-vfx-overlay"
      aria-hidden="true"
      data-vfx-count={snapshot.items.length}
      data-vfx-speed={snapshot.speed}
      data-reduced-motion={snapshot.reducedMotion ? 'true' : 'false'}
      style={overlayStyle}
    >
      {/* VFX-03: Polished Gold Comet (Luminous Head + Tapered Decaying Tail) */}
      {comets.length > 0 && (
        <svg
          className="fd-vfx-comet-svg"
          viewBox={`0 0 ${stageBounds.width} ${stageBounds.height}`}
          preserveAspectRatio="none"
        >
          <defs>
            {comets.map((item, idx) => {
              const geom = buildCometGeometry(item.fromRect, item.toRect, stageBounds);
              const gradId = `fd-comet-grad-${idx}-${item.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
              return (
                <linearGradient
                  key={gradId}
                  id={gradId}
                  gradientUnits="userSpaceOnUse"
                  x1={geom.sx}
                  y1={geom.sy}
                  x2={geom.ex}
                  y2={geom.ey}
                >
                  <stop offset="0%" stopColor="#d7b46a" stopOpacity="0" />
                  <stop offset="55%" stopColor="#d7b46a" stopOpacity="0.45" />
                  <stop offset="86%" stopColor="#f4d892" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#fff9e8" stopOpacity="1" />
                </linearGradient>
              );
            })}
          </defs>
          {comets.map((item, idx) => {
            const geom = buildCometGeometry(item.fromRect, item.toRect, stageBounds);
            const gradId = `fd-comet-grad-${idx}-${item.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
            return (
              <g key={item.id} data-vfx-kind="comet" data-vfx-event-id={item.eventId} style={paced(item.presentationPace)}>
                {/* Soft outer decaying tail aura */}
                <path
                  d={geom.d}
                  pathLength={1}
                  stroke={`url(#${gradId})`}
                  className="fd-vfx-comet-outer"
                />
                {/* Focused tapering gold tail */}
                <path
                  d={geom.d}
                  pathLength={1}
                  stroke={`url(#${gradId})`}
                  className="fd-vfx-comet-mid"
                />
                {/* Crisp white-gold inner filament */}
                <path d={geom.d} pathLength={1} className="fd-vfx-comet-core" />
                {/* Distinct luminous comet head moving along trajectory */}
                <g
                  className="fd-vfx-comet-head"
                  data-vfx-comet-head="true"
                >
                  <circle cx="0" cy="0" r="8.5" className="fd-vfx-comet-head-halo" />
                  <circle cx="0" cy="0" r="4.2" className="fd-vfx-comet-head-core" />
                  {!snapshot.reducedMotion && (
                    <animateMotion
                      dur={`${Math.max(40,Math.round(MICRO_VFX_DURATIONS.playFlightMs*(speedScale||1)*(item.presentationPace??1)))}ms`}
                      repeatCount="1"
                      fill="freeze"
                      path={geom.d}
                      keyPoints="0;1"
                      keyTimes="0;1"
                      keySplines="0.18 0.9 0.28 1"
                      calcMode="spline"
                    />
                  )}
                </g>
              </g>
            );
          })}
        </svg>
      )}

      {/* D3 Directional Target Arcs (Phase Ability cyan-gold / Command Spell crimson) */}
      {directionalArcs.length > 0 && (
        <svg
          className="fd-vfx-comet-svg"
          viewBox={`0 0 ${stageBounds.width} ${stageBounds.height}`}
          preserveAspectRatio="none"
        >
          {directionalArcs.map((item) => {
            const isCrimson = item.kind === 'command_spell_burst';
            const isGold = item.kind === 'skill_burst' && item.tone === 'gold';
            const geom = buildCometGeometry(item.sourceRect, item.destinationRect, stageBounds);
            return (
              <g
                key={`arc:${item.id}`}
                data-vfx-kind={isCrimson ? 'command_spell_arc' : 'phase_ability_arc'}
                data-vfx-event-id={item.eventId}
              >
                <path
                  d={geom.d}
                  fill="none"
                  className={`fd-vfx-target-arc-glow ${isCrimson ? 'is-crimson' : isGold ? 'is-gold' : 'is-cyan'}`}
                />
                <path
                  d={geom.d}
                  fill="none"
                  className={`fd-vfx-target-arc-core ${isCrimson ? 'is-crimson' : isGold ? 'is-gold' : 'is-cyan'}`}
                />
              </g>
            );
          })}
        </svg>
      )}

      {snapshot.items.map((item) => {
        if (item.kind === 'impact_frame') {
          return (
            <div
              key={item.id}
              className="fd-vfx-impact-frame"
              data-vfx-kind="impact_frame"
              style={{
                ...paced(item.presentationPace),
                left: item.rect.left - 3,
                top: item.rect.top - 3,
                width: item.rect.width + 6,
                height: item.rect.height + 6,
              }}
            />
          );
        }

        if (item.kind === 'skill_burst') {
          const toneClass = item.tone === 'gold' ? 'is-gold' : 'is-cyan-gold';
          return (
            <div key={item.id} className="fd-vfx-group" data-vfx-phase-ability="true" style={paced(item.presentationPace)}>
              {item.sourceRect && (
                <div
                  className={`fd-vfx-card-glow ${toneClass}`}
                  data-vfx-kind="phase_card_glow"
                  style={{
                    left: item.sourceRect.left - 2,
                    top: item.sourceRect.top - 2,
                    width: item.sourceRect.width + 4,
                    height: item.sourceRect.height + 4,
                  }}
                />
              )}
              <svg
                className={`fd-vfx-skill-burst ${toneClass}`}
                data-vfx-kind="skill_burst"
                data-vfx-passive={item.isPassive ? 'true' : 'false'}
                viewBox="0 0 100 100"
                style={{ left: item.centerX, top: item.centerY }}
              >
                {/* Brief central impact ring */}
                <circle cx="50" cy="50" r="18" className="fd-vfx-skill-ring is-impact" />
                {/* Fine magic rune halo ring */}
                <circle
                  cx="50"
                  cy="50"
                  r="36"
                  strokeDasharray="3 3.5"
                  className="fd-vfx-rune-ring"
                />
                {/* Concentric arcane rings */}
                <circle cx="50" cy="50" r="26" className="fd-vfx-skill-ring is-r1" />
                <circle cx="50" cy="50" r="34" className="fd-vfx-skill-ring is-r2" />
                <circle cx="50" cy="50" r="42" className="fd-vfx-skill-ring is-r3" />
                {/* White-Core 4-Point Star */}
                <path
                  d="M 50 18 Q 52 48 82 50 Q 52 52 50 82 Q 48 52 18 50 Q 48 48 50 18 Z"
                  className="fd-vfx-skill-star-outer"
                />
                <path
                  d="M 50 30 Q 51.5 48.5 70 50 Q 51.5 51.5 50 70 Q 48.5 51.5 30 50 Q 48.5 48.5 50 30 Z"
                  className="fd-vfx-skill-star-core"
                />
              </svg>
              {item.destinationRect && (
                <div
                  className={`fd-vfx-target-pulse ${toneClass}`}
                  data-vfx-kind="target_pulse"
                  style={{
                    left: item.destinationRect.left + item.destinationRect.width / 2,
                    top: item.destinationRect.top + item.destinationRect.height / 2,
                  }}
                />
              )}
            </div>
          );
        }

        if (item.kind === 'command_spell_burst') {
          const cx = item.sourceRect.left + item.sourceRect.width / 2;
          const cy = item.sourceRect.top + item.sourceRect.height / 2;
          return (
            <div
              key={item.id}
              className="fd-vfx-group"
              data-vfx-kind="command_spell_burst"
              data-vfx-seal-index={item.sealIndex}
            >
              {/* Crimson flash + scorched burn on seal */}
              <div
                className="fd-vfx-cs-flash"
                style={{
                  left: item.sourceRect.left - 3,
                  top: item.sourceRect.top - 3,
                  width: item.sourceRect.width + 6,
                  height: item.sourceRect.height + 6,
                }}
              />
              {/* Red 4-point star + irregular crimson mana shockwave + shatter cracks */}
              <svg
                className="fd-vfx-cs-burst"
                viewBox="0 0 100 100"
                style={{ left: cx, top: cy }}
              >
                <path
                  d="M 50 10 L 60 22 L 77 18 L 76 34 L 90 46 L 78 58 L 83 75 L 65 76 L 54 90 L 42 78 L 25 83 L 26 65 L 10 53 L 23 41 L 19 24 L 37 25 Z"
                  className="fd-vfx-cs-shockwave"
                />
                <path
                  d="M 50 14 Q 53 47 86 50 Q 53 53 50 86 Q 47 53 14 50 Q 47 47 50 14 Z"
                  className="fd-vfx-cs-star-outer"
                />
                <path
                  d="M 50 28 Q 51.5 48.5 72 50 Q 51.5 51.5 50 72 Q 48.5 51.5 28 50 Q 48.5 48.5 50 28 Z"
                  className="fd-vfx-cs-star-core"
                />
                <g className="fd-vfx-cs-shatter">
                  <line x1="50" y1="50" x2="28" y2="26" />
                  <line x1="50" y1="50" x2="74" y2="30" />
                  <line x1="50" y1="50" x2="70" y2="74" />
                  <line x1="50" y1="50" x2="26" y2="70" />
                </g>
              </svg>
              {item.destinationRect && (
                <div
                  className="fd-vfx-target-pulse is-crimson"
                  data-vfx-kind="target_pulse"
                  style={{
                    left: item.destinationRect.left + item.destinationRect.width / 2,
                    top: item.destinationRect.top + item.destinationRect.height / 2,
                  }}
                />
              )}
            </div>
          );
        }

        if (item.kind === 'delta_float') {
          const sign = item.delta > 0 ? `+${item.delta}` : `${item.delta}`;
          const resourceLabel =
            item.resource === 'POWER' ? '战力' : item.resource === 'MANA' ? '魔力' : '战果';
          return (
            <div
              key={item.id}
              className={`fd-vfx-delta-float ${item.delta > 0 ? 'is-pos' : 'is-neg'}`}
              data-vfx-kind="delta_float"
              data-vfx-resource={item.resource}
              data-vfx-move-cost={item.showMoveCostDiamond ? 'true' : 'false'}
              style={{ ...paced(item.presentationPace), left: item.centerX, top: item.centerY }}
            >
              <span className="fd-vfx-delta-diamond" />
              <span>
                {resourceLabel} {sign}
              </span>
              {item.showMoveCostDiamond && (
                <span className="fd-vfx-move-cost-diamond" data-testid="vfx-move-cost-diamond">
                  ◆ 移动耗魔
                </span>
              )}
            </div>
          );
        }

        if (item.kind === 'buff_rays') {
          return (
            <svg
              key={item.id}
              className={`fd-vfx-buff-rays is-${item.tone}`}
              data-vfx-kind="buff_rays"
              data-vfx-tone={item.tone}
              viewBox="0 0 44 22"
              style={{ left: item.centerX, top: item.topY }}
            >
              <line x1="12" y1="18" x2="7" y2="5" />
              <line x1="22" y1="16" x2="22" y2="2" />
              <line x1="32" y1="18" x2="37" y2="5" />
            </svg>
          );
        }

        if (item.kind === 'residual_ripple') {
          return (
            <svg
              key={item.id}
              className="fd-vfx-residual-ripple"
              data-vfx-kind="residual_ripple"
              data-vfx-residual-id={item.cardInstanceId}
              viewBox="0 0 100 100"
              style={{ left: item.centerX, top: item.centerY }}
            >
              <circle cx="50" cy="50" r="24" className="is-l1" />
              <circle cx="50" cy="50" r="33" className="is-l2" />
              <circle cx="50" cy="50" r="42" className="is-l3" />
            </svg>
          );
        }

        return null;
      })}
    </div>
  );
}
