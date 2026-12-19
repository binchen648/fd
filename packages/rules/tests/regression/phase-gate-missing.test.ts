import { expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { classifyAbilityInteraction } from '../../src/ability/interpreter';

it('shared gate classifies all printed optional combat responses without reclassifying play timing', () => {
  const pack = createMatchSession({ seed: 73 }).state.abilityRuntime!.pack;
  const optional = Object.values(pack.cards).flatMap(c => c.abilities)
    .filter(a => a.kind === 'optional_trigger' || a.kind === 'response');
  const combat = optional.filter(a => a.printedClause.includes('战斗阶段'));
  expect(combat.length).toBeGreaterThanOrEqual(24);
  expect(combat.filter(a => classifyAbilityInteraction(a).phase !== 'combat').map(a => a.id)).toEqual([]);
  const onPlay = optional.filter(a => a.activation.trigger === 'on_card_played' && a.activation.phase === 'action');
  expect(onPlay).toHaveLength(9);
  for (const a of onPlay) expect(classifyAbilityInteraction(a).kind).toBe('response_window');
});
