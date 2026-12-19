import { describe, expect, it } from 'vitest';
import {createMatchSession} from '../../src/match-session';
import {groupedAt} from '../../src/ability/moon-merge';
import {processAbilityEvent} from '../../src/ability/interpreter';
function setup(servant:string,phase:'action'|'battle'='action'){
 const sess=createMatchSession({seed:20260907,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:[servant,'servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=sess.state,r=s.abilityRuntime!;
 delete r.pendingDecision;r.responseWindows=[];r.hostRequests=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:2,activePhase:phase,prioritySeat:1};
 Object.assign(s,{modeState:{...((s as unknown as {modeState:object}).modeState),moonMerge:{round:2,other:'miyama_town',source:'fixture'}}});
 s.players.forEach((p,i)=>{p.locationId=i===0||i===2?'miyama_town':i===1?'moon_holy_grail':'shinto';p.mana=10;});
 const put=(id:string,owner='p1')=>{const c=s.cards.find(c=>c.definitionId===id&&c.controllerPlayerId===owner)!;
 Object.assign(c,{zone:'attack_area',visibility:{scope:'public'}});r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:2,revealedByFaceUpPlay:true};return c.instanceId;};
 return {sess,s,put};
}
describe('formal servant target and merged field regressions',()=>{
 it('tracks opponents in both halves of the merged battlefield',()=>{
  const {sess,s,put}=setup('servant.hassanhf');
  const cardInstanceId=put('servant.hassanhf.skill.sc-hassanhf-1');
  expect(groupedAt(s,'miyama_town','moon_holy_grail')).toBe(true);
  expect(sess.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId,abilityId:'sc-hassanhf-1.track'}).ok).toBe(true);
  expect(Object.keys(s.abilityRuntime!.abilityUsage).filter(key=>key.includes('hassan:tracking')).map(k=>JSON.parse(k)[3])).toEqual(['p2','p3']);
 });
 it('drains entrants to either half of the merged battlefield',()=>{
  const {s,put}=setup('servant.ozymandias');
  put('servant.ozymandias.skill.sc-ozymandias-2');
  for(const id of ['p2','p3']){
   const locationId=s.players.find(p=>p.id===id)!.locationId!;
   processAbilityEvent(s,{type:'after_controller_enters_location',id:'test-entry-'+id,playerId:id,locationId,locationChanged:true});
  }
  expect(s.players.slice(1,3).map(p=>p.mana)).toEqual([8,8]);
 });
 it('rewards players on both halves on the source controller losing battle',()=>{
  const {sess,s,put}=setup('servant.ozymandias','battle');
  const source=put('servant.ozymandias.skill.sc-ozymandias-2');
  const attack=s.cards.find(c=>c.controllerPlayerId==='p3'&&c.zone==='deck')!;
  attack.definitionId='basic.strength.5';
  attack.zone='attack_area';attack.visibility={scope:'public'};
  s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:2,permanentPowerBonus:10};
  for(const p of s.players)p.mana=4;
  (sess as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(s.abilityRuntime!.events.filter(e=>e.sourceCardId===source&&e.type==='same_location_mana_granted_before_close')
    .map(e=>[e.playerId,e.delta])).toEqual([['p1',3],['p2',3],['p3',3]]);
  expect(s.abilityRuntime!.cardState[source]?.active).toBe(false);
 });
 it('uses the formal Luck identity when resolving Blasphemy',()=>{
  const {sess,s,put}=setup('servant.nobunaga','battle');
  const cardInstanceId=put('servant.nobunaga.skill.sc-nobunaga-1');
  const luck=put('basic.luck','p3');
  const nonLuck=put('basic.preparation','p1');
  expect(sess.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId,abilityId:'servant.nobunaga.skill.sc-nobunaga-1.blasphemy'}).ok).toBe(true);
  expect(s.abilityRuntime!.cardState[luck]?.active).toBe(false);
  expect(s.abilityRuntime!.cardState[nonLuck]?.active).toBe(true);
  expect(s.abilityRuntime!.effectDefeats?.flatMap(f=>f.targetPlayerIds)).toContain('p3');
 });
});
