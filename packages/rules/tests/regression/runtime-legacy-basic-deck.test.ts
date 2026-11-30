import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { describe, expect, it } from 'vitest';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { calculateCardPower, dispatchAbilityCommand, getLegalActions, initializeAbilityRuntime } from '../../src/index';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';

const packPath = 'data/packs/fd-playtest-v1/pack.json';

describe('B22 locked Reference numeric basic attacks', () => {
  it('resolves all 15 source IDs to their printed faces and leaves canonical identities intact', () => {
    const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack(packPath, {workspaceRoot: process.cwd()}));
    const sourceDeck = library.rules.archives.find(archive => archive.id === 'servant.euryale')!;
    const values = [[2, 0], [3, 0], [4, 0], [5, 1], [7, 3]];
    const attributes = [['a', 'magecraft'], ['b', 'strength'], ['q', 'agility']] as const;
    for (const [prefix, canonical] of attributes) {
      const sourceIds = values.map((_, index) => `card.card${prefix}${index + 1}`);
      sourceDeck.deck = [...sourceIds.map(cardId => ({cardId, count: 1})), {cardId: 'card.cardluck', count: 7}];
      const pack = compileExecutableCardPack(library);
      const deck = pack.decks[sourceDeck.id]!;
      expect(deck.slice(0, 5).map(id => {
        const face = pack.cards[id]!.cardFace;
        return [face.basePower, face.cost];
      })).toEqual(values);
      expect(deck.slice(0, 5)).toEqual(sourceIds);
      expect(deck.slice(5)).toEqual(Array(7).fill('basic.luck'));
      expect(pack.cards[`basic.${canonical}.5`]?.cardFace).toMatchObject({basePower: 5, cost: 0});
    }
  });
  it('strictly compiles both frozen role decks and preserves paid and printed-4 source copies', () => {
    const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack(packPath, {workspaceRoot: process.cwd()}));
    const archives = ['b16-suzuka-historical-roster.json', 'b15-tesla-historical-timing.json'].map(name =>
      JSON.parse(readFileSync(`packages/rules/tests/fixtures/${name}`, 'utf8')));
    library.rules.archives = library.rules.archives.filter(existing => !archives.some(archive => archive.id === existing.id));
    library.rules.archives.push(...archives);
    const pack = compileExecutableCardPack(library);
    for (const archive of archives) {
      const deck = pack.decks[archive.id]!;
      const sourceIds = archive.deck.flatMap((entry: {cardId: string; count?: number}) =>
        Array(entry.count ?? 1).fill(entry.cardId.toLowerCase()));
      expect(deck).toHaveLength(12);
      expect(deck.filter(id => /^card\.card[abq][1-5]$/.test(id))).toEqual(
        sourceIds.filter((id: string) => /^card\.card[abq][1-5]$/.test(id)),
      );
    }
    expect(pack.decks['servant.suzuka']!.filter(id => pack.cards[id]!.cardFace.basePower === 4)).toHaveLength(3);
    expect(pack.decks['servant.tesla']!.filter(id => id === 'card.carda4')).toHaveLength(3);
    expect(pack.cards['card.carda4']!.cardFace).toMatchObject({basePower: 5, cost: 1});
    expect(pack.cards['card.cardq4']!.cardFace.attributes).toEqual(['迅捷']);
    const state = createSeededGameState({activeSeats: [1, 2]});
    state.round.activePhase = 'action';
    state.round.prioritySeat = 1;
    state.players[0]!.mana = 8;
    const skill = 'servant.suzuka.skill.sc-suzuka-3';
    const top = [...pack.decks['servant.suzuka']!].sort((a, b) =>
      Number(pack.cards[b]!.cardFace.basePower === 4) - Number(pack.cards[a]!.cardFace.basePower === 4)).slice(0, 3);
    state.cards = [skill, ...top].map((definitionId, index) => ({
      definitionId, instanceId: `source-${index}`, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: index === 0 ? 'skill' : 'deck', visibility: {scope: 'owner_only', ownerPlayerId: 'p1'},
    }));
    initializeAbilityRuntime(state, pack);
    const action = getLegalActions(state, 'p1').find(entry => entry.type === 'play_card' && entry.cardInstanceId === 'source-0');
    expect(action).toBeDefined();
    expect(dispatchAbilityCommand(state, 'p1', action!).ok).toBe(true);
    expect(state.cards.filter(card => card.zone === 'discard')).toHaveLength(3);
    expect(calculateCardPower(state, 'source-0').value).toBe(6);
  });

});
