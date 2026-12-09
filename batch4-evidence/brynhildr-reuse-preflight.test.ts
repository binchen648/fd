import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson, validManaCostAuraModifier} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime, resolveEffect} from '../packages/rules/src/ability/interpreter';
import {getEffectiveCardAttributes} from '../packages/rules/src/ability/card-instance-state';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

const raw=()=>JSON.parse(readFileSync(new URL('./verified-common-skills/servant.brynhildr.json',import.meta.url),'utf8'));
function probe(patch:Record<string,unknown>) {
 const a=raw(),c=a.cards[0];
 c.abilities=[{...c.abilities[0],conditions:[],targets:[],cost:[],effects:[],ruleModifiers:[],lifecycle:{duration:'this_round'},...patch}];
 return {cardId:c.id,pack:loadAuthoringJson(a)};
}
function board(patch:Record<string,unknown>) {
 const {cardId,pack}=probe(patch);expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3]});
 for(const p of s.players.slice(0,3)) p.locationId='shinto';
 initializeAbilityRuntime(s,pack);
 s.cards=[{instanceId:'source',definitionId:cardId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}}];
 s.abilityRuntime!.cardState.source={active:true,faceDown:false};
 return {s,ability:pack.cards[cardId]!.abilities[0]!};
}
it('native seal decrement has a zero floor, not the prerequisite that a replacement bond must actually pay one',()=>{
 const {s,ability}=board({effects:[{type:'adjust_command_seals',amount:-1}]});
 const p=s.players[0]! as typeof s.players[number]&{commandSpells:number};
 const ctx={sourceCardId:'source',abilityId:ability.id,controllerId:p.id,selections:{},variables:{}};
 p.commandSpells=0;
 expect(()=>resolveEffect(s,ctx,ability.effects[0]!)).not.toThrow();
 expect(p.commandSpells).toBe(0);
 p.commandSpells=1;
 resolveEffect(s,ctx,ability.effects[0]!);
 expect(p.commandSpells).toBe(0);
});

it('ordinary card value storage does not persist the selected servant as a replaceable relationship',()=>{
 const {s,ability}=board({effects:[{type:'store_card_value',id:'bond',value:2}]});
 const ctx={sourceCardId:'source',abilityId:ability.id,controllerId:'p1',selections:{chosen:['p2']},variables:{}};
 resolveEffect(s,ctx,ability.effects[0]!);
 expect(s.abilityRuntime!.cardState.source!.values?.bond).toBe(2);
 expect(s.abilityRuntime!.cardState.source).not.toHaveProperty('boundPlayerId');
 s.abilityRuntime!.cardState.source!.active=false;
 expect(()=>resolveEffect(s,ctx,ability.effects[0]!)).toThrow('Stored card value requires a declared active physical source');
});

it('old cost aura accepts additive hand/skill pricing but cannot express multiplying the unplayed source cost',()=>{
 const aura={rule:'card.manaCost',operation:'add',value:4,scope:{subject:'controller',location:'source_location',zone:['hand','skill']}};
 expect(validManaCostAuraModifier(aura)).toBe(true);
 expect(validManaCostAuraModifier({...aura,operation:'multiply',value:2})).toBe(false);
 expect(probe({kind:'passive',activation:{trigger:'while_active'},ruleModifiers:[{...aura,operation:'multiply',value:2}]}).pack.report).not.toEqual([]);
});

it('native attribute grants add a trait without removing the old one',()=>{
 const {s}=board({effects:[]});
 const source=s.cards[0]!;
 const ongoing={id:'old-add',sourceCardId:source.instanceId,abilityId:'existing-add',controllerId:'p1',starts:'immediate',duration:'this_round',
   startRound:s.round.roundNumber,expiresAtRound:s.round.roundNumber+1,cleanup:'expire_after_duration',publicZones:[],sourceMustRemainActive:true,
   ruleModifiers:[{sourceCardId:source.instanceId,controllerId:'p1',definition:{rule:'card.attributes',operation:'add',attributes:['力量']}}]};
 s.abilityRuntime!.ongoingEffects.push(ongoing);
 expect(getEffectiveCardAttributes(s,'source')).toEqual(expect.arrayContaining(['迅捷','力量']));
 ongoing.ruleModifiers[0]!.definition.operation='replace';
 expect(getEffectiveCardAttributes(s,'source')).toContain('迅捷');
});
