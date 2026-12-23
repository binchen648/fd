import { expect, it } from 'vitest';
import { createPostOpeningSession, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

it.each([3, 31])('deals the revised twelve physical Hokusai cards with Kayneth (seed %i)', seed => {
  const m = createPostOpeningSession({ seed, preserveRosterOrder: true, humanPlayerIds: humans,
    startingServantIds: ['servant.hokusai', ...referenceSevenServants.slice(1)] });
  const p = m.state.players[0]!;
  expect([p.masterCardId, p.servantCardId]).toEqual(['master.kayneth', 'servant.hokusai']);
  const cards = m.state.cards.filter(c => c.ownerPlayerId === p.id && ['deck','hand','discard'].includes(c.zone));
  const expected = ['card.cardb1','card.cardb2','card.cardq3','card.cardq3','card.cardq4','card.carda2','card.carda3','card.carda3','card.carda4',
    'basic.preparation','servant.hokusai.skill.sc-hokusai-4','servant.hokusai.skill.sc-hokusai-4'];
  expect(cards.map(c => c.definitionId).sort()).toEqual(expected.sort());
  expect(new Set(cards.map(c => c.instanceId)).size).toBe(12);
});

it('deals Remote Operation into Hokusai’s private opening hand (seed 2)', () => {
  const m = createPostOpeningSession({ seed: 2, preserveRosterOrder: true, humanPlayerIds: humans,
    startingServantIds: ['servant.hokusai', ...referenceSevenServants.slice(1)] });
  const owner = m.state.players[0]!.id;
  const card = m.state.cards.find(c => c.ownerPlayerId === owner && c.zone === 'hand' && c.definitionId === 'basic.preparation');
  expect(card).toBeDefined();
  expect(m.getPlayerView(owner).cards).toContainEqual(expect.objectContaining({ instanceId: card!.instanceId, definitionId: 'basic.preparation', zone: 'hand' }));
  for (const opponent of m.state.players.slice(1)) {
    expect(m.getPlayerView(opponent.id).cards.some(c => c.ownerPlayerId === owner && c.zone === 'hand' && c.definitionId === 'basic.preparation')).toBe(false);
  }
});
