/**
 * FD Phase F05-C — Unified Micro-VFX Controller (fd-micro-vfx-v1)
 *
 * Manages event recognition, stable-ID deduplication, non-blocking visual queue,
 * reconnect/restore silent baseline sync, reduced-motion degradation, and full
 * cleanup on unmount. Never mutates game state or fabricates Runtime events.
 */

import type { AnimationSpeed } from './vfx-types';

export interface MicroVfxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type MicroVfxOverlayItem =
  | {
      kind: 'comet';
      id: string;
      eventId: string;
      fromRect: MicroVfxRect;
      toRect: MicroVfxRect;
    }
  | {
      kind: 'impact_frame';
      id: string;
      eventId: string;
      rect: MicroVfxRect;
    }
  | {
      kind: 'skill_burst';
      id: string;
      eventId: string;
      centerX: number;
      centerY: number;
      cardId?: string;
      sourceRect?: MicroVfxRect;
      destinationRect?: MicroVfxRect;
      tone?: 'cyan_gold' | 'gold';
      isPassive?: boolean;
    }
  | {
      kind: 'command_spell_burst';
      id: string;
      eventId: string;
      sourceRect: MicroVfxRect;
      destinationRect?: MicroVfxRect;
      sealIndex: 0 | 1 | 2;
    }
  | {
      kind: 'delta_float';
      id: string;
      eventId: string;
      coalesceKey: string;
      centerX: number;
      centerY: number;
      resource: 'POWER' | 'MANA' | 'VP';
      delta: number;
      showMoveCostDiamond: boolean;
    }
  | {
      kind: 'buff_rays';
      id: string;
      eventId: string;
      centerX: number;
      topY: number;
      tone: 'buff' | 'debuff' | 'neutral';
    }
  | {
      kind: 'residual_ripple';
      id: string;
      eventId: string;
      centerX: number;
      centerY: number;
      cardInstanceId: string;
    };

export interface MicroVfxSnapshot {
  items: readonly (MicroVfxOverlayItem & {presentationPace?: number})[];
  freshLogIds: ReadonlySet<string>;
  reducedMotion: boolean;
  speed: AnimationSpeed;
}

type SnapshotListener = (snapshot: MicroVfxSnapshot) => void;

const MAX_SEEN_EVENT_IDS = 512;
export const MAX_ACTIVE_MICRO_VFX_ITEMS = 24;

export const MICRO_VFX_DURATIONS = {
  playFlightMs: 340,
  impactFrameMs: 220,
  skillBurstMs: 440,
  commandSpellBurstMs: 560,
  deltaFloatMs: 420,
  buffRaysMs: 380,
  residualRippleMs: 420,
  logSweepMs: 460,
  reducedStaticMs: 320,
} as const;

export class MicroVfxController {
  private items: (MicroVfxOverlayItem & {presentationPace?: number})[] = [];
  private freshLogIds = new Set<string>();
  private seenEventIds = new Set<string>();
  private knownLogIds = new Set<string>();
  private knownResidualIds = new Set<string>();
  private logsBaselineSynced = false;
  private residualsBaselineSynced = false;
  private manualReducedMotion = false;
  private speed: AnimationSpeed = 1;
  private testHoldMs: number | null = null;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private listeners = new Set<SnapshotListener>();

  public isReducedMotion(): boolean {
    if (this.manualReducedMotion) return true;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }

  public getSpeed(): AnimationSpeed {
    return this.speed;
  }

  public isOff(): boolean {
    return this.speed <= 0;
  }

  public setSpeed(speed: AnimationSpeed): void {
    if (this.speed === speed) return;
    this.speed = speed;
    if (speed <= 0) {
      this.flushAll();
      return;
    }
    this.emitSnapshot();
  }

  /** Scales base duration by current unified VFX speed without resetting active items. */
  public scaleDuration(baseMs: number): number {
    if (this.speed <= 0 || baseMs <= 0) return 0;
    return Math.max(40, Math.round(baseMs / this.speed));
  }

  public setReducedMotion(reduced: boolean): void {
    if (this.manualReducedMotion === reduced) return;
    this.manualReducedMotion = reduced;
    this.emitSnapshot();
  }

  /** Test-only hook for Playwright frame capture; never set in production. */
  public setTestHoldMs(ms: number | null): void {
    this.testHoldMs = ms;
  }

