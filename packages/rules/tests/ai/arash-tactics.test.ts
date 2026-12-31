import { expect, it } from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { buildTacticalProfile } from '../../src/ai/tactical-profile';
import {
  ARASH,
  ARASH_CLAIRVOYANCE,
  ARASH_CLAIRVOYANCE_COMBAT_ABILITY,
  ARASH_DEVOTION,
  ARASH_DEVOTION_ABILITY,
} from '../../src/ability/arash-stella';

it('records only the real Sacred Devotion scoring and Clairvoyance combat power mechanics', () => {
  const { rules } = library;
  const character = rules.characters[ARASH];
  const p = buildTacticalProfile(character, rules.cards);
  expect(p.sources.scoring).toContain(ARASH_DEVOTION_ABILITY);
  expect(p.sources.power).toContain(ARASH_CLAIRVOYANCE_COMBAT_ABILITY);

  const cards = {
    ...rules.cards,
    [ARASH_DEVOTION]: structuredClone(rules.cards[ARASH_DEVOTION]),
    [ARASH_CLAIRVOYANCE]: structuredClone(rules.cards[ARASH_CLAIRVOYANCE]),
  };
  cards[ARASH_DEVOTION].abilities.find(a => a.id === ARASH_DEVOTION_ABILITY)!.activation.phase = 'action';
  cards[ARASH_CLAIRVOYANCE].abilities.find(a => a.id === ARASH_CLAIRVOYANCE_COMBAT_ABILITY)!.effects[0]!.target = 'invalid';
  const altered = buildTacticalProfile(character, cards);
  expect(altered.sources.scoring ?? []).not.toContain(ARASH_DEVOTION_ABILITY);
  expect(altered.sources.power ?? []).not.toContain(ARASH_CLAIRVOYANCE_COMBAT_ABILITY);
});
