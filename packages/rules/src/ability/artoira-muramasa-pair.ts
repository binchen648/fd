import type {GameState} from '../schema/game';
import type {CardInstance} from '../schema/card';
import type {SafeEvent} from './types';
import {appendProcessedKey,doEventsOfType,doHasProcessedEvent,processedKeysWithPrefix} from '../do-incremental-capture';
import {exactKeys} from './native-master-contracts';
import {MURAMASA_ASCENSION,isMuramasaDefinition,isMuramasaPrintedValue} from './artoira-revised-contracts';
import {isNonRecursivePrintedAttackPower} from './printed-attack-rank';
import {restartBoundaries} from './round-restart-provenance';
import {isSupportedAbilityOnlyBattleAttackDefinition} from './battle-attack-eligibility';
import {ALTERA_ORBITAL} from './altera-tear';

const PAIR='artoira_muramasa_pair_printed',RETIRED='artoira_muramasa_pair_retired',PROOF='artoira-muramasa-proof:';
export type MuramasaPrintedContributor={instanceId:string;definitionId:string;rank:number};
const whole=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const index=(v:unknown):number|undefined=>typeof v==='string'&&/^(0|[1-9]\d*)$/.test(v)&&whole(Number(v))?Number(v):undefined;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const playerKnown=(s:GameState,id:unknown)=>typeof id==='string'&&s.players.some(p=>p.id===id);
const events=(s:GameState,type:string)=>doEventsOfType(s.abilityRuntime!.events,type).filter(e=>e.type===type);
const pairs=(s:GameState)=>events(s,PAIR);
const pairKey=(e:SafeEvent)=>JSON.stringify([e.roundNumber,e.playerId,e.sourceCardId,e.cardInstanceId,e.details?.aSequence,e.details?.bSequence]);
const witness=(e:SafeEvent)=>PROOF+JSON.stringify([e.type,e.roundNumber,e.playerId,e.sourceCardId,e.cardInstanceId,e.details]);
const registered=(s:GameState,e:SafeEvent)=>doHasProcessedEvent(s.abilityRuntime!.processedEvents,witness(e));
const current=(s:GameState,c:CardInstance|undefined,actor:string,seq:string|undefined)=>!!c&&c.controllerPlayerId===actor&&c.zone==='attack_area'&&c.visibility.scope==='public'&&
 s.abilityRuntime!.cardState[c.instanceId]?.active===true&&!s.abilityRuntime!.cardState[c.instanceId]?.faceDown&&String(s.abilityRuntime!.cardState[c.instanceId]?.playedAtSequence)===seq;
