import type {GameState} from '../schema/game';
import type {CardInstance} from '../schema/card';
import type {SafeEvent} from './types';
import {appendProcessedKey,doEventsOfType,doHasProcessedEvent,processedKeysWithPrefix} from '../do-incremental-capture';
import {exactKeys} from './native-master-contracts';
import {MURAMASA_ASCENSION,isMuramasaDefinition,isMuramasaPrintedValue} from './artoira-revised-contracts';
import {isNonRecursivePrintedAttackPower} from './printed-attack-rank';
import {restartBoundaries} from './round-restart-provenance';
import {hasHistoricalAlteraOrbitalEntry,isSupportedAbilityOnlyBattleAttackDefinition} from './battle-attack-eligibility';
import {ALTERA_ORBITAL} from './altera-tear';
import {copiedSkillOriginal} from './temporary-attacks';
import {copyPlayKey,SKILL_COPY_CARD} from './skill-copy-stance';
import {isHistoricalAmakusaCopiedSource} from './amakusa-linked-copy';
import {isAcceptedMasterAscensionUnlockAbility} from './master-ascension-unlock-capability';
import {isFaceUpActualAttackPlayFact} from './attack-entry-facts';
import {isActiveCardSource} from '../core/card-source-state';

const PAIR='artoira_muramasa_pair_printed',ACTIVATION='artoira_muramasa_activation',PROOF='artoira-muramasa-proof:';
export type MuramasaPrintedContributor={instanceId:string;definitionId:string;rank:number};
const whole=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const index=(v:unknown):number|undefined=>typeof v==='string'&&/^(0|[1-9]\d*)$/.test(v)&&whole(Number(v))?Number(v):undefined;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
// The client compiles this shared runtime with ES2020 library types.
const lastRow=<T>(rows:readonly T[]|undefined):T|undefined=>rows&&rows.length?rows[rows.length-1]:undefined;
const playerKnown=(s:GameState,id:unknown)=>typeof id==='string'&&s.players.some(p=>p.id===id);
const events=(s:GameState,type:string)=>doEventsOfType(s.abilityRuntime!.events,type).filter(e=>e.type===type);
const pairs=(s:GameState)=>events(s,PAIR);
const pairKey=(e:SafeEvent)=>JSON.stringify([e.playerId,e.sourceCardId,e.cardInstanceId,e.details?.aSequence,e.details?.bSequence]);
const witness=(e:SafeEvent)=>PROOF+JSON.stringify([e.type,e.roundNumber,e.playerId,e.sourceCardId,e.cardInstanceId,e.details]);
const registered=(s:GameState,e:SafeEvent)=>doHasProcessedEvent(s.abilityRuntime!.processedEvents,witness(e));
const current=(s:GameState,c:CardInstance|undefined,actor:string)=>!!c&&c.controllerPlayerId===actor&&c.zone==='attack_area'&&c.visibility.scope==='public'&&
 isActiveCardSource(s,c.instanceId);
