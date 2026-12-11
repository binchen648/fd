import {expect,it} from 'vitest';
import {recordCommittedSkillCardUse as use,countCommittedSkillCards as count} from '../packages/rules/src/ability/round-skill-card-use';

it('counts physical skills across the whole round, including before tracking, without duplicating their abilities',()=>{
 const ledger:Record<string,number>={};
 use(ledger,3,'p1','a','servant_skill');
 // Tracking starts here. Another use of a, a different copy b, and a master skill c.
 for(const [id,type] of [['a','servant_skill'],['b','servant_skill'],['c','master_skill'],['basic','attack']]) use(ledger,3,'p1',id!,type!);
 use(ledger,3,'p10','a','servant_skill');
 const restored=JSON.parse(JSON.stringify(ledger));
 expect(count(restored,3,'p1')).toBe(3);
 expect(count(restored,3,'p10')).toBe(1);
 expect(count(restored,4,'p1')).toBe(0);
 use(restored,4,'p1','a','servant_skill');
 expect(count(restored,4,'p1')).toBe(1);
 expect(Object.keys(restored)).toHaveLength(4);
});
