import {describe,it,expect} from 'vitest';
import {createMatchSession} from '../../src/match-session';
import {loadAuthoringJson} from '../../src/ability/loader';
import {initializeAbilityRuntime,advanceAbilityPhase,calculateCardPower} from '../../src/ability/interpreter';
import {restoreTrustedAuthoringFixtureSession} from '../trusted-authoring-fixture';

// Explicit consumer fixture, not an executable Anastasia card or production registration.
const source='fixture.special-zero-source',abilityId='fixture.special-zero';
const common={conditions:[],targets:[],cost:[],effects:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic'}};
const window={phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'};
const zero={...common,id:abilityId,kind:'phase_action',printedClause:'consumer probe: engaged opponents Special attacks set zero',activation:window,
 ruleModifiers:[{id:'special-zero',operation:'set',rule:'attack.currentPower',value:0,scope:{subject:'engaged_opponents_same_battlefield',object:'attack_card',constraints:[{type:'has_attribute',attribute:'特殊'},{type:'in_zone',zone:'attack_area'},{type:'card_active'}]},lifecycle:{duration:'this_round'}}],lifecycle:{duration:'this_round'}};
function setup(thirdSource=false){
 const session=createMatchSession({seed:20260907}),s=session.state,canonical=s.abilityRuntime!.pack;
 const boost={...common,id:'fixture.self-boost',kind:'phase_action',printedClause:'consumer probe: own current power +2',activation:window,effects:[{type:'create_modifier',modifier:{type:'power_bonus',operation:'add',amount:2,duration:'this_round',scope:{subject:'source_card'}}}]};
 const exception={...zero,id:'fixture.self-exception',ruleModifiers:[{id:'own-exception',operation:'add',rule:'card.currentPower',value:2,scope:{object:'source_card'},priority:{tier:'explicit_exception'}}]};
 const card=(id:string,attributes:string[],abilities:any[]=[],power=4)=>({id,name:id,cardType:'servant_attack',cardFace:{cost:0,basePower:power,attributes},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities});
 const loaded=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.anastasia-composition',name:'disclosed consumer composition',class:'Caster',cards:[
  {...card(source,['魔术','宝具'],[zero,{...zero,id:'fixture.seven',ruleModifiers:[{...zero.ruleModifiers[0],id:'special-seven',value:7}]},{...common,id:'fixture.close',kind:'phase_action',printedClause:'consumer fixture close',activation:window,effects:[{type:'close_source_card'}]}],7),cardType:'servant_skill'},
  card('fixture.special',['特殊'],[boost,exception]),card('fixture.special-np',['特殊','宝具']),card('fixture.magic',['魔术'])
 ]});expect(loaded.report).toEqual([]);
 s.cards=[];s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.locationId=['p1','p2',...(thirdSource?['p3']:[])].includes(p.id)?'shinto':'miyama_town';p.mana=10;p.vp=0;}
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...canonical,cards:{...canonical.cards,...loaded.cards}});
 for(const [id,def,controller] of [['source',source,'p1'],['own','fixture.special','p1'],['special','fixture.special','p2'],['np','fixture.special-np','p2'],['magic','fixture.magic','p2'],['outside','fixture.special','p3']]){
  s.cards.push({instanceId:id!,definitionId:def!,ownerPlayerId:controller!,controllerPlayerId:controller!,zone:'attack_area',visibility:{scope:'public'}});s.abilityRuntime!.cardState[id!]={active:true,faceDown:false,playedRound:1};
 }
 if(thirdSource){s.cards.push({instanceId:'third-source',definitionId:source,ownerPlayerId:'p3',controllerPlayerId:'p3',zone:'attack_area',visibility:{scope:'public'}});s.abilityRuntime!.cardState['third-source']={active:true,faceDown:false,playedRound:1};}
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=1;return session;
}
const value=(s:ReturnType<typeof setup>,id:string)=>calculateCardPower(s.state,id).value;
const declare=(s:ReturnType<typeof setup>)=>s.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'source',abilityId});

