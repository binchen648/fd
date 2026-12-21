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

it('registers formal dedicated events without putting them in an ordinary compiled set',()=>{
  expect(source.status).toBe('reference-only');
  expect(source.master.startingRoster).toBe(true);
  expect(generated.rules.characters[source.master.id].publicInformation.initialRoster).toBe('starting');
  const ids=source.events.map(event=>event.id).sort();
  expect(Object.keys(generated.rules.eventCatalog ?? {}).filter(id=>ids.includes(id)).sort()).toEqual(ids);
  expect(generated.eventSets.flatMap(set=>set.cardIds).filter(id=>ids.includes(id))).toEqual([]);
});
