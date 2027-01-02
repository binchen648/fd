import type {GameState} from '../schema/game';
import type {EffectContext,PendingDecision,SafeEvent,RuleNode} from './types';
import {isActiveAbilitySource,isActiveCardSource} from '../core/card-source-state';
import {historicalGrantedMasterSource} from './native-master-granted-source';
import {appendProcessedKey,doHasProcessedEvent,doEventsOfType,processedKeysWithPrefix} from '../do-incremental-capture';
import {sameOwnerDeckGrantValue as exact} from './owner-deck-grant';
import {listEventRuleCandidates,moveEventRuleCandidate} from './event-rule';
import {readPhysicalEventDeck,writePhysicalEventDeck,type PhysicalDeckEvent} from './borrowed-event-identity';
import {matchReveal} from './chaldeas-reveal';
import {KADOC,KADOC_SOURCE,KADOC_RULE,KADOC_ASCENSION,KADOC_STOCK,KADOC_OPEN,KADOC_WIN,KADOC_QUICK,isKadocRussia,isKadocAbility} from './kadoc-contract';
export const KADOC_EXPAND_TARGET='kadoc-expansion-replacement';
const INIT='kadoc_russia_initialized',OFFER='kadoc_expansion_offer',SETTLED='kadoc_expansion_settled',PREFIX='kadoc-expansion-proof:';
const stock=Object.entries(KADOC_STOCK).flatMap(([id,n])=>Array.from({length:n},()=>id));
function marker(e:SafeEvent):string{return PREFIX+JSON.stringify(e);}
export function kadocSource(s:GameState,actor:string,definition=KADOC_SOURCE,live=true){
 const r=s.abilityRuntime,p=s.players.find(p=>p.id===actor),source=s.cards.find(c=>c.instanceId===actor+'-'+definition&&c.definitionId===definition&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&!c.generatedBy);
 if(!r||!p||!source||!r.pack.cards[definition]?.abilities.some(a=>isKadocAbility(a,definition)))return;
 if(live&&(p.masterCardId!==KADOC||p.status!=='active'||r.preventEffects||!isActiveAbilitySource(s,source.instanceId)))return;
 return source;
}
export function kadocImmune(s:GameState,actor:string):boolean{return !!kadocSource(s,actor);}
export function kadocQuickSource(s:GameState,actor:string){
 const source=historicalGrantedMasterSource(s,actor,KADOC_ASCENSION,a=>isKadocAbility(a,KADOC_ASCENSION));
 return source&&source.controllerPlayerId===actor&&kadocSource(s,actor)&&isActiveCardSource(s,source.instanceId)?source:undefined;
}
export function initializeKadocRussiaPool(s:GameState):void{
 const r=s.abilityRuntime,p=s.players.find(p=>p.masterCardId===KADOC),source=p&&kadocSource(s,p.id);
 if(!r||!p||!source)return;
 if(doEventsOfType(r.events,INIT).length||Object.keys(KADOC_STOCK).some(id=>!r.pack.eventCatalog?.[id]||!r.pack.eventRules?.[id]||
   r.pack.eventCatalog[id]?.eventSetIds.length))throw Error('Invalid native Russia stock initialization');
 const outside=s.eventOutsideGame??=[];
 if(outside.some(isKadocRussia)||s.eventDeck?.some(isKadocRussia)||s.eventPlacements.some(e=>isKadocRussia(e.eventCardId)))throw Error('Russia stock already exists');
 outside.push(...stock);r.eventRuleZoneRevision++;
 const receipt:SafeEvent={type:INIT,sourceCardId:source.instanceId,abilityId:KADOC_OPEN,playerId:p.id,roundNumber:1,triggerEventId:'match-session-game-start',details:{stock:JSON.stringify(stock)}};
 r.events.push(receipt);appendProcessedKey(r.processedEvents,marker(receipt));
}
function parse<T>(text:string|undefined):T|undefined{try{return JSON.parse(text??'null') as T}catch{return undefined}}
function unresolvedOffer(s:GameState):SafeEvent|undefined{
 const events=s.abilityRuntime?.events??[];
 const rows=doEventsOfType(events,OFFER);const done=new Set(doEventsOfType(events,SETTLED).map(e=>e.resultId));
 const pending=rows.filter(e=>!done.has(e.resultId));return pending.length===1?pending[0]:undefined;
}
function actualOptions(s:GameState,shown:readonly PhysicalDeckEvent[]){
 const r=s.abilityRuntime!;
 const replacements=listEventRuleCandidates(s,r.pack,['event_outside_game']).filter(e=>isKadocRussia(e.eventCardId));
 return shown.flatMap((e,i)=>replacements.map(replacement=>({id:i+'|'+replacement.token,
   label:(r.pack.eventCatalog?.[e.eventCardId]?.name??e.eventCardId)+' → '+(r.pack.eventCatalog?.[replacement.eventCardId]?.name??replacement.eventCardId),
   incoming:replacement.token,index:i})));
}
export function kadocExpansionDecision(s:GameState):PendingDecision|undefined{
 const r=s.abilityRuntime,offer=unresolvedOffer(s),actor=offer?.playerId,source=actor&&kadocSource(s,actor);
 const shown=parse<PhysicalDeckEvent[]>(offer?.details?.shown),ctx=parse<EffectContext>(offer?.details?.context);
 if(!r||!offer?.resultId||!source||!ctx||ctx.controllerId!==actor||ctx.sourceCardId!==source.instanceId||
   ![KADOC_OPEN,KADOC_WIN].includes(ctx.abilityId)||offer.details?.revision!==String(r.eventRuleZoneRevision)||!shown?.length||shown.length>2||
   !exact(readPhysicalEventDeck(s).slice(0,shown.length),shown)||!doHasProcessedEvent(r.processedEvents,marker(offer)))return;
 const options=actualOptions(s,shown);if(!options.length)return;
 const target:RuleNode={id:KADOC_EXPAND_TARGET,type:'choice',label:'扩张：可选择一组实际交换',options:options.map(o=>({id:o.id,label:o.label})),count:{min:0,max:1}};
 return {id:offer.resultId,controllerId:source.controllerPlayerId,context:ctx,target,candidates:options.map(o=>o.id),min:0,max:1,remainingEffects:[]};
}
export function validKadocExpansionDecision(s:GameState,d:PendingDecision):boolean{return exact(kadocExpansionDecision(s),d);}
export type EventShuffle=(entries:PhysicalDeckEvent[])=>PhysicalDeckEvent[];
function recycleForExpansion(s:GameState,shuffle:EventShuffle):void{
 const r=s.abilityRuntime!,deck=readPhysicalEventDeck(s),discard=s.eventDiscardPile??[];
 if(deck.length>=2||!discard.length)return;
 writePhysicalEventDeck(s,[...deck,...shuffle(discard.map(e=>({eventCardId:e.eventCardId,...(e.ruleInstanceId?{ruleInstanceId:e.ruleInstanceId}:{})})))]);
 s.eventDiscardPile=[];r.eventRuleZoneRevision++;
 r.events.push({type:'kadoc_event_recycled',movedCount:discard.length,roundNumber:s.round.roundNumber});
}
function finishExpansion(s:GameState,offer:SafeEvent,id:string|undefined,shuffle:EventShuffle):void{
 const r=s.abilityRuntime!,shown=parse<PhysicalDeckEvent[]>(offer.details?.shown);
 if(!shown||!offer.resultId||!offer.playerId||!offer.sourceCardId||!offer.abilityId||!exact(readPhysicalEventDeck(s).slice(0,shown.length),shown)||
   offer.details?.revision!==String(r.eventRuleZoneRevision))throw Error('Stale native Kadoc sample');
 let replacement:{incoming:string;outgoing:string}|undefined;
 if(id){
   const selected=actualOptions(s,shown).find(o=>o.id===id);
   if(!selected)throw Error('Invalid native Kadoc exchange');
   const outside=listEventRuleCandidates(s,r.pack,['event_outside_game']).find(e=>e.token===selected.incoming)!;
   const index=Number(outside.token.split(':')[2]);
   const drawn=listEventRuleCandidates(s,r.pack,['event_deck'])[selected.index];
   if(!drawn||drawn.eventCardId!==shown[selected.index]?.eventCardId)throw Error('Invalid shown event slot');
   moveEventRuleCandidate(s,r.pack,drawn.token,'event_outside_game');
   const refreshed=listEventRuleCandidates(s,r.pack,['event_outside_game']).find(e=>Number(e.token.split(':')[2])===index&&e.eventCardId===outside.eventCardId);
   if(!refreshed)throw Error('Native Russia outside stock changed');
   moveEventRuleCandidate(s,r.pack,refreshed.token,'event_deck');
   replacement={incoming:outside.eventCardId,outgoing:drawn.eventCardId};
 }
 if(shown.length){writePhysicalEventDeck(s,shuffle(readPhysicalEventDeck(s)));r.eventRuleZoneRevision++;}
 const done:SafeEvent={type:SETTLED,playerId:offer.playerId,sourceCardId:offer.sourceCardId,abilityId:offer.abilityId,
   roundNumber:s.round.roundNumber,resultId:offer.resultId,details:{...offer.details,selected:id??'',...(replacement??{})}};
 r.events.push(done);appendProcessedKey(r.processedEvents,marker(done));delete r.pendingDecision;
}
export function beginKadocExpansion(s:GameState,ctx:EffectContext,shuffle:EventShuffle,openingIndex=0):void{
 const r=s.abilityRuntime!,source=kadocSource(s,ctx.controllerId);
 if(!source||ctx.sourceCardId!==source.instanceId||!ctx.event?.id||!doHasProcessedEvent(r.processedEvents,ctx.event.id)||
   ![KADOC_OPEN,KADOC_WIN].includes(ctx.abilityId)||r.pendingDecision||unresolvedOffer(s))throw Error('Unauthorized native Kadoc expansion');
 const ordinal=ctx.abilityId===KADOC_OPEN?String(openingIndex):'0';
 if(doEventsOfType(r.events,OFFER).some(e=>e.triggerEventId===ctx.event!.id&&e.details?.ordinal===ordinal))throw Error('Duplicate native Kadoc expansion');
 recycleForExpansion(s,shuffle);
 const shown=readPhysicalEventDeck(s).slice(0,2),id='kadoc-expand-'+ ++r.sequence;
 const offer:SafeEvent={type:OFFER,playerId:ctx.controllerId,sourceCardId:source.instanceId,abilityId:ctx.abilityId,roundNumber:s.round.roundNumber,
   resultId:id,triggerEventId:ctx.event.id,details:{shown:JSON.stringify(shown),context:JSON.stringify(ctx),revision:String(r.eventRuleZoneRevision),ordinal}};
 r.events.push(offer);appendProcessedKey(r.processedEvents,marker(offer));
 const d=kadocExpansionDecision(s);
 if(d)r.pendingDecision=d;
 else{finishExpansion(s,offer,undefined,shuffle);if(ctx.abilityId===KADOC_OPEN&&openingIndex===0)beginKadocExpansion(s,ctx,shuffle,1);}
}
export function chooseKadocExpansion(s:GameState,d:PendingDecision,selected:readonly string[],shuffle:EventShuffle):boolean{
 if(!validKadocExpansionDecision(s,d)||selected.length>1||selected.some(id=>!d.candidates.includes(id)))return false;
 const offer=unresolvedOffer(s)!;
 finishExpansion(s,offer,selected[0],shuffle);
 if(d.context.abilityId===KADOC_OPEN&&offer.details?.ordinal==='0')beginKadocExpansion(s,d.context,shuffle,1);
 return true;
}
export function validKadocHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 const rows=doEventsOfType(r.events,INIT),initial=rows[0];
 const all=[...(s.eventDeck??[]),...(s.eventOutsideGame??[]),...(s.eventDiscardPile??[]).map(e=>e.eventCardId),...s.eventPlacements.map(e=>e.eventCardId)];
 const reveal=matchReveal(s);if(reveal?.kind==='event'&&reveal.placementIndex===undefined)all.push(reveal.chosenId);
 if(!initial)return !all.some(isKadocRussia)&&!doEventsOfType(r.events,OFFER).length&&!doEventsOfType(r.events,SETTLED).length&&!processedKeysWithPrefix(r.processedEvents,PREFIX).length;
 if(rows.length!==1||!initial.playerId||!kadocSource(s,initial.playerId,KADOC_SOURCE,false)||initial.sourceCardId!==initial.playerId+'-'+KADOC_SOURCE||
   initial.roundNumber!==1||initial.triggerEventId!=='match-session-game-start'||!exact(parse(initial.details?.stock),stock)||
   !doHasProcessedEvent(r.processedEvents,marker(initial)))return false;
 for(const [id,n] of Object.entries(KADOC_STOCK))if(all.filter(x=>x===id).length!==n)return false;
 const keys=new Set([marker(initial)]),offers=new Map<string,SafeEvent>(),settled=new Set<string>();
 for(const e of r.events){
   if(e.type!==OFFER&&e.type!==SETTLED)continue;
   const id=e.resultId;if(!id||e.playerId!==initial.playerId||e.sourceCardId!==initial.sourceCardId||![KADOC_OPEN,KADOC_WIN].includes(e.abilityId??'')||
     !e.roundNumber||e.roundNumber>s.round.roundNumber)return false;
   const key=marker(e);if(keys.has(key)||!doHasProcessedEvent(r.processedEvents,key))return false;keys.add(key);
   if(e.type===OFFER){
     const shown=parse<PhysicalDeckEvent[]>(e.details?.shown),ctx=parse<EffectContext>(e.details?.context);
     if(offers.has(id)||!shown||!Array.isArray(shown)||shown.length>2||shown.some(c=>!r.pack.eventCatalog?.[c.eventCardId])||!ctx||
       ctx.abilityId!==e.abilityId||ctx.sourceCardId!==e.sourceCardId||ctx.controllerId!==e.playerId||ctx.event?.id!==e.triggerEventId)return false;
     offers.set(id,e);
   }else{
     const before=offers.get(id);
     if(!before||settled.has(id)||before.playerId!==e.playerId||before.sourceCardId!==e.sourceCardId||before.abilityId!==e.abilityId||before.roundNumber!==e.roundNumber||
       !exact(before.details?.shown,e.details?.shown)||!exact(before.details?.ordinal,e.details?.ordinal)||
       (!!e.details?.selected!==!!e.details?.incoming)||e.details?.incoming&&!isKadocRussia(e.details.incoming))return false;
     settled.add(id);
   }
 }
 const pending=[...offers.keys()].filter(id=>!settled.has(id));
 return pending.length<=1&&(pending.length===0||r.pendingDecision?.id===pending[0]&&validKadocExpansionDecision(s,r.pendingDecision))&&processedKeysWithPrefix(r.processedEvents,PREFIX).length===keys.size;
}
