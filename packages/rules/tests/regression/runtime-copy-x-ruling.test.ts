import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {createMatchSession, type MatchSession} from '../../src/match-session';
import {loadAuthoringJson} from '../../src/ability/loader';
import {initializeAbilityRuntime,calculateCardPower,evaluateFormula,advanceAbilityPhase,playAbilityCardBatch} from '../../src/ability/interpreter';
import {restoreTrustedAuthoringFixtureSession} from '../trusted-authoring-fixture';
import {projectCurrentPlayerPowers,deriveBattleParticipantsFromState} from '../../src/core/combat-resolver';

const archive=JSON.parse(readFileSync('packages/rules/tests/fixtures/b-tristan-2551e8f2.json','utf8'));
const originalId='servant.tristan.skill.sc-tristan-2';
const common={conditions:[],targets:[],cost:[],effects:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic'}};
const writer=(id:string,kind:string,activation:any,value:number)=>({...common,id,kind,printedClause:'disclosed consumer writer',activation,effects:[{type:'store_card_value',id:'memory',value}]});
// Real frozen Tristan definitions; host and optional formula probes are explicit test fixtures, not admitted roles.
function setup(probe?:any, fullDispatch=false){
 let session=createMatchSession({seed:20260907,startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants}),s=session.state,canonical=s.abilityRuntime!.pack;
 const loaded=loadAuthoringJson(archive);expect(loaded.report).toEqual([]);
 const printedProbe = probe?.cardFace.basePower;
 const requiresStoredProbe = probe && JSON.stringify(printedProbe).includes('card.storedValue');
 const loaderProbe = requiresStoredProbe ? {
  ...probe,
  cardFace: { ...probe.cardFace, basePower: archive.cards.find((c:any)=>c.id===originalId).cardFace.basePower },
  abilities: [archive.cards.find((c:any)=>c.id===originalId).abilities[0], ...probe.abilities.slice(1)],
 } : probe;
 const fixtures=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.copy-x',name:'disclosed copy host',class:'Archer',cards:[
  {id:'fixture.copy-host',name:'fixture host',cardType:'servant_skill',cardFace:{cost:0,basePower:0,attributes:[]},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities:[{...common,id:'copy',kind:'phase_action',printedClause:'consumer copy',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},targets:[{id:'original',type:'card_instance',scope:{zone:'attack_area',owner:'controller',controller:'any'},constraints:[{type:'is_attack'},{type:'played_this_round'},{type:'not_source_card'}],count:{min:1,max:1}}],effects:[{type:'copy_temporary_attack',target:'original'}]}]},
  {id:'fixture.material',name:'consumer discard',cardType:'basic_attack',cardFace:{cost:0,basePower:1,attributes:['迅捷']},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities:[]},...(loaderProbe?[loaderProbe]:[])
 ]});expect(fixtures.report).toEqual([]);
 s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.locationId=p.id==='p1'?'shinto':'miyama_town';p.mana=20;}
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...canonical,cards:{...canonical.cards,...loaded.cards,...fixtures.cards}});
 s.round.activePhase='action';s.round.prioritySeat=1;
 s.cards.push({instanceId:'host',definitionId:'fixture.copy-host',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'field',visibility:{scope:'public'}},{instanceId:'original',definitionId:probe?.id??originalId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 s.abilityRuntime!.cardState.host={active:true,faceDown:false,playedRound:1};
 for(let i=0;i<3;i++)s.cards.push({instanceId:'discard-'+i,definitionId:'fixture.material',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'discard',visibility:{scope:'public'}});
 session=restoreTrustedAuthoringFixtureSession(session.serializeSession());
 if(fullDispatch)session.state.players.find(p=>p.id==='p2')!.locationId='shinto';
 expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
 // The native paid batch consumer initializes the original. Its initial
 // MatchSession return-view throws before the pending value is written (open
 // independent defect). Do not claim that full original dispatch is covered.
 if(fullDispatch){
  const r=session.dispatchPlayerAction('p1',{type:'play_card',cardInstanceId:'original',faceDown:false});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  expect(r.view.players.find(p=>p.id==='p1')!.totalPower).toBeUndefined();
  expect(projectCurrentPlayerPowers(session.state,['p2']).p2).toBe(0);
  const waiting=session.getState();expect(session.getPlayerView('p1').pendingDecision!.candidates).toEqual(expect.arrayContaining(['discard-0','discard-1','discard-2']));expect(session.getState()).toEqual(waiting);
  expect(()=>deriveBattleParticipantsFromState(session.state,'shinto')).toThrow('Stored card value is unavailable');
  const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());expect(restored.getPlayerView('p2').players.find(p=>p.id==='p1')!.totalPower).toBeUndefined();
  session=restored;
 }else playAbilityCardBatch(session.state,'p1',[{cardInstanceId:'original',faceDown:false}]);
 if(!probe || requiresStoredProbe){
  const d=session.state.abilityRuntime!.pendingDecision!;
  if(fullDispatch){const before=session.getState();expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['host']}).ok).toBe(false);expect(session.getState()).toEqual(before);}
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['discard-0','discard-1','discard-2']}).ok).toBe(true);
  if(fullDispatch){const done=session.getState();expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['discard-0']}).ok).toBe(false);expect(session.getState()).toEqual(done);}
 }
 if (requiresStoredProbe) {
  // Reader-only formula variants are installed after the admitted native initializer settles.
  session.state.abilityRuntime!.pack.cards[probe.id]!.cardFace.basePower = printedProbe;
 }
 return session;
}
function copy(session:MatchSession){
 const r=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'host',abilityId:'copy'});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 const d=session.getPlayerView('p1').pendingDecision!;expect(d.candidates).toContain('original');
 const result=session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['original']});expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 return session.state.cards.find(c=>c.generatedBy==='host')!.instanceId;
}
function probe(basePower:any,abilities:any[]=[]){return {id:'fixture.power-probe',name:'disclosed power formula probe',cardType:'servant_attack',cardFace:{cost:0,basePower,attributes:['魔术']},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities};}