const activations=(s:GameState)=>events(s,ACTIVATION);
const lastActivation=(s:GameState,id:string,before=s.abilityRuntime!.events.length)=>lastRow(activations(s).filter(e=>e.sourceCardId===id&&s.abilityRuntime!.events.indexOf(e)<before));
function activeEpoch(s:GameState,c:CardInstance|undefined,actor:string):SafeEvent|undefined {
 if(!c||!current(s,c,actor))return;
 const e=lastActivation(s,c.instanceId),boundaries=restartBoundaries(s);
 if(e&&boundaries&&e.playerId===actor&&registered(s,e)&&s.abilityRuntime!.events.indexOf(e)>(lastRow(boundaries.get(e.roundNumber!))??-1)&&
    e.details?.physicalDefinition===c.definitionId&&e.details.owner===c.ownerPlayerId&&
    e.details.playSequence===String(s.abilityRuntime!.cardState[c.instanceId]?.playedAtSequence??0))return e;
}
function contributors(s:GameState,e:SafeEvent):MuramasaPrintedContributor[]|undefined {
 const text=e.details?.ordinaryContributors;
 if(typeof text!=='string'||text.length>65536)return;
 let rows:unknown;try{rows=JSON.parse(text)}catch{return;}
 if(!Array.isArray(rows)||rows.length>256||JSON.stringify(rows)!==text)return;
 const seen=new Set<string>();
 for(const row of rows){
  if(!row||!exactKeys(row,['instanceId','definitionId','rank'])||typeof row.instanceId!=='string'||!row.instanceId||typeof row.definitionId!=='string'||!finite(row.rank)||
     row.instanceId===e.sourceCardId||row.instanceId===e.cardInstanceId||seen.has(row.instanceId))return;
  const def=s.abilityRuntime!.pack.cards[row.definitionId],physical=s.cards.find(c=>c.instanceId===row.instanceId);
  const orbital=!!def&&!!physical&&isSupportedAbilityOnlyBattleAttackDefinition(def)&&events(s,'altera_orbital_strike_entered').some(q=>q.cardInstanceId===row.instanceId&&q.abilityId===ALTERA_ORBITAL&&q.playerId===e.playerId&&q.details?.round===String(e.roundNumber)&&typeof q.details?.locationId==='string'&&hasHistoricalAlteraOrbitalEntry(s,physical,q.details.locationId,e.roundNumber!));
  if(!def||!('playKind' in def&&def.playKind==='attack')&&!orbital||isMuramasaPrintedValue(def.cardFace.basePower)||!isNonRecursivePrintedAttackPower(def.cardFace.basePower)||
      (typeof def.cardFace.basePower==='number'&&def.cardFace.basePower!==row.rank))return;
  const copied=events(s,'copied_phase_skill_created').some(c=>c.cardInstanceId===row.instanceId&&c.details?.originalDefinitionId===row.definitionId&&c.playerId===e.playerId);
  const dissolved=events(s,'temporary_attack_dissolved').some(d=>d.sourceCardId===row.instanceId&&d.details?.definitionId===row.definitionId&&d.controllerId===e.playerId);
  if(!(physical&&physical.definitionId===row.definitionId)&&!copied&&!dissolved)return;
  seen.add(row.instanceId);
 }
 return rows as MuramasaPrintedContributor[];
}
function isMuramasaPhysical(s:GameState,c:CardInstance):boolean {
 const r=s.abilityRuntime!;
 const temp=r.cardState[c.instanceId]?.temporaryAttack;if(temp&&(temp.version!==2||!temp.copiedFrom))return false;
 return isMuramasaDefinition(copiedSkillOriginal(s,c)?.original??r.pack.cards[c.definitionId]);
}
function originalProvenance(s:GameState,c:CardInstance,actor:string,round:number,before:number):boolean {
 const r=s.abilityRuntime!;
 if(!isMuramasaPhysical(s,c))return false;
 const temp=r.cardState[c.instanceId]?.temporaryAttack;
 if(temp){
   const fact=r.attackPlayFacts?.[temp.copiedPlayIndex??-1];
   const origin=s.cards.find(q=>q.instanceId===temp.sourceCardId);
   return temp.version===2&&temp.creatorPlayerId===actor&&temp.createdRound===round&&c.ownerPlayerId===actor&&c.generatedBy===temp.sourceCardId&&
    !!origin&&origin.ownerPlayerId===actor&&origin.definitionId===temp.sourceDefinitionId&&
    temp.abilityId==='sc-atalanta-2.copy'&&!!fact&&fact.instanceId===temp.copiedFrom&&fact.playerId===actor&&isFaceUpActualAttackPlayFact(fact)&&
    fact.round===round&&(fact.effectiveDefinitionId??fact.definitionId)===MURAMASA_ASCENSION;
 }
 if(c.definitionId===SKILL_COPY_CARD){
   const copy=copiedSkillOriginal(s,c);
   return copy?.original.id===MURAMASA_ASCENSION&&copy.receipt.playerId===actor&&r.events.indexOf(copy.receipt)<before&&r.abilityUsage[copyPlayKey(c.instanceId)]===1;
 }
 if(c.instanceId.startsWith('amakusa-public-copy:'))return isHistoricalAmakusaCopiedSource(s,actor,c.instanceId,MURAMASA_ASCENSION,round,before);
 if(c.ownerPlayerId!==actor||!s.players.some(p=>p.id===actor&&p.masterCardId==='master.artoira'))return false;
 // Outside-game ascension can only be granted by the native source.
 if(!c.generatedBy)return false;
 const generation=events(s,'card_created').filter(e=>e.cardInstanceId===c.instanceId);
 return c.instanceId==='master-ascension:'+actor+':'+MURAMASA_ASCENSION&&generation.length===1&&generation[0]!.playerId===actor&&generation[0]!.sourceCardId===c.generatedBy&&generation[0]!.abilityId==='sc-shakespeare-2.role-reversal'&&generation[0]!.toZone==='skill'&&
   generation[0]!.movedCount===1&&r.events.indexOf(generation[0]!)<before&&s.cards.some(p=>p.instanceId===c.generatedBy&&p.ownerPlayerId===actor&&p.definitionId==='servant.shakespeare.skill.sc-shakespeare-2'&&r.pack.cards[p.definitionId]?.abilities.some(a=>a.id===generation[0]!.abilityId&&isAcceptedMasterAscensionUnlockAbility(a)));
}
function numberText(value:unknown):number|undefined {
 if(typeof value!=='string'||!value.length)return;
 const n=Number(value);return finite(n)&&String(n)===value?n:undefined;
}
function priorKeys(value:unknown):string[]|undefined {
 if(typeof value!=='string'||value.length>65536)return;
 let rows:unknown;try{rows=JSON.parse(value)}catch{return;}
 return Array.isArray(rows)&&rows.length<=190&&rows.every(x=>typeof x==='string')&&new Set(rows).size===rows.length&&JSON.stringify(rows)===value?rows:undefined;
}
function pairSide(e:SafeEvent,id:string,seq:string|undefined):'a'|'b'|undefined {
 return e.sourceCardId===id&&e.details?.aSequence===seq?'a':e.cardInstanceId===id&&e.details?.bSequence===seq?'b':undefined;
}
function contributionFromPrior(rows:SafeEvent[],keys:string[],id:string,seq:string|undefined,actor:string):number|undefined {
 let sum=0,last=-1;
 for(const k of keys){
  const i=rows.findIndex(p=>pairKey(p)===k);if(i<=last)return;
  const q=rows[i];const side=q&&q.playerId===actor?pairSide(q,id,seq):undefined;
  const value=side?numberText(side==='a'?q?.details?.aReceives:q?.details?.bReceives):undefined;
  if(value===undefined)return;
  sum+=value;last=i;
 }
 return finite(sum)?sum:undefined;
}
/** A specialist epoch is created only by a real successful play or activation.
 * Historic copies can dissolve, but their signed origin and dissolution still name
 * the same physical id. Epochs never overwrite the generic playedAtSequence. */
