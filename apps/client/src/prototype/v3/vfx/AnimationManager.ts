import type {
  AnimationSettings,
  CardFlightVfxItem,
  CausalLinkVfxItem,
  CommandSpellBurstItem,
  FdResourceKind,
  GameVisualEvent,
  MergedResourceFloater,
  MoonCellVfxItem,
  ShintoEventsRevealItem,
  SkillEffectFeedbackItem,
  TrueNameCutInItem,
} from './vfx-types';

type ResourceListener = (floater: MergedResourceFloater) => void;
type CutInListener = (cutIn: TrueNameCutInItem) => void;
type CommandSpellListener = (burst: CommandSpellBurstItem) => void;
type ShintoRevealListener = (item: ShintoEventsRevealItem) => void;
type MoonCellListener = (item: MoonCellVfxItem) => void;
type CausalLinkListener = (item: CausalLinkVfxItem) => void;
type SkillFeedbackListener = (item: SkillEffectFeedbackItem) => void;
type CardFlightListener = (item: CardFlightVfxItem) => void;
type FlushListener = () => void;
type SettingsListener = (settings: AnimationSettings) => void;

/**
 * Decoupled AnimationManager for FD Arcane Table.
 * - Never blocks gameplay state or user clicks.
 * - Merges rapid same-target resource deltas within a 150ms window (e.g. -1 x3 -> -3 合并×3).
 * - Deduplicates by stable event ID so re-renders never replay completed VFX.
 * - Supports Batch 1 (Resource/Seal/CutIn), Batch 2 (Shinto/MoonCell), Batch 3 (3-Tier Causal Links).
 */
export class AnimationManager {
  private settings: AnimationSettings = {
    speed: 1,
    reduceMotion: false,
    enableHighlightCutIns: true,
  };

  private mergeBuffers = new Map<
    string,
    {
      sum: number;
      count: number;
      playerName?: string;
      timer: ReturnType<typeof setTimeout> | null;
    }
  >();

  private processedEventIds = new Set<string>();
  private static readonly MAX_PROCESSED_EVENT_IDS = 512;
  private resourceListeners = new Set<ResourceListener>();
  private cutInListeners = new Set<CutInListener>();
  private commandSpellListeners = new Set<CommandSpellListener>();
  private shintoRevealListeners = new Set<ShintoRevealListener>();
  private moonCellListeners = new Set<MoonCellListener>();
  private causalLinkListeners = new Set<CausalLinkListener>();
  private skillFeedbackListeners = new Set<SkillFeedbackListener>();
  private cardFlightListeners = new Set<CardFlightListener>();
  private flushListeners = new Set<FlushListener>();
  private settingsListeners = new Set<SettingsListener>();

  public getSettings(): AnimationSettings {
    return { ...this.settings };
  }

  public updateSettings(partial: Partial<AnimationSettings>): void {
    this.settings = { ...this.settings, ...partial };
    if (this.isOff()) {
      this.flushAll();
    } else if (!this.isEnabled()) {
      this.flushPendingBuffers();
    }
    const snapshot = this.getSettings();
    this.settingsListeners.forEach((fn) => fn(snapshot));
  }

