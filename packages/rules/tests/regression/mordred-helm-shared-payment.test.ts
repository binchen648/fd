import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, cardManaCost, initializeActionTurns } from '../../src/ability/interpreter';
import { quoteAmakusaMana, AMAKUSA_MANA_CANCEL, AMAKUSA_MANA_SELF, AMAKUSA_MANA_TARGET } from '../../src/ability/amakusa-mana-payment';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth={persistenceSecret:'mordred-helm-shared',persistenceScope:'mordred-helm-shared'};
const helm='servant.mordred.skill.sc-mordred-1';
const clarent='servant.mordred.skill.sc-mordred-2';
const abilityId=helm+'.close-and-play';

function setup(mana:number,lender=4,akiha=false){
  const room=akiha?createMatchSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.akiha','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.mordred','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']}):
    createMatchSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.mordred','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
  finishOpeningSession(room);
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=10;}
  s.players[6]!.locationId='shinto';s.players[6]!.mana=4;
  expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===helm)!;
  const np=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===clarent)!;
  const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
  const send=(action:Parameters<typeof room.dispatchPlayerAction>[1])=>{const res=room.dispatchPlayerAction('p1',action);expect(res.ok,JSON.stringify(res.rejection)).toBe(true);};
  send({type:'skip_normal_move'});
  send({type:'stage_attack_card',cardInstanceId:source.instanceId});
  send({type:'stage_attack_card',cardInstanceId:basic.instanceId});
  send({type:'confirm_staged_attack'});
  if(akiha){
    expect(s.abilityRuntime?.pendingDecision?.target.id).toBe('akiha-mana-payment');
    send({type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['akiha-pay-own-mana']});
  }
  expect(s.abilityRuntime?.pendingDecision?.target.id).toBe(AMAKUSA_MANA_TARGET);
  send({type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:[AMAKUSA_MANA_SELF]});
  expect(s.abilityRuntime!.cardState[source.instanceId]?.active).toBe(true);
  expect(s.cards.find(c=>c.instanceId===np.instanceId)?.zone).toBe('skill');
  advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=s.players[0]!.seat;
  s.players[0]!.mana=mana;s.players[6]!.mana=lender;
  expect(cardManaCost(s,np.instanceId)).toBe(1);
  if(lender)expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
  return {room,source:source.instanceId,np:np.instanceId};
}
type Room=ReturnType<typeof createMatchSession>;
function choose(room:Room,selectedIds:string[]){
  return room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:room.getPlayerView('p1').pendingDecision!.id,selectedIds});
}
function open(room:Room,source:string,np:string){
  const result=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source,abilityId});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(room.getPlayerView('p1').pendingDecision!.candidates).toContain(np);
  expect(choose(room,[np]).ok).toBe(true);
  expect(room.state.abilityRuntime!.pendingDecision!.target.id).toBe('mordred_helm_burst_mana');
}
const x=(n:number)=>'mordred-helm-x:'+n;
const offered=(room:Room)=>room.getPlayerView('p1').pendingDecision!.candidates;
const stateOf=(room:Room,source:string,np:string)=>({
  own:room.state.players[0]!.mana,lender:room.state.players[6]!.mana,
  helmActive:room.state.abilityRuntime!.cardState[source]?.active,
  npZone:room.state.cards.find(c=>c.instanceId===np)!.zone,
  burst:room.state.abilityRuntime!.cardState[np]?.values?.['burst-paid'],
});

it('quotes shared payment once for the actual Clarent play, supports cancellation and signed replay, and pays X from the remaining own mana',()=>{
  const {room:initial,source,np}=setup(8);
  let room=initial;
  const before=stateOf(room,source,np);
  open(room,source,np);
  expect(offered(room)).toEqual(Array.from({length:9},(_,i)=>x(i)));
  expect(stateOf(room,source,np)).toEqual(before);
  expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({type:'choose_target',candidates:offered(room)}));
  for(const viewer of ['p2','spectator:helm-payment'])expect(room.getPlayerView(viewer).pendingDecision).toBeUndefined();
  expect(choose(room,[x(9)]).ok).toBe(false);
  const original=room.getPlayerView('p1').pendingDecision!.id;
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(offered(room)).toContain(x(8));
  expect(choose(room,[x(8)]).ok).toBe(true);
  expect(room.state.abilityRuntime!.pendingDecision!.target.id).toBe(AMAKUSA_MANA_TARGET);
  expect(stateOf(room,source,np)).toEqual(before);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(false);
  expect(stateOf(room,source,np)).toEqual(before);
  expect(choose(room,[AMAKUSA_MANA_CANCEL]).ok).toBe(true);
  expect(room.getPlayerView('p1').pendingDecision!.id).toBe(original);
  expect(stateOf(room,source,np)).toEqual(before);
  expect(choose(room,[x(8)]).ok).toBe(true);
  const payment=room.getPlayerView('p1').pendingDecision!.id;
  const paid=choose(room,['p7']);expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(stateOf(room,source,np)).toEqual({own:0,lender:3,helmActive:false,npZone:'attack_area',burst:8});
  expect(room.state.abilityRuntime!.cardState[np]?.paidManaOnPlay).toBe(0);
  expect(room.state.abilityRuntime!.attackPlayFacts!.filter(f=>f.instanceId===np)).toHaveLength(1);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
  const after=stateOf(room,source,np);
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:payment,selectedIds:['p7']}).ok).toBe(false);
  expect(stateOf(room,source,np)).toEqual(after);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(stateOf(room,source,np)).toEqual(after);
},20000);

