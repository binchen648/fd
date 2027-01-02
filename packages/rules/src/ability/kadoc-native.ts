import {PUBLIC_BOARD_CHANGE,recordPublicEventPlacementChange} from '../projection/committed-public-board-change';
import type {GameState,EventPlacementState} from '../schema/game';
import type {LocationId} from '../schema/location';
import {loseMana,notifyManaAdjusted} from '../core/rule-overrides';
import {eventAffectsPlayer} from './alien-blank-earth';
import type {EffectContext,PendingDecision,SafeEvent,RuleNode} from './types';
import {isActiveAbilitySource,isActiveCardSource} from '../core/card-source-state';
import {isAcceptedMasterAscensionUnlockAbility} from './master-ascension-unlock-capability';
import {getEnabledLocations} from '../core/map-engine';
import {groupedAt,groupLocation} from './moon-merge';
import {alicePhantom} from './alice-play-and-loss';
import {moonEventEffectLocation} from './moon-event-locality';
import {nativeRoundAttempt} from './round-attempt-event';
import {trustedBattleOutcome} from './trusted-battle-outcome';
import {appendProcessedKey,doHasProcessedEvent,doEventsOfType,processedKeysWithPrefix} from '../do-incremental-capture';
import {sameOwnerDeckGrantValue as exact} from './owner-deck-grant';
import {listEventRuleCandidates,moveEventRuleCandidate} from './event-rule';
import {readPhysicalEventDeck,writePhysicalEventDeck,type PhysicalDeckEvent} from './borrowed-event-identity';
import {matchReveal} from './chaldeas-reveal';
import {KADOC,KADOC_SOURCE,KADOC_ASCENSION,KADOC_STOCK,KADOC_OPEN,KADOC_WIN,KADOC_QUICK,KADOC_FROZEN,KADOC_SURVIVAL,KADOC_EDICT,isKadocRussia,isKadocAbility} from './kadoc-contract';
export const KADOC_EXPAND_TARGET='kadoc-expansion-replacement';
const INIT='kadoc_russia_initialized',OFFER='kadoc_expansion_offer',SETTLED='kadoc_expansion_settled',QUICK_OFFER='kadoc_quick_offer',QUICK_DONE='kadoc_quick_settled',PREFIX='kadoc-expansion-proof:';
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
 const r=s.abilityRuntime;
 if(!r||!kadocSource(s,actor)||!r.pack.cards[KADOC_ASCENSION]?.abilities.some(a=>isKadocAbility(a,KADOC_ASCENSION)))return;
 const source=s.cards.find(c=>c.instanceId==='master-ascension:'+actor+':'+KADOC_ASCENSION&&c.definitionId===KADOC_ASCENSION&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&!!c.generatedBy);
 if(!source||!isActiveCardSource(s,source.instanceId))return;
 const receipts=doEventsOfType(r.events,'card_created').filter(e=>e.cardInstanceId===source.instanceId);
 if(receipts.length!==1)return;
 const e=receipts[0]!,provider=s.cards.find(c=>c.instanceId===source.generatedBy&&c.ownerPlayerId===actor);
 return provider&&e.playerId===actor&&e.sourceCardId===provider.instanceId&&e.toZone==='skill'&&e.movedCount===1&&
    r.pack.cards[provider.definitionId]?.abilities.some(a=>a.id===e.abilityId&&isAcceptedMasterAscensionUnlockAbility(a))?source:undefined;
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
 if(!shown||!offer.resultId||!offer.playerId||!offer.sourceCardId||!offer.abilityId||!offer.triggerEventId||!exact(readPhysicalEventDeck(s).slice(0,shown.length),shown)||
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
   roundNumber:s.round.roundNumber,resultId:offer.resultId,triggerEventId:offer.triggerEventId,details:{...offer.details,selected:id??'',...(replacement??{})}};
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
   resultId:id,triggerEventId:ctx.event.id,details:{shown:JSON.stringify(shown),context:JSON.stringify(ctx),revision:String(r.eventRuleZoneRevision),ordinal,attempt:String(nativeRoundAttempt(s))}};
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
 if(!initial)return !s.players.some(p=>p.masterCardId===KADOC)&&!all.some(isKadocRussia)&&!doEventsOfType(r.events,OFFER).length&&!doEventsOfType(r.events,SETTLED).length&&!doEventsOfType(r.events,QUICK_OFFER).length&&!doEventsOfType(r.events,QUICK_DONE).length&&!processedKeysWithPrefix(r.processedEvents,PREFIX).length;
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
     const ordinal=e.details?.ordinal;
     if(!ctx.event||ctx.event.id!==e.triggerEventId||!e.triggerEventId||!doHasProcessedEvent(r.processedEvents,e.triggerEventId)||
        (e.abilityId===KADOC_OPEN?(e.triggerEventId!=='match-session-game-start'||e.roundNumber!==1||!['0','1'].includes(ordinal??'')):ordinal!=='0'||ctx.event.type!=='after_controller_wins_battle'||ctx.event.playerId!==e.playerId||!trustedBattleOutcome(s,ctx.event,e.playerId!,'win'))||
        [...offers.values()].some(old=>old.triggerEventId===e.triggerEventId&&old.details?.ordinal===ordinal))return false;
     if(e.abilityId===KADOC_OPEN&&ordinal==='1'&&![...offers.values()].some(old=>old.abilityId===KADOC_OPEN&&old.details?.ordinal==='0'&&settled.has(old.resultId!)))return false;
     offers.set(id,e);
   }else{
     const before=offers.get(id);
     if(!before||settled.has(id)||before.playerId!==e.playerId||before.sourceCardId!==e.sourceCardId||before.abilityId!==e.abilityId||before.roundNumber!==e.roundNumber||before.triggerEventId!==e.triggerEventId||
       !exact(before.details?.shown,e.details?.shown)||!exact(before.details?.ordinal,e.details?.ordinal)||
       !exact(before.details?.context,e.details?.context)||!exact(before.details?.revision,e.details?.revision)||!exact(before.details?.attempt,e.details?.attempt)||
       (!!e.details?.selected!==!!e.details?.incoming)||e.details?.incoming&&!isKadocRussia(e.details.incoming))return false;
     const chosen=e.details?.selected,shown=parse<PhysicalDeckEvent[]>(before.details?.shown);
     if(chosen){
       const [sample,token,...extra]=chosen.split('|'),parts=token?.split(':')??[];
       const index=Number(sample);
       if(extra.length||!Number.isInteger(index)||index<0||String(index)!==sample||shown?.[index]?.eventCardId!==e.details?.outgoing||
          parts.length!==5||parts[0]!=='event_outside_game'||parts[1]!==before.details?.revision||!/^\d+$/.test(parts[2]??'')||parts[3]!==e.details?.incoming||parts[4]!=='')return false;
     }else if(e.details?.incoming!==undefined||e.details?.outgoing!==undefined)return false;
     settled.add(id);
   }
 }
 const pending=[...offers.keys()].filter(id=>!settled.has(id));
 const opens=[...offers.values()].filter(e=>e.abilityId===KADOC_OPEN);
 if(opens.length!==2&&!(opens.length===1&&pending.length===1&&opens[0]!.resultId===pending[0]))return false;
 const quickOffers=new Map<string,SafeEvent>(),quickDone=new Set<string>();
 for(const e of r.events){
   if(e.type!==QUICK_OFFER&&e.type!==QUICK_DONE)continue;
   if(!e.resultId||e.playerId!==initial.playerId||e.abilityId!==KADOC_QUICK||e.sourceCardId!=='master-ascension:'+e.playerId+':'+KADOC_ASCENSION||
      !e.roundNumber||e.roundNumber>s.round.roundNumber||!doHasProcessedEvent(r.processedEvents,marker(e))||keys.has(marker(e)))return false;
   keys.add(marker(e));
   if(e.type===QUICK_OFFER){
      const d=parse<PendingDecision>(e.details?.decision);
      if(quickOffers.has(e.resultId)||!d||d.id!==e.resultId||d.controllerId!==e.playerId||d.context?.controllerId!==e.playerId||d.context?.sourceCardId!==e.sourceCardId||d.context?.abilityId!==KADOC_QUICK||
         d.target?.id!==KADOC_QUICK_TARGET||d.target?.type!=='choice'||d.min!==1||d.max!==1||!Array.isArray(d.candidates)||d.candidates.length===0||new Set(d.candidates).size!==d.candidates.length||
         d.candidates.some(id=>{const t=id.split(':');return t.length!==5||t[0]!=='event_outside_game'||!/^\d+$/.test(t[1]??'')||!/^\d+$/.test(t[2]??'')||!isKadocRussia(t[3]??'')||t[4]!=='';})||
         !Array.isArray(d.remainingEffects)||d.remainingEffects.length!==0)return false;
      quickOffers.set(e.resultId,e);
   }else {
      const offer=quickOffers.get(e.resultId),d=parse<PendingDecision>(offer?.details?.decision),selected=e.details?.selected;
      if(!offer||!d||!selected||!d.candidates.includes(selected)||quickDone.has(e.resultId)||offer.roundNumber!==e.roundNumber||!e.details?.eventCardId||!isKadocRussia(e.details.eventCardId)||selected.split(':')[3]!==e.details.eventCardId||!e.details?.placementId)return false;
      const actual=doEventsOfType(r.events,PUBLIC_BOARD_CHANGE).filter(row=>row.abilityId===KADOC_QUICK&&row.resultId===e.resultId);
      const witness=actual[0],eventName=r.pack.eventRules?.[e.details.eventCardId]?.name??r.pack.eventCatalog?.[e.details.eventCardId]?.name;
      if(actual.length!==1||!witness||witness.playerId!==e.playerId||witness.sourceCardId!==e.sourceCardId||witness.cardInstanceId!==e.details.placementId||
         witness.roundNumber!==e.roundNumber||witness.visibility!=='public'||witness.details?.change!=='event_placed'||witness.details?.eventName!==eventName||
         !e.details.locationId||witness.details?.locationId!==e.details.locationId||offer.details?.locationId!==e.details.locationId||r.events.indexOf(witness)<=r.events.indexOf(offer)||r.events.indexOf(witness)>=r.events.indexOf(e))return false;
      const physical=[...s.eventPlacements,...(s.eventDiscardPile??[])].find(x=>x.ruleInstanceId===e.details?.placementId);
      if(physical&&physical.eventCardId!==e.details.eventCardId)return false;
      quickDone.add(e.resultId);
   }
 }
 if(doEventsOfType(r.events,PUBLIC_BOARD_CHANGE).filter(row=>row.abilityId===KADOC_QUICK).some(row=>!row.resultId||!quickDone.has(row.resultId)))return false;
 const quickPending=[...quickOffers.keys()].filter(id=>!quickDone.has(id));
 if(quickPending.length>1||quickPending.length===1&&(!r.pendingDecision||r.pendingDecision.id!==quickPending[0]||!validKadocQuickDecision(s,r.pendingDecision)))return false;
 if(r.pendingDecision?.target.id===KADOC_QUICK_TARGET&&quickPending[0]!==r.pendingDecision.id)return false;
 const d=r.pendingDecision;
 return pending.length<=1&&(pending.length===0||!!d&&d.id===pending[0]&&validKadocExpansionDecision(s,d))&&processedKeysWithPrefix(r.processedEvents,PREFIX).length===keys.size;
}