function contributors(s:GameState,e:SafeEvent):MuramasaPrintedContributor[]|undefined {
 const text=e.details?.ordinaryContributors;
 if(typeof text!=='string'||text.length>65536)return;
 let rows:unknown;try{rows=JSON.parse(text)}catch{return;}
 if(!Array.isArray(rows)||rows.length>256||JSON.stringify(rows)!==text)return;
 const seen=new Set<string>();
 for(const row of rows){
  if(!row||!exactKeys(row,['instanceId','definitionId','rank'])||typeof row.instanceId!=='string'||!row.instanceId||typeof row.definitionId!=='string'||!finite(row.rank)||
     row.instanceId===e.sourceCardId||row.instanceId===e.cardInstanceId||seen.has(row.instanceId))return;
  const def=s.abilityRuntime!.pack.cards[row.definitionId];
  const orbital=!!def&&isSupportedAbilityOnlyBattleAttackDefinition(def)&&events(s,'altera_orbital_strike_entered').some(q=>q.cardInstanceId===row.instanceId&&q.sourceCardId===row.instanceId&&q.abilityId===ALTERA_ORBITAL&&q.playerId===e.playerId&&q.details?.round===String(e.roundNumber)&&typeof q.details?.locationId==='string');
  if(!def||!('playKind' in def&&def.playKind==='attack')&&!orbital||isMuramasaPrintedValue(def.cardFace.basePower)||!isNonRecursivePrintedAttackPower(def.cardFace.basePower)||
      (typeof def.cardFace.basePower==='number'&&def.cardFace.basePower!==row.rank))return;
  const physical=s.cards.find(c=>c.instanceId===row.instanceId);
  const copied=events(s,'copied_phase_skill_created').some(c=>c.cardInstanceId===row.instanceId&&c.details?.originalDefinitionId===row.definitionId&&c.playerId===e.playerId);
  const dissolved=events(s,'temporary_attack_dissolved').some(d=>d.sourceCardId===row.instanceId&&d.details?.definitionId===row.definitionId&&d.controllerId===e.playerId);
  if(!(physical&&physical.definitionId===row.definitionId)&&!copied&&!dissolved)return;
  seen.add(row.instanceId);
 }
 return rows as MuramasaPrintedContributor[];
}
function pairShape(s:GameState,e:SafeEvent,currentFacts:boolean):boolean {
 const r=s.abilityRuntime!,d=e.details;
 if(!exactKeys(e,['type','roundNumber','playerId','sourceCardId','cardInstanceId','details'])||e.type!==PAIR||!whole(e.roundNumber)||!e.roundNumber||e.roundNumber>s.round.roundNumber||
   !playerKnown(s,e.playerId)||typeof e.sourceCardId!=='string'||typeof e.cardInstanceId!=='string'||e.sourceCardId===e.cardInstanceId||
   !d||!exactKeys(d,['definitionId','aOwner','bOwner','aSequence','bSequence','aFact','bFact','batchStart','batchEnd','ordinaryContributors'])||d.definitionId!==MURAMASA_ASCENSION||
   !playerKnown(s,d.aOwner)||!playerKnown(s,d.bOwner)||!isMuramasaDefinition(r.pack.cards[MURAMASA_ASCENSION]))return false;
 const aSeq=index(d.aSequence),bSeq=index(d.bSequence),aFact=index(d.aFact),bFact=index(d.bFact),start=index(d.batchStart),end=index(d.batchEnd);
 if(aSeq===undefined||bSeq===undefined||aFact===undefined||bFact===undefined||start===undefined||end===undefined||!aSeq||aSeq>=bSeq||bSeq>r.sequence||start>aFact||aFact>=bFact||bFact>=end||end-start>128)return false;
 const a=s.cards.find(c=>c.instanceId===e.sourceCardId),b=s.cards.find(c=>c.instanceId===e.cardInstanceId);
 // This native milestone admits two canonical physical instances only. Temporary-on-play copy paths are held pending native evidence.
 if(!a||!b||a.definitionId!==MURAMASA_ASCENSION||b.definitionId!==MURAMASA_ASCENSION||a.ownerPlayerId!==d.aOwner||b.ownerPlayerId!==d.bOwner)return false;
 const rows=contributors(s,e);if(!rows)return false;
 const sum=rows.reduce((n,c)=>n+c.rank,0);if(!finite(sum)||!finite(sum*2))return false;
 if(!currentFacts)return true;
 const facts=r.attackPlayFacts??[];
 return end<=facts.length&&facts.slice(start,end).every(f=>f.playerId===e.playerId&&f.round===e.roundNumber)&&
   [aFact,bFact].every((i,j)=>facts[i]?.instanceId===[e.sourceCardId,e.cardInstanceId][j]&&facts[i]?.definitionId===MURAMASA_ASCENSION&&facts[i]?.faceDown===false)&&
   facts.slice(start,end).filter(f=>f.definitionId===MURAMASA_ASCENSION&&!f.faceDown).length===2&&
   [[a,aSeq],[b,bSeq]].every(([c,seq])=>{const physical=c as CardInstance;const current=r.cardState[physical.instanceId];
     return facts.slice(end).some(f=>f.instanceId===physical.instanceId)||current?.playedAtSequence===seq;});
}
/** The real committed batch writer only, after all actual physical choices became active and before any on-play callback. */
export function recordMuramasaPair(s:GameState,actor:string,start:number,rows:MuramasaPrintedContributor[]):void {
 const r=s.abilityRuntime!,facts=r.attackPlayFacts??[],end=facts.length;
 const matches=facts.map((fact,i)=>({fact,i})).slice(start,end).filter(({fact})=>fact.definitionId===MURAMASA_ASCENSION&&!fact.faceDown);
 if(matches.length!==2)return; // >=3 is not yet a proven native scenario; do not silently invent an order.
 const [a,b]=matches.map(({fact})=>s.cards.find(c=>c.instanceId===fact.instanceId));if(!a||!b)return;
 const as=r.cardState[a.instanceId]?.playedAtSequence,bs=r.cardState[b.instanceId]?.playedAtSequence;
 if(!current(s,a,actor,String(as))||!current(s,b,actor,String(bs))||r.cardState[a.instanceId]?.temporaryAttack||r.cardState[b.instanceId]?.temporaryAttack)return;
 const e:SafeEvent={type:PAIR,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:a.instanceId,cardInstanceId:b.instanceId,
  details:{definitionId:MURAMASA_ASCENSION,aOwner:a.ownerPlayerId,bOwner:b.ownerPlayerId,aSequence:String(as),bSequence:String(bs),
   aFact:String(matches[0]!.i),bFact:String(matches[1]!.i),batchStart:String(start),batchEnd:String(end),ordinaryContributors:JSON.stringify(rows)}};
 if(!pairShape(s,e,true)||registered(s,e)||pairs(s).some(q=>pairKey(q)===pairKey(e)))throw Error('Invalid committed Muramasa pair');
 appendProcessedKey(r.processedEvents,witness(e));r.events.push(e);
}
function retired(s:GameState,e:SafeEvent):boolean{
 return events(s,RETIRED).some(q=>q.details?.pairKey===pairKey(e)&&registered(s,q));
}
/** Only the original, explicitly simultaneous play can grant a mutual contribution. */
export function frozenMuramasaContribution(s:GameState,source:CardInstance):number {
 const entries=pairs(s);if(!entries.length)return 0;
 const boundaries=restartBoundaries(s);if(!boundaries)return 0;
 const seq=String(s.abilityRuntime!.cardState[source.instanceId]?.playedAtSequence);
 const matching=entries.filter(e=>registered(s,e)&&!retired(s,e)&&s.abilityRuntime!.events.indexOf(e)>(boundaries.get(e.roundNumber!)?.at(-1)??-1)&&e.playerId===source.controllerPlayerId&&
  (e.sourceCardId===source.instanceId&&e.details?.aSequence===seq||e.cardInstanceId===source.instanceId&&e.details?.bSequence===seq));
 if(matching.length!==1)return 0;
 const e=matching[0]!,as=e.sourceCardId===source.instanceId;
 if(!current(s,source,e.playerId!,as?e.details?.aSequence:e.details?.bSequence))return 0;
 const partner=s.cards.find(c=>c.instanceId===(as?e.cardInstanceId:e.sourceCardId));
 if(!current(s,partner,e.playerId!,as?e.details?.bSequence:e.details?.aSequence))return 0;
 const rows=contributors(s,e);if(!rows)return 0;
 const sum=rows.reduce((n,c)=>n+c.rank,0);return as?2*sum:sum;
}
/** Shared real activation writer; retire the old pair only if this physical
 * activation still has the old sequence (normal fresh play already replaces it). */
