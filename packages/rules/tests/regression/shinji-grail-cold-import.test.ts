import { beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
});

it.each(['compiler-first', 'combat-resolver-first', 'match-session-first'] as const)(
  'registers Shinji Grail Core semantics when starting from %s',
  async (order) => {
    if (order === 'combat-resolver-first') {
      await import('../../src/core/combat-resolver');
    } else if (order === 'match-session-first') {
      await import('../../src/match-session');
    }

    const { compileExecutableCardPack } = await import('../../src/ability/executable-card-pack');
    const { compileLoadedPlaytestPack, loadPlaytestContentPack } = await import('@fd/content');
    const { library } = compileLoadedPlaytestPack(
      loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() }),
    );
    const pack = compileExecutableCardPack(library);
    const shinjiEffects = pack.cards['master.shinji.skill.ascension']?.abilities.flatMap((a) =>
      a.effects.map((e) => e.type),
    );
    expect(shinjiEffects).toContain('shinji_grail_core');
  },
);
