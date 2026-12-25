import { describe, expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession } from '../../src/match-session';
import {
  advanceAbilityPhase,
  completePlayerActionTurn,
  getLegalActions,
  initializeActionTurns,
  processAbilityEvent,
} from '../../src/ability/interpreter';

const AUTH = {
  persistenceSecret: 'sion-class-skill-aliases-test',
  persistenceScope: 'sion-class-skill-aliases-test',
};
const SEATS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const MASTERS = [
  'master.sion',
  'master.bazett',
  'master.kayneth',
  'master.kiritsugu',
  'master.maiya',
  'master.gatou',
  'master.shinji',
];

function buildServantRoster(primaryServant: string) {
  const extras = Object.entries(pack.rules.decks)
    .filter(([id, deck]) => deck.length === 12 && id !== primaryServant)
    .slice(0, 6)
    .map(([id]) => id);
  return [primaryServant, ...extras];
}

function createSionSession(primaryServant: string) {
  const session = new MatchSession({
    ...AUTH,
    seed: 20261225,
    startingMasterIds: MASTERS,
    startingServantIds: buildServantRoster(primaryServant),
    humanPlayerIds: SEATS,
    preserveRosterOrder: true,
  });
  for (let i = 0; i < 40; i++) {
    const rt = session.state.abilityRuntime!;
    if (!rt.pendingDecision && rt.responseWindows.length === 0) break;
    const res = rt.pendingDecision
      ? session.dispatchPlayerAction(rt.pendingDecision.controllerId, {
          type: 'choose_target',
          decisionId: rt.pendingDecision.id,
          selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
        })
      : session.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
          type: 'decline_this_window',
          windowId: rt.responseWindows[0]!.id,
        });
    expect(res.ok).toBe(true);
  }
  // Remove opening Sion training covers so all skill cards are uncovered for direct scenario setup
  const rt = session.state.abilityRuntime!;
  for (const c of session.state.cards) {
    if (rt.cardState[c.instanceId]?.trainingCover) {
      c.zone = 'removed_from_game';
      delete rt.cardState[c.instanceId]!.trainingCover;
    }
  }
  session.state.eventPlacements = [];
  delete session.state.currentSituationCardId;
  session.state.currentSituationModifiers = [];
  if (session.state.modeState) {
    (session.state.modeState as Record<string, unknown>).cardPlayForbids = [];
  }
  return session;
}

