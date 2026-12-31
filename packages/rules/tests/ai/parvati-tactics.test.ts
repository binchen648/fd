import {expect,it} from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {buildTacticalProfile} from '../../src/ai/tactical-profile';

it('registers only Parvati’s actual custom draw, recycle, mobility and extra attack shapes',()=>{
 const {rules}=library,character=rules.characters['servant.parvati'];
 const p=buildTacticalProfile(character,rules.cards);
 expect(p.sources.draw).toContain('sc-parvati-2.on-play-draw');
 expect(p.sources.mobility).toContain('sc-parvati-2.imaginary-around');
 expect(p.sources.power).toEqual(expect.arrayContaining(['sc-parvati-1.elimination-boost','sc-parvati-2.imaginary-around']));
 expect(p.sources.extraAttack).toContain('sc-parvati-3.trishula-play');
 const s2='servant.parvati.skill.sc-parvati-2',s3='servant.parvati.skill.sc-parvati-3';
 const cards={...rules.cards,[s2]:structuredClone(rules.cards[s2]),[s3]:structuredClone(rules.cards[s3])};
 cards[s2].abilities.find(a=>a.id==='sc-parvati-2.imaginary-around')!.effects[0]!.target='alien-target';
 cards[s3].abilities.find(a=>a.id==='sc-parvati-3.trishula-play')!.effects[0]!.amount=9;
 const altered=buildTacticalProfile(character,cards);
 expect(altered.sources.mobility??[]).not.toContain('sc-parvati-2.imaginary-around');
 expect(altered.sources.extraAttack??[]).not.toContain('sc-parvati-3.trishula-play');
 expect(altered.sources.draw).toContain('sc-parvati-2.on-play-draw');
});