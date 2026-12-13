import { describe, expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { active, card, createPostOpeningSession, finishOpening, humans, player, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const hellfire = 'servant.nobunaga.skill.sc-nobunaga-1';

function openHellfireRound(round: number, restoreWhileOpening: boolean) {
  let session = createPostOpeningSession({
    seed: 1,
    startingServantIds: ['servant.nobunaga', ...referenceSevenServants.slice(1)],
    humanPlayerIds: humans,
  });
  (session as any).startRound(9);
  finishOpening(session);
  const source = session.state.cards.find(c => c.definitionId === hellfire)!;
  expect(source).toBeDefined();
  active(session, source.instanceId);
  player(session, source.controllerPlayerId).mana = 0;
  (session as any).startRound(round);
  if (restoreWhileOpening) {
    expect(session.state.round.activePhase).toBe('round_start');
    expect(session.state.abilityRuntime!.pendingDecision?.interaction?.kind).not.toBe('upkeep_pay_or_close_v1');
    session = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
  }
  finishOpening(session);
  return { session, source };
}

describe('preparation upkeep after situation opening', () => {
  it.each([['pay', 2, 'attack_area'], ['close', 4, 'skill']] as const)(
    'opens private Hellfire choice at 0 prior mana, then lets the owner %s after restoring',
    (option, remaining, zone) => {
      const { session, source } = openHellfireRound(10, option === 'pay');
      const owner = source.controllerPlayerId;
      const other = humans.find(id => id !== owner)!;
      expect(session.state.currentSituationCardId).toBe('situation.gate_of_hell');
      expect(player(session, owner).mana).toBe(4);
      expect(session.state.round.activePhase).toBe('preparation');
      expect(session.state.eventPlacements.length).toBeGreaterThan(0);
      expect(card(session, source.instanceId).zone).toBe('attack_area');
      expect(session.state.abilityRuntime!.pendingDecision?.interaction?.kind).toBe('upkeep_pay_or_close_v1');

      const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
      const decision = restored.getPlayerView(owner).pendingDecision!;
      expect(decision.candidates).toEqual(['pay', 'close']);
      expect(restored.getPlayerView(other).pendingDecision).toBeUndefined();
      const command = { type: 'choose_target' as const, decisionId: decision.id, selectedIds: [option] };
      expect(restored.dispatchPlayerAction(other, command).ok).toBe(false);
      expect(restored.dispatchPlayerAction(owner, command).ok).toBe(true);
      expect(restored.dispatchPlayerAction(owner, command).ok).toBe(false);
      expect(player(restored, owner).mana).toBe(remaining);
      expect(card(restored, source.instanceId).zone).toBe(zone);
      expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
    },
  );
});
