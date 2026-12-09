import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {evaluateFormula,initializeAbilityRuntime,resolveTargetCandidates} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {applyBattleScoring,applyOccupiedLocationRewards} from '../packages/rules/src/core/scoring-resolver';
import {createMatchSession} from '../packages/rules/src/match-session';
import {isLocationResourceGainForbidden} from '../packages/rules/src/core/rule-overrides';

const print=JSON.parse(readFileSync(new URL('./andersen-story.print.json',import.meta.url),'utf8'));
const formula=(value:unknown)=>({op:'ceil',args:[{op:'divide',args:[value,5]}]});
const definition=(value:unknown)=>({schemaVersion:'fd-card-authoring-v1',id:'servant.andersen',cards:[{
 id:print.id,name:print.name,cardType:'servant_skill',cardFace:{cost:print.cost,attributes:print.attributes,basePower:{formula:formula(value)}},
 playTiming:{phase:'action',window:'controller_play_card_window'}, abilities:[],
}]});
it('original rounding reuses ceil/divide and reads live controller VP',()=>{
 const state=createSeededGameState({activeSeats:[1,2]});
 state.players[0]!.vp=11;
 for(const [vp,power] of [[0,0],[1,1],[5,1],[6,2],[10,2],[11,3]]) {
  expect(evaluateFormula(formula(vp),state,'p1','unplayed').value).toBe(power);
 }
 expect(loadAuthoringJson(definition(11)).report).toEqual([]);
 expect(loadAuthoringJson(definition({var:'controller.vp'})).report).toEqual([]);
 expect(evaluateFormula(formula({var:'controller.vp'}),state,'p1','unplayed',{'controller.vp':99}).value).toBe(3);
 state.players[0]!.vp=5;
 expect(evaluateFormula(formula({var:'controller.vp'}),state,'p1','unplayed').value).toBe(1);
 expect(loadAuthoringJson(definition({var:'arbitrary.snapshotField'})).report).toEqual(expect.arrayContaining([
  expect.objectContaining({reason:'Unbound server metric or variable: arbitrary.snapshotField'}),
 ]));
});
it('existing location VP prohibition neither distinguishes effect VP nor replaces native location and battle scoring',()=>{
 const s=createSeededGameState({activeSeats:[1,2]});
 initializeAbilityRuntime(s,{cards:{}});
 const p=s.players[0]!;
 const loc=s.map.locations.find(x=>x.id==='shinto')!;
 p.locationId=loc.id;
 loc.rewardHooks=['location_rewards'];
 loc.vpRewardRules={...loc.vpRewardRules,location:3};
 s.abilityRuntime!.ongoingEffects.push({
  id:'probe',sourceCardId:'probe',controllerId:p.id,abilityId:'probe',starts:'immediate',duration:'this_round',startRound:s.round.roundNumber,
  cleanup:'expire_after_duration',sourceMustRemainActive:false,publicZones:[],
  ruleModifiers:[{sourceCardId:'probe',controllerId:p.id,definition:{operation:'forbid',rule:'location.resource_gain',
   resources:['vp'],scope:{subject:'controller',locationId:loc.id}}}],
 });
 expect(isLocationResourceGainForbidden(s,p.id,'vp')).toBe(true); // existing effect-grant check consumes this true
 expect(applyOccupiedLocationRewards(s).nextState.players[0]!.vp).toBe(p.vp+3);
 s.battleResults=[{battlefieldId:loc.id,winnerPlayerIds:[p.id],vpReward:4} as (typeof s.battleResults)[number]];
 expect(applyBattleScoring(s).nextState.players[0]!.vp).toBe(p.vp+4);
});

it('a basic Special attribute and Luck identity are independent in the current selector',()=>{
 const s=createMatchSession({seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']}).state;
 s.cards=[
  {instanceId:'old-luck',definitionId:'basic.luck',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
  {instanceId:'remote-op',definitionId:'basic.preparation',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
  {instanceId:'dash',definitionId:'basic.surveil',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
 ];
 const target={id:'probe',type:'card_instance',scope:{zone:'hand',owner:'controller',controller:'self'},count:{min:0,max:3}};
 expect(resolveTargetCandidates(s,'p1','old-luck',{...target,constraints:[{type:'has_attribute',attribute:'特殊'}]}).sort()).toEqual(['dash','old-luck','remote-op']);
 expect(resolveTargetCandidates(s,'p1','old-luck',{...target,constraints:[{type:'has_card_id',cardId:'basic.luck'}]})).toEqual(['old-luck']);
});
