import {expect,it} from 'vitest';
import {createPostOpeningSession,dispatch,humans,playPair} from '../acceptance/seven-roster-test-helpers';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {currentIndiaCycle,prepareEraCycle} from '../../src/ability/peperoncino-era-cycle';
import {getEventPrintedReward} from '../../src/ability/event-printed-reward';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {validLionKingRemovalHistory} from '../../src/ability/lionking-removal-history';
import {clean} from './roche-draw-test-helpers';
import {restoreMatchSession} from '../../src/match-session';
const auth={persistenceSecret:'lionking-india-native',persistenceScope:'lionking-india-native'};
it('retires a genuinely expanded Indian Town and freezes its actual determined X in Rhongomyniad history',()=>{
 const r=createPostOpeningSession({...auth,seed:303,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.shinji','master.peperoncino','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
 startingServantIds:['servant.lionking','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 const s=r.state,rt=s.abilityRuntime!;
 advanceAbilityPhase(s,'advance',9);
 s.currentSituationCardId='situation.turning_point';s.currentSituationModifiers=[];delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
 const p1=s.players[0]!,p2=s.players[1]!;p2.locationId=undefined;s.round.prioritySeat=p2.seat;
 const cycle=currentIndiaCycle(s)!;prepareEraCycle(cycle,9);
 // Same bounded genuine expansion pool used by the existing official Indian Town fixture.
 for(const card of cycle.cards)if(card.zone==='cycle'&&card.kind!=='town')card.zone='reserve';
 dispatch(r,p2.id,{type:'deploy_player',locationId:'miyama_town'});
 const town=s.eventPlacements.find(e=>e.eventCardId==='event.india.town.1')!;
 expect(town?.victoryPoints).toBe(2);expect(currentIndiaCycle(s)?.cards.find(c=>c.kind==='town')?.zone).toBe('field');
 const fixed=s.eventPlacements.filter(e=>e.locationId==='miyama_town'&&e!==town&&!rt.pack.eventCatalog?.[e.eventCardId]?.returnsToEventDeck).reduce((n,e)=>{
   const printed=getEventPrintedReward(rt.pack,e.eventCardId);return n+(printed.kind==='fixed'?printed.value:0);
 },0);
 s.round.activePhase='action';s.round.prioritySeat=p1.seat;
 for(const p of s.players)p.locationId=p.id===p1.id||p.id===p2.id?'miyama_town':'magic_workshop';
 s.players[0]!.mana=20;initializeActionTurns(s);dispatch(r,p1.id,{type:'skip_normal_move'});
 const np=s.cards.find(c=>c.ownerPlayerId===p1.id&&c.definitionId==='servant.lionking.skill.sc-lionking-3')!;
 expect(r.getPlayerView(p1.id).legalActions,JSON.stringify({situation:s.currentSituationCardId,events:s.eventPlacements.map(e=>[e.eventCardId,e.locationId]),forbids:s.modeState?.cardPlayForbids,phase:s.round.activePhase,mana:s.players[0]!.mana})).toContainEqual(expect.objectContaining({type:'stage_attack_card',cardInstanceId:np.instanceId}));playPair(r,p1.id,np.instanceId);expect(s.abilityRuntime!.cardState[np.instanceId]).toMatchObject({active:true,faceDown:false,playedRound:9});
 s.round.activePhase='battle';(r as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 for(let i=0;i<24&&s.round.activePhase!=='round_end';i++){
  const t=s.abilityRuntime!,d=t.pendingDecision,w=t.responseWindows[0];
  if(d)dispatch(r,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
  else if(w)dispatch(r,w.controllerId,{type:'decline_this_window',windowId:w.id});
  else r.advanceToNextDecision();
 }
 const rec=s.abilityRuntime!.events.find(e=>e.type==='lionking_removed_event_vp_updated'&&e.playerId===p1.id);
 expect(rec?.details?.added).toBe(String(fixed+2));
 expect(currentIndiaCycle(s)?.cards.find(c=>c.kind==='town')?.zone).toBe('removed');
 expect(s.eventPlacements.some(e=>e.eventCardId==='event.india.town.1')).toBe(false);
 const restored=restoreMatchSession(r.serializeSession(),auth);
 expect(restored.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.[p1.id]?.lionking_removed_event_vp).toBe(fixed+2);
 expect(restored.state.eventOutsideGame).not.toContain('event.india.town.1');
 expect(validLionKingRemovalHistory(restored.state)).toBe(true);
 const expansion=restored.state.abilityRuntime!.events.find(e=>e.type==='india_expansion_placed'&&e.details?.eventCardId==='event.india.town.1')!;
 expansion.details!.determinedPrintedVp='3';expect(validLionKingRemovalHistory(restored.state)).toBe(false);
 expansion.details!.determinedPrintedVp='2';expect(validLionKingRemovalHistory(restored.state)).toBe(true);
 const removedTown=currentIndiaCycle(restored.state)!.cards.find(c=>c.kind==='town')!;
 removedTown.zone='cycle';expect(validLionKingRemovalHistory(restored.state)).toBe(false);
});

it('Age Five X uses independently earned Indian size from a real prior battle and is frozen on actual retirement',()=>{
 const r=createPostOpeningSession({...auth,seed:303,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.shinji','master.peperoncino','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
 startingServantIds:['servant.lionking','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 const s=r.state;
 function deploy(round:number,kind:'lotus'|'town'){
   if(round===11){advanceAbilityPhase(s,'advance',9);prepareEraCycle(currentIndiaCycle(s)!,9);}
   advanceAbilityPhase(s,'advance',round);
   s.currentSituationCardId='situation.turning_point';s.currentSituationModifiers=[];delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
   s.players[1]!.locationId=undefined;s.round.prioritySeat=s.players[1]!.seat;
   const cycle=currentIndiaCycle(s)!;if(round===11)prepareEraCycle(cycle,9);prepareEraCycle(cycle,round);
   const isolated=cycle.cards.filter(c=>c.zone==='cycle'&&c.kind!==kind).map(c=>c.instanceId);
   for(const c of cycle.cards)if(isolated.includes(c.instanceId))c.zone='reserve';
   dispatch(r,'p2',{type:'deploy_player',locationId:'miyama_town'});clean(r);
   for(const c of currentIndiaCycle(s)!.cards)if(isolated.includes(c.instanceId))c.zone='cycle';
 }
 function fight(actor:'p1'|'p2',card:string){
   advanceAbilityPhase(s,'action');s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
   for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'magic_workshop';p.mana=20;}
   initializeActionTurns(s);dispatch(r,actor,{type:'skip_normal_move'});playPair(r,actor,card);clean(r);
   s.round.activePhase='battle';(r as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
   for(let i=0;i<24&&s.round.activePhase!=='round_end';i++){clean(r);r.advanceToNextDecision();}clean(r);
 }
 deploy(1,'lotus');expect(currentIndiaCycle(s)?.size).toBe(0);
 const prior=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand'&&typeof s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower==='number'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>0)!;
 expect(prior).toBeDefined();fight('p2',prior.instanceId);
 expect(currentIndiaCycle(s)?.size).toBe(1);
 expect(currentIndiaCycle(s)?.cards.some(c=>c.kind==='lotus'&&c.zone==='discard'&&c.round===1)).toBe(true);
 expect((r as unknown as {startNextRound():boolean}).startNextRound()).toBe(true);clean(r);
 deploy(11,'town');expect(currentIndiaCycle(s)?.age).toBe(5);
 expect(s.eventPlacements.find(e=>e.eventCardId==='event.india.town.1')?.victoryPoints).toBe(1);
 fight('p1','p1-servant.lionking.skill.sc-lionking-3');
 const key=s.abilityRuntime!.processedEvents.find(k=>k.startsWith('lionking-event-removal:'))!;
 expect(JSON.parse(key.slice('lionking-event-removal:'.length))[6].find((row:unknown[])=>row[3]==='event.india.town.1')[5]).toBe(1);
 const restored=restoreMatchSession(r.serializeSession(),auth);
 expect(validLionKingRemovalHistory(restored.state)).toBe(true);
 const cycle=currentIndiaCycle(restored.state)!;
 const lotus=cycle.cards.find(c=>c.kind==='lotus'&&c.zone==='discard')!;
 lotus.zone='removed';expect(validLionKingRemovalHistory(restored.state)).toBe(false);
});