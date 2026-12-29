import { feedbackFace, interactionFace } from '../target-choice-display';
/**
 * FD Phase F06-B — Authoritative Event-Driven VFX Router (B1–B6)
 *
 * Pure, unit-testable translation layer between Runtime projections
 * (`ProjectedVisualEvent[]`, authoritative reveal flags, residual transitions)
 * and `UnifiedVfxEvent[]` dispatched to `VfxDispatcher`.
 *
 * Guarantees:
 * - B1: `activate_ability` that opens a pending decision / response window is classified as
 *       `pending_selection` (static preparation highlight ONLY; zero premature activation VFX).
 * - B2: Passive & active triggers consume structured `recentVisualEvents` (NEVER Chinese log regex).
 * - B3: Command Spell feedback is strictly driven by authoritative `command_spell_used` events
 *       (NEVER guessed from `commandSpells` count diff); multi-seal consumption merges into ONE
 *       restrained crimson feedback with `-N`.
 * - B4: Scoped deterministic event IDs (`${matchScope}:seq:${seq}:${eventId}`); same-round
 *       residual re-entry uses transition epochs instead of `residualKey + round`.
 * - B5: No fabricated `movementCostLinked` from net mana diffs.
 * - B6: True-name reveal uses authoritative `true_name_revealed` / `servantRevealed === true`,
 *       NEVER `!servantName.includes('未知')`.
 */

import type { ProjectedVisualEvent } from '@fd/rules/match-session';
import type {
  InspectableCard,
  PlaytestClientFixture,
} from '../../../state/playtest-fixture-loader';
import type { MicroVfxRect } from './MicroVfxController';
import type { UnifiedVfxEvent } from './VfxDispatcher';

export type AbilityActivationLifecycle = 'pending_selection' | 'activated';

/**
 * B1: Determines whether an accepted `activate_ability` command actually completed activation
 * or merely opened a pending target/payment/response selection window.
 */
export function classifyActivateAbilityOutcome(params: {
  hasPendingDecision: boolean;
  hasResponseWindow?: boolean;
}): AbilityActivationLifecycle {
  if (params.hasPendingDecision || params.hasResponseWindow) {
    return 'pending_selection';
  }
  return 'activated';
}

/**
 * B4: Tracks residual card presence transitions with monotonic per-key epochs so that
 * leaving and re-entering within the SAME round generates a distinct, non-colliding eventId,
 * while steady-state re-renders produce zero duplicate events.
 */
export class ResidualTransitionTracker {
  private activeKeys = new Set<string>();
  private epochs = new Map<string, number>();
  private initialized = false;

  /**
   * Synchronizes current active residual keys and returns newly entered keys with their
   * transition epoch. On the first call after construction or `reset()`, silently baselines
   * existing keys without emitting entry transitions.
   */
  public sync(nextActiveKeys: readonly string[]): Array<{ key: string; epoch: number }> {
    const nextSet = new Set(nextActiveKeys);
    if (!this.initialized) {
      this.activeKeys = nextSet;
      for (const k of nextSet) {
        if (!this.epochs.has(k)) this.epochs.set(k, 1);
      }
      this.initialized = true;
      return [];
    }

    const entered: Array<{ key: string; epoch: number }> = [];
    for (const key of nextSet) {
      if (!this.activeKeys.has(key)) {
        const nextEpoch = (this.epochs.get(key) ?? 0) + 1;
        this.epochs.set(key, nextEpoch);
        entered.push({ key, epoch: nextEpoch });
      }
    }
    this.activeKeys = nextSet;
    return entered;
  }

  public reset(): void {
    this.activeKeys.clear();
    this.initialized = false;
  }
}

export interface VisualEventAnchorResolver {
  measureCard: (cardInstanceId: string) => MicroVfxRect | null;
  measurePlayer: (playerId: string) => MicroVfxRect | null;
  measureLocation: (locationId: string) => MicroVfxRect | null;
  measureAttackRouteZone?: (playerId: string, zone: 'deck' | 'discard' | 'attack_area') => MicroVfxRect | null;
  measureCommandSeals: (playerId: string, isSelf: boolean, sealIndex: 0 | 1 | 2) => MicroVfxRect | null;
}

export interface RoutedVisualBatch {
  events: UnifiedVfxEvent[];
  nextLastSeq: number;
  /** Players whose mana/vp delta was already emitted from authoritative visual events. */
  coveredResourceKeys: Set<string>;
  /** Players whose true-name reveal was already emitted from authoritative visual events. */
  coveredTrueNamePlayerIds: Set<string>;
}

/**
 * B2 / B3 / B4 / B6: Translates newly arrived authoritative `ProjectedVisualEvent[]`
 * into privacy-safe `UnifiedVfxEvent[]`.
 * When `lastSeq === null` (first mount, perspective switch, undo, or reconnect), silently
 * advances the cursor to the latest seq without replaying historical events.
 */
