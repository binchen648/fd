import { expect, it } from 'vitest';
import source from '../../../../data/authoring/sideboards/alien-god-lostbelt.source.json';
import generated from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { ALIEN_CLIMAX_IDS } from '../../src/ability/olga-olive-branch';

it('retains a unique print reference for every card in the independent Lostbelt expansion',()=>{
  const locations=[source.master.source,source.master.identitySource,...source.climaxes.map(x=>x.source),...source.events.map(x=>x.source)];
  expect(locations).toHaveLength(13);
  expect(new Set(locations.map(x=>x.sha256)).size).toBe(13);
  expect(locations.every(x=>/^[a-f0-9]{64}$/.test(x.sha256))).toBe(true);
  expect(source.climaxes.map(x=>x.id)).toEqual(ALIEN_CLIMAX_IDS);
  expect(source.climaxes.map(x=>[x.minimumRemainingPlayers,x.mana])).toEqual([[4,4],[3,4],[2,6]]);
  expect(source.events.map(x=>x.printedReward)).toEqual([5,5,4,4,3,3,3,0]);
  expect(new Set(source.events.map(x=>x.id)).size).toBe(8);
});

it('does not promote unimplemented reference-only sideboard events into the ordinary compiled pool',()=>{
  expect(source.status).toBe('reference-only');
  expect(source.master.startingRoster).toBe(false);
  expect(Object.keys(generated.rules.eventCatalog ?? {}).filter(id=>source.events.some(event=>event.id===id))).toEqual([]);
});
