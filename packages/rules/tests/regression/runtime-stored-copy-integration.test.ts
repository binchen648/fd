import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {createMatchSession} from '../../src/match-session';
import {loadAuthoringJson} from '../../src/ability/loader';
import {initializeAbilityRuntime,advanceAbilityPhase,resolveEffect,resolveTargetCandidates} from '../../src/ability/interpreter';
import {restoreTrustedAuthoringFixtureSession} from '../trusted-authoring-fixture';

const archive=JSON.parse(readFileSync('packages/rules/tests/fixtures/b-tristan-2551e8f2.json','utf8'));
const sourceDef='servant.tristan.skill.sc-tristan-1',abilityId='sc-tristan-1.lament';
function setup(failingTail=false){
 const session=createMatchSession({seed:20260907}),s=session.state,pack=s.abilityRuntime!.pack;
 const input=structuredClone(archive);if(failingTail)input.cards.find((c:any)=>c.id===sourceDef).abilities.find((a:any)=>a.id===abilityId).effects.push({type:'pay_mana',amount:999});
 const loaded=loadAuthoringJson(input);expect(loaded.report).toEqual([]);
 const targets=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.close-targets',name:'disclosed consumer targets',class:'Archer',cards:[4,7].map(power=>({id:`fixture.close-${power}`,name:'consumer target',cardType:'servant_attack',cardFace:{cost:0,basePower:power,attributes:['力量']},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities:[]}))});expect(targets.report).toEqual([]);
 s.cards=[];s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'shinto':'miyama_town';p.mana=10;p.vp=10;}
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards,...targets.cards}});
 const add=(id:string,controller:string,power=4,definitionId=`fixture.close-${power}`,zone='attack_area')=>{
  s.cards.push({instanceId:id,definitionId,ownerPlayerId:controller,controllerPlayerId:controller,zone,visibility:{scope:'public'}});
  s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
 };
 add('source','p1',7,sourceDef);add('own','p1');add('opponent','p2');
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=1;
 return {session,add};
}
const use={type:'activate_ability',cardInstanceId:'source',abilityId} as const;
const matched=(s:ReturnType<typeof setup>['session'])=>{
 const target=s.state.abilityRuntime!.pack.cards[sourceDef]!.abilities.find(a=>a.id===abilityId)!.targets.find(t=>t.id==='matched')!;
 return resolveTargetCandidates(s.state,'p1','source',target);
};

