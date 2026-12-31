import { finishOpening } from '../acceptance/seven-roster-test-helpers';
import { beforeAll, describe, it } from 'vitest';
import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter.ts';
import assert from 'node:assert/strict';
import { createMatchSession, restoreMatchSession } from '../../src/match-session.ts';
import { morganIdealNativeSource } from '../../src/ability/morgan-ideal-removals.ts';
import { MORGAN_AVALON, MORGAN_AVALON_ABILITY } from '../../src/ability/morgan-avalon-advance.ts';
import { isRulerSealBindingSemantic } from '../../src/ability/ruler-seal.ts';

// Keep the same successful seed-8832 physical seat assignments, not the
// roster-order accident that happened to result in them.
function openMorgan(persistenceScope='morgan-production-opening') {
const actorDef = 'servant.morgan';
const humans = Array.from({length:7}, (_,i) => 'p'+(i+1));
const auth = {persistenceSecret:'morgan-production-open-s2-s3', persistenceScope};
const room = createMatchSession({ ...auth, seed:8832, humanPlayerIds:humans,
  startingMasterIds:['master.kiritsugu','master.gatou','master.olga-marie','master.irisviel','master.shinji','master.kayneth','master.maiya'],
  startingServantIds:['servant.sasaki','servant.darius','servant.stheno','servant.morgan','servant.carmilla','servant.hassan','servant.melusine'],
  preserveRosterOrder:true, randomizeInitialSeats:false });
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
finishOpening(room);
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
// The source session is never mutated after capture. The fast snapshot form
// retains the complete replay envelope; restore still validates every checkpoint.
return { snapshot:room.serializeSession(false), owner, ownedSkills, auth, ordinary, avalonId:physical(MORGAN_AVALON)!.instanceId };
}

function playRuler(session: ReturnType<typeof createMatchSession>, ownerId:string) {
  const s = session.state;
  const p = s.players.find(p=>p.id===ownerId)!;
  const source = s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.morgan.skill.sc-morgan-3')!;
  source.zone='skill';
  p.mana=12;
  const basic = s.cards.find(c=>c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:p.id};
  initializeActionTurns(s);
  const send = (command: Parameters<typeof session.dispatchPlayerAction>[1]) => {
    const result=session.dispatchPlayerAction(p.id,command);
    assert(result.ok,JSON.stringify(result.rejection));
  };
  send({type:'skip_normal_move'});
  for(const card of [source,basic])send({type:'stage_attack_card',cardInstanceId:card.instanceId,faceDown:false});
  send({type:'confirm_staged_attack'});
  assert.equal(s.abilityRuntime!.cardState[source.instanceId]?.paidManaOnPlay,1);
}

function firstRulerGrant(fixture: ReturnType<typeof openMorgan>) {
const { snapshot, owner, auth } = fixture;
const restored=restoreMatchSession(snapshot,auth);
// The next round restores Ruler and the exact same paid S3 may grant.
advanceAbilityPhase(restored.state, 'action', restored.state.round.roundNumber+1);
restored.state.round.prioritySeat = owner.seat;
playRuler(restored,owner.id);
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
return { snapshot:restored.serializeSession(false), selected, ruling };
}

describe('Morgan native opening and paid ruler rotation', () => {
let fixture: ReturnType<typeof openMorgan>;
let firstGrant: ReturnType<typeof firstRulerGrant>;
beforeAll(() => {
  fixture = openMorgan();
  firstGrant = firstRulerGrant(fixture);
});

it('production opens Morgan and restores the ordinary advance path; transformed round blocks S3', () => {
// Independent branch and scope: the legitimate FB2-49 replay lineage guard
// must not confuse two different continuations of the same checkpoint.
const { snapshot, owner, ownedSkills, auth, ordinary, avalonId } = openMorgan('morgan-production-opening-blocked');
const restored=restoreMatchSession(snapshot,auth);
assert.equal(restored.state.players.find(x=>x.id===owner.id)!.commandSpells,ordinary-1);
assert(restored.state.abilityRuntime!.cardExposureLedger?.some(x=>x.instanceId===avalonId&&x.scope==='public'));
assert(!restored.getPlayerView('spectator:dev').players.find(p=>p.id===owner.id)?.servantPackage);
// Test the paid S3 on an independent signed restore of the transformed round;
// do not consume a fourth basic card in the three-use positive fixture.
const blockedSession=restored;
advanceAbilityPhase(blockedSession.state, 'action', blockedSession.state.round.roundNumber);
blockedSession.state.round.prioritySeat = owner.seat;
playRuler(blockedSession,owner.id);
// S2 transformed Morgan this round; S3 cannot grant while Berserker.
assert.equal(blockedSession.getPlayerView(owner.id).legalActions.some(a => a.type==='activate_ability' && a.abilityId==='sc-morgan-3.ruler-binding'), false);
const blockedGrant = blockedSession.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:ownedSkills[2]!.instanceId,abilityId:'sc-morgan-3.ruler-binding'});
assert.equal(blockedGrant.ok,false);
});

