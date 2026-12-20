/**
 * FD Phase F05-C.1 — Unified VFX Event Dispatcher (C1-01 / C1-04)
 *
 * Single authoritative entry point coordinating `AnimationManager` (legacy cut-ins,
 * command spell ignite, moon cell scan, card flight, causal links, skill feedback)
 * and `MicroVfxController` (comet arc, skill cyan rings, player-adjacent resource
 * deltas, buff/debuff rays, residual anchor ripples, action log sweep).
 *
 * Guarantees:
 * - Every gameplay event maps to ONE primary visual feedback (no dual firing).
 * - Normal skill activation and Command Spell consumption are strictly separated.
 * - Speed, reduced-motion, deduplication, and flush/restore lifecycle stay in sync.
 * - Purely observational: never mutates Runtime state or blocks interactions.
 */

import { animationManager, type AnimationManager } from './AnimationManager';
import {
  microVfxController,
  type MicroVfxController,
  type MicroVfxRect,
} from './MicroVfxController';
import type {
  AnimationSettings,
  AnimationSpeed,
  CausalLinkScope,
  CausalLinkTone,
  FdLocationId,
  FdResourceKind,
  RevealedDiscardCardVfxEntry,
} from './vfx-types';

export type UnifiedVfxEvent =
  | {
      kind: 'skill_activate';
      eventId: string;
      targetRect: MicroVfxRect;
      cardId?: string;
      destinationRect?: MicroVfxRect;
      tone?: 'cyan_gold' | 'gold';
      isPassive?: boolean;
    }
  | {
      kind: 'command_spell';
      eventId: string;
      playerId: string;
      playerName?: string;
      sealIndex: 0 | 1 | 2;
      effectLabel: string;
      sourceRect?: MicroVfxRect;
      destinationRect?: MicroVfxRect;
    }
  | {
      kind: 'resource_delta';
      eventId: string;
      playerId: string;
      resource: FdResourceKind;
      prevValue: number;
      nextValue: number;
      targetRect: MicroVfxRect;
      movementCostLinked?: boolean;
    }
  | {
      kind: 'buff_change';
      eventId: string;
      playerId?: string;
      tokenId?: string;
      targetRect: MicroVfxRect;
      prevStacks: number;
      nextStacks: number;
      tone: 'buff' | 'debuff' | 'neutral';
    }
  | {
      kind: 'residual_enter';
      eventId: string;
      cardInstanceId: string;
      isResidual: boolean;
      targetRect: MicroVfxRect;
    }
  | {
      kind: 'card_play_confirm';
      eventId: string;
      fromRect: MicroVfxRect;
      toRect: MicroVfxRect;
      isFaceDown: boolean;
      label?: string;
    }
  | {
      kind: 'card_stage';
      eventId: string;
      fromRect: MicroVfxRect;
      toRect: MicroVfxRect;
      isFaceDown: boolean;
      label?: string;
    }
  | {
      kind: 'card_zone_route';
      eventId: string;
      fromRect: MicroVfxRect;
      toRect: MicroVfxRect;
      label: string;
    }
  | {
      kind: 'card_return';
      eventId: string;
      fromRect: MicroVfxRect;
      toRect: MicroVfxRect;
      isFaceDown: boolean;
      label?: string;
      cancelPreview?: boolean;
    }
  | {
      kind: 'card_draw';
      eventId: string;
      fromRect: MicroVfxRect;
      toRect: MicroVfxRect;
      isFaceDown?: boolean;
      special?: boolean;
      label?: string;
      delayMs?: number;
    }
  | {
      kind: 'deck_shuffle';
      eventId: string;
      fromRect: MicroVfxRect;
      toRect: MicroVfxRect;
      label?: string;
      delayMs?: number;
    }
  | {
      kind: 'true_name_reveal';
      eventId: string;
      playerId: string;
      playerName?: string;
      servantId: string;
      servantName: string;
      servantClass?: string;
      noblePhantasmName?: string;
    }
  | {
      kind: 'moon_cell_state';
      eventId: string;
      active: boolean;
      side: 'FRONT' | 'BACK';
    }
  | {
      kind: 'shinto_events_reveal';
      eventId: string;
      eventIds: string[];
    }
  | {
      kind: 'causal_link';
      eventId: string;
      sourcePlayerId?: string;
      sourceLocationId?: FdLocationId;
      scope: CausalLinkScope;
      targetPlayerIds: string[];
      targetLocationId?: FdLocationId;
      tone: CausalLinkTone;
      label?: string;
    }
  | {
      kind: 'skill_effect_feedback';
      eventId: string;
      playerId?: string;
      playerName?: string;
      cardName?: string;
      revealedDiscardCards?: RevealedDiscardCardVfxEntry[];
      costDelta?: number;
      newCost?: number;
      powerDelta?: number;
      matched?: boolean;
      summaryZh?: string;
    };

