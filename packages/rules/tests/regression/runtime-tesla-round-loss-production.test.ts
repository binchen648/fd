import { expect, it } from 'vitest';
import { restoreMatchSession, advanceAbilityPhase } from '../../src/index';
import { grantMana, loseMana, spendMana } from '../../src/core/rule-overrides';
import { roundTotalPowerAdjustment } from '../../src/ability/outer-god-life';
import { movePlayer } from '../../src/core/movement';
import { committedFaceUpAttackPlayIndex } from '../../src/ability/attack-entry-facts';
import { hasSakuraCorruptedChalice } from '../../src/ability/sakura-master';
import { MatchSession, type DoIncrementalHistory } from '../../src/match-session';
import { hmacSha256Hex, sha256Hex } from '../../src/ability/portable-sha256';
import { deriveBattleParticipantsFromState } from '../../src/core/combat-resolver';
import { createPostOpeningSession, referenceSevenServants, referenceSevenMasters, dispatch } from '../acceptance/seven-roster-test-helpers';

const sourceDefinition = 'servant.tesla.skill.sc-tesla-2';
const ability = 'sc-tesla-2.lose-all-power';
const auth={persistenceSecret:'tesla-loss-round-proof',persistenceScope:'tesla-loss-round-proof'};
function playTesla(masterId:string=referenceSevenMasters[0]) {
  const session = createPostOpeningSession({ ...auth, seed: 20261228, preserveRosterOrder: true,
    startingMasterIds: [masterId,...referenceSevenMasters.slice(1)], startingServantIds: ['servant.tesla', ...referenceSevenServants.slice(1)],
    humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'production_executable' });
  const state = session.state;
  const actor = state.players.find(p => p.servantCardId === 'servant.tesla')!;
  const source = state.cards.find(c => c.definitionId === sourceDefinition && c.ownerPlayerId === actor.id)!;
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: actor.seat };
  state.eventPlacements = []; state.currentSituationModifiers = [];
  actor.locationId = 'miyama_town'; actor.mana = 12;
  // Real non-payment loss before the declaration is not counted.
  expect(loseMana(state, actor.id, 1).actualAmount).toBe(1);
  spendMana(state,actor.id,1);
  expect(roundTotalPowerAdjustment(state, actor.id)).toBe(0);
  dispatch(session, actor.id, { type: 'skip_normal_move' });
  dispatch(session, actor.id, { type: 'stage_attack_card', cardInstanceId: source.instanceId, faceDown: false });
  const hand = session.getPlayerView(actor.id).legalActions.find(a => a.type === 'stage_attack_card' && a.faceDown && state.cards.some(c => c.instanceId === a.cardInstanceId && c.zone === 'hand'));
  if (hand?.type === 'stage_attack_card') dispatch(session, actor.id, hand);
  dispatch(session, actor.id, { type: 'confirm_staged_attack' });
  return { session, actorId: actor.id, sourceId: source.instanceId };
}
function restored(session: ReturnType<typeof createPostOpeningSession>) {
  return restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { ...auth, restorePackKind: 'production_executable' });
}
function cold(session:ReturnType<typeof createPostOpeningSession>) {
  const staged=session.stageDoIncremental();
  try {
    const {hot,append}=staged.snapshot();
    expect(hot.state.abilityRuntime!.events).toEqual([]);
    expect(hot.state.abilityRuntime!.processedEvents).toEqual([]);
    const archive:DoIncrementalHistory={
      logs:[...session.logs,...append.logs],replay:[...session.replay,...append.replay],battles:[...session.battleHistory,...append.battles],
      nativeLogs:[...session.state.log,...append.nativeLogs],runtimeEvents:[...session.state.abilityRuntime!.events,...append.runtimeEvents],
      processedUpdates:[{kind:'replace',ids:[...session.state.abilityRuntime!.processedEvents]},...append.processedUpdates],
    };
    const streams=['logs','replay','battles','runtimeEvents','nativeLogs','processedUpdates'] as const;
    const ledger=Object.fromEntries(streams.map(stream=>{
      let root='0'.repeat(64),count=0;
      for(const record of archive[stream])root=sha256Hex(JSON.stringify(['fd-do/ordered-stream/v1',stream,++count,root,record]));
      return [stream,{count,root}];
    })) as Record<keyof DoIncrementalHistory,{count:number;root:string}>;
    const context={roomId:'test-tesla-native',generation:'test-generation',packId:sha256Hex(JSON.stringify(staged.pack)),
      revision:hot.state.abilityRuntime!.revision,parent:{sequence:0,tip:'0'.repeat(64)},head:{sequence:1,tip:hot.mac},ledger};
    const proof={context,mac:hmacSha256Hex(auth.persistenceSecret,JSON.stringify(['fd-do/native-archive/v1',context,hot.mac]))};
    return MatchSession.openDoBoundary(JSON.parse(JSON.stringify(hot)),staged.pack,JSON.parse(JSON.stringify(archive)),auth.persistenceSecret,proof);
  } finally {staged.discard();}
}

