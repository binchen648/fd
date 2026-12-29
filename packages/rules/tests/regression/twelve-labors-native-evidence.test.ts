import { hasTwelveLaborsLiveAttackEntry, hasCurrentRoundAttackEntry } from '../../src/ability/attack-entry-facts';
import { hasTimedAttackRetention, KAYNETH_RETAIN_ATTACK } from '../../src/ability/timed-attack-retention';
import { expect, it, vi } from 'vitest';
import { createPostOpeningSession, referenceSevenServants, humans } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase, calculateCardPower, initializeActionTurns } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { targetNativeLateServant } from '../acceptance/late-servant-seed';
import { isNativeTwelveLabors, twelveLaborsSourceKind, validTwelveLaborsForRestore } from '../../src/ability/twelve-labors';
import { validTemporaryAttackState } from '../../src/ability/temporary-attacks';
// These production-session contracts include multi-seat battle resolution and multiple signed restores.
vi.setConfig({testTimeout:30_000});
const ids = [1,2,3].map(i=>`p1-servant.herc.skill.sc-herc-${i}`);
it('actual production candidate genesis, played two sources, actual resolved loss and signed restore',()=>{
 const session=createPostOpeningSession({seed:821,startingServantIds:['servant.herc',...referenceSevenServants.slice(1)],preserveRosterOrder:true,humanPlayerIds:humans});
 let state=session.state; const p1=state.players[0]!,p2=state.players[1]!;
 expect(p1.servantCardId).toBe('servant.herc');
 for(const id of ids) expect(state.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
 expect(state.cards.filter(c=>c.ownerPlayerId===p1.id&&['hand','deck'].includes(c.zone))).toHaveLength(12);
 state.round.activePhase='action'; state.round.prioritySeat=p1.seat; state.eventPlacements=[];state.currentSituationModifiers=[];
 for(const p of state.players){p.locationId='magic_workshop';p.mana=12;p.vp=8;}
 p1.locationId=p2.locationId='miyama_town';
 expect(session.dispatchPlayerAction(p1.id,{type:'skip_normal_move'}).ok).toBe(true);
 for(const id of ids.slice(0,2)) {const x=session.dispatchPlayerAction(p1.id,{type:'stage_attack_card',cardInstanceId:id,faceDown:false});expect(x.ok,JSON.stringify(x.rejection)).toBe(true);}
 const confirmation=session.dispatchPlayerAction(p1.id,{type:'confirm_staged_attack'});expect(confirmation.ok,JSON.stringify(confirmation.rejection)).toBe(true);
 state=session.state; const r=state.abilityRuntime!;
 // Bound the battlefield after genuine play; use real physical opposing attack entities (not minted receipts).
 for(const c of state.cards.filter(c=>c.ownerPlayerId===p2.id&&['deck','hand'].includes(c.zone)).slice(0,8)) {c.zone='attack_area';c.visibility={scope:'public'};r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};}
 state.round.activePhase='battle';state.round.prioritySeat=p1.seat;
 for(let i=0;i<30&&session.state.cards.find(c=>c.instanceId===ids[0])?.zone!=='removed_from_game'&&session.state.round.activePhase==='battle';i++) {
   const priority=session.getClientProjection().priorityPlayerId;
   const result=session.passPriority(priority);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 state=session.state;
 const rows=state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted' && ids.slice(0,2).includes(e.sourceCardId??''));
 expect(rows.map(e=>[e.playerId,e.delta])).toEqual([['p1',3],['p2',-3],['p1',3],['p2',-3]]);
 expect(state.abilityRuntime!.events.filter(e=>e.type==='twelve_labors_loss_consumed')).toHaveLength(2);
 expect(state.cards.find(c=>c.instanceId===ids[0])?.zone).toBe('removed_from_game');
 expect(state.cards.find(c=>c.instanceId===ids[1])?.zone).toBe('removed_from_game');
 expect(calculateCardPower(state,ids[2]!).value).toBe(11);
 const omitted=restoreMatchSession(session.serializeSession());const o=omitted.state.abilityRuntime!;
 const first=o.events.find(e=>e.type==='twelve_labors_loss_consumed')!;first.details!.recipientIds=JSON.stringify([ids[2]]);
 expect(validTwelveLaborsForRestore(omitted.state)).toBe(false);expect(()=>restoreMatchSession(omitted.serializeSession())).toThrow();
 const fake=restoreMatchSession(session.serializeSession());const f=fake.state.abilityRuntime!;const real=f.events.find(e=>e.type==='twelve_labors_loss_consumed')!;
 f.abilityUsage['twelve-labors-consumed:'+JSON.stringify([ids[2],real.resultId])]=fake.state.round.roundNumber;
 f.events.push({...real,sourceCardId:ids[2],abilityId:'sc-herc-3.twelve-labors',details:{...real.details,sourceDefinitionId:'servant.herc.skill.sc-herc-3',recipientIds:'[]'}});
 expect(validTwelveLaborsForRestore(fake.state)).toBe(false);expect(()=>restoreMatchSession(fake.serializeSession())).toThrow();
 const deleted=restoreMatchSession(session.serializeSession());const d=deleted.state.abilityRuntime!;const removed=d.events.find(e=>e.type==='twelve_labors_loss_consumed')!;
 delete d.abilityUsage['twelve-labors-consumed:'+JSON.stringify([removed.sourceCardId,removed.resultId])];d.events=d.events.filter(e=>e!==removed);
 expect(validTwelveLaborsForRestore(deleted.state)).toBe(false);expect(()=>restoreMatchSession(deleted.serializeSession())).toThrow();
 for(const missing of ['visual_card_transition_committed','twelve_labors_attack_entered']){
   const tamper=restoreMatchSession(session.serializeSession());const tr=tamper.state.abilityRuntime!;
   tr.events=tr.events.filter(e=>!(e.type===missing&&e.cardInstanceId===ids[0]&&(missing!=='visual_card_transition_committed'||e.toZone==='removed_from_game')));
   expect(validTwelveLaborsForRestore(tamper.state)).toBe(false);expect(()=>restoreMatchSession(tamper.serializeSession())).toThrow();
 }
 const restored=restoreMatchSession(session.serializeSession());
 expect(calculateCardPower(restored.state,ids[2]!).value).toBe(11);
 restored.runUntilHumanInputOrStop();
 expect(restored.state.round.roundNumber).toBe(2);
 expect(calculateCardPower(restored.state,ids[2]!).value).toBe(11);
 const restoredAgain=restoreMatchSession(restored.serializeSession());
 expect(calculateCardPower(restoredAgain.state,ids[2]!).value).toBe(11);
});

function dispatch(session:ReturnType<typeof createPostOpeningSession>,playerId:string,cmd:Parameters<typeof session.dispatchPlayerAction>[1]) {
 const x=session.dispatchPlayerAction(playerId,cmd); expect(x.ok,JSON.stringify([cmd,x.rejection])).toBe(true);
}
function battle(session:ReturnType<typeof createPostOpeningSession>, loser:string, winner:string) {
 const s=session.state;
 for(const p of s.players) p.locationId=p.id===loser||p.id===winner?'miyama_town':'magic_workshop';
 for(const c of s.cards.filter(c=>c.ownerPlayerId===winner&&['deck','hand'].includes(c.zone)).slice(0,10)){
   c.zone='attack_area';c.visibility={scope:'public'};s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 advanceAbilityPhase(s,'battle');s.round.startingSeat=1;s.round.prioritySeat=7;
 expect(session.passPriority('p7').ok).toBe(true);
}
function realShinjiReplacement(){
 const session=targetNativeLateServant('servant.herc',77,seed=>{
 const session=createPostOpeningSession({seed,preserveRosterOrder:true,humanPlayerIds:humans,startingMasterIds:['master.shinji','master.sakura','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:referenceSevenServants});
 const s=session.state; advanceAbilityPhase(s,'action',7);s.round.prioritySeat=1;s.currentSituationModifiers=[];s.eventPlacements=[];
 for(const p of s.players){p.vp=p.id==='p2'?35:13;p.locationId='magic_workshop';}
 s.players[0]!.locationId='miyama_town';s.players[0]!.mana=6;s.players[0]!.commandSpells=1;
 dispatch(session,'p1',{type:'activate_ability',cardInstanceId:'p1-master.shinji.command-spell',abilityId:'command-spell.gain-mana'});
 const live=session.state;live.round.activePhase='battle';live.round.startingSeat=1;live.round.prioritySeat=7;for(const p of live.players)p.locationId='magic_workshop';
 return session;
 },session=>{expect(session.passPriority('p7').ok).toBe(true);});
 const after=session.state;expect(after.players[0]!.servantCardId).toBe('servant.herc');
 const generated=after.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId.startsWith('servant.herc.skill.'));expect(generated).toHaveLength(3);
 for(const c of generated){expect(isNativeTwelveLabors(after,c,'p1')).toBe(true);expect(calculateCardPower(after,c.instanceId).value).toBe(5);}
 for(const audience of ['p2','spectator:herc-replacement']){const projection=JSON.stringify(session.projectToClientState(audience));expect(projection).not.toContain('servant.herc');for(const c of generated)expect(projection).not.toContain(c.instanceId);}
 const restored=restoreMatchSession(session.serializeSession());for(const c of generated)expect(isNativeTwelveLabors(restored.state,restored.state.cards.find(x=>x.instanceId===c.instanceId)!,'p1')).toBe(true);
 return restored;
}
it('real Shinji natural late servant replacement generates new original skill slots without old history',()=>{
 const restored=realShinjiReplacement();const s=restored.state;const c=s.cards.find(x=>x.definitionId==='servant.herc.skill.sc-herc-1')!;
 expect(isNativeTwelveLabors(s,{...c,instanceId:'servant-replace-skill-999999'},'p1')).toBe(false);
 const witness=s.abilityRuntime!.events.find(e=>e.type==='servant_replaced')!;witness.details!.servantDefinitionId='servant.saber';
 expect(isNativeTwelveLabors(s,c,'p1')).toBe(false);
});
it('controlled top-deck placement then actual Amakusa borrow resolves used physical trial for current controller',()=>{
 const session=createPostOpeningSession({seed:981,preserveRosterOrder:true,humanPlayerIds:humans,startingServantIds:['servant.amakusa','servant.herc',...referenceSevenServants.slice(2)]});
 let s=session.state; s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 for(const p of s.players){p.mana=12;p.vp=9;p.locationId='magic_workshop';}s.players[0]!.locationId='miyama_town';
 advanceAbilityPhase(s,'action');s.round.prioritySeat=1;initializeActionTurns(s);
 const source=s.cards.find(c=>c.definitionId==='servant.amakusa.skill.sc-amakusa-1'&&c.ownerPlayerId==='p1')!;
 // Bounded active source precondition mirrors existing actual borrow regression.
 source.zone='attack_area';source.visibility={scope:'public'};s.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 s=session.state;const top=s.cards.find(c=>c.definitionId==='servant.herc.skill.sc-herc-1'&&c.ownerPlayerId==='p2')!;
 // Test-controlled placement only; no forged borrow or play facts. Native borrow creates the transfer.
 top.zone='deck';top.visibility={scope:'owner_only',ownerPlayerId:'p2'};s.cards=[top,...s.cards.filter(c=>c.instanceId!==top.instanceId)];
 s.round.activePhase='battle';s.round.prioritySeat=1;s.players[1]!.locationId='miyama_town';s.abilityRuntime!.hostRequests=[];s.abilityRuntime!.responseWindows=[];delete s.abilityRuntime!.pendingDecision;Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 dispatch(session,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-amakusa-1.borrow-deck-top'});
 const d=session.getPlayerView('p1').pendingDecision!;expect(d.candidates).toContain('p2');dispatch(session,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']});
 const borrowed=session.state.cards.find(c=>c.instanceId===top.instanceId)!;expect(borrowed.controllerPlayerId).toBe('p1');expect(twelveLaborsSourceKind(session.state,borrowed,'p1')).toBe('physical');
 battle(session,'p1','p2');s=session.state;
 expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('removed_from_game');
 expect(s.abilityRuntime!.events.filter(e=>e.type==='twelve_labors_loss_consumed'&&e.sourceCardId===top.instanceId)).toHaveLength(1);
 expect(s.abilityRuntime!.events.find(e=>e.type==='twelve_labors_loss_consumed')?.playerId).toBe('p1');
 const other=s.cards.find(c=>c.definitionId==='servant.herc.skill.sc-herc-2')!;expect(calculateCardPower(s,other.instanceId).value).toBe(5);
 expect(restoreMatchSession(session.serializeSession()).state.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('removed_from_game');
});

it('controlled pre-existing foreign hand trial then actual Atalanta play and temporary copy settles copy without touching original',()=>{
 const session=createPostOpeningSession({seed:982,preserveRosterOrder:true,humanPlayerIds:humans,startingServantIds:['servant.atalanta','servant.herc',...referenceSevenServants.slice(2)]});
 let s=session.state;Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{miyama_town:['p1']}});
 for(const p of s.players){p.mana=12;p.vp=10;p.locationId='magic_workshop';}s.players[0]!.locationId='miyama_town';
 const original=s.cards.find(c=>c.definitionId==='servant.herc.skill.sc-herc-1'&&c.ownerPlayerId==='p2')!;
 // Bounded transferred-hand precondition; the copy and play receipts below are genuine.
 original.controllerPlayerId='p1';original.zone='hand';original.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 const arrow=s.cards.find(c=>c.definitionId==='servant.atalanta.skill.sc-atalanta-2'&&c.ownerPlayerId==='p1')!;
 dispatch(session,'p1',{type:'skip_normal_move'});dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:original.instanceId});
 dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:arrow.instanceId});dispatch(session,'p1',{type:'confirm_staged_attack'});
 dispatch(session,'p1',{type:'activate_ability',cardInstanceId:arrow.instanceId,abilityId:'sc-atalanta-2.copy'});
 const d=session.getPlayerView('p1').pendingDecision!;expect(d.candidates).toContain(original.instanceId);dispatch(session,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[original.instanceId]});
 s=session.state;const copy=s.cards.find(c=>c.generatedBy===arrow.instanceId&&c.definitionId===original.definitionId)!;expect(copy).toBeDefined();expect(validTemporaryAttackState(s)).toBe(true);expect(twelveLaborsSourceKind(s,copy,'p1')).toBe('temporary');
 // Separate original from its copy before loss: return original control to its owner at this controlled seam (not a claimed native producer).
 const live=s.cards.find(c=>c.instanceId===original.instanceId)!;live.controllerPlayerId='p2';
 battle(session,'p1','p2');s=session.state;
 expect(s.cards.some(c=>c.instanceId===copy.instanceId)).toBe(false);expect(s.cards.find(c=>c.instanceId===original.instanceId)?.zone).not.toBe('removed_from_game');
 expect(s.abilityRuntime!.events.find(e=>e.type==='twelve_labors_loss_consumed'&&e.sourceCardId===copy.instanceId)?.playerId).toBe('p1');
 expect(s.abilityRuntime!.events.some(e=>e.type==='twelve_labors_loss_consumed'&&e.sourceCardId===original.instanceId)).toBe(false);
 expect(restoreMatchSession(session.serializeSession()).state.cards.some(c=>c.instanceId===copy.instanceId)).toBe(false);
});

