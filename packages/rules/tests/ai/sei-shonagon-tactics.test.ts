import { expect, it } from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { buildTacticalProfile } from '../../src/ai/tactical-profile';
import {
  SEI,
  SEI_FULL_MOON_ABILITY,
  SEI_PILLOW_BOOK_ABILITY,
  SEI_S1,
  SEI_S2,
  SEI_S3,
  SEI_SPRING_WIN_ABILITY,
} from '../../src/ability/sei-shonagon-abilities';

it('records only the real Spring Trees scoring, Full Moon extraAttack, and Pillow Book control mechanics', () => {
  const { rules } = library;
  const character = rules.characters[SEI];
  const p = buildTacticalProfile(character, rules.cards);
  expect(p.sources.scoring).toContain(SEI_SPRING_WIN_ABILITY);
  expect(p.sources.extraAttack).toContain(SEI_FULL_MOON_ABILITY);
  expect(p.sources.control).toContain(SEI_PILLOW_BOOK_ABILITY);

  const cards = {
    ...rules.cards,
    [SEI_S1]: structuredClone(rules.cards[SEI_S1]),
    [SEI_S2]: structuredClone(rules.cards[SEI_S2]),
    [SEI_S3]: structuredClone(rules.cards[SEI_S3]),
  };
  cards[SEI_S1].abilities.find(a => a.id === SEI_SPRING_WIN_ABILITY)!.activation.trigger = 'after_battle_ended';
  cards[SEI_S2].abilities.find(a => a.id === SEI_FULL_MOON_ABILITY)!.activation.phase = 'combat';
  cards[SEI_S3].abilities.find(a => a.id === SEI_PILLOW_BOOK_ABILITY)!.activation.requiresSourceState = 'invalid';
  const altered = buildTacticalProfile(character, cards);
  expect(altered.sources.scoring ?? []).not.toContain(SEI_SPRING_WIN_ABILITY);
  expect(altered.sources.extraAttack ?? []).not.toContain(SEI_FULL_MOON_ABILITY);
  expect(altered.sources.control ?? []).not.toContain(SEI_PILLOW_BOOK_ABILITY);
});
