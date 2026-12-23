import { expect, it } from 'vitest';
import { activate, active, card, createPostOpeningSession, fixture, humans, player, playPair, referenceSevenServants, rejectAtomically } from './seven-roster-test-helpers';

const protectionId = 'servant.ereshkigal.skill.sc-ereshkigal-2';

it.each([0, 8])('does not offer or accept ordinary play of Netherworld Protection at %i mana', mana => {
  const { session, playerId, sourceId } = fixture(protectionId);
  player(session, playerId).mana = mana;
  expect(session.getPlayerView(playerId).legalActions).not.toContainEqual(
    expect.objectContaining({ type: 'stage_attack_card', cardInstanceId: sourceId }),
  );
  rejectAtomically(session, playerId, { type: 'stage_attack_card', cardInstanceId: sourceId });
  rejectAtomically(session, playerId, { type: 'play_card', cardInstanceId: sourceId });
  expect(card(session, sourceId).zone).toBe('skill');
  expect(player(session, playerId).mana).toBe(mana);
});

it('places the same public field entity via the played noble phantasm, not another attack', () => {
  const { session, playerId, sourceId } = fixture('servant.ereshkigal.skill.sc-ereshkigal-3');
  const id = session.state.cards.find(c => c.definitionId === protectionId)!.instanceId;
  playPair(session, playerId, sourceId);
  const openingMana = player(session, playerId).mana;
  const first = session.state.abilityRuntime!.events.length;
  activate(session, playerId, sourceId, 'sc-ereshkigal-3.blooming-netherworld');
  const emitted = session.state.abilityRuntime!.events.slice(first);
  expect(emitted).toContainEqual(expect.objectContaining({ type: 'card_placed', cardInstanceId: id }));
  expect(emitted.some(e => e.type === 'card_played' && e.cardInstanceId === id)).toBe(false);
  expect(player(session, playerId).mana).toBe(openingMana);
  for (const viewerId of [...session.state.players.map(p => p.id), 'spectator:public']) {
    expect(session.getClientProjection(viewerId).view.cards.find(c => c.instanceId === id)).toMatchObject({
      definitionId: protectionId, zone: 'field', boardLocationId: 'miyama_town',
    });
  }
  rejectAtomically(session, playerId, { type: 'activate_ability', cardInstanceId: sourceId, abilityId: 'sc-ereshkigal-3.blooming-netherworld' });
  activate(session, playerId, id, 'sc-ereshkigal-2.self-exempt');
});

it('blocks the optional self-exemption at the shared phase gate after Sasaki declares silence', () => {
  const session = createPostOpeningSession({ seed: 20260907, humanPlayerIds: humans,
    startingServantIds: [...referenceSevenServants.slice(0, 6), 'servant.sasaki'] });
  const protection = session.state.cards.find(c => c.definitionId === protectionId)!;
  const blade = session.state.cards.find(c => c.definitionId === 'servant.sasaki.skill.sc-sasaki-2')!;
  const eresh = player(session, protection.controllerPlayerId), sasaki = player(session, blade.controllerPlayerId);
  session.state.round.activePhase = 'action';
  eresh.locationId = sasaki.locationId = 'miyama_town';
  active(session, blade.instanceId); // bounded state: the blade was played, its silence not yet declared
  const exempt = { type: 'activate_ability' as const, cardInstanceId: protection.instanceId, abilityId: 'sc-ereshkigal-2.self-exempt' };
  session.state.round.prioritySeat = eresh.seat;
  expect(session.getPlayerView(eresh.id).legalActions).toContainEqual(expect.objectContaining(exempt));
  session.state.round.prioritySeat = sasaki.seat;
  activate(session, sasaki.id, blade.instanceId, 'sc-sasaki-2.same-battlefield-silence');
  session.state.round.prioritySeat = eresh.seat;
  expect(session.getPlayerView(eresh.id).legalActions).not.toContainEqual(expect.objectContaining(exempt));
  rejectAtomically(session, eresh.id, exempt);
});
