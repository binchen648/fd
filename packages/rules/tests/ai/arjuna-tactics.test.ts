import {expect,it} from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {buildTacticalProfile} from '../../src/ai/tactical-profile';
import {ARJUNA,ARJUNA_S1,ARJUNA_S2,ARJUNA_S3,ARJUNA_BLESSED_HERO_ABILITY,ARJUNA_PROPHECY_ABILITY,ARJUNA_JUDGMENT_ABILITY} from '../../src/ability/arjuna-abilities';
it('records only the real Blessed Hero and two defeat mechanics',()=>{
 const {rules}=library,character=rules.characters[ARJUNA];
 const p=buildTacticalProfile(character,rules.cards);
 expect(p.sources.extraAttack).toContain(ARJUNA_BLESSED_HERO_ABILITY);
 expect(p.sources.defeat).toEqual(expect.arrayContaining([ARJUNA_PROPHECY_ABILITY,ARJUNA_JUDGMENT_ABILITY]));
 expect(p.sources.control).toContain(ARJUNA_JUDGMENT_ABILITY);
 const cards={...rules.cards,[ARJUNA_S1]:structuredClone(rules.cards[ARJUNA_S1]),[ARJUNA_S2]:structuredClone(rules.cards[ARJUNA_S2]),[ARJUNA_S3]:structuredClone(rules.cards[ARJUNA_S3])};
 cards[ARJUNA_S1].abilities.find(a=>a.id===ARJUNA_BLESSED_HERO_ABILITY)!.effects[0]!.targetRef='invalid';
 cards[ARJUNA_S2].abilities.find(a=>a.id===ARJUNA_PROPHECY_ABILITY)!.activation.phase='combat';
 cards[ARJUNA_S3].abilities.find(a=>a.id===ARJUNA_JUDGMENT_ABILITY)!.activation.requiresSourceState='invalid';
 const altered=buildTacticalProfile(character,cards);
 expect(altered.sources.extraAttack??[]).not.toContain(ARJUNA_BLESSED_HERO_ABILITY);
 expect(altered.sources.defeat??[]).not.toContain(ARJUNA_PROPHECY_ABILITY);
 expect(altered.sources.defeat??[]).not.toContain(ARJUNA_JUDGMENT_ABILITY);
});
