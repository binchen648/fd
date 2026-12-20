import { expect, it } from 'vitest';
import { orderedRoundPlayers } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import {
  createPostOpeningSession, humans, referenceSevenServants,
} from '../acceptance/seven-roster-test-helpers';

it.each(['first', 'last'] as const)('applies Nero’s %s declaration at Advance only, once paid', position => {
  let room = createPostOpeningSession({
    seed: 20261205, humanPlayerIds: humans,
    startingServantIds: ['servant.nero', ...referenceSevenServants.slice(1)],
  });
  expect(room.state.round.activePhase).toBe('preparation');
  const owner = room.state.players.find(p => p.servantCardId === 'servant.nero')!;
  for (let i = 0; i < humans.length && room.state.round.prioritySeat !== owner.seat; i++) {
    room.advanceToNextDecision();
  }
  expect(room.state.round.prioritySeat).toBe(owner.seat);
  const source = room.state.cards.find(c => c.controllerPlayerId === owner.id &&
    c.definitionId === 'servant.nero.skill.sc-nero-3')!;
  expect(source.zone).toBe('skill');
  const activate = {
    type: 'activate_ability', abilityId: 'sc-nero-3.emperor-privilege', cardInstanceId: source.instanceId,
  } as const;
  const mana = room.state.players.find(p => p.id === owner.id)!.mana;
  const before = orderedRoundPlayers(room.state).map(p => p.id);
  expect(room.getPlayerView(owner.id).legalActions).toContainEqual(activate);
  expect(room.dispatchPlayerAction(owner.id, activate).ok).toBe(true);
  expect(room.state.players.find(p => p.id === owner.id)!.mana).toBe(mana);
  room = restoreMatchSession(room.serializeSession());
  const choice = room.getPlayerView(owner.id).pendingDecision!;
  expect(choice.candidates).toEqual(['first', 'last']);
  expect(room.getPlayerView(before.find(id => id !== owner.id)!).pendingDecision).toBeUndefined();
  expect(room.dispatchPlayerAction(owner.id, {
    type: 'choose_target', decisionId: choice.id, selectedIds: [position],
  }).ok).toBe(true);
  expect(room.state.players.find(p => p.id === owner.id)!.mana).toBe(mana - 2);
  expect(room.getPlayerView(owner.id).legalActions).not.toContainEqual(activate);
  expect(orderedRoundPlayers(room.state).map(p => p.id)).toEqual(before);

  for (let i = 0; i < humans.length && room.state.round.activePhase === 'preparation'; i++) {
    room.advanceToNextDecision();
  }
  expect(room.state.round.activePhase).toBe('advance');
  const rest = before.filter(id => id !== owner.id);
  expect(orderedRoundPlayers(room.state).map(p => p.id)).toEqual(
    position === 'first' ? [owner.id, ...rest] : [...rest, owner.id],
  );
  expect(room.getPlayerView(owner.id).legalActions).not.toContainEqual(activate);
});
