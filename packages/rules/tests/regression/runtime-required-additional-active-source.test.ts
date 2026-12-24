import { expect, it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { hasRequiredAdditionalPlayMarker } from '../../src/ability/required-additional-play';
import { isActiveAbilitySource, isActiveCardSource } from '../../src/core/card-source-state';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import type { AbilityCommand } from '../../src/ability/types';

const auth={persistenceSecret:'required-attack-active-source',persistenceScope:'formal-fiore'};
const profile='fiore.transcend.action.paralysis';
const moveId='fiore.neuromechanics.move';
const terrainId='fiore.neuromechanics.terrain';
const makeRoom=()=>createPostOpeningSession({...auth,seed:398,preserveRosterOrder:true,humanPlayerIds:humans,
  startingMasterIds:['master.fiore','master.shinji','master.kiritsugu','master.maiya','master.kayneth','master.irisviel','master.olga-marie'],
  startingServantIds:['servant.okita',...referenceSevenServants.slice(1)]});
type Room=ReturnType<typeof makeRoom>;
function send(r:Room,command:AbilityCommand){
  const result=r.dispatchPlayerAction('p1',command);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}
function fixture(){
  const room=makeRoom(),s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  for(const p of s.players){p.locationId=p.seat<=2?'miyama_town':'shinto';p.mana=10;}
  advanceAbilityPhase(s,'action',2);s.round.prioritySeat=1;initializeActionTurns(s);
  const legal=room.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===profile);
  expect(legal).toBeDefined();send(room,legal!);
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.fiore.skill.s5')!;
  expect(source).toMatchObject({zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  expect(source.generatedBy).toBe('p1-master.fiore.skill.s1a');
  expect(s.abilityRuntime!.cardState[source.instanceId]).toMatchObject({active:false,faceDown:false});
  expect(hasRequiredAdditionalPlayMarker(s.abilityRuntime!.pack.cards[source.definitionId])).toBe(true);
  expect(s.abilityRuntime!.attackPlayFacts?.filter(f=>f.instanceId===source.instanceId)??[]).toEqual([]);
  return {room,id:source.instanceId};
}
const move=(id:string)=>({type:'activate_ability',cardInstanceId:id,abilityId:moveId} as const);
const terrain=(id:string)=>({type:'activate_ability',cardInstanceId:id,abilityId:terrainId} as const);
const mana=(r:Room)=>r.state.players[0]!.mana;
function unavailable(r:Room,id:string){
  expect(isActiveCardSource(r.state,id)).toBe(false);
  expect(isActiveAbilitySource(r.state,id)).toBe(false);
  for(const command of [move(id),terrain(id)]) {
    expect(r.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(command));
    expect(r.dispatchPlayerAction('p1',command).ok).toBe(false);
  }
}
it('rejects actual Fiore Neuro-Mechanics move before the required additional source has been played, through restore',()=>{
  const {room,id}=fixture();
  const before=mana(room);
  const offered=room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===id&&a.abilityId===moveId);
  const command=room.dispatchPlayerAction('p1',move(id));
  expect({offered,accepted:command.ok}).toEqual({offered:false,accepted:false});
  expect(mana(room)).toBe(before);
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
  unavailable(restoreMatchSession(room.serializeSession(),auth),id);
},30000);

it('allows the genuine Fiore additional attack to enter an ordinary play batch, rejects staged/cancelled sources and then activates paid movement',()=>{
  let {room,id}=fixture();
  const first=mana(room);
  send(room,{type:'skip_normal_move'});
  // Select two distinct existing basic attacks, preserving their actual card definitions.
  const s=room.state;
  const basic=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
  expect(basic).toHaveLength(2);
  for(const c of basic){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
  const pair=[...basic.map(c=>c.instanceId),id];
  const stage=()=>{for(const cardInstanceId of pair)send(room,{type:'stage_attack_card',cardInstanceId});};
  stage();unavailable(room,id);
  send(room,{type:'cancel_staged_attack'});
  unavailable(room,id);expect(mana(room)).toBe(first);
  expect(room.state.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
  stage();send(room,{type:'confirm_staged_attack'});
  const played=room.state.cards.find(c=>c.instanceId===id)!;
  expect(played).toMatchObject({zone:'attack_area',visibility:{scope:'public'}});
  expect(room.state.abilityRuntime!.cardState[id]).toMatchObject({active:true,faceDown:false});
  expect(room.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===id&&!f.faceDown)).toBe(true);
  expect(isActiveCardSource(room.state,id)).toBe(true);
  expect(isActiveAbilitySource(room.state,id)).toBe(true);
  room=restoreMatchSession(room.serializeSession(),auth);
  const paid=mana(room);
  const closed=restoreMatchSession(room.serializeSession(),auth);
  closed.state.abilityRuntime!.cardState[id]!.active=false;
  unavailable(closed,id);expect(mana(closed)).toBe(paid);
  const dark=restoreMatchSession(room.serializeSession(),auth);
  dark.state.abilityRuntime!.cardState[id]!.faceDown=true;
  unavailable(dark,id);expect(mana(dark)).toBe(paid);
  expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(move(id)));
  send(room,move(id));
  const decision=room.state.abilityRuntime!.pendingDecision!;
  expect(decision.candidates).toContain('shinto');
  send(room,{type:'choose_target',decisionId:decision.id,selectedIds:['shinto']});
  expect(room.state.players[0]!.locationId).toBe('shinto');
  expect(mana(room)).toBe(paid-1);
},30000);

it('applies the same structural active-source policy to every production additional master attack without freezing the roster',()=>{
  const room=makeRoom(),s=room.state,r=s.abilityRuntime!;
  const known=['master.maiya.deck.support-shot','master.u-olga-marie.skill.apostle-muramasa',
    'master.u-olga-marie.skill.np-muramasa','master.caules-yggdmillennia.skill.s3',
    'master.fiore.skill.s5','master.fiore.skill.s7','master.akasha.skill.s6',
    'master.fujino.skill.s3','card.derived.master.shirou-emiya.ganjiang-moye','master.shiki-ryougi.skill.s3'];
  const marked=Object.values(r.pack.cards).filter(c=>c.cardType==='master_skill'&&hasRequiredAdditionalPlayMarker(c));
  expect(marked.map(c=>c.id)).toEqual(expect.arrayContaining(known));
  // Policy boundary only: use every official executable definition, not invented card text.
  const p=s.players[0]!,sourceId='active-source-policy-probe';
  for(const def of marked){
    expect(def).toHaveProperty('ownerId');
    p.masterCardId=(def as typeof def&{ownerId:string}).ownerId;
    s.cards=[{instanceId:sourceId,definitionId:def.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',
      visibility:{scope:'owner_only',ownerPlayerId:'p1'}}];
    r.cardState[sourceId]={active:false,faceDown:false,playedRound:2};
    expect(isActiveAbilitySource(s,sourceId),def.id).toBe(false);
    r.cardState[sourceId]!.active=true;
    expect(isActiveAbilitySource(s,sourceId),def.id+' skill flag alone').toBe(false);
    s.cards[0]!.zone='attack_area';s.cards[0]!.visibility={scope:'public'};
    expect(isActiveAbilitySource(s,sourceId),def.id+' active attack').toBe(true);
    r.cardState[sourceId]!.faceDown=true;
    expect(isActiveAbilitySource(s,sourceId),def.id+' dark attack').toBe(false);
    r.cardState[sourceId]!.faceDown=false;r.cardState[sourceId]!.active=false;
    expect(isActiveAbilitySource(s,sourceId),def.id+' closed attack').toBe(false);
    s.cards[0]!.zone='removed_from_game';r.cardState[sourceId]!.active=true;
    expect(isActiveAbilitySource(s,sourceId),def.id+' removed attack').toBe(false);
  }
  // A genuine native master ability, unlike an additional attack, needs no ordinary play.
  p.masterCardId='master.fiore';
  s.cards=[{instanceId:sourceId,definitionId:'master.fiore.skill.s1a',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',
    visibility:{scope:'owner_only',ownerPlayerId:'p1'}}];
  r.cardState[sourceId]={active:false,faceDown:false,playedRound:2};
  expect(isActiveAbilitySource(s,sourceId)).toBe(true);
  s.cards[0]!.controllerPlayerId='p2';expect(isActiveAbilitySource(s,sourceId)).toBe(false);
  s.cards[0]!.controllerPlayerId='p1';r.cardState[sourceId]!.faceDown=true;expect(isActiveAbilitySource(s,sourceId)).toBe(false);
},30000);