it('next round resumes Ruler and the first paid pair survives signed restore', () => {
const { owner, auth } = fixture;
const again=restoreMatchSession(firstGrant.snapshot,auth);
const bindings=again.state.abilityRuntime!.rulerSealBindings!;
assert.deepEqual(bindings.filter(x=>x.issuerPlayerId===owner.id).map(x=>x.boundPlayerId),firstGrant.selected);
});

// Build each later paid grant's signed pending and completed checkpoints separately.
// No live MatchSession is shared between cases; preserve full replay and signed restore validation.
function openNextRulerGrant(input: ReturnType<typeof firstRulerGrant>, ownerId:string, seat:number, auth: ReturnType<typeof openMorgan>['auth']) {
const latest=restoreMatchSession(input.snapshot,auth);
const bindings=latest.state.abilityRuntime!.rulerSealBindings!.filter(x=>x.issuerPlayerId===ownerId);
assert.deepEqual(bindings.map(x=>x.boundPlayerId),input.selected);
advanceAbilityPhase(latest.state,'action',latest.state.round.roundNumber+1);
latest.state.round.prioritySeat=seat;
playRuler(latest,ownerId);
const act=latest.getPlayerView(ownerId).legalActions.find(x=>x.type==='activate_ability'&&x.abilityId==='sc-morgan-3.ruler-binding');
assert(act);
const open=latest.dispatchPlayerAction(ownerId,act);
assert(open.ok,JSON.stringify(open.rejection));
return { ...input, snapshot:latest.serializeSession(false) };
}

function completeNextRulerGrant(input: ReturnType<typeof firstRulerGrant>, ownerId:string, auth: ReturnType<typeof openMorgan>['auth']) {
const latest=restoreMatchSession(input.snapshot,auth);
const choice=latest.getPlayerView(ownerId).pendingDecision!;
assert(choice);
assert.equal(choice.min,2);
assert.equal(choice.max,2);
assert.equal(choice.candidates.includes(ownerId),false);
assert.equal(choice.candidates.some(x=>input.selected.includes(x)),false);
const ids=choice.candidates.slice(0,2);
assert.equal(ids.length,2);
const other=latest.state.players.find(q=>q.id!==ownerId)!.id;
const take=(selectedIds:string[],actor=ownerId)=>latest.dispatchPlayerAction(actor,{type:'choose_target',decisionId:choice.id,selectedIds});
assert.equal(take(ids,other).ok,false);
assert.equal(take([ids[0]!,ids[0]!]).ok,false);
assert.equal(take([ownerId,ids[0]!]).ok,false);
assert.equal(take(ids).ok,true);
return { ...input, selected:[...input.selected,...ids], snapshot:latest.serializeSession(false) };
}

describe('later paid ruler rotation', () => {
let secondOpened: ReturnType<typeof openNextRulerGrant>;
let secondGrant: ReturnType<typeof completeNextRulerGrant>;
beforeAll(() => { secondOpened=openNextRulerGrant(firstGrant,fixture.owner.id,fixture.owner.seat,fixture.auth); });
beforeAll(() => { secondGrant=completeNextRulerGrant(secondOpened,fixture.owner.id,fixture.auth); });

it('second round binds two new targets and restores the exact four bindings', () => {
const { owner, auth }=fixture;
const again=restoreMatchSession(secondGrant.snapshot,auth);
const bindings=again.state.abilityRuntime!.rulerSealBindings!.filter(x=>x.issuerPlayerId===owner.id);
assert.deepEqual(bindings.map(x=>x.boundPlayerId),secondGrant.selected);
assert.equal(new Set(bindings.map(x=>x.boundPlayerId)).size,4);
});

describe('final paid pair and printed game limit', () => {
let thirdOpened: ReturnType<typeof openNextRulerGrant>;
beforeAll(() => { thirdOpened=openNextRulerGrant(secondGrant,fixture.owner.id,fixture.owner.seat,fixture.auth); });

it('third pair completes all six targets; a fourth use is refused', () => {
const { owner, auth }=fixture;
const thirdGrant=completeNextRulerGrant(thirdOpened,owner.id,auth);
const latest=restoreMatchSession(thirdGrant.snapshot,auth);
const allBindings=latest.state.abilityRuntime!.rulerSealBindings!.filter(b=>b.issuerPlayerId===owner.id);
assert.deepEqual(allBindings.map(b=>b.boundPlayerId),thirdGrant.selected);
assert.equal(allBindings.length,6);
assert.equal(new Set(allBindings.map(b=>b.boundPlayerId)).size,6);
advanceAbilityPhase(latest.state,'action',latest.state.round.roundNumber+1);
latest.state.round.prioritySeat=owner.seat;
seedPaidRulerPlay(latest.state,owner.id,'servant.morgan.skill.sc-morgan-3');
assert.equal(latest.getPlayerView(owner.id).legalActions.some(x=>x.type==='activate_ability'&&x.abilityId==='sc-morgan-3.ruler-binding'),false);
assert.equal(latest.dispatchPlayerAction(owner.id,thirdGrant.ruling).ok,false);
console.log('PASS real seven-seat Morgan setup, ordinary seal, signed S3 least-bound rotation, three uses, and rejected fourth use');
});
});
});
});