it('actual copy use binds +3 only to owned physical brothers, rejects forged recipient in signed load',()=>{
 const session=createPostOpeningSession({seed:983,preserveRosterOrder:true,humanPlayerIds:humans,startingServantIds:['servant.herc','servant.atalanta',...referenceSevenServants.slice(2)]});
 let s=session.state;Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{miyama_town:['p1']}});
 for(const p of s.players){p.mana=12;p.vp=10;p.locationId='magic_workshop';}s.players[0]!.locationId='miyama_town';
 const original=s.cards.find(c=>c.instanceId===ids[0])!; const arrow=s.cards.find(c=>c.definitionId==='servant.atalanta.skill.sc-atalanta-2'&&c.ownerPlayerId==='p2')!;
 // Bounded transferred source precondition; no fabricated copy or history.
 arrow.controllerPlayerId='p1';arrow.zone='hand';arrow.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 dispatch(session,'p1',{type:'skip_normal_move'});dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:original.instanceId});dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:arrow.instanceId});dispatch(session,'p1',{type:'confirm_staged_attack'});
 dispatch(session,'p1',{type:'activate_ability',cardInstanceId:arrow.instanceId,abilityId:'sc-atalanta-2.copy'});
 const d=session.getPlayerView('p1').pendingDecision!;expect(d.candidates).toContain(original.instanceId);dispatch(session,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[original.instanceId]});
 s=session.state;const copy=s.cards.find(c=>c.generatedBy===arrow.instanceId&&c.definitionId===original.definitionId)!;expect(validTemporaryAttackState(s)).toBe(true);
 // Bound the source's continuing physical control to the winning side, preserving original ownership.
 s.cards.find(c=>c.instanceId===original.instanceId)!.controllerPlayerId='p2';battle(session,'p1','p2');
 s=session.state;expect(s.cards.some(c=>c.instanceId===copy.instanceId)).toBe(false);expect(s.cards.find(c=>c.instanceId===original.instanceId)?.zone).not.toBe('removed_from_game');
 expect(calculateCardPower(s,ids[1]!).value).toBe(8);expect(calculateCardPower(s,ids[2]!).value).toBe(8);
 const restored=restoreMatchSession(session.serializeSession());expect(calculateCardPower(restored.state,ids[2]!).value).toBe(8);
 const event=restored.state.abilityRuntime!.events.find(e=>e.type==='twelve_labors_loss_consumed')!;expect(event).toBeDefined();
 expect(JSON.parse(event.details!.recipientIds!)).toEqual(ids.slice().sort());
 event.details!.recipientIds=JSON.stringify([arrow.instanceId]);expect(()=>restoreMatchSession(restored.serializeSession())).toThrow();
 const badSource=restoreMatchSession(session.serializeSession());badSource.state.abilityRuntime!.events.find(e=>e.type==='twelve_labors_loss_consumed')!.details!.sourceKind='physical';expect(()=>restoreMatchSession(badSource.serializeSession())).toThrow();
 const late=realShinjiReplacement();const lateProof=late.state.abilityRuntime!.events.find(e=>e.type==='servant_replaced')!;
 const lateCards=late.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId.startsWith('servant.herc.skill.'));
 const badHistory=restoreMatchSession(session.serializeSession());const badState=badHistory.state;
 // Negative fixture: append genuine later producer's exact entities and receipt after earlier loss.
 badState.cards.push(...lateCards);badState.abilityRuntime!.events.push(lateProof);
 expect(isNativeTwelveLabors(badState,lateCards[0]!,'p1')).toBe(true);
 badState.abilityRuntime!.events.find(e=>e.type==='twelve_labors_loss_consumed')!.details!.recipientIds=JSON.stringify([lateCards[0]!.instanceId]);
 expect(validTwelveLaborsForRestore(badState)).toBe(false);
});
it('effect defeat alone before battle produces no trial consumption, score or permanent power',()=>{
 const session=createPostOpeningSession({seed:984,preserveRosterOrder:true,humanPlayerIds:humans,startingServantIds:['servant.herc','servant.tezcat',...referenceSevenServants.slice(2)]});
 let s=session.state;Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{miyama_town:['p1','p2']}});
 for(const p of s.players){p.mana=25;p.vp=8;p.locationId='magic_workshop';}s.players[0]!.locationId=s.players[1]!.locationId='miyama_town';
 dispatch(session,'p1',{type:'skip_normal_move'});dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:ids[0]!,faceDown:false});dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:ids[1]!,faceDown:false});dispatch(session,'p1',{type:'confirm_staged_attack'});
 s=session.state;const third=s.cards.find(c=>c.definitionId==='servant.tezcat.skill.sc-tezcat-3'&&c.ownerPlayerId==='p2')!;
 s.round.prioritySeat=2;initializeActionTurns(s);dispatch(session,'p2',{type:'skip_normal_move'});dispatch(session,'p2',{type:'stage_attack_card',cardInstanceId:third.instanceId,faceDown:false});const basic=session.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand')!;dispatch(session,'p2',{type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:false});dispatch(session,'p2',{type:'confirm_staged_attack'});
 s=session.state;advanceAbilityPhase(s,'battle');s.round.prioritySeat=2;
 dispatch(session,'p2',{type:'activate_ability',cardInstanceId:third.instanceId,abilityId:'sc-tezcat-3.defeat-engaged'});
 s=session.state;expect(s.abilityRuntime!.effectDefeats?.flatMap(e=>e.targetPlayerIds)).toContain('p1');
 expect(s.cards.find(c=>c.instanceId===ids[0])?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.events.some(e=>e.type==='twelve_labors_loss_consumed')).toBe(false);
 expect(calculateCardPower(s,ids[1]!).value).toBe(5);
});
it('real Gatou seal meditation shields the battle winner but not trial controller reward, remote third party unaffected',()=>{
 const session=createPostOpeningSession({seed:985,preserveRosterOrder:true,humanPlayerIds:humans,
   startingMasterIds:['master.kayneth','master.gatou','master.kiritsugu','master.maiya','master.shinji','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.herc',...referenceSevenServants.slice(1)]});
 let s=session.state;Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{miyama_town:['p1','p2']}});
 for(const p of s.players){p.mana=12;p.vp=8;p.locationId='magic_workshop';}s.players[0]!.locationId=s.players[1]!.locationId='miyama_town';
 dispatch(session,'p1',{type:'skip_normal_move'});for(const id of ids.slice(0,2))dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:false});dispatch(session,'p1',{type:'confirm_staged_attack'});
 s=session.state;s.round.prioritySeat=2;s.players[1]!.commandSpells=2;
 dispatch(session,'p2',{type:'activate_ability',cardInstanceId:'p2-master.gatou.command-spell',abilityId:'command-spell.gain-mana'});
 battle(session,'p1','p2');s=session.state;
 const rows=s.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&ids.slice(0,2).includes(e.sourceCardId??''));
 expect(rows.map(e=>[e.playerId,e.delta])).toEqual([['p1',3],['p1',3]]);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='twelve_labors_loss_consumed')).toHaveLength(2);
 expect(calculateCardPower(s,ids[2]!).value).toBe(11);
});
it('native Hokusai temporary exile excludes trial sibling at loss; actual return cannot retroactively gain historical power',()=>{
 const session=createPostOpeningSession({seed:986,preserveRosterOrder:true,humanPlayerIds:humans,startingServantIds:['servant.herc','servant.hokusai',...referenceSevenServants.slice(2)]});
 let s=session.state;Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{miyama_town:['p1','p2']}});
 for(const p of s.players){p.mana=20;p.vp=8;p.locationId='magic_workshop';}s.players[0]!.locationId=s.players[1]!.locationId='miyama_town';
 dispatch(session,'p1',{type:'skip_normal_move'});for(const id of ids.slice(0,2))dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:false});dispatch(session,'p1',{type:'confirm_staged_attack'});
 s=session.state;s.round.prioritySeat=2;
 // Bound only the existing deck/hand draw: the actual two decisions produce the temporary exile and return.
 const foreigner=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.hokusai.skill.sc-hokusai-4'&&c.zone==='hand')??
   s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.hokusai.skill.sc-hokusai-4'&&c.zone==='deck')!;
 expect(foreigner).toBeDefined();if(foreigner.zone==='deck'){foreigner.zone='hand';foreigner.visibility={scope:'owner_only',ownerPlayerId:'p2'};}
 dispatch(session,'p2',{type:'skip_normal_move'});
 dispatch(session,'p2',{type:'activate_ability',cardInstanceId:'p2-servant.hokusai.skill.sc-hokusai-1',abilityId:'servant.hokusai.skill.sc-hokusai-1.swap-in-foreigner'});
 let d=session.getPlayerView('p2').pendingDecision!;expect(d.candidates).toContain(ids[1]);dispatch(session,'p2',{type:'choose_target',decisionId:d.id,selectedIds:[ids[1]!]});
 d=session.getPlayerView('p2').pendingDecision!;expect(d.candidates).toContain(foreigner.instanceId);dispatch(session,'p2',{type:'choose_target',decisionId:d.id,selectedIds:[foreigner.instanceId]});
 s=session.state;expect(s.cards.find(c=>c.instanceId===ids[1])?.zone).toBe('removed_from_game');expect(s.abilityRuntime!.cardState[ids[1]!]?.temporaryRemovedUntilRoundEnd).toEqual({round:s.round.roundNumber,returnZone:'skill'});
 battle(session,'p1','p2');s=session.state;
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='twelve_labors_loss_consumed')!;
 expect(JSON.parse(receipt.details!.recipientIds!)).toEqual([ids[2]]);
 expect(calculateCardPower(s,ids[2]!).value).toBe(8);
 const restored=restoreMatchSession(session.serializeSession());restored.runUntilHumanInputOrStop();
 expect(restored.state.round.roundNumber).toBe(2);expect(restored.state.cards.find(c=>c.instanceId===ids[1])?.zone).toBe('skill');
 expect(calculateCardPower(restored.state,ids[1]!).value).toBe(5);expect(calculateCardPower(restored.state,ids[2]!).value).toBe(8);
 const reconnect=restoreMatchSession(restored.serializeSession());expect(calculateCardPower(reconnect.state,ids[1]!).value).toBe(5);
 reconnect.state.abilityRuntime!.events.find(e=>e.type==='twelve_labors_loss_consumed')!.details!.recipientIds=JSON.stringify([ids[1],ids[2]]);
 expect(validTwelveLaborsForRestore(reconnect.state)).toBe(false);expect(()=>restoreMatchSession(reconnect.serializeSession())).toThrow();
});
it('real Kayneth ascension retains a formally played trial from a won R1 and its actual R2 loss consumes only that entity',()=>{
 const session=createPostOpeningSession({seed:987,preserveRosterOrder:true,humanPlayerIds:humans,startingServantIds:['servant.shakespeare','servant.herc',...referenceSevenServants.slice(2)]});
 let s=session.state;Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{miyama_town:['p1','p2']}});
 for(const p of s.players){p.mana=25;p.vp=12;p.locationId='magic_workshop';}s.players[0]!.locationId=s.players[1]!.locationId='miyama_town';
 dispatch(session,'p1',{type:'skip_normal_move'});
 // Exact natural native Shakespeare ability grants the actual Kayneth ascension.
 dispatch(session,'p1',{type:'activate_ability',cardInstanceId:'p1-servant.shakespeare.skill.sc-shakespeare-2',abilityId:'sc-shakespeare-2.role-reversal'});
 s=session.state;const asc=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.kayneth.skill.ascension')!;expect(asc).toBeDefined();
 const trial=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.herc.skill.sc-herc-1')!;
 const other=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;
 // Controlled transferred-hand precondition only; grant, play, retention, and both battle outcomes use the real game commands.
 trial.controllerPlayerId='p1';trial.zone='hand';trial.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:trial.instanceId,faceDown:false});
 dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:false});dispatch(session,'p1',{type:'confirm_staged_attack'});
 s=session.state;advanceAbilityPhase(s,'battle');s.round.startingSeat=1;s.round.prioritySeat=7;expect(session.passPriority('p7').ok).toBe(true);
 s=session.state;expect(Object.values(s.abilityRuntime!.trustedBattleResultSnapshots??{}).some(proof=>proof.winners.includes('p1')&&proof.loserIds.includes('p2'))).toBe(true);
 const w=s.abilityRuntime!.responseWindows.find(window=>window.choices.some(c=>c.abilityId===KAYNETH_RETAIN_ATTACK))!;expect(w).toBeDefined();
 dispatch(session,'p1',{type:'resolve_response',windowId:w.id,cardInstanceId:asc.instanceId,abilityId:KAYNETH_RETAIN_ATTACK});
 const pending=session.getPlayerView('p1').pendingDecision!;expect(pending.candidates).toContain(trial.instanceId);
 dispatch(session,'p1',{type:'choose_target',decisionId:pending.id,selectedIds:[trial.instanceId]});
 expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 const retained=restoreMatchSession(session.serializeSession());retained.runUntilHumanInputOrStop();
 s=retained.state;expect(s.round.roundNumber).toBe(2);const live=s.cards.find(c=>c.instanceId===trial.instanceId)!;
 expect(live.zone).toBe('attack_area');expect(hasTimedAttackRetention(s,live)).toBe(true);
 expect(hasCurrentRoundAttackEntry(s,live,true)).toBe(false);expect(hasTwelveLaborsLiveAttackEntry(s,live)).toBe(true);
 // Independent signed restore validation before any actual loss receipt.
 const proofEvent=s.abilityRuntime!.events.find(e=>e.type==='twelve_labors_attack_entered'&&e.cardInstanceId===trial.instanceId&&e.details?.kind==='retained')!;
 const grantEvent=s.abilityRuntime!.events.find(e=>e.type==='twelve_labors_retention_granted'&&e.cardInstanceId===trial.instanceId)!;
 expect(proofEvent.details!.grantMarkerId).toBe(grantEvent.details!.markerId);
 for(const kind of ['grant','marker','duplicate','entry'] as const){
   const fake=restoreMatchSession(retained.serializeSession());const fs=fake.state,fr=fs.abilityRuntime!;
   if(kind==='grant')fr.events=fr.events.filter(e=>!(e.type==='twelve_labors_retention_granted'&&e.cardInstanceId===trial.instanceId));
   if(kind==='marker')fr.ongoingEffects=fr.ongoingEffects.filter(e=>e.id!==grantEvent.details!.markerId);
   if(kind==='duplicate')fr.events.push({...proofEvent});
   if(kind==='entry')fr.events=fr.events.filter(e=>!(e.type==='twelve_labors_attack_entered'&&e.cardInstanceId===trial.instanceId&&e.details?.kind==='play'));
   expect(validTwelveLaborsForRestore(fs),kind).toBe(false);expect(()=>restoreMatchSession(fake.serializeSession()),kind).toThrow();
 }
 // Real retention proof is required; raw active flags or a stale ordinary prior-round entry are insufficient.
 const noProof=restoreMatchSession(retained.serializeSession());const np=noProof.state;np.abilityRuntime!.events=np.abilityRuntime!.events.filter(e=>!(e.type==='twelve_labors_attack_entered'&&e.cardInstanceId===trial.instanceId&&e.details?.kind==='retained'));
 expect(hasTwelveLaborsLiveAttackEntry(np,np.cards.find(c=>c.instanceId===trial.instanceId)!)).toBe(false);
 const hidden=restoreMatchSession(retained.serializeSession());const hs=hidden.state;hs.abilityRuntime!.cardState[trial.instanceId]!.active=false;
 expect(hasTwelveLaborsLiveAttackEntry(hs,hs.cards.find(c=>c.instanceId===trial.instanceId)!)).toBe(false);
 hs.abilityRuntime!.cardState[trial.instanceId]!.active=true;hs.abilityRuntime!.cardState[trial.instanceId]!.faceDown=true;
 expect(hasTwelveLaborsLiveAttackEntry(hs,hs.cards.find(c=>c.instanceId===trial.instanceId)!)).toBe(false);
 // Resolve actual opening interactions before the bounded opponent force, real R2 loss resolution.
 for(let i=0;i<20;i++){
   const {pendingDecision:d,responseWindows:[w]}=retained.state.abilityRuntime!;
   if(!d&&!w)break;
   if(d)dispatch(retained,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
   else dispatch(retained,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
 }
 s=retained.state;expect(s.abilityRuntime!.pendingDecision).toBeUndefined();expect(s.abilityRuntime!.responseWindows).toHaveLength(0);
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 battle(retained,'p1','p2');s=retained.state;
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='twelve_labors_loss_consumed'&&e.sourceCardId===trial.instanceId)!;
 expect(receipt.playerId).toBe('p1');expect(receipt.battlePhaseResolutionId).toBe('battle-phase:2');expect(receipt.details?.recipientIds).toBe('[]');
 expect(s.cards.find(c=>c.instanceId===trial.instanceId)?.zone).toBe('removed_from_game');
 expect(s.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.sourceCardId===trial.instanceId).map(e=>[e.playerId,e.delta])).toEqual([['p1',3],['p2',-3]]);
 const reconnected=restoreMatchSession(retained.serializeSession());expect(reconnected.state.cards.find(c=>c.instanceId===trial.instanceId)?.zone).toBe('removed_from_game');
 const r=reconnected.state.abilityRuntime!;r.events=r.events.filter(e=>!(e.type==='twelve_labors_attack_entered'&&e.cardInstanceId===trial.instanceId&&e.details?.kind==='retained'));
 expect(validTwelveLaborsForRestore(reconnected.state)).toBe(false);expect(()=>restoreMatchSession(reconnected.serializeSession())).toThrow();
},60_000);

