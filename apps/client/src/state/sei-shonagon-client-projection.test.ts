import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../../../packages/rules/src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../../../packages/rules/src/ability/interpreter';
import { SEI_INHERIT_ABILITY_TARGET, SEI_S1 } from '../../../../packages/rules/src/ability/sei-shonagon-abilities';
import { finishOpening, humans } from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';

describe('servant.sei-shonagon V3 client projection', () => {
  it('projects inherited basic phase_action on active Spring Trees into V3 availableActions and dispatches it cleanly', () => {
    const session = createMatchSession({
      seed: 20261331,
      preserveRosterOrder: true,
      startingMasterIds: ['master.shinji', 'master.kiritsugu', 'master.kayneth', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.waver'],
      startingServantIds: ['servant.sei-shonagon', 'servant.billy', 'servant.medusa', 'servant.tomoe', 'servant.gilles', 'servant.brynhildr', 'servant.astolfo'],
      humanPlayerIds: humans,
    });
    finishOpening(session);
    const s = session.state;
    const r = s.abilityRuntime!;
    r.responseWindows = [];
    const p1 = s.players[0]!;
    p1.locationId = 'miyama_town';
    s.players[1]!.locationId = 'miyama_town';
    p1.mana = 12;

    const luck = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'basic.luck')!;
    r.attackPlayFacts = [
      { instanceId: luck.instanceId, definitionId: luck.definitionId, playerId: p1.id, round: 1, faceDown: false },
    ];

    advanceAbilityPhase(s, 'action', 2);
    s.round.prioritySeat = p1.seat;
    s.round.startingSeat = p1.seat;
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    initializeActionTurns(s);
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === SEI_S1)!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: s1.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'play_staged_attacks' }).ok).toBe(true);
    expect(r.pendingDecision?.target.id).toBe(SEI_INHERIT_ABILITY_TARGET);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: r.pendingDecision!.id,
      selectedIds: ['basic.luck::basic.luck.immune-to-defeat'],
    }).ok).toBe(true);

    advanceAbilityPhase(s, 'combat', 2);
    s.round.prioritySeat = p1.seat;
    const fixture = projectSevenAuthoringSessionFixture(session, p1.id);
    const inheritedAction = fixture.availableActions.find(
      a => a.sourceCardInstanceId === s1.instanceId && a.abilityId === 'basic.luck.immune-to-defeat',
    );
    expect(inheritedAction).toBeDefined();
    expect(inheritedAction!.backendCommand).toEqual({
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'basic.luck.immune-to-defeat',
    });
  });
});
