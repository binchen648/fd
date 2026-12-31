import {DISPUTE_DONE,validParticipantDisputeState} from '../ability/participant-dispute';
import {sameOwnerDeckGrantValue as exactDisputeReceipt} from '../ability/owner-deck-grant';
import { ARASH_DEATH_RECEIPT, committedArashRetirement } from '../ability/arash-stella';
import {ISHTAR_BOARD_DEPARTURE,committedIshtarBoardDeparture} from '../ability/ishtar-claim';
import type { SafeEvent } from '../ability/types';
import { publicEventSource, type PublicEventSource } from './public-event-source';
import type { GameState } from '../schema/game';
import { committedEffectDefeat, committedResourceEffect, committedRoundPowerEffect } from './committed-resource-effect';

export type AutomaticStage = 'situation' | 'deployment' | 'preparation' | 'battle' | 'scoring' | 'cleanup' | 'elimination' | 'action';
export type AutomaticResource = 'mana' | 'vp' | 'command_seals' | 'power';
export type AutomaticChange =
  | { kind:'resource'; resource:AutomaticResource; before:number; after:number; delta:number }
  | { kind:'draw'|'cleanup'|'deck_rebuild'; count:number }
  | { kind:'identity'; identity:'red_vermilion'|'servant_retired' }
  | { kind:'sion_experience'; before:number; after:number; delta:1 }
  | { kind:'deployment'; to:string; from?:string }
  | { kind:'board_departure'; from:string }
  | { kind:'elimination'; before:string; after:string }
  | { kind:'defeat'; locationId:string };
export type AutomaticSource = {kind:string; id:string; name?:string; abilityId?:string};
export type AutomaticReceipt = {
  stage:AutomaticStage; source:AutomaticSource; playerId:string; change:AutomaticChange;
  audience:'public'|'owner'; ownerId?:string;
  /** Captured at settlement; never reconstruct an old face from the live board. */
  sourceCardName?:string; sourceOwnerPlayerId?:string; sourceControllerPlayerId?:string;
  eventSource?:PublicEventSource;
};
export type AutomaticFact = Omit<AutomaticReceipt,'ownerId'> & {id:string;affectedPlayerIds:string[]};

export function automaticReceipt(stage:AutomaticStage, source:AutomaticSource, playerId:string,
  change:AutomaticChange, ownerId?:string):AutomaticReceipt {
  return {stage,source,playerId,change,audience:ownerId?'owner':'public',...(ownerId?{ownerId}:{})};
}

export function automaticResource(stage:AutomaticStage, source:AutomaticSource, playerId:string,
  resource:AutomaticResource, before:number, after:number, ownerId?:string):AutomaticReceipt | undefined {
  const delta=after-before;
  if (!Number.isSafeInteger(before)||!Number.isSafeInteger(after)||!Number.isSafeInteger(delta)||delta===0) return;
  return automaticReceipt(stage,source,playerId,{kind:'resource',resource,before,after,delta},ownerId);
}