describe('user copy X ruling 2026-11-18',()=>{
 it('returns a full native paid original play and pending choice without guessing uninitialized total power',()=>{
  const session=setup(undefined,true);expect(calculateCardPower(session.state,'original').value).toBe(5);
  expect(session.getPlayerView('p2').players.find(p=>p.id==='p1')!.totalPower).toBe(5);
  expect(session.state.players.find(p=>p.id==='p1')!.mana).toBe(18);
  const id=copy(session);expect(calculateCardPower(session.state,id).value).toBe(0);
 });
 it.each(['divide-zero','unknown-variable','nonfinite','overflow-nan','ast-budget'])('does not hide %s beside a missing stored value in a copied formula',kind=>{
  const session=setup(probe({formulaRef:'card.storedValue',id:'memory'},[
   writer('initialize','forced_trigger',{trigger:'on_card_played',requiresSourceState:'active'},5)
  ]));
  const id=copy(session);
  // Independent malformed runtime AST, after otherwise valid copy admission.
  let invalid:any=kind==='divide-zero'?{op:'divide',args:[1,0]}:kind==='unknown-variable'?{var:'not_initialized'}:kind==='nonfinite'?Number.POSITIVE_INFINITY:kind==='overflow-nan'?{op:'multiply',args:[1e308,1e308,0]}:1;
  if(kind==='ast-budget')for(let i=0;i<130;i++)invalid={op:'const',value:invalid};
  session.state.abilityRuntime!.pack.cards['fixture.power-probe']!.cardFace.basePower={op:'add',args:[{formulaRef:'card.storedValue',id:'memory'},invalid]} as never;
  expect(()=>calculateCardPower(session.state,id)).toThrow(kind==='divide-zero'?'Divide by zero':kind==='unknown-variable'?'Missing or invalid variable':kind==='nonfinite'?'must be finite':kind==='overflow-nan'?'Nonfinite formula result':'budget exceeded');
 });
 it('does not invent a zero denominator when the denominator itself awaits initialization',()=>{
  const session=setup(probe({op:'divide',args:[1,{formulaRef:'card.storedValue',id:'memory'}]},[
   writer('initialize','forced_trigger',{trigger:'on_card_played',requiresSourceState:'active'},5)
  ])),id=copy(session);
  expect(calculateCardPower(session.state,id).value).toBe(0);
 });
 it('copies exact High Love after actually returning three cards, with no repeated return, play or inherited X',()=>{
  let session=setup();expect(calculateCardPower(session.state,'original').value).toBe(5);
  const before=session.getState(),id=copy(session);expect(calculateCardPower(session.state,id).value).toBe(0);
  expect(calculateCardPower(session.state,'original').value).toBe(5);expect(session.state.abilityRuntime!.cardState[id]!.values).toBeUndefined();
  expect(session.state.abilityRuntime!.attackPlayFacts).toEqual(before.abilityRuntime!.attackPlayFacts);
  expect(session.state.cards.filter(c=>c.zone==='deck').map(c=>c.instanceId)).toEqual(before.cards.filter(c=>c.zone==='deck').map(c=>c.instanceId));
  expect(session.state.players.find(p=>p.id==='p1')!.mana).toBe(before.players.find(p=>p.id==='p1')!.mana);
  const state=session.getState();for(const viewer of ['p1','p2','spectator'])expect(session.getPlayerView(viewer).cards.find(c=>c.instanceId===id)!.temporaryAttack!.basePower).toBe(0);expect(session.getState()).toEqual(state);
  session=restoreTrustedAuthoringFixtureSession(session.serializeSession());expect(calculateCardPower(session.state,id).value).toBe(0);
  expect(()=>evaluateFormula({formulaRef:'card.storedValue',id:'memory'},session.state,'p1',id)).toThrow();
  advanceAbilityPhase(session.state,'round_end');expect(session.state.cards.some(c=>c.instanceId===id)).toBe(false);
 });
 it.each([0,9])('defaults the whole printed power, not just X, then uses the copied instance value %s actually initialized',value=>{
  const ref={formulaRef:'card.storedValue',id:'memory'};
  const session=setup(probe({op:'add',args:[2,ref]},[
   writer('initialize','forced_trigger',{trigger:'on_card_played',requiresSourceState:'active'},5),
   writer('write','phase_action',{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},value)
  ]));expect(calculateCardPower(session.state,'original').value).toBe(7);
  const canonical=structuredClone(session.state.abilityRuntime!.pack),id=copy(session);expect(calculateCardPower(session.state,id).value).toBe(0);
  expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:id,abilityId:'write'}).ok).toBe(true);
  expect(calculateCardPower(session.state,id).value).toBe(2+value);expect(session.state.abilityRuntime!.pack).toEqual(canonical);
  const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());expect(calculateCardPower(restored.state,id).value).toBe(2+value);
 });
 it('retains live count formulas in the current controller context instead of zeroing all copied X',()=>{
  const session=setup(probe({op:'multiply',args:[5,{op:'count_cards',owner:'controller',zone:'discard',constraints:[{type:'has_card_id',cardId:'fixture.material'}]}]}));
  session.state.cards.push({instanceId:'other-discard',definitionId:'fixture.material',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'discard',visibility:{scope:'public'}});
  session.state.cards.find(c=>c.instanceId==='original')!.controllerPlayerId='p2';
  const id=copy(session);expect(calculateCardPower(session.state,id).value).toBe(15);expect(calculateCardPower(session.state,'original').value).toBe(5);
  expect(restoreTrustedAuthoringFixtureSession(session.serializeSession()).getPlayerView('p2').cards.find(c=>c.instanceId===id)!.temporaryAttack!.basePower).toBe(15);
 });
});