  public getSnapshot(): MicroVfxSnapshot {
    return {
      items: [...this.items],
      freshLogIds: new Set(this.freshLogIds),
      reducedMotion: this.isReducedMotion(),
      speed: this.speed,
    };
  }

  public getActiveTimerCount(): number {
    return this.timers.size;
  }

  public getListenerCount(): number {
    return this.listeners.size;
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Silent baseline sync on initial mount, reconnect, replay load, or restore.
   * Seeds known log/residual IDs so historical state NEVER triggers live animations.
   */
  public syncBaseline(baseline: {
    logIds?: readonly string[];
    residualIds?: readonly string[];
  }): void {
    if (baseline.logIds) {
      this.knownLogIds.clear();
      for (const id of baseline.logIds) this.knownLogIds.add(id);
      this.logsBaselineSynced = true;
    }
    if (baseline.residualIds) {
      this.knownResidualIds.clear();
      for (const id of baseline.residualIds) this.knownResidualIds.add(id);
      this.residualsBaselineSynced = true;
    }
    this.freshLogIds.clear();
    this.emitSnapshot();
  }

  /** Clears all pending timers and transient items (used on rollback/restore/perspective switch). */
  public flushAll(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.items = [];
    this.freshLogIds.clear();
    this.emitSnapshot();
  }

  /** Full restore/reconnect reset: flushes stale animations and resets baselines to re-seed silently. */
  public resetForRestore(): void {
    this.flushAll();
    this.seenEventIds.clear();
    this.knownLogIds.clear();
    this.knownResidualIds.clear();
    this.logsBaselineSynced = false;
    this.residualsBaselineSynced = false;
  }

  /** Full teardown on unmount: clears timers, items, and listeners. */
  public destroy(): void {
    this.flushAll();
    this.listeners.clear();
  }

  private rememberEventId(eventId: string): boolean {
    if (!eventId || this.seenEventIds.has(eventId)) return false;
    this.seenEventIds.add(eventId);
    if (this.seenEventIds.size > MAX_SEEN_EVENT_IDS) {
      const oldest = this.seenEventIds.values().next().value;
      if (oldest !== undefined) this.seenEventIds.delete(oldest);
    }
    return true;
  }

  private schedule(fn: () => void, ms: number): void {
    const effectiveMs = this.testHoldMs !== null ? Math.max(ms, this.testHoldMs) : ms;
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, effectiveMs);
    this.timers.add(id);
  }