export const KADOC_QUICK_TARGET='kadoc-quick-expansion-target';
export function kadocQuickPowerSource(s:GameState,actor:string,field:LocationId){
 const src=kadocQuickSource(s,actor);
 return src&&s.eventPlacements.some(e=>isKadocRussia(e.eventCardId)&&e.visibility.scope==='public'&&groupedAt(s,moonEventEffectLocation(s,e.locationId),field))?src:undefined;
}
function quickOptions(s:GameState,actor:string){
 const r=s.abilityRuntime!,locationId=s.players.find(p=>p.id===actor)?.locationId;
 const loc=getEnabledLocations(s.map,s.locationConfig).find(l=>l.id===locationId&&l.eventPolicy!=='none'&&l.tags.includes('battlefield'));
 return loc?{locationId:loc.id,options:listEventRuleCandidates(s,r.pack,['event_outside_game']).filter(x=>isKadocRussia(x.eventCardId))}:undefined;
}
export function kadocQuickDecision(s:GameState,ctx:EffectContext,id:string):PendingDecision|undefined{
 const src=kadocQuickSource(s,ctx.controllerId),quote=quickOptions(s,ctx.controllerId),r=s.abilityRuntime!;
 if(s.round.activePhase!=='action'||ctx.abilityId!==KADOC_QUICK||src?.instanceId!==ctx.sourceCardId||!quote?.options.length)return;
 const target:RuleNode={id:KADOC_QUICK_TARGET,type:'choice',label:'快速扩张：选择游戏外的俄罗斯事件牌',options:quote.options.map(o=>({id:o.token,label:r.pack.eventCatalog?.[o.eventCardId]?.name??o.eventCardId})),count:{min:1,max:1}};
 return {id,controllerId:ctx.controllerId,context:ctx,target,candidates:quote.options.map(o=>o.token),min:1,max:1,remainingEffects:[]};
}
export function beginKadocQuickDecision(s:GameState,d:PendingDecision):void{
 const r=s.abilityRuntime!,e:SafeEvent={type:QUICK_OFFER,sourceCardId:d.context.sourceCardId,abilityId:KADOC_QUICK,playerId:d.controllerId,
   roundNumber:s.round.roundNumber,resultId:d.id,details:{decision:JSON.stringify(d),locationId:quickOptions(s,d.controllerId)!.locationId}};
 r.events.push(e);appendProcessedKey(r.processedEvents,marker(e));r.pendingDecision=d;
}
export function validKadocQuickDecision(s:GameState,d:PendingDecision):boolean{
 const r=s.abilityRuntime!,rows=doEventsOfType(r.events,QUICK_OFFER).filter(e=>e.resultId===d.id);
 const row=rows[0];return rows.length===1&&!!row&&row.details?.decision===JSON.stringify(d)&&row.details?.locationId===quickOptions(s,d.controllerId)?.locationId&&doHasProcessedEvent(r.processedEvents,marker(row))&&exact(kadocQuickDecision(s,d.context,d.id),d);
}
export function chooseKadocQuick(s:GameState,d:PendingDecision,selected:readonly string[]):number|undefined{
 if(!validKadocQuickDecision(s,d)||selected.length!==1||!d.candidates.includes(selected[0]!))return;
 const r=s.abilityRuntime!,quote=quickOptions(s,d.controllerId)!;
 const source=quote.options.find(x=>x.token===selected[0])!;
 const moved=moveEventRuleCandidate(s,r.pack,source.token,'event_battlefield',{locationId:quote.locationId,visibility:'public'});
 const placement=s.eventPlacements.find(p=>p.ruleInstanceId===moved.ruleInstanceId&&p.eventCardId===source.eventCardId);
 if(!moved.ruleInstanceId||!placement)throw Error('Native Russia placement requires actual rule identity');
 recordPublicEventPlacementChange(s,d.controllerId,'event_placed',placement,{sourceCardId:d.context.sourceCardId,abilityId:KADOC_QUICK,resultId:d.id});
 const e:SafeEvent={type:QUICK_DONE,sourceCardId:d.context.sourceCardId,abilityId:KADOC_QUICK,playerId:d.controllerId,roundNumber:s.round.roundNumber,
   resultId:d.id,details:{eventCardId:source.eventCardId,placementId:moved.ruleInstanceId,selected:source.token,locationId:quote.locationId}};
 r.events.push(e);appendProcessedKey(r.processedEvents,marker(e));delete r.pendingDecision;
 return s.eventPlacements.length-1;
}