describe('A-WP-05 existing generic composition review',()=>{
 it('uses a declared generic modifier with Special constraints, without modifying the Magic-only classifier',()=>{
  const s=setup();expect(value(s,'special')).toBe(4);const before=s.getState();value(s,'np');expect(s.getState()).toEqual(before);
  const r=declare(s);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  expect(value(s,'special')).toBe(0);expect(value(s,'np')).toBe(0);expect(value(s,'magic')).toBe(4);expect(value(s,'own')).toBe(4);expect(value(s,'outside')).toBe(4);
 });
 it.each(['close','expiry'])('ends the source-bound effect on %s',kind=>{
  const s=setup();expect(declare(s).ok).toBe(true);expect(value(s,'special')).toBe(0);
  if(kind==='close')expect(s.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'source',abilityId:'fixture.close'}).ok).toBe(true);else advanceAbilityPhase(s.state,'round_start',2);
  expect(value(s,'special')).toBe(4);
 });
 it('restores declared effects and does not refresh per-round use when reentering the phase',()=>{
  const s=setup();expect(declare(s).ok).toBe(true);const restored=restoreTrustedAuthoringFixtureSession(s.serializeSession());expect(value(restored,'special')).toBe(0);
  advanceAbilityPhase(restored.state,'action');advanceAbilityPhase(restored.state,'battle');restored.state.round.prioritySeat=1;
  const before=restored.getState();expect(declare(restored).ok).toBe(false);expect(restored.getState()).toEqual(before);expect(value(restored,'special')).toBe(0);
 });
 it('applies an opponents zero after later-declared own current additions, in the real battle consumer',()=>{
  const s=setup();expect(declare(s).ok).toBe(true);expect(s.passPriority('p1').ok).toBe(true);
  const r=s.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:'special',abilityId:'fixture.self-boost'});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  expect(value(s,'special')).toBe(0);
  for(let i=0;i<12&&s.state.round.activePhase==='battle';i++)expect(s.passPriority(s.projectToClientState().priorityPlayerId).ok).toBe(true);
  const battle=s.battleHistory.find(b=>b.battlefieldId==='shinto')!;expect(battle).toBeDefined();
  expect(battle.participantBreakdowns!.find(p=>p.playerId==='p2')!.basePower).toBe(4);
 });
 it.each([[1,7],[3,0]])('reads opponent order from a snapshot with starting seat %s rather than installation time', (startingSeat, expected)=>{
  const s=setup(true);
  expect(declare(s).ok).toBe(true);expect(s.passPriority('p1').ok).toBe(true);expect(s.passPriority('p2').ok).toBe(true);
  const r=s.dispatchPlayerAction('p3',{type:'activate_ability',cardInstanceId:'third-source',abilityId:'fixture.seven'});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  // Reader/restore fixture for both round-order snapshots; this does not claim a command can change the starter mid-round.
  s.state.round.startingSeat=startingSeat;
  const before=s.getState();expect(value(s,'special')).toBe(expected);expect(s.getState()).toEqual(before);
  const restored=restoreTrustedAuthoringFixtureSession(s.serializeSession());expect(value(restored,'special')).toBe(expected);
 });
 it('retains explicit exception priority above ordinary own/opponent order',()=>{
  const s=setup();expect(declare(s).ok).toBe(true);expect(s.passPriority('p1').ok).toBe(true);
  expect(s.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:'special',abilityId:'fixture.self-exception'}).ok).toBe(true);
  expect(value(s,'special')).toBe(2);
 });
 it('keeps the existing order for two declarations by the same opponent',()=>{
  const s=setup();expect(declare(s).ok).toBe(true);
  expect(s.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'source',abilityId:'fixture.seven'}).ok).toBe(true);
  expect(value(s,'special')).toBe(7);
 });
});
