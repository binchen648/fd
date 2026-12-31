import {expect,it} from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {buildTacticalProfile} from '../../src/ai/tactical-profile';
it('describes only exact native Meal procurement and menu mechanics',()=>{
 const {rules}=library,profile=buildTacticalProfile(rules.characters['master.shirou-meal'],rules.cards);
 expect(profile.sources.terrain).toContain('shirou-meal.procurement');expect(profile.sources.provision).toContain('shirou-meal.procurement');
 for(const tag of ['mana','power','protection'] as const)expect(profile.sources[tag]).toContain('shirou-meal.menu');
 const key='master.shirou-meal.skill.s2',cards={...rules.cards,[key]:structuredClone(rules.cards[key])};
 cards[key].abilities.find(a=>a.id==='shirou-meal.menu')!.effects[0]!.type='not_meal';
 expect(buildTacticalProfile(rules.characters['master.shirou-meal'],cards).sources.power??[]).not.toContain('shirou-meal.menu');
});
