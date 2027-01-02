import { isFaceUpActualAttackPlayFact } from './attack-entry-facts';
import { SHIKI_DIVISION,validShikiDivisionDefeat } from './shiki-nanaya-native';
import { PARVATI_DEFEAT,validCopiedParvatiDefeat } from './parvati-trishula';
import { MORIARTY_S3,provenMoriartyProphecyResolution,validMoriartyJudgmentDefeat } from './moriarty-abilities';
import { publicImpact } from '../projection/public-impact';
import type { PublicImpactSource } from '../schema/game';
import {KIREI_ASCENSION,KIREI_ASCENSION_DEFEAT,KIREI_DEFEAT_COMMITTED,isHistoricalKireiAscension,isKireiSupervisorDefeat} from './kirei-role';
import {validParticipantEffectDefeatState} from './participant-defeat-history';
export {validParticipantEffectDefeatState,validatedParticipantDefeatAssignmentHistory,appendParticipantEffectDefeat,closeParticipantEffectDefeatEpoch,closeParticipantEffectDefeatAfterNativeRestart,hasUnsupportedParticipantRestart,PARTICIPANT_DEFEAT_AUTHORIZED,PARTICIPANT_DEFEAT_ASSIGNED,PARTICIPANT_DEFEAT_EPOCH_CLOSED,type ParticipantEffectDefeat} from './participant-defeat-history';
import { isShutenDeckFraction } from './shuten-deck-fraction-contract';
import { workshopActive } from './taiga-stamps';
import { VOID_CARD, VOID_DEFEAT, VOID_DEFEAT_COMMITTED, isAcceptedVoidDefeat, voidPowerReceiptKey } from './ryougi-void-visibility';
import { appendProcessedKey, doHasProcessedEvent } from '../do-incremental-capture';
import { isPresenceConcealmentDeclaration } from './presence-concealment-declaration';
import { isAcceptedPreBattleDefeatAbility } from './pre-battle-defeat';
import type { PendingPreBattleDefeat, PendingPresenceConcealmentDefeat } from './types';
import { validCreationDestructionState } from './event-creation-destruction';
import { ECHO_HUNT, ECHO_HUNT_SETTLED, isPowerEchoAbility } from './power-echoes';
import { isAcceptedOpponentManaOverflowDefeatAbility } from './mana-transaction-capability';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { ALICE_ASCENSION, ALICE_SACRIFICE, isAliceSecondaryAbility, alicePhantom } from './alice-play-and-loss';
import { groupedAt } from './moon-merge';
import { hasActiveRuleModifier, observeEffectiveDefeatGrowth } from './interpreter';
import { dissolvedTemporarySource } from './temporary-attacks';
import { isAcceptedDefeatAllEngagedOpponentsAbility } from './joint-battlefield-attack-capability';
import { isBeastPoolCard, BEAST_SHARK, validBeastEnvelope } from './chaos-beast-deck';
import { isLogicalDayCounterAbility } from './logical-day-cycle';
import { INDIA_MILK_ABILITY,currentIndiaCycle,indiaEventDefinition,isIndiaEventMarker } from './peperoncino-era-cycle';

import { roundStartDefeatSources, hasRoundStartPlayerDefeatAssignment, validRoundStartPlayerDefeats } from './round-start-player-defeat';
import {
  ARJUNA_JUDGMENT_ABILITY,
  ARJUNA_JUDGMENT_DEFEAT_EVENT,
  ARJUNA_PROPHECY_ABILITY,
  ARJUNA_PROPHECY_DEFEAT_EVENT,
  ARJUNA_S2,
  ARJUNA_S3,
  isHistoricalArjunaSource,
} from './arjuna-abilities';

export interface EffectDefeat {
  round: number;
  battlefieldId: string;
  controllerId: string;
  sourceCardId: string;
  sourceDefinitionId: string;
  abilityId: string;
  targetPlayerIds: string[];
}

