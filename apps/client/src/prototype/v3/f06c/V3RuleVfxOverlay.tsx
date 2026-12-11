import { useEffect, useRef, useState } from 'react';
import type { F06CRuleVfxPulse } from './f06c-rule-vfx';
import './v3-f06c-rule-vfx.css';

interface AnchoredBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface ActiveOverlayItem {
  pulse: F06CRuleVfxPulse;
  boxes: AnchoredBox[];
}

function measureAnchor(selector: string): AnchoredBox | null {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function resolvePulseBoxes(pulse: F06CRuleVfxPulse): AnchoredBox[] {
  if (pulse.kind === 'phase_banner') return [];
  if (pulse.kind === 'effect_defeat_stamp' || pulse.kind === 'immunity_shield_ripple') {
    return pulse.targetPlayerIds
      .map((pid) => measureAnchor(`[data-vfx-anchor="player:${pid}"]`))
      .filter((b): b is AnchoredBox => b !== null);
  }
  if (pulse.kind === 'skill_exhausted_stamp') {
    const box =
      measureAnchor(`[data-f05d-skill-card="${pulse.cardInstanceId}"]`) ??
      measureAnchor(`[data-card-id="${pulse.cardInstanceId}"]`);
    return box ? [box] : [];
  }
  if (pulse.kind === 'temp_remove_seal') {
    const box =
      (pulse.cardInstanceId
        ? (measureAnchor(`[data-card-id="${pulse.cardInstanceId}"]`) ??
          measureAnchor(`[data-f05d-skill-card="${pulse.cardInstanceId}"]`))
        : null) ??
      (pulse.actorPlayerId ? measureAnchor(`[data-vfx-anchor="player:${pulse.actorPlayerId}"]`) : null);
    return box ? [box] : [];
  }
  return [];
}

/**
 * FD Phase F06-C — Non-blocking Authoritative Rule-Event Micro-VFX Overlay.
 * - Strictly `pointer-events: none` (never delays or blocks Runtime commands).
 * - Scales durations by `speedScale`; under `reduceMotion` uses short static indicator or skips spin.
 * - Cleans up all timers on unmount or `resetNonce` change.
 */
export function V3RuleVfxOverlay({
  incomingPulses,
  speedScale = 1,
  reduceMotion = false,
  resetNonce = 0,
}: {
  incomingPulses: readonly F06CRuleVfxPulse[];
  speedScale?: number;
  reduceMotion?: boolean;
  resetNonce?: number;
}) {
  const [items, setItems] = useState<ActiveOverlayItem[]>([]);
  const timersRef = useRef<Set<number>>(new Set());

  // Flush immediately on reset / perspective switch / restore
  useEffect(() => {
    for (const tid of timersRef.current) window.clearTimeout(tid);
    timersRef.current.clear();
    setItems([]);
  }, [resetNonce]);

  useEffect(() => {
    if (incomingPulses.length === 0) return;

    const prepared: ActiveOverlayItem[] = incomingPulses.map((pulse) => ({
      pulse,
      boxes: resolvePulseBoxes(pulse),
    }));

    setItems((prev) => {
      // Keep only the latest phase banner so rapid transitions never stack
      const hasNewBanner = prepared.some((p) => p.pulse.kind === 'phase_banner');
      const filtered = hasNewBanner
        ? prev.filter((item) => item.pulse.kind !== 'phase_banner')
        : prev;
      return [...filtered.slice(-16), ...prepared];
    });

    for (const entry of prepared) {
      const scaledMs = reduceMotion
        ? 180
        : Math.max(160, Math.round(entry.pulse.defaultDurationMs * (speedScale || 1)));
      const tid = window.setTimeout(() => {
        timersRef.current.delete(tid);
        setItems((prev) => prev.filter((i) => i.pulse.id !== entry.pulse.id));
      }, scaledMs + 60);
      timersRef.current.add(tid);
    }
  }, [incomingPulses, speedScale, reduceMotion]);

  useEffect(() => {
    return () => {
      for (const tid of timersRef.current) window.clearTimeout(tid);
      timersRef.current.clear();
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      className={`v3-f06c-overlay ${reduceMotion ? 'is-reduced-motion' : ''}`}
      aria-hidden="true"
      data-f06c-rule-vfx-overlay="true"
    >
      {items.map(({ pulse, boxes }) => {
        if (pulse.kind === 'phase_banner') {
          return (
            <div
              key={pulse.id}
              className="v3-f06c-phase-banner"
              data-f06c-vfx="phase_banner"
            >
              <span className="v3-f06c-phase-banner__round">R{pulse.round}</span>
              <span className="v3-f06c-phase-banner__sep">✦</span>
              <span className="v3-f06c-phase-banner__label">{pulse.phaseLabel}</span>
            </div>
          );
        }

        if (pulse.kind === 'effect_defeat_stamp') {
          return boxes.map((box, idx) => (
            <div
              key={`${pulse.id}:${idx}`}
              className="v3-f06c-seat-stamp is-defeat"
              data-f06c-vfx="effect_defeat_stamp"
              style={{
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
              }}
            >
              <span className="v3-f06c-seat-stamp__tag">效果败北</span>
            </div>
          ));
        }

        if (pulse.kind === 'immunity_shield_ripple') {
          return boxes.map((box, idx) => (
            <div
              key={`${pulse.id}:${idx}`}
              className="v3-f06c-seat-stamp is-shield"
              data-f06c-vfx="immunity_shield_ripple"
              style={{
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
              }}
            >
              <span className="v3-f06c-shield-ring" />
              <span className="v3-f06c-seat-stamp__tag is-shield">{pulse.labelZh}</span>
            </div>
          ));
        }

        if (pulse.kind === 'temp_remove_seal') {
          const label =
            pulse.mode === 'started'
              ? pulse.cardName
                ? `临时封存 · ${pulse.cardName}`
                : '临时封存'
              : pulse.cardName
                ? `移出返回 · ${pulse.cardName}`
                : '移出返回';
          if (boxes.length === 0) {
            return (
              <div
                key={pulse.id}
                className={`v3-f06c-phase-banner is-temp-remove is-${pulse.mode}`}
                data-f06c-vfx="temp_remove_seal"
              >
                <span>{label}</span>
              </div>
            );
          }
          return boxes.map((box, idx) => (
            <div
              key={`${pulse.id}:${idx}`}
              className={`v3-f06c-seat-stamp is-temp-remove is-${pulse.mode}`}
              data-f06c-vfx="temp_remove_seal"
              style={{
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
              }}
            >
              <span className="v3-f06c-seat-stamp__tag is-temp-remove">{label}</span>
            </div>
          ));
        }

        if (pulse.kind === 'skill_exhausted_stamp') {
          return boxes.map((box, idx) => (
            <div
              key={`${pulse.id}:${idx}`}
              className="v3-f06c-exhausted-stamp"
              data-f06c-vfx="skill_exhausted_stamp"
              style={{
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
              }}
            >
              <span className="v3-f06c-exhausted-stamp__seal">已封印</span>
            </div>
          ));
        }

        return null;
      })}
    </div>
  );
}