export function projectAutomaticFacts(entries:unknown, viewerId:string, receiptId:string):AutomaticFact[]|undefined {
  if (!Array.isArray(entries)) return undefined;
  return entries.flatMap((entry:AutomaticReceipt,index) => {
    if (!entry || (entry.audience!=='public' && (entry.audience!=='owner' || entry.ownerId!==viewerId))) return [];
    // Copy only the contract fields, including on restored logs. Never forward opaque
    // runtime payload, binding metadata, selection IDs, or private zone inventories.
    if (!entry.source || !entry.change || typeof entry.playerId!=='string' ||
        typeof entry.source.kind!=='string' || typeof entry.source.id!=='string') return [];
    const {kind,id,name,abilityId}=entry.source;
    const source={kind,id,...(typeof name==='string'?{name}:{}),...(typeof abilityId==='string'?{abilityId}:{})};
    const c=entry.change;
    let change:AutomaticChange;
    switch(c.kind) {
      case 'resource':
        if (!['mana','vp','power','command_seals'].includes(c.resource) || !Number.isSafeInteger(c.before) ||
            !Number.isSafeInteger(c.after) || !Number.isSafeInteger(c.delta) || !c.delta || c.after-c.before!==c.delta) return [];
        change={kind:c.kind,resource:c.resource,before:c.before,after:c.after,delta:c.delta}; break;
      case 'sion_experience':
        if (entry.audience!=='owner' || entry.ownerId!==entry.playerId || kind!=='ability' ||
            typeof abilityId!=='string' || !SION_EXPERIENCE_SCHOOLS.has(abilityId) ||
            !isSionExperienceAward(c.before,c.after,c.delta)) return [];
        change={kind:c.kind,before:c.before,after:c.after,delta:1}; break;
      case 'identity':
        if (c.identity==='servant_retired') {
          if(entry.audience!=='public'||entry.stage!=='battle'||entry.playerId==='board'||kind!=='rule'||id!=='servant.retired'||
            Object.keys(entry).length!==5||Object.keys(c).length!==2||Object.keys(entry.source).length!==2)return [];
        } else if (c.identity!=='red_vermilion') return [];
        change={kind:'identity',identity:c.identity}; break;
      case 'draw':
      case 'cleanup':
      case 'deck_rebuild':
        if (!Number.isSafeInteger(c.count) || c.count<=0) return [];
        change={kind:c.kind,count:c.count}; break;
      case 'deployment':
        if (typeof c.to!=='string' || c.from===c.to) return [];
        change={kind:c.kind,to:c.to,...(typeof c.from==='string'?{from:c.from}:{})}; break;
      case 'board_departure':
        if(entry.audience!=='public'||!['action','battle'].includes(entry.stage)||entry.playerId==='board'||kind!=='rule'||id!=='player.offboard'||
          Object.keys(entry).length!==5||Object.keys(entry.source).length!==2||Object.keys(c).length!==2||typeof c.from!=='string'||!c.from)return [];
        change={kind:c.kind,from:c.from}; break;
      case 'elimination':
        if (c.before!=='active'||c.after!=='eliminated') return [];
        change={kind:c.kind,before:c.before,after:c.after}; break;
      case 'defeat':
        if (typeof c.locationId!=='string') return [];
        change={kind:c.kind,locationId:c.locationId}; break;
      default: return [];
    }
    return [{id:receiptId+':auto:'+index,stage:entry.stage,source,playerId:entry.playerId,audience:entry.audience,change,
      affectedPlayerIds:entry.playerId==='board'?[]:[entry.playerId],
      ...(kind==='ability' && typeof entry.sourceCardName==='string' && typeof entry.sourceOwnerPlayerId==='string' &&
        typeof entry.sourceControllerPlayerId==='string' ? {sourceCardName:entry.sourceCardName,
          sourceOwnerPlayerId:entry.sourceOwnerPlayerId,sourceControllerPlayerId:entry.sourceControllerPlayerId} : {}),
      ...(kind==='event' && typeof entry.eventSource?.definitionId==='string' && typeof entry.eventSource.battlefieldId==='string' &&
        typeof entry.eventSource.placementLocationId==='string' ? {eventSource:{definitionId:entry.eventSource.definitionId,
          battlefieldId:entry.eventSource.battlefieldId,placementLocationId:entry.eventSource.placementLocationId,
          ...(typeof entry.eventSource.name==='string'?{name:entry.eventSource.name}:{}),
          ...(typeof entry.eventSource.publicRevealId==='string'?{publicRevealId:entry.eventSource.publicRevealId}:{})}} : {})}];
  });
}

/** Historical public receipts use the current projection whitelist without
 * changing the original carrier/index or resurrecting owner-only facts. */
export function projectHistoricalPublicAutomaticFacts(entries:unknown,viewerId:string,receiptId:string):AutomaticFact[] {
  return (projectAutomaticFacts(entries,viewerId,receiptId)??[]).filter(fact=>fact.audience==='public');
}

const EVENT_RESOURCE_PRODUCERS = {
  'event.moon_holy_grail.merged_vortex.entry_power': ['event.moon_holy_grail.merged_vortex','neutral_event_move_power_added','power'],
  'event.midsummer.idle_rest.still_dark_play_mana': ['event.midsummer.idle_rest','mana_adjusted','mana'],
} as const;