function hasParticipantEffectDefeat(s:GameState,id:string,field?:string):boolean {
  const r=s.abilityRuntime;if(!r?.participantEffectDefeats?.some(f=>f.round===s.round.roundNumber&&f.targetPlayerId===id))return false;
  if(r.effectDefeatImmunityRoundByPlayer?.[id]===s.round.roundNumber)return false;
  const actual=field??s.players.find(p=>p.id===id)?.locationId;
  return !actual||!s.map.locations.some(l=>l.id===actual&&l.tags.includes('battlefield'))||!immuneToEffectDefeat(s,id,actual);
}

export function immuneToEffectDefeat(state: GameState, playerId: string, battlefieldId: string): boolean {
  return !!state.abilityRuntime && state.players.some(player => player.id === playerId && (groupedAt(state, player.locationId, battlefieldId as LocationId)||groupedAt(state,alicePhantom(state,playerId)?.location,battlefieldId as LocationId))) &&
    (state.abilityRuntime.effectDefeatImmunityRoundByPlayer?.[playerId] === state.round.roundNumber ||
      hasActiveRuleModifier(state, playerId, 'immune_to_defeat', 'add', { requireActivation: true, battleLocation:battlefieldId as LocationId }));
}

function hasRoundStartEffectDefeat(state: GameState, playerId: string): boolean {
  return hasRoundStartPlayerDefeatAssignment(state,playerId) &&
      state.abilityRuntime?.effectDefeatImmunityRoundByPlayer?.[playerId] !== state.round.roundNumber &&
      !hasActiveRuleModifier(state,playerId,'immune_to_defeat','add',{requireActivation:true});
}

function hasBattlefieldRecordedEffectDefeat(state: GameState, playerId: string): boolean {
  const creation = state.abilityRuntime?.creationDestructionOutcome;
  if (creation?.round === state.round.roundNumber && creation.targetPlayerIds.includes(playerId) &&
      !immuneToEffectDefeat(state,playerId,alicePhantom(state,playerId) ? creation.battlefieldId :
        state.players.find(player=>player.id===playerId)?.locationId ?? creation.battlefieldId)) return true;
  return (state.abilityRuntime?.effectDefeats ?? []).some(fact =>
    fact.round === state.round.roundNumber && fact.targetPlayerIds.includes(playerId) &&
    !immuneToEffectDefeat(state, playerId, alicePhantom(state,playerId) ? fact.battlefieldId :
      state.players.find(player => player.id === playerId)?.locationId ?? fact.battlefieldId));
}

/** One entry per effective assignment. Keep duplicates and mask non-public faces. */
export function activeDefeatSources(s:GameState, id:string, field?:string): PublicImpactSource[] {
  const r=s.abilityRuntime, round=s.round.roundNumber;
  if (!r) return [];
  const out:PublicImpactSource[]=[];
  const anonymous={name:'玩家能力'};
  if (hasRoundStartEffectDefeat(s,id)) {
    for (const fact of roundStartDefeatSources(s,id)) out.push(publicImpact(s,fact)??anonymous);
  }
  const location=alicePhantom(s,id) ? undefined : s.players.find(p=>p.id===id)?.locationId;
  for (const fact of r.effectDefeats??[]) {
    if (fact.round===round && fact.targetPlayerIds.includes(id) &&
        !immuneToEffectDefeat(s,id,location??fact.battlefieldId)) {
      out.push(fact.abilityId===RETURN_SILENCE && fact.sourceDefinitionId===GRIEF_CARD
        ? {name:'特里斯墨吉斯忒斯之殇·归寂'} : publicImpact(s,fact)??anonymous);
    }
  }
  const creation=r.creationDestructionOutcome;
  if (creation?.round===round && creation.targetPlayerIds.includes(id) &&
      !immuneToEffectDefeat(s,id,location??creation.battlefieldId)) out.push({name:'创世灭亡轮回'});
  if (hasParticipantEffectDefeat(s,id,field)) {
    for (const fact of r.participantEffectDefeats??[]) {
      if (fact.round===round && fact.targetPlayerId===id) out.push(publicImpact(s,fact)??anonymous);
    }
  }
  return out;
}

