import type { ProjectedVisualEvent } from '@fd/rules/match-session';
import type { BattleResultState } from '@fd/rules/schema/game';
import type { F06CRuleVfxPulse } from '../f06c/f06c-rule-vfx';
import type { MicroVfxRect } from './MicroVfxController';
import type { UnifiedVfxEvent } from './VfxDispatcher';

export interface BoardFlowSnapshot {
  viewerId: string;
  matchId?: string;
  latestVisualEventSeq?: number;
  round: number;
  selfHandIds: Set<string>;
  selfHandDefinitionById: Map<string, string>;
  selfStagedIds: Set<string>;
  selfAttackIds: Set<string>;
  selfDiscardIds: Set<string>;
  selfDeckRemaining: number | undefined;
  specialHandIds: Set<string>;
  specialDeckRemaining: number | undefined;
  specialDeckLabelZh: string;
  specialDeckDefinitionIds: Set<string>;
  oppHandCounts: Map<string, number>;
  oppDeckCounts: Map<string, number>;
  playerLocations: Map<string, string>;
  playerNames: Map<string, string>;
  selfLocation: string | undefined;
  situationCardId: string | undefined;
  situationName: string | undefined;
  battleBreakdownsCount: number;
}

export interface BoardFlowRects {
  deckRect: MicroVfxRect | null;
  discardRect: MicroVfxRect | null;
  handAreaRect: MicroVfxRect | null;
  specialDeckRect: MicroVfxRect | null;
  measureCardRect: (cardInstanceId: string) => MicroVfxRect | null;
  measurePlayerSeatRect: (playerId: string) => MicroVfxRect | null;
  measureLocationRect: (locationId: string) => MicroVfxRect | null;
}

export interface BoardFlowVisualEvent {
  eventId: string;
  seq: number;
  kind: string;
  actorPlayerId?: string;
  count?: number;
  cardInstanceId?: string;
  fromZone?: string;
  toZone?: string;
  transitionKind?: ProjectedVisualEvent['transitionKind'];
}

export interface BoardFlowDiffResult {
  events: UnifiedVfxEvent[];
  pulses: F06CRuleVfxPulse[];
}