it('fake trial entry cannot substitute for the real current-round attack fact during actual defeat',()=>{
 const session=createPostOpeningSession({seed:988,preserveRosterOrder:true,humanPlayerIds:humans,startingServantIds:['servant.herc',...referenceSevenServants.slice(1)]});
 let s=session.state;Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 for(const p of s.players){p.mana=20;p.vp=12;p.locationId='magic_workshop';}s.players[0]!.locationId=s.players[1]!.locationId='miyama_town';
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{miyama_town:['p1','p2']}});
 dispatch(session,'p1',{type:'skip_normal_move'});for(const id of ids.slice(0,2))dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:false});dispatch(session,'p1',{type:'confirm_staged_attack'});
 s=session.state;const fake=s.cards.find(c=>c.instanceId===ids[2])!;fake.zone='attack_area';fake.visibility={scope:'public'};
 s.abilityRuntime!.cardState[fake.instanceId]={active:true,faceDown:false,playedRound:1};
 expect(validTwelveLaborsForRestore(s)).toBe(false);
 const original=s.abilityRuntime!.events.find(e=>e.type==='twelve_labors_attack_entered'&&e.cardInstanceId===ids[0])!;
 s.abilityRuntime!.events.push({...original,sourceCardId:fake.instanceId,cardInstanceId:fake.instanceId,details:{...original.details,definitionId:fake.definitionId}});
 expect(hasCurrentRoundAttackEntry(s,fake,true)).toBe(false);expect(hasTwelveLaborsLiveAttackEntry(s,fake)).toBe(false);expect(validTwelveLaborsForRestore(s)).toBe(false);
 battle(session,'p1','p2');s=session.state;
 expect(s.abilityRuntime!.events.filter(e=>e.type==='twelve_labors_loss_consumed').map(e=>e.sourceCardId)).toEqual(ids.slice(0,2));
 expect(s.cards.find(c=>c.instanceId===fake.instanceId)?.zone).not.toBe('removed_from_game');
});

