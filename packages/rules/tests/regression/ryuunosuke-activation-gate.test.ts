import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { isActivateCardByIdTrigger } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import type { AuthoringAbility } from '../../src/ability/types';

const pack = JSON.parse(readFileSync('data/authoring-candidates/master-ryuunosuke/master.ryuunosuke.json', 'utf8'));
const [_, deployment, victory]: AuthoringAbility[] = loadAuthoringJson({ ...pack, cards: pack.cards.slice(0, 1) }).cards[pack.cards[0].id]!.abilities;
it('admits the two printed existing activation trigger variants', () => {
  expect(isActivateCardByIdTrigger(deployment!)).toBe(true);
  expect(isActivateCardByIdTrigger(victory!)).toBe(true);
});
it('does not admit unprinted trigger swaps or sibling capabilities', () => {
  expect(isActivateCardByIdTrigger({ ...deployment!, activation: victory!.activation })).toBe(false);
  for (const c of pack.cards.slice(1)) expect(isActivateCardByIdTrigger(c.abilities[0])).toBe(false);
});
