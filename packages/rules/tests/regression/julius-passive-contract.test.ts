import { expect,it } from 'vitest';
import { loadAuthoringJson } from '../../src/ability/loader';
import raw from '../../../../data/packs/fd-playtest-v1/cards/masters/julius-harwey.json';

function archive(ascension=false){
 const master='master.julius',id=master+(ascension?'.skill.ascension':'.skill.s1');
 const print=raw[ascension?2:0]!.printedText.split(String.fromCharCode(10))[0]!;
 return {schemaVersion:'fd-card-authoring-v1',archiveType:'master_skill_card_archive',id:master,name:'Julius',class:'Master',
 publicInformation:{type:'master_package',initialMana:4},
 cards:[{id,name:'Julius',cardType:'master_skill',owner:{type:'master',id:master},printedText:print,
 cardFace:{attributes:[]},playTiming:{mode:'ability_only'},playRequirements:[],
 ...(ascension?{initialPlacement:'outside_game',ascensionSkill:true}:{}),
 abilities:[{id:ascension?'julius.black-scorpion-workshop':'julius.stealth',kind:'passive',printedClause:print,activation:{trigger:'while_active'},
 effects:[{type:ascension?'julius_stealth_workshop':'julius_stealth_defer_advance'}],execution:{mode:'automatic',allowedOperations:[]}},
 ...(ascension?[{id:'julius.black-scorpion-delay',kind:'phase_action',printedClause:raw[2]!.printedText.split(String.fromCharCode(10))[1]!,
   activation:{phase:'action',opens:'controller_action_window'},cost:[{type:'pay_mana',amount:2}],
   effects:[{type:'julius_defer_to_own_battle'}],execution:{mode:'automatic',allowedOperations:[]}}]:[])],verification:{implementationStatus:'complete'}}]};
}
it.each([false,true])('exact Julius passive marker has a closed native authoring intake (%s ascension)',ascension=>{
 const a=archive(ascension);
 expect(loadAuthoringJson(a).report).toEqual([]);
 const wrong=structuredClone(a);
 wrong.cards[0]!.owner.id='master.shinji';
 expect(loadAuthoringJson(wrong).report.length).toBeGreaterThan(0);
 const fake=structuredClone(a);
 fake.cards[0]!.abilities[0]!.effects=[{...fake.cards[0]!.abilities[0]!.effects[0]!,amount:1} as any];
 expect(loadAuthoringJson(fake).report.length).toBeGreaterThan(0);
 const extra=structuredClone(a);
 extra.cards[0]!.abilities.push({...extra.cards[0]!.abilities[0]!,id:'unregistered.additional'});
 expect(loadAuthoringJson(extra).report.length).toBeGreaterThan(0);
 const empty=structuredClone(a);
 empty.cards[0]!.abilities[0]!.effects=[];
 expect(loadAuthoringJson(empty).report.length).toBeGreaterThan(0);
});
