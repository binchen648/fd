import type {SafeEvent} from './types';
import type {GameState} from '../schema/game';
import type {CardInstance} from '../schema/card';
import type {LocationId} from '../schema/location';
import {isActiveAbilitySource} from '../core/card-source-state';
import {isAcceptedMasterAscensionUnlockAbility} from './master-ascension-unlock-capability';
import {groupLocation} from './moon-merge';
import {presentInExactField} from './alice-play-and-loss';
import {doEventsOfType,doHasProcessedEvent,doFindEventOfType,processedKeysWithPrefix} from '../do-incremental-capture';
import {hasHistoricalSakuraOwnershipTransfer} from './sakura-master';
import {hasHistoricalMoriartyAmplifiedSkill} from './moriarty-abilities';
import {nativeRoundAttempt} from './round-attempt-event';
import {KARIYA_MASTER,KARIYA_WORM,KARIYA_DREAM,KARIYA_NEMESIS,KARIYA_COLLAPSE,KARIYA_ASCENSION,isKariyaAbility} from './kariya-contract';

export const KARIYA_ASSIGN_RECEIPT='kariya_nemesis_assigned';
export const KARIYA_SAMPLE_RECEIPT='kariya_collapse_sampled';
export const KARIYA_ELIMINATION_RECEIPT='kariya_nemesis_eliminated';
const sampleWitnessPrefix='kariya-collapse-sample:';
export function kariyaSampleWitness(e:Pick<SafeEvent,'playerId'|'roundNumber'|'details'|'cardInstanceId'|'delta'|'triggerEventId'>):string{
 return sampleWitnessPrefix+JSON.stringify([e.playerId,e.roundNumber,e.details?.attempt,e.cardInstanceId,e.delta,e.triggerEventId]);
}
function nativeDefinition(s:GameState,id:string,ability:string){
 const d=s.abilityRuntime?.pack.cards[id];
 return !!d&&'ownerId' in d&&d.ownerId===KARIYA_MASTER&&d.abilities.some(a=>a.id===ability&&isKariyaAbility(a,id));
}
function physicalSource(s:GameState,c:CardInstance|undefined,id:string):boolean{
 if(!c||c.definitionId!==id||c.ownerPlayerId!==c.controllerPlayerId||
 !s.players.some(p=>p.id===c.ownerPlayerId&&p.masterCardId===KARIYA_MASTER))return false;
 if(id!==KARIYA_ASCENSION)return c.instanceId===c.ownerPlayerId+'-'+id;
 if(c.instanceId!=='master-ascension:'+c.ownerPlayerId+':'+id||!c.generatedBy)return false;
 const r=s.abilityRuntime!,provider=s.cards.find(p=>p.instanceId===c.generatedBy&&p.ownerPlayerId===c.ownerPlayerId);
 const receipts=doEventsOfType(r.events,'card_created').filter(e=>e.cardInstanceId===c.instanceId);
 return !!provider&&receipts.length===1&&receipts[0]?.sourceCardId===provider.instanceId&&receipts[0].playerId===c.ownerPlayerId&&
 receipts[0].toZone==='skill'&&receipts[0].movedCount===1&&!!r.pack.cards[provider.definitionId]?.abilities.some(a=>a.id===receipts[0]?.abilityId&&isAcceptedMasterAscensionUnlockAbility(a));
}
export function kariyaSource(s:GameState,actor:string,id:string,ability:string):CardInstance|undefined{
 if(s.abilityRuntime?.preventEffects||!s.players.some(p=>p.id===actor&&p.status==='active'&&p.masterCardId===KARIYA_MASTER)||!nativeDefinition(s,id,ability))return;
 return s.cards.find(c=>c.ownerPlayerId===actor&&physicalSource(s,c,id)&&isActiveAbilitySource(s,c.instanceId));
}
export function kariyaRightSeat(s:GameState,actor:string):string|undefined{
 const order=[...s.players].sort((a,b)=>a.seat-b.seat),i=order.findIndex(p=>p.id===actor);
 return i>=0&&order.length>1?order[(i+1)%order.length]?.id:undefined;
}
export function kariyaNemesis(s:GameState,actor:string):string|undefined{
 const r=s.abilityRuntime;if(!r||!s.players.some(p=>p.id===actor&&p.masterCardId===KARIYA_MASTER))return;
 const receipt=doFindEventOfType(r.events,KARIYA_ASSIGN_RECEIPT,e=>e.playerId===actor&&e.sourceCardId===actor+'-'+KARIYA_DREAM);
 return receipt?.details?.nemesisId===kariyaRightSeat(s,actor)?receipt?.details?.nemesisId:undefined;
}
function field(s:GameState,actor:string):LocationId|undefined{
 const p=s.players.find(p=>p.id===actor&&p.status==='active'),loc=p?.locationId;
 if(!loc)return;
 const group=groupLocation(s,loc);
 return s.map.locations.some(l=>l.id===group&&l.tags.includes('battlefield'))?group:undefined;
}
export function kariyaOwnTurnMovementLocked(s:GameState,mover:string,to?:LocationId):boolean{
 if(s.round.activePhase!=='action'&&s.round.activePhase!=='battle')return false;
 const p=s.players.find(p=>p.id===mover&&p.status==='active'&&p.seat===s.round.prioritySeat);
 const here=field(s,mover);if(!p||!here||to&&groupLocation(s,to)===here)return false;
 return s.players.some(k=>k.id!==mover&&k.masterCardId===KARIYA_MASTER&&kariyaNemesis(s,k.id)===mover&&
 kariyaSource(s,k.id,KARIYA_NEMESIS,'kariya.nemesis')&&presentInExactField(s,k.id,k.locationId,here));
}
export function kariyaNemesisPowerSources(s:GameState,mover:string,battlefield:LocationId):CardInstance[]{
 const p=s.players.find(p=>p.id===mover&&p.status==='active');if(!p)return [];
 return s.players.flatMap(k=>{
   if(k.id===mover||k.masterCardId!==KARIYA_MASTER||kariyaNemesis(s,k.id)!==mover||!presentInExactField(s,k.id,k.locationId,battlefield))return [];
   const source=kariyaSource(s,k.id,KARIYA_NEMESIS,'kariya.nemesis');return source?[source]:[];
 });
}
export function kariyaStepTax(s:GameState,actor:string):number{return kariyaSource(s,actor,KARIYA_WORM,'kariya.worm')?1:0;}
/** Collapse grants expire with the current round/verified attempt; history is never lifetime power. */
export function kariyaRoundPower(s:GameState,c:CardInstance):number{
 const r=s.abilityRuntime;if(!r||s.round.activePhase==='round_end'||!s.players.some(p=>p.masterCardId===KARIYA_MASTER))return 0;
 const rows=doEventsOfType(r.events,KARIYA_SAMPLE_RECEIPT).filter(e=>e.cardInstanceId===c.instanceId&&e.delta===3&&e.roundNumber===s.round.roundNumber);
 if(!rows.length)return 0;
 const attempt=String(nativeRoundAttempt(s));
 return rows.filter(e=>e.details?.attempt===attempt).length*3;
}
export function kariyaRequiredAttack(s:GameState,actor:string):string|undefined{
 const r=s.abilityRuntime;if(!r||!s.players.some(p=>p.id===actor&&p.masterCardId===KARIYA_MASTER))return;
 if(s.cards.some(c=>c.instanceId===actor+'-'+KARIYA_COLLAPSE&&c.zone==='outside_game'))return;
 const rows=doEventsOfType(r.events,KARIYA_SAMPLE_RECEIPT).filter(e=>e.playerId===actor&&e.roundNumber===s.round.roundNumber);
 if(!rows.length)return;
 const attempt=String(nativeRoundAttempt(s));
 const e=rows.find(e=>e.details?.attempt===attempt);
 return e?.delta===3&&s.cards.some(c=>c.instanceId===e.cardInstanceId&&c.controllerPlayerId===actor&&['hand','skill'].includes(c.zone))?e.cardInstanceId:undefined;
}
export function validKariyaHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 const assigns=doEventsOfType(r.events,KARIYA_ASSIGN_RECEIPT), samples=doEventsOfType(r.events,KARIYA_SAMPLE_RECEIPT), elims=doEventsOfType(r.events,KARIYA_ELIMINATION_RECEIPT);
 const players=s.players.filter(p=>p.masterCardId===KARIYA_MASTER),unique=new Set<string>();
 if(assigns.length!==players.length&&doHasProcessedEvent(r.processedEvents,'match-session-game-start'))return false;
 for(const e of assigns){
   const p=players.find(p=>p.id===e.playerId);
   if(!p||unique.has(p.id)||e.sourceCardId!==p.id+'-'+KARIYA_DREAM||e.abilityId!=='kariya.assign'||e.roundNumber!==1||
       e.triggerEventId!=='match-session-game-start'||e.details?.nemesisId!==kariyaRightSeat(s,p.id)||
       !s.cards.some(c=>c.instanceId===e.sourceCardId&&physicalSource(s,c,KARIYA_DREAM)))return false;
   unique.add(p.id);
 }
 const eliminated=new Set<string>();
 for(const e of elims){
   const p=players.find(p=>p.id===e.playerId),round=e.roundNumber,enemy=e.details?.nemesisId;
   if(!p||eliminated.has(p.id)||enemy!==kariyaNemesis(s,p.id)||!s.players.some(q=>q.id===enemy&&q.status==='eliminated')||
       typeof round!=='number'||round<1||round>s.round.roundNumber||e.triggerEventId!=='any-player-eliminated:'+round+':'+enemy||
       e.sourceCardId!==p.id+'-'+KARIYA_NEMESIS||e.abilityId!=='kariya.nemesis'||e.resource!=='victory_points'||
       e.controllerId!==p.id||!Number.isSafeInteger(e.before)||!Number.isSafeInteger(e.after)||(e.after!-e.before!)!==e.delta||!Number.isSafeInteger(e.delta)||e.delta!<0||e.delta!>4 ||
       !s.cards.some(c=>c.instanceId===e.sourceCardId&&physicalSource(s,c,KARIYA_NEMESIS)))return false;
   eliminated.add(p.id);
 }
 for(const p of players){
   const stock=s.cards.filter(c=>c.instanceId===p.id+'-'+KARIYA_COLLAPSE&&physicalSource(s,c,KARIYA_COLLAPSE));
   if(stock.length!==1||(stock[0]!.zone==='outside_game')===eliminated.has(p.id))return false;
 }
 const expectedWitnesses=new Set(samples.map(kariyaSampleWitness));
 const witnesses=processedKeysWithPrefix(r.processedEvents,sampleWitnessPrefix);
 if(witnesses.length!==expectedWitnesses.size||witnesses.some(key=>!expectedWitnesses.has(key)))return false;
 unique.clear();
 for(const e of samples){
   const round=e.roundNumber,actor=e.playerId,attempt=e.details?.attempt;
   const c=s.cards.find(c=>c.instanceId===e.cardInstanceId);
   const ix=r.events.indexOf(e),elim=elims.find(x=>x.playerId===actor);
   const def=e.details?.effectiveDefinitionId?r.pack.cards[e.details.effectiveDefinitionId]:undefined;
   const exposure=r.cardExposureLedger?.some(v=>v.instanceId===e.cardInstanceId&&v.ownerPlayerId===actor&&v.scope==='public'&&v.firstExposedRound<=round!);
   if(!actor||!players.some(p=>p.id===actor)||!eliminated.has(actor)||!elim||r.events.indexOf(elim)>=ix||!c||(c.ownerPlayerId!==actor&&!hasHistoricalSakuraOwnershipTransfer(s,c,actor,ix))||!def||!exposure||!Number.isSafeInteger(round)||round!<1||round!>s.round.roundNumber||
      attempt!==String(nativeRoundAttempt(s,round,ix))||!e.triggerEventId||!doHasProcessedEvent(r.processedEvents,e.triggerEventId)||
      !(/^phase-[1-9][0-9]*$/.test(e.triggerEventId)&&Number(e.triggerEventId.slice(6))<=r.sequence||Number(attempt)>0&&e.triggerEventId===`kariya-preparation-restart:${round}:${attempt}:${actor}`)||
      e.sourceCardId!==actor+'-'+KARIYA_COLLAPSE||e.abilityId!=='kariya.collapse'||!['hand','skill'].includes(e.fromZone??'')||
      (('playKind' in def&&def.playKind==='attack'||hasHistoricalMoriartyAmplifiedSkill(s,c.instanceId,actor,ix))?3:0)!==e.delta||e.details?.definitionId!==e.revealedCards?.[0]?.definitionId||
      e.revealedCards?.length!==1||e.revealedCards[0]?.instanceId!==c.instanceId||
      e.details?.poolSize===undefined||!/^[1-9][0-9]*$/.test(e.details.poolSize))return false;
   const marker=actor+':'+round+':'+attempt;if(unique.has(marker)||!doHasProcessedEvent(r.processedEvents,kariyaSampleWitness(e)))return false;unique.add(marker);
 }
 unique.clear();
 for(const e of doEventsOfType(r.events,'kariya_nemesis_win_reward')){
   const p=players.find(p=>p.id===e.playerId),enemy=p&&kariyaNemesis(s,p.id),proof=e.resultId&&r.trustedBattleResultSnapshots?.[e.resultId];
   const key=e.playerId+':'+e.resultId;
   if(!p||!enemy||!proof||unique.has(key)||e.sourceCardId!==p.id+'-'+KARIYA_NEMESIS||e.abilityId!=='kariya.nemesis'||
     e.triggerEventId!==proof.resultId+':win:'+p.id||e.battleId!==proof.battleId||e.battlePhaseResolutionId!==proof.battlePhaseResolutionId||
     e.battlefieldId!==proof.battlefieldId||!proof.winners.includes(p.id)||!proof.battleParticipantIds.includes(enemy)||
     !proof.loserIds.includes(enemy)||proof.winners.includes(enemy)||e.resource!=='victory_points'||!Number.isSafeInteger(e.delta)||e.delta!<0||e.delta!>3)return false;
   unique.add(key);
 }
 return true;
}
