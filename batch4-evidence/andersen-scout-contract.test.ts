import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {collectTriggeredAbilities,initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import type {AbilityEvent} from '../packages/rules/src/ability/types';

const raw=JSON.parse(readFileSync(new URL('./andersen-innocent-monster.partial.json',import.meta.url),'utf8'));
const physical='monster-scout-contract';
const sourceId=raw.cards[0].id;
function archive(trigger:string, referencePriorTarget=false){
 const out=structuredClone(raw);
 out.cards[0].abilities=[{
  id:'sc-andersen-3.scout-contract-probe',
  kind:'forced_trigger',printedClause:'Test-only event routing probe; no payment or reward.',
  activation:{trigger},
  conditions:[{type:'event_player_is_opponent'},{type:'event_player_lost_combat',...(referencePriorTarget?{targetRef:'scout_opponent'}:{})}],
  effects:[],execution:{mode:'automatic'},
 }];
 return out;
}
function collect(trigger:string, playerId:string){
 const state=createSeededGameState({activeSeats:[1,2,3,4]});
 state.cards=[{instanceId:physical,definitionId:sourceId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',
   visibility:{scope:'owner_only',ownerPlayerId:'p1'}}];
 const loaded=loadAuthoringJson(archive(trigger));
 expect(loaded.report).toEqual([]);
 initializeAbilityRuntime(state,{cards:loaded.cards,characters:loaded.characters});
 // In-process semantic probe, not a production session, payout, or official-result proof.
 const event={id:'fixture-battle-loss',type:trigger,playerId,battleResult:{winners:['p4'],loserIds:['p2','p3']}} as AbilityEvent;
 return collectTriggeredAbilities(state,event);
}
it('existing controller-loss trigger cannot observe the selected opponent’s loss',()=>{
 expect(collect('after_controller_loses_battle','p2')).toEqual([]);
});
it('all-defeat event plus existing combat-loss filter cannot tell two distinct opponents apart',()=>{
 expect(collect('on_any_player_defeated_or_eliminated','p2')).toHaveLength(1);
 expect(collect('on_any_player_defeated_or_eliminated','p3')).toHaveLength(1);
 expect(collect('on_any_player_defeated_or_eliminated','p4')).toEqual([]);
});
it('the accepted combat outcome condition cannot reference an earlier target selection',()=>{
 const loaded=loadAuthoringJson(archive('on_any_player_defeated_or_eliminated',true));
 expect(loaded.report).toEqual(expect.arrayContaining([
   expect.objectContaining({reason:'Event combat outcome condition must contain only type'}),
 ]));
});
