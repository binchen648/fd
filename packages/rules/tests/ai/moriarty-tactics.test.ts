import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { timingById } from '../../src/ai/roster';
import { buildTacticalProfile } from '../../src/ai/tactical-profile';
import type { ExecutablePack } from '../../src/ability/types';

const library = JSON.parse(
  readFileSync(resolve(__dirname, '../../../../data/generated/fd-playtest-v1.content-library.json'), 'utf8'),
) as { rules: ExecutablePack };

describe('servant.moriarty AI roster & tactical profile', () => {
  it('registers timing and tactical tags for all 3 Moriarty skills', () => {
    expect(timingById['servant.moriarty.skill.sc-moriarty-1']).toBe('trigger');
    expect(timingById['servant.moriarty.skill.sc-moriarty-2']).toBe('setup');
    expect(timingById['servant.moriarty.skill.sc-moriarty-3']).toBe('burst');

    const profile = buildTacticalProfile(library.rules.characters['servant.moriarty']!, library.rules.cards);
    expect(profile.tags).toEqual(expect.arrayContaining(['draw', 'attachment', 'scoring', 'extraAttack', 'copy', 'control', 'power']));
  });
});
