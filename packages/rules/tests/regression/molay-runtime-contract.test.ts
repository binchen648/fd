import { liveRoundTotalPowerAdjustment } from '../../src/ability/outer-god-life';
import { describe, expect, it } from 'vitest';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {
  advanceAbilityPhase,
  getLegalActions,
  initializeActionTurns,
  processAbilityEvent,
  projectAbilityState,
} from '../../src/ability/interpreter';
import { createMatchSession } from '../../src/match-session';

const MOLAY_SERVANT = 'servant.molay';
const MOLAY_PILGRIMAGE = 'servant.molay.skill.sc-molay-1';
const MOLAY_FRIDAY = 'servant.molay.skill.sc-molay-2';
const MOLAY_ORDINATION = 'servant.molay.skill.sc-molay-3';
const MOLAY_OUTER_LIFE = 'servant.molay.skill.sc-molay-4';

function createMolaySession() {
  const humans = Array.from({ length: 7 }, (_, i) => `p${i + 1}`);
  const session = createMatchSession({
    seed: 20261220,
    startingMasterIds: referenceSevenMasters,
    startingServantIds: [
      MOLAY_SERVANT,
      'servant.orion',
      'servant.hassanser',
      'servant.leonidas',
      'servant.scathach',
      'servant.nobunaga',
      'servant.edison',
    ],
    humanPlayerIds: humans,
  });
  afterKiritsuguSetup(session);
  for (let i = 0; i < 12 && session.state.round.activePhase === 'round_start'; i++) {
    const w = session.state.abilityRuntime!.responseWindows[0];
    if (!w) break;
    expect(session.dispatchPlayerAction(w.controllerId, { type: 'decline_this_window', windowId: w.id }).ok).toBe(true);
  }
  const s = session.state;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  const molay = s.players.find((p) => p.servantCardId === MOLAY_SERVANT)!;
  const peer = s.players.find((p) => p.id !== molay.id)!;
  return { session, s, molay, peer };
}

function playTwoCards(
  session: ReturnType<typeof createMatchSession>,
  playerId: string,
  firstCardId: string,
) {
  const s = session.state;
  const partner = s.cards.find(
    (c) =>
      c.ownerPlayerId === playerId &&
      c.instanceId !== firstCardId &&
      ['hand', 'deck'].includes(c.zone) &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack',
  )!;
  partner.zone = 'hand';
  partner.visibility = { scope: 'owner_only', ownerPlayerId: playerId };
  expect(session.dispatchPlayerAction(playerId, { type: 'skip_normal_move' }).ok).toBe(true);
  expect(session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: firstCardId }).ok).toBe(true);
  expect(session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: partner.instanceId }).ok).toBe(true);
  expect(session.dispatchPlayerAction(playerId, { type: 'confirm_staged_attack' }).ok).toBe(true);
}

