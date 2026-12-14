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
  if (pulse.kind === 'location_move_arc') {
    const fromBox = measureAnchor(`[data-vfx-anchor="location:${pulse.fromLocationId}"]`);
    const toBox = measureAnchor(`[data-vfx-anchor="location:${pulse.toLocationId}"]`);
    return fromBox && toBox ? [fromBox, toBox] : toBox ? [toBox] : [];
  }
  if (pulse.kind === 'situation_event_flip') {
    const box = measureAnchor(pulse.anchorSelector);
    return box ? [box] : [];
  }
  if (pulse.kind === 'battle_victory_crown') {
    const seatBoxes = pulse.winnerPlayerIds
      .map((pid) => measureAnchor(`[data-vfx-anchor="player:${pid}"]`))
      .filter((b): b is AnchoredBox => b !== null);
    const locBox = pulse.locationId ? measureAnchor(`[data-vfx-anchor="location:${pulse.locationId}"]`) : null;
    return locBox ? [...seatBoxes, locBox] : seatBoxes;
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
  const seenPulseIdsRef = useRef<Set<string>>(new Set());

  // Flush immediately on reset / perspective switch / restore
  useEffect(() => {
    for (const tid of timersRef.current) window.clearTimeout(tid);
    timersRef.current.clear();
    seenPulseIdsRef.current.clear();
    setItems([]);
  }, [resetNonce]);

  useEffect(() => {
    if (incomingPulses.length === 0) return;

    const freshPulses = incomingPulses.filter((pulse) => !seenPulseIdsRef.current.has(pulse.id));
    if (freshPulses.length === 0) return;
    for (const pulse of freshPulses) {
      seenPulseIdsRef.current.add(pulse.id);
    }
    if (seenPulseIdsRef.current.size > 200) {
      const keep = [...seenPulseIdsRef.current].slice(-120);
      seenPulseIdsRef.current = new Set(keep);
    }

    const prepared: ActiveOverlayItem[] = freshPulses.map((pulse) => ({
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

        if (pulse.kind === 'location_move_arc' && boxes.length >= 2) {
          const from = boxes[0]!;
          const to = boxes[1]!;
          const x1 = from.left + from.width / 2;
          const y1 = from.top + from.height / 2;
          const x2 = to.left + to.width / 2;
          const y2 = to.top + to.height / 2;
          const cx = (x1 + x2) / 2;
          const cy = Math.min(y1, y2) - 48;
          return (
            <div key={pulse.id} className="v3-f06c-move-arc-wrap" data-f06c-vfx="location_move_arc">
              <svg className="v3-f06c-move-arc-svg" width="100%" height="100%">
                <path
                  d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                  fill="none"
                  className="v3-f06c-move-arc-path"
                />
                <circle cx={x2} cy={y2} r={14} className="v3-f06c-move-arc-ripple" />
              </svg>
              <span
                className="v3-f06c-move-arc-label"
                style={{ left: `${cx}px`, top: `${Math.max(16, cy - 10)}px` }}
              >
                {pulse.actorName} 移动
              </span>
            </div>
          );
        }

        if (pulse.kind === 'situation_event_flip') {
          if (boxes.length === 0) {
            return (
              <div
                key={pulse.id}
                className="v3-f06c-phase-banner is-situation-flip"
                data-f06c-vfx="situation_event_flip"
              >
                <span>✦ {pulse.labelZh}</span>
              </div>
            );
          }
          return boxes.map((box, idx) => (
            <div
              key={`${pulse.id}:${idx}`}
              className="v3-f06c-situation-flip"
              data-f06c-vfx="situation_event_flip"
              style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
            >
              <span className="v3-f06c-situation-flip__sheen" />
              <span className="v3-f06c-seat-stamp__tag is-victory">✦ {pulse.labelZh}</span>
            </div>
          ));
        }

        if (pulse.kind === 'battle_victory_crown') {
          return boxes.map((box, idx) => (
            <div
              key={`${pulse.id}:${idx}`}
              className="v3-f06c-seat-stamp is-victory"
              data-f06c-vfx="battle_victory_crown"
              style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
            >
              <span className="v3-f06c-victory-ring" />
              <span className="v3-f06c-seat-stamp__tag is-victory">✦ {pulse.labelZh}</span>
            </div>
          ));
        }

        return null;
      })}
    </div>
  );
}
