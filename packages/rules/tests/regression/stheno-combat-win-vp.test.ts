import { describe, expect, it } from 'vitest';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import * as rules from '../../src/index';

const STHENO_NP = 'servant.stheno.skill.sc-stheno-2';
const WIN_PROMISE_ID = 'goddess-smile-win-reward';
const persistence = {
  persistenceSecret: 'stheno-combat-win-vp-secret',
  persistenceScope: 'stheno-combat-win-vp-scope',
};

function setupSthenoBattle() {
  const session = afterKiritsuguSetup(rules.createMatchSession({
    ...persistence,
    seed: 20260904,
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
    startingMasterIds: ['master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.rin'],
    startingServantIds: ['servant.stheno', 'servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe'],
  }));
  const s = session.state;
  s.modeState={...s.modeState,cardPlayForbids:[]};
  const sthenoPlayer = s.players.find(p => p.servantCardId === 'servant.stheno')!;
  const opponent = s.players.find(p => p.id !== sthenoPlayer.id)!;
  sthenoPlayer.locationId = 'shinto';
  opponent.locationId = 'shinto';
  s.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: sthenoPlayer.seat, startingSeat: 1 };
  const npCard = s.cards.find(c => c.ownerPlayerId === sthenoPlayer.id && c.definitionId === STHENO_NP)!;
  npCard.zone = 'attack_area';
  npCard.visibility = { scope: 'public' };
  s.abilityRuntime!.cardState[npCard.instanceId] = { active: true, faceDown: false, playedRound: 1 };
  return { session, sthenoPlayer, opponent, npCard };
}

describe('Stheno NP goddess-smile-win-reward (combat phase_action -> auto +4 VP on battle win)', () => {
  it('offers activate_ability in combat phase, does not grant VP until winning, then auto-grants +4 VP once across restore', () => {
    const { session, sthenoPlayer, opponent, npCard } = setupSthenoBattle();
    const vpBefore = sthenoPlayer.vp;

    const actions = rules.getLegalActions(session.state, sthenoPlayer.id);
    const combatAction = actions.find(a => a.type === 'activate_ability' && a.cardInstanceId === npCard.instanceId && a.abilityId === WIN_PROMISE_ID);
    expect(combatAction).toBeDefined();

    const actRes = session.dispatchPlayerAction(sthenoPlayer.id, combatAction!);
    expect(actRes.ok, JSON.stringify(actRes.rejection)).toBe(true);
    // Activating in combat phase does NOT immediately grant +4 VP.
    expect(sthenoPlayer.vp).toBe(vpBefore);
    // Cannot activate twice in the same round.
    expect(rules.getLegalActions(session.state, sthenoPlayer.id).some(a => a.type === 'activate_ability' && a.abilityId === WIN_PROMISE_ID)).toBe(false);

    const restored = rules.restoreMatchSession(session.serializeSession(), persistence);
    const eventId = 'battle-phase:1:battle:shinto:1:result';
    rules.processAbilityEvent(restored.state, {
      id: eventId,
      type: 'after_battle_result_determined',
      resultId: eventId,
      battlePhaseResolutionId: 'battle-phase:1',
      battleId: 'battle-phase:1:battle:shinto:1',
      battlefieldId: 'shinto',
      battleParticipantIds: [sthenoPlayer.id, opponent.id],
      battleResult: { winners: [sthenoPlayer.id], loserIds: [opponent.id] },
    });

    // Automatically granted +4 VP without needing a second post-battle responseWindow.
    expect(restored.state.abilityRuntime!.responseWindows.some(w => w.id.includes(WIN_PROMISE_ID))).toBe(false);
    expect(restored.state.players.find(p => p.id === sthenoPlayer.id)!.vp).toBe(vpBefore + 4);
  });

  it('does not grant +4 VP if Stheno loses the battle or did not activate the combat ability', () => {
    const lost = setupSthenoBattle();
    const vpLostBefore = lost.sthenoPlayer.vp;
    expect(lost.session.dispatchPlayerAction(lost.sthenoPlayer.id, {
      type: 'activate_ability', cardInstanceId: lost.npCard.instanceId, abilityId: WIN_PROMISE_ID,
    }).ok).toBe(true);
    const ev1 = 'battle-phase:1:battle:shinto:1:result';
    rules.processAbilityEvent(lost.session.state, {
      id: ev1, type: 'after_battle_result_determined', resultId: ev1,
      battlePhaseResolutionId: 'battle-phase:1', battleId: 'battle-phase:1:battle:shinto:1',
      battlefieldId: 'shinto', battleParticipantIds: [lost.sthenoPlayer.id, lost.opponent.id],
      battleResult: { winners: [lost.opponent.id], loserIds: [lost.sthenoPlayer.id] },
    });
    expect(lost.sthenoPlayer.vp).toBe(vpLostBefore);

    const unactivated = setupSthenoBattle();
    const vpUnactivatedBefore = unactivated.sthenoPlayer.vp;
    rules.processAbilityEvent(unactivated.session.state, {
      id: ev1, type: 'after_battle_result_determined', resultId: ev1,
      battlePhaseResolutionId: 'battle-phase:1', battleId: 'battle-phase:1:battle:shinto:1',
      battlefieldId: 'shinto', battleParticipantIds: [unactivated.sthenoPlayer.id, unactivated.opponent.id],
      battleResult: { winners: [unactivated.sthenoPlayer.id], loserIds: [unactivated.opponent.id] },
    });
    expect(unactivated.sthenoPlayer.vp).toBe(vpUnactivatedBefore);
  });
});