it('does not let absent credit or a 7-mana balance satisfy the original payment and eight-mana gate',()=>{
  const {room,source,np}=setup(8,0);
  open(room,source,np);
  expect(offered(room)).toEqual(Array.from({length:8},(_,i)=>x(i)));
  const before=stateOf(room,source,np);
  expect(choose(room,[x(8)]).ok).toBe(false);
  expect(stateOf(room,source,np)).toEqual(before);
  expect(choose(room,[]).ok).toBe(true);
  room.state.players[0]!.mana=7;room.state.players[6]!.mana=4;
  expect(quoteAmakusaMana(room.state,'p1')?.leaderId).toBe('p7');
  const result=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source,abilityId});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(offered(room)).not.toContain(np);
  expect(choose(room,[np]).ok).toBe(false);
},20000);

it('preserves the signed historical own-only X menu without automatically widening it',()=>{
  const {room,source,np}=setup(8);
  open(room,source,np);
  const d=room.state.abilityRuntime!.pendingDecision!;
  // Exact older menu shape at the same physical opening state. It is signed
  // by the session serializer, while an altered next action remains illegal.
  d.candidates=d.candidates.filter(id=>id!==x(8));
  d.target.options=(d.target.options as {id:string}[]).filter(option=>option.id!==x(8));
  const restored=restoreMatchSession(room.serializeSession(),auth);
  expect(offered(restored)).toEqual(Array.from({length:8},(_,i)=>x(i)));
  expect(choose(restored,[x(8)]).ok).toBe(false);
  expect(choose(restored,[x(7)]).ok).toBe(true);
  const replay=restoreMatchSession(restored.serializeSession(),auth);
  expect(replay.state.abilityRuntime!.pendingDecision!.target.id).toBe(AMAKUSA_MANA_TARGET);
  expect(choose(replay,['p7']).ok).toBe(true);
  expect(stateOf(replay,source,np)).toEqual({own:1,lender:3,helmActive:false,npZone:'attack_area',burst:7});
},20000);

it('caps X at the actual own balance even when Akiha and Amakusa can together cover more than the 1-mana card',()=>{
  const {room,source,np}=setup(8,4,true);
  open(room,source,np);
  const d=room.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toEqual(Array.from({length:9},(_,i)=>x(i)));
  const before=stateOf(room,source,np);
  expect(choose(room,[x(9)]).ok).toBe(false);
  expect(stateOf(room,source,np)).toEqual(before);
  expect(choose(room,[x(8)]).ok).toBe(true);
  expect(room.state.abilityRuntime!.pendingDecision!.target.id).toBe('akiha-mana-payment');
  expect(choose(room,['p2']).ok).toBe(true);
  expect(room.state.abilityRuntime!.pendingDecision!.target.id).toBe(AMAKUSA_MANA_TARGET);
  expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(true);
  expect(stateOf(room,source,np)).toEqual({own:0,lender:4,helmActive:false,npZone:'attack_area',burst:8});
  expect(room.state.players[1]!.mana).toBe(9);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='akiha_mana_contributed')).toHaveLength(1);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(0);
},20000);

it('rechecks the live price when credit disappears and cannot expand a still-open menu when credit returns',()=>{
  const {room,source,np}=setup(8);
  open(room,source,np);
  expect(offered(room)).toContain(x(8));
  room.state.players[6]!.mana=0;
  expect(offered(room)).not.toContain(x(8));
  const before=stateOf(room,source,np);
  expect(choose(room,[x(8)]).ok).toBe(false);
  expect(stateOf(room,source,np)).toEqual(before);
  expect(choose(room,[]).ok).toBe(true);
  open(room,source,np);
  expect(offered(room)).not.toContain(x(8));
  room.state.players[6]!.mana=4;
  expect(offered(room)).not.toContain(x(8));
  expect(choose(room,[x(8)]).ok).toBe(false);
},20000);
