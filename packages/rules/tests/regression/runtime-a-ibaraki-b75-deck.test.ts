import { expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';

it('strictly compiles the twelve-card Ibaraki starting deck and its printed Berserker Strength attack', () => {
  const pack = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
  const { library } = compileLoadedPlaytestPack(pack);
  const fixture = library.rules.archives.find(archive => archive.id.startsWith('servant.') && archive.deck?.length === 12)!;
  const sourceIds = [
    'card.cardb4', 'card.cardb4', 'card.cardb4', 'card.cardb5', 'card.cardb6', 'card.cardq1',
    'card.cardq1', 'card.carda1', 'card.carda2', 'card.carda5', 'card.cardluck', 'card.cardsurveil',
  ];
  // Exercise the exact B75 deck without registering the unresolved Ibaraki skill set.
  fixture.deck = sourceIds.map(cardId => ({ cardId }));
  const rules = compileExecutableCardPack(library);
  expect(rules.decks[fixture.id]).toEqual([...sourceIds.slice(0, 10), 'basic.luck', 'basic.surveil']);
  expect(rules.cards['card.cardb6']).toMatchObject({
    id: 'card.cardb6', name: '狂战士力量2', cardType: 'basic_attack',
    cardFace: { cost: 5, basePower: 9, attributes: ['力量'] },
  });
});
