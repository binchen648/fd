import { expect,it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,skillCurrentlyFaceUp} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {finishOpening,humans,dispatch,playPair} from '../acceptance/seven-roster-test-helpers';
import {clean,next} from './roche-draw-test-helpers';
import {isHistoricalAmakusaCopiedSource} from '../../src/ability/amakusa-linked-copy';
import {LIONKING_NP,validLionKingRemovalHistory} from '../../src/ability/lionking-removal-history';
import {readPhysicalEventDeck,writePhysicalEventDeck} from '../../src/ability/borrowed-event-identity';
import {getEventPrintedReward} from '../../src/ability/event-printed-reward';
const auth={persistenceSecret:'lionking-amakusa-native',persistenceScope:'lionking-amakusa-native'};
it('real Amakusa public copy of revealed Rhongomyniad can retire events and restore strict source history',()=>{
 let r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,randomizeInitialSeats:false,
  startingMasterIds:['master.amakusa','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.achilles','servant.lionking','servant.artoriac','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(r);clean(r);let s=r.state;
 function action(actor:string,round:number,opponent?:string){
  advanceAbilityPhase(s,'action',round);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
  s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});delete s.modeState?.actionTurns;refreshDerivedCardPlayForbids(s);
  for(const p of s.players){p.locationId=p.id===actor||p.id===opponent?'miyama_town':'magic_workshop';p.mana=20;}
  initializeActionTurns(s);dispatch(r,actor,{type:'skip_normal_move'});
 }
 expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['amakusa.memberSeat']).toBe(1);
 const original='p2-'+LIONKING_NP;
 action('p2',1);playPair(r,'p2',original);clean(r);
 expect(s.abilityRuntime!.revealedServants).toContain('p2');
 const deck=readPhysicalEventDeck(s),pack=s.abilityRuntime!.pack;
 const index=deck.findIndex(row=>getEventPrintedReward(pack,row.eventCardId).kind==='fixed'&&!pack.eventCatalog?.[row.eventCardId]?.returnsToEventDeck&&!pack.eventCatalog?.[row.eventCardId]?.forbiddenAttributes?.length);
 expect(index).toBeGreaterThanOrEqual(0);const draw=deck[index]!;writePhysicalEventDeck(s,[draw,...deck.filter((_,i)=>i!==index)]);
 next(r);s=r.state;
 const originalCard=s.cards.find(c=>c.instanceId===original)!;expect(originalCard.zone).toBe('skill');expect(skillCurrentlyFaceUp(s,originalCard)).toBe(true);
 expect(s.eventPlacements.some(e=>e.eventCardId===draw.eventCardId&&e.locationId==='miyama_town')).toBe(true);
 action('p1',2,'p3');
 const leader='p1-master.amakusa.skill.s1a';dispatch(r,'p1',{type:'activate_ability',cardInstanceId:leader,abilityId:'amakusa.s1a.copy'});
 const decision=s.abilityRuntime!.pendingDecision!;expect(decision.candidates).toContain(original);
 dispatch(r,'p1',{type:'choose_target',decisionId:decision.id,selectedIds:[original]});
 const copy=s.cards.find(c=>c.definitionId===LIONKING_NP&&c.generatedBy===leader)!;
 playPair(r,'p1',copy.instanceId);clean(r);
 expect(isHistoricalAmakusaCopiedSource(s,'p1',copy.instanceId,LIONKING_NP,2,s.abilityRuntime!.events.length)).toBe(true);
 s.round.activePhase='battle';(r as unknown as {resolveBattlePhase():void}).resolveBattlePhase();clean(r);
 expect(s.eventOutsideGame).toContain(draw.eventCardId);
 r=restoreMatchSession(r.serializeSession(),auth);s=r.state;expect(validLionKingRemovalHistory(s)).toBe(true);
 const use=s.abilityRuntime!.events.find(e=>e.type==='amakusa_public_skill_used'&&e.sourceCardId===copy.instanceId)!;
 use.cardInstanceId='p2-servant.lionking.skill.sc-lionking-2';expect(validLionKingRemovalHistory(s)).toBe(false);
});