export function routeProjectedVisualEvents(params: {
  matchScope: string;
  recentVisualEvents: readonly ProjectedVisualEvent[];
  lastSeq: number | null;
  players: readonly PlaytestClientFixture['players'][number][];
  cardsById: ReadonlyMap<string, InspectableCard>;
  viewerPlayerId?: string;
  anchors: VisualEventAnchorResolver;
}): RoutedVisualBatch {
  const { recentVisualEvents, lastSeq, matchScope, players, cardsById, viewerPlayerId, anchors } =
    params;

  const maxSeq = recentVisualEvents.reduce((acc, ev) => Math.max(acc, ev.seq), lastSeq ?? 0);
  const coveredResourceKeys = new Set<string>();
  const coveredTrueNamePlayerIds = new Set<string>();

  // Silent baseline on initial mount / restore / perspective switch
  if (lastSeq === null) {
    return {
      events: [],
      nextLastSeq: maxSeq,
      coveredResourceKeys,
      coveredTrueNamePlayerIds,
    };
  }

  const playersById = new Map(players.map((p) => [p.id, p]));
  const fresh = recentVisualEvents.filter((ev) => ev.seq > lastSeq).sort((a, b) => a.seq - b.seq);
  const events: UnifiedVfxEvent[] = [];

  // The projection holds the final balance, not the balance after each receipt.
  // Walk the fresh receipts backwards, independently per player and resource.
  const balances = new Map<string, number>();
  const resourceSteps = new Map<ProjectedVisualEvent, { prevValue: number; nextValue: number }>();
  for (let i = fresh.length - 1; i >= 0; i--) {
    const ev = fresh[i]!;
    if (ev.kind !== 'resource_delta' || !ev.actorPlayerId || !ev.resource ||
        typeof ev.delta !== 'number' || !Number.isFinite(ev.delta) || ev.delta === 0) continue;
    const actor = playersById.get(ev.actorPlayerId);
    if (!actor) continue;
    const key = `${ev.actorPlayerId}:${ev.resource}`;
    const nextValue = balances.get(key) ??
      (ev.resource === 'MANA' ? actor.mana : ev.resource === 'VP' ? actor.vp : actor.totalPower);
    if (nextValue === undefined) continue;
    const prevValue = nextValue - ev.delta;
    balances.set(key, prevValue);
    resourceSteps.set(ev, { prevValue, nextValue });
  }

  // B3: Aggregate multi-seal command_spell_used events per actor in the same batch into
  // ONE brief, restrained crimson feedback showing actual consumed count `-N`.
  const commandSpellByActor = new Map<
    string,
    { count: number; lastEv: ProjectedVisualEvent; sealIndex: 0 | 1 | 2 }
  >();

  for (const ev of fresh) {
    const scopedId = `${matchScope}:seq:${ev.seq}:${ev.eventId}`;

    if (ev.kind === 'command_spell_used') {
      const actorId = ev.actorPlayerId ?? 'unknown';
      const sealIdx = (ev.sealIndex ?? 0) as 0 | 1 | 2;
      const existing = commandSpellByActor.get(actorId);
      if (existing) {
        existing.count += 1;
        existing.lastEv = ev;
        existing.sealIndex = sealIdx;
      } else {
        commandSpellByActor.set(actorId, { count: 1, lastEv: ev, sealIndex: sealIdx });
      }
      continue;
    }

    if (ev.kind === 'ability_activated') {
      // Privacy guard: only locate card anchor if the card is visible to the current viewer
      const card = ev.cardInstanceId ? interactionFace(cardsById.get(ev.cardInstanceId), viewerPlayerId) : undefined;
      const isPublicCard = Boolean(card && card.instanceId === ev.cardInstanceId);
      const sourceRect =
        (isPublicCard && ev.cardInstanceId ? anchors.measureCard(ev.cardInstanceId) : null) ??
        (ev.actorPlayerId ? anchors.measurePlayer(ev.actorPlayerId) : null);

      const firstTargetPlayer = ev.targetPlayerIds?.[0];
      const destRect =
        (firstTargetPlayer ? anchors.measurePlayer(firstTargetPlayer) : null) ??
        (ev.locationId ? anchors.measureLocation(ev.locationId) : null);

      if (sourceRect) {
        const isPassiveStyle = Boolean(
          card?.cardType?.includes('被动') ||
            (ev.actorPlayerId && viewerPlayerId && ev.actorPlayerId !== viewerPlayerId),
        );
        events.push({
          kind: 'skill_activate',
          eventId: scopedId,
          targetRect: sourceRect,
          destinationRect: destRect ?? undefined,
          cardId: isPublicCard ? ev.cardInstanceId : undefined,
          tone: isPassiveStyle ? 'gold' : 'cyan_gold',
          isPassive: isPassiveStyle,
        });
      }
      continue;
    }

    if (ev.kind === 'true_name_revealed' && ev.actorPlayerId) {
      const actor = playersById.get(ev.actorPlayerId);
      // B6 Privacy guard: only emit reveal VFX if viewer projection actually has revealed servant info
      if (actor && actor.servantRevealed && actor.servantName) {
        coveredTrueNamePlayerIds.add(actor.id);
        events.push({
          kind: 'true_name_reveal',
          eventId: scopedId,
          playerId: actor.id,
          playerName: actor.masterName,
          servantId: actor.id,
          servantName: actor.servantName,
          servantClass: 'Servant',
        });
      }
      continue;
    }

    if (ev.kind === 'immunity_shield' && ev.actorPlayerId) {
      events.push({
        kind: 'causal_link',
        eventId: scopedId,
        sourcePlayerId: ev.actorPlayerId,
        scope: 'SINGLE',
        targetPlayerIds: [ev.actorPlayerId],
        tone: 'BUFF',
        label: ev.immunityKind === 'luck_ignore_defeat' ? '免疫败北' : '能力免疫',
      });
      continue;
    }

    if (ev.kind === 'hand_all_dark_fallback') {
      const actor = ev.actorPlayerId ? playersById.get(ev.actorPlayerId) : undefined;
      events.push({
        kind: 'skill_effect_feedback',
        eventId: scopedId,
        playerId: ev.actorPlayerId,
        playerName: actor?.masterName,
        summaryZh: ev.summaryZh || '因事件牌限制该玩家无法全部明置打牌',
      });
      continue;
    }

    if (ev.kind === 'skill_effect_feedback') {
      const face = feedbackFace(ev, cardsById, viewerPlayerId);
      const actor = ev.actorPlayerId ? playersById.get(ev.actorPlayerId) : undefined;
      events.push({
        kind: 'skill_effect_feedback',
        eventId: scopedId,
        playerId: ev.actorPlayerId,
        playerName: actor?.masterName,
        cardName: ev.cardName ? face?.name : undefined,
        revealedDiscardCards: ev.revealedDiscardCards,
        costDelta: ev.costDelta,
        newCost: ev.newCost,
        powerDelta: ev.powerDelta,
        matched: ev.matched,
        summaryZh: face ? ev.summaryZh : undefined,
      });
      // A short card-back cue only when both actual zones are rendered. Never synthesize a hand entry.
      const cardBackAt = (rect: MicroVfxRect): MicroVfxRect => ({
        left: rect.left + (rect.width - 52) / 2,
        top: rect.top + (rect.height - 68) / 2,
        width: 52,
        height: 68,
      });
      for (const [i, route] of (ev.attackCardRoutes ?? []).slice(0, 4).entries()) {
        if (!Number.isSafeInteger(route.count) || route.count <= 0) continue;
        const fromRect = anchors.measureAttackRouteZone?.(route.deckPlayerId, 'deck');
        const toRect = anchors.measureAttackRouteZone?.(route.destinationPlayerId, route.destination);
        if (!fromRect || !toRect) continue;
        events.push({
          kind: 'card_zone_route',
          eventId: `${scopedId}:route:${i}`,
          fromRect: cardBackAt(fromRect),
          toRect: cardBackAt(toRect),
          label: `${route.count} 张`,
        });
      }
      continue;
    }

    const resourceStep = resourceSteps.get(ev);
    if (resourceStep && ev.actorPlayerId && ev.resource) {
      const targetRect = anchors.measurePlayer(ev.actorPlayerId);
      if (targetRect) {
        coveredResourceKeys.add(`${ev.actorPlayerId}:${ev.resource}`);
        events.push({
          kind: 'resource_delta',
          eventId: scopedId,
          playerId: ev.actorPlayerId,
          resource: ev.resource,
          ...resourceStep,
          targetRect,
          movementCostLinked: false,
        });
      }
    }
  }

  // Emit ONE restrained crimson feedback per actor for command_spell_used with exact `-N`
  for (const [actorId, batch] of commandSpellByActor.entries()) {
    const actor = playersById.get(actorId);
    const isSelf = Boolean(actor?.isSelf || (viewerPlayerId && actorId === viewerPlayerId));
    const sourceRect = anchors.measureCommandSeals(actorId, isSelf, batch.sealIndex);
    const firstTarget = batch.lastEv.targetPlayerIds?.[0];
    const destRect = firstTarget ? anchors.measurePlayer(firstTarget) : null;
    events.push({
      kind: 'command_spell',
      eventId: `${matchScope}:seq:${batch.lastEv.seq}:cs:${actorId}:x${batch.count}`,
      playerId: actorId,
      playerName: actor?.masterName,
      sealIndex: batch.sealIndex,
      effectLabel: `令咒 -${batch.count}`,
      sourceRect: sourceRect ?? undefined,
      destinationRect: destRect ?? undefined,
    });
  }

  return {
    events,
    nextLastSeq: maxSeq,
    coveredResourceKeys,
    coveredTrueNamePlayerIds,
  };
}