it('adds the actual mana lost by native Tesla play to aggregate power, not the printed single card', () => {
  const { session, actorId, sourceId } = playTesla();
  const state = session.state;
  const actor = state.players.find(p => p.id === actorId)!;
  expect(actor.mana).toBe(0);
  expect(roundTotalPowerAdjustment(state, actorId)).toBe(10);
  const receipt = state.abilityRuntime!.events.filter(e => e.type === 'controller_mana_lost_for_round_power' && e.sourceCardId === sourceId);
  expect(receipt).toHaveLength(1);
  expect(receipt[0]).toMatchObject({ abilityId: ability, playerId: actorId, delta: -10, before:10, after:0, roundPower:{before:0,after:10} });
  const [participant] = deriveBattleParticipantsFromState(state, actor.locationId!, [actorId]);
  expect(participant?.totalPower).toBe(13);
  for (const viewer of [actorId, 'p2', 'spectator']) {
    const projected = session.getClientProjection(viewer).view;
    expect(projected.cards.find(c => c.instanceId === sourceId)?.currentPower).toBe(3);
    expect(projected.battlePowerBreakdownsByPlayer?.[actorId]?.basePower).toBe(13);
    expect(projected.players.find(p => p.id === actorId)?.totalPower).toBe(projected.battlePowerBreakdownsByPlayer?.[actorId]?.effectivePower);
  }
  expect(roundTotalPowerAdjustment(restored(session).state, actorId)).toBe(10);
  const reopened=cold(session);
  expect(roundTotalPowerAdjustment(reopened.state,actorId)).toBe(10);
  grantMana(reopened.state,actorId,2,{source:'generic'});
  spendMana(reopened.state,actorId,1);
  expect(roundTotalPowerAdjustment(reopened.state,actorId)).toBe(11);
});
it('counts actual subsequent payments and actual capped losses this round, including after restore', () => {
  const { session, actorId } = playTesla();
  const resumed = restored(session);
  const s = resumed.state;
  grantMana(s, actorId, 5, {source:'generic'});
  spendMana(s, actorId, 1);
  expect(roundTotalPowerAdjustment(s,actorId)).toBe(11);
  expect(loseMana(s,actorId,2).actualAmount).toBe(2);
  expect(roundTotalPowerAdjustment(s,actorId)).toBe(13);
  expect(loseMana(s,actorId,5).actualAmount).toBe(2);
  expect(roundTotalPowerAdjustment(s,actorId)).toBe(15);
  expect(loseMana(s,actorId,1).actualAmount).toBe(0);
  expect(roundTotalPowerAdjustment(s,actorId)).toBe(15);
  const again = restored(resumed);
  expect(roundTotalPowerAdjustment(again.state,actorId)).toBe(15);
  advanceAbilityPhase(again.state, 'round_start', again.state.round.roundNumber + 1);
  expect(roundTotalPowerAdjustment(again.state,actorId)).toBe(0);
  grantMana(again.state,actorId,2,{source:'generic'});
  expect(loseMana(again.state,actorId,1).actualAmount).toBe(1);
  expect(roundTotalPowerAdjustment(again.state,actorId)).toBe(0);
});
it.each([false,true])('resolves both genuine Tesla plays before Alice Cyber Ghost; reverse staging=%s', reverse => {
  const session = createPostOpeningSession({ ...auth, seed: 20261228, preserveRosterOrder:true,
    startingMasterIds:['master.alice', ...referenceSevenMasters.slice(1)],
    startingServantIds:['servant.tesla', ...referenceSevenServants.slice(1)],
    humanPlayerId:'p1', humanPlayerIds:['p1','p2','p3'], restorePackKind:'production_executable' });
  const s=session.state, actor=s.players.find(p=>p.servantCardId==='servant.tesla')!;
  expect(actor.masterCardId).toBe('master.alice');
  s.round={roundNumber:1,activePhase:'action',prioritySeat:actor.seat};
  s.eventPlacements=[];s.currentSituationModifiers=[];
  actor.locationId='miyama_town';actor.mana=8;
  const other=s.players.find(p=>p.id!==actor.id)!;
  other.locationId='miyama_town';other.mana=4;
  const s2=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId===sourceDefinition)!;
  const s3=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='servant.tesla.skill.sc-tesla-3')!;
  dispatch(session,actor.id,{type:'skip_normal_move'});
  for(const source of reverse?[s3,s2]:[s2,s3])dispatch(session,actor.id,{type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false});
  dispatch(session,actor.id,{type:'confirm_staged_attack'});
  expect(s.abilityRuntime!.events.some(e=>e.type==='multi_presence_post_play_mana_lost'&&e.playerId===actor.id)).toBe(false);
  const drain=s.abilityRuntime!.events.find(e=>e.type==='controller_mana_lost_for_round_power'&&e.sourceCardId===s2.instanceId);
  expect(drain).toMatchObject({before:3,after:0,delta:-3,roundPower:{before:0,after:8}});
  expect(s.abilityRuntime!.cardState[s2.instanceId]?.paidManaOnPlay).toBe(0);
  expect(s.abilityRuntime!.cardState[s3.instanceId]?.paidManaOnPlay).toBe(5);
  expect(s.abilityRuntime!.attackPlayFacts!.filter(f=>[s2.instanceId,s3.instanceId].includes(f.instanceId))).toHaveLength(2);
  expect(s.players.find(p=>p.id===actor.id)!.mana).toBe(0);
  expect(s.players.find(p=>p.id===other.id)!.mana).toBe(6);
  expect(roundTotalPowerAdjustment(s,actor.id)).toBe(8);
  expect(deriveBattleParticipantsFromState(s,actor.locationId!,[actor.id])[0]?.totalPower).toBe(23);
  expect(s.abilityRuntime!.pendingAfterPlayBatches).toBeUndefined();
  expect(roundTotalPowerAdjustment(restored(session).state,actor.id)).toBe(8);
});