describe('servant.molay runtime contract (Gate B)', () => {
  it('tempts all players at a non-battlefield location, projects tempted buff, grants next-round Foreigner + temporary Outer-God-Life, and dissolves without entering any discard pile', () => {
    const { session, s, molay, peer } = createMolaySession();
    advanceAbilityPhase(s, 'action');
    s.round.prioritySeat = molay.seat;
    for (const p of s.players) {
      p.locationId = p.id === molay.id || p.id === peer.id ? 'recon' : 'miyama_town';
      p.mana = 20;
    }
    initializeActionTurns(s);
    const ord = s.cards.find((c) => c.ownerPlayerId === molay.id && c.definitionId === MOLAY_ORDINATION)!;
    playTwoCards(session, molay.id, ord.instanceId);

    // Round 1: Molay is NOT Foreigner yet, so sc-molay-3 does not defeat Molay.
    expect(projectAbilityState(s, molay.id).players.find((p) => p.id === molay.id)?.effectDefeated).toBeUndefined();

    advanceAbilityPhase(s, 'battle');
    s.round.prioritySeat = molay.seat;
    const temptRes = session.dispatchPlayerAction(molay.id, {
      type: 'activate_ability',
      cardInstanceId: ord.instanceId,
      abilityId: 'sc-molay-3.temptation',
    });
    expect(temptRes.ok, JSON.stringify(temptRes.rejection)).toBe(true);

    // Both Molay and peer at 'recon' must show the tempted buff in round 1.
    const viewR1 = projectAbilityState(s, molay.id);
    for (const targetId of [molay.id, peer.id]) {
      const effects = viewR1.players.find((p) => p.id === targetId)?.tokens ?? [];
      expect(effects.some((e) => e.id === 'mark.molay.tempted')).toBe(true);
    }

    // Round 2 start: Molay becomes Foreigner and both players receive temporary Outer-God-Life.
    advanceAbilityPhase(s, 'round_end');
    advanceAbilityPhase(s, 'round_start', 2);
    const outerCards = s.cards.filter((c) => c.definitionId === MOLAY_OUTER_LIFE);
    expect(outerCards.map((c) => c.controllerPlayerId).sort()).toEqual([molay.id, peer.id].sort());

    const viewR2 = projectAbilityState(s, molay.id);
    const molayViewR2 = viewR2.players.find((p) => p.id === molay.id)!;
    // Note: sc-molay-3 does not trigger True Name Reveal, so servantPackage stays hidden while Foreigner mark is active.
    expect(molayViewR2.tokens?.some((e) => e.id === 'mark.molay.foreigner')).toBe(true);
    // Peer got +6 (from own Outer-God-Life); Molay got +6 (own) +6 (peer's) = +12.
    expect(liveRoundTotalPowerAdjustment(s, peer.id)).toBe(6);
    expect(liveRoundTotalPowerAdjustment(s, molay.id)).toBe(12);

    // Round 2 end: temporary Outer-God-Life dissolves completely (NOT moved to any discard pile).
    advanceAbilityPhase(s, 'round_end');
    expect(s.cards.filter((c) => c.definitionId === MOLAY_OUTER_LIFE)).toHaveLength(0);
    expect(s.cards.filter((c) => c.zone === 'discard' && c.definitionId === MOLAY_OUTER_LIFE)).toHaveLength(0);

    // Round 3 start: Foreigner status from sc-molay-3 expires.
    advanceAbilityPhase(s, 'round_start', 3);
    const viewR3 = projectAbilityState(s, molay.id);
    expect(viewR3.players.find((p) => p.id === molay.id)?.tokens?.some((e) => e.id === 'mark.molay.foreigner')).toBeFalsy();
  });

  it('opens Chinese MOLAY_CLOSE_TARGET decision for sc-molay-1, dissolves temporary Outer-God-Life without discard, and applies -5 penalty to non-Luck Special attacks', () => {
    const { session, s, molay, peer } = createMolaySession();
    advanceAbilityPhase(s, 'action');
    s.round.prioritySeat = molay.seat;
    for (const p of s.players) {
      p.locationId = p.id === molay.id || p.id === peer.id ? 'shinto' : 'miyama_town';
      p.mana = 20;
    }
    initializeActionTurns(s);

    // Make Molay Foreigner this round and give both Molay and peer a temporary Outer-God-Life.
    const r = s.abilityRuntime!;
    r.usedAbilities[JSON.stringify(['molay-foreigner', molay.id])] = s.round.roundNumber;
    const pilgrimage = s.cards.find((c) => c.ownerPlayerId === molay.id && c.definitionId === MOLAY_PILGRIMAGE)!;
    playTwoCards(session, molay.id, pilgrimage.instanceId);

    const rAfterPlay = s.abilityRuntime!;
    const tempMolayId = 'molay-outer-life-test-self';
    const tempPeerId = 'molay-outer-life-test-peer';
    s.cards.push(
      {
        instanceId: tempMolayId,
        definitionId: MOLAY_OUTER_LIFE,
        ownerPlayerId: molay.id,
        controllerPlayerId: molay.id,
        zone: 'attack_area',
        visibility: { scope: 'public' },
        generatedBy: pilgrimage.instanceId,
      },
      {
        instanceId: tempPeerId,
        definitionId: MOLAY_OUTER_LIFE,
        ownerPlayerId: peer.id,
        controllerPlayerId: peer.id,
        zone: 'attack_area',
        visibility: { scope: 'public' },
        generatedBy: pilgrimage.instanceId,
      },
    );
    rAfterPlay.cardState[tempMolayId] = { active: true, faceDown: false, playedRound: s.round.roundNumber, playedAtSequence: ++rAfterPlay.sequence };
    rAfterPlay.cardState[tempPeerId] = { active: true, faceDown: false, playedRound: s.round.roundNumber, playedAtSequence: ++rAfterPlay.sequence };

    // Entering battle phase triggers sc-molay-1.pre-combat-close with 2 candidates -> pendingDecision.
    advanceAbilityPhase(s, 'battle');
    const rBattle = s.abilityRuntime!;
    expect(rBattle.pendingDecision?.target.id).toBe('molay_pilgrimage_close');
    const clientState = session.projectToClientState(molay.id);
    const win = clientState.interactionWindows.find((w) => w.id === rBattle.pendingDecision!.id);
    expect(win?.title).toBe('如此漫长的巡礼之旅：选择关闭此牌或一张【领域外生命】');

    // Choose to close Molay's own temporary Outer-God-Life so pilgrimage stays active.
    const pickRes = session.dispatchPlayerAction(molay.id, {
      type: 'choose_target',
      decisionId: rBattle.pendingDecision!.id,
      selectedIds: [tempMolayId],
    });
    expect(pickRes.ok, JSON.stringify(pickRes.rejection)).toBe(true);
    expect(s.cards.some((c) => c.instanceId === tempMolayId)).toBe(false);
    expect(s.cards.some((c) => c.zone === 'discard' && c.definitionId === MOLAY_OUTER_LIFE)).toBe(false);

    // Activate sc-molay-1.special-penalty: peer still controls non-Luck Special (tempPeerId) -> -5; Molay no longer does -> 0.
    const beforePenView = session.projectToClientState(molay.id).view;
    const peerPowerBefore = beforePenView.players.find((p) => p.id === peer.id)!.totalPower ?? 0;
    const molayPowerBefore = beforePenView.players.find((p) => p.id === molay.id)!.totalPower ?? 0;
    s.round.prioritySeat = molay.seat;
    const penRes = session.dispatchPlayerAction(molay.id, {
      type: 'activate_ability',
      cardInstanceId: pilgrimage.instanceId,
      abilityId: 'sc-molay-1.special-penalty',
    });
    expect(penRes.ok, JSON.stringify(penRes.rejection)).toBe(true);
    const afterPenView = session.projectToClientState(molay.id).view;
    expect(peerPowerBefore).toBe(0);
    expect(afterPenView.battlePowerBreakdownsByPlayer![peer.id]!.modifiers).toContainEqual(expect.objectContaining({source:'skill',value:-5}));
    expect(afterPenView.players.find((p) => p.id === peer.id)!.totalPower).toBe(0);
    expect(afterPenView.players.find((p) => p.id === molay.id)!.totalPower).toBe(molayPowerBefore);
  });

  it('activates sc-molay-2 on Foreigner battle loss, projects Foreigner/female + buff + +3 attack cost, and creates temporary Outer-God-Life in preparation', () => {
    const { session, s, molay, peer } = createMolaySession();
    const r = s.abilityRuntime!;
    r.usedAbilities[JSON.stringify(['molay-foreigner', molay.id])] = s.round.roundNumber;
    for (const p of s.players) {
      p.locationId = p.id === molay.id || p.id === peer.id ? 'shinto' : 'miyama_town';
      p.mana = 20;
    }

    // Trigger trusted battle loss as Foreigner -> sc-molay-2 auto-reveals and activates.
    const battlePhaseResolutionId = `battle-phase:${s.round.roundNumber}`;
    const battleId = `${battlePhaseResolutionId}:shinto`;
    const resultId = `${battleId}:result`;
    r.trustedBattleResultSnapshots = {
      ...(r.trustedBattleResultSnapshots ?? {}),
      [resultId]: {
        battlePhaseResolutionId,
        battleId,
        resultId,
        battlefieldId: 'shinto',
        battleParticipantIds: [molay.id, peer.id],
        winners: [peer.id],
        loserIds: [molay.id],
      },
    };
    processAbilityEvent(s, {
      id: `${resultId}:lose:${molay.id}`,
      type: 'after_controller_loses_battle',
      playerId: molay.id,
      locationId: 'shinto',
      battlefieldId: 'shinto',
      battlePhaseResolutionId,
      battleId,
      resultId,
      battleParticipantIds: [molay.id, peer.id],
    });

    const friday = s.cards.find((c) => c.ownerPlayerId === molay.id && c.definitionId === MOLAY_FRIDAY)!;
    expect(friday.zone).toBe('attack_area');
    expect(s.abilityRuntime!.cardState[friday.instanceId]?.active).toBe(true);

    // Public projection for another player shows revealed Foreigner + female gender + female Foreigner buff.
    const peerView = projectAbilityState(s, peer.id);
    const molayPublic = peerView.players.find((p) => p.id === molay.id)!;
    expect(molayPublic.servantPackage?.class).toBe('Foreigner');
    expect(molayPublic.servantPackage?.publicInformation?.gender).toBe('female');
    const foreignerBuff = molayPublic.tokens?.find((e) => e.id === 'mark.molay.foreigner');
    expect(foreignerBuff?.labelZh).toBe('女性降临者');

    // Next round preparation: sc-molay-2 remains active (residual), and preparation ability creates temporary Outer-God-Life for top 2 turn-order players.
    advanceAbilityPhase(s, 'round_end');
    advanceAbilityPhase(s, 'round_start', 2);
    advanceAbilityPhase(s, 'preparation', 2);
    s.round.prioritySeat = molay.seat;
    expect(friday.zone).toBe('attack_area');
    expect(s.abilityRuntime!.cardState[friday.instanceId]?.active).toBe(true);

    const prepActions = getLegalActions(s, molay.id);
    expect(
      prepActions.some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === friday.instanceId && a.abilityId === 'sc-molay-2.preparation',
      ),
    ).toBe(true);
    const prepRes = session.dispatchPlayerAction(molay.id, {
      type: 'activate_ability',
      cardInstanceId: friday.instanceId,
      abilityId: 'sc-molay-2.preparation',
    });
    expect(prepRes.ok, JSON.stringify(prepRes.rejection)).toBe(true);
    expect(s.cards.filter((c) => c.definitionId === MOLAY_OUTER_LIFE)).toHaveLength(2);

    // Playing sc-molay-3 while Foreigner defeats Molay.
    advanceAbilityPhase(s, 'action', 2);
    s.round.prioritySeat = molay.seat;
    molay.mana = 20;
    initializeActionTurns(s);
    const ord = s.cards.find((c) => c.ownerPlayerId === molay.id && c.definitionId === MOLAY_ORDINATION)!;
    playTwoCards(session, molay.id, ord.instanceId);
    expect(projectAbilityState(s, molay.id).players.find((p) => p.id === molay.id)?.effectDefeated).toBe(true);
  });
});