  public isReducedMotion(): boolean {
    if (this.settings.reduceMotion) return true;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return true;
    }
    return false;
  }

  public isOff(): boolean {
    return this.settings.speed <= 0;
  }

  public isEnabled(): boolean {
    if (this.isOff() || this.isReducedMotion()) return false;
    return true;
  }

  /**
   * Scales base duration by current speed.
   * Returns 0ms when speed is 0 (off) or reduceMotion is active.
   */
  public duration(baseMs: number): number {
    if (!this.isEnabled() || baseMs <= 0) return 0;
    return Math.max(30, Math.round(baseMs / this.settings.speed));
  }

  /**
   * Duration for essential static informational banners (True Name / Command Spell / Moon Cell / Skill Feedback)
   * when reduced-motion is enabled (still returns 0 when VFX are completely off via speed === 0).
   */
  public staticBannerDuration(baseMs: number): number {
    if (this.isOff() || baseMs <= 0) return 0;
    if (this.isReducedMotion()) {
      return Math.min(1200, Math.max(400, Math.round(baseMs * 0.6)));
    }
    return Math.max(30, Math.round(baseMs / this.settings.speed));
  }

  public onSettingsChange(listener: SettingsListener): () => void {
    this.settingsListeners.add(listener);
    return () => this.settingsListeners.delete(listener);
  }

  public onResourceFloater(listener: ResourceListener): () => void {
    this.resourceListeners.add(listener);
    return () => this.resourceListeners.delete(listener);
  }

  public onTrueNameCutIn(listener: CutInListener): () => void {
    this.cutInListeners.add(listener);
    return () => this.cutInListeners.delete(listener);
  }

  public onCommandSpellBurst(listener: CommandSpellListener): () => void {
    this.commandSpellListeners.add(listener);
    return () => this.commandSpellListeners.delete(listener);
  }

  public onShintoEventsReveal(listener: ShintoRevealListener): () => void {
    this.shintoRevealListeners.add(listener);
    return () => this.shintoRevealListeners.delete(listener);
  }

  public onMoonCellState(listener: MoonCellListener): () => void {
    this.moonCellListeners.add(listener);
    return () => this.moonCellListeners.delete(listener);
  }

  public onCausalLink(listener: CausalLinkListener): () => void {
    this.causalLinkListeners.add(listener);
    return () => this.causalLinkListeners.delete(listener);
  }

  public onSkillEffectFeedback(listener: SkillFeedbackListener): () => void {
    this.skillFeedbackListeners.add(listener);
    return () => this.skillFeedbackListeners.delete(listener);
  }

  public dispatchVisualEvents(events: readonly GameVisualEvent[]): void {
    for (const ev of events) {
      if (this.processedEventIds.has(ev.id)) continue;
      this.processedEventIds.add(ev.id);
      if (this.processedEventIds.size > AnimationManager.MAX_PROCESSED_EVENT_IDS) {
        const oldest = this.processedEventIds.values().next().value;
        if (oldest !== undefined) this.processedEventIds.delete(oldest);
      }

      if (ev.type === 'RESOURCE_DELTA') {
        this.enqueueResourceDelta(ev.playerId, ev.resource, ev.delta, 150, ev.playerName);
      } else if (ev.type === 'TRUE_NAME_REVEAL') {
        this.enqueueTrueNameCutIn({
          id: ev.id,
          playerId: ev.playerId,
          playerName: ev.playerName,
          servantName: ev.servantName,
          servantClass: ev.servantClass ?? 'Servant',
          noblePhantasmName: ev.noblePhantasmName,
        });
      } else if (ev.type === 'COMMAND_SPELL_USED') {
        this.enqueueCommandSpellBurst({
          id: ev.id,
          playerId: ev.playerId,
          playerName: ev.playerName,
          sealIndex: ev.sealIndex,
          effectLabel: ev.effectLabel,
        });
      } else if (ev.type === 'SHINTO_EVENTS_REVEAL') {
        this.enqueueShintoEventsReveal({ id: ev.id, eventIds: ev.eventIds });
      } else if (ev.type === 'MOON_CELL_STATE') {
        this.enqueueMoonCellState({ id: ev.id, active: ev.active, side: ev.side });
      } else if (ev.type === 'CAUSAL_LINK') {
        this.enqueueCausalLink({
          id: ev.id,
          sourcePlayerId: ev.sourcePlayerId,
          sourceLocationId: ev.sourceLocationId,
          scope: ev.scope,
          targetPlayerIds: ev.targetPlayerIds,
          targetLocationId: ev.targetLocationId,
          tone: ev.tone,
          label: ev.label,
        });
      } else if (ev.type === 'SKILL_EFFECT_FEEDBACK') {
        this.enqueueSkillEffectFeedback({
          id: ev.id,
          playerId: ev.playerId,
          playerName: ev.playerName,
          cardName: ev.cardName,
          revealedDiscardCards: ev.revealedDiscardCards,
          costDelta: ev.costDelta,
          newCost: ev.newCost,
          powerDelta: ev.powerDelta,
          matched: ev.matched,
          summaryZh: ev.summaryZh,
        });
      } else if (ev.type === 'CARD_FLIGHT') {
        this.enqueueCardFlight({
          id: ev.id,
          kind: ev.kind,
          isFaceDown: ev.isFaceDown,
          label: ev.label,
          fromRect: ev.fromRect,
          toRect: ev.toRect,
        });
      }
    }
  }

  public enqueueResourceDelta(
    playerId: string,
    resource: FdResourceKind,
    delta: number,
    windowMs = 150,
    playerName?: string,
  ): void {
    if (!this.isEnabled() || delta === 0) return;

    const key = `${playerId}:${resource}`;
    const existing = this.mergeBuffers.get(key);
    const bucket = existing ?? { sum: 0, count: 0, playerName, timer: null };

    bucket.sum += delta;
    bucket.count += 1;
    if (playerName) bucket.playerName = playerName;

    if (bucket.timer) {
      clearTimeout(bucket.timer);
    }

    bucket.timer = setTimeout(() => {
      const { sum, count, playerName: resolvedName } = bucket;
      this.mergeBuffers.delete(key);
      if (sum !== 0 && this.isEnabled()) {
        const floater: MergedResourceFloater = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          playerId,
          playerName: resolvedName,
          resource,
          totalDelta: sum,
          hitCount: count,
        };
        this.resourceListeners.forEach((fn) => fn(floater));
      }
    }, windowMs);

    this.mergeBuffers.set(key, bucket);
  }

  public enqueueTrueNameCutIn(item: TrueNameCutInItem): void {
    if (this.isOff() || !this.settings.enableHighlightCutIns) return;
    this.cutInListeners.forEach((fn) => fn(item));
  }

  public enqueueCommandSpellBurst(item: CommandSpellBurstItem): void {
    if (this.isOff()) return;
    this.commandSpellListeners.forEach((fn) => fn(item));
  }

  public enqueueShintoEventsReveal(item: ShintoEventsRevealItem): void {
    if (!this.isEnabled() || item.eventIds.length === 0) return;
    this.shintoRevealListeners.forEach((fn) => fn(item));
  }

  public enqueueMoonCellState(item: MoonCellVfxItem): void {
    if (this.isOff()) return;
    this.moonCellListeners.forEach((fn) => fn(item));
  }

  public enqueueCausalLink(item: CausalLinkVfxItem): void {
    if (!this.isEnabled()) return;
    // Enforce 3-tier anti-spiderweb rule: >= 3 player targets automatically upgrades to AOE_LOCATION
    const normalizedScope =
      item.scope === 'SINGLE' && item.targetPlayerIds.length >= 3 ? 'AOE_LOCATION' : item.scope;
    this.causalLinkListeners.forEach((fn) => fn({ ...item, scope: normalizedScope }));
  }

  public enqueueSkillEffectFeedback(item: SkillEffectFeedbackItem): void {
    if (this.isOff()) return;
    this.skillFeedbackListeners.forEach((fn) => fn(item));
  }

  public enqueueCardFlight(item: CardFlightVfxItem): void {
    if (!this.isEnabled()) return;
    this.cardFlightListeners.forEach((fn) => fn(item));
  }

  public onCardFlight(listener: CardFlightListener): () => void {
    this.cardFlightListeners.add(listener);
    return () => this.cardFlightListeners.delete(listener);
  }

  public onFlush(listener: FlushListener): () => void {
    this.flushListeners.add(listener);
    return () => this.flushListeners.delete(listener);
  }

  private flushPendingBuffers(): void {
    this.mergeBuffers.forEach((b) => {
      if (b.timer) clearTimeout(b.timer);
    });
    this.mergeBuffers.clear();
  }

  /** Clears all pending timers and deduplication history (use on reconnect or match reset). */
  public flushAll(): void {
    this.flushPendingBuffers();
    this.processedEventIds.clear();
    this.flushListeners.forEach((fn) => fn());
  }
}

export const animationManager = new AnimationManager();
