import {it,expect} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {COLD_MASTER,COLD_SOURCE,COLD_STORE,COLD_PUBLIC,COLD_RECEIPT} from '../../src/ability/shishigou-cold-storage';
import {committedTableObservation} from '../../src/projection/committed-table-observations';
import {finishOpeningSession} from '../../../../e2e/support/fixed-roster-fixture';
const auth={persistenceSecret:'cold-public-audit',persistenceScope:'cold-public-audit'};
it('actual native cold storage must announce the anonymous public removal durably once',()=>{
 const m=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,startingMasterIds:['master.shishigou','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.muramasa','servant.astolfo','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],manualAiSteps:true,eventPoolId:'event-set.midsummer',offlineReplaySnapshots:'none'});
 finishOpeningSession(m);const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],currentSituationIsClimax:false});advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;s.players[0]!.locationId='magic_workshop';s.players[0]!.mana=16;
 expect(s.players[0]!.masterCardId).toBe(COLD_MASTER);
 const send=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction('p1',cmd);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);return r;};
 const secret=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 expect(secret).toBeDefined();send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:secret.instanceId,faceDown:true});
 const supplement=m.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==secret.instanceId)!;
 send(supplement);send({type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=s.players[0]!.seat;
 send({type:'activate_ability',cardInstanceId:'p1-'+COLD_SOURCE,abilityId:COLD_STORE});
 const p=s.abilityRuntime!.pendingDecision!;const idx=p.context.selections.coldStorageBoundIds!.indexOf(secret.instanceId);expect(idx).toBeGreaterThanOrEqual(0);
 const baseline=m.projectToClientState('spectator:cold-audit').logs.length;
 send({type:'choose_target',decisionId:p.id,selectedIds:[p.candidates[idx]!]});
 expect(s.cards.find(c=>c.instanceId===secret.instanceId)).toMatchObject({zone:'removed_from_game',visibility:{scope:'hidden_until_trigger'}});
 expect(s.abilityRuntime!.events.filter(e=>e.type===COLD_PUBLIC)).toHaveLength(1);
 expect(s.abilityRuntime!.events.filter(e=>e.type===COLD_RECEIPT)).toHaveLength(1);
 const restored=restoreMatchSession(m.serializeSession(),auth);
 const expected=[{kind:'cold_storage_card_removed',actor:'p1',count:1}];
 const viewerIds=['p1','p2','spectator:cold-audit'];
 const facts=(room:typeof m,viewer:string)=>room.projectToClientState(viewer).logs.slice(baseline)
  .flatMap(l=>Array.isArray(l.payload?.tableJournal)?l.payload.tableJournal:[]);
 for(const viewer of viewerIds){
  const live=m.projectToClientState(viewer),replayed=restored.projectToClientState(viewer);
  expect(facts(m,viewer)).toEqual(expected);expect(facts(restored,viewer)).toEqual(expected);
  const visual=(live.recentVisualEvents??[]).filter(e=>e.kind==='card_zone_transition'&&e.actorPlayerId==='p1'&&e.transitionKind==='remove_from_game'&&e.fromZone==='attack_area');
  expect(visual).toHaveLength(1);expect(visual[0]).not.toHaveProperty('cardInstanceId');
  expect((replayed.recentVisualEvents??[]).filter(e=>e.kind==='card_zone_transition'&&e.actorPlayerId==='p1'&&e.transitionKind==='remove_from_game')).toEqual([]);
  for(const rows of [facts(m,viewer),facts(restored,viewer),visual,live.logs.slice(baseline),replayed.logs.slice(baseline)]){
    expect(JSON.stringify(rows)).not.toContain(secret.instanceId);expect(JSON.stringify(rows)).not.toContain(secret.definitionId);
  }
 }
 expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:p.id,selectedIds:[p.candidates[idx]!]}).ok).toBe(false);
 expect(facts(restored,'spectator:cold-audit')).toEqual(expected);
 const receipt=s.abilityRuntime!.events.find(e=>e.type===COLD_PUBLIC)!;
 expect(committedTableObservation(s,receipt)).toEqual(expected[0]);
 for(const forged of [{...receipt,cardInstanceId:secret.instanceId},{...receipt,movedCount:2},{...receipt,sourceCardId:secret.instanceId},
   {...receipt,playerId:'p2'},{...receipt,details:{slot:p.candidates[idx]}},{...receipt,roundNumber:2},{...receipt,visibility:'p1'}]){
  expect(committedTableObservation(s,forged)).toBeUndefined();
 }
 const internal=s.abilityRuntime!.events.find(e=>e.type===COLD_RECEIPT)!;
 expect(committedTableObservation(s,internal)).toBeUndefined();
 // A row with public shape but missing authoritative physical proof is not enough.
 const unproven=structuredClone(s);
 unproven.abilityRuntime!.events=unproven.abilityRuntime!.events.filter(e=>e.type!==COLD_RECEIPT);
 expect(committedTableObservation(unproven,receipt)).toBeUndefined();
 // The next real round retains the old anonymous row without another animation.
 const native=restored as unknown as {resolveBattlePhase():void;finalizeStandardRoundEnd():void;startNextRound():boolean};
 native.resolveBattlePhase();native.finalizeStandardRoundEnd();expect(native.startNextRound()).toBe(true);finishOpeningSession(restored);
 expect(restored.state.round.roundNumber).toBe(2);
 for(const viewer of viewerIds)expect(facts(restored,viewer).filter(f=>f.kind==='cold_storage_card_removed')).toEqual(expected);
 expect(committedTableObservation(restored.state,receipt)).toEqual(expected[0]);
 const nextSaved=restoreMatchSession(restored.serializeSession(),auth);
 for(const viewer of viewerIds)expect(facts(nextSaved,viewer).filter(f=>f.kind==='cold_storage_card_removed')).toEqual(expected);
},20000);