function activationShape(s:GameState,e:SafeEvent,currentFacts:boolean):boolean {
 const r=s.abilityRuntime!,d=e.details;
 if(!exactKeys(e,['type','roundNumber','playerId','sourceCardId','details'])||e.type!==ACTIVATION||!whole(e.roundNumber)||!e.roundNumber||e.roundNumber>s.round.roundNumber||
   !playerKnown(s,e.playerId)||typeof e.sourceCardId!=='string'||!d||
   !exactKeys(d,['definitionId','physicalDefinition','owner','epoch','kind','fact','playSequence','originalActivation','producer','producerDefinition','producerAbility'])||
   d.definitionId!==MURAMASA_ASCENSION||!playerKnown(s,d.owner)||!isMuramasaDefinition(r.pack.cards[MURAMASA_ASCENSION])||
   index(d.epoch)===undefined||!index(d.epoch)||index(d.epoch)!>r.sequence||index(d.playSequence)===undefined||
   !['play','activate','copy'].includes(d.kind??''))return false;
 const before=r.events.indexOf(e)>=0?r.events.indexOf(e):r.events.length;
 const c=s.cards.find(q=>q.instanceId===e.sourceCardId);
 if(d.kind==='copy'){
   if(d.physicalDefinition!==MURAMASA_ASCENSION||d.owner!==e.playerId||typeof d.originalActivation!=='string'||d.producerAbility!=='sc-atalanta-2.copy'||
      index(d.fact)===undefined||d.producerDefinition!=='servant.atalanta.skill.sc-atalanta-2'||!/^temporary-attack-[1-9][0-9]*$/.test(e.sourceCardId))return false;
   const parent=activations(s).find(q=>q.details?.epoch===d.originalActivation&&q.playerId===e.playerId&&q.roundNumber===e.roundNumber&&r.events.indexOf(q)<before);
   const producer=s.cards.find(q=>q.instanceId===d.producer&&q.definitionId===d.producerDefinition&&q.ownerPlayerId===e.playerId);
   if(!parent||!producer)return false;
   if(c){
     const t=r.cardState[c.instanceId]?.temporaryAttack;
     if(c.definitionId!==d.physicalDefinition||c.ownerPlayerId!==d.owner||!t||t.version!==2||t.sourceCardId!==d.producer||t.abilityId!==d.producerAbility||t.copiedFrom!==parent.sourceCardId||String(t.copiedPlayIndex)!==d.fact||!originalProvenance(s,c,e.playerId!,e.roundNumber,before))return false;
   }else if(!events(s,'temporary_attack_dissolved').some(q=>q.sourceCardId===e.sourceCardId&&q.controllerId===e.playerId&&q.details?.definitionId===d.physicalDefinition&&q.details?.ownerPlayerId===d.owner&&q.details?.round===String(e.roundNumber)&&r.events.indexOf(q)>before))return false;
   if(currentFacts){const f=r.attackPlayFacts?.[index(d.fact)!];if(!f||f.instanceId!==parent.sourceCardId||f.playerId!==e.playerId||!isFaceUpActualAttackPlayFact(f)||f.round!==e.roundNumber||(f.effectiveDefinitionId??f.definitionId)!==MURAMASA_ASCENSION)return false;}
   return true;
 }
 if(d.originalActivation!==''||d.producer!==''||d.producerDefinition!==''||d.producerAbility!==''||!c||c.definitionId!==d.physicalDefinition||c.ownerPlayerId!==d.owner)return false;
 const provenanceRound=c.instanceId.startsWith('amakusa-public-copy:')?(activations(s).find(q=>q.sourceCardId===c.instanceId)?.roundNumber??e.roundNumber):e.roundNumber;
 if(!originalProvenance(s,c,e.playerId!,provenanceRound,before))return false;
 if(d.kind==='play'){
   const n=index(d.fact);if(n===undefined||!index(d.playSequence))return false;
   if(currentFacts){const f=r.attackPlayFacts?.[n];if(!f||f.instanceId!==c.instanceId||f.definitionId!==c.definitionId||f.playerId!==e.playerId||!isFaceUpActualAttackPlayFact(f)||f.round!==e.roundNumber)return false;}
 }else{
   if(d.fact!=='')return false;
   if(currentFacts&&r.abilityUsage['neutral-attack-entry:'+JSON.stringify(['activate',c.instanceId,c.definitionId,e.playerId])]!==e.roundNumber)return false;
 }
 return true;
}
function makeActivation(s:GameState,actor:string,c:CardInstance,kind:'play'|'activate',fact?:number):void {
 const r=s.abilityRuntime!;
 if(!isMuramasaPhysical(s,c)||!current(s,c,actor))return;
 const prior=lastActivation(s,c.instanceId),t=r.cardState[c.instanceId]?.temporaryAttack;
 const playSequence=String(r.cardState[c.instanceId]?.playedAtSequence??0);
 if(kind==='play'&&prior?.details?.playSequence===playSequence)return;
 const parent=t?.copiedFrom?lastActivation(s,t.copiedFrom):undefined;
 const e:SafeEvent={type:ACTIVATION,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:c.instanceId,
   details:{definitionId:MURAMASA_ASCENSION,physicalDefinition:c.definitionId,owner:c.ownerPlayerId,epoch:String(++r.sequence),kind:t?'copy':kind,
    fact:t?String(t.copiedPlayIndex):fact===undefined?'':String(fact),playSequence,originalActivation:t?parent?.details?.epoch??'':'',
    producer:t?.sourceCardId??'',producerDefinition:t?.sourceDefinitionId??'',producerAbility:t?.abilityId??''}};
 if(!activationShape(s,e,true))throw Error('Invalid native Muramasa activation');
 appendProcessedKey(r.processedEvents,witness(e));r.events.push(e);
}
function pairShape(s:GameState,e:SafeEvent,earlier:SafeEvent[]):boolean {
 const r=s.abilityRuntime!,d=e.details;
 if(!exactKeys(e,['type','roundNumber','playerId','sourceCardId','cardInstanceId','details'])||e.type!==PAIR||
   !whole(e.roundNumber)||!e.roundNumber||e.roundNumber>s.round.roundNumber||!playerKnown(s,e.playerId)||
   typeof e.sourceCardId!=='string'||typeof e.cardInstanceId!=='string'||e.sourceCardId===e.cardInstanceId||
   !d||!exactKeys(d,['definitionId','aSequence','bSequence','intakeEpoch','ordinaryContributors','aPrior','bPrior','aReceives','bReceives'])||
   d.definitionId!==MURAMASA_ASCENSION)return false;
 const as=index(d.aSequence),bs=index(d.bSequence),intake=index(d.intakeEpoch);
 if(!as||!bs||!intake||as>=bs||bs>intake||intake>r.sequence)return false;
 const before=r.events.indexOf(e)>=0?r.events.indexOf(e):r.events.length;
 const a=lastActivation(s,e.sourceCardId,before),b=lastActivation(s,e.cardInstanceId,before);
 if(!a||!b||a.playerId!==e.playerId||b.playerId!==e.playerId||a.details?.epoch!==d.aSequence||b.details?.epoch!==d.bSequence)return false;
 const timing=lastRow(activations(s).filter(q=>r.events.indexOf(q)<before));
 if(!timing||timing.details?.epoch!==d.intakeEpoch||timing.playerId!==e.playerId||timing.roundNumber!==e.roundNumber||
   r.events.slice(r.events.indexOf(timing)+1,before).some(q=>q.type!==PAIR||q.playerId!==e.playerId||q.details?.intakeEpoch!==d.intakeEpoch))return false;
 const rows=contributors(s,e),aKeys=priorKeys(d.aPrior),bKeys=priorKeys(d.bPrior);if(!rows||!aKeys||!bKeys)return false;
 const sum=rows.reduce((n,c)=>n+c.rank,0);
 const aPrior=contributionFromPrior(earlier,aKeys,e.sourceCardId,d.aSequence,e.playerId!),bPrior=contributionFromPrior(earlier,bKeys,e.cardInstanceId,d.bSequence,e.playerId!);
 const batch=earlier.filter(q=>q.playerId===e.playerId&&q.details?.intakeEpoch===d.intakeEpoch);
 const earlierA=batch.filter(q=>pairSide(q,e.sourceCardId!,d.aSequence)).map(pairKey),earlierB=batch.filter(q=>pairSide(q,e.cardInstanceId!,d.bSequence)).map(pairKey);
 const last=lastRow(batch),lastA=index(last?.details?.aSequence),lastB=index(last?.details?.bSequence);
 const sameEpochA=aKeys.filter(k=>batch.some(q=>pairKey(q)===k)),sameEpochB=bKeys.filter(k=>batch.some(q=>pairKey(q)===k));
 if(JSON.stringify(sameEpochA)!==JSON.stringify(earlierA)||JSON.stringify(sameEpochB)!==JSON.stringify(earlierB)||
   last&&(lastA===undefined||lastB===undefined||as<lastA||as===lastA&&bs<=lastB)||
   !finite(sum)||aPrior===undefined||bPrior===undefined||numberText(d.bReceives)!==sum+aPrior||numberText(d.aReceives)!==sum+bPrior+(sum+aPrior))return false;
 // No obsolete partner activation can be used as a prior contribution.
 return [...aKeys,...bKeys].every(k=>{const p=earlier.find(q=>pairKey(q)===k);return !!p&&lastActivation(s,p.sourceCardId!,before)?.details?.epoch===p.details?.aSequence&&lastActivation(s,p.cardInstanceId!,before)?.details?.epoch===p.details?.bSequence;});
}
function livePriorPairs(s:GameState,source:CardInstance):SafeEvent[] {
 const entries=pairs(s);if(!entries.length)return [];
 const boundaries=restartBoundaries(s),epoch=activeEpoch(s,source,source.controllerPlayerId)?.details?.epoch;
 if(!boundaries||!epoch)return [];
 return entries.filter(e=>{
   const side=pairSide(e,source.instanceId,epoch);
   if(!side||!registered(s,e)||s.abilityRuntime!.events.indexOf(e)<=(lastRow(boundaries.get(e.roundNumber!))??-1)||e.playerId!==source.controllerPlayerId)return false;
   const partner=s.cards.find(c=>c.instanceId===(side==='a'?e.cardInstanceId:e.sourceCardId));
   return activeEpoch(s,partner,e.playerId!)?.details?.epoch===(side==='a'?e.details?.bSequence:e.details?.aSequence);
 });
}
/** Pure ordering only; candidates have already been authenticated by the
 * caller. The reader and writer share one arithmetic, with no recursion. */