it('waits for a genuine Alice split-field Tesla S3 on-play choice before finishing the batch tail',()=>{
  const session=createPostOpeningSession({...auth,seed:20261228,preserveRosterOrder:true,
    startingMasterIds:['master.alice',...referenceSevenMasters.slice(1)],startingServantIds:['servant.tesla',...referenceSevenServants.slice(1)],
    humanPlayerIds:['p1','p2','p3'],restorePackKind:'production_executable'});
  const s=session.state,actor=s.players[0]!;
  s.round={roundNumber:1,activePhase:'advance',prioritySeat:actor.seat};s.eventPlacements=[];s.currentSituationModifiers=[];
  actor.locationId='miyama_town';actor.mana=8;
  for(const p of s.players.slice(1)){p.locationId='magic_workshop';p.mana=4;}
  s.players[1]!.locationId='shinto';
  const alice=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='master.alice.skill.s1')!;
  dispatch(session,actor.id,{type:'activate_ability',cardInstanceId:alice.instanceId,abilityId:'alice.s1.deploy'});
  dispatch(session,actor.id,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['shinto']});
  s.round={roundNumber:1,activePhase:'action',prioritySeat:actor.seat};
  const s2=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId===sourceDefinition)!;
  const s3=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='servant.tesla.skill.sc-tesla-3')!;
  dispatch(session,actor.id,{type:'skip_normal_move'});
  for(const c of [s3,s2])dispatch(session,actor.id,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  dispatch(session,actor.id,{type:'confirm_staged_attack'});
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.context.abilityId).toBe('sc-tesla-3.on-play-grant');expect(d.candidates).toContain('shinto');
  expect(s.abilityRuntime!.pendingAfterPlayBatches).toHaveLength(1);
  expect(roundTotalPowerAdjustment(s,actor.id)).toBe(8);
  expect(s.abilityRuntime!.events.some(e=>e.type==='multi_presence_post_play_mana_lost')).toBe(false);
  const reopened=cold(session);
  expect(reopened.state.abilityRuntime!.pendingAfterPlayBatches).toHaveLength(1);
  expect(reopened.getClientProjection('p2').view.pendingDecision).toBeUndefined();
  const staged=reopened.stageDoIncremental();
  dispatch(staged.candidate,actor.id,{type:'choose_target',decisionId:d.id,selectedIds:['shinto']});
  expect(staged.snapshot().hot.state.abilityRuntime!.pendingAfterPlayBatches).toBeUndefined();
  const m=staged.publish();
  expect(m.state.players[1]!.mana).toBe(6);
  expect(m.state.abilityRuntime!.pendingAfterPlayBatches).toBeUndefined();
  expect(m.state.abilityRuntime!.events.some(e=>e.type==='multi_presence_post_play_mana_lost')).toBe(false);
  expect(roundTotalPowerAdjustment(m.state,actor.id)).toBe(8);
});

