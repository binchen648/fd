import { expect, it } from 'vitest';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, dispatch, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'p06-skadi-shuffle-test', persistenceScope: 'p06-skadi-shuffle' };
const servant = 'servant.skadi';
const abilityId = 'sc-skadi-1.advance-draw-shuffle-two';

it('draws before Skadi privately shuffles two owned physical cards back, including the new draw', () => {
  let room = createPostOpeningSession({
    ...auth, seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
    startingServantIds: [servant, ...referenceSevenServants.slice(1)],
  });
  const owner = room.state.players.find(p => p.servantCardId === servant)!;
  const peer = room.state.players.find(p => p.id !== owner.id)!;
  const source = room.state.cards.find(c =>
    c.definitionId === servant + '.skill.sc-skadi-1' && c.ownerPlayerId === owner.id,
  )!;
  expect(source.zone).toBe('skill');
  const zone = (name: string) => room.state.cards.filter(c => c.ownerPlayerId === owner.id && c.zone === name);
  // Bounded starting hand. The draw, private decision, shuffle and the signed
  // continuation below all use the shipped definitions and commands.
  for (const extra of zone('hand').slice(1)) extra.zone = 'deck';
  const held = zone('hand')[0]!.instanceId;
  const drawn = zone('deck')[0]!.instanceId;
  const deckCount = zone('deck').length;
  owner.mana = 5;
  advanceAbilityPhase(room.state, 'advance');
  room.state.round.prioritySeat = owner.seat;

  const activate = { type: 'activate_ability', cardInstanceId: source.instanceId, abilityId } as const;
  expect(room.getPlayerView(owner.id).legalActions).toContainEqual(activate);
  dispatch(room, owner.id, activate);
  const choice = room.getPlayerView(owner.id).pendingDecision!;
  expect(choice.candidates.slice().sort()).toEqual([held, drawn].sort());
  expect(room.state.players.find(p => p.id === owner.id)!.mana).toBe(4);
  for (const viewer of [peer.id, 'spectator:p06-skadi']) {
    const raw = JSON.stringify(room.projectToClientState(viewer));
    expect(raw).not.toContain(drawn);
    expect(raw).not.toContain(held);
    expect(raw).not.toContain(choice.id);
  }

  room = restoreMatchSession(room.serializeSession(), auth);
  const selection = { type: 'choose_target', decisionId: choice.id, selectedIds: [held, drawn] } as const;
  dispatch(room, owner.id, { ...selection, selectedIds: [...selection.selectedIds] });
  expect(zone('hand')).toHaveLength(0);
  expect(zone('deck')).toHaveLength(deckCount + 1);
  expect(zone('deck').map(c => c.instanceId)).toEqual(expect.arrayContaining([held, drawn]));
  expect(room.state.players.find(p => p.id === owner.id)!.mana).toBe(4);
  expect(room.dispatchPlayerAction(owner.id, { ...selection, selectedIds: [...selection.selectedIds] }).ok).toBe(false);
});
