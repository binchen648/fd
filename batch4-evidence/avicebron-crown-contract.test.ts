import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {collectTriggeredAbilities,initializeAbilityRuntime,resolveTargetCandidates} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

const read=(name:string)=>JSON.parse(readFileSync(new URL('./'+name,import.meta.url),'utf8'));
const raw=read('avicebron-crown.partial.json');
const family=read('avicebron-golem-fee.partial.json').cards;
const crown=raw.cards[0].id;
const golem=family[0].id;
const source='crown';
const zones=['hand','deck','discard'];
const definitionPredicate={type:'or',conditions:family.map((c:{id:string})=>({type:'has_card_id',cardId:c.id}))};
const union={
 id:'golem_to_join',type:'card_instance',scope:{zone:zones,owner:'controller',controller:'self'},
 count:{min:1,max:1},constraints:[definitionPredicate]
};
const win={
 id:'fixture.crown.win-field',kind:'forced_trigger',activation:{trigger:'after_controller_wins_battle',requiresSourceState:'active'},
 targets:[union],effects:[{type:'move_card',target:union.id,to:{zone:'attack_area'},activate:true}],
 execution:{mode:'automatic'}
};
const rank={
 id:'fixture.crown.rank-field',kind:'forced_trigger',activation:{trigger:'after_battle_power_calculated',requiresSourceState:'active'},
 conditions:[{type:'controller_strict_second_battle_power'}],effects:[],execution:{mode:'automatic'}
};

function archive(ability:object){
 const out=structuredClone(raw);
 out.cards[0].abilities.push(ability);
 return out;
}
function board(){
 const s=createSeededGameState({activeSeats:[1,2,3,4]});
 const place=(instanceId:string,definitionId:string,zone:string,ownerPlayerId='p1',controllerPlayerId=ownerPlayerId)=>
  ({instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId,visibility:{scope:'public' as const}});
 s.cards=[place(source,crown,'attack_area'),...zones.map(z=>place(z,golem,z)),
  place('foreign',golem,'hand','p2'),place('loaned',golem,'deck','p1','p2'),place('used',golem,'removed_from_game')];
 const loaded=loadAuthoringJson(archive(rank));
 expect(loaded.report).toEqual([]);
 initializeAbilityRuntime(s,{cards:loaded.cards,characters:loaded.characters});
 s.abilityRuntime!.cardState[source]={active:true,faceDown:false,playedRound:1};
 return s;
}

it('strict second can see the middle but is not the printed any-lower-power test',()=>{
 const s=board();
 const applies=(powers:Record<string,number>)=>collectTriggeredAbilities(s,{
  type:'after_battle_power_calculated',id:'crown-rank-probe',battleParticipantIds:Object.keys(powers),battleParticipantPowers:powers,
 }).some(a=>a.abilityId===rank.id);
 expect(applies({p1:9,p2:12,p3:5})).toBe(true);
 expect(applies({p1:9,p2:12})).toBe(false);
 expect(applies({p1:9,p2:15,p3:12})).toBe(false);
 expect(applies({p1:9,p2:9,p3:5})).toBe(false);
});

it('one exact ordinary move compiles when narrowed to one zone, but not with the three printed zones',()=>{
 expect(loadAuthoringJson(archive({...win,targets:[{...union,scope:{...union.scope,zone:'hand'}}]})).report).toEqual([]);
 expect(loadAuthoringJson(archive(win)).report).toEqual(expect.arrayContaining([
  expect.objectContaining({reason:'Union target zones are only supported by the exact approved advance-group contract'}),
 ]));
});

it('OR of in_zone constraints cannot bypass the mandatory scope-zone match',()=>{
 const s=board();
 const constraints=[definitionPredicate,{type:'or',conditions:zones.map(zone=>({type:'in_zone',zone}))}];
 expect(resolveTargetCandidates(s,'p1',source,{...union,scope:{...union.scope,zone:undefined},constraints})).toEqual([]);
 expect(resolveTargetCandidates(s,'p1',source,{...union,scope:{...union.scope,zone:'hand'},constraints})).toEqual(['hand']);
 // In-process preview not admitted by the loader and not a real win/settlement.
 expect(resolveTargetCandidates(s,'p1',source,union)).toEqual(zones);
});