export function retireMuramasaPairOnActivation(s:GameState,source:CardInstance):void {
 if(source.definitionId!==MURAMASA_ASCENSION||source.zone!=='attack_area')return;
 const r=s.abilityRuntime!;if(!r||!isMuramasaDefinition(r.pack.cards[MURAMASA_ASCENSION]))return;
 const seq=String(r.cardState[source.instanceId]?.playedAtSequence);
 for(const pair of pairs(s)){
  if(!registered(s,pair)||retired(s,pair)||!(pair.sourceCardId===source.instanceId&&pair.details?.aSequence===seq||pair.cardInstanceId===source.instanceId&&pair.details?.bSequence===seq))continue;
  const e:SafeEvent={type:RETIRED,roundNumber:s.round.roundNumber,playerId:source.controllerPlayerId,sourceCardId:source.instanceId,
   details:{pairKey:pairKey(pair),definitionId:MURAMASA_ASCENSION,sequence:seq}};
  appendProcessedKey(r.processedEvents,witness(e));r.events.push(e);
 }
}
/** Signed restore checks paired event and independent processed evidence, actual
 * facts still available in the current uninterrupted round, and immutable historical physical identities. */
export function validMuramasaPairHistory(s:GameState):boolean {
 const r=s.abilityRuntime;if(!r)return true;
 const ps=pairs(s),rs=events(s,RETIRED),all=[...ps,...rs],keys=processedKeysWithPrefix(r.processedEvents,PROOF),expected=all.map(witness);
 if(keys.length!==expected.length||new Set(keys).size!==keys.length||new Set(expected).size!==expected.length||expected.some(k=>!doHasProcessedEvent(r.processedEvents,k)))return false;
 if(!all.length)return true;
 const boundaries=restartBoundaries(s);if(!boundaries)return false;
 const last=boundaries.get(s.round.roundNumber)?.at(-1)??-1;
 const seen=new Set<string>(),life=new Set<string>();
 for(const e of ps){
  if(seen.has(pairKey(e))||!pairShape(s,e,e.roundNumber===s.round.roundNumber&&r.events.indexOf(e)>last))return false;
  seen.add(pairKey(e));
  for(const [id,seq] of [[e.sourceCardId,e.details?.aSequence],[e.cardInstanceId,e.details?.bSequence]]){
   const k=JSON.stringify([id,seq]);if(life.has(k))return false;life.add(k);
  }
 }
 const retiredKeys=new Set<string>();
 for(const e of rs){
  if(!exactKeys(e,['type','roundNumber','playerId','sourceCardId','details'])||!whole(e.roundNumber)||!e.roundNumber||e.roundNumber>s.round.roundNumber||!playerKnown(s,e.playerId)||
    !e.details||!exactKeys(e.details,['pairKey','definitionId','sequence'])||e.details.definitionId!==MURAMASA_ASCENSION||typeof e.details.pairKey!=='string'||retiredKeys.has(e.details.pairKey))return false;
  const p=ps.find(p=>pairKey(p)===e.details?.pairKey);
  if(!p||e.roundNumber<p.roundNumber!||r.events.indexOf(p)>=r.events.indexOf(e)||!(p.sourceCardId===e.sourceCardId&&p.details?.aSequence===e.details.sequence||p.cardInstanceId===e.sourceCardId&&p.details?.bSequence===e.details.sequence))return false;
  if(e.roundNumber===s.round.roundNumber&&r.events.indexOf(e)>last&&r.abilityUsage['neutral-attack-entry:'+JSON.stringify(['activate',e.sourceCardId,MURAMASA_ASCENSION,e.playerId])]!==e.roundNumber)return false;
  retiredKeys.add(e.details.pairKey);
 }
 return true;
}