  private pushItem(item: MicroVfxOverlayItem & {presentationPace?: number}, durationMs: number): void {
    const next = [...this.items, item];
    this.items =
      next.length > MAX_ACTIVE_MICRO_VFX_ITEMS
        ? next.slice(next.length - MAX_ACTIVE_MICRO_VFX_ITEMS)
        : next;
    this.emitSnapshot();
    this.schedule(() => {
      this.items = this.items.filter((entry) => entry.id !== item.id);
      this.emitSnapshot();
    }, durationMs);
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  /**
   * VFX-03: Confirm play 3-layer gold comet arc (340ms) + landing impact frame (220ms).
   * Must ONLY be invoked after Runtime confirms the play succeeded.
   */
  public emitPlayComet(params: {
    presentationPace?: number;
    eventId: string;
    fromRect: MicroVfxRect;
    toRect: MicroVfxRect;
  }): boolean {
    if (!this.rememberEventId(params.eventId)) return false;
    if (this.isOff() || this.isReducedMotion()) return false;

    const flightMs = this.scaleDuration(MICRO_VFX_DURATIONS.playFlightMs * (params.presentationPace ?? 1));
    const impactMs = this.scaleDuration(MICRO_VFX_DURATIONS.impactFrameMs * (params.presentationPace ?? 1));
    const cometId = `comet:${params.eventId}`;
    this.pushItem(
      {
        kind: 'comet',
          presentationPace: params.presentationPace,
        id: cometId,
        eventId: params.eventId,
        fromRect: params.fromRect,
        toRect: params.toRect,
      },
      flightMs,
    );

    this.schedule(() => {
      this.pushItem(
        {
          kind: 'impact_frame',
          presentationPace: params.presentationPace,
          id: `impact:${params.eventId}`,
          eventId: params.eventId,
          rect: params.toRect,
        },
        impactMs,
      );
    }, Math.round(flightMs * 0.72));

    return true;
  }

  /**
   * VFX-04 / F05-D D3: Phase ability & passive trigger VFX.
   * Cyan-gold / antique-gold border glow + white-core 4-point star + magic rune ring
   * + optional directional target light arc & target pulse (350–500ms).
   * Must ONLY be invoked after Runtime accepts the activation or emits an authoritative passive trigger.
   */
  public emitSkillActivate(params: {
    presentationPace?: number;
    eventId: string;
    targetRect: MicroVfxRect;
    cardId?: string;
    destinationRect?: MicroVfxRect;
    tone?: 'cyan_gold' | 'gold';
    isPassive?: boolean;
  }): boolean {
    if (!this.rememberEventId(params.eventId)) return false;
    if (this.isOff() || this.isReducedMotion()) return false;

    this.pushItem(
      {
        kind: 'skill_burst',
          presentationPace: params.presentationPace,
        id: `skill:${params.eventId}`,
        eventId: params.eventId,
        centerX: params.targetRect.left + params.targetRect.width / 2,
        centerY: params.targetRect.top + params.targetRect.height / 2,
        cardId: params.cardId,
        sourceRect: params.targetRect,
        destinationRect: params.destinationRect,
        tone: params.tone ?? (params.isPassive ? 'gold' : 'cyan_gold'),
        isPassive: params.isPassive,
      },
      this.scaleDuration(MICRO_VFX_DURATIONS.skillBurstMs * (params.presentationPace ?? 1)),
    );
    return true;
  }

  /**
   * F05-D D3: Command Spell consumption VFX (450–650ms).
   * Crimson seal flash + red 4-point star + irregular crimson shockwave + scorched burn
   * + optional crimson directional target arc. Strictly separate from normal skill VFX.
   */
  public emitCommandSpellBurst(params: {
    eventId: string;
    sourceRect: MicroVfxRect;
    destinationRect?: MicroVfxRect;
    sealIndex: 0 | 1 | 2;
  }): boolean {
    if (!this.rememberEventId(`cs-burst:${params.eventId}`)) return false;
    if (this.isOff() || this.isReducedMotion()) return false;

    this.pushItem(
      {
        kind: 'command_spell_burst',
        id: `cs:${params.eventId}`,
        eventId: params.eventId,
        sourceRect: params.sourceRect,
        destinationRect: params.destinationRect,
        sealIndex: params.sealIndex,
      },
      this.scaleDuration(MICRO_VFX_DURATIONS.commandSpellBurstMs),
    );
    return true;
  }

  /**
   * VFX-05: Authoritative numeric delta (+N / -N) with glowing diamond dot.
   * Coalesces rapid low-priority updates for the same target+resource without
   * altering authoritative values.
   * Movement cost diamond ONLY lights up when movement succeeded AND deducted mana
   * AND is causally linked (`movementCostLinked === true`).
   */
  public emitNumericDelta(params: {
    presentationPace?: number;
    eventId: string;
    coalesceKey: string;
    targetRect: MicroVfxRect;
    resource: 'POWER' | 'MANA' | 'VP';
    prevValue: number;
    nextValue: number;
    movementCostLinked?: boolean;
  }): boolean {
    const delta = params.nextValue - params.prevValue;
    if (delta === 0 || !Number.isFinite(delta)) return false;
    if (this.isOff()) return false;
    if (!this.rememberEventId(params.eventId)) return false;

    const showMoveCostDiamond = Boolean(
      params.movementCostLinked && params.resource === 'MANA' && delta < 0,
    );

    // Coalesce existing active float for the same target + resource
    const existing = this.items.find(
      (i): i is Extract<MicroVfxOverlayItem, { kind: 'delta_float' }> =>
        i.kind === 'delta_float' && i.coalesceKey === params.coalesceKey,
    );
    const mergedDelta = existing ? existing.delta + delta : delta;
    if (existing) {
      this.items = this.items.filter((i) => i.id !== existing.id);
    }

    const duration = this.isReducedMotion()
      ? MICRO_VFX_DURATIONS.reducedStaticMs
      : this.scaleDuration(MICRO_VFX_DURATIONS.deltaFloatMs * (params.presentationPace ?? 1));

    this.pushItem(
      {
        kind: 'delta_float',
          presentationPace: params.presentationPace,
        id: `delta:${params.eventId}`,
        eventId: params.eventId,
        coalesceKey: params.coalesceKey,
        centerX: params.targetRect.left + params.targetRect.width / 2,
        centerY: params.targetRect.top + params.targetRect.height / 2,
        resource: params.resource,
        delta: mergedDelta,
        showMoveCostDiamond: showMoveCostDiamond || Boolean(existing?.showMoveCostDiamond),
      },
      duration,
    );
    return true;
  }

  /**
   * VFX-06: Buff top 3 short radial lines.
   * ONLY triggers when authoritative stack count actually changed (`nextStacks !== prevStacks`).
   */
  public emitBuffChange(params: {
    eventId: string;
    targetRect: MicroVfxRect;
    prevStacks: number;
    nextStacks: number;
    tone: 'buff' | 'debuff' | 'neutral';
  }): boolean {
    if (params.prevStacks === params.nextStacks) return false;
    if (!this.rememberEventId(params.eventId)) return false;
    if (this.isOff() || this.isReducedMotion()) return false;

    this.pushItem(
      {
        kind: 'buff_rays',
        id: `buff:${params.eventId}`,
        eventId: params.eventId,
        centerX: params.targetRect.left + params.targetRect.width / 2,
        topY: params.targetRect.top,
        tone: params.tone,
      },
      this.scaleDuration(MICRO_VFX_DURATIONS.buffRaysMs),
    );
    return true;
  }

  /**
   * VFX-07: Round-end residual 3-layer gold ripple.
   * Strictly rejects ordinary discard (`isResidual !== true`) and already-known residuals.
   */
  public emitResidualEnter(params: {
    eventId: string;
    cardInstanceId: string;
    isResidual: boolean;
    targetRect: MicroVfxRect;
  }): boolean {
    if (!params.isResidual) return false;
    if (!this.residualsBaselineSynced) {
      this.knownResidualIds.add(params.cardInstanceId);
      return false;
    }
    if (this.knownResidualIds.has(params.cardInstanceId)) return false;
    this.knownResidualIds.add(params.cardInstanceId);
    if (!this.rememberEventId(params.eventId)) return false;
    if (this.isOff() || this.isReducedMotion()) return false;

    this.pushItem(
      {
        kind: 'residual_ripple',
        id: `residual:${params.eventId}`,
        eventId: params.eventId,
        centerX: params.targetRect.left + params.targetRect.width / 2,
        centerY: params.targetRect.top + params.targetRect.height / 2,
        cardInstanceId: params.cardInstanceId,
      },
      this.scaleDuration(MICRO_VFX_DURATIONS.residualRippleMs),
    );
    return true;
  }

  /**
   * Syncs removed residuals so if a card genuinely re-enters residual state later it can trigger once.
   */
  public syncActiveResiduals(activeResidualIds: readonly string[]): void {
    const activeSet = new Set(activeResidualIds);
    if (!this.residualsBaselineSynced) {
      this.knownResidualIds = activeSet;
      this.residualsBaselineSynced = true;
      return;
    }
    for (const id of [...this.knownResidualIds]) {
      if (!activeSet.has(id)) this.knownResidualIds.delete(id);
    }
  }

  /**
   * VFX-08: Action Log new entry detection using stable log IDs.
   * First call silently seeds history (zero animation on initial load / reconnect / replay).
   * Subsequent calls highlight ONLY newly seen stable IDs for one sweep.
   */
  public ingestActionLogs(entries: ReadonlyArray<{ id: string }>): string[] {
    if (!this.logsBaselineSynced) {
      for (const e of entries) this.knownLogIds.add(e.id);
      this.logsBaselineSynced = true;
      return [];
    }

    const newlyAdded: string[] = [];
    for (const entry of entries) {
      if (!entry.id || this.knownLogIds.has(entry.id)) continue;
      this.knownLogIds.add(entry.id);
      if (!this.rememberEventId(`log:${entry.id}`)) continue;
      newlyAdded.push(entry.id);
      this.freshLogIds.add(entry.id);
    }

    if (newlyAdded.length === 0) return [];

    this.emitSnapshot();
    const clearMs = this.isOff()
      ? 0
      : this.isReducedMotion()
        ? MICRO_VFX_DURATIONS.reducedStaticMs
        : this.scaleDuration(MICRO_VFX_DURATIONS.logSweepMs);
    if (clearMs <= 0) {
      for (const id of newlyAdded) this.freshLogIds.delete(id);
      this.emitSnapshot();
      return newlyAdded;
    }
    this.schedule(() => {
      for (const id of newlyAdded) this.freshLogIds.delete(id);
      this.emitSnapshot();
    }, clearMs);

    return newlyAdded;
  }
}

export const microVfxController = new MicroVfxController();