/** Public event effects are scoped to their physical battlefield and the current recipient. */
export function kadocRussiaAffects(s:GameState,placement:EventPlacementState,actor:string):boolean{
 return isKadocRussia(placement.eventCardId)&&placement.visibility.scope==='public'&&!s.abilityRuntime?.preventEffects&&
  !kadocImmune(s,actor)&&eventAffectsPlayer(s,placement,actor)&&s.players.some(p=>p.id===actor&&p.status==='active');
}
export function settleKadocFrozenMana(s:GameState,placement:EventPlacementState,actor:string):void{
 if(placement.eventCardId!==KADOC_FROZEN||!placement.ruleInstanceId||!kadocRussiaAffects(s,placement,actor))return;
 const {before,after}=loseMana(s,actor,2);
 notifyManaAdjusted(s,actor,before,after,{sourceCardId:placement.ruleInstanceId,abilityId:'russia.frozen_land.mana',requestedDelta:-2});
}
export function kadocRussiaExitLocked(s:GameState,locationId:LocationId,actor?:string):boolean{
 return s.eventPlacements.some(e=>e.eventCardId===KADOC_SURVIVAL&&e.visibility.scope==='public'&&
   groupedAt(s,moonEventEffectLocation(s,e.locationId),locationId)&&(actor===undefined||kadocRussiaAffects(s,e,actor)));
}
export function kadocRussiaBattleLosses(s:GameState,source:EventPlacementState):Array<{playerId:string;amount:number}>{
 if(!source.ruleInstanceId||source.visibility.scope!=='public'||s.abilityRuntime?.preventEffects)return [];
 if(source.eventCardId!==KADOC_SURVIVAL&&source.eventCardId!==KADOC_EDICT)return [];
 const field=groupLocation(s,moonEventEffectLocation(s,source.locationId));
 // The serial post-battle queue clears provisional battleResults. The committed
 // result snapshots survive until scoring/cleanup and are the actual authority.
 const results=Object.values(s.abilityRuntime?.trustedBattleResultSnapshots??{}).filter(b=>b.battlePhaseResolutionId==='battle-phase:'+s.round.roundNumber&&b.battlefieldId===field);
 if(!results.length)return [];
 if(source.eventCardId===KADOC_SURVIVAL){
   const lost=new Set(results.flatMap(b=>b.loserIds));
   return [...lost].filter(id=>kadocRussiaAffects(s,source,id)).map(playerId=>({playerId,amount:3}));
 }
 const fields=getEnabledLocations(s.map,s.locationConfig).filter(l=>l.tags.includes('battlefield')).map(l=>l.id);
 return s.players.filter(p=>kadocRussiaAffects(s,source,p.id)&&!groupedAt(s,p.locationId,field)&&!groupedAt(s,alicePhantom(s,p.id)?.location,field)).map(p=>({playerId:p.id,amount:2+
   (p.locationId&&fields.includes(p.locationId)||fields.some(loc=>groupedAt(s,alicePhantom(s,p.id)?.location,loc))?0:(s.roundVpCredits??[]).filter(c=>c.playerId===p.id).reduce((n,c)=>n+c.amount,0))}));
}