export function orderedMuramasaPairPlan<T extends {epoch:string}>(input:readonly T[]):Array<readonly [T,T]> {
 const ordered=[...input].sort((a,b)=>Number(a.epoch)-Number(b.epoch));
 return ordered.flatMap((a,i)=>ordered.slice(i+1).map(b=>[a,b] as const));
}
export function muramasaPairAmounts(ordinary:number,aPrior:number,bPrior:number):Readonly<{aReceives:number;bReceives:number}> {
 const bReceives=ordinary+aPrior;
 return {aReceives:ordinary+bPrior+bReceives,bReceives};
}
function pairNewCoexistence(s:GameState,actor:string,rows:MuramasaPrintedContributor[]):void {
 const r=s.abilityRuntime!;
 const active=s.cards.filter(c=>c.controllerPlayerId===actor&&isMuramasaPhysical(s,c)).flatMap(c=>{
   const e=activeEpoch(s,c,actor);return e?[{card:c,epoch:e.details!.epoch!}]:[];
 }).sort((a,b)=>Number(a.epoch)-Number(b.epoch));
 if(active.length<2)return;
 if(active.length>20)throw Error('Muramasa pair count exceeds bounded actual attacks');
 const intakeEpoch=lastRow(active)!.epoch, sum=rows.reduce((n,c)=>n+c.rank,0);
 for(const [left,right] of orderedMuramasaPairPlan(active)){
  const {card:a,epoch:as}=left,{card:b,epoch:bs}=right;
  const key=JSON.stringify([actor,a.instanceId,b.instanceId,as,bs]),prior=pairs(s);
  if(prior.some(q=>pairKey(q)===key))continue;
  const ap=livePriorPairs(s,a).map(pairKey),bp=livePriorPairs(s,b).map(pairKey);
  const av=contributionFromPrior(prior,ap,a.instanceId,as,actor),bv=contributionFromPrior(prior,bp,b.instanceId,bs,actor);
  if(av===undefined||bv===undefined)throw Error('Invalid Muramasa prior contributions');
  const {aReceives,bReceives}=muramasaPairAmounts(sum,av,bv);
  const e:SafeEvent={type:PAIR,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:a.instanceId,cardInstanceId:b.instanceId,
   details:{definitionId:MURAMASA_ASCENSION,aSequence:as,bSequence:bs,intakeEpoch,ordinaryContributors:JSON.stringify(rows),
    aPrior:JSON.stringify(ap),bPrior:JSON.stringify(bp),aReceives:String(aReceives),bReceives:String(bReceives)}};
  if(!pairShape(s,e,prior)||registered(s,e))throw Error('Invalid committed Muramasa pair');
  appendProcessedKey(r.processedEvents,witness(e));r.events.push(e);
 }
}
/** The real committed batch writer only, after all actual physical choices
 * became active. Record all epochs first, then create missing pairs in actual order. */