export function hasEffectDefeat(state:GameState,playerId:string):boolean {
 return hasRoundStartEffectDefeat(state,playerId)||hasBattlefieldRecordedEffectDefeat(state,playerId)||hasParticipantEffectDefeat(state,playerId);
}

/** Record eligible targets after producer validation, even if they currently ignore defeat. */
export function appendRoundEffectDefeat(state: GameState, input: Omit<EffectDefeat, 'round'>, producer: 'authored_application' | 'mana_overflow'):
    { ordinal: number; assignedTargetIds: string[]; receiptTargetIds: string[] } | undefined {
  const runtime = state.abilityRuntime;
  if (!runtime || runtime.preventEffects || !input.targetPlayerIds.length) return;
  const round = state.round.roundNumber;
  const facts = (runtime.effectDefeats ??= []);
  const repeated = (id:string) => facts.some(f=>f.round===round && f.controllerId===input.controllerId &&
    f.sourceCardId===input.sourceCardId && f.targetPlayerIds.includes(id) &&
    (producer==='mana_overflow' || (f.battlefieldId===input.battlefieldId && f.abilityId===input.abilityId)));
  const targetPlayerIds=[...new Set(input.targetPlayerIds)].filter(id=>producer!=='mana_overflow'||!repeated(id));
  if(!targetPlayerIds.length) return;
  const receiptTargetIds=targetPlayerIds.filter(id=>!repeated(id) && !immuneToEffectDefeat(state,id,input.battlefieldId));
  const ordinal=facts.push({...input,round,targetPlayerIds});
  observeEffectiveDefeatGrowth(state,targetPlayerIds);
  return { ordinal, assignedTargetIds:targetPlayerIds, receiptTargetIds };
}

export function effectDefeatedPlayerIds(state: GameState, battlefieldId: string): string[] {
  return state.players
    .filter(player => {
      // A rule-assigned defeat belongs to the player, unlike a local power loss.
      const field = battlefieldId as LocationId;
      return (groupedAt(state, player.locationId, field) ||
        groupedAt(state, alicePhantom(state, player.id)?.location, field)) &&
        (hasRoundStartEffectDefeat(state,player.id)||hasBattlefieldRecordedEffectDefeat(state, player.id)||hasParticipantEffectDefeat(state,player.id,battlefieldId));
    })
    .map(player => player.id);
}

function containsDefeatEffect(input: unknown): boolean {
  if (Array.isArray(input)) return input.some(containsDefeatEffect);
  if (!input || typeof input !== 'object') return false;
  const record = input as Record<string, unknown>;
  return record.type === 'apply_defeat_status' || record.type === 'arm_ceil_half_power_defeat' || record.type === 'departure_attack_or_defeat' ||
    record.type === 'drain_engaged_opponents_mana_or_defeat' ||
    record.type === 'defeat_and_close_attribute_controllers_at_battlefield' ||
    Object.values(record).some(containsDefeatEffect);
}

export function settledDefeatWitness(f: EffectDefeat): string {
  return 'battle-power:'+f.round+':settled-defeat:'+JSON.stringify([f.battlefieldId,f.controllerId,f.sourceCardId,f.sourceDefinitionId,f.abilityId,f.targetPlayerIds]);
}

