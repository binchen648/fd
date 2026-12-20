import { expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';

it('offers and spends the ordinary Command Seal in Advance instead of Action for Irisviel only', () => {
  let room = createPostOpeningSession({ seed: 20261213, humanPlayerIds: humans });
  const irisviel = room.state.players.find(p => p.masterCardId === 'master.irisviel')!;
  const peer = room.state.players.find(p => p.masterCardId === 'master.shinji')!;
  const proxy = room.state.cards.find(c => c.definitionId === 'master.irisviel.skill.proxy-master')!;
  expect(proxy).toMatchObject({ controllerPlayerId: irisviel.id, zone: 'skill' });

  function prioritize(id: string, phase: 'action' | 'advance') {
    room.state.round.activePhase = phase;
    room.state.round.prioritySeat = room.state.players.find(p => p.id === id)!.seat;
  }
  function ordinarySeal(id: string) {
    const pack = room.state.abilityRuntime!.pack;
    const physical = room.state.cards.find(c =>
      c.controllerPlayerId === id && pack.cards[c.definitionId]?.cardType === 'command_spell');
    expect(physical).toBeDefined();
    return room.getPlayerView(id).legalActions.find(action =>
      action.type === 'activate_ability' && action.cardInstanceId === physical!.instanceId);
  }
  prioritize(peer.id, 'action');
  expect(ordinarySeal(peer.id)).toBeDefined();
  prioritize(peer.id, 'advance');
  expect(ordinarySeal(peer.id)).toBeUndefined();

  prioritize(irisviel.id, 'advance');
  const seal = ordinarySeal(irisviel.id);
  expect(seal).toBeDefined();
  prioritize(irisviel.id, 'action');
  expect(ordinarySeal(irisviel.id)).toBeUndefined();
  const before = irisviel.commandSpells;
  expect(room.dispatchPlayerAction(irisviel.id, seal!).ok).toBe(false);
  expect(room.state.players.find(p => p.id === irisviel.id)!.commandSpells).toBe(before);

  prioritize(irisviel.id, 'advance');
  room = restoreMatchSession(room.serializeSession());
  expect(ordinarySeal(irisviel.id)).toEqual(seal);
  const result = room.dispatchPlayerAction(irisviel.id, seal!);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  expect(room.state.players.find(p => p.id === irisviel.id)!.commandSpells).toBe(before - 1);
});
