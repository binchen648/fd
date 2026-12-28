import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AbilityRuntime, AuthoringAbility, EffectContext, ExecutableCardDefinition, PendingDecision, SafeEvent } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import { doEventsOfType, doHasProcessedEvent } from '../do-incremental-capture';
import { exactKeys } from './native-master-contracts';
import { liveGrantedMasterSource } from './native-master-granted-source';
import { isAcceptedMasterAscensionUnlockAbility } from './master-ascension-unlock-capability';
import { TOKIOMI_MASTER } from './tokiomi-contracts';
import { exactNurseryRestartSource } from './carmilla-native-bloodbath';
import { isHistoricalAmakusaCopiedSource } from './amakusa-linked-copy';
import { TOKIOMI_ELEMENTALIST,TOKIOMI_FIRE,TOKIOMI_CREST,TOKIOMI_FIRE_PROVISION,TOKIOMI_BURN_KEY,TOKIOMI_BURN,
  completeTokiomiBurnDefinitions,isTokiomiFireProvision,isTokiomiBurnUpgrade } from './tokiomi-burn-contracts';

const ROOT='match-session-game-start';
export const BURN_BATCH='tokiomi_burn_v1_batch', BURN_QUOTE='tokiomi_burn_v1_quote', BURN_SETTLED='tokiomi_burn_v1_settled';
export const BURN_APPLIED='tokiomi_burn_v1_applied', BURN_REMOVED='tokiomi_burn_v1_removed', BURN_PAYMENT='tokiomi_burn_v1_payment';
export const BURN_REMOVE='rule.tokiomi.burn-removal';
export const BURN_TARGET='tokiomi-burn-removal';
const receiptRows=(s:GameState,type:string)=>s.abilityRuntime?doEventsOfType(s.abilityRuntime.events,type).filter(e=>e.type===type):[];
const isKey=(v:unknown,prefix:string):v is string=>typeof v==='string'&&new RegExp('^'+prefix+'-[1-9][0-9]*$').test(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const decimal=(v:unknown):number|undefined=>typeof v==='string'&&/^(0|[1-9][0-9]*)$/.test(v)&&int(Number(v))?Number(v):undefined;
const livePlayer=(s:GameState,id:string)=>s.players.some(p=>p.id===id&&p.status==='active');
export function tokiomiOwner(s:GameState):string|undefined {
  const owners=s.players.filter(p=>p.masterCardId===TOKIOMI_MASTER);
  return owners.length===1?owners[0]!.id:undefined;
}
function complete(s:GameState):boolean {
  return !!s.abilityRuntime?.pack.contentIdentity&&completeTokiomiBurnDefinitions(s.abilityRuntime.pack.cards as Record<string,ExecutableCardDefinition>);
}
export function trustedTokiomiFireProvision(s:GameState,ctx:EffectContext,a:AuthoringAbility):boolean {
  const r=s.abilityRuntime,owner=tokiomiOwner(s),source=s.cards.find(c=>c.instanceId===ctx.sourceCardId);
  return !!r&&!!owner&&livePlayer(s,owner)&&ctx.controllerId===owner&&complete(s)&&isTokiomiFireProvision(a)&&
    source?.instanceId===owner+'-'+TOKIOMI_ELEMENTALIST&&source.definitionId===TOKIOMI_ELEMENTALIST&&
    source.ownerPlayerId===owner&&source.controllerPlayerId===owner&&source.zone==='skill'&&!source.generatedBy&&
    isActiveAbilitySource(s,source.instanceId)&&!r.preventEffects&&s.round.roundNumber===1&&
    ctx.event?.type==='game_start'&&ctx.event.id===ROOT&&exactKeys(ctx.event,['type','id'])&&
    doHasProcessedEvent(r.processedEvents,ROOT)&&!s.cards.some(c=>c.definitionId===TOKIOMI_FIRE);
}
/** Historical native grant, not a live-source predicate. It remains true when
 * the original source closes. Actual use/crest applicability is checked separately. */
function nativeFireReceipt(s:GameState,owner:string):SafeEvent|undefined {
  const r=s.abilityRuntime;
  if(!r||!complete(s)||tokiomiOwner(s)!==owner||!doHasProcessedEvent(r.processedEvents,ROOT))return;
  const id=owner+'-'+TOKIOMI_ELEMENTALIST;
  const native=s.cards.find(c=>c.instanceId===id&&c.ownerPlayerId===owner&&c.definitionId===TOKIOMI_ELEMENTALIST&&!c.generatedBy);
  if(!native)return;
  const receipts=receiptRows(s,'card_created').filter(e=>e.sourceCardId===id&&e.abilityId===TOKIOMI_FIRE_PROVISION);
  const e=receipts[0];
  return receipts.length===1&&e?.playerId===owner&&e.toZone==='skill'&&e.movedCount===1&&isKey(e.cardInstanceId,'provisioned-skill')?e:undefined;
}
export function isNativeTokiomiFire(s:GameState,physical:CardInstance):boolean {
  const r=s.abilityRuntime, owner=tokiomiOwner(s);
  return !!r&&!!owner&&livePlayer(s,owner)&&physical.definitionId===TOKIOMI_FIRE&&
    physical.ownerPlayerId===owner&&physical.controllerPlayerId===owner&&physical.generatedBy===owner+'-'+TOKIOMI_ELEMENTALIST&&
    !r.cardState[physical.instanceId]?.temporaryAttack&&
    s.cards.filter(c=>c.instanceId===physical.instanceId||c.definitionId===TOKIOMI_FIRE&&!r.cardState[c.instanceId]?.temporaryAttack).length===1&&
    nativeFireReceipt(s,owner)?.cardInstanceId===physical.instanceId;
}
type Suppressed=(s:GameState,sourceId:string)=>boolean;
export function liveTokiomiCrest(s:GameState,suppressed:Suppressed):CardInstance|undefined {
  const owner=tokiomiOwner(s);
  if(!owner||!complete(s))return;
  const crest=liveGrantedMasterSource(s,owner,TOKIOMI_CREST,isTokiomiBurnUpgrade);
  return crest&&!suppressed(s,crest.instanceId)?crest:undefined;
}
export function tokiomiBurnCount(s:GameState,actor:string):number {
  const value=s.abilityRuntime?.structuredPlayerFlagsByPlayer?.[actor]?.[TOKIOMI_BURN_KEY];
  return int(value)?value:0;
}

type Batch={id:string;actor:string;round:number;start:number;end:number;first:number;second:number};
type Quote={id:string;batchId:string;actor:string;round:number;version:number;previous?:string;price:0|2;actual:0|2|'unavailable';crest?:string};
type Settlement={batchId:string;actor:string;round:number;quoteId?:string;outcome:'keep'|'remove'|'expired'};
type Chain={batch:Batch;quotes:Quote[];settled?:Settlement;restartIndex?:number};
const lastQuote=(chain:Chain|undefined):Quote|undefined=>chain?.quotes[chain.quotes.length-1];
function parseBatch(e:SafeEvent):Batch|undefined {
  const d=e.details;
  if(!e.playerId||e.controllerId!==e.playerId||e.visibility!==e.playerId||e.abilityId!==BURN_REMOVE||
     !isKey(e.triggerEventId,'tokiomi-burn-batch')||!int(e.roundNumber)||!e.roundNumber||
     !exactKeys(e,['type','playerId','controllerId','visibility','abilityId','triggerEventId','roundNumber','details'])||
     !d||!exactKeys(d,['version','start','end','first','second'])||d.version!=='1')return;
  const start=decimal(d.start),end=decimal(d.end),first=decimal(d.first),second=decimal(d.second);
  if(start===undefined||end===undefined||first===undefined||second===undefined||start>=end||first<start||first>=end||
     second<start||second>=end||first===second)return;
  return {id:e.triggerEventId,actor:e.playerId,round:e.roundNumber,start,end,first,second};
}
type RecordedAttackFact=NonNullable<AbilityRuntime['attackPlayFacts']>[number];
/** Structural comparison of the immutable actual-play ledger, never card state. */
function matchesRecordedAttackFact(fact:RecordedAttackFact,expected:Partial<RecordedAttackFact>):boolean {
  return Object.entries(expected).every(([key,value])=>fact[key as keyof RecordedAttackFact]===value);
}
function currentBatchFacts(s:GameState,b:Omit<Batch,'id'>):{first:RecordedAttackFact;second:RecordedAttackFact}|undefined {
  const facts=s.abilityRuntime?.attackPlayFacts??[];
  if(b.round!==s.round.roundNumber||b.start<0||b.end>facts.length||b.start>=b.end||b.first<b.start||b.first>=b.end||
     b.second<b.start||b.second>=b.end||b.first===b.second)return;
  const batch=facts.slice(b.start,b.end),first=facts[b.first],second=facts[b.second];
  if(batch.length!==b.end-b.start||new Set(batch.map(f=>f.instanceId)).size!==batch.length||
     !batch.every(f=>matchesRecordedAttackFact(f,{round:b.round,playerId:b.actor}))||!first||!second||first.instanceId===second.instanceId)return;
  return {first,second};
}
function bothRecordedDark(facts:{first:RecordedAttackFact;second:RecordedAttackFact}):boolean {
  return [facts.first,facts.second].every(fact=>matchesRecordedAttackFact(fact,{faceDown:true}));
}
function matchesCurrentFacts(s:GameState,b:Batch):boolean {
  const facts=currentBatchFacts(s,b);
  return !!facts&&bothRecordedDark(facts);
}
function parseQuote(e:SafeEvent):Quote|undefined {
  const d=e.details;
  if(!e.playerId||e.controllerId!==e.playerId||e.visibility!==e.playerId||e.abilityId!==BURN_REMOVE||
     !isKey(e.triggerEventId,'tokiomi-burn-quote')||!int(e.roundNumber)||!e.roundNumber||
     !d||!isKey(d.batchId,'tokiomi-burn-batch')||!exactKeys(d,['batchId','version','price','actual',...(d.previous?['previous']:[])])||
     !exactKeys(e,['type','playerId','controllerId','visibility','abilityId','triggerEventId','roundNumber','details',...(e.sourceCardId?['sourceCardId']:[])]))return;
  const version=decimal(d.version),price=decimal(d.price),actual=d.actual==='unavailable'?'unavailable':decimal(d.actual);
  if(!version||(price!==0&&price!==2)||(actual!==0&&actual!==2&&actual!=='unavailable')||
     (price===0&&(actual!==0||e.sourceCardId!==undefined))||(price===2&&!e.sourceCardId)||
     (version===1?d.previous!==undefined:!isKey(d.previous,'tokiomi-burn-quote')))return;
  return {id:e.triggerEventId,batchId:d.batchId,actor:e.playerId,round:e.roundNumber,version,price,actual,
    ...(d.previous?{previous:d.previous}:{}),...(e.sourceCardId?{crest:e.sourceCardId}:{})};
}
function parseSettlement(e:SafeEvent):Settlement|undefined {
  const d=e.details,outcome=d?.outcome;
  if(!e.playerId||e.controllerId!==e.playerId||e.visibility!==e.playerId||e.abilityId!==BURN_REMOVE||
     !isKey(e.triggerEventId,'tokiomi-burn-batch')||!int(e.roundNumber)||!e.roundNumber||
     !d||!['keep','remove','expired'].includes(String(outcome))||
     !exactKeys(d,['outcome',...(d.quoteId?['quoteId']:[])])||
     !exactKeys(e,['type','playerId','controllerId','visibility','abilityId','triggerEventId','roundNumber','details'])||
     (d.quoteId!==undefined&&!isKey(d.quoteId,'tokiomi-burn-quote'))||
     (outcome!=='expired'&&!d.quoteId))return;
  return {batchId:e.triggerEventId,actor:e.playerId,round:e.roundNumber,outcome:outcome as Settlement['outcome'],...(d.quoteId?{quoteId:d.quoteId}:{})};
}
function hasHistoricalCrest(s:GameState,quote:Quote):boolean {
  if(!quote.crest)return quote.price===0;
  const owner=tokiomiOwner(s),id='master-ascension:'+owner+':'+TOKIOMI_CREST;
  if(!owner||quote.crest!==id)return false;
  const rows=receiptRows(s,'card_created').filter(e=>e.cardInstanceId===id);
  const row=rows[0],r=s.abilityRuntime;
  const producer=row&&s.cards.find(c=>c.instanceId===row.sourceCardId&&c.ownerPlayerId===owner);
  const def=producer&&r?.pack.cards[producer.definitionId] as ExecutableCardDefinition|undefined;
  return rows.length===1&&row?.playerId===owner&&row.toZone==='skill'&&row.movedCount===1&&
    !!producer&&def?.ownerId==='servant.shakespeare'&&!!r?.pack.characters?.['servant.shakespeare']?.cardIds.includes(producer.definitionId)&&
    def.abilities.some(a=>a.id===row.abilityId&&isAcceptedMasterAscensionUnlockAbility(a));
}
/** A same-numbered Nursery restart clears the actual-play indexes, not the
 * settled Burn history. Only the actual native per-game restart receipt can
 * supply this boundary; an old receipt without round metadata cannot. */
function restartBoundaries(s:GameState):Map<number,number[]>|undefined {
  const r=s.abilityRuntime!, result=new Map<number,number[]>(),sources=new Set<string>();
  for(const e of receiptRows(s,'round_restarted_from_preparation')){
    if(e.roundNumber===undefined)continue;
    if(!int(e.roundNumber)||!e.roundNumber||e.roundNumber>s.round.roundNumber||
      !e.playerId||!e.sourceCardId||e.abilityId!=='servant.nursery.skill.sc-nursery-1.restart-round-on-defeat'||
      !exactKeys(e,['type','roundNumber','playerId','sourceCardId','abilityId'])||sources.has(e.sourceCardId)||
      r.abilityUsage[e.sourceCardId+':'+e.abilityId]!==1)return;
    const index=r.events.indexOf(e);
    if(index<0||(!exactNurseryRestartSource(s,e.playerId,e.sourceCardId)&&
      !isHistoricalAmakusaCopiedSource(s,e.playerId,e.sourceCardId,'servant.nursery.skill.sc-nursery-1',e.roundNumber,index)))return;
    const rows=result.get(e.roundNumber)??[];rows.push(index);result.set(e.roundNumber,rows);sources.add(e.sourceCardId);
  }
  return result;
}
/** Existing authenticated events are the sole queue. No new persistent authority. */
function chains(s:GameState):Map<string,Chain>|undefined {
  const batches=receiptRows(s,BURN_BATCH),quotes=receiptRows(s,BURN_QUOTE),settled=receiptRows(s,BURN_SETTLED);
  const out=new Map<string,Chain>(),quoteIds=new Set<string>();
  const boundaries=batches.length?restartBoundaries(s):new Map<number,number[]>();
  if(!boundaries)return;
  const ledger=s.abilityRuntime?.events;
  for(const event of batches){
    const b=parseBatch(event);
    if(!b||!s.players.some(p=>p.id===b.actor)||b.round>s.round.roundNumber||out.has(b.id))return;
    const positions=boundaries.get(b.round);
    const eventIndex=positions?.length?(ledger?.indexOf(event)??-1):undefined;
    if(eventIndex===-1)return;
    // First later restart marks the end of this batch's play-fact generation.
    // No restart after this batch means it still belongs to current indexes.
    const restartIndex=eventIndex===undefined?undefined:positions!.find(i=>i>eventIndex);
    if([...out.values()].some(c=>c.batch.round===b.round&&c.restartIndex===restartIndex&&c.batch.start<b.end&&b.start<c.batch.end)||
       (b.round===s.round.roundNumber&&restartIndex===undefined&&!matchesCurrentFacts(s,b)))return;
    out.set(b.id,{batch:b,quotes:[],...(restartIndex!==undefined?{restartIndex}:{})});
  }
  for(const event of quotes){
    const q=parseQuote(event),chain=q&&out.get(q.batchId),last=lastQuote(chain);
    if(!q||!chain||quoteIds.has(q.id)||q.actor!==chain.batch.actor||q.round!==chain.batch.round||
       q.version!==(last?.version??0)+1||q.previous!==last?.id||!hasHistoricalCrest(s,q))return;
    quoteIds.add(q.id);chain.quotes.push(q);
  }
  for(const event of settled){
    const e=parseSettlement(event),chain=e&&out.get(e.batchId);
    if(!e||!chain||chain.settled||e.actor!==chain.batch.actor||e.round!==chain.batch.round||e.quoteId!==lastQuote(chain)?.id)return;
    if(chain.restartIndex!==undefined){
      const position=ledger?.indexOf(event)??-1;
      if(position<0||position>=chain.restartIndex)return;
    }
    chain.settled=e;
  }
  if([...out.values()].some(c=>(c.batch.round<s.round.roundNumber||c.restartIndex!==undefined)&&!c.settled))return;
  return out;
}
/** The successful regular batch writer supplies exact indexes; never infer from
 * current card faces or from attack-entry/join receipts. */
export function recordTokiomiBurnBatch(s:GameState,actor:string,start:number,end:number,playedIds:readonly string[],next:()=>string):boolean {
  const r=s.abilityRuntime,round=s.round.roundNumber,all=r?.attackPlayFacts??[];
  if(!r||!tokiomiBurnCount(s,actor)||!int(start)||!int(end)||start>end||end>all.length)return false;
  const submitted=new Set(playedIds);
  // Only fresh, genuine attack-play facts from this submitted batch count.
  // Additional attacks are not normal quota slots; their actual dark plays
  // still qualify. Face-up plays and non-attacks cannot add to the count.
  const dark=all.slice(start,end).flatMap((fact,i)=>submitted.has(fact.instanceId)&&
    matchesRecordedAttackFact(fact,{round,playerId:actor,faceDown:true})?[start+i]:[]);
  if(dark.length<2)return true;
  // One accepted batch produces one receipt, even when 3 or 4 attacks were dark.
  const b={actor,round,start,end,first:dark[0]!,second:dark[1]!};
  const facts=currentBatchFacts(s,b);
  if(!facts||!bothRecordedDark(facts))return false;
  const id=next();if(!isKey(id,'tokiomi-burn-batch'))return false;
  const known=chains(s);
  if(!known||[...known.values()].some(c=>c.batch.round===b.round&&c.restartIndex===undefined&&c.batch.start<b.end&&b.start<c.batch.end))return false;
  r.events.push({type:BURN_BATCH,playerId:actor,controllerId:actor,visibility:actor,abilityId:BURN_REMOVE,
    triggerEventId:id,roundNumber:b.round,details:{version:'1',start:String(b.start),end:String(b.end),first:String(b.first),second:String(b.second)}});
  return true;
}
type CurrentQuote={price:0|2;actual:0|2|'unavailable';crest?:string};
export type BurnPrice=(s:GameState,actor:string)=>CurrentQuote;
function samePrice(a:CurrentQuote,b:CurrentQuote):boolean {return a.price===b.price&&a.actual===b.actual&&a.crest===b.crest;}
export function isTokiomiBurnRemovalDecision(d:PendingDecision|undefined):boolean {
  return !!d&&(d.tokiomiBurnRemoval!==undefined||d.context.abilityId===BURN_REMOVE||d.target.id===BURN_TARGET||isKey(d.id,'tokiomi-burn-quote'));
}
function options(q:CurrentQuote):{id:string;label:string}[] {
  return [...(q.actual==='unavailable'?[]:[{id:'remove',label:q.price===0?'移除一枚【燃烧】':
    q.actual===0?'移除一枚【燃烧】（实际支付0魔力）':'支付2点魔力，移除一枚【燃烧】'}]),{id:'keep',label:'保留【燃烧】'}];
}
function decision(q:Quote):PendingDecision {
  const opts=options(q);
  return {id:q.id,controllerId:q.actor,target:{id:BURN_TARGET,type:'choice',count:{min:1,max:1},options:opts},
    candidates:opts.map(o=>o.id),min:1,max:1,context:{controllerId:q.actor,sourceCardId:'',abilityId:BURN_REMOVE,variables:{},selections:{}},
    remainingEffects:[],tokiomiBurnRemoval:{batchId:q.batchId,quoteId:q.id,version:q.version}};
}
export function expectedTokiomiBurnDecision(s:GameState,d:PendingDecision):PendingDecision|undefined {
  const meta=d.tokiomiBurnRemoval,chain=meta&&chains(s)?.get(meta.batchId),q=lastQuote(chain);
  if(!chain||!q||chain.settled||q.id!==meta?.quoteId||q.version!==meta.version||
    q.round!==s.round.roundNumber||s.round.activePhase!=='action'||!livePlayer(s,q.actor))return;
  return decision(q);
}
export function liveTokiomiBurnOptions(s:GameState,d:PendingDecision,price:BurnPrice):{id:string;label:string}[] {
  const meta=d.tokiomiBurnRemoval,c=meta&&chains(s)?.get(meta.batchId),q=lastQuote(c);
  if(!c||!q||c.settled||q.id!==d.id||!livePlayer(s,q.actor))return [];
  if(!tokiomiBurnCount(s,q.actor))return [{id:'keep',label:'保留（已无燃烧）'}];
  const now=price(s,q.actor);
  return samePrice(q,now)?options(now):[
    {id:'refresh',label:now.actual==='unavailable'?'更新报价（当前无法支付）':`更新报价（当前支付${now.actual}点魔力）`},
    {id:'keep',label:'保留【燃烧】'},
  ];
}
function appendQuote(s:GameState,chain:Chain,id:string,current:CurrentQuote):PendingDecision {
  const {batch:b}=chain,prior=lastQuote(chain);
  const q:Quote={id,batchId:b.id,actor:b.actor,round:b.round,version:(prior?.version??0)+1,
    ...current,...(prior?{previous:prior.id}:{})};
  s.abilityRuntime!.events.push({type:BURN_QUOTE,playerId:q.actor,controllerId:q.actor,visibility:q.actor,abilityId:BURN_REMOVE,
    triggerEventId:q.id,roundNumber:q.round,...(q.crest?{sourceCardId:q.crest}:{}),
    details:{batchId:q.batchId,version:String(q.version),price:String(q.price),actual:String(q.actual),...(q.previous?{previous:q.previous}:{})}});
  return decision(q);
}
function settle(s:GameState,c:Chain,outcome:Settlement['outcome']):void {
  const b=c.batch,q=lastQuote(c);
  s.abilityRuntime!.events.push({type:BURN_SETTLED,playerId:b.actor,controllerId:b.actor,visibility:b.actor,abilityId:BURN_REMOVE,
    triggerEventId:b.id,roundNumber:b.round,details:{outcome,...(q?{quoteId:q.id}:{})}});
}
/** Call only at command/regular-play settlement after other established work. */
export function drainTokiomiBurn(s:GameState,price:BurnPrice,next:(prefix:string)=>string):boolean {
  const r=s.abilityRuntime;
  if(!r||!tokiomiOwner(s))return true;
  const known=chains(s);if(!known)return false;
  const current=r.pendingDecision;
  if(isTokiomiBurnRemovalDecision(current)){
    // An unavailable actor cannot keep the phase blocked.
    const c=current?.tokiomiBurnRemoval&&known.get(current.tokiomiBurnRemoval.batchId);
    if(!c||c.settled||lastQuote(c)?.id!==current!.id)return false;
    if(!livePlayer(s,c.batch.actor)){settle(s,c,'expired');delete r.pendingDecision;}
    return true;
  }
  if(r.pendingDecision||r.responseWindows.length||r.hostRequests.length||r.pendingCurseGuardPlayQueue?.length||r.pendingCurseGuardResume||r.pendingCurseGuardParent)return true;
  for(const c of known.values()){
    if(c.settled)continue;
    if(c.quotes.length)return false;
    if(c.batch.round!==s.round.roundNumber||s.round.activePhase!=='action'||!livePlayer(s,c.batch.actor)||!tokiomiBurnCount(s,c.batch.actor)){
      settle(s,c,'expired');continue;
    }
    r.pendingDecision=appendQuote(s,c,next('tokiomi-burn-quote'),price(s,c.batch.actor));return true;
  }
  return true;
}
export function submitTokiomiBurnRemoval(s:GameState,d:PendingDecision,selected:readonly string[],price:BurnPrice,
    next:(prefix:string)=>string,remove:(actor:string,amount:0|2,actual:0|2,quoteId:string)=>void):boolean {
  const r=s.abilityRuntime,meta=d.tokiomiBurnRemoval,c=meta&&chains(s)?.get(meta.batchId),q=lastQuote(c);
  const allowed=liveTokiomiBurnOptions(s,d,price);
  if(!r||!c||c.settled||!q||q.id!==d.id||selected.length!==1||!allowed.some(o=>o.id===selected[0]))return false;
  if(selected[0]==='refresh'){
    r.pendingDecision=appendQuote(s,c,next('tokiomi-burn-quote'),price(s,q.actor));return true;
  }
  if(selected[0]==='remove'){
    const now=price(s,q.actor);
    if(!samePrice(q,now)||now.actual==='unavailable'||!tokiomiBurnCount(s,q.actor))return false;
    remove(q.actor,now.price,now.actual,q.id);
  }
  settle(s,c,selected[0]==='remove'?'remove':'keep');delete r.pendingDecision;return true;
}
export function validTokiomiBurnForRestore(s:GameState,same:(a:unknown,b:unknown)=>boolean):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const known=chains(s);if(!known)return false;
  const open=[...known.values()].filter(c=>!c.settled&&c.quotes.length>0);
  if(open.length>1||open.length===1&&(!r.pendingDecision||!isTokiomiBurnRemovalDecision(r.pendingDecision)||
    !same(expectedTokiomiBurnDecision(s,r.pendingDecision),r.pendingDecision)))return false;
  if(isTokiomiBurnRemovalDecision(r.pendingDecision)&&open.length!==1)return false;
  const unquoted=[...known.values()].filter(c=>!c.settled&&!c.quotes.length);
  if(unquoted.some(c=>c.batch.round!==s.round.roundNumber||s.round.activePhase!=='action'||
    s.players.find(p=>p.id===c.batch.actor)?.seat!==s.round.prioritySeat)||unquoted.length>0&&
    !r.pendingDecision&&!r.responseWindows.length&&!r.hostRequests.length&&!r.pendingCurseGuardPlayQueue?.length&&!r.pendingCurseGuardResume&&!r.pendingCurseGuardParent)return false;
  // Closed chains must follow actual append order, including the exact paid
  // quote before marker removal. The cold verifier never writes a new quote.
  const ordered=new Map<string,{chain:Chain;quote?:Quote;payment?:string;removed?:string;settled?:true}>();
  const quoteOwners=new Map<string,string>();
  for(const e of r.events){
    if(e.type===BURN_BATCH){const c=e.triggerEventId&&known.get(e.triggerEventId);if(!c||ordered.has(c.batch.id))return false;ordered.set(c.batch.id,{chain:c});}
    else if(e.type===BURN_QUOTE){const q=parseQuote(e),o=q&&ordered.get(q.batchId);
      if(!q||!o||o.settled||o.payment||o.quote?.id!==q.previous||quoteOwners.has(q.id))return false;
      o.quote=q;quoteOwners.set(q.id,q.batchId);
    }else if(e.type===BURN_PAYMENT){const id=e.triggerEventId,o=id&&ordered.get(quoteOwners.get(id)??''),q=o&&o.quote;
      if(!o||!q||o.settled||o.payment||q.id!==id||q.actual==='unavailable'||e.playerId!==q.actor||e.controllerId!==q.actor||
        e.visibility!==q.actor||e.abilityId!==BURN_REMOVE||e.roundNumber!==q.round||!int(e.before)||!int(e.after)||
        e.before-e.after!==q.actual||e.delta!==-q.actual||e.requestedDelta!==-q.price||
        !exactKeys(e,['type','playerId','controllerId','visibility','abilityId','triggerEventId','roundNumber','before','after','delta','requestedDelta']))return false;
      o.payment=id;
    }else if(e.type===BURN_REMOVED){const id=e.triggerEventId,o=id&&ordered.get(quoteOwners.get(id)??'');
      if(!o||o.settled||o.removed||o.payment!==id)return false;o.removed=id;
    }else if(e.type===BURN_SETTLED){const ended=parseSettlement(e),o=ended&&ordered.get(ended.batchId);
      if(!ended||!o||o.settled||ended.quoteId!==o.quote?.id||
         (ended.outcome==='remove'?o.payment!==ended.quoteId||o.removed!==ended.quoteId:!!o.payment||!!o.removed))return false;
      o.settled=true;
    }
  }
  if([...ordered.values()].some(o=>!o.settled&&(o.payment||o.removed)))return false;
  // Public marker receipts reconstruct the durable counter. No current source
  // eligibility or current face of a previously played card is used here.
  const owner=tokiomiOwner(s),origin=owner&&nativeFireReceipt(s,owner),counts=new Map<string,number>(),awards=new Set<string>(),removals=new Set<string>();
  for(const e of r.events){
    if(e.type!==BURN_APPLIED&&e.type!==BURN_REMOVED)continue;
    const id=e.playerId,key=e.triggerEventId;
    if(!id||!s.players.some(p=>p.id===id)||!key||!int(e.roundNumber)||e.roundNumber>s.round.roundNumber||
       e.before!==(counts.get(id)??0)||!int(e.after))return false;
    if(e.type===BURN_APPLIED){
      const awardKey=key+':'+id;
      if(!origin||id===owner||e.sourceCardId!==origin.cardInstanceId||e.controllerId!==owner||e.abilityId!==TOKIOMI_BURN||
         !isKey(key,'tokiomi-burn-award')||e.delta!==1||e.after!==e.before+1||awards.has(awardKey))return false;
      awards.add(awardKey);
    }else{
      const c=[...known.values()].find(c=>c.settled?.quoteId===key&&c.settled.outcome==='remove');
      if(!c||c.batch.actor!==id||c.batch.round!==e.roundNumber||e.abilityId!==BURN_REMOVE||e.delta!==-1||
         e.after!==e.before-1||removals.has(key))return false;
      removals.add(key);
    }
    counts.set(id,e.after);
  }
  return [...known.values()].every(c=>c.settled?.outcome!=='remove'||removals.has(c.settled.quoteId!))&&
    s.players.every(p=>{const raw=r.structuredPlayerFlagsByPlayer?.[p.id]?.[TOKIOMI_BURN_KEY];
      return (raw===undefined||int(raw))&&(raw??0)===(counts.get(p.id)??0);});
}
