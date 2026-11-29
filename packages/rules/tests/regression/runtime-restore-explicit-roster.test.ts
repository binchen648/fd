import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { expect, it, vi } from 'vitest';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';

const owner = 'servant.tesla';
const expectedDeck = [
  ['card.cardb1', 0, 2, '力量', 2],
  ['card.cardq1', 0, 2, '迅捷', 2],
  ['card.cardq2', 0, 3, '迅捷', 2],
  ['card.carda4', 1, 5, '魔术', 3],
  ['basic.luck', 0, 4, '特殊', 2],
  ['basic.preparation', 1, 2, '特殊', 1],
] as const;

async function withTeslaSession(checkRestore: boolean) {
  const archive = JSON.parse(readFileSync('packages/rules/tests/fixtures/b15-tesla-historical-timing.json', 'utf8'));
  const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack(
    'data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() },
  ));
  expect(library.rules.archives.some(entry => entry.id === owner)).toBe(true);
  library.rules.archives = library.rules.archives.filter(entry => entry.id !== owner);
  library.rules.archives.push(archive);
  const rules = compileExecutableCardPack(library);
  const deck = expectedDeck.flatMap(([id, , , , count]) => Array<string>(count).fill(id));
  expect(rules.decks[owner]).toEqual(deck);
  for (const [id, cost, basePower, attribute] of expectedDeck) {
    expect(rules.cards[id]?.cardFace).toMatchObject({ cost, basePower, attributes: [attribute] });
  }

  // Substitute the compiled content input only. The constructor and all rules are real.
  const bundledInput = '../../../../data/generated/fd-playtest-v1.content-library.json';
  vi.doMock(bundledInput, () => ({ default: { ...library, rules } }));
  try {
    const { createMatchSession, restoreMatchSession } = await import('../../src/match-session');
    const otherServants = Object.values(rules.characters)
      .filter(character => character.id !== owner && character.kind === 'servant' && rules.decks[character.id]?.length === 12)
      .map(character => character.id).slice(0, 6);
    const session = createMatchSession({ seed: 20261120, startingServantIds: [owner, ...otherServants] });
    const pairing = session.pairings.find(candidate => candidate.servant.id === owner)!;
    expect(pairing).toBeDefined();

    const skillIds = [1, 2, 3].map(number => owner + '.skill.sc-tesla-' + number);
    const playerCards = session.state.cards.filter(card => card.ownerPlayerId === pairing.playerId);
    const skillCards = playerCards.filter(card => skillIds.includes(card.definitionId));
    expect(skillCards.map(card => card.definitionId).sort()).toEqual(skillIds);
    expect(skillCards.every(card => card.zone === 'skill' && card.controllerPlayerId === pairing.playerId)).toBe(true);
    const deckCards = playerCards.filter(card => deck.includes(card.definitionId));
    expect(deckCards.map(card => card.definitionId).sort()).toEqual([...deck].sort());
    expect(deckCards.every(card => ['hand', 'deck'].includes(card.zone))).toBe(true);
    expect(new Set(deckCards.map(card => card.instanceId)).size).toBe(12);

    if (checkRestore) {
      const restored = restoreMatchSession(session.serializeSession());
      expect(restored.state.cards).toEqual(session.state.cards);
      expect(restored.state.abilityRuntime?.pack.definitionHash).toBe(rules.definitionHash);
      expect(restored.rawCards.get(skillIds[0]!)).toEqual(rules.cards[skillIds[0]!]);
      expect(restored.getClientProjection().contentPack.definitionHash).toBe(rules.definitionHash);
      expect(restored.replay).toEqual(session.replay);
      if (restored.replay[0]) {
        expect(restored.restoreToCheckpoint(restored.replay[0].id)).toBe(true);
        expect(restored.pairings).toEqual(session.pairings);
      }
      return { actual: restored.pairings, expected: session.pairings };
    }
  } finally {
    vi.doUnmock(bundledInput);
  }
}

it('compiles and initializes all three Tesla skills and the twelve printed deck cards', async () => {
  await withTeslaSession(false);
});

it('B27-RESTORE-ROSTER: the restored roster must match authoritative seat assignments', async () => {
  const result = await withTeslaSession(true);
  expect(result).toBeDefined();
  expect(result!.actual).toEqual(result!.expected);
});
