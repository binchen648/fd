import type { BattleResultState } from '@fd/rules/schema/game';
import type { F06CRuleVfxPulse } from '../f06c/f06c-rule-vfx';
import type { MicroVfxRect } from './MicroVfxController';
import type { UnifiedVfxEvent } from './VfxDispatcher';

export interface BoardFlowSnapshot {
  viewerId: string;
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

export interface BoardFlowDiffResult {
  events: UnifiedVfxEvent[];
  pulses: F06CRuleVfxPulse[];
}

/**
 * Pure observational diff classifier for board-flow VFX.
 *
 * Source-integrity rules:
 * - Never attribute discard-to-hand recovery or unverified hand additions to regular deck draws.
 * - Prefer confirmed deck delta (`selfDeckRemaining` decrease or recycle) for `card_draw`.
 * - Use neutral `获得手牌` feedback when the origin of a new hand card cannot be verified.
 * - Read authoritative `MatchClientState.battleBreakdowns` (`BattleResultState[]`) for victory crests.
 */
export function computeBoardFlowDiff(input: {
  prev: BoardFlowSnapshot;
  next: BoardFlowSnapshot;
  battleBreakdowns: ReadonlyArray<BattleResultState>;
  rects: BoardFlowRects;
  nextSeq: () => number;
}): BoardFlowDiffResult {
  const { prev, next, battleBreakdowns, rects, nextSeq } = input;
  const events: UnifiedVfxEvent[] = [];
  const pulses: F06CRuleVfxPulse[] = [];

  if (prev.viewerId !== next.viewerId) {
    return { events, pulses };
  }

  const { deckRect, discardRect, handAreaRect, specialDeckRect } = rects;

  // 1. Deck Recycle / Shuffle (discard drops while deck remaining jumps up)
  const didRecycle =
    prev.selfDeckRemaining !== undefined &&
    next.selfDeckRemaining !== undefined &&
    next.selfDeckRemaining > prev.selfDeckRemaining &&
    next.selfDiscardIds.size < prev.selfDiscardIds.size;

  if (didRecycle && discardRect && deckRect) {
    for (let i = 0; i < 3; i++) {
      events.push({
        kind: 'deck_shuffle',
        eventId: `shuffle-${nextSeq()}`,
        fromRect: discardRect,
        toRect: deckRect,
        label: i === 0 ? '牌库洗切' : '',
        delayMs: i * 55,
      });
    }
  }

  // 2. Master Special Deck Draw (Chaos side hand or Kiritsugu/Kayneth independent deck)
  const drawnSpecialIds = [...next.specialHandIds].filter((cid) => !prev.specialHandIds.has(cid));
  const specialDeckDelta =
    prev.specialDeckRemaining !== undefined && next.specialDeckRemaining !== undefined
      ? prev.specialDeckRemaining - next.specialDeckRemaining
      : 0;
  const independentDeckDrew = specialDeckDelta > 0 && drawnSpecialIds.length === 0;
  const specialDrawCount =
    drawnSpecialIds.length > 0 ? drawnSpecialIds.length : independentDeckDrew ? specialDeckDelta : 0;

  if (specialDrawCount > 0 && specialDeckRect) {
    const targetRect = handAreaRect ?? specialDeckRect;
    for (let idx = 0; idx < Math.min(3, specialDrawCount); idx++) {
      events.push({
        kind: 'card_draw',
        eventId: `special-draw-${nextSeq()}`,
        fromRect: specialDeckRect,
        toRect: {
          left: targetRect.left + targetRect.width * 0.32 + idx * 16,
          top: targetRect.top + 10,
          width: 74,
          height: 100,
        },
        isFaceDown: false,
        special: true,
        label: idx === 0 ? `${next.specialDeckLabelZh} +${specialDrawCount}` : '',
        delayMs: idx * 80,
      });
    }
  }

  // 3. Self Hand Additions — classify strictly by verified origin
  const newHandIds = [...next.selfHandIds].filter(
    (cid) => !prev.selfHandIds.has(cid) && !prev.selfStagedIds.has(cid) && !prev.selfAttackIds.has(cid),
  );

  if (newHandIds.length > 0 && handAreaRect) {
    const fromDiscardIds: string[] = [];
    const nonSpecialNonDiscardIds: string[] = [];
    let skippedSpecialIndependentCount = independentDeckDrew ? specialDeckDelta : 0;

    for (const cid of newHandIds) {
      if (prev.selfDiscardIds.has(cid)) {
        fromDiscardIds.push(cid);
        continue;
      }
      const defId = next.selfHandDefinitionById.get(cid);
      if (
        skippedSpecialIndependentCount > 0 &&
        defId &&
        next.specialDeckDefinitionIds.has(defId)
      ) {
        skippedSpecialIndependentCount -= 1;
        continue;
      }
      nonSpecialNonDiscardIds.push(cid);
    }

    // 3a. Discard-to-hand recovery (never mislabeled as deck draw)
    if (fromDiscardIds.length > 0 && discardRect) {
      fromDiscardIds.slice(0, 4).forEach((cid, idx) => {
        const cardRect = rects.measureCardRect(cid) ?? {
          left: handAreaRect.left + handAreaRect.width * 0.42 + idx * 18,
          top: handAreaRect.top + 12,
          width: 72,
          height: 98,
        };
        events.push({
          kind: 'card_zone_route',
          eventId: `discard-recover-${cid}-${nextSeq()}`,
          fromRect: discardRect,
          toRect: cardRect,
          label: fromDiscardIds.length > 1 && idx === 0 ? `回收手牌 +${fromDiscardIds.length}` : '回收手牌',
        });
      });
    }

    // 3b. Confirmed deck draws vs neutral unverified hand gains
    const deckDelta =
      prev.selfDeckRemaining !== undefined && next.selfDeckRemaining !== undefined
        ? prev.selfDeckRemaining - next.selfDeckRemaining
        : undefined;

    let confirmedDrawIds: string[] = [];
    let neutralGainIds: string[] = [];

    if (didRecycle) {
      confirmedDrawIds = nonSpecialNonDiscardIds;
    } else if (deckDelta !== undefined && deckDelta > 0) {
      confirmedDrawIds = nonSpecialNonDiscardIds.slice(0, deckDelta);
      neutralGainIds = nonSpecialNonDiscardIds.slice(deckDelta);
    } else {
      neutralGainIds = nonSpecialNonDiscardIds;
    }

    if (confirmedDrawIds.length > 0 && deckRect) {
      confirmedDrawIds.slice(0, 5).forEach((cid, idx) => {
        const cardRect = rects.measureCardRect(cid) ?? {
          left: handAreaRect.left + handAreaRect.width * 0.42 + idx * 18,
          top: handAreaRect.top + 12,
          width: 72,
          height: 98,
        };
        events.push({
          kind: 'card_draw',
          eventId: `draw-${cid}-${nextSeq()}`,
          fromRect: deckRect,
          toRect: cardRect,
          isFaceDown: true,
          label: confirmedDrawIds.length > 1 && idx === 0 ? `补牌 +${confirmedDrawIds.length}` : '补牌',
          delayMs: idx * 75,
        });
      });
    }

    if (neutralGainIds.length > 0) {
      neutralGainIds.slice(0, 4).forEach((cid, idx) => {
        const cardRect = rects.measureCardRect(cid) ?? {
          left: handAreaRect.left + handAreaRect.width * 0.45 + idx * 18,
          top: handAreaRect.top + 12,
          width: 72,
          height: 98,
        };
        events.push({
          kind: 'card_zone_route',
          eventId: `gain-hand-${cid}-${nextSeq()}`,
          fromRect: {
            left: cardRect.left,
            top: Math.max(8, cardRect.top - 36),
            width: cardRect.width,
            height: cardRect.height,
          },
          toRect: cardRect,
          label: neutralGainIds.length > 1 && idx === 0 ? `获得手牌 +${neutralGainIds.length}` : '获得手牌',
        });
      });
    }
  }

  // 4. Opponent Hand Gain (privacy-safe: confirm deck decrease for "补牌", else neutral "获得手牌")
  for (const [oppId, nextHandCount] of next.oppHandCounts) {
    const prevHandCount = prev.oppHandCounts.get(oppId);
    if (prevHandCount === undefined || nextHandCount <= prevHandCount) continue;
    const delta = nextHandCount - prevHandCount;
    const seatRect = rects.measurePlayerSeatRect(oppId);
    if (!seatRect) continue;

    const prevOppDeck = prev.oppDeckCounts.get(oppId);
    const nextOppDeck = next.oppDeckCounts.get(oppId);
    const oppConfirmedDeckDraw =
      prevOppDeck !== undefined && nextOppDeck !== undefined && nextOppDeck !== prevOppDeck;

    if (oppConfirmedDeckDraw) {
      events.push({
        kind: 'card_draw',
        eventId: `opp-draw-${oppId}-${nextSeq()}`,
        fromRect: { left: seatRect.left - 18, top: seatRect.top + 6, width: 42, height: 54 },
        toRect: { left: seatRect.left + seatRect.width * 0.5, top: seatRect.top + 6, width: 42, height: 54 },
        isFaceDown: true,
        label: `补牌 +${delta}`,
      });
    } else {
      events.push({
        kind: 'card_zone_route',
        eventId: `opp-gain-${oppId}-${nextSeq()}`,
        fromRect: { left: seatRect.left + seatRect.width * 0.4, top: Math.max(4, seatRect.top - 12), width: 42, height: 54 },
        toRect: { left: seatRect.left + seatRect.width * 0.5, top: seatRect.top + 6, width: 42, height: 54 },
        label: `获得手牌 +${delta}`,
      });
    }
  }

  // 5. Cleanup Sweep (self attack cards cleared into discard)
  const clearedAttackIds = [...prev.selfAttackIds].filter(
    (cid) => !next.selfAttackIds.has(cid) && !next.selfHandIds.has(cid) && next.selfDiscardIds.size > prev.selfDiscardIds.size,
  );
  if (clearedAttackIds.length > 0 && discardRect && next.selfLocation) {
    const fromLocRect = rects.measureLocationRect(next.selfLocation);
    if (fromLocRect) {
      events.push({
        kind: 'card_zone_route',
        eventId: `cleanup-${nextSeq()}`,
        fromRect: {
          left: fromLocRect.left + fromLocRect.width * 0.4,
          top: fromLocRect.top + fromLocRect.height * 0.4,
          width: 64,
          height: 86,
        },
        toRect: discardRect,
        label: `清理 ${clearedAttackIds.length} 张`,
      });
    }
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