// Render origins only when a fresh, owner-scoped per-card event proves them.
export function computeBoardFlowDiff(input: {
  prev: BoardFlowSnapshot;
  next: BoardFlowSnapshot;
  battleBreakdowns: ReadonlyArray<BattleResultState>;
  rects: BoardFlowRects;
  visualEvents?: readonly BoardFlowVisualEvent[];
  nextSeq: () => number;
}): BoardFlowDiffResult {
  const { prev, next, battleBreakdowns, rects, nextSeq } = input;
  const events: UnifiedVfxEvent[] = [];
  const pulses: F06CRuleVfxPulse[] = [];

  if (prev.viewerId !== next.viewerId || prev.matchId !== next.matchId || (next.latestVisualEventSeq ?? 0) < (prev.latestVisualEventSeq ?? 0)) {
    return { events, pulses };
  }

  const { deckRect, discardRect, handAreaRect, specialDeckRect } = rects;

  const transitions = new Map<string, BoardFlowVisualEvent>();
  const anonymousDraws = new Map<string, number>();
  const seenEvents = new Set<string>();
  for (const ev of input.visualEvents ?? []) {
    if (ev.seq <= (prev.latestVisualEventSeq ?? 0) || ev.seq > (next.latestVisualEventSeq ?? 0)) continue;
    if (seenEvents.has(ev.eventId)) continue;
    seenEvents.add(ev.eventId);
    if (ev.kind === 'cards_drawn' && ev.actorPlayerId && ev.actorPlayerId !== next.viewerId &&
      Number.isSafeInteger(ev.count) && ev.count! > 0) {
      anonymousDraws.set(ev.actorPlayerId, (anonymousDraws.get(ev.actorPlayerId) ?? 0) + ev.count!);
    }
    if (ev.kind !== 'card_zone_transition' || ev.actorPlayerId !== next.viewerId || !ev.cardInstanceId) continue;
    const previous = transitions.get(ev.cardInstanceId);
    if (!previous || ev.seq > previous.seq) transitions.set(ev.cardInstanceId, ev);
  }

  const ownGains = [
    ...[...next.selfHandIds].filter((id) =>
      !prev.selfHandIds.has(id) && !prev.selfStagedIds.has(id) && !prev.selfAttackIds.has(id))
      .map((id) => ({ id, zone: 'hand' })),
    ...[...next.specialHandIds].filter((id) => !prev.specialHandIds.has(id))
      .map((id) => ({ id, zone: 'special_hand' })),
  ];
  ownGains.forEach(({ id, zone }, idx) => {
    if (idx >= 5) return;
    const target = rects.measureCardRect(id) ?? (handAreaRect && {
      left: handAreaRect.left + handAreaRect.width * 0.42 + idx * 18,
      top: handAreaRect.top + 12, width: 72, height: 98,
    });
    if (!target) return;
    const transition = transitions.get(id);
    const source = transition?.toZone === zone ? transition.fromZone : undefined;
    const special = source === 'special_deck';
    const drawOrigin = special ? specialDeckRect : source === 'deck' ? deckRect : null;
    if (drawOrigin && transition?.transitionKind === 'draw') {
      events.push({
        kind: 'card_draw', eventId: transition.eventId, fromRect: drawOrigin, toRect: target,
        isFaceDown: !special, special,
        label: special ? next.specialDeckLabelZh : '抽牌',
        delayMs: idx * 75,
      });
    } else if (source === 'discard' && discardRect && transition?.transitionKind === 'transfer') {
      events.push({ kind: 'card_zone_route', eventId: transition.eventId,
        fromRect: discardRect, toRect: target, label: '弃牌回收' });
    } else {
      events.push({
        kind: 'card_zone_route', eventId: `gain-hand-${nextSeq()}`,
        fromRect: { ...target, top: Math.max(8, target.top - 36) },
        toRect: target, label: transition?.transitionKind === 'generate' ? '新卡加入' : '手牌增加',
      });
    }
  });

  // Exact destination and cause are separate facts. Neither implies a draw.
  for (const transition of transitions.values()) {
    const id=transition.cardInstanceId!;
    const origin=transition.fromZone==='hand' && prev.selfHandIds.has(id) ? handAreaRect
      : transition.fromZone==='discard' && prev.selfDiscardIds.has(id) ? discardRect
      : transition.fromZone==='attack_area' && prev.selfAttackIds.has(id) && prev.selfLocation ? rects.measureLocationRect(prev.selfLocation)
      : null;
    if (transition.transitionKind==='return_to_deck' && transition.toZone==='deck' && origin && deckRect) {
      events.push({ kind:'card_zone_route',eventId:transition.eventId,fromRect:origin,toRect:deckRect,label:'归还牌库' });
    }
    if (transition.transitionKind==='remove_from_game' && transition.toZone==='removed_from_game' && origin) {
      events.push({ kind:'card_zone_route',eventId:transition.eventId,fromRect:origin,
        toRect:{...origin,top:Math.max(6,origin.top-20)},label:'移出' });
    }
    // A retained residual stays on the board; never animate its departure or
    // re-entry. The current residual presentation already marks that card.
  }

  // Public draw receipts identify only a seat and count, never a card.
  for (const [oppId, nextHandCount] of next.oppHandCounts) {
    const prevHandCount = prev.oppHandCounts.get(oppId);
    if (prevHandCount === undefined || nextHandCount <= prevHandCount) continue;
    const seatRect = rects.measurePlayerSeatRect(oppId);
    if (!seatRect) continue;
    const netGain = nextHandCount - prevHandCount;
    const confirmed = Math.min(netGain, anonymousDraws.get(oppId) ?? 0);
    const target = { left: seatRect.left + seatRect.width * 0.5, top: seatRect.top + 6, width: 42, height: 54 };
    if (confirmed > 0) {
      events.push({
        kind: 'card_draw', eventId: `opp-draw-${oppId}-${nextSeq()}`,
        fromRect: { ...target, left: seatRect.left - 18 }, toRect: target,
        isFaceDown: true, label: `抽牌 +${confirmed}`,
      });
    }
    const unknown = netGain - confirmed;
    if (unknown > 0) {
      events.push({
        kind: 'card_zone_route', eventId: `opp-gain-${oppId}-${nextSeq()}`,
        fromRect: { ...target, left: seatRect.left + seatRect.width * 0.4, top: Math.max(4, seatRect.top - 12) },
        toRect: target, label: `手牌增加 +${unknown}`,
      });
    }
  }

  // Exact intersection proves that this attack card reached discard; discard counts do not.
  const clearedAttackIds = [...prev.selfAttackIds].filter((id) =>
    !next.selfAttackIds.has(id) && !next.selfHandIds.has(id) &&
    !prev.selfDiscardIds.has(id) && next.selfDiscardIds.has(id) &&
    (!transitions.has(id) || (transitions.get(id)?.toZone === 'discard' &&
      transitions.get(id)?.transitionKind !== 'residual_retain')));
  const fromLocRect = prev.selfLocation ? rects.measureLocationRect(prev.selfLocation) : null;
  if (clearedAttackIds.length && discardRect && fromLocRect) {
    events.push({
      kind: 'card_zone_route', eventId: `cleanup-${nextSeq()}`,
      fromRect: { left: fromLocRect.left + fromLocRect.width * 0.4,
        top: fromLocRect.top + fromLocRect.height * 0.4, width: 64, height: 86 },
      toRect: discardRect, label: `弃置 ${clearedAttackIds.length} 张`,
    });
  }

  // 6. Cross-Location Movement Arc
  for (const [playerId, nextLoc] of next.playerLocations) {
    const prevLoc = prev.playerLocations.get(playerId);
    if (prevLoc && nextLoc && prevLoc !== nextLoc) {
      pulses.push({
        kind: 'location_move_arc',
        level: 'L1',
        defaultDurationMs: 360,
        id: `move-${playerId}-${nextSeq()}`,
        fromLocationId: prevLoc,
        toLocationId: nextLoc,
        actorName: next.playerNames.get(playerId) ?? playerId,
      });
    }
  }

  // 7. Situation Card Flip Reveal
  if (next.situationCardId && prev.situationCardId !== next.situationCardId) {
    pulses.push({
      kind: 'situation_event_flip',
      level: 'L1',
      defaultDurationMs: 420,
      id: `sit-flip-${next.situationCardId}-${nextSeq()}`,
      anchorSelector: '.situation-effect-bar',
      labelZh: next.situationName ? `局势揭示 · ${next.situationName}` : '局势牌翻开',
    });
  }

  // 8. Battle Settlement Victory Crest (from authoritative MatchClientState.battleBreakdowns)
  if (battleBreakdowns.length > prev.battleBreakdownsCount) {
    const newBattles = battleBreakdowns.slice(prev.battleBreakdownsCount);
    for (const battle of newBattles) {
      if (Array.isArray(battle.winnerPlayerIds) && battle.winnerPlayerIds.length > 0) {
        pulses.push({
          kind: 'battle_victory_crown',
          level: 'L2',
          defaultDurationMs: 520,
          id: `battle-win-${next.round}-${battle.battlefieldId}-${nextSeq()}`,
          winnerPlayerIds: battle.winnerPlayerIds,
          locationId: battle.battlefieldId,
          labelZh: '战斗胜出',
        });
      }
    }
  }

  return { events, pulses };
}
