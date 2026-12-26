import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { loadAuthoringJson } from '../../src/ability/loader';
import { initializeAbilityRuntime, resolveEffect, advanceAbilityPhase, playAbilityCardBatch } from '../../src/ability/interpreter';
import { restoreTrustedAuthoringFixtureSession } from '../trusted-authoring-fixture';
import type { EffectContext } from '../../src/ability/types';

const reveal={type:'set_zone_visibility',zone:'hand',owner:'controller',visibility:'public'};
const ability=(id:string,effects:unknown[])=>({id,sourceEligibility:{kind:'native_skill_or_active'},kind:'passive',printedClause:'test-only inactive phase host',activation:{phase:'advance',opens:'controller_action_window'},conditions:[],targets:[],effects,cost:[],creates:[],ruleModifiers:[],lifecycle:{duration:'this_round',cleanup:'expire_after_duration'},responseWindow:{},limit:{type:'per_round',uses:1,scope:'this_card'},visibility:{},execution:{mode:'automatic'}});
function raw(){return {schemaVersion:'fd-card-authoring-v1',id:'fixture.hand',name:'hand fixture',class:'Saber',cards:[{id:'fixture.hand-host',name:'hand host',cardType:'servant_skill',owner:{type:'servant',id:referenceSevenServants[0]!},cardFace:{cost:0,basePower:0,attributes:[]},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities:[ability('reveal',[reveal]),ability('fail',[reveal,{type:'pay_mana',amount:99}]),ability('draw',[{type:'draw_cards',count:1}]),ability('close',[{type:'close_source_card'}])]}]};}
function setup(endWindow=false,copy=false){
 const session=createMatchSession({seed:20260907,startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants}),s=session.state,canonical=s.abilityRuntime!.pack,pack=raw();
 if(endWindow)pack.cards[0]!.abilities.push({...ability('end-forced',[{type:'adjust_victory_points',amount:1}]),sourceEligibility:undefined,kind:'forced_trigger',activation:{trigger:'round_end',requiresSourceState:'active'}} as never);
 if(endWindow)pack.cards[0]!.abilities.push({...ability('end-choice',[{type:'adjust_mana',amount:1}]),sourceEligibility:undefined,kind:'optional_trigger',activation:{trigger:'round_end',requiresSourceState:'active'},responseWindow:{opens:'round_end',order:'turn_order',passBehavior:'decline_this_window'}} as never);
 if(copy)pack.cards[0]!.abilities.push({...ability('copy',[{type:'copy_temporary_attack',target:'attack'}]),targets:[{id:'attack',type:'card_instance',scope:{zone:'attack_area',owner:'controller',controller:'self'},constraints:[{type:'is_attack'},{type:'played_this_round'},{type:'not_source_card'}],count:{min:1,max:1}}]} as never);
 if(copy)pack.cards.push({...pack.cards[0]!,id:'fixture.hand-attack',cardType:'servant_attack',cardFace:{cost:0,basePower:4,attributes:['力量']},abilities:pack.cards[0]!.abilities.map(a=>({...a,sourceEligibility:undefined}))} as never);
 const loaded=loadAuthoringJson(pack);expect(loaded.report).toEqual([]);
 const servantId=referenceSevenServants[0]!;
 const hostDef={...loaded.cards['fixture.hand-host']!,initialZone:'skill' as const,ownerId:servantId};
 const servant=canonical.characters?.[servantId];
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...canonical,cards:{...canonical.cards,...loaded.cards,'fixture.hand-host':hostDef},characters:{...canonical.characters,[servantId]:{...(servant ?? {id:servantId,name:'Fixture Servant',class:'Saber',kind:'servant' as const,publicInformation:{}}),cardIds:[...(servant?.cardIds ?? []),'fixture.hand-host']}}});
 s.players[0]!.servantCardId=servantId;
 s.round.activePhase='advance';s.round.prioritySeat=1;
 for(const c of s.cards)if(c.controllerPlayerId==='p1'&&c.zone==='hand')c.zone='deck';
 const face='basic.strength.3';expect(s.abilityRuntime!.pack.cards[face]).toBeDefined();
 s.cards.push({instanceId:'p1-fixture.hand-host',definitionId:'fixture.hand-host',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState['p1-fixture.hand-host']={active:false,faceDown:false,playedRound:1};
 for(const id of ['visible-hand-0','visible-hand-1'])s.cards.push({instanceId:id,definitionId:face,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 s.cards.unshift({instanceId:'future-hand',definitionId:face,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'deck',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 return session;
}
const activate=(s:ReturnType<typeof setup>,abilityId='reveal',cardInstanceId='p1-fixture.hand-host')=>s.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId,abilityId});
const ctx={controllerId:'p1',sourceCardId:'p1-fixture.hand-host',abilityId:'reveal',selections:{},variables:{}} as EffectContext;
const publicHand=(s:ReturnType<typeof setup>,viewer='p2')=>s.getPlayerView(viewer).cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.definitionId).map(c=>c.instanceId);

describe('HAND-001 live current-round hand visibility',()=>{
 it('admits the frozen inactive passive/phase shape and reveals current hand to players and observer',()=>{
  const session=setup();expect(publicHand(session)).toEqual([]);expect(activate(session).ok).toBe(true);
  for(const viewer of ['p1','p2','observer'])expect(publicHand(session,viewer)).toEqual(expect.arrayContaining(['visible-hand-0','visible-hand-1']));
  expect(session.getPlayerView('p2').cards.find(c=>c.instanceId==='visible-hand-0')).toMatchObject({publiclyVisible:true});
  expect(session.getPlayerView('p2').cards.some(c=>c.instanceId==='p1-fixture.hand-host')).toBe(true);
  expect(session.state.cards.find(c=>c.instanceId==='visible-hand-0')!.visibility.scope).toBe('owner_only');
 });
 it('reveals later native draws without changing physical visibility or other players private hands/decks',()=>{
  const session=setup();expect(activate(session).ok).toBe(true);expect(activate(session,'draw').ok).toBe(true);
  expect(publicHand(session)).toContain('future-hand');expect(session.state.cards.find(c=>c.instanceId==='future-hand')!.visibility.scope).toBe('owner_only');
  expect(session.getPlayerView('observer').cards.filter(c=>c.zone==='hand'&&c.ownerPlayerId!=='p1')).toEqual([]);
  expect(session.getPlayerView('p2').cards.some(c=>c.ownerPlayerId==='p1'&&c.zone==='deck')).toBe(false);
 });
 it('uses destination visibility when a revealed instance leaves hand, and resumes live coverage if returned',()=>{
  const session=setup();expect(activate(session).ok).toBe(true);
  const selection={...ctx,selections:{card:['visible-hand-0']}};
  resolveEffect(session.state,selection,{type:'move_card',target:'card',to:{zone:'attack_area'}});
  session.state.abilityRuntime!.cardState['visible-hand-0']={active:true,faceDown:true,playedRound:1};
  expect(session.getPlayerView('p2').cards.some(card=>card.instanceId==='visible-hand-0')).toBe(false);
  resolveEffect(session.state,selection,{type:'move_card',target:'card',to:{zone:'hand'}});
  expect(session.getPlayerView('p2').cards.find(card=>card.instanceId==='visible-hand-0'))
   .toMatchObject({definitionId:'basic.strength.3',publiclyVisible:true});
  expect(session.getPlayerView('p2').cards.find(card=>card.instanceId==='visible-hand-0')?.faceDown).toBeUndefined();
 });
 it('retains the activated round effect after source close and restores it without query mutations',()=>{
  const session=setup();expect(activate(session).ok).toBe(true);expect(activate(session,'close').ok).toBe(true);
  const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession()),before=restored.getState();
  expect(publicHand(restored)).toContain('visible-hand-0');expect(publicHand(restored,'observer')).toContain('visible-hand-1');expect(restored.getState()).toEqual(before);
 });
 it('expires after actual round-end settlement and never moves an active source as visibility cleanup',()=>{
  const session=setup();
  session.state.cards.find(c=>c.instanceId==='p1-fixture.hand-host')!.zone='field';
  session.state.cards.find(c=>c.instanceId==='p1-fixture.hand-host')!.visibility={scope:'public'};
  session.state.abilityRuntime!.cardState['p1-fixture.hand-host']!.active=true;
  expect(activate(session).ok).toBe(true);
  expect(session.state.abilityRuntime!.ongoingEffects.filter(effect=>effect.sourceCardId==='p1-fixture.hand-host'))
   .toEqual([expect.objectContaining({publicZones:['hand'],cleanup:''})]);
  advanceAbilityPhase(session.state,'round_end');expect(publicHand(session)).toEqual([]);
  advanceAbilityPhase(session.state,'round_start',2);expect(publicHand(session)).toEqual([]);expect(session.state.cards.find(c=>c.instanceId==='p1-fixture.hand-host')!.zone).toBe('field');
  expect(session.state.abilityRuntime!.cardState['p1-fixture.hand-host']!.active).toBe(true);
 });
 it('keeps public hands until a real round-end response finishes, including restored pending choices',()=>{
  const session=setup(true);expect(activate(session).ok).toBe(true);
  session.state.cards.find(c=>c.instanceId==='p1-fixture.hand-host')!.zone='field';session.state.abilityRuntime!.cardState['p1-fixture.hand-host']!.active=true;
  advanceAbilityPhase(session.state,'round_end');expect(session.getPlayerView('p1').responseWindow).toBeDefined();expect(publicHand(session)).toContain('visible-hand-0');
  const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession()),w=restored.getPlayerView('p1').responseWindow!;
  expect(publicHand(restored)).toContain('visible-hand-1');expect(restored.dispatchPlayerAction('p1',{type:'decline_this_window',windowId:w.id}).ok).toBe(true);expect(publicHand(restored)).toEqual([]);
 });
 it('rejects repeated native activation and rolls back reveal when a later payment fails',()=>{
  const session=setup(),before=session.getState();expect(activate(session,'fail').ok).toBe(false);expect(session.getState()).toEqual(before);expect(publicHand(session)).toEqual([]);
  expect(activate(session).ok).toBe(true);const revealed=session.getState();expect(activate(session).ok).toBe(false);expect(session.getState()).toEqual(revealed);
 });
 it('keeps overlapping sources independent without duplicate per-source public-zone records',()=>{
  const session=setup();session.state.cards.push({...session.state.cards.find(c=>c.instanceId==='p1-fixture.hand-host')!,instanceId:'hand-host-2',zone:'field'});session.state.abilityRuntime!.cardState['hand-host-2']={active:true,faceDown:false,playedRound:1};
  expect(activate(session).ok).toBe(true);expect(activate(session,'reveal','hand-host-2').ok).toBe(true);
  expect(session.state.abilityRuntime!.ongoingEffects.filter(o=>o.publicZones.includes('hand'))).toHaveLength(2);
  expect(activate(session,'close').ok).toBe(true);expect(publicHand(session)).toContain('visible-hand-0');
 });
 it('retains only the independent public-hand record when its native copied source dissolves, including restore',()=>{
  const session=setup(false,true),s=session.state;
  for(const c of s.cards)if(c.ownerPlayerId==='p1'&&(c.zone==='hand'||c.zone==='skill'&&c.instanceId!=='p1-fixture.hand-host'))c.zone='deck';
  s.players.find(p=>p.id==='p1')!.mana=0;
  s.cards.push({instanceId:'hand-original',definitionId:'fixture.hand-attack',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  s.round.activePhase='action';expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
  playAbilityCardBatch(s,'p1',[{cardInstanceId:'hand-original',faceDown:false},{cardInstanceId:'p1-fixture.hand-host',faceDown:false}]);s.round.activePhase='advance';
  expect(activate(session,'copy').ok).toBe(true);const d=session.getPlayerView('p1').pendingDecision!;expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['hand-original']}).ok).toBe(true);
  const copy=s.cards.find(c=>s.abilityRuntime!.cardState[c.instanceId]?.temporaryAttack?.copiedFrom==='hand-original')!;expect(copy).toBeDefined();
  expect(activate(session,'draw').ok).toBe(true);expect(activate(session,'reveal',copy.instanceId).ok).toBe(true);expect(publicHand(session).length).toBeGreaterThan(0);
  s.abilityRuntime!.ongoingEffects.push({id:'unrelated-copy-effect',sourceCardId:copy.instanceId,abilityId:'reveal',controllerId:'p1',starts:'immediate',duration:'this_round',startRound:1,expiresAtRound:2,cleanup:'',ruleModifiers:[],publicZones:[],sourceMustRemainActive:false});
  expect(activate(session,'close',copy.instanceId).ok).toBe(true);expect(s.cards.some(c=>c.instanceId===copy.instanceId)).toBe(false);
  expect(publicHand(session).length).toBeGreaterThan(0);expect(s.abilityRuntime!.ongoingEffects.some(o=>o.id==='unrelated-copy-effect')).toBe(false);
  const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());expect(publicHand(restored).length).toBeGreaterThan(0);
  expect(()=>advanceAbilityPhase(restored.state,'round_start',2)).not.toThrow();expect(publicHand(restored)).toEqual([]);
 });
 it('rejects malformed persisted hand-publicity records rather than granting a permanent reveal',()=>{
  const session=setup();expect(activate(session).ok).toBe(true);
  for(const change of [{duration:'until_end_of_game'},{expiresAtRound:99},{sourceMustRemainActive:true},{controllerId:'p2'}]){
   const snapshot=session.serializeSession(),o=snapshot.state.abilityRuntime!.ongoingEffects.find(o=>o.publicZones.includes('hand'))!;Object.assign(o,change);expect(()=>restoreTrustedAuthoringFixtureSession(snapshot)).toThrow();
  }
 });
 it('rejects a saved hand reveal whose canonical source never declared that producer',()=>{
  const session=setup();expect(activate(session).ok).toBe(true);const snapshot=session.serializeSession();
  const o=snapshot.state.abilityRuntime!.ongoingEffects.find(o=>o.publicZones.includes('hand'))!;
  o.abilityId='close';o.id=`hand-public:${o.startRound}:${o.controllerId}:${o.sourceCardId}:${o.abilityId}`;
  expect(()=>restoreTrustedAuthoringFixtureSession(snapshot)).toThrow();
 });
 it.each([{owner:'any'},{zone:'deck'},{visibility:'owner_only'}])('rejects unsupported hand-visibility extension %j',change=>{
  const pack=raw();Object.assign(pack.cards[0]!.abilities[0]!.effects[0]!,change);expect(loadAuthoringJson(pack).report.length).toBeGreaterThan(0);
 });
});


