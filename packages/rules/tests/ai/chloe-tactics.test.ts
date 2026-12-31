import { expect, it } from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { buildTacticalProfile } from '../../src/ai/tactical-profile';

it('registers Chloe native attack and printed-power tactics without turning loose effect names into mechanics',()=>{
  const {rules}=library, character=rules.characters['servant.chloe'];
  const profile=buildTacticalProfile(character,rules.cards);
  expect(profile.sources.extraAttack).toEqual(expect.arrayContaining(['sc-chloe-1.ubw-exchange','sc-chloe-3.passive-play','sc-chloe-3.crane-wing']));
  expect(profile.sources.handConversion).toContain('sc-chloe-1.ubw-exchange');
  expect(profile.sources.power).toContain('sc-chloe-2.projection-magic');
  const s2='servant.chloe.skill.sc-chloe-2',s3='servant.chloe.skill.sc-chloe-3';
  const cards={...rules.cards,[s2]:structuredClone(rules.cards[s2]),[s3]:structuredClone(rules.cards[s3])};
  cards[s2].abilities.find(a=>a.id==='sc-chloe-2.projection-magic')!.effects[0]!.type='not_projection';
  cards[s3].abilities.find(a=>a.id==='sc-chloe-3.passive-play')!.effects[0]!.targetRef='wrong-target';
  const altered=buildTacticalProfile(character,cards);
  expect(altered.sources.power??[]).not.toContain('sc-chloe-2.projection-magic');
  expect(altered.sources.extraAttack??[]).not.toContain('sc-chloe-3.passive-play');
  expect(altered.sources.extraAttack).toContain('sc-chloe-3.crane-wing');
});