export function recordMuramasaPairs(s:GameState,actor:string,start:number,rows:MuramasaPrintedContributor[]):void {
 const r=s.abilityRuntime!,facts=r.attackPlayFacts??[];
 for(let i=start;i<facts.length;i++){
  const f=facts[i]!,c=s.cards.find(q=>q.instanceId===f.instanceId);
  if(c&&isFaceUpActualAttackPlayFact(f)&&f.playerId===actor)makeActivation(s,actor,c,'play',i);
 }
 pairNewCoexistence(s,actor,rows);
}
/** Non-play activation (including genuine temporary copy) uses the same epoch
 * and first-coexistence calculation; closed/dark/returned epochs never revive. */
export function recordMuramasaActivation(s:GameState,source:CardInstance,ordinary:()=>MuramasaPrintedContributor[]):void {
 if(source.zone!=='attack_area'||!isMuramasaPhysical(s,source)||!current(s,source,source.controllerPlayerId))return;
 makeActivation(s,source.controllerPlayerId,source,'activate');
 pairNewCoexistence(s,source.controllerPlayerId,ordinary());
}
export function frozenMuramasaContribution(s:GameState,source:CardInstance):number {
 const seq=activeEpoch(s,source,source.controllerPlayerId)?.details?.epoch;
 if(!seq)return 0;
 const entries=livePriorPairs(s,source);
 return contributionFromPrior(entries,entries.map(pairKey),source.instanceId,seq,source.controllerPlayerId)??0;
}
export function validMuramasaPairHistory(s:GameState):boolean {
 const r=s.abilityRuntime;if(!r)return true;
 const as=activations(s),ps=pairs(s),all=[...as,...ps],keys=processedKeysWithPrefix(r.processedEvents,PROOF),expected=all.map(witness);
 if(keys.length!==expected.length||new Set(keys).size!==keys.length||new Set(expected).size!==expected.length||expected.some(k=>!doHasProcessedEvent(r.processedEvents,k)))return false;
 // The pair authority has nothing to validate in a match with no Muramasa
 // physical cards or dedicated history. In particular, do not revalidate an
 // unrelated authored Nursery restart under this card-specific contract.
 if(!all.length&&!s.cards.some(c=>c.definitionId===MURAMASA_ASCENSION||
    isMuramasaDefinition(copiedSkillOriginal(s,c)?.original??r.pack.cards[c.definitionId])))return true;
 if(!isMuramasaDefinition(r.pack.cards[MURAMASA_ASCENSION]))return !all.length;
 const boundaries=restartBoundaries(s);if(!boundaries)return false;
 const last=lastRow(boundaries.get(s.round.roundNumber))??-1;
 let greatest=0;const seen=new Set<string>(),earlier:SafeEvent[]=[],playEntries=new Set<string>(),copiedEntries=new Set<string>();
 for(const e of as){
  const epoch=index(e.details?.epoch);
  if(!epoch||epoch<=greatest||!activationShape(s,e,e.roundNumber===s.round.roundNumber&&r.events.indexOf(e)>last))return false;
  if(e.details?.kind==='play'){
    const restart=lastRow(boundaries.get(e.roundNumber!)?.filter(i=>i<r.events.indexOf(e)))??-1;
    const key=JSON.stringify([e.sourceCardId,e.details.playSequence]),factKey=JSON.stringify([e.sourceCardId,e.roundNumber,restart,e.details.fact]);
    if(playEntries.has(key)||playEntries.has(factKey))return false;
    playEntries.add(key);playEntries.add(factKey);
  }else if(e.details?.kind==='copy'){
    if(copiedEntries.has(e.sourceCardId!))return false;
    copiedEntries.add(e.sourceCardId!);
  }
  greatest=epoch;
 }
 for(const e of ps){
  if(seen.has(pairKey(e))||!pairShape(s,e,earlier))return false;
  seen.add(pairKey(e));earlier.push(e);
 }
 // Currently active, authenticated same-controller epochs must be paired.
 // Absence is not allowed to understate the printed value after restoration.
 for(const p of s.players){
  const ac=s.cards.filter(c=>c.controllerPlayerId===p.id&&isMuramasaPhysical(s,c)&&current(s,c,p.id));
  const rows=ac.map(c=>activeEpoch(s,c,p.id));
  if(rows.some(e=>!e))return false;
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
   const a=rows[i]!,b=rows[j]!;
   if(!ps.some(e=>e.playerId===p.id&&(e.details?.aSequence===a.details!.epoch&&e.details?.bSequence===b.details!.epoch||e.details?.aSequence===b.details!.epoch&&e.details?.bSequence===a.details!.epoch)))return false;
  }
 }
 return true;
}
