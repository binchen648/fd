/**
 * FD Phase F06-C — Authoritative Rule-Event Micro-VFX Tracker
 *
 * Strictly observational, zero rule inference:
 * - VFX-05 (temporary_remove_started / temporary_remove_returned): dark-violet seal / return pulse
 * - VFX-07 (abilityUsageStates permanent exhaustion transition): 260ms first-seal stamp only
 * - VFX-11 (immunity_shield): localized shield ripple with authoritative label
 * - VFX-15 (effect_defeat_timing): localized dark-crimson stamp (never depicts death / elimination)
 * - VFX-16 (authoritative round + phase change): non-blocking obsidian-gold phase ribbon
 *
 * Explicitly NOT guessed (documented as CONTRACT_GAP in RFC):
 * - VFX-03 (generic card_moved flight), VFX-05 destroy/exile, VFX-06 control_changed,
 *   VFX-14 battle victory crest, VFX-17 round-end per-card cleanup.
 */

import type { ProjectedVisualEvent } from '@fd/rules/match-session';

export type F06CRuleVfxLevel = 'L0' | 'L1' | 'L2';

export type F06CRuleVfxPulse =
  | {
      kind: 'phase_banner';
      level: 'L1';
      defaultDurationMs: number;
      id: string;
      round: number;
      phaseLabel: string;
    }
  | {
      kind: 'effect_defeat_stamp';
      level: 'L2';
      defaultDurationMs: number;
      id: string;
      targetPlayerIds: readonly string[];
      timing: 'immediate_in_phase' | 'post_battle_settlement';
    }
  | {
      kind: 'immunity_shield_ripple';
      level: 'L2';
      defaultDurationMs: number;
      id: string;
      targetPlayerIds: readonly string[];
      labelZh: string;
    }
  | {
      kind: 'temp_remove_seal';
      level: 'L1';
      defaultDurationMs: number;
      id: string;
      mode: 'started' | 'returned';
      actorPlayerId?: string;
      cardInstanceId?: string;
      cardName?: string;
      returnZone?: 'skill' | 'discard';
    }
  | {
      kind: 'skill_exhausted_stamp';
      level: 'L1';
      defaultDurationMs: number;
      id: string;
      cardInstanceId: string;
    }
  | {
      kind: 'location_move_arc';
      level: 'L1';
      defaultDurationMs: number;
      id: string;
      fromLocationId: string;
      toLocationId: string;
      actorName: string;
    }
  | {
      kind: 'situation_event_flip';
      level: 'L1';
      defaultDurationMs: number;
      id: string;
      anchorSelector: string;
      labelZh: string;
    }
  | {
      kind: 'battle_victory_crown';
      level: 'L2';
      defaultDurationMs: number;
      id: string;
      winnerPlayerIds: readonly string[];
      locationId?: string;
      labelZh: string;
    };

const MAX_SEEN_IDS = 256;

export class F06CRuleVfxTracker {
  private initialized = false;
  private lastSeq = 0;
  private lastPhaseKey: string | null = null;
  private knownExhaustedIds = new Set<string>();
  private seenIds = new Set<string>();

  private remember(id: string): boolean {
    if (!id || this.seenIds.has(id)) return false;
    this.seenIds.add(id);
    if (this.seenIds.size > MAX_SEEN_IDS) {
      const oldest = this.seenIds.values().next().value;
      if (oldest !== undefined) this.seenIds.delete(oldest);
    }
    return true;
  }

  public reset(): void {
    this.initialized = false;
    this.lastSeq = 0;
    this.lastPhaseKey = null;
    this.knownExhaustedIds.clear();
    this.seenIds.clear();
  }