/** Only publicly exhibited event faces and the committed exchange are emitted; native signed proof is not a wire DTO. */
export function publicKadocReceipt(e:SafeEvent):SafeEvent|undefined{
 if(e.type===QUICK_OFFER)return;
 if(e.type===QUICK_DONE)return {...e,details:{eventCardId:e.details?.eventCardId??'',placementId:e.details?.placementId??''}};
 if(e.type===OFFER||e.type===SETTLED){
   const shown=parse<Array<PhysicalDeckEvent|string>>(e.details?.shown)??[];
   return {...e,visibility:'public',details:{shown:JSON.stringify(shown.map(row=>typeof row==='string'?row:row.eventCardId)),...(e.type===SETTLED&&e.details?.incoming&&e.details?.outgoing?{incoming:e.details.incoming,outgoing:e.details.outgoing}:{})}};
 }
 return e;
}

export function lastKadocExpansion(s:GameState){
 const r=s.abilityRuntime;if(!r)return;
 const e=doEventsOfType(r.events,OFFER).filter(e=>e.roundNumber===s.round.roundNumber&&e.details?.attempt===String(nativeRoundAttempt(s))).slice(-1)[0];
 const shown=parse<PhysicalDeckEvent[]>(e?.details?.shown);
 if(!e?.resultId||!e.playerId||!e.roundNumber||!shown?.length||!doHasProcessedEvent(r.processedEvents,marker(e)))return;
 return {actor:e.playerId,round:e.roundNumber,attempt:Number(e.details!.attempt),eventIds:shown.map(row=>row.eventCardId)};
}
