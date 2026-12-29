import {beforeAll,describe,expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {eventPoolLossObligations,validEventPoolLossForRestore} from '../../src/ability/event-pool-loss-obligation';
import {initializeActionTurns} from '../../src/ability/round-ledgers';
import {advanceAbilityPhase} from '../../src/ability/interpreter';
import {finishOpening,referenceSevenMasters,humans} from '../acceptance/seven-roster-test-helpers';
import {listEventRuleCandidates,moveEventRuleCandidates} from '../../src/ability/event-rule';

const AUTH={persistenceSecret:'mozart-print-contract',persistenceScope:'mozart-print-contract'};
const owner='servant.mozart',requiem=owner+'.skill.sc-mozart-2';
describe('native production Requiem signed evidence',()=>{
let pendingSnapshot:ReturnType<ReturnType<typeof createMatchSession>['serializeSession']>;
let settledSnapshot:typeof pendingSnapshot;
beforeAll(()=>{
  const session=createMatchSession({...AUTH,seed:20261228,eventPoolId:'event-set.witch_on_the_holy_night',startingMasterIds:referenceSevenMasters,
    startingServantIds:['servant.mozart','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans});
  finishOpening(session);
  const s=session.state;
  const p=s.players[0]!;
  expect(p.servantCardId).toBe(owner);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill').map(c=>c.definitionId)).toEqual(expect.arrayContaining([1,2,3].map(n=>owner+'.skill.sc-mozart-'+n)));
  const deck=s.cards.filter(c=>c.ownerPlayerId===p.id&&['hand','deck','discard'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').map(c=>c.definitionId).sort();
  expect(deck).toEqual(['card.cardq1','card.cardq2','card.cardq2','card.carda1','card.carda1','card.carda2','card.carda3','card.carda3','card.carda4','basic.luck','basic.luck','basic.preparation'].sort());
  s.players.forEach((pl,i)=>{pl.locationId=i<2?'miyama_town':i<4?'shinto':'magic_workshop';pl.mana=10;pl.vp=50;});
  s.round.activePhase='action';s.round.prioritySeat=1;
  initializeActionTurns(s);
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===requiem)!;
  const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')??s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&c.definitionId==='card.carda1')!;
  basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  const action=(cmd:Parameters<typeof session.dispatchPlayerAction>[1])=>{const result=session.dispatchPlayerAction('p1',cmd);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
  action({type:'skip_normal_move'});action({type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false});
  action({type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:false});action({type:'confirm_staged_attack'});
  expect(eventPoolLossObligations(s)).toHaveLength(1);
  expect(s.abilityRuntime!.revealedServants).toContain('p1');
  const pending=restoreMatchSession(session.serializeSession(),AUTH);
  expect(eventPoolLossObligations(pending.state)).toEqual(eventPoolLossObligations(s));
  pendingSnapshot=session.serializeSession();

  const t=pending.state;
  t.eventPlacements=[];t.currentSituationModifiers=[];t.currentSituationCardId='situation.turning_point';
  const pick=listEventRuleCandidates(t,t.abilityRuntime!.pack,['event_deck']).find(c=>c.eventCardId==='event.witch_on_the_holy_night.winter_morning')!;
  expect(moveEventRuleCandidates(t,t.abilityRuntime!.pack,[pick.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'})).toHaveLength(1);
  const actual=t.cards.find(c=>c.instanceId===source.instanceId)!;
  actual.zone='skill';actual.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  t.abilityRuntime!.cardState[actual.instanceId]!.active=false;
  for(const actor of ['p2','p4']){
    const atk=t.cards.find(c=>c.ownerPlayerId===actor&&['hand','deck'].includes(c.zone)&&t.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
    atk.zone='attack_area';atk.visibility={scope:'public'};
    t.abilityRuntime!.cardState[atk.instanceId]={active:true,faceDown:false,playedRound:t.round.roundNumber,permanentPowerBonus:30};
  }
  t.round.activePhase='battle';t.round.prioritySeat=1;t.round.startingSeat=1;
  for(let n=0;n<30&&t.round.activePhase==='battle';n++){
    const pass=pending.passPriority(pending.projectToClientState().priorityPlayerId!);
    expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
  }
  expect(t.round.activePhase).toBe('round_end');
  expect(eventPoolLossObligations(t)).toEqual([]);
  const penalties=t.abilityRuntime!.events.filter(e=>e.abilityId==='sc-mozart-2.dies-irae'&&e.resource==='victory_points');
  expect(penalties.map(e=>[e.playerId,e.delta])).toEqual([['p1',-2]]);
  const eventBattle=pending.battleHistory.find(b=>b.battlefieldId==='miyama_town')!;
  const emptyBattle=pending.battleHistory.find(b=>b.battlefieldId==='shinto')!;
  expect(eventBattle.battleEventEffectiveVp).toBe(2);
  expect(eventBattle.competitionVpPool).toBeGreaterThan(0);
  expect(emptyBattle.eventVpPool).toBeGreaterThan(0);
  expect(emptyBattle.battleEventEffectiveVp).toBe(0);
  const restored=restoreMatchSession(pending.serializeSession(),AUTH);
  expect(restored.state.abilityRuntime!.events.filter(e=>e.abilityId==='sc-mozart-2.dies-irae'&&e.resource==='victory_points').map(e=>[e.playerId,e.delta])).toEqual([['p1',-2]]);
  for(const viewer of ['p1','p2','spectator:mozart']) expect(JSON.stringify(restored.projectToClientState(viewer))).not.toContain('battleEventEffectiveVp');
  settledSnapshot=pending.serializeSession();
});
it.each(['forged','pending','arm-event','arm-witness'] as const)('rejects altered pending receipt: %s',mutation=>{
  const bad=restoreMatchSession(pendingSnapshot,AUTH);
  const r=bad.state.abilityRuntime!;
  if(mutation==='forged'){
    r.usedAbilities['event-pool-loss:forged']=bad.state.round.roundNumber;
  }else if(mutation==='pending'){
    for(const key of Object.keys(r.usedAbilities))if(key.startsWith('event-pool-loss:'))delete r.usedAbilities[key];
  }else if(mutation==='arm-event'){
    r.events=r.events.filter(e=>e.type!=='event_pool_loss_armed');
  }else{
    r.processedEvents=r.processedEvents.filter(id=>!id.startsWith('event-pool-loss:arm:'));
  }
  expect(()=>restoreMatchSession(bad.serializeSession(),AUTH),mutation).toThrow();
});
it('native deck, actual paid Requiem, terminal deduction, and privacy survive signed restore',()=>{
  expect(pendingSnapshot).toBeDefined();
  expect(settledSnapshot).toBeDefined();
});
it('keeps exact native settled play proof across actual next round and rejects historical round rebinding',()=>{
  const room=restoreMatchSession(settledSnapshot,AUTH),round=room.state.round.roundNumber;
  expect((room as unknown as {startNextRound():boolean}).startNextRound()).toBe(true);
  expect(room.state.round.roundNumber).toBe(round+1);
  expect(eventPoolLossObligations(room.state)).toEqual([]);
  const restored=restoreMatchSession(room.serializeSession(),AUTH),r=restored.state.abilityRuntime!;
  expect(r.events.filter(e=>e.type==='event_pool_loss_play_committed')).toHaveLength(1);
  const arm=r.events.find(e=>e.type==='event_pool_loss_armed')!,consume=r.events.find(e=>e.type==='event_pool_loss_consumed')!;
  const old=arm.details!.proof!,tuple=JSON.parse(old.slice('event-pool-loss:'.length));
  tuple[3]='p2';const changed='event-pool-loss:'+JSON.stringify(tuple);
  for(const e of [arm,consume]){e.playerId='p2';e.visibility='p2';e.details!.proof=changed;}
  for(const kind of ['arm','consume']){
    const idx=r.processedEvents.indexOf('event-pool-loss:'+kind+':'+old);
    expect(idx).toBeGreaterThanOrEqual(0);r.processedEvents[idx]='event-pool-loss:'+kind+':'+changed;
  }
  expect(()=>restoreMatchSession(restored.serializeSession(),AUTH)).toThrow();
});
it.each(['history','snapshot','both','native-log','delete-consume'] as const)('rejects altered settled receipt: %s',mutation=>{
    const bad=restoreMatchSession(settledSnapshot,AUTH);
    const b=bad.battleHistory.find(row=>row.battlefieldId==='miyama_town')!;
    const r=bad.state.abilityRuntime!;
    const proof=Object.values(r.trustedBattleResultSnapshots??{}).find(row=>row.battlefieldId==='miyama_town')!;
    const log=bad.state.log.find(row=>row.message==='scored:miyama_town'&&row.type==='battle_scored')!;
    expect(b.battleEventEffectiveVp).toBe(2);
    expect(proof.battleEventEffectiveVp).toBe(2);
    expect(log.payload?.battleEventEffectiveVp).toBe(2);
    if(mutation==='history'||mutation==='both')b.battleEventEffectiveVp=99;
    if(mutation==='snapshot'||mutation==='both')proof.battleEventEffectiveVp=99;
    if(mutation==='native-log')log.payload!.battleEventEffectiveVp=99;
    if(mutation==='delete-consume')r.events=r.events.filter(e=>e.type!=='event_pool_loss_consumed');
    expect(()=>restoreMatchSession(bad.serializeSession(),AUTH),mutation).toThrow();
});
});

it('actual Nursery restart retains first Requiem duty, lawful replay creates a second, and renewed event loss consumes each once',()=>{
  let room=createMatchSession({...AUTH,seed:12,eventPoolId:'event-set.witch_on_the_holy_night',
    startingMasterIds:referenceSevenMasters,startingServantIds:['servant.mozart','servant.nursery','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans});
  finishOpening(room);
  function ready(){
    const s=room.state,r=s.abilityRuntime!;
    r.responseWindows=[];r.hostRequests=[];delete r.pendingDecision;delete r.pendingBattleStart;
    s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
    const origin=s.modeState?.atalantaOpeningOrigin;
    s.modeState=origin===undefined?{}:{atalantaOpeningOrigin:origin};
    for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'magic_workshop';p.mana=35;p.vp=50;}
    advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);
  }
  function play(actor:string,def:string){
    const s=room.state;
    s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
    const source=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===def)!;
    expect(source.zone).toBe('skill');
    const hand=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!;
    expect(hand).toBeDefined();
    const commands:Parameters<typeof room.dispatchPlayerAction>[1][]=[
      {type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false},
      {type:'stage_attack_card',cardInstanceId:hand.instanceId,faceDown:true},{type:'confirm_staged_attack'}
    ];
    for(const command of commands){const result=room.dispatchPlayerAction(actor,command);expect(result.ok,JSON.stringify({command,rejection:result.rejection})).toBe(true);expect(result.events.some(e=>e.type==='event_pool_loss_play_committed')).toBe(false);}
    return source.instanceId;
  }
  ready();
  const first=play('p1',requiem);
  const beforeOtherPlay=new Set(room.state.abilityRuntime!.processedEvents);
  play('p2','servant.nursery.skill.sc-nursery-1');
  const unrelatedPlay=room.state.abilityRuntime!.processedEvents.find(id=>/^play-[1-9]\d*$/.test(id)&&!beforeOtherPlay.has(id));
  expect(unrelatedPlay).toBeTruthy();
  const round=room.state.round.roundNumber;
  room.state.abilityRuntime!.cardState[first]!.permanentPowerBonus=30;
  expect(eventPoolLossObligations(room.state)).toHaveLength(1);
  advanceAbilityPhase(room.state,'battle',round);
  (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(room.state.round).toMatchObject({activePhase:'preparation',roundNumber:round});
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='round_restarted_from_preparation')).toBe(true);
  expect(eventPoolLossObligations(room.state)).toHaveLength(1);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='event_pool_loss_consumed')).toHaveLength(0);
  room=restoreMatchSession(room.serializeSession(),AUTH);
  const restarted=room.serializeSession();
  const assertPlayProofPrivate=()=>{
    for(const viewer of ['p1','p2','spectator:mozart'])expect(JSON.stringify(room.projectToClientState(viewer))).not.toContain('event_pool_loss_play_committed');
  };
  assertPlayProofPrivate();
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='event_pool_loss_play_committed')).toHaveLength(1);
  for(const mutation of ['missing-play-proof','duplicate-play-proof','missing-historical-event','wrong-restart-boundary'] as const){
    const bad=restoreMatchSession(restarted,AUTH),r=bad.state.abilityRuntime!;
    const index=r.events.findIndex(e=>e.type==='event_pool_loss_play_committed'),playProof=r.events[index]!;
    expect(index).toBeGreaterThanOrEqual(0);
    const w='event-pool-loss:play:'+JSON.stringify([playProof.details!.proof,playProof.details!.ownerId]);
    expect(r.processedEvents).toContain(w);
    if(mutation==='missing-play-proof'){
      r.events.splice(index,1);r.processedEvents=r.processedEvents.filter(k=>k!==w);
    }else if(mutation==='duplicate-play-proof'){
      r.events.splice(index,0,structuredClone(playProof));
    }else if(mutation==='missing-historical-event'){
      r.processedEvents=r.processedEvents.filter(k=>k!==playProof.triggerEventId);
    }else{
      const tuple=JSON.parse(playProof.details!.proof!.slice('event-pool-loss:'.length));
      tuple[7]=r.events.findIndex(e=>e.type==='round_restarted_from_preparation');
      expect(tuple[7]).toBeGreaterThan(index);
      playProof.details!.proof='event-pool-loss:'+JSON.stringify(tuple);
      r.processedEvents[r.processedEvents.indexOf(w)]='event-pool-loss:play:'+JSON.stringify([playProof.details!.proof,playProof.details!.ownerId]);
    }
    expect(()=>restoreMatchSession(bad.serializeSession(),AUTH),mutation).toThrow();
  }
  // A genuine post-restart receipt cannot be rebound to another actor or unrelated actual play.
  const incorrectlyRestored:string[]=[];
  for(const mutation of ['historical-actor','historical-play'] as const){
    const bad=restoreMatchSession(restarted,AUTH),r=bad.state.abilityRuntime!;
    const arm=r.events.find(e=>e.type==='event_pool_loss_armed')!;
    const oldProof=arm.details!.proof!;
    const tuple=JSON.parse(oldProof.slice('event-pool-loss:'.length));
    expect(tuple[1]).toBe(first);expect(tuple[3]).toBe('p1');
    if(mutation==='historical-actor'){
      tuple[3]='p2';arm.playerId='p2';arm.visibility='p2';
    }else{
      expect(tuple[6]).not.toBe(unrelatedPlay);
      tuple[6]=unrelatedPlay;arm.triggerEventId=unrelatedPlay;
    }
    const proof='event-pool-loss:'+JSON.stringify(tuple);
    arm.details!.proof=proof;
    expect(r.usedAbilities[oldProof]).toBe(round);
    delete r.usedAbilities[oldProof];r.usedAbilities[proof]=round;
    const previousWitness='event-pool-loss:arm:'+oldProof;
    const witnessIndex=r.processedEvents.indexOf(previousWitness);
    expect(witnessIndex).toBeGreaterThanOrEqual(0);
    r.processedEvents[witnessIndex]='event-pool-loss:arm:'+proof;
    const forged=bad.serializeSession();
    try { restoreMatchSession(forged,AUTH); incorrectlyRestored.push(mutation); } catch { /* strict rejection */ }
  }
  expect(incorrectlyRestored).toEqual([]);
  ready();
  const replay=play('p1',requiem);
  expect(replay).toBe(first);
  assertPlayProofPrivate();
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='event_pool_loss_play_committed')).toHaveLength(2);
  const played=eventPoolLossObligations(room.state);
  expect(played).toHaveLength(2);
  expect(new Set(played.map(o=>o.restartIndex)).size).toBe(2);
  expect(new Set(played.map(o=>o.playEventId)).size).toBe(2);
  room.state.abilityRuntime!.cardState[replay]!.permanentPowerBonus=30;
  const s=room.state;
  const event=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(c=>c.eventCardId==='event.witch_on_the_holy_night.winter_morning')!;
  expect(moveEventRuleCandidates(s,s.abilityRuntime!.pack,[event.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'})).toHaveLength(1);
  room=restoreMatchSession(room.serializeSession(),AUTH);
  advanceAbilityPhase(room.state,'battle',round);
  room.state.round.prioritySeat=room.state.players[0]!.seat;
  for(let step=0;step<55&&room.state.round.activePhase==='battle';step++){
    const r=room.state.abilityRuntime!;
    const actor=r.pendingDecision?.controllerId??r.responseWindows[0]?.controllerId??room.projectToClientState().priorityPlayerId!;
    const actions=room.getPlayerView(actor).legalActions;
    const pick=actions.find(a=>a.type==='choose_target'),decline=actions.find(a=>a.type==='decline_this_window');
    const result=pick?room.dispatchPlayerAction(actor,{type:'choose_target',decisionId:pick.decisionId,selectedIds:pick.candidates.slice(0,pick.min)}):decline?room.dispatchPlayerAction(actor,decline):room.passPriority(actor);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  expect(room.state.round.activePhase).toBe('round_end');
  expect(Object.values(room.state.abilityRuntime!.trustedBattleResultSnapshots??{}).some(b=>b.loserIds.includes('p2')&&b.battleEventEffectiveVp===2)).toBe(true);
  expect(eventPoolLossObligations(room.state)).toHaveLength(0);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='event_pool_loss_consumed')).toHaveLength(2);
  const penalties=(s:typeof room.state)=>s.abilityRuntime!.events.filter(e=>e.abilityId==='sc-mozart-2.dies-irae'&&e.resource==='victory_points'&&e.playerId==='p2').map(e=>e.delta);
  expect(penalties(room.state)).toEqual([-2,-2]);
  const attempts=room.state.log.filter(row=>row.type==='battle_resolved'&&row.message==='battlefield:miyama_town');
  const scored=room.state.log.filter(row=>row.type==='battle_scored'&&row.message==='scored:miyama_town');
  expect(attempts.map(row=>row.payload?.battleEventEffectiveVp)).toEqual([0,2]);
  expect(scored.map(row=>row.payload?.battleEventEffectiveVp)).toEqual([2]);
  const final=room.serializeSession();
  const invalid=final.replaySnapshots.filter(cp=>!validEventPoolLossForRestore(cp.state));
  expect(invalid.map(cp=>({id:cp.checkpointId,round:cp.state.round,uses:cp.state.abilityRuntime?.usedAbilities,receipts:cp.state.abilityRuntime?.events.filter(e=>e.type.startsWith('event_pool_loss_'))}))).toEqual([]);
  room=restoreMatchSession(final,AUTH);
  assertPlayProofPrivate();
  expect(penalties(room.state)).toEqual([-2,-2]);
},30000);