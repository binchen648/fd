import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { processAbilityEvent } from '../../src/ability/interpreter';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { dispatch, playPair } from '../acceptance/runtime-convergence/helpers';

const ids = [
  'servant.muramasa.skill.sc-muramasa-3',
  'servant.sitonai.skill.sc-sitonai-3',
  'servant.hassan.skill.sc-hassan-2',
  'servant.nursery.skill.sc-nursery-1',
  'card.x-avenger',
] as const;

describe('formal printed residual lifetime', () => {
  it.each(ids)('%s survives real round cleanup and signed restore when no exit condition occurred', (definitionId) => {
    const session = createMatchSession({
      seed: 11,
      startingMasterIds: referenceSevenMasters,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      startingServantIds: ['servant.muramasa', 'servant.sitonai', 'servant.hassan', 'servant.nursery',
        'servant.angra', 'servant.oberon', 'servant.okita-alt'],
    });
    finishOpening(session);
    // Use real play commands from a controlled action-phase setup.
    type Cleanup = { state: ReturnType<typeof session.getState>; discardRoundAttackAreaCards(): void };
    const fixture = session as unknown as Cleanup;
    const card = fixture.state.cards.find(c => c.definitionId === definitionId)!;
    expect(card).toBeDefined();
    const state = fixture.state;
    const actor = state.players.find(p => p.id === card.controllerPlayerId)!;
    state.round.activePhase = 'action';
    state.round.prioritySeat = actor.seat;
    state.eventPlacements = [];
    state.currentSituationModifiers = [];
    for (const p of state.players) p.locationId = p === actor ? 'miyama_town' : 'magic_workshop';
    actor.mana = 12;
    state.abilityRuntime!.manaCaps[actor.id] = 12;
    if (definitionId === 'card.x-avenger') card.zone = 'hand';
    dispatch(session, actor.id, { type: 'skip_normal_move' });
    playPair(session, actor.id, card.instanceId);
    const played = () => state.cards.find(c => c.instanceId === card.instanceId)!;
    expect(played().zone).toBe('attack_area');
    fixture.discardRoundAttackAreaCards();
    expect(played().zone).toBe('attack_area');
    const restored = restoreMatchSession(session.serializeSession());
    expect(restored.getState().cards.find(c => c.instanceId === card.instanceId)?.zone).toBe('attack_area');
    expect(restored.getState().abilityRuntime?.cardState[card.instanceId]?.active).toBe(true);
    if (definitionId === 'card.x-avenger') {
      const restoredFixture = restored as unknown as Cleanup;
      processAbilityEvent(restoredFixture.state, {
        id: 'formal-avenger-contested-win',
        type: 'after_controller_wins_battle',
        playerId: actor.id,
        battlefieldId: 'miyama_town',
      });
      expect(restoredFixture.state.abilityRuntime?.cardState[card.instanceId]?.active).toBe(false);
      restoredFixture.discardRoundAttackAreaCards();
      expect(restoredFixture.state.cards.find(c => c.instanceId === card.instanceId)?.zone).not.toBe('attack_area');
    }
  });
});