/** Same public event receipt for committed command and automatic boundaries. */
export function automaticEventReceipts(state:GameState,stage:AutomaticStage,events:readonly SafeEvent[]):AutomaticReceipt[] {
  const receipts:AutomaticReceipt[]=[];
  const retired=new Set<string>();
  const departed=new Set<string>();
  for (const event of events) {
    if (event.type===ARASH_DEATH_RECEIPT&&stage==='battle'&&event.playerId&&!retired.has(event.playerId)&&committedArashRetirement(state,event)) {
      retired.add(event.playerId);
      receipts.push(automaticReceipt(stage,{kind:'rule',id:'servant.retired'},event.playerId,{kind:'identity',identity:'servant_retired'}));
      continue;
    }
    if(event.type===ISHTAR_BOARD_DEPARTURE&&event.playerId&&(stage==='action'||stage==='battle')&&!departed.has(event.playerId)){
      const origin=committedIshtarBoardDeparture(state,event);
      if(origin){
        departed.add(event.playerId);
        receipts.push(automaticReceipt(stage,{kind:'rule',id:'player.offboard'},event.playerId,{kind:'board_departure',from:origin}));
      }
      continue;
    }
    // Participant-level defeat has no battlefield. Render the actual committed decision as a safe reason/count, never expose the hand cohort or source instance.
    if(event.type===DISPUTE_DONE&&event.details?.choice==='decline'&&event.playerId&&stage==='action'&&state.abilityRuntime?.events.some(e=>exactDisputeReceipt(e,event))&&validParticipantDisputeState(state)){
      receipts.push(automaticReceipt(stage,{kind:'rule',id:'roche.betrayal.dispute',name:'主从争斗：赋予败北并弃置变节'},event.playerId,{kind:'cleanup',count:3}));
      continue;
    }
    const {abilityId,sourceCardId,playerId}=event;
    if (!abilityId || !sourceCardId || !playerId ||
        (event.visibility!==undefined && event.visibility!=='public') ||
        !Object.prototype.hasOwnProperty.call(EVENT_RESOURCE_PRODUCERS,abilityId)) continue;
    const [definitionId,type,resource]=EVENT_RESOURCE_PRODUCERS[abilityId as keyof typeof EVENT_RESOURCE_PRODUCERS];
    const rule=state.abilityRuntime?.pack.eventRules?.[definitionId];
    const placement=state.eventPlacements.find(p=>p.ruleInstanceId===sourceCardId && p.eventCardId===definitionId &&
      p.visibility.scope==='public');
    if (event.type!==type || rule?.mode!=='automatic' || rule.cardType!=='event' || !placement) continue;
    const proof=resource==='power' ? event.roundPower : event;
    if (!proof || typeof proof.before!=='number' || typeof proof.after!=='number' ||
        proof.after<=proof.before || proof.after-proof.before!==event.delta ||
        (resource==='mana' && event.resource!=='mana')) continue;
    const receipt=automaticResource(stage,{kind:'event',id:sourceCardId,name:rule.name,abilityId},
      playerId,resource,proof.before,proof.after);
    const eventSource=publicEventSource(state,placement);
    if (receipt && eventSource) receipts.push({...receipt,eventSource});
  }
  return receipts;
}
const SION_EXPERIENCE_SCHOOLS = new Map([
  ['sion.s2.library','master.sion.skill.s2'],
  ['sion.s3.cafeteria','master.sion.skill.s3'],
  ['sion.s4.gym-experience','master.sion.skill.s4'],
]);
function isSionExperienceAward(before:unknown,after:unknown,delta:unknown):boolean {
  return typeof before==='number' && Number.isSafeInteger(before) && before>=0 &&
    typeof after==='number' && Number.isSafeInteger(after) && after===before+1 && delta===1;
}

/** Authoritative owner-only journal entry; keep it separate from the action that produced it. */
export function sionTrainingExperienceReceipts(state:GameState,stage:AutomaticStage,
  events:readonly SafeEvent[]):AutomaticReceipt[] {
  const r=state.abilityRuntime;
  if (!r) return [];
  return events.flatMap(event=>{
    const {type,abilityId,sourceCardId,playerId,before,after,delta}=event;
    const definitionId=abilityId && SION_EXPERIENCE_SCHOOLS.get(abilityId);
    if (type!=='sion_training_experience_gained' || !definitionId || !sourceCardId || !playerId ||
        event.visibility!==playerId || event.controllerId!==playerId || !isSionExperienceAward(before,after,delta) ||
        !state.players.some(p=>p.id===playerId && p.masterCardId==='master.sion')) return [];
    const school=state.cards.find(c=>c.instanceId===sourceCardId && c.definitionId===definitionId &&
      c.ownerPlayerId===playerId && c.controllerPlayerId===playerId);
    const link=school && r.cardState[school.instanceId]?.trainingCover;
    const name=r.pack.cards[definitionId]?.name;
    if (!school || !link || link.controllerId!==playerId || school.generatedBy!==link.sourceInstanceId || !name) return [];
    return [{...automaticReceipt(stage,{kind:'ability',id:sourceCardId,abilityId},playerId,
      {kind:'sion_experience',before:before!,after:after!,delta:1},playerId),
      sourceCardName:name,sourceOwnerPlayerId:playerId,sourceControllerPlayerId:playerId}];
  });
}