const MAX_SEEN_EVENT_IDS = 512;

export class VfxDispatcher {
  private readonly anim: AnimationManager;
  private readonly micro: MicroVfxController;
  private seenEventIds = new Set<string>();

  constructor(
    anim: AnimationManager = animationManager,
    micro: MicroVfxController = microVfxController,
  ) {
    this.anim = anim;
    this.micro = micro;
    // Ensure both controllers start from synchronized settings
    const initial = this.anim.getSettings();
    this.micro.setSpeed(initial.speed);
    this.micro.setReducedMotion(initial.reduceMotion);
  }

  public getSettings(): AnimationSettings {
    return this.anim.getSettings();
  }

  public setSpeed(speed: AnimationSpeed): void {
    this.anim.updateSettings({ speed });
    this.micro.setSpeed(speed);
  }

  public setReducedMotion(reduceMotion: boolean): void {
    this.anim.updateSettings({ reduceMotion });
    this.micro.setReducedMotion(reduceMotion);
  }

  public updateSettings(partial: Partial<AnimationSettings>): void {
    this.anim.updateSettings(partial);
    const merged = this.anim.getSettings();
    this.micro.setSpeed(merged.speed);
    this.micro.setReducedMotion(merged.reduceMotion);
  }

  public isEnabled(): boolean {
    return this.anim.isEnabled();
  }

  public isReducedMotion(): boolean {
    return this.anim.isReducedMotion();
  }

  public getSeenEventCount(): number {
    return this.seenEventIds.size;
  }

  private remember(eventId: string): boolean {
    if (!eventId || this.seenEventIds.has(eventId)) return false;
    this.seenEventIds.add(eventId);
    if (this.seenEventIds.size > MAX_SEEN_EVENT_IDS) {
      const oldest = this.seenEventIds.values().next().value;
      if (oldest !== undefined) this.seenEventIds.delete(oldest);
    }
    return true;
  }

