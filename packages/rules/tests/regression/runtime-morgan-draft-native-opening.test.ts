import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { it } from 'vitest';
import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter.ts';
import assert from 'node:assert/strict';
import { createMatchSession, restoreMatchSession } from '../../src/match-session.ts';
import { morganIdealNativeSource } from '../../src/ability/morgan-ideal-removals.ts';
import { MORGAN_AVALON, MORGAN_AVALON_ABILITY } from '../../src/ability/morgan-avalon-advance.ts';
import { isRulerSealBindingSemantic } from '../../src/ability/ruler-seal.ts';

it('production opens Morgan and restores the ordinary advance path', () => {
const actorDef = 'servant.morgan';
const roster = [actorDef, 'servant.carmilla', 'servant.sasaki', 'servant.darius', 'servant.stheno', 'servant.hassan', 'servant.melusine'];
const humans = Array.from({length:7}, (_,i) => 'p'+(i+1));
const auth = {persistenceSecret:'morgan-production-open-s2-s3', persistenceScope:'morgan-production-opening'};
const room = afterKiritsuguSetup(createMatchSession({ ...auth, startingMasterIds:referenceSevenMasters,startingServantIds: roster, humanPlayerIds:humans, seed:8832 }));
const state = room.state;
const owner = state.players.find(p => p.servantCardId === actorDef)!;
assert(owner);
assert.equal(state.players.length, 7);
const physical = (id:string) => state.cards.find(c => c.definitionId===id && c.ownerPlayerId===owner.id);
const ownedSkills = [1,2,3].map(i => physical(actorDef+'.skill.sc-morgan-'+i));
assert(ownedSkills.every(p=>p?.zone==='skill'));
assert.equal(state.cards.filter(c=>c.ownerPlayerId===owner.id&&['hand','deck'].includes(c.zone)).length,12);
assert.equal(morganIdealNativeSource(state,owner.id)?.instanceId,ownedSkills[0]!.instanceId);
assert(state.abilityRuntime!.pack.cards[ownedSkills[2]!.definitionId].abilities.some(isRulerSealBindingSemantic));
for(let i=0;i<35 && state.round.activePhase==='round_start';i++){
  const w=state.abilityRuntime!.responseWindows[0]!;
  assert(w);
  const r=room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window', windowId:w.id});
  assert(r.ok,JSON.stringify(r.rejection));
}
assert.equal(state.round.activePhase,'preparation');
for(let i=0;i<7;i++){
 const actor=state.players.find(p=>p.seat===state.round.prioritySeat)!;
 const r=room.passPriority(actor.id);
 assert(r.ok,JSON.stringify(r.rejection));
}
assert.equal(state.round.activePhase,'advance');
for(let i=0;i<7&&state.round.prioritySeat!==owner.seat;i++){
 const actor=state.players.find(p=>p.seat===state.round.prioritySeat)!;
 const deploy=room.getPlayerView(actor.id).legalActions.find(a=>a.type==='deploy_player');
 assert(deploy); let r=room.dispatchPlayerAction(actor.id,deploy);
 assert(r.ok,JSON.stringify(r.rejection));
 const pending=room.getPlayerView(actor.id).pendingDecision;
 if(pending){
  r=room.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:pending.id,selectedIds:pending.candidates.slice(0,pending.min)});
  assert(r.ok,JSON.stringify(r.rejection));
 }
 if (state.round.prioritySeat===actor.seat) { r=room.passPriority(actor.id); assert(r.ok,JSON.stringify(r.rejection)); }
}
assert.equal(state.round.prioritySeat,owner.seat);
const offer=room.getPlayerView(owner.id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===MORGAN_AVALON_ABILITY);
assert(offer);
const ordinary=state.players.find(x=>x.id===owner.id)!.commandSpells!;
const act=room.dispatchPlayerAction(owner.id,offer);
assert(act.ok,JSON.stringify(act.rejection));
const restored=restoreMatchSession(room.serializeSession(),auth);
assert.equal(restored.state.players.find(x=>x.id===owner.id)!.commandSpells,ordinary-1);
assert(restored.state.abilityRuntime!.cardExposureLedger?.some(x=>x.instanceId===physical(MORGAN_AVALON)!.instanceId&&x.scope==='public'));
assert(!restored.getPlayerView('spectator:dev').players.find(p=>p.id===owner.id)?.servantPackage);
// The latter half intentionally starts from deterministic action-phase checkpoints.
// The grant now requires a real play in each one of those rounds.
function playRuler(session: typeof room) {
  const s = session.state;
  const p = s.players.find(p=>p.id===owner.id)!;
  const source = s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.morgan.skill.sc-morgan-3')!;
  source.zone='skill';
  p.mana=12;
  const basic = s.cards.find(c=>c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:p.id};
  initializeActionTurns(s);
  const send = (command: Parameters<typeof room.dispatchPlayerAction>[1]) => {
    const result=session.dispatchPlayerAction(p.id,command);
    assert(result.ok,JSON.stringify(result.rejection));
  };
  send({type:'skip_normal_move'});
  for(const card of [source,basic])send({type:'stage_attack_card',cardInstanceId:card.instanceId,faceDown:false});
  send({type:'confirm_staged_attack'});
  assert.equal(s.abilityRuntime!.cardState[source.instanceId]?.paidManaOnPlay,1);
}
// Test the paid S3 on an independent signed restore of the transformed round;
// do not consume a fourth basic card in the three-use positive fixture.
const blockedSession=restoreMatchSession(room.serializeSession(),auth);
advanceAbilityPhase(blockedSession.state, 'action', blockedSession.state.round.roundNumber);
blockedSession.state.round.prioritySeat = owner.seat;
playRuler(blockedSession);
// S2 transformed Morgan this round; S3 cannot grant while Berserker.
assert.equal(blockedSession.getPlayerView(owner.id).legalActions.some(a => a.type==='activate_ability' && a.abilityId==='sc-morgan-3.ruler-binding'), false);
const blockedGrant = blockedSession.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:ownedSkills[2]!.instanceId,abilityId:'sc-morgan-3.ruler-binding'});
assert.equal(blockedGrant.ok,false);
// The next round restores Ruler and the exact same paid S3 may grant.
advanceAbilityPhase(restored.state, 'action', restored.state.round.roundNumber+1);
restored.state.round.prioritySeat = owner.seat;
playRuler(restored);
const ruling = restored.getPlayerView(owner.id).legalActions.find(a => a.type === 'activate_ability' && a.abilityId === 'sc-morgan-3.ruler-binding');
assert(ruling);
const opened=restored.dispatchPlayerAction(owner.id,ruling);
assert(opened.ok,JSON.stringify(opened.rejection));
const pending=restored.getPlayerView(owner.id).pendingDecision!;
assert(pending);
assert(!restored.getPlayerView('spectator:dev').pendingDecision);
const selected=pending.candidates.slice(0,2);
assert.equal(selected.length,2);
const granted=restored.dispatchPlayerAction(owner.id,{type:'choose_target',decisionId:pending.id,selectedIds:selected});
assert(granted.ok,JSON.stringify(granted.rejection));
const again=restoreMatchSession(restored.serializeSession(),auth);
const bindings=again.state.abilityRuntime!.rulerSealBindings!;
assert.deepEqual(bindings.filter(x=>x.issuerPlayerId===owner.id).map(x=>x.boundPlayerId),selected);
// Exercise the same S3 in subsequent action checkpoints: least-bound, exact two, and printed game limit.
let latest=again;
const selectedAlready=new Set(selected);
for(let n=0;n<2;n++){
  advanceAbilityPhase(latest.state,'action',latest.state.round.roundNumber+1);
  latest.state.round.prioritySeat=owner.seat;
  playRuler(latest);
  const act=latest.getPlayerView(owner.id).legalActions.find(x=>x.type==='activate_ability'&&x.abilityId==='sc-morgan-3.ruler-binding');
  assert(act);
  const open=latest.dispatchPlayerAction(owner.id,act);
  assert(open.ok,JSON.stringify(open.rejection));
  latest=restoreMatchSession(latest.serializeSession(),auth);
  const choice=latest.getPlayerView(owner.id).pendingDecision!;
  assert(choice);
  assert.equal(choice.min,2);
  assert.equal(choice.max,2);
  assert.equal(choice.candidates.includes(owner.id),false);
  assert.equal(choice.candidates.some(x=>selectedAlready.has(x)),false);
  const ids=choice.candidates.slice(0,2);
  assert.equal(ids.length,2);
  const other=latest.state.players.find(q=>q.id!==owner.id)!.id;
  const take=(selectedIds:string[],actor=owner.id)=>latest.dispatchPlayerAction(actor,{type:'choose_target',decisionId:choice.id,selectedIds});
  assert.equal(take(ids,other).ok,false);
  assert.equal(take([ids[0]!,ids[0]!]).ok,false);
  assert.equal(take([owner.id,ids[0]!]).ok,false);
  assert.equal(take(ids).ok,true);
  ids.forEach(x=>selectedAlready.add(x));
  latest=restoreMatchSession(latest.serializeSession(),auth);
}
const allBindings=latest.state.abilityRuntime!.rulerSealBindings!.filter(b=>b.issuerPlayerId===owner.id);
assert.equal(allBindings.length,6);
assert.equal(new Set(allBindings.map(b=>b.boundPlayerId)).size,6);
advanceAbilityPhase(latest.state,'action',latest.state.round.roundNumber+1);
latest.state.round.prioritySeat=owner.seat;
seedPaidRulerPlay(latest.state,owner.id,'servant.morgan.skill.sc-morgan-3');
assert.equal(latest.getPlayerView(owner.id).legalActions.some(x=>x.type==='activate_ability'&&x.abilityId==='sc-morgan-3.ruler-binding'),false);
assert.equal(latest.dispatchPlayerAction(owner.id,ruling).ok,false);
console.log('PASS real seven-seat Morgan setup, ordinary seal, signed S3 least-bound rotation, three uses, and rejected fourth use');

});
