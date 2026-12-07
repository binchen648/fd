import { useEffect, useState, type CSSProperties } from 'react';
import {
  MICRO_VFX_DURATIONS,
  microVfxController,
  type MicroVfxController,
  type MicroVfxRect,
  type MicroVfxSnapshot,
} from './MicroVfxController';
import './micro-vfx.css';

interface CometGeometry {
  d: string;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
}

function buildCometGeometry(fromRect: MicroVfxRect, toRect: MicroVfxRect): CometGeometry {
  const sx = fromRect.left + fromRect.width / 2;
  const sy = fromRect.top + fromRect.height / 2;
  const ex = toRect.left + toRect.width / 2;
  const ey = toRect.top + toRect.height / 2;
  const mx = (sx + ex) / 2;
  const arcLift = Math.max(44, Math.min(120, Math.hypot(ex - sx, ey - sy) * 0.24));
  const cy = Math.min(sy, ey) - arcLift;
  return {
    d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
    sx,
    sy,
    ex,
    ey,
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
  const [snapshot, setSnapshot] = useState<MicroVfxSnapshot>(() => controller.getSnapshot());

  useEffect(() => {
    return controller.subscribe(setSnapshot);
  }, [controller]);

  const speedScale = snapshot.speed > 0 ? Number((1 / snapshot.speed).toFixed(3)) : 0;
  const overlayStyle = {
    '--fd-vfx-speed-scale': String(speedScale),
  } as CSSProperties;

  if (snapshot.items.length === 0) {
    return (
      <div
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
  const cometDurationMs = Math.max(
    40,
    Math.round(MICRO_VFX_DURATIONS.playFlightMs * (speedScale || 1)),
  );

  return (
    <div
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
          viewBox={`0 0 ${typeof window !== 'undefined' ? window.innerWidth : 1920} ${typeof window !== 'undefined' ? window.innerHeight : 1080}`}
          preserveAspectRatio="none"
        >
          <defs>
            {comets.map((item, idx) => {
              const geom = buildCometGeometry(item.fromRect, item.toRect);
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
            const geom = buildCometGeometry(item.fromRect, item.toRect);
            const gradId = `fd-comet-grad-${idx}-${item.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
            return (
              <g key={item.id} data-vfx-kind="comet" data-vfx-event-id={item.eventId}>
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
                      dur={`${cometDurationMs}ms`}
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

      {snapshot.items.map((item) => {
        if (item.kind === 'impact_frame') {
          return (
            <div
              key={item.id}
              className="fd-vfx-impact-frame"
              data-vfx-kind="impact_frame"
              style={{
                left: item.rect.left - 3,
                top: item.rect.top - 3,
                width: item.rect.width + 6,
                height: item.rect.height + 6,
              }}
            />
          );
        }

        if (item.kind === 'skill_burst') {
          return (
            <svg
              key={item.id}
              className="fd-vfx-skill-burst"
              data-vfx-kind="skill_burst"
              viewBox="0 0 100 100"
              style={{ left: item.centerX, top: item.centerY }}
            >
              {/* Brief central cyan-white impact ring */}
              <circle cx="50" cy="50" r="18" className="fd-vfx-skill-ring is-impact" />
              {/* 3 Concentric Cyan Rings */}
              <circle cx="50" cy="50" r="26" className="fd-vfx-skill-ring is-r1" />
              <circle cx="50" cy="50" r="34" className="fd-vfx-skill-ring is-r2" />
              <circle cx="50" cy="50" r="42" className="fd-vfx-skill-ring is-r3" />
              {/* Single Centered White-Core Cyan 4-Point Star */}
              <path
                d="M 50 18 Q 52 48 82 50 Q 52 52 50 82 Q 48 52 18 50 Q 48 48 50 18 Z"
                className="fd-vfx-skill-star-outer"
              />
              <path
                d="M 50 30 Q 51.5 48.5 70 50 Q 51.5 51.5 50 70 Q 48.5 51.5 30 50 Q 48.5 48.5 50 30 Z"
                className="fd-vfx-skill-star-core"
              />
            </svg>
          );
        }

        if (item.kind === 'delta_float') {
          const sign = item.delta > 0 ? `+${item.delta}` : `${item.delta}`;
          const resourceLabel =
            item.resource === 'POWER' ? '战力' : item.resource === 'MANA' ? '魔力' : 'VP';
          return (
            <div
              key={item.id}
              className={`fd-vfx-delta-float ${item.delta > 0 ? 'is-pos' : 'is-neg'}`}
              data-vfx-kind="delta_float"
              data-vfx-resource={item.resource}
              data-vfx-move-cost={item.showMoveCostDiamond ? 'true' : 'false'}
              style={{ left: item.centerX, top: item.centerY }}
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