it('waits for a native mandatory Scathach mode choice before applying Alice post-play loss',()=>{
  const session=createPostOpeningSession({...auth,seed:20261229,preserveRosterOrder:true,
    startingMasterIds:['master.alice',...referenceSevenMasters.slice(1)],startingServantIds:['servant.scathach',...referenceSevenServants.slice(1)],
    humanPlayerIds:['p1','p2','p3'],restorePackKind:'production_executable'});
  const s=session.state,actor=s.players[0]!;
  s.round={roundNumber:1,activePhase:'action',prioritySeat:actor.seat};s.eventPlacements=[];s.currentSituationModifiers=[];actor.locationId='miyama_town';actor.mana=10;
  const source=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='servant.scathach.skill.sc-scathach-1')!;
  dispatch(session,actor.id,{type:'skip_normal_move'});
  dispatch(session,actor.id,{type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false});
  const hand=session.getPlayerView(actor.id).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
  if(hand?.type==='stage_attack_card')dispatch(session,actor.id,hand);
  dispatch(session,actor.id,{type:'confirm_staged_attack'});
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.context.abilityId).toBe('sc-scathach-1.choose-mode');
  expect(s.players[0]!.mana).toBe(7);expect(s.abilityRuntime!.pendingAfterPlayBatches).toHaveLength(1);
  expect(s.abilityRuntime!.events.some(e=>e.type==='multi_presence_post_play_mana_lost')).toBe(false);
  // Signed malformed tail rows must fail closed even while a real on-play choice exists.
  for(const tamper of [
    (q:typeof session)=>{q.state.abilityRuntime!.pendingAfterPlayBatches![0]!.actualOwnPaidMana+=1;},
    (q:typeof session)=>{delete q.state.abilityRuntime!.pendingAfterPlayBatches;},
    (q:typeof session)=>{q.state.abilityRuntime!.pendingAfterPlayBatches![0]!.actualBatchPaidMana+=10;},
    (q:typeof session)=>{const r=q.state.abilityRuntime!;const key=Object.keys(r.usedAbilities).find(k=>k.startsWith('after-play-batch-witness:pending:'))!;r.usedAbilities[key.slice(0,-1)+(key.endsWith('0')?'1':'0')]=r.usedAbilities[key]!;},
    (q:typeof session)=>{q.state.abilityRuntime!.pendingAfterPlayBatches!.push(structuredClone(q.state.abilityRuntime!.pendingAfterPlayBatches![0]!));},
    (q:typeof session)=>{q.state.abilityRuntime!.pendingAfterPlayBatches![0]!.actorId='p2';},
    (q:typeof session)=>{q.state.abilityRuntime!.pendingAfterPlayBatches![0]!.attackFactEnd+=10;},
  ]){const bad=restored(session);tamper(bad);expect(()=>restored(bad)).toThrow();}
  const m=restored(session);
  dispatch(m,actor.id,{type:'choose_target',decisionId:d.id,selectedIds:['mode_2']});
  expect(m.state.abilityRuntime!.cardState[source.instanceId]?.values?.['selected-mode']).toBe(2);
  expect(m.state.players[0]!.mana).toBe(5);
  expect(m.state.abilityRuntime!.events.filter(e=>e.type==='multi_presence_post_play_mana_lost')).toHaveLength(1);
  expect(m.state.abilityRuntime!.pendingAfterPlayBatches).toBeUndefined();
  const publicWire=JSON.stringify(m.getClientProjection('p2'));
  expect(publicWire).not.toContain('after-play-batch-witness');expect(publicWire).not.toContain('pendingAfterPlayBatches');
  if(hand?.type==='stage_attack_card')expect(publicWire).not.toContain(hand.cardInstanceId);
  const badDone=restored(m), marker=Object.keys(badDone.state.abilityRuntime!.usedAbilities).find(k=>k.startsWith('after-play-batch-witness:completed:'))!;
  expect(marker).toBeDefined(); badDone.state.abilityRuntime!.usedAbilities[marker.replace(':1:after-card-batch-',':2:after-card-batch-')]=1;
  expect(()=>restored(badDone)).toThrow();
});