  /**
   * Ingests current authoritative projection state.
   * First call after construction or `reset()` silently records the baseline so
   * reconnect, undo, perspective switch, and room reload NEVER replay historical VFX.
   */
  public ingest(params: {
    matchScope: string;
    round: number;
    phaseLabel: string;
    recentVisualEvents: readonly ProjectedVisualEvent[];
    exhaustedCardIds: readonly string[];
  }): F06CRuleVfxPulse[] {
    const { matchScope, round, phaseLabel, recentVisualEvents, exhaustedCardIds } = params;
    const phaseKey = `${round}:${phaseLabel}`;
    const maxSeq = recentVisualEvents.reduce((acc, ev) => Math.max(acc, ev.seq), this.lastSeq);

    if (!this.initialized) {
      this.initialized = true;
      this.lastSeq = maxSeq;
      this.lastPhaseKey = phaseKey;
      this.knownExhaustedIds = new Set(exhaustedCardIds);
      return [];
    }

    const pulses: F06CRuleVfxPulse[] = [];

    // VFX-16: Authoritative phase transition banner (L1, 380ms)
    if (phaseLabel && this.lastPhaseKey !== phaseKey) {
      const id = `${matchScope}:phase:${phaseKey}`;
      if (this.remember(id)) {
        pulses.push({
          kind: 'phase_banner',
          level: 'L1',
          defaultDurationMs: 380,
          id,
          round,
          phaseLabel,
        });
      }
      this.lastPhaseKey = phaseKey;
    }

    // VFX-07: First permanent exhaustion / seal stamp (L1, 260ms)
    // Only fires on false -> true transition of permanently exhausted skills.
    const nextExhausted = new Set(exhaustedCardIds);
    for (const cid of nextExhausted) {
      if (!this.knownExhaustedIds.has(cid)) {
        const id = `${matchScope}:skill-exhausted:${cid}`;
        if (this.remember(id)) {
          pulses.push({
            kind: 'skill_exhausted_stamp',
            level: 'L1',
            defaultDurationMs: 260,
            id,
            cardInstanceId: cid,
          });
        }
      }
    }
    this.knownExhaustedIds = nextExhausted;

    // Authoritative ProjectedVisualEvents (seq > lastSeq)
    const fresh = recentVisualEvents.filter((ev) => ev.seq > this.lastSeq);
    this.lastSeq = maxSeq;

    for (const ev of fresh) {
      const scopedId = `${matchScope}:f06c:seq:${ev.seq}:${ev.eventId}`;

      // VFX-15: Effect Defeat localized dark-crimson stamp (L2, 440ms)
      if (ev.kind === 'effect_defeat_timing') {
        const targets =
          ev.targetPlayerIds && ev.targetPlayerIds.length > 0
            ? ev.targetPlayerIds
            : ev.actorPlayerId
              ? [ev.actorPlayerId]
              : [];
        if (targets.length > 0 && this.remember(scopedId)) {
          pulses.push({
            kind: 'effect_defeat_stamp',
            level: 'L2',
            defaultDurationMs: 440,
            id: scopedId,
            targetPlayerIds: targets,
            timing: ev.defeatTiming ?? 'immediate_in_phase',
          });
        }
        continue;
      }

      // VFX-11: Immunity / resistance localized shield ripple (L2, 420ms)
      if (ev.kind === 'immunity_shield') {
        const targets =
          ev.targetPlayerIds && ev.targetPlayerIds.length > 0
            ? ev.targetPlayerIds
            : ev.actorPlayerId
              ? [ev.actorPlayerId]
              : [];
        if (targets.length > 0 && this.remember(scopedId)) {
          const labelZh =
            ev.immunityKind === 'luck_ignore_defeat'
              ? '免疫败北'
              : ev.immunityKind === 'immune_to_other_player_abilities'
                ? '不受影响'
                : '效果免疫';
          pulses.push({
            kind: 'immunity_shield_ripple',
            level: 'L2',
            defaultDurationMs: 420,
            id: scopedId,
            targetPlayerIds: targets,
            labelZh,
          });
        }
        continue;
      }

      // VFX-05: Temporary remove started / returned (L1, 380ms)
      if (ev.kind === 'temporary_remove_started' || ev.kind === 'temporary_remove_returned') {
        if (this.remember(scopedId)) {
          pulses.push({
            kind: 'temp_remove_seal',
            level: 'L1',
            defaultDurationMs: 380,
            id: scopedId,
            mode: ev.kind === 'temporary_remove_started' ? 'started' : 'returned',
            actorPlayerId: ev.actorPlayerId,
            cardInstanceId: ev.cardInstanceId,
            cardName: ev.visibility === 'public' ? ev.cardName : undefined,
            returnZone: ev.returnZone,
          });
        }
      }
    }

    return pulses;
  }
}