export function automaticAbilityReceipts(state:GameState, stage:AutomaticStage,
  events:readonly SafeEvent[]):AutomaticReceipt[] {
  const receipts=[...automaticEventReceipts(state,stage,events),...sionTrainingExperienceReceipts(state,stage,events)];
  for (const event of events) {
    // Unattributed generic balance and terrain ledgers are internal. Direct board transactions
    // and their anonymous bookkeeping are published once, at the specific mutation boundary.
    if (!event.sourceCardId || !event.abilityId || !event.playerId ||
        event.type==='board_mana_granted' || event.type==='nitocris_event_buried') continue;
    if (event.type==='exact_deck_rebuilt' && stage==='preparation' &&
        event.abilityId==='caules-yggdmillennia.ascension.rebuild-deck' && event.movedCount===12 &&
        (event.visibility===undefined || event.visibility==='public') &&
        state.players.some(p=>p.id===event.playerId && p.masterCardId==='master.caules-yggdmillennia') &&
        state.cards.some(c=>c.instanceId===event.sourceCardId && c.ownerPlayerId===event.playerId &&
          c.definitionId==='master.caules-yggdmillennia.skill.ascension')) {
      // The actor and count are observable independently of the private deck.
      receipts.push(automaticReceipt(stage,{kind:'rule',id:'exact_deck_rebuild'},event.playerId,{kind:'deck_rebuild',count:12}));
      continue;
    }
    if (event.type==='akiha_red_vermilion_transformed' && stage==='cleanup' && event.abilityId==='akiha.s2.transform' &&
        (event.visibility===undefined || event.visibility==='public') &&
        state.cards.some(c=>c.instanceId===event.sourceCardId && c.ownerPlayerId===event.playerId &&
          c.definitionId==='master.akiha.skill.s2' && c.visibility.scope==='public' &&
          state.abilityRuntime?.cardState[c.instanceId]?.faceDown!==true)) {
      receipts.push(automaticReceipt(stage,{kind:'ability',id:event.sourceCardId,abilityId:event.abilityId},
        event.playerId,{kind:'identity',identity:'red_vermilion'}));
      continue;
    }
    const effect=committedResourceEffect(event);
    const power=committedRoundPowerEffect(event);
    const defeat=committedEffectDefeat(state,event);
    const isDraw=event.type==='visual_deck_draw_committed' && Boolean(event.cardInstanceId);
    if (!effect && !power && !defeat && !isDraw) continue;
    const card=state.cards.find(c=>c.instanceId===event.sourceCardId);
    const publiclyCommittedAdventure = card?.definitionId==='servant.donquixote.skill.sc-donquixote-2' &&
      event.abilityId==='sc-donquixote-2.adventure' && effect?.resource==='victory_points' &&
      event.details?.sourceExposure==='public_scored_event_count' &&
      state.abilityRuntime?.cardExposureLedger?.some(entry=>entry.instanceId===card.instanceId &&
        entry.definitionId===card.definitionId && entry.scope==='public');
    const cardPublic=(card?.visibility.scope==='public' || publiclyCommittedAdventure===true) &&
      state.abilityRuntime?.cardState[event.sourceCardId]?.faceDown!==true;
    const eventPublic=event.visibility===undefined || event.visibility==='public';
    const ownerId=eventPublic ? (!cardPublic ? card?.ownerPlayerId : undefined) : event.visibility;
    // A missing or hidden source is never inferred public from phase, target or current balance.
    if ((!eventPublic || !cardPublic) && !ownerId) continue;
    const source:AutomaticSource={kind:'ability',id:event.sourceCardId,abilityId:event.abilityId};
    if (isDraw) receipts.push(automaticReceipt(stage,source,event.playerId,{kind:'draw',count:1},ownerId));
    if (effect && effect.amount===event.delta) {
      const resource=effect.resource==='victory_points'?'vp':effect.resource;
      const fact=automaticResource(stage,source,event.playerId,resource,event.before!,event.after!,ownerId);
      if (fact) receipts.push(fact);
    }
    if (power) {
      const before=event.roundPower?.before??event.before;
      if (typeof before==='number') {
        const fact=automaticResource(stage,source,event.playerId,'power',before,before+power.amount,ownerId);
        if (fact) receipts.push(fact);
      }
    }
    if (defeat) receipts.push(automaticReceipt(stage,source,event.playerId,
      {kind:'defeat',locationId:defeat.location},ownerId));
  }
  for (const fact of receipts) {
    if (fact.source.kind!=='ability') continue;
    const card=state.cards.find(c=>c.instanceId===fact.source.id);
    // Even the owner does not get the identities of individual deck cards or sealed removals.
    // Avoid exposing a temporary copy's underlying definition instead of its visible face.
    if (!card || !['skill','hand','field','attack_area','discard'].includes(card.zone) ||
        state.abilityRuntime?.cardState[card.instanceId]?.temporaryAttack) continue;
    const visibleFace=card.zone!=='hand' && card.visibility.scope==='public' &&
      state.abilityRuntime?.cardState[card.instanceId]?.faceDown!==true;
    if (!visibleFace && (fact.audience!=='owner' || fact.ownerId!==card.ownerPlayerId)) continue;
    const name=state.abilityRuntime?.pack.cards[card.definitionId]?.name;
    if (name) Object.assign(fact,{sourceCardName:name,sourceOwnerPlayerId:card.ownerPlayerId,sourceControllerPlayerId:card.controllerPlayerId});
  }
  return receipts;
}