it('keeps the first native mandatory on-play decision when the second physical attack has an immediate on-play trigger',()=>{
  const session=createPostOpeningSession({...auth,seed:20261229,preserveRosterOrder:true,
    startingMasterIds:['master.bazett',...referenceSevenMasters.slice(1)],startingServantIds:['servant.scathach',...referenceSevenServants.slice(1)],
    humanPlayerIds:['p1','p2','p3'],restorePackKind:'production_executable'});
  const s=session.state,actor=s.players[0]!;
  s.round={roundNumber:1,activePhase:'action',prioritySeat:actor.seat};s.eventPlacements=[];s.currentSituationModifiers=[];actor.locationId='miyama_town';actor.mana=10;
  const first=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='servant.scathach.skill.sc-scathach-1')!;
  const second=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='master.bazett.skill.s2')!;
  dispatch(session,actor.id,{type:'skip_normal_move'});
  for(const c of [first,second])dispatch(session,actor.id,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  dispatch(session,actor.id,{type:'confirm_staged_attack'});
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.context.abilityId).toBe('sc-scathach-1.choose-mode');
  const m=restored(session);
  dispatch(m,actor.id,{type:'choose_target',decisionId:d.id,selectedIds:['mode_2']});
  expect(m.state.abilityRuntime!.cardState[first.instanceId]?.values?.['selected-mode']).toBe(2);
  expect(m.state.abilityRuntime!.events.filter(e=>e.type==='bazett_counter_armed'&&e.sourceCardId===second.instanceId)).toHaveLength(1);
});
it('rejects a duplicated or forged signed loss obligation instead of crediting a future debit',()=>{
  const {session}=playTesla();
  for(const tamper of [
    (m:typeof session)=>{m.state.abilityRuntime!.manaLossPowerObligations!.push({...m.state.abilityRuntime!.manaLossPowerObligations![0]!});},
    (m:typeof session)=>{m.state.abilityRuntime!.manaLossPowerObligations![0]!.playerId='p2';},
    (m:typeof session)=>{m.state.abilityRuntime!.manaLossPowerObligations![0]!.playOrdinal+=100;},
    (m:typeof session)=>{m.state.abilityRuntime!.manaLossPowerObligations![0]!.triggerEventId='nonexistent-event';},
    (m:typeof session)=>{m.state.abilityRuntime!.manaLossPowerObligations![0]!.round+=1;},
    (m:typeof session)=>{delete m.state.abilityRuntime!.manaLossPowerObligations;},
    (m:typeof session)=>{const r=m.state.abilityRuntime!,row=r.manaLossPowerObligations![0]!;row.triggerEventId=r.processedEvents.find(id=>id!==row.triggerEventId)!;},
    (m:typeof session)=>{const r=m.state.abilityRuntime!,k=Object.keys(r.usedAbilities).find(x=>x.startsWith('mana-loss-power-witness:established:'))!;r.usedAbilities[k.slice(0,-1)+(k.endsWith('0')?'1':'0')]=r.usedAbilities[k]!;},
  ]){
    const m=restored(session);tamper(m);expect(()=>restored(m)).toThrow();
  }
});
it('keeps the already-established round obligation after a closed source, not after round expiry',()=>{
  const {session,actorId,sourceId}=playTesla(), m=restored(session);
  // Bounded closed-source state, following the native play and its authenticated
  // occurrence; this test does not claim to exercise a separate close-card command.
  const source=m.state.cards.find(c=>c.instanceId===sourceId)!;
  source.zone='skill'; source.visibility={scope:'owner_only',ownerPlayerId:actorId};
  m.state.abilityRuntime!.cardState[sourceId]!.active=false;
  const closed=restored(m);
  grantMana(closed.state,actorId,2,{source:'generic'});
  spendMana(closed.state,actorId,1);
  expect(roundTotalPowerAdjustment(closed.state,actorId)).toBe(11);
});