it('normal closure invalidates previous entry; fabricated retention fails, actual later replay reestablishes entry',()=>{
 const session=createPostOpeningSession({seed:989,preserveRosterOrder:true,humanPlayerIds:humans,startingServantIds:['servant.herc',...referenceSevenServants.slice(1)]});
 let s=session.state;Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 for(const p of s.players){p.mana=20;p.vp=12;p.locationId='magic_workshop';}s.players[0]!.locationId=s.players[1]!.locationId='miyama_town';
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{miyama_town:['p1','p2']}});
 dispatch(session,'p1',{type:'skip_normal_move'});for(const id of ids.slice(0,2))dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:false});dispatch(session,'p1',{type:'confirm_staged_attack'});
 s=session.state;advanceAbilityPhase(s,'battle');s.round.startingSeat=1;s.round.prioritySeat=7;expect(session.passPriority('p7').ok).toBe(true);
 expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 const next=restoreMatchSession(session.serializeSession());next.runUntilHumanInputOrStop();s=next.state;expect(s.round.roundNumber).toBe(2);
 expect(s.cards.find(c=>c.instanceId===ids[0])?.zone).toBe('skill');
 expect(s.abilityRuntime!.events.some(e=>e.type==='twelve_labors_attack_exited'&&e.cardInstanceId===ids[0])).toBe(true);
 const bad=restoreMatchSession(next.serializeSession());const bs=bad.state,br=bs.abilityRuntime!,source=bs.cards.find(c=>c.instanceId===ids[0])!;
 source.zone='attack_area';source.visibility={scope:'public'};br.cardState[source.instanceId]={active:true,faceDown:false,playedRound:1};
 const earlier=br.events.find(e=>e.type==='twelve_labors_attack_entered'&&e.cardInstanceId===source.instanceId)!;
 br.events.push({...earlier,roundNumber:2,details:{...earlier.details,kind:'retained',retainedFromRound:'1',grantMarkerId:'fabricated-retention'}});
 expect(hasTwelveLaborsLiveAttackEntry(bs,source)).toBe(false);expect(validTwelveLaborsForRestore(bs)).toBe(false);
 expect(()=>restoreMatchSession(bad.serializeSession())).toThrow();
 for(let i=0;i<20;i++){
   const {pendingDecision:d,responseWindows:[w]}=next.state.abilityRuntime!;if(!d&&!w)break;
   if(d)dispatch(next,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
   else dispatch(next,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
 }
 s=next.state;s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 for(const p of s.players){p.mana=20;p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'magic_workshop';}
 advanceAbilityPhase(s,'action');s.round.prioritySeat=1;initializeActionTurns(s);Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 dispatch(next,'p1',{type:'skip_normal_move'});for(const id of ids.slice(0,2))dispatch(next,'p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:false});dispatch(next,'p1',{type:'confirm_staged_attack'});
 s=next.state;expect(hasTwelveLaborsLiveAttackEntry(s,s.cards.find(c=>c.instanceId===ids[0])!)).toBe(true);
 expect(validTwelveLaborsForRestore(s)).toBe(true);
},60_000);
