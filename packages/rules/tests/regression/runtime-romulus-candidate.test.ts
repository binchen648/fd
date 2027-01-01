import { createOpponentCloseToOnePersistenceSecret, createOpponentCloseToOnePersistenceScope } from '../../src/ability/opponent-close-to-one-authority';
import { describe, expect, it } from 'vitest';
import { createPostOpeningSession, referenceSevenMasters, humans } from '../acceptance/seven-roster-test-helpers';
import { processAbilityEvent, initializeActionTurns, restoreMatchSession } from '../../src/index';
import { disarmedByRomulus, hasRome, validRomulusLedger } from '../../src/ability/romulus-state';
import { advanceAbilityPhase, calculateCardPower, dispatchAbilityCommand } from '../../src/ability/interpreter';
import { statusesOf } from '../../src/ability/status';
import { HeuristicPolicy } from '../../src/ai/heuristic-policy';

const restoreOptions={};
const S1='p1-servant.romulus.skill.sc-romulus-1', S2='p1-servant.romulus.skill.sc-romulus-2', S3='p1-servant.romulus.skill.sc-romulus-3';
function setup(nursery=false,opponent='servant.drake',auth: {persistenceSecret?:string;persistenceScope?:string}={}){
  // The three existing physical seat scenarios must not depend on the current production catalog.
  if ((nursery && opponent!=='servant.drake') || (!nursery && opponent!=='servant.drake' && opponent!=='servant.medea')) throw new Error('Unknown Romulus fixture roster');
  const session=nursery
    ? createPostOpeningSession({...auth,seed:21,preserveRosterOrder:true,randomizeInitialSeats:false,startingMasterIds:referenceSevenMasters,startingServantIds:['servant.romulus','servant.drake','servant.nursery','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:humans})
    : opponent==='servant.medea'
      ? createPostOpeningSession({...auth,seed:21,preserveRosterOrder:true,randomizeInitialSeats:false,startingMasterIds:referenceSevenMasters,startingServantIds:['servant.romulus','servant.medea','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:humans})
      : createPostOpeningSession({...auth,seed:21,preserveRosterOrder:true,randomizeInitialSeats:false,startingMasterIds:referenceSevenMasters,startingServantIds:['servant.romulus','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:humans});
  const s=session.state;
  expect(s.players[0]!.servantCardId).toBe('servant.romulus');
  for (const p of s.players) {p.mana=12;p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';}
  s.round.activePhase='action';s.round.prioritySeat=1;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{}};
  initializeActionTurns(s);
  for(const id of [S1,S2,S3]) expect(s.cards.find(c=>c.instanceId===id)).toBeDefined();
  return {s,session};
}
function active(s:ReturnType<typeof setup>['s'],id:string){
 const c=s.cards.find(c=>c.instanceId===id)!;c.zone='attack_area'; c.visibility={scope:'public'};
 s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
}
function actualPlay(session:ReturnType<typeof setup>['session'],id:string,actor='p1') {
  const s=session.state;s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
  for (const action of [{type:'skip_normal_move' as const},{type:'stage_attack_card' as const,cardInstanceId:id}]) {
    const result=dispatchAbilityCommand(s,actor,action);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  const supplement=session.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'))!;
  expect(supplement).toBeDefined();
  expect(dispatchAbilityCommand(s,actor,supplement).ok).toBe(true);
  expect(dispatchAbilityCommand(s,actor,{type:'confirm_staged_attack'}).ok).toBe(true);
  expect(s.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:id,faceDown:false}));
}
describe('Romulus production roster real shared consumer boundaries',()=>{
  it('production AI completes the regular play step without stalling',()=>{
    const {s,session}=setup();
    expect(dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).ok).toBe(true);
    Object.assign(session,{humanPlayerIds:humans.slice(1),aiPolicy:new HeuristicPolicy()});
    for(let i=0;i<12&&session.getPlayerView('p1').actionTurn?.regularPlay!=='complete';i++)expect(session.stepAiOnce().acted).toBe(true);
    expect(session.getPlayerView('p1').actionTurn?.regularPlay).toBe('complete');
  });
  it('uses the formal S3 movement after real play and rejects workshop',()=>{
    const {s,session}=setup();actualPlay(session,S3);
    const use=dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:S3,abilityId:'sc-romulus-3.move'});
    expect(use.ok,JSON.stringify(use.rejection)).toBe(true);
    const decision=session.getPlayerView('p1').pendingDecision!;
    expect(decision).toBeDefined();
    expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:decision.id,selectedIds:['magic_workshop']}).ok).toBe(false);
    expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:decision.id,selectedIds:['shinto']}).ok).toBe(true);
    expect(s.players[0]!.locationId).toBe('shinto');
  });
  it('normal entry event grants disarm and denies normal attack',()=>{
    const {s,session}=setup();s.players[0]!.locationId='shinto';actualPlay(session,S1);
    const p2=s.players[1]!;p2.locationId='magic_workshop';s.round.prioritySeat=p2.seat;
    const move=dispatchAbilityCommand(s,'p2',{type:'normal_move',locationId:'shinto'});
    expect(move.ok,JSON.stringify(move.rejection)).toBe(true);
    expect(disarmedByRomulus(s,'p2')).toBe(true);
    const card=s.cards.find(x=>x.ownerPlayerId==='p2'&&x.zone==='hand')!;
    expect(dispatchAbilityCommand(s,'p2',{type:'play_card',cardInstanceId:card.instanceId}).ok).toBe(false);
    expect(statusesOf(s).filter(x=>x.id==='romulus_disarmed')).toHaveLength(1);
    const restored=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),restoreOptions);
    expect(disarmedByRomulus(restored.state,'p2')).toBe(true);
    expect(validRomulusLedger(restored.state)).toBe(true);
    const raw=(state:typeof s)=>(state as unknown as {activeStatuses:Array<Record<string,unknown>>}).activeStatuses;
    const fake=structuredClone(restored.state);raw(fake)[0]!.sourceEventId=fake.abilityRuntime!.processedEvents.find(id=>!id.startsWith('romulus:'))!;
    expect(validRomulusLedger(fake)).toBe(false);
    // A complete status/receipt/observation triple cannot rebind a real move to
    // an unrelated processed event, or fabricate an invalidation of a live row.
    const badEntry=structuredClone(restored.state), rt=badEntry.abilityRuntime!;
    const entry=rt.processedEvents.find(k=>k.startsWith('romulus:entry:'))!;
    const parts=JSON.parse(entry.slice('romulus:entry:'.length));
    const unrelated=rt.processedEvents.find(k=>!k.startsWith('romulus:')&&k!==parts[3])!;
    parts[3]=unrelated;
    const wrongEntry='romulus:entry:'+JSON.stringify(parts);
    rt.processedEvents[rt.processedEvents.indexOf(entry)]=wrongEntry;
    raw(badEntry)[0]!.sourceEventId=unrelated;
    const observed=rt.events.find(e=>e.type==='romulus_disarm_granted'&&e.details?.receipt===entry)!;
    observed.triggerEventId=unrelated;observed.details!.receipt=wrongEntry;
    expect(validRomulusLedger(badEntry)).toBe(false);
    const falseRelease=structuredClone(restored.state), release='romulus:release:'+entry;
    falseRelease.abilityRuntime!.processedEvents.push(release);
    const realEntry=falseRelease.abilityRuntime!.events.find(e=>e.type==='romulus_disarm_granted'&&e.details?.receipt===entry)!;
    falseRelease.abilityRuntime!.events.push({...realEntry,type:'romulus_disarm_released',details:{...realEntry.details,receipt:release}});
    raw(falseRelease).splice(0);
    expect(validRomulusLedger(falseRelease)).toBe(false);
    const noTarget=structuredClone(restored.state);delete raw(noTarget)[0]!.targetPlayerId;
    expect(validRomulusLedger(noTarget)).toBe(false);
    const noRow=structuredClone(restored.state);raw(noRow).splice(0);expect(validRomulusLedger(noRow)).toBe(false);
    // The originating player leaves and later returns; the opponent did not enter again.
    s.round.prioritySeat=s.players[0]!.seat;
    const seal=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId.endsWith('.command-spell'))!;
    for(const to of ['miyama_town','shinto'] as const){
      const used=dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:seal.instanceId,abilityId:'command-spell.free-move'});
      expect(used.ok,JSON.stringify(used.rejection)).toBe(true);
      const d=s.abilityRuntime!.pendingDecision!;
      expect(d.candidates).toContain(to);
      const chosen=dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[to]});
      expect(chosen.ok,JSON.stringify(chosen.rejection)).toBe(true);
      expect(disarmedByRomulus(s,'p2')).toBe(false);expect(validRomulusLedger(s)).toBe(true);
    }
    expect(s.abilityRuntime!.processedEvents.filter(k=>k.startsWith('romulus:release:'))).toHaveLength(1);
    expect(validRomulusLedger(restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),restoreOptions).state)).toBe(true);
  });
  it('real Nursery restart releases disarm without reviving on later phase entry',()=>{
    const {s,session}=setup(true);s.players[0]!.locationId='shinto';actualPlay(session,S1);
    s.round.prioritySeat=s.players[1]!.seat;
    expect(dispatchAbilityCommand(s,'p2',{type:'normal_move',locationId:'shinto'}).ok).toBe(true);
    expect(disarmedByRomulus(s,'p2')).toBe(true);
    s.players[2]!.locationId='miyama_town';s.players[3]!.locationId='miyama_town';
    actualPlay(session,'p3-servant.nursery.skill.sc-nursery-1','p3');
    actualPlay(session,'p4-servant.artoria-alt.skill.sc-artoria-alt-1','p4');
    s.round.activePhase='battle';
    (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    expect(s.round.activePhase).toBe('preparation');
    expect(disarmedByRomulus(s,'p2')).toBe(false);
    expect(s.abilityRuntime!.processedEvents.filter(k=>k.startsWith('romulus:release:'))).toHaveLength(1);
    expect(validRomulusLedger(s)).toBe(true);
    expect(validRomulusLedger(restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),restoreOptions).state)).toBe(true);
  });
  it('keeps an already established Rome grant through the next round and real Nursery restart',()=>{
    const first=setup(true);actualPlay(first.session,S2);first.s.round.activePhase='battle';first.s.players[1]!.locationId='miyama_town';
    (first.session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    expect(hasRome(first.s,'p2')).toBe(true);
    const session=restoreMatchSession(JSON.parse(JSON.stringify(first.session.serializeSession())),restoreOptions),s=session.state;
    for(const w of [...s.abilityRuntime!.responseWindows])expect(dispatchAbilityCommand(s,w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
    s.round.roundNumber=2;s.round.activePhase='action';s.round.prioritySeat=3;s.battleResults=[];initializeActionTurns(s);
    for(const p of s.players){p.mana=12;p.locationId=p.id==='p3'||p.id==='p4'?'miyama_town':'magic_workshop';}
    actualPlay(session,'p3-servant.nursery.skill.sc-nursery-1','p3');
    actualPlay(session,'p4-servant.artoria-alt.skill.sc-artoria-alt-1','p4');
    s.round.activePhase='battle';(session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    expect(s.round.activePhase).toBe('preparation');expect(s.round.roundNumber).toBe(2);
    expect(hasRome(s,'p2')).toBe(true);expect(validRomulusLedger(s)).toBe(true);
    const restored=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),restoreOptions);
    expect(hasRome(restored.state,'p2')).toBe(true);expect(validRomulusLedger(restored.state)).toBe(true);
  });
  it('settled actual battle winner grants Rome and deduplicates exact result',()=>{
    const {s,session}=setup();actualPlay(session,S2);s.round.activePhase='battle';
    s.players[1]!.locationId='miyama_town';
    const p1=s.players[0]!,p2=s.players[1]!;
    (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    expect(hasRome(s,p2.id)).toBe(true);
    const proof=Object.values(s.abilityRuntime!.trustedBattleResultSnapshots??{}).find(x=>x.winners.includes(p1.id)&&x.loserIds.includes(p2.id))!;
    expect(proof).toBeDefined();
    const restored=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),restoreOptions);
    expect(hasRome(restored.state,p2.id)).toBe(true);
    expect(validRomulusLedger(restored.state)).toBe(true);
    const raw=(state:typeof s)=>(state as unknown as {activeStatuses:Array<Record<string,unknown>>}).activeStatuses;
    const drop=structuredClone(restored.state);raw(drop).splice(raw(drop).findIndex(row=>row.id==='romulus_rome'),1);
    expect(validRomulusLedger(drop)).toBe(false);
    const noTarget=structuredClone(restored.state);delete raw(noTarget).find(row=>row.id==='romulus_rome')!.targetPlayerId;
    expect(validRomulusLedger(noTarget)).toBe(false);
    const fake=setup();actualPlay(fake.session,S3);fake.s.round.activePhase='battle';fake.s.players[1]!.locationId='miyama_town';
    (fake.session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    const ordinary=Object.values(fake.s.abilityRuntime!.trustedBattleResultSnapshots??{}).find(x=>x.winners.includes('p1')&&x.loserIds.includes('p2'))!;
    expect(ordinary).toBeDefined();expect(hasRome(fake.s,'p2')).toBe(false);
    (fake.s as unknown as {activeStatuses:unknown[]}).activeStatuses=[{...raw(restored.state).find(row=>row.id==='romulus_rome')!,sourceEventId:ordinary.resultId+':win:p1'}];
    expect(validRomulusLedger(fake.s)).toBe(false);
    const falseGrant='romulus:grant:'+JSON.stringify([1,S2,'p2',ordinary.resultId+':win:p1',ordinary.battlefieldId]);
    fake.s.abilityRuntime!.processedEvents.push(falseGrant);
    expect(validRomulusLedger(fake.s)).toBe(false);
    const realGrant=restored.state.abilityRuntime!.events.find(e=>e.type==='romulus_rome_granted')!;
    fake.s.abilityRuntime!.events.push({...realGrant,triggerEventId:ordinary.resultId+':win:p1',battlefieldId:ordinary.battlefieldId,details:{...realGrant.details,receipt:falseGrant}});
    expect(validRomulusLedger(fake.s)).toBe(false);
    const before=p1.vp;
    processAbilityEvent(s,{...proof,id:proof.resultId+':win:'+p1.id,type:'after_controller_wins_battle',playerId:p1.id,battleResult:{winners:proof.winners,loserIds:proof.loserIds}});
    expect(p1.vp).toBe(before);
    // Use independently restored copies of the genuine Roman grant for next battle fixtures.
    const save=JSON.parse(JSON.stringify(session.serializeSession()));
    for(const close of [false,true]) {
      const next=restoreMatchSession(structuredClone(save),restoreOptions), n=next.state;
      for(const w of [...n.abilityRuntime!.responseWindows]) {
        expect(dispatchAbilityCommand(n,w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
      }
      n.round.roundNumber=2; n.round.activePhase='battle'; n.round.prioritySeat=1;
      n.battleResults=[];
      n.players[0]!.locationId='magic_workshop'; n.players[1]!.locationId='miyama_town';
      for(const p of n.players.slice(2))p.locationId='magic_workshop';
      active(n,S2);
      if(close)n.abilityRuntime!.cardState[S2]!.active=false;
      const at=n.abilityRuntime!.events.length;
      (next as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
      const awards=n.abilityRuntime!.events.slice(at).filter(e=>e.abilityId==='sc-romulus-2.rome-victory'&&e.resource==='victory_points');
      expect(awards.map(e=>[e.playerId,e.delta])).toEqual(close?[]:[['p1',1],['p2',1]]);
      expect(hasRome(n,'p2')).toBe(true);
    }
    const boost=restoreMatchSession(structuredClone(save),restoreOptions).state;
    for(const w of [...boost.abilityRuntime!.responseWindows]) expect(dispatchAbilityCommand(boost,w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
    boost.round.roundNumber=2;boost.round.activePhase='battle';boost.round.prioritySeat=1;
    boost.players[0]!.locationId='miyama_town';boost.players[1]!.locationId='magic_workshop';
    active(boost,S1);active(boost,S3);
    const use={type:'activate_ability' as const,cardInstanceId:S1,abilityId:'sc-romulus-1.rome-skill-power'};
    expect(dispatchAbilityCommand(boost,'p1',use).ok).toBe(false);
    boost.players[1]!.locationId='miyama_town';
    const old=calculateCardPower(boost,S3).value;
    const used=dispatchAbilityCommand(boost,'p1',use);
    expect(used.ok,JSON.stringify(used.rejection)).toBe(true);
    expect(calculateCardPower(boost,S3).value).toBe(old+4);
  });
  it('restores an established Rome grant while the real losing Medea choice is still pending',()=>{
    const auth={persistenceSecret:'romulus-pending-result-contract',persistenceScope:'romulus-pending-result-contract'};
    const {s,session}=setup(false,'servant.medea',auth);
    s.players[1]!.locationId='miyama_town';
    // Bounded later-battle fixture: a native Rule Breaker has been removed;
    // its recovery decision below is opened only by the actual paid S1 play,
    // actual combat declaration and canonical losing-battle trigger.
    const removed=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.medea.skill.sc-medea-np')!;
    const medea=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.medea.skill.sc-medea-1')!;
    expect(removed).toBeDefined();expect(medea).toBeDefined();
    removed.zone='removed_from_game';removed.visibility={scope:'public'};
    actualPlay(session,S2);
    actualPlay(session,medea.instanceId,'p2');
    advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=2;
    const declaration=dispatchAbilityCommand(s,'p2',{type:'activate_ability',cardInstanceId:medea.instanceId,abilityId:'sc-medea-1.declare'});
    expect(declaration.ok,JSON.stringify(declaration.rejection)).toBe(true);
    s.round.prioritySeat=1;
    (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    expect(session.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual(['p1']);
    expect(hasRome(s,'p2')).toBe(true);
    const r=s.abilityRuntime!,cursor=r.pendingPostScoringCursor!,pending=r.pendingDecision!;
    expect(cursor).toBeDefined();expect(r.pendingPostBattleEvents?.[0]?.id).toBe(cursor.rootId);
    expect(pending?.context.abilityId).toBe('sc-medea-1.recover-1');expect(pending.controllerId).toBe('p2');
    expect(pending.candidates).toContain(removed.instanceId);
    const grantEvent=cursor.rootId+':win:p1';
    expect(r.processedEvents).toContain(grantEvent);
    expect(r.events.filter(e=>e.type==='romulus_rome_granted')).toHaveLength(1);
    expect(session.logs.filter(log=>log.type==='battle_result_event_dispatched'&&log.message===cursor.rootId)).toHaveLength(0);
    const saved=session.serializeSession();
    for(const mutate of [
      (snapshot:typeof saved)=>{delete snapshot.state.abilityRuntime!.pendingPostScoringCursor;},
      (snapshot:typeof saved)=>{snapshot.state.abilityRuntime!.pendingPostScoringCursor!.rootId='forged-root';},
      (snapshot:typeof saved)=>{snapshot.state.round.roundNumber++;},
      (snapshot:typeof saved)=>{const rt=snapshot.state.abilityRuntime!;rt.processedEvents=rt.processedEvents.filter(id=>id!==grantEvent);},
    ]){
      const forged=structuredClone(saved);mutate(forged);
      expect(()=>restoreMatchSession(forged,auth)).toThrow(/Invalid MatchSession (snapshot|state) container/);
    }
    const restored=restoreMatchSession(saved,auth);
    expect(hasRome(restored.state,'p2')).toBe(true);expect(validRomulusLedger(restored.state)).toBe(true);
    const d=restored.state.abilityRuntime!.pendingDecision!;
    const chosen=restored.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:[removed.instanceId]});
    expect(chosen.ok,JSON.stringify(chosen.rejection)).toBe(true);
    restored.runUntilHumanInputOrStop();
    expect(restored.state.cards.find(c=>c.instanceId===removed.instanceId)?.zone).toBe('skill');
    expect(restored.state.abilityRuntime!.pendingPostScoringCursor).toBeUndefined();
    expect(restored.logs.filter(log=>log.type==='battle_result_event_dispatched'&&log.message===cursor.rootId)).toHaveLength(1);
    expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='romulus_rome_granted')).toHaveLength(1);
    const settled=restored.serializeSession();
    expect(hasRome(restoreMatchSession(settled,auth).state,'p2')).toBe(true);
    const missingCompletion=structuredClone(settled);
    missingCompletion.logs=missingCompletion.logs.filter(log=>!(log.type==='battle_result_event_dispatched'&&log.message===cursor.rootId));
    expect(()=>restoreMatchSession(missingCompletion,auth)).toThrow(/Invalid MatchSession (snapshot|state) container/);
  });
});

it.each([false,true])('keeps the native Romulus entry ledger consistent after real Astolfo close-to-one (closed=%s)',closed=>{
  const auth={persistenceSecret:createOpponentCloseToOnePersistenceSecret(),persistenceScope:createOpponentCloseToOnePersistenceScope()};
  let session=createPostOpeningSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,
    seed:21,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.romulus','servant.astolfo','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
  const s=session.state;
  Object.assign(s.round,{activePhase:'action',startingSeat:1,prioritySeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],currentSituationIsClimax:false,terrainAssignments:{shinto:['p1','p2']}});
  for(const p of s.players){p.mana=20;p.vp=20;p.locationId=p.id==='p1'||p.id==='p2'?'shinto':p.id==='p7'?'recon':'magic_workshop';}
  const send=(who:string,command:Parameters<typeof session.dispatchPlayerAction>[1])=>{
    const result=session.dispatchPlayerAction(who,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  function pair(actor:string,skill:string){
    const basic=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='card.cardb1'&&['hand','deck'].includes(c.zone))!;
    expect(basic).toBeDefined();
    if(basic.zone==='deck'){
      const spare=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!;
      expect(spare).toBeDefined();spare.zone='deck';basic.zone='hand';
      for(const c of [basic,spare])c.visibility={scope:'owner_only',ownerPlayerId:actor};
    }
    s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
    send(actor,{type:'skip_normal_move'});
    for(const cardInstanceId of [skill,basic.instanceId])send(actor,{type:'stage_attack_card',cardInstanceId,faceDown:false});
    send(actor,{type:'confirm_staged_attack'});
    expect(s.abilityRuntime!.attackPlayFacts).toEqual(expect.arrayContaining([skill,basic.instanceId].map(instanceId=>expect.objectContaining({instanceId,playerId:actor,faceDown:false}))));
    return basic.instanceId;
  }
  initializeActionTurns(s);
  const flute='p2-servant.astolfo.skill.sc-astolfo-1';
  const keep=pair('p1',S1);
  pair('p2',flute);
  s.round.prioritySeat=s.players.find(p=>p.id==='p3')!.seat;
  send('p3',{type:'normal_move',locationId:'shinto'});
  expect(disarmedByRomulus(s,'p3')).toBe(true);
  expect(disarmedByRomulus(s,'p2')).toBe(false);
  expect(validRomulusLedger(s)).toBe(true);
  const entry=s.abilityRuntime!.processedEvents.find(x=>x.startsWith('romulus:entry:'))!;
  expect(entry).toBeDefined();
  const release='romulus:release:'+entry;
  advanceAbilityPhase(s,'battle',s.round.roundNumber);
  if(closed){
    s.round.prioritySeat=s.players.find(p=>p.id==='p2')!.seat;
    send('p2',{type:'activate_ability',cardInstanceId:flute,abilityId:'panic-flute-close-to-one'});
    const d=s.abilityRuntime!.pendingDecision!;
    expect(d.controllerId).toBe('p1');expect(d.candidates).toContain(S1);expect(d.candidates).toContain(keep);
    send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[keep]});
    expect(s.cards.find(c=>c.instanceId===S1)?.zone).toBe('skill');
    expect(s.abilityRuntime!.cardState[S1]?.active).toBe(false);
    expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[keep]}).ok).toBe(false);
    expect(s.abilityRuntime!.events.filter(e=>e.type==='opponent_card_closed_to_one'&&e.cardInstanceId===S1)).toHaveLength(1);
  }
  expect(disarmedByRomulus(s,'p3')).toBe(!closed);
  expect(statusesOf(s).filter(x=>x.id==='romulus_disarmed'&&x.targetPlayerId==='p3')).toHaveLength(closed?0:1);
  expect(s.abilityRuntime!.processedEvents.filter(x=>x===release)).toHaveLength(closed?1:0);
  const cause='romulus:release-cause:'+JSON.stringify([entry,'source-exit']);
  expect(s.abilityRuntime!.processedEvents.filter(x=>x===cause)).toHaveLength(closed?1:0);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='romulus_disarm_released'&&e.details?.receipt===release)).toHaveLength(closed?1:0);
  expect(validRomulusLedger(s)).toBe(true);
  session=restoreMatchSession(session.serializeSession(),auth);
  expect(validRomulusLedger(session.state)).toBe(true);
  expect(disarmedByRomulus(session.state,'p3')).toBe(!closed);
  expect(session.state.abilityRuntime!.processedEvents.filter(x=>x===release)).toHaveLength(closed?1:0);
  expect(session.state.abilityRuntime!.processedEvents.filter(x=>x===cause)).toHaveLength(closed?1:0);
  session=restoreMatchSession(session.serializeSession(),auth);
  expect(session.state.abilityRuntime!.events.filter(e=>e.type==='romulus_disarm_released'&&e.details?.receipt===release)).toHaveLength(closed?1:0);
});