it('does not convert zero real payment or prevented loss under the genuine Sakura corrupted chalice',()=>{
  const session=createPostOpeningSession({...auth,seed:20261230,preserveRosterOrder:true,
    startingMasterIds:['master.sakura',...referenceSevenMasters.slice(1)],startingServantIds:['servant.tesla',...referenceSevenServants.slice(1)],
    humanPlayerIds:['p1','p2','p3'],restorePackKind:'production_executable'});
  const s=session.state,actor=s.players[0]!;
  s.round.activePhase='cleanup';s.round.roundNumber=8;
  for(const p of s.players)p.vp=p.id===actor.id?1:5;
  advanceAbilityPhase(s,'round_end',8);
  expect(hasSakuraCorruptedChalice(s,actor.id)).toBe(true);
  advanceAbilityPhase(s,'round_start',9);
  const current=s.players[0]!;current.mana=10;current.locationId='miyama_town';
  s.round={roundNumber:9,activePhase:'action',prioritySeat:current.seat};s.eventPlacements=[];s.currentSituationModifiers=[];
  const s2=s.cards.find(c=>c.ownerPlayerId===current.id&&c.definitionId===sourceDefinition)!;
  const s3=s.cards.find(c=>c.ownerPlayerId===current.id&&c.definitionId==='servant.tesla.skill.sc-tesla-3')!;
  dispatch(session,current.id,{type:'skip_normal_move'});
  for(const c of [s2,s3])dispatch(session,current.id,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  dispatch(session,current.id,{type:'confirm_staged_attack'});
  expect(s.players[0]!.mana).toBe(10);expect(roundTotalPowerAdjustment(s,current.id)).toBe(0);
  spendMana(s,current.id,3);expect(loseMana(s,current.id,3).actualAmount).toBe(0);
  expect(s.players[0]!.mana).toBe(10);expect(roundTotalPowerAdjustment(s,current.id)).toBe(0);
});
it('consumes an actual paid normal-movement reducer debit once, without mutating the input state',()=>{
  const {session,actorId}=playTesla();
  const m=restored(session), s=m.state;
  for(const p of s.players)if(p.id!==actorId)p.locationId='magic_workshop';
  grantMana(s,actorId,5,{source:'generic'});
  const moved=movePlayer(s,{playerId:actorId,to:'shinto',movementKind:'normal'});
  expect(moved.moved,JSON.stringify(moved.reason)).toBe(true);
  expect(moved.manaSpent).toBeGreaterThan(0);
  expect(moved.nextState.players.find(p=>p.id===actorId)?.mana).toBe(5-moved.manaSpent);
  expect(roundTotalPowerAdjustment(moved.nextState,actorId)).toBe(10+moved.manaSpent);
  expect(roundTotalPowerAdjustment(s,actorId)).toBe(10);
});
it('counts a real Amakusa vassal normal-movement loan once for its Tesla leader, including signed resume',()=>{
  const {session,actorId}=playTesla('master.amakusa'), s=session.state;
  const leader=s.players.find(p=>p.id===actorId)!;
  const member=s.players.find(p=>p.id!==actorId&&s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[p.id]?.['amakusa.memberSeat']===leader.seat)!;
  expect(member).toBeDefined();
  for(const p of s.players)delete p.locationId;
  leader.locationId='shinto';member.locationId='miyama_town';member.mana=4;
  Object.assign(member,{commandSpells:2});
  grantMana(s,actorId,5,{source:'generic'});
  s.round.prioritySeat=member.seat;
  s.modeState={...s.modeState,currentSituationIsClimax:false,closedLocations:[],actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[member.id]:{movement:'pending',regularPlay:'pending'}}},
    terrainStateVersion:1,terrainAssignments:{miyama_town:[member.id,null]}};
  dispatch(session,member.id,{type:'normal_move',locationId:'shinto'});
  const entry=s.abilityRuntime!.pendingDecision!;
  expect(entry.target.id).toBe('amakusa-entry-confirm');
  dispatch(session,member.id,{type:'choose_target',decisionId:entry.id,selectedIds:['amakusa-entry-pay']});
  const loan=s.abilityRuntime!.pendingDecision!;
  expect(loan.target.id).toBe('amakusa-borrow-mana-payment');
  const m=restored(session);
  const cmd={type:'choose_target' as const,decisionId:loan.id,selectedIds:[actorId]};
  dispatch(m,member.id,cmd);
  expect(m.state.players.find(p=>p.id===actorId)?.mana).toBe(4);
  expect(m.state.players.find(p=>p.id===member.id)?.locationId).toBe('shinto');
  expect(roundTotalPowerAdjustment(m.state,actorId)).toBe(11);
  expect(m.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed'&&e.playerId===actorId)).toHaveLength(1);
  expect(m.dispatchPlayerAction(member.id,cmd).ok).toBe(false);
  const again=restored(m);
  expect(roundTotalPowerAdjustment(again.state,actorId)).toBe(11);
  expect(again.state.players.find(p=>p.id===actorId)?.mana).toBe(4);
});