describe('full stored-copy inputs: approved close dependency',()=>{
 it('accepts the complete frozen Tristan archive without dropping its other skills',()=>{
  const loaded=loadAuthoringJson(archive);expect(loaded.report).toEqual([]);expect(Object.keys(loaded.cards)).toHaveLength(3);
 });
 it.each(['unknown-selector','missing-target'])('rejects %s on the newly accepted close contract',variant=>{
  const input=structuredClone(archive),a=input.cards.find((c:any)=>c.id===sourceDef).abilities.find((a:any)=>a.id===abilityId);
  if(variant==='unknown-selector')a.targets.find((t:any)=>t.id==='matched').selector='unimplemented_selector';else a.effects[0].target='not_declared';
  expect(loadAuthoringJson(input).report.some(r=>r.abilityId===abilityId&&r.reason.includes('Close'))).toBe(true);
 });
 it('automatically closes every matching attack through the original native phase action, with no subset window',()=>{
  const {session}=setup(),before=session.getState();expect(matched(session)).toEqual(['own','opponent']);expect(session.getState()).toEqual(before);
  const result=session.dispatchPlayerAction('p1',use);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
  for(const id of ['own','opponent'])expect(session.state.abilityRuntime!.cardState[id]).toMatchObject({active:false,faceDown:true});
  expect(session.state.abilityRuntime!.cardState.source!.active).toBe(true);
  const after=session.getState();expect(session.dispatchPlayerAction('p1',use).ok).toBe(false);expect(session.getState()).toEqual(after);
 });
 it('compares basic power, not current bonuses, and retains source and residual cards as comparison partners',()=>{
  const {session,add}=setup();session.state.abilityRuntime!.cardState.opponent!.active=false;add('same-as-source','p2',7);
  (session.state.abilityRuntime!.cardState.own as any).residual=true;add('residual-partner','p2');
  session.state.abilityRuntime!.ongoingEffects.push({id:'current-only',sourceCardId:'source',abilityId,controllerId:'p1',starts:'immediate',duration:'this_round',startRound:1,expiresAtRound:2,cleanup:'',sourceMustRemainActive:false,publicZones:[],ruleModifiers:[{sourceCardId:'source',controllerId:'p1',definition:{rule:'card.currentPower',operation:'add',value:20,scope:{object:'source_card'}}}]});
  (session.state.cards.find(c=>c.instanceId==='residual-partner') as any).powerModifiers=[{kind:'add',value:100}];
  expect(matched(session)).toEqual(['same-as-source','residual-partner']);
 });
 it('excludes outside, hidden and inactive attacks without disclosing or closing them',()=>{
  const {session,add}=setup();add('outside','p3');add('hidden','p2');session.state.abilityRuntime!.cardState.hidden!.faceDown=true;add('inactive','p2');session.state.abilityRuntime!.cardState.inactive!.active=false;
  expect(matched(session)).toEqual(['own','opponent']);{const result=session.dispatchPlayerAction('p1',use);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);}
  expect(session.state.abilityRuntime!.cardState.outside!.active).toBe(true);expect(session.state.abilityRuntime!.cardState.hidden!.faceDown).toBe(true);
 });
 it('records qualified targets separately from actually closed targets under opponent protection',()=>{
  const {session}=setup(),s=session.state;
  s.abilityRuntime!.ongoingEffects.push({id:'protection',sourceCardId:'opponent',abilityId:'fixture',controllerId:'p2',starts:'immediate',duration:'this_round',startRound:1,expiresAtRound:2,cleanup:'',sourceMustRemainActive:false,publicZones:[],ruleModifiers:[{sourceCardId:'opponent',controllerId:'p2',definition:{rule:'opponent_ability_effects',operation:'ignore',scope:{subject:'controller'}}}]});
  const ctx={controllerId:'p1',sourceCardId:'source',abilityId,variables:{} as Record<string,number>,selections:{matched:['own','opponent']},bindings:{} as any};
  resolveEffect(s,ctx,{type:'close_cards',target:'matched',resultVar:'qualifiedCount',bind:'closed'});
  expect(ctx.variables.qualifiedCount).toBe(2);expect(ctx.bindings.closed.affectedCount).toBe(1);
  expect(s.abilityRuntime!.cardState.own!.active).toBe(false);expect(s.abilityRuntime!.cardState.opponent!.active).toBe(true);
 });
 it('clears activation-local values when a matching attack closes', () => {
  const {session}=setup(),s=session.state;
  s.abilityRuntime!.cardState.own!.values={memory:9};
  expect(session.dispatchPlayerAction('p1',use).ok).toBe(true);
  expect(s.abilityRuntime!.cardState.own!.values).toBeUndefined();
 });
 it('executes the original zero-qualified branch only after closure and discards the actual top three',()=>{
  const {session,add}=setup();session.state.cards=session.state.cards.filter(c=>!['own','opponent'].includes(c.instanceId));
  for(const id of ['top1','top2','top3']){add(id,'p1',4,'fixture.close-4','deck');session.state.abilityRuntime!.cardState[id]!.active=false;}
  const result=session.dispatchPlayerAction('p1',use);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  for(const id of ['top1','top2','top3'])expect(session.state.cards.find(c=>c.instanceId===id)!.zone).toBe('discard');
  expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
 });
 it('returns a closed skill to its owner skill zone and leaves it face up',()=>{
  const {session,add}=setup();add('other-skill','p2',7,sourceDef);
  const ctx={controllerId:'p1',sourceCardId:'source',abilityId,variables:{},selections:{matched:['other-skill']}};
  resolveEffect(session.state,ctx,{type:'close_cards',target:'matched'});
  expect(session.state.cards.find(c=>c.instanceId==='other-skill')).toMatchObject({zone:'skill',ownerPlayerId:'p2',controllerPlayerId:'p2'});
  expect(session.state.abilityRuntime!.cardState['other-skill']).toMatchObject({active:false,faceDown:false});
 });
 it('rolls back all closures, values, usage and events when the same native command fails later',()=>{
  const {session}=setup(true);session.state.abilityRuntime!.cardState.own!.values={memory:9};const before=session.getState();
  expect(session.dispatchPlayerAction('p1',use).ok).toBe(false);expect(session.getState()).toEqual(before);
 });
 it('restores the controlled complete-archive consumer fixture without changing the canonical archive',()=>{
  const {session}=setup(),canonical=structuredClone(session.state.abilityRuntime!.pack.cards[sourceDef]);
  const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());{const result=restored.dispatchPlayerAction('p1',use);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);}
  expect(restored.state.abilityRuntime!.pack.cards[sourceDef]).toEqual(canonical);
 });
});

it('rejects using the automatic close selector to move cards', () => {
  const input = structuredClone(archive);
  const ability = input.cards.find((card: { id: string }) => card.id === sourceDef)
    .abilities.find((candidate: { id: string }) => candidate.id === abilityId);
  ability.effects[0] = { type: 'move_card', target: 'matched', to: { zone: 'discard' } };
  expect(loadAuthoringJson(input).report).toContainEqual(expect.objectContaining({
    abilityId, reason: 'Automatic close targets may only be used by close_cards',
  }));
});