it('publishes the actual Okita source when its legitimate hand-publicity ability commits, without exposing private deck cards',()=>{
 const auth={persistenceSecret:'hand-visibility-okita',persistenceScope:'formal-source'};
 const session=createPostOpeningSession({...auth,seed:20260907,preserveRosterOrder:true,startingServantIds:['servant.okita',...referenceSevenServants.slice(1)],humanPlayerIds:humans});
 const s=session.state;
 Object.assign(s.round,{activePhase:'advance',prioritySeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];
 s.modeState={...s.modeState,cardPlayForbids:[]};
 const c=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.okita.skill.sc-okita-3')!;
 const hand=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId);
 const deck=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck')!;
 expect(hand.length).toBeGreaterThan(0);
 expect(c.visibility.scope).toBe('owner_only');
 expect(session.getPlayerView('p2').cards.some(x=>x.instanceId===c.instanceId)).toBe(false);
 const result=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:c.instanceId,abilityId:'sc-okita-3.oath-haori'});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 for(const room of [session,restoreMatchSession(session.serializeSession(),auth)])for(const viewer of ['p2','observer']){
  expect(room.getPlayerView(viewer).cards.find(x=>x.instanceId===c.instanceId)?.publiclyVisible).toBe(true);
  expect(publicHand(room,viewer)).toEqual(expect.arrayContaining(hand));
  expect(room.getPlayerView(viewer).cards.some(x=>x.instanceId===deck.instanceId)).toBe(false);
 }
});