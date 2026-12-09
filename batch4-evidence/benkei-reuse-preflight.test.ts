import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {classifyAcceptedSkillUseForbidModifier} from '../packages/rules/src/ability/skill-use-forbid';
const raw=()=>JSON.parse(readFileSync(new URL('./verified-common-skills/servant.benkei.json',import.meta.url),'utf8'));
const prototype=(mods:object[],effects:object[]=[])=>{
 const a=raw(), c=a.cards[0];
 c.abilities=[{...c.abilities[0],lifecycle:{duration:'this_round'},targets:[],effects,ruleModifiers:mods}];
 return loadAuthoringJson(a);
};
it('does not mistake static skill creation for a skill derived from an actually used opposing card',()=>{
 const fixed=prototype([],[{type:'create_card',cardId:'servant.benkei.skill.sc-benkei-1',to:{zone:'skill'}}]);
 expect(fixed.report).toEqual([]);
 const dynamic=prototype([],[{type:'create_card',cardId:{ref:'opponentSkill.definitionId'},to:{zone:'skill'}}]);
 expect(dynamic.report).not.toEqual([]);
});
it('accepts existing facedown restriction but rejects treating the same schema as a lock on a generated skill',()=>{
 const m={rule:'skill_use',operation:'forbid',scope:{subject:'opponents_at_source_location',
  skillCard:{zones:['master-skills','servant-skills'],face:'down'}},lifecycle:{duration:'this_round'}};
 expect(classifyAcceptedSkillUseForbidModifier(m)).toBe('same_location_opponent_facedown_skill');
 const copyLock={...m,scope:{subject:'all_opponents',skillCard:{generatedBy:'sc-benkei-2'}}};
 expect(classifyAcceptedSkillUseForbidModifier(copyLock)).toBeUndefined();
 expect(prototype([copyLock]).report.some(issue=>issue.reason.includes('Unsupported skill-use forbid selector'))).toBe(true);
});