/** Only consume a registered engine fact at the real battlefield settlement, never during preview. */
export function commitDelayedDefeatFact(s:GameState, entry:PendingPreBattleDefeat | PendingPresenceConcealmentDefeat, targets:string[]) {
  const r=s.abilityRuntime, src=s.cards.find(c=>c.instanceId===entry.sourceCardId);
  if(!r || !src || !targets.length || !targets.every(id=>entry.targetPlayerIds.includes(id))) return;
  const ability=r.pack.cards[src.definitionId]?.abilities.find(a=>a.id===entry.abilityId);
  if(!ability) return;
  if('resultId' in entry){
    if(!r.pendingPresenceConcealmentDefeats?.includes(entry) || !isPresenceConcealmentDeclaration(ability) ||
      entry.resultId!=='battle-result:'+s.round.roundNumber+':'+entry.battlefieldId ||
      entry.triggerEventId!=='battle-power:'+s.round.roundNumber+':'+entry.battlefieldId ||
      !doHasProcessedEvent(r.processedEvents,entry.triggerEventId)) return;
  }else if(!r.pendingPreBattleDefeats?.includes(entry) || entry.round!==s.round.roundNumber || !isAcceptedPreBattleDefeatAbility(ability)) return;
  const fact={round:s.round.roundNumber,battlefieldId:entry.battlefieldId,controllerId:entry.controllerId,sourceCardId:entry.sourceCardId,
    sourceDefinitionId:src.definitionId,abilityId:entry.abilityId,targetPlayerIds:[...new Set(targets)]};
  const key=settledDefeatWitness(fact);if(doHasProcessedEvent(r.processedEvents,key)) return;
  const issued=appendRoundEffectDefeat(s,fact,'authored_application');
  if(issued) appendProcessedKey(r.processedEvents,key);
  return issued;
}
export const RETURN_SILENCE = 'trismegistus.return-silence';
export const GRIEF_CARD = 'master.olga-marie.skill.trismegistus-grief';
export function returnSilenceSeatKey(round:number, seat:number, actor:string, field:string, source:string):string {
  return 'battle-power:'+round+':return-silence-owner-turn:'+JSON.stringify([seat,actor,field,source]);
}
export function isReturnSilenceTransformRecorded(s:GameState,sourceId:string,owner:string):boolean {
  return !!s.abilityRuntime?.events.some(e=>e.type==='battle_loss_state_transformed' && e.sourceCardId===sourceId &&
    e.playerId===owner && e.fromState==='soul_drag' && e.toState==='return_silence' && !!e.triggerEventId &&
    !!e.battlePhaseResolutionId && !!e.battleId && !!e.resultId && !!e.battlefieldId);
}
export function validEffectDefeatState(state: GameState): boolean {
  if (!validCreationDestructionState(state) || !validRoundStartPlayerDefeats(state) || !validParticipantEffectDefeatState(state)) return false;
  const runtime = state.abilityRuntime;
  const facts = runtime?.effectDefeats;
  if (facts === undefined) return true;
  if (!Array.isArray(facts)) return false;
  const players = new Set(state.players.map(player => player.id));
  return facts.every(fact => {
    if (!fact || typeof fact !== 'object' || Object.keys(fact).some(key => ![
      'round', 'battlefieldId', 'controllerId', 'sourceCardId', 'sourceDefinitionId', 'abilityId', 'targetPlayerIds',
    ].includes(key))) return false;
    if (fact.round !== state.round.roundNumber || !players.has(fact.controllerId) ||
        !Array.isArray(fact.targetPlayerIds) || new Set(fact.targetPlayerIds).size !== fact.targetPlayerIds.length ||
        !fact.targetPlayerIds.every((id: string) => players.has(id))) return false;
    // A real dynamic workshop battle can outlive Taiga's active attack at round end.
    // Limit historical qualification to Void's exact native receipt and the engine's settled participants.
    const dynamicVoidBattle=fact.abilityId===VOID_DEFEAT&&fact.sourceDefinitionId===VOID_CARD&&fact.battlefieldId==='magic_workshop'&&
      (workshopActive(state,fact.battlefieldId)||Object.values(runtime?.trustedBattleResultSnapshots??{}).some(result=>
        result.battlePhaseResolutionId==='battle-phase:'+fact.round&&result.battlefieldId===fact.battlefieldId&&
        result.battleParticipantIds.includes(fact.controllerId)&&fact.targetPlayerIds.every(id=>result.battleParticipantIds.includes(id))));
    const arjunaProphecyDefeat = fact.abilityId === ARJUNA_PROPHECY_ABILITY && fact.sourceDefinitionId === ARJUNA_S2;
    if(fact.abilityId===SHIKI_DIVISION)return state.map.locations.some(l=>l.id===fact.battlefieldId)&&
      doHasProcessedEvent(runtime?.processedEvents,settledDefeatWitness(fact))&&validShikiDivisionDefeat(state,fact);
    if(fact.abilityId===PARVATI_DEFEAT&&fact.sourceDefinitionId===MORIARTY_S3)
      return state.map.locations.some(l=>l.id===fact.battlefieldId&&l.tags.includes('battlefield'))&&validCopiedParvatiDefeat(state,fact);
    if(fact.abilityId===ARJUNA_JUDGMENT_ABILITY&&fact.sourceDefinitionId===MORIARTY_S3)
      return validMoriartyJudgmentDefeat(state,fact);
    const copiedProphecy=fact.abilityId===ARJUNA_PROPHECY_ABILITY&&fact.sourceDefinitionId===MORIARTY_S3;
    if(copiedProphecy){
      const src=state.cards.find(c=>c.instanceId===fact.sourceCardId);
      return !!runtime&&src?.definitionId===MORIARTY_S3&&state.map.locations.some(l=>l.id===fact.battlefieldId)&&
        fact.targetPlayerIds.length===1&&fact.targetPlayerIds[0]!==fact.controllerId&&runtime.events.some(ev=>
          ev.type===ARJUNA_PROPHECY_DEFEAT_EVENT&&ev.sourceCardId===fact.sourceCardId&&ev.playerId===fact.controllerId&&
          ev.abilityId===fact.abilityId&&ev.battlefieldId===fact.battlefieldId&&ev.details?.round===String(fact.round)&&
          ev.details.targetId===fact.targetPlayerIds[0]&&provenMoriartyProphecyResolution(state,ev)&&
          runtime.attackPlayFacts?.some(play=>play.instanceId===ev.details?.usedCardId&&play.playerId===ev.details?.targetId&&
            play.round===fact.round&&!play.faceDown));
    }
    if(!state.map.locations.some(location=>location.id===fact.battlefieldId&&(location.tags.includes('battlefield')||dynamicVoidBattle||arjunaProphecyDefeat)))return false;
    const source = state.cards.find(card => card.instanceId === fact.sourceCardId);
    const producer = runtime?.pack.cards[fact.sourceDefinitionId]?.abilities.find(ability => ability.id === fact.abilityId);
    const dissolved = source ? undefined : dissolvedTemporarySource(state, fact.sourceCardId);
    const validDissolvedSource = dissolved?.details?.definitionId === fact.sourceDefinitionId &&
      dissolved?.controllerId === fact.controllerId;
    return (!!source || validDissolvedSource) && !!producer && (
      (fact.abilityId===RETURN_SILENCE && fact.sourceDefinitionId===GRIEF_CARD && source?.definitionId===GRIEF_CARD &&
       source.ownerPlayerId===fact.controllerId && source.controllerPlayerId===fact.controllerId && source.zone==='removed_from_game' &&
       producer.effects.some(e=>e.type==='return_silence_battle_start') && isReturnSilenceTransformRecorded(state,source.instanceId,fact.controllerId) &&
       state.players.some(p=>p.id===fact.controllerId && doHasProcessedEvent(runtime?.processedEvents,
         returnSilenceSeatKey(fact.round,p.seat,p.id,fact.battlefieldId,source.instanceId))) &&
       doHasProcessedEvent(runtime?.processedEvents,settledDefeatWitness(fact))) ||
      (source?.definitionId===fact.sourceDefinitionId &&
       (isPresenceConcealmentDeclaration(producer) || isAcceptedPreBattleDefeatAbility(producer) ||
        (isShutenDeckFraction(producer,fact.sourceDefinitionId) && source.ownerPlayerId===fact.controllerId &&
          fact.targetPlayerIds.length===1 && fact.targetPlayerIds[0]!==fact.controllerId &&
          (runtime?.shutenStartingDeckSizes?.[fact.targetPlayerIds[0]!]??0)>0)) &&
       doHasProcessedEvent(runtime?.processedEvents,settledDefeatWitness(fact))) ||
      (fact.abilityId===VOID_DEFEAT&&fact.sourceDefinitionId===VOID_CARD&&source?.definitionId===VOID_CARD&&
        source.instanceId===fact.controllerId+'-'+VOID_CARD&&source.ownerPlayerId===fact.controllerId&&source.controllerPlayerId===fact.controllerId&&
        !source.generatedBy&&isAcceptedVoidDefeat(producer,VOID_CARD)&&
        doHasProcessedEvent(runtime?.processedEvents,voidPowerReceiptKey(fact.round,fact.battlefieldId,source.instanceId))&&
        doHasProcessedEvent(runtime?.processedEvents,settledDefeatWitness(fact))&&
        runtime?.events.some(ev=>ev.type===VOID_DEFEAT_COMMITTED&&ev.playerId===fact.controllerId&&ev.sourceCardId===source.instanceId&&
          ev.abilityId===VOID_DEFEAT&&ev.battlefieldId===fact.battlefieldId&&ev.details?.round===String(fact.round)&&
          ev.details.targetIds===JSON.stringify(fact.targetPlayerIds))) ||
      (fact.abilityId===KIREI_ASCENSION_DEFEAT&&fact.sourceDefinitionId===KIREI_ASCENSION&&source?.definitionId===KIREI_ASCENSION&&
        isHistoricalKireiAscension(state,fact.controllerId,source)&&isKireiSupervisorDefeat(producer)&&
        doHasProcessedEvent(runtime?.processedEvents,settledDefeatWitness(fact))&&fact.targetPlayerIds.length===1&&fact.targetPlayerIds[0]!==fact.controllerId&&
        runtime?.events.some(ev=>ev.type===KIREI_DEFEAT_COMMITTED&&ev.playerId===fact.controllerId&&ev.controllerId===fact.controllerId&&
          ev.sourceCardId===fact.sourceCardId&&ev.abilityId===KIREI_ASCENSION_DEFEAT&&ev.battlefieldId===fact.battlefieldId&&
          ev.details?.round===String(fact.round)&&ev.details?.targetId===fact.targetPlayerIds[0])) ||
      containsDefeatEffect([...producer.effects, ...producer.creates]) ||
      isAcceptedOpponentManaOverflowDefeatAbility(producer) || isAcceptedDefeatAllEngagedOpponentsAbility(producer) ||
      (fact.abilityId===ALICE_SACRIFICE&&fact.sourceDefinitionId===ALICE_ASCENSION&&
        source?.instanceId==='master-ascension:'+fact.controllerId+':'+ALICE_ASCENSION && source.definitionId===ALICE_ASCENSION &&
        source.ownerPlayerId===fact.controllerId && !!source.generatedBy && isAliceSecondaryAbility(producer,ALICE_ASCENSION)) ||
      (fact.abilityId===BEAST_SHARK&&source?.definitionId===fact.sourceDefinitionId&&source.ownerPlayerId===fact.controllerId&&
        isBeastPoolCard(state,source)&&validBeastEnvelope(fact.sourceDefinitionId,producer)&&fact.targetPlayerIds.length===1&&
        runtime?.events.some(ev=>ev.type==='chaos_shark_defeat'&&ev.sourceCardId===fact.sourceCardId&&
          ev.playerId===fact.controllerId&&ev.battlefieldId===fact.battlefieldId&&ev.abilityId===fact.abilityId&&
          ev.details?.round===String(fact.round)&&ev.details?.targetId===fact.targetPlayerIds[0])) ||
      (((fact.sourceDefinitionId === 'master.bazett.skill.s2' && source?.definitionId === fact.sourceDefinitionId &&
        source.ownerPlayerId === fact.controllerId && isLogicalDayCounterAbility(producer)) ||
        (fact.abilityId === ARJUNA_PROPHECY_ABILITY && fact.sourceDefinitionId === ARJUNA_S2 &&
          fact.targetPlayerIds[0] !== fact.controllerId)) &&
        fact.targetPlayerIds.length === 1 && runtime?.events.some(ev =>
          (fact.abilityId === ARJUNA_PROPHECY_ABILITY ? ev.type === ARJUNA_PROPHECY_DEFEAT_EVENT : ev.type === 'bazett_counter_consumed') &&
          ev.sourceCardId === fact.sourceCardId && ev.playerId === fact.controllerId && ev.abilityId === fact.abilityId &&
          ev.battlefieldId === fact.battlefieldId && ev.details?.round === String(fact.round) &&
          ev.details.targetId === fact.targetPlayerIds[0] &&
          (!arjunaProphecyDefeat || isHistoricalArjunaSource(state,fact.sourceCardId,ARJUNA_S2,fact.controllerId,fact.round,runtime.events.indexOf(ev))) && runtime.attackPlayFacts?.some(play =>
            play.instanceId === ev.details?.usedCardId && play.playerId === ev.details?.targetId && play.round === fact.round && isFaceUpActualAttackPlayFact(play)))) ||
      (fact.abilityId===INDIA_MILK_ABILITY&&source?.definitionId===fact.sourceDefinitionId&&source.ownerPlayerId===fact.controllerId&&
        currentIndiaCycle(state)?.controllerId===fact.controllerId&&isIndiaEventMarker(producer,fact.sourceDefinitionId)&&
        runtime?.events.some(ev=>ev.type==='india_milk_defeat'&&ev.sourceCardId===fact.sourceCardId&&ev.playerId===fact.controllerId&&
          ev.battlefieldId===fact.battlefieldId&&ev.details?.round===String(fact.round)&&
          indiaEventDefinition(ev.details?.eventCardId??'')?.kind==='milk'&&ev.details?.targetIds===fact.targetPlayerIds.join('|'))) ||
      (source?.definitionId==='master.sion.skill.s17' && fact.sourceDefinitionId===source.definitionId &&
        source.ownerPlayerId===fact.controllerId && fact.abilityId==='sion.s17.aether' &&
        producer.effects[0]?.type==='sion_aether_resolution' && fact.targetPlayerIds.length>0 &&
        !fact.targetPlayerIds.includes(fact.controllerId) && runtime?.events.some(ev=>
          ev.type==='sion_aether_defeat_resolved' && ev.sourceCardId===fact.sourceCardId &&
          ev.playerId===fact.controllerId && ev.abilityId===fact.abilityId && ev.battlefieldId===fact.battlefieldId &&
          ev.details?.round===String(fact.round) && ev.details.targetIds===JSON.stringify(fact.targetPlayerIds))) ||
      (fact.abilityId===ECHO_HUNT && !!producer.effects[0] && isPowerEchoAbility(fact.sourceDefinitionId,producer,producer.effects[0]!) &&
        fact.targetPlayerIds.length===1 && runtime?.events.some(ev=>ev.type===ECHO_HUNT_SETTLED &&
          ev.sourceCardId===fact.sourceCardId && ev.playerId===fact.controllerId && ev.battlefieldId===fact.battlefieldId &&
          ev.details?.round===String(fact.round) && ev.details.targetId===fact.targetPlayerIds[0])) ||
      (fact.abilityId === ARJUNA_JUDGMENT_ABILITY && fact.sourceDefinitionId === ARJUNA_S3 &&
        fact.targetPlayerIds.length > 0 &&
        !fact.targetPlayerIds.includes(fact.controllerId) &&
        runtime?.events.some(ev => ev.type === ARJUNA_JUDGMENT_DEFEAT_EVENT &&
          isHistoricalArjunaSource(state,fact.sourceCardId,ARJUNA_S3,fact.controllerId,fact.round,runtime.events.indexOf(ev)) &&
          ev.sourceCardId === fact.sourceCardId && ev.playerId === fact.controllerId &&
          ev.abilityId === fact.abilityId && ev.battlefieldId === fact.battlefieldId &&
          ev.details?.round === String(fact.round) &&
          ev.details.targetIds === JSON.stringify(fact.targetPlayerIds))));
  });
}
