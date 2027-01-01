import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, cardManaCost, initializeActionTurns } from '../../src/ability/interpreter';
import { AMAKUSA_MANA_CANCEL, AMAKUSA_MANA_SELF, AMAKUSA_MANA_TARGET } from '../../src/ability/amakusa-mana-payment';
import type { AbilityCommand } from '../../src/ability/types';
import {jinakoConversionGrant} from '../../src/ability/jinako-basic-conversion';
import {INTIMIDATION} from '../../src/ability/event-movement-effects';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {rejectAtomically} from '../acceptance/seven-roster-test-helpers';
import {createAiPublicMemory,HeuristicPolicy} from '../../src/ai';
import { finishOpening } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'test-ryouma-projection', persistenceScope: 'test-ryouma-projection' };
const actor = 'p2', lender = 'p1';
const source = 'p2-servant.ryouma.skill.sc-ryouma-1';
function fixture(ownMana: number,options:{select?:boolean;lenderMana?:number;blocked?:boolean;jinako?:boolean}={}) {
  const room = !options.jinako?createMatchSession({ ...auth, seed: 72, preserveRosterOrder: true, randomizeInitialSeats: false,
    startingMasterIds: ['master.amakusa','master.kayneth','master.shinji','master.kiritsugu','master.sion','master.irisviel','master.olga-marie'],
    startingServantIds: ['servant.artoriac','servant.ryouma','servant.iskandar','servant.medusa','servant.lionking','servant.drake','servant.achilles'],
    humanPlayerIds: ['p1','p2','p3','p4','p5','p6','p7'] }):createMatchSession({persistenceSecret:'test-ryouma-projection',persistenceScope:'test-ryouma-projection',seed:72,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.amakusa','master.jinako','master.shinji','master.kiritsugu','master.sion','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.ryouma','servant.iskandar','servant.medusa','servant.lionking','servant.drake','servant.achilles'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  finishOpening(room);
  const send = (id: string, command: AbilityCommand) => {
    const result = room.dispatchPlayerAction(id, command);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
    return result;
  };
  const get = (id: string) => room.state.players.find(p => p.id === id)!;
  const card = (id: string) => room.state.cards.find(c => c.instanceId === id)!;
  const runtime = () => room.state.abilityRuntime!;
  const drain = () => {
    for (let i = 0; i < 24; i++) {
      const d = runtime().pendingDecision, w = runtime().responseWindows[0];
      if (!d && !w) return;
      if (d) send(d.controllerId, {type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
      else send(w!.controllerId, { type:'decline_this_window',windowId:w!.id });
    }
    throw Error('Unexpected response loop');
  };
  for (const p of room.state.players) p.locationId='magic_workshop';
  get(actor).locationId='miyama_town'; get(lender).locationId='shinto';
  get(actor).mana=15; get(lender).mana=0;
  room.state.round.activePhase='action'; room.state.round.prioritySeat=get(actor).seat;
  room.state.eventPlacements=[]; room.state.currentSituationModifiers=[];
  Object.assign(room.state.modeState!, {closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  initializeActionTurns(room.state);
  send(actor,{type:'skip_normal_move'});
  send(actor,{type:'stage_attack_card',cardInstanceId:source});
  const supplement=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown);
  expect(supplement).toBeDefined(); send(actor,supplement as AbilityCommand);
  send(actor,{type:'confirm_staged_attack'}); drain();
  expect(runtime().cardState[source]?.paidManaOnPlay).toBe(7);
  advanceAbilityPhase(room.state,'round_end',1); drain(); advanceAbilityPhase(room.state,'action',2);
  room.state.round.prioritySeat=get(actor).seat; initializeActionTurns(room.state);
  get(actor).locationId='miyama_town'; get(lender).locationId='shinto'; get(actor).mana=ownMana; get(lender).mana=options.lenderMana??2;
  const ids=room.state.cards.filter(c=>c.controllerPlayerId===actor&&c.definitionId==='card.cardq1'&&['deck','hand','discard'].includes(c.zone)).map(c=>c.instanceId);
  expect(ids).toHaveLength(2);
  const selected=room.state.cards.find(c=>c.controllerPlayerId===actor&&c.definitionId==='card.cardb3')!.instanceId;
  // Bounded production-roster fixture: reuse physical deck instances, never create cards or modify abilities.
  for(const c of room.state.cards.filter(c=>c.controllerPlayerId===actor&&c.zone==='hand'))c.zone='deck';
  for(const id of [...ids,selected]){card(id).zone='hand';card(id).visibility={scope:'owner_only',ownerPlayerId:actor};}
  expect(runtime().cardState[source]?.active).toBe(true);
  expect(cardManaCost(room.state,selected)).toBe(3);
  if(options.blocked){
    const attribute=runtime().pack.cards[card(selected).definitionId]!.cardFace.attributes![0]!;
    room.state.eventPlacements=[{eventCardId:INTIMIDATION,ruleInstanceId:'event:ryouma-extra-blocked',locationId:'miyama_town',visibility:{scope:'public'},colorTokenAttribute:attribute}];
    refreshDerivedCardPlayForbids(room.state);
  }
  send(actor,{type:'skip_normal_move'});
  if(options.jinako){const grant=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.jinako.skill.s2')!;
    send(actor,{type:'activate_ability',cardInstanceId:grant.instanceId,abilityId:'jinako.basic-conversion'});expect(jinakoConversionGrant(room.state,actor)).toBe(grant.instanceId);}
  for(const id of ids)send(actor,{type:'stage_attack_card',cardInstanceId:id});
  send(actor,{type:'confirm_staged_attack'});
  const abilityId='sc-ryouma-3.double-agility';
  const w=runtime().responseWindows.find(w=>w.choices.some(c=>c.abilityId===abilityId)), choice=w?.choices.find(c=>c.abilityId===abilityId);
  if(options.select===false&&!choice)return {room,selected,priorId:'',paymentId:''};
  expect(choice).toBeDefined(); send(actor,{type:'resolve_response',windowId:w!.id,cardInstanceId:choice!.cardInstanceId,abilityId});
  const prior=runtime().pendingDecision!;
  expect(prior.target.id).toBe('ryouma_matched_batch_extra');
  if(options.select===false)return {room,selected,priorId:prior.id,paymentId:''};
  send(actor,{type:'choose_target',decisionId:prior.id,selectedIds:[selected]});
  const payment=runtime().pendingDecision!;
  expect(payment.target.id).toBe(AMAKUSA_MANA_TARGET);
  return {room,selected,priorId:prior.id,paymentId:payment.id};
}

const pick = (room: ReturnType<typeof createMatchSession>, decisionId: string, id: string) => room.dispatchPlayerAction(actor,{type:'choose_target',decisionId,selectedIds:[id]});
function expectMenu(room: ReturnType<typeof createMatchSession>, paymentId: string, candidates: string[]) {
  const before=structuredClone(room.getState());
  const view=room.getPlayerView(actor), window=room.projectToClientState(actor).interactionWindows.find(w=>w.id===paymentId)!;
  expect(view.pendingDecision?.candidates).toEqual(candidates);
  expect(window.candidates.map(c=>c.id)).toEqual(candidates);
  expect(window.legalActions).toEqual([{type:'choose_target',decisionId:paymentId,candidates,min:1,max:1}]);
  expect(room.getPlayerView(actor).pendingDecision?.candidates).toEqual(candidates);
  expect(room.projectToClientState(lender).interactionWindows.some(w=>w.id===paymentId)).toBe(false);
  expect(room.getState()).toEqual(before);
}

describe('shared Amakusa payment live offer',()=>{
  it('hides unaffordable self selection, strictly restores legacy-shaped menu and retains cancel/retry',()=>{
    const f=fixture(2); let room=f.room;
    expectMenu(room,f.paymentId,[lender,AMAKUSA_MANA_CANCEL]);
    expect(room.state.abilityRuntime!.pendingDecision!.candidates).toEqual([lender,AMAKUSA_MANA_SELF,AMAKUSA_MANA_CANCEL]);
    room=restoreMatchSession(room.serializeSession(),auth);
    const raw=structuredClone(room.state.abilityRuntime!.pendingDecision!);
    expect(raw.candidates).toEqual([lender,AMAKUSA_MANA_SELF,AMAKUSA_MANA_CANCEL]);
    room.state.abilityRuntime!.pendingDecision!.candidates.push('forged-payment');
    expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
    room.state.abilityRuntime!.pendingDecision=raw;
    expectMenu(room,f.paymentId,[lender,AMAKUSA_MANA_CANCEL]);
    const before=structuredClone(room.getState());
    expect(pick(room,f.paymentId,AMAKUSA_MANA_SELF).ok).toBe(false);
    expect(room.getState()).toEqual(before);
    expect(pick(room,f.paymentId,AMAKUSA_MANA_CANCEL).ok).toBe(true);
    expect(room.state.abilityRuntime!.pendingDecision!.id).toBe(f.priorId);
    expect(pick(room,f.priorId,f.selected).ok).toBe(true);
    const pending=room.state.abilityRuntime!.pendingDecision!;
    expect(pick(room,pending.id,lender).ok).toBe(true);
    expect(room.state.players.find(p=>p.id===actor)?.mana).toBe(0);
    expect(room.state.players.find(p=>p.id===lender)?.mana).toBe(1);
    expect(room.state.cards.find(c=>c.instanceId===f.selected)?.zone).toBe('attack_area');
    expect(room.state.abilityRuntime!.attackPlayFacts!.filter(fact=>fact.instanceId===f.selected)).toHaveLength(1);
    expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
  }, 15000);
  it('offers self when the same replay can actually complete and routes title to Amakusa',()=>{
    const f=fixture(3);
    expectMenu(f.room,f.paymentId,[lender,AMAKUSA_MANA_SELF,AMAKUSA_MANA_CANCEL]);
    expect(f.room.projectToClientState(actor).interactionWindows.find(w=>w.id===f.paymentId)?.title).toBe('天草代付：选择支付方式');
    expect(pick(f.room,f.paymentId,AMAKUSA_MANA_SELF).ok).toBe(true);
    expect(f.room.state.players.find(p=>p.id===actor)?.mana).toBe(0);
    expect(f.room.state.players.find(p=>p.id===lender)?.mana).toBe(2);
  },15000);
});
it('audits an actual Ryouma affordable extra play with one live shared credit using owner projection and stock AI',()=>{
 const f=fixture(2);let room=f.room;
 expect(pick(room,f.paymentId,AMAKUSA_MANA_CANCEL).ok).toBe(true);
 const actual=room.projectToClientState(actor),d=actual.view.pendingDecision!;
 expect(d.candidates).toContain(f.selected);expect(d.id).toBe(f.priorId);
 expect(room.state.players.find(p=>p.id===actor)?.mana).toBe(2);
 expect(cardManaCost(room.state,f.selected)).toBe(3);
 const makePolicy=(client:typeof actual)=>new HeuristicPolicy().decide({playerId:actor,seat:2,seed:72,view:client.view,matchView:client,memory:createAiPublicMemory(),config:{difficulty:'advanced',archetype:'balanced'}});
 expect(d.playBudget).toEqual({mana:3,costs:{[f.selected]:3}});
 const decision=makePolicy(actual).command;
 expect(decision).toMatchObject({type:'choose_target',decisionId:f.priorId,selectedIds:[f.selected]});
 for(const viewer of [lender,'spectator:ryouma-budget'])expect(room.getPlayerView(viewer).pendingDecision).toBeUndefined();
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(room.getPlayerView(actor).pendingDecision?.playBudget).toEqual(d.playBudget);
 // Execute the actual stock AI's legal selection, then complete the existing real loan continuation.
 expect(room.dispatchPlayerAction(actor,decision!).ok).toBe(true);
 room=restoreMatchSession(room.serializeSession(),auth);const payment=room.state.abilityRuntime!.pendingDecision!.id;
 expect(pick(room,payment,lender).ok).toBe(true);
 expect(room.state.players.find(p=>p.id===actor)?.mana).toBe(0);expect(room.state.players.find(p=>p.id===lender)?.mana).toBe(1);
 expect(room.state.abilityRuntime!.cardState[f.selected]?.paidManaOnPlay).toBe(2);
 expect(room.state.abilityRuntime!.attackPlayFacts?.filter(fact=>fact.instanceId===f.selected)).toHaveLength(1);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
 rejectAtomically(room,actor,{type:'choose_target',decisionId:payment,selectedIds:[lender]});
},20000);
it('does not fund the previous extra attack when the otherwise legal shared credit is absent',()=>{
 const f=fixture(2,{select:false,lenderMana:0}),view=f.room.getPlayerView(actor);
 expect(view.pendingDecision?.candidates??[]).not.toContain(f.selected);
 expect(f.room.state.abilityRuntime!.attackPlayFacts?.filter(fact=>fact.instanceId===f.selected)??[]).toEqual([]);
},20000);
it('does not offer the forbidden printed Strength card, despite sufficient shared blue and the original two agility cards',()=>{
 const f=fixture(2,{select:false,blocked:true}),view=f.room.getPlayerView(actor);
 expect(view.pendingDecision?.candidates??[]).not.toContain(f.selected);
 expect(view.pendingDecision?.playBudget?.costs[f.selected]).toBeUndefined();
 expect(f.room.state.abilityRuntime!.attackPlayFacts?.filter(fact=>fact.instanceId===f.selected)??[]).toEqual([]);
},20000);
it('retains the optional empty choice on the native payable extra-attack menu',()=>{
 let {room,selected,priorId}=fixture(2,{select:false});
 expect(room.getPlayerView(actor).pendingDecision).toMatchObject({id:priorId,min:0,max:1,playBudget:{mana:3,costs:{[selected]:3}}});
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(room.dispatchPlayerAction(actor,{type:'choose_target',decisionId:priorId,selectedIds:[]}).ok).toBe(true);
 expect(room.state.cards.find(c=>c.instanceId===selected)?.zone).toBe('hand');
 expect(room.state.players.find(p=>p.id===actor)?.mana).toBe(2);expect(room.state.players.find(p=>p.id===lender)?.mana).toBe(2);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(0);
},20000);
it('quotes the actual allowed Jinako Luck conversion for the printed Strength-or-Special extra attack',()=>{
 let {room,selected,priorId}=fixture(2,{select:false,jinako:true});
 expect(jinakoConversionGrant(room.state,actor)).toBeDefined();
 expect(room.getPlayerView(actor).pendingDecision?.playBudget).toMatchObject({mana:3,costs:{[selected]:0}});
 expect(pick(room,priorId,selected).ok).toBe(true);
 expect(room.state.abilityRuntime!.pendingDecision!.target.id).toBe('effect-play-basic-conversion');
 expect(room.state.abilityRuntime!.pendingDecision!.candidates).toEqual(['original','basic.luck','cancel-effect-play']);
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(pick(room,room.state.abilityRuntime!.pendingDecision!.id,'cancel-effect-play').ok).toBe(true);
 expect(room.getPlayerView(actor).pendingDecision?.playBudget).toMatchObject({mana:3,costs:{[selected]:0}});
 expect(pick(room,priorId,selected).ok).toBe(true);
 const result=pick(room,room.state.abilityRuntime!.pendingDecision!.id,'basic.luck');expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(room.state.abilityRuntime!.attackPlayFacts?.filter(f=>f.instanceId===selected)).toEqual([expect.objectContaining({effectiveDefinitionId:'basic.luck',faceDown:false})]);
 expect(room.state.abilityRuntime!.cardState[selected]).toMatchObject({active:true,faceDown:false,paidManaOnPlay:0});
 expect(room.state.players.find(p=>p.id===actor)?.mana).toBe(2);expect(room.state.players.find(p=>p.id===lender)?.mana).toBe(2);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(0);
},20000);