describe('Sion EX & New Chaldea class-skill name aliases', () => {
  it('1. Euryale 塞壬之歌 (sc-euryale-2.prelude) recognizes 单独行动, 新迦勒底 单独行动, and 单独行动 EX (master.sion.skill.s7)', () => {
    const session = createSionSession('servant.euryale');
    const state = session.state;
    const actor = state.players.find(p => p.servantCardId === 'servant.euryale')!;
    expect(actor.masterCardId).toBe('master.sion');

    const siren = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.euryale.skill.sc-euryale-2',
    )!;
    const independent = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.euryale.skill.sc-euryale-1',
    )!;
    const skill3 = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.euryale.skill.sc-euryale-3',
    )!;

    // Unlock 单独行动 EX on skill3 and place New Chaldea 单独行动 in skill zone
    skill3.definitionId = 'master.sion.skill.s7';
    skill3.zone = 'skill';
    skill3.visibility = { scope: 'owner_only', ownerPlayerId: actor.id };
    state.abilityRuntime!.cardState[skill3.instanceId] = {
      active: false,
      faceDown: true,
      playedRound: state.round.roundNumber,
    };

    const newChaldeaIndepId = `${actor.id}-new-chaldea-indep`;
    state.cards.push({
      instanceId: newChaldeaIndepId,
      definitionId: 'master.sion.skill.new-chaldea.independent-action',
      ownerPlayerId: actor.id,
      controllerPlayerId: actor.id,
      zone: 'skill',
      visibility: { scope: 'owner_only', ownerPlayerId: actor.id },
    });

    actor.mana = 12;
    advanceAbilityPhase(state, 'advance', 3);
    state.round.prioritySeat = state.players.find(p => p.id !== actor.id)!.seat;

    const activated = session.dispatchPlayerAction(actor.id, {
      type: 'activate_ability',
      cardInstanceId: siren.instanceId,
      abilityId: 'sc-euryale-2.prelude',
    });
    expect(activated.ok, JSON.stringify(activated.rejection)).toBe(true);

    const decision = state.abilityRuntime!.pendingDecision!;
    expect(decision.candidates).toContain(independent.instanceId);
    expect(decision.candidates).toContain(skill3.instanceId);
    expect(decision.candidates).toContain(newChaldeaIndepId);

    const chosen = session.dispatchPlayerAction(actor.id, {
      type: 'choose_target',
      decisionId: decision.id,
      selectedIds: [skill3.instanceId],
    });
    expect(chosen.ok, JSON.stringify(chosen.rejection)).toBe(true);
    expect(state.cards.find(c => c.instanceId === siren.instanceId)!.zone).toBe('attack_area');
    expect(state.cards.find(c => c.instanceId === skill3.instanceId)!.zone).toBe('attack_area');

    // Verify 单独行动 EX's action ability was replaced by the 3-VP battlefield action-end reward
    const liveActor = state.players.find(p => p.id === actor.id)!;
    liveActor.locationId = 'shinto';
    const vpBefore = liveActor.vp;
    advanceAbilityPhase(state, 'action', 3);
    initializeActionTurns(state);
    state.round.prioritySeat = liveActor.seat;
    const replacement = session
      .getPlayerView(actor.id)
      .legalActions.find(a => a.type === 'activate_ability' && a.cardInstanceId === skill3.instanceId);
    expect(replacement).toBeDefined();
    expect(session.dispatchPlayerAction(actor.id, replacement!).ok).toBe(true);
    completePlayerActionTurn(state, actor.id);
    expect(state.players.find(p => p.id === actor.id)!.vp).toBe(vpBefore + 3);
  });

  it('2. Atalanta 神罚的野猪 (sc-atalanta-1) also forbids playing 单独行动 EX and 新迦勒底 单独行动', () => {
    const session = createSionSession('servant.atalanta');
    const state = session.state;
    const actor = state.players.find(p => p.servantCardId === 'servant.atalanta')!;
    actor.locationId = 'shinto';
    actor.mana = 12;

    // Activate 神罚的野猪 (sc-atalanta-1)
    const boar = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.atalanta.skill.sc-atalanta-1',
    )!;
    boar.zone = 'attack_area';
    boar.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[boar.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    // Transform sc-atalanta-3 into 单独行动 EX (master.sion.skill.s7)
    const exCard = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.atalanta.skill.sc-atalanta-3',
    )!;
    exCard.definitionId = 'master.sion.skill.s7';
    exCard.zone = 'skill';

    const newChaldeaId = `${actor.id}-new-chaldea-indep`;
    state.cards.push({
      instanceId: newChaldeaId,
      definitionId: 'master.sion.skill.new-chaldea.independent-action',
      ownerPlayerId: actor.id,
      controllerPlayerId: actor.id,
      zone: 'skill',
      visibility: { scope: 'owner_only', ownerPlayerId: actor.id },
    });

    advanceAbilityPhase(state, 'action', 2);
    initializeActionTurns(state);
    state.round.prioritySeat = actor.seat;
    expect(session.dispatchPlayerAction(actor.id, { type: 'skip_normal_move' }).ok).toBe(true);

    const legalStageIds = getLegalActions(state, actor.id)
      .filter(a => a.type === 'stage_attack_card')
      .map(a => a.cardInstanceId);
    expect(legalStageIds).not.toContain(exCard.instanceId);
    expect(legalStageIds).not.toContain(newChaldeaId);
  });

  it('3. Hijikata 激烈行进 (sc-hijikata-2.fierce-march) discounts 新迦勒底 狂战士 and 狂战士 EX by 1 mana', () => {
    const session = createSionSession('servant.hijikata');
    const state = session.state;
    const actor = state.players.find(p => p.servantCardId === 'servant.hijikata')!;
    actor.locationId = 'shinto';
    actor.mana = 12;

    advanceAbilityPhase(state, 'action', 2);
    state.round.prioritySeat = actor.seat;

    const marchCard = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.hijikata.skill.sc-hijikata-2',
    )!;
    marchCard.zone = 'attack_area';
    marchCard.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[marchCard.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    const sionBerserkerId = `${actor.id}-hand-sion-berserker`;
    state.cards.push({
      instanceId: sionBerserkerId,
      definitionId: 'master.sion.skill.new-chaldea.berserker',
      ownerPlayerId: actor.id,
      controllerPlayerId: actor.id,
      zone: 'hand',
      visibility: { scope: 'owner_only', ownerPlayerId: actor.id },
    });

    const freeBasic = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.zone === 'hand' && c.instanceId !== sionBerserkerId && pack.rules.cards[c.definitionId as keyof typeof pack.rules.cards]?.cardFace?.cost === 0,
    )!;
    expect(freeBasic).toBeDefined();

    const liveActor3 = state.players.find(p => p.id === actor.id)!;
    liveActor3.mana = 12;
    const activated = session.dispatchPlayerAction(actor.id, {
      type: 'activate_ability',
      cardInstanceId: marchCard.instanceId,
      abilityId: 'sc-hijikata-2.fierce-march',
    });
    expect(activated.ok, JSON.stringify(activated.rejection)).toBe(true);
    const decision = state.abilityRuntime!.pendingDecision!;
    expect(decision.candidates).toContain(sionBerserkerId);

    const manaBefore = state.players.find(p => p.id === actor.id)!.mana;
    const chosen = session.dispatchPlayerAction(actor.id, {
      type: 'choose_target',
      decisionId: decision.id,
      selectedIds: [sionBerserkerId, freeBasic.instanceId],
    });
    expect(chosen.ok, JSON.stringify(chosen.rejection)).toBe(true);
    // master.sion.skill.new-chaldea.berserker has printed cost 5; discounted by 1 -> 4 mana
    expect(state.players.find(p => p.id === actor.id)!.mana).toBe(manaBefore - 4);
  });

  it('4. Kotarou 风声鹤唳 (sc-kotarou-2.wind-crane) triggers after using 气息遮断 EX (master.sion.skill.s10)', () => {
    const session = createSionSession('servant.kotarou');
    const state = session.state;
    const actor = state.players.find(p => p.servantCardId === 'servant.kotarou')!;
    actor.locationId = 'shinto';

    advanceAbilityPhase(state, 'battle', 2);

    const windCrane = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.kotarou.skill.sc-kotarou-2',
    )!;
    windCrane.zone = 'attack_area';
    windCrane.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[windCrane.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    const assassinEx = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.kotarou.skill.sc-kotarou-1',
    )!;
    assassinEx.definitionId = 'master.sion.skill.s10';
    assassinEx.zone = 'attack_area';
    assassinEx.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[assassinEx.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    // Record usage of 气息遮断 EX's ability (sion.s10.execution) this round
    const rt = state.abilityRuntime!;
    rt.usedAbilities[`${assassinEx.instanceId}:sion.s10.execution`] = state.round.roundNumber;

    const phaseId = `battle-phase:${state.round.roundNumber}`;
    const terminalEvent = {
      id: `${phaseId}:after_battle_ended`,
      type: 'after_battle_ended' as const,
      battlePhaseResolutionId: phaseId,
      battleParticipantIds: [actor.id],
    };
    rt.pendingBattleTerminalEvent = terminalEvent;
    rt.battleTerminalRefundEventId = terminalEvent.id;

    processAbilityEvent(state, terminalEvent);

    expect(state.abilityRuntime!.revealedServants).toContain(actor.id);
    expect(state.abilityRuntime!.cardState[windCrane.instanceId]!.active).toBe(false);
  });
});