  /**
   * Dispatches a single gameplay visual event to its ONE designated visual handler.
   * Returns true if the event was accepted for dispatch (not deduplicated).
   */
  public dispatch(event: UnifiedVfxEvent, presentationPace = 1): boolean {
    if (!this.remember(event.eventId)) return false;

    switch (event.kind) {
      case 'skill_activate':
        return this.micro.emitSkillActivate({
          presentationPace,
          eventId: event.eventId,
          targetRect: event.targetRect,
          cardId: event.cardId,
          destinationRect: event.destinationRect,
          tone: event.tone,
          isPassive: event.isPassive,
        });

      case 'command_spell':
        // Strictly crimson command spell VFX only — NEVER triggers skill_activate cyan rings
        this.anim.dispatchVisualEvents([
          {
            id: event.eventId,
            type: 'COMMAND_SPELL_USED',
            playerId: event.playerId,
            playerName: event.playerName,
            sealIndex: event.sealIndex,
            effectLabel: event.effectLabel,
          },
        ]);
        if (event.sourceRect) {
          this.micro.emitCommandSpellBurst({
            eventId: event.eventId,
            sourceRect: event.sourceRect,
            destinationRect: event.destinationRect,
            sealIndex: event.sealIndex,
          });
        }
        return !this.anim.isOff();

      case 'resource_delta':
        // Single player-adjacent numeric feedback (per-player coalesced) — NEVER duplicates legacy floater
        return this.micro.emitNumericDelta({
          presentationPace,
          eventId: event.eventId,
          coalesceKey: `${event.resource.toLowerCase()}:${event.playerId}`,
          targetRect: event.targetRect,
          resource: event.resource,
          prevValue: event.prevValue,
          nextValue: event.nextValue,
          movementCostLinked: event.movementCostLinked,
        });

      case 'buff_change':
        return this.micro.emitBuffChange({
          eventId: event.eventId,
          targetRect: event.targetRect,
          prevStacks: event.prevStacks,
          nextStacks: event.nextStacks,
          tone: event.tone,
        });

      case 'residual_enter':
        return this.micro.emitResidualEnter({
          eventId: event.eventId,
          cardInstanceId: event.cardInstanceId,
          isResidual: event.isResidual,
          targetRect: event.targetRect,
        });

      case 'card_play_confirm':
        if (event.isFaceDown) {
          // Face-down play: single dark card flight (no golden comet)
          this.anim.enqueueCardFlight({
            id: event.eventId,
            kind: 'confirm',
            isFaceDown: true,
            label: event.label,
            fromRect: event.fromRect,
            toRect: event.toRect,
          });
          return this.anim.isEnabled();
        }
        // Normal face-up confirm play: single comet + landing impact frame (no duplicate card flight)
        return this.micro.emitPlayComet({
          presentationPace,
          eventId: event.eventId,
          fromRect: event.fromRect,
          toRect: event.toRect,
        });

      case 'card_stage':
        this.anim.enqueueCardFlight({
          id: event.eventId,
          kind: 'stage',
          isFaceDown: event.isFaceDown,
          label: event.label,
          fromRect: event.fromRect,
          toRect: event.toRect,
        });
        return this.anim.isEnabled();

      case 'card_zone_route':
        this.anim.enqueueCardFlight({
          id: event.eventId,
          kind: 'route',
          isFaceDown: true,
          label: event.label,
          fromRect: event.fromRect,
          toRect: event.toRect,
        });
        return this.anim.isEnabled();

      case 'card_return':
        this.anim.enqueueCardFlight({
          id: event.eventId,
          kind: event.cancelPreview ? 'cancel_preview' : 'return',
          isFaceDown: event.isFaceDown,
          label: event.label,
          fromRect: event.fromRect,
          toRect: event.toRect,
        });
        return this.anim.isEnabled();

      case 'card_draw':
        this.anim.enqueueCardFlight({
          id: event.eventId,
          kind: event.special ? 'special_draw' : 'draw',
          isFaceDown: event.isFaceDown ?? true,
          label: event.label ?? (event.special ? '专属抽牌' : '补牌'),
          ...(event.delayMs !== undefined ? { delayMs: event.delayMs } : {}),
          fromRect: event.fromRect,
          toRect: event.toRect,
        });
        return this.anim.isEnabled();

      case 'deck_shuffle':
        this.anim.enqueueCardFlight({
          id: event.eventId,
          kind: 'shuffle',
          isFaceDown: true,
          label: event.label ?? '洗牌',
          ...(event.delayMs !== undefined ? { delayMs: event.delayMs } : {}),
          fromRect: event.fromRect,
          toRect: event.toRect,
        });
        return this.anim.isEnabled();

      case 'true_name_reveal':
        this.anim.dispatchVisualEvents([
          {
            id: event.eventId,
            type: 'TRUE_NAME_REVEAL',
            playerId: event.playerId,
            playerName: event.playerName,
            servantId: event.servantId,
            servantName: event.servantName,
            servantClass: event.servantClass,
            noblePhantasmName: event.noblePhantasmName,
          },
        ]);
        return !this.anim.isOff();

      case 'moon_cell_state':
        this.anim.dispatchVisualEvents([
          {
            id: event.eventId,
            type: 'MOON_CELL_STATE',
            active: event.active,
            side: event.side,
          },
        ]);
        return !this.anim.isOff();

      case 'shinto_events_reveal':
        this.anim.dispatchVisualEvents([
          {
            id: event.eventId,
            type: 'SHINTO_EVENTS_REVEAL',
            eventIds: event.eventIds,
          },
        ]);
        return this.anim.isEnabled();

      case 'causal_link':
        this.anim.dispatchVisualEvents([
          {
            id: event.eventId,
            type: 'CAUSAL_LINK',
            sourcePlayerId: event.sourcePlayerId,
            sourceLocationId: event.sourceLocationId,
            scope: event.scope,
            targetPlayerIds: event.targetPlayerIds,
            targetLocationId: event.targetLocationId,
            tone: event.tone,
            label: event.label,
          },
        ]);
        return this.anim.isEnabled();

      case 'skill_effect_feedback':
        this.anim.dispatchVisualEvents([
          {
            id: event.eventId,
            type: 'SKILL_EFFECT_FEEDBACK',
            playerId: event.playerId,
            playerName: event.playerName,
            cardName: event.cardName,
            revealedDiscardCards: event.revealedDiscardCards,
            costDelta: event.costDelta,
            newCost: event.newCost,
            powerDelta: event.powerDelta,
            matched: event.matched,
            summaryZh: event.summaryZh,
          },
        ]);
        return !this.anim.isOff();
    }
  }

  public dispatchBatch(events: readonly UnifiedVfxEvent[], presentationPace = 1): number {
    let accepted = 0;
    for (const ev of events) {
      if (this.dispatch(ev, presentationPace)) accepted += 1;
    }
    return accepted;
  }

  public ingestActionLogs(entries: ReadonlyArray<{ id: string }>): string[] {
    return this.micro.ingestActionLogs(entries);
  }

  public syncActiveResiduals(activeResidualIds: readonly string[]): void {
    this.micro.syncActiveResiduals(activeResidualIds);
  }

  public flushAll(): void {
    this.anim.flushAll();
    this.micro.flushAll();
  }

  public resetForRestore(): void {
    this.seenEventIds.clear();
    this.anim.flushAll();
    this.micro.resetForRestore();
  }
}

export const vfxDispatcher = new VfxDispatcher(animationManager, microVfxController);
