import { expect, it } from 'vitest';

const importOrder = process.env.FD_COLD_IMPORT_ORDER ?? 'compiler-first';

it('registers Mana Transaction semantics when starting from ' + importOrder, async () => {
  expect(['compiler-first','runtime-first']).toContain(importOrder);
  if (importOrder === 'runtime-first') await import('../../src/ability/interpreter');
  const { compileExecutableCardPack } = await import('../../src/ability/executable-card-pack');
  const { compileLoadedPlaytestPack, loadPlaytestContentPack } = await import('@fd/content');
  const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {workspaceRoot:process.cwd()}));
  const pack = compileExecutableCardPack(library);
  const manaEffects = Object.values(pack.cards)
    .filter(c => c.id.startsWith('servant.tesla.skill.'))
    .flatMap(c => c.abilities.flatMap(a => a.effects.map(e => e.type)));
  expect(manaEffects).toEqual(expect.arrayContaining([
    'same_location_other_player_mana_spend_reward', 'self_mana_overflow_round_power_close',
    'opponent_mana_overflow_defeat', 'lose_all_controller_mana_add_round_power', 'grant_same_location_opponents_mana',
  ]));
});