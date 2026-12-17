import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import { referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

function setupAdvanceSessionWithMaiya() {
  const session = afterKiritsuguSetup(rules.createMatchSession({ startingMasterIds: referenceSevenMasters,
    seed: 20261128,
    startingServantIds: referenceSevenServants,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  }));
  // Advance from preparation to advance phase at p1's priority
  const state = session.state;
  state.round = { roundNumber: 1, activePhase: 'advance', prioritySeat: 1, startingSeat: 1 };
  rules.advanceAbilityPhase(state, 'advance', 1);
  // Ensure p1 is Maiya (master.maiya) with 4 mana and not yet deployed
  const maiyaPlayer = state.players.find(p => p.masterCardId === 'master.maiya');
  if (!maiyaPlayer) throw new Error('The fixed advance fixture must contain Maiya');
  state.round.prioritySeat = maiyaPlayer.seat;
  maiyaPlayer.locationId = undefined;
  maiyaPlayer.mana = 4;
  return { session, state, maiyaId: maiyaPlayer.id };
}

describe('A-F04-ADVANCE-FACEDOWN (RFC-F04-05 + RFC-F04-06)', () => {
  it('RFC-F04-05: rejects passPriority before deploying in advance phase when legal deployments exist', () => {
    const { session, state, maiyaId } = setupAdvanceSessionWithMaiya();
    expect(state.players.find(p => p.id === maiyaId)!.locationId).toBeUndefined();
    expect(session.legalDeploymentActions(maiyaId).length).toBeGreaterThan(0);

    const passBeforeDeploy = session.passPriority(maiyaId);
    expect(passBeforeDeploy.ok).toBe(false);
    expect(passBeforeDeploy.rejection?.code).toBe('incomplete_advance_deployment');
    expect(state.round.activePhase).toBe('advance');
    expect(state.round.prioritySeat).toBe(state.players.find(p => p.id === maiyaId)!.seat);
  });

  it('RFC-F04-05: Maiya military advance ability is blocked before deploy, unlocked & keeps priority window right after deploying to magic_workshop, and blocked after deploying to battlefield', () => {
    const { session, state, maiyaId } = setupAdvanceSessionWithMaiya();
    const militaryCard = state.cards.find(c => c.controllerPlayerId === maiyaId && c.definitionId === 'master.maiya.skill.military');
    expect(militaryCard).toBeDefined();

    // Before deployment: not(controller_at_battlefield) must be FALSE when not yet on the board
    const beforeLegal = rules.getLegalActions(state, maiyaId);
    expect(beforeLegal.some(a => a.type === 'activate_ability' && a.cardInstanceId === militaryCard!.instanceId)).toBe(false);
    const beforeAct = session.dispatchPlayerAction(maiyaId, {
      type: 'activate_ability',
      cardInstanceId: militaryCard!.instanceId,
      abilityId: 'military.attach-support-shot',
    });
    expect(beforeAct.ok).toBe(false);

    // Deploy to non-battlefield (magic_workshop): priority MUST remain on maiyaId because post-deploy advance action is now legal!
    const deploy = session.dispatchPlayerAction(maiyaId, { type: 'deploy_player', locationId: 'magic_workshop' });
    expect(deploy.ok, JSON.stringify(deploy.rejection)).toBe(true);
    expect(state.round.activePhase).toBe('advance');
    expect(state.round.prioritySeat).toBe(state.players.find(p => p.id === maiyaId)!.seat);

    // Post-deployment advance window is open and Maiya can activate military.attach-support-shot
    const afterLegal = rules.getLegalActions(state, maiyaId);
    expect(afterLegal.some(a => a.type === 'activate_ability' && a.cardInstanceId === militaryCard!.instanceId && a.abilityId === 'military.attach-support-shot')).toBe(true);
    const act = session.dispatchPlayerAction(maiyaId, {
      type: 'activate_ability',
      cardInstanceId: militaryCard!.instanceId,
      abilityId: 'military.attach-support-shot',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    expect(state.abilityRuntime?.pendingDecision?.controllerId).toBe(maiyaId);

    // Resolve target selection, then passPriority succeeds cleanly
    const otherId = state.players.find(p => p.id !== maiyaId)!.id;
    const choose = session.dispatchPlayerAction(maiyaId, {
      type: 'choose_target',
      decisionId: state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [otherId],
    });
    expect(choose.ok, JSON.stringify(choose.rejection)).toBe(true);
    const passAfter = session.passPriority(maiyaId);
    expect(passAfter.ok, JSON.stringify(passAfter.rejection)).toBe(true);
  });

  it('RFC-F04-05 negative: Maiya deploying to battlefield cannot activate military.attach-support-shot and auto-advances when no post-deploy actions remain', () => {
    const { session, state, maiyaId } = setupAdvanceSessionWithMaiya();
    const militaryCard = state.cards.find(c => c.controllerPlayerId === maiyaId && c.definitionId === 'master.maiya.skill.military')!;
    const maiyaSeat = state.players.find(p => p.id === maiyaId)!.seat;

    const deploy = session.dispatchPlayerAction(maiyaId, { type: 'deploy_player', locationId: 'miyama_town' });
    expect(deploy.ok, JSON.stringify(deploy.rejection)).toBe(true);
    expect(rules.getLegalActions(state, maiyaId).some(a => a.type === 'activate_ability' && a.cardInstanceId === militaryCard.instanceId)).toBe(false);
    // When no legal post-deploy advance actions remain, priority advances cleanly
    expect(state.round.prioritySeat).not.toBe(maiyaSeat);
  });

  it('RFC-F04-06: rejects faceDown play_card and stage_attack_card on ordinary servant_skill and emits no on_card_played triggers for faceDown basic_attack', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({ startingMasterIds: referenceSevenMasters,
      seed: 20261128,
      startingServantIds: referenceSevenServants,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
    }));
    const state = session.state;
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.players[0]!.locationId = 'magic_workshop';
    state.players[1]!.locationId = 'shinto';
    state.players[0]!.mana = 10;
    rules.advanceAbilityPhase(state, 'action', 1);
    // Complete movement so regularPlay is open
    const skipMove = session.dispatchPlayerAction('p1', { type: 'skip_normal_move' });
    expect(skipMove.ok, JSON.stringify(skipMove.rejection)).toBe(true);

    const skillCard = state.cards.find(c =>
      c.controllerPlayerId === 'p1' &&
      c.zone === 'skill' &&
      state.abilityRuntime?.pack.cards[c.definitionId]?.cardType === 'servant_skill',
    );
    expect(skillCard).toBeDefined();

    // Ordinary servant_skill must NOT appear as faceDown legal action
    const legal = rules.getLegalActions(state, 'p1');
    expect(legal.some(a => (a.type === 'play_card' || a.type === 'stage_attack_card') && a.cardInstanceId === skillCard!.instanceId && a.faceDown === true)).toBe(false);

    // Direct play_card(faceDown: true) and stage_attack_card(faceDown: true) must both reject with illegal_face_down
    const playFd = session.dispatchPlayerAction('p1', { type: 'play_card', cardInstanceId: skillCard!.instanceId, faceDown: true });
    expect(playFd.ok).toBe(false);
    expect(playFd.rejection?.code).toBe('illegal_face_down');

    const stageFd = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: skillCard!.instanceId, faceDown: true });
    expect(stageFd.ok).toBe(false);
    expect(stageFd.rejection?.code).toBe('illegal_face_down');

    // Ordinary basic_attacks played faceDown (2-card regular batch at non-battlefield) enter attack_area inactive/faceDown and emit no on_card_played/on_use_declared
    const basics = state.cards.filter(c =>
      c.controllerPlayerId === 'p1' &&
      (c.zone === 'hand' || c.zone === 'deck') &&
      state.abilityRuntime?.pack.cards[c.definitionId]?.cardType === 'basic_attack',
    );
    // Set up two actual Basic Attacks; the opening hand under this seed can include a non-Basic attack.
    const basicHands = basics.slice(0, 2);
    expect(basicHands).toHaveLength(2);
    for (const card of basicHands) {
      card.zone = 'hand';
      card.visibility = { scope: 'owner_only', ownerPlayerId: 'p1' };
    }
    const eventsBefore = state.abilityRuntime!.events.length;
    for (const card of basicHands) {
      const stageBasic = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: card.instanceId, faceDown: true });
      expect(stageBasic.ok, JSON.stringify(stageBasic.rejection)).toBe(true);
    }
    const confirmBasic = session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(confirmBasic.ok, JSON.stringify(confirmBasic.rejection)).toBe(true);
    for (const card of basicHands) {
      expect(state.abilityRuntime!.cardState[card.instanceId]?.faceDown).toBe(true);
      expect(state.abilityRuntime!.cardState[card.instanceId]?.active).toBe(false);
    }
    const emitted = state.abilityRuntime!.events.slice(eventsBefore);
    expect(emitted.some(e => e.type === 'on_card_played' || e.type === 'on_use_declared')).toBe(false);
  });
});