it('rejects the illegal dark Tesla staging and never establishes a duty from legal dark hand play or later payment',()=>{
  const session=createPostOpeningSession({...auth,seed:20261228,preserveRosterOrder:true,
    startingMasterIds:referenceSevenMasters,startingServantIds:['servant.tesla',...referenceSevenServants.slice(1)],
    humanPlayerIds:['p1','p2','p3'],restorePackKind:'production_executable'});
  const s=session.state,actor=s.players[0]!,actorId=actor.id;
  const source=s.cards.find(c=>c.definitionId===sourceDefinition&&c.ownerPlayerId===actorId)!;
  s.round={roundNumber:1,activePhase:'action',prioritySeat:actor.seat};s.eventPlacements=[];s.currentSituationModifiers=[];
  actor.locationId='miyama_town';actor.mana=10;
  dispatch(session,actorId,{type:'skip_normal_move'});
  const rejected=session.dispatchPlayerAction(actorId,{type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:true});
  expect(rejected.ok).toBe(false);expect(rejected.rejection?.code).toBe('illegal_face_down');
  const hand=session.getPlayerView(actorId).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'))!;
  expect(hand).toBeDefined();dispatch(session,actorId,hand);
  const second=session.getPlayerView(actorId).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
  if(second)dispatch(session,actorId,second);
  dispatch(session,actorId,{type:'confirm_staged_attack'});
  expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.playerId===actorId&&f.faceDown)).toBe(true);
  expect(s.abilityRuntime!.manaLossPowerObligations??[]).toHaveLength(0);
  expect(roundTotalPowerAdjustment(s,actorId)).toBe(0);
  grantMana(s,actorId,3,{source:'generic'});spendMana(s,actorId,1);
  expect(loseMana(s,actorId,1).actualAmount).toBe(1);
  expect(s.abilityRuntime!.manaLossPowerObligations??[]).toHaveLength(0);
  expect(roundTotalPowerAdjustment(s,actorId)).toBe(0);
});
it('historical exact-index contract distinguishes repeated same-entity plays and excludes a dark occurrence',()=>{
  const {session,actorId,sourceId}=playTesla(),s=session.state;
  const facts=s.abilityRuntime!.attackPlayFacts!, original=facts.findIndex(f=>f.instanceId===sourceId);
  const real=facts[original]!;
  // Bounded reader contract, not a claim that Tesla can natively replay itself:
  // model a separate legal historical occurrence of the same physical card.
  const later=facts.push({...real})-1, dark=facts.push({...real,faceDown:true})-1;
  expect(committedFaceUpAttackPlayIndex(s,real,actorId,original)).toBe(original);
  expect(committedFaceUpAttackPlayIndex(s,real,actorId,later)).toBe(later);
  expect(committedFaceUpAttackPlayIndex(s,real,actorId,dark)).toBeUndefined();
  expect(committedFaceUpAttackPlayIndex(s,real,actorId)).toBe(later);
});
