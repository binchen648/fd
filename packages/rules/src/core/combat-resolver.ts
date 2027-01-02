import {kadocQuickPowerSource} from '../ability/kadoc-native';
import type { BattleVerdict, PublicImpactSource } from '../schema/game';
import { publicImpact } from '../projection/public-impact';
import { qualifiesAsBattleAttack } from '../ability/battle-attack-eligibility';
import { hasAshwatthamaAngerDouble } from '../ability/ashwatthama-abilities';
import {artoiraRevisedClimaxSource} from '../ability/interpreter';
import { tokiomiBurnPower } from '../ability/interpreter';
import { TOKIOMI_BURN_KEY } from '../ability/tokiomi-burn-contracts';
import {shikiAnemiaSource} from '../ability/shiki-nanaya-native';
import { situationBenefitsSuppressed } from '../ability/situation-benefit-suppression';
import {rewardBlockSources} from '../ability/uolga-gravity-np';
import { blankEarthIsCurrent, eventAffectsPlayer } from '../ability/alien-blank-earth';
import { DIVINE_OCEAN, oceanGrantedPower } from '../ability/event-divine-ocean';
import { mountainHardDefeat } from '../ability/event-interstellar-mountain-range';
import { HUMAN_WISDOM, humanWisdomConditions, humanWisdomLabels } from '../ability/event-unified-human-wisdom';
import { PROPER_HUMAN_HISTORY, properHumanHistoryTotalPower } from '../ability/event-proper-human-history';
import { FAIRY_ROUND_TABLE, fairyRoundTableTotalPower } from '../ability/event-fairy-round-table';
import { CREATION_DESTRUCTION, creationDestructionAttackBonus } from '../ability/event-creation-destruction';
import { ETERNAL_ICE_FLAME, eternalIceFlameAttackBonus } from '../ability/event-eternal-ice-flame';
import { ALIEN_GOD_MASTER, registeredAlienGod } from '../ability/olga-olive-branch';
import { appendDoNativeLog, pushDoNativeLog } from '../do-incremental-capture';
import { cloneDoExecutionState, doHasProcessedEvent, appendProcessedKey } from '../do-incremental-capture';
import { shinjiGrailPower } from '../ability/shinji-grail-core';
import { modifierSubtotals } from '../projection/battle-power-subtotals';
import { situationById } from './match-situations';
import { publicEventSource, type PublicEventSource } from '../projection/public-event-source';
import type { BattlePowerBreakdownProjection, PendingPreBattleDefeat, CardPowerStep } from '../ability/types';
import { tigerCount, workshopActive } from '../ability/taiga-stamps';
import { roundSkillProfileSuppressed } from '../ability/round-skill-profile-capability';
import { danHonorSuppresses } from '../ability/movement-competition-suppression';
import {groupedBattlefieldMembers,groupLocation,groupedAt} from '../ability/moon-merge';
import {moonEventEffectLocation} from '../ability/moon-event-locality';
import { alteraProtectsAttack, civilizationRuin } from '../ability/altera-tear';
import { BATTLE_LOSS_WAIVER_TRIGGER, BATTLE_LOSS_WAIVER_RECEIPT, battleLossWaiverEventId, isBattleLossWaiverAbility } from '../ability/battle-loss-waiver';
import { effectiveEventPlacementVp } from '../ability/event-challenge';
import { collectBattleEventRewardFacts } from '../ability/event-printed-reward';
import { requestsEffectiveEventPool } from '../ability/event-pool-loss-obligation';
import { LAST_LAUGH, POOL_BAR, SUMMER_ENMATEI, ORIGINAL_SERVANT_FACE_POWER, isActiveExactEvent, OCEAN_POWER_MARKER, VAST_OCEAN, oceanRankPower, oceanSoleWinnerAward, isOceanRankRewardValue, type OceanRankRewardFact, sleepEventAwards, SLEEP_EVENT_AWARD } from '../ability/event-reward-routing';
import { oceanSoleWinnerVpComponentAmount, effectiveBattleEventPoolVp, eventPoolComponentAmount, lastLaughTextVpComponentAmount } from '../ability/event-reward-component-bonus';
import { witchRankPower, WITCH_RANK_POWER } from '../ability/event-witch-rank';
import { neutralEventPowerAdds, neutralEventOmitsTerrainPower, neutralEventUnoccupiedTerrainTotalPower, neutralEventAttackBaseRules, neutralEventNoActiveBasicPower, neutralEventVpLeaderGapPower } from '../ability/event-rule';
import { isNativeEventPowerMirror } from '../ability/witch-paid-event-power';
import { originalServantSkillFacePower, announceEventPlacementReveal, enterAlteraOrbitalStrike, captureChosenAttackPower, settleHalfPowerDefeats, settleRyougiVoidAtBattlePower } from '../ability/interpreter';
import { BATTLE_CO_VICTORY_RULE, isPaidBattleCoVictory } from '../ability/battle-co-victory';
import { protectedOpposingBattlefieldEvent } from '../ability/opponent-card-zone-protection';
import { ishtarClaims, ishtarClaimSource, ISHTAR_NP, ISHTAR_CLAIM, ishtarMarker } from '../ability/ishtar-claim';
import { capturePowerEchoes, isSuppressedSealPowerContribution } from '../ability/interpreter';
import { effectiveCardDefinition } from '../ability/temporary-attacks';
import { isUninitializedCardValue } from '../ability/interpreter';
import { activeDefeatSources, GRIEF_CARD, returnSilenceSeatKey, commitDelayedDefeatFact, effectDefeatedPlayerIds, immuneToEffectDefeat } from '../ability/effect-defeat';
import { matchesCarmillaPresenceAttackPayment, matchesFrozenPresencePower } from '../ability/carmilla-native-bloodbath';
import starterPack from "../data/cards/starter-pack.json";
import type {
  BattleModifierBreakdown,
  BattleModifierPayload,
  BattleParticipantBreakdown,
  ExternalSkillEffect,
  GameState,
  VpAdjustment,
} from "../schema/game";
import type { CombatModifierRule } from "../schema/effect";
import type { LocationDefinition } from "../schema/location";
import type { VisibilityState } from "../schema/visibility";
import type { ResolverResult } from "./resolver-contracts";
import { getLocationById } from "./map-engine";
import { isPresenceConcealmentDeclaration } from '../ability/presence-concealment-declaration';
import { kariyaNemesisPowerSources } from '../ability/kariya-abilities';
import {tohnoRegretEffective} from '../ability/shiki-tohno-native';
import {TOHNO_ASCENSION} from '../ability/shiki-tohno-contract';
import { ryuunosukeBlasphemerBattleEffects, settleRyuunosukeBlasphemerBattle, offerDirectCarmillaBloodbath, settleDeclaredPresenceConcealment, blocksOpponentPowerReduction, withoutInvalidPendingMysticEyes, calculateCardPower, cardManaCost, classifyCardPlay, cardTextSuppressionSource, liveOngoing, subjectPlayerIds, hasActiveRuleModifier, matchingActiveRuleModifiers, processAbilityEvent, isProtectedFromOpponentEffects, protectedFromOngoingSkillUse, okitaWeaknessHandIds, revealOkitaBattleWeakness, discardRevealedOkitaBattleWeakness } from '../ability/interpreter';
import { isScoredEventCountVpAbility, isAcceptedRoundActiveAttackPaidCostCombatPowerAbility, isAcceptedStaticCombatRewardDistributionAbility } from '../ability/loader';
import { roundTotalPowerAdjustment } from '../ability/outer-god-life';
import { mapCombatModifierRulesByColorToken, mapReplaceableAttribute, sameColorTokenAttribute } from '../ability/color-token';
import { getMoriartyAmplifyForSkill, isEffectiveMoriartyAmplifiedSkill } from '../ability/moriarty-abilities';
import { getEffectiveCardAttributes } from '../ability/card-instance-state';
import { isClimaxRound, logicalDayForPlayer } from './rule-overrides';
import { alicePhantom, presentInExactField } from '../ability/alice-play-and-loss';
import {currentIndiaCycle,currentEraValue,indiaEventDefinition,indiaOpponentImmune,indiaAttribute} from '../ability/peperoncino-era-cycle';
import { assignedTerrainSlotIndex, terrainContributionAt } from './terrain-advantage';
import { phantomTerrainIndex } from '../ability/terrain-state';
import { isStatusActive } from '../ability/status';
import { isOwnedNativeSkillSlot } from '../ability/owner-self-mechanics';
import { BRADAMANTE_SHIELD_CARD, isBradamanteShieldEnvironment, bradamanteShieldCommitKey } from '../ability/loader';
import { node, nodes } from '../ability/authoring-value-readers';

export interface CombatParticipantInput {
  playerId: string;
  totalPower: number;
  attackTags?: string[];
  /** Physical grouping for per-attack event and situation modifiers. */
  attackCards?: Array<{ instanceId: string; tags: string[]; power?: number }>;
  /** Positive corrections from the final single-card gate, itemized separately from action base. */
  cardFloorAdjustments?: number[];
  externalSkillEffects?: ExternalSkillEffect[];
  terrainSlotIndex?: number;
  /** Physical origin of an ordinary participant in a merged battlefield. */
  physicalTerrainField?: CombatResolutionInput['battlefieldId'];
  /** Physical terrain of the retained Alice token in this one battle, not another participant. */
  aliceTerrainField?: CombatResolutionInput['battlefieldId'];
}

export interface CombatResolutionInput {
  battlefieldId: "miyama_town" | "shinto" | "magic_workshop" | "recon" | "moon_holy_grail";
  revealHiddenEvents?: boolean;
  participants?: CombatParticipantInput[];
  /** Internal suspended pre-scoring collection used only by an armed cross-field effect. */
  preparePowerFor?: (powers:Readonly<Record<string,number>>) => void;
}

function effectivePhysicalBattleEventPool(state:GameState,battlefieldId:CombatResolutionInput["battlefieldId"]):number {
  return state.eventPlacements
    .filter((placement) => groupedAt(state,placement.locationId,battlefieldId))
    .reduce((sum, placement) => sum+effectiveBattleEventPoolVp(state,placement),0);
}
function getBattleVpReward(eventVp:number,battlefieldId:CombatResolutionInput["battlefieldId"],
  location:LocationDefinition|undefined):number {
  if(eventVp)return eventVp;
  return location?.vpRewardRules?.battle ?? (battlefieldId === "moon_holy_grail" ? 2 : 1);
}

function createModifierBreakdown(
  source: BattleModifierBreakdown["source"],
  rule: CombatModifierRule,
): BattleModifierBreakdown {
  const payload: BattleModifierPayload = {
    kind: "modifier",
    sourceType: source,
    sourceId: rule.sourceId,
    targetTag: rule.targetTag,
  };

  return {
    source,
    label: `${rule.sourceId}.${rule.targetTag}`,
    value: rule.value,
    payload,
  };
}

function createTerrainBreakdown(
  battlefieldId: CombatResolutionInput["battlefieldId"],
  terrainSlotIndex: number,
  value: number,
): BattleModifierBreakdown {
  return {
    source: "location",
    label: `${battlefieldId}.terrain_${terrainSlotIndex + 1}`,
    value,
    payload: {
      kind: "modifier",
      sourceType: "location",
      sourceId: `${battlefieldId}.terrain.${terrainSlotIndex + 1}`,
      targetTag: "terrain",
    },
  };
}

/** Internal per-attack identity; do not persist it on public battle breakdowns. */
type AttackBoundBreakdown = BattleModifierBreakdown & { attackInstanceId?: string; eventDisclosure?: PublicEventSource | false };

function getRuleBreakdowns(
  source: BattleModifierBreakdown["source"],
  rules: CombatModifierRule[] | undefined,
  participant: CombatParticipantInput,
  shielded?: ReadonlySet<string>,
): AttackBoundBreakdown[] {
  if (!rules?.length) return [];
  const physicalCards = participant.attackCards;
  const attackTags = physicalCards
    ? physicalCards.flatMap(card => [...new Set(card.tags)])
    : (participant.attackTags ?? []);
  const matches = (tags: string[], rule: CombatModifierRule): boolean => {
    const hasAttribute = tags.some(tag => sameColorTokenAttribute(tag, rule.targetTag));
    return rule.condition === 'lacks_attribute' ? !hasAttribute : hasAttribute;
  };
  return rules.flatMap(rule => {
    if (rule.condition === 'has_repeated_attribute') {
      // Situation total bonuses require a common attribute across every attack.
      // Keep event rules' existing repeated-attribute semantics unchanged.
      const matchesCondition = source === 'situation' && rule.targetTag === 'same_attribute'
        ? !!physicalCards?.length && physicalCards[0]!.tags.some(tag =>
            physicalCards.every(card => card.tags.some(other =>
              (other === '迅捷' ? '敏捷' : other) === (tag === '迅捷' ? '敏捷' : tag))))
        : attackTags.some((tag, index) => attackTags.indexOf(tag) !== index);
      return matchesCondition ? [createModifierBreakdown(source, rule)] : [];
    }
    if (physicalCards && (source === 'event' || source === 'situation')) {
      return physicalCards.filter(card => matches(card.tags, rule)).map(card => {
        const breakdown = createModifierBreakdown(source, rule);
        return shielded?.has(card.instanceId) ? {...breakdown,attackInstanceId:card.instanceId} : breakdown;
      });
    }
    return attackTags.length && matches(attackTags, rule) ? [createModifierBreakdown(source, rule)] : [];
  });
}

function getSituationBreakdowns(
  state: GameState,
  participant: CombatParticipantInput,
  shielded?: ReadonlySet<string>,
  battlefieldId?: CombatResolutionInput["battlefieldId"],
  includeTotalModifiers = true,
): AttackBoundBreakdown[] {
  const mode = modeState(state);
  const locations = mode.situationPowerLocations;
  const locationId = state.players.find(player => player.id === participant.playerId)?.locationId;
  const rawRules = state.currentSituationModifiers?.filter(rule => {
    const total = rule.condition === 'has_repeated_attribute' && rule.targetTag === 'same_attribute';
    if (total && !includeTotalModifiers) return false;
    // Bind native-deck location metadata to its source; generic resolver replacements
    // must not inherit an earlier Session situation's restrictions.
    return rule.sourceId !== mode.situationPowerSourceId || !Array.isArray(locations) ||
      locations.includes(participant.physicalTerrainField ?? (total ? locationId : battlefieldId));
  });
  const rules = mapCombatModifierRulesByColorToken(rawRules, state.currentSituationColorToken);
  const cityLocations: readonly string[] = ['miyama_town', 'shinto'];
  const rawExtraRules = state.extraSituationModifiers?.filter(rule => {
    const total = rule.condition === 'has_repeated_attribute' && rule.targetTag === 'same_attribute';
    if (total && !includeTotalModifiers) return false;
    const loc = participant.physicalTerrainField ?? (total ? locationId : battlefieldId);
    return !loc || cityLocations.includes(loc);
  });
  const extraRulesBySource = new Map<string, CombatModifierRule[]>();
  for (const rule of rawExtraRules ?? []) {
    const list = extraRulesBySource.get(rule.sourceId) ?? [];
    list.push(rule);
    extraRulesBySource.set(rule.sourceId, list);
  }
  const extraRules: CombatModifierRule[] = [];
  for (const [sourceId, group] of extraRulesBySource) {
    extraRules.push(...(mapCombatModifierRulesByColorToken(group, state.extraSituationColorTokens?.[sourceId]) ?? []));
  }
  const combined = [...(rules ?? []), ...extraRules];
  return getRuleBreakdowns("situation", combined, participant, shielded);
}

function getEventBreakdowns(
  state: GameState,
  battlefieldId: CombatResolutionInput["battlefieldId"],
  participant: CombatParticipantInput,
  shielded?: ReadonlySet<string>,
  includeTotalModifiers = true,
  oceanRankFacts?:OceanRankRewardFact[],
): AttackBoundBreakdown[] {
  const placements = state.eventPlacements.filter((placement) => {
    const eff = moonEventEffectLocation(state, placement.locationId);
    return groupedAt(state, eff, battlefieldId);
  });

  const modifiers: AttackBoundBreakdown[] = includeTotalModifiers ? oceanGrantedPower(state,participant.playerId).map(grant=>({
    source:'event',label:DIVINE_OCEAN.name,value:grant.value,
    payload:{kind:'modifier',sourceType:'event',sourceId:DIVINE_OCEAN.id,targetTag:'total_power'},
    eventDisclosure:{definitionId:DIVINE_OCEAN.id,name:DIVINE_OCEAN.name,placementLocationId:grant.locationId,
      battlefieldId:groupLocation(state,grant.locationId)},
  })) : [];
  for (const placement of placements) {
    if (!eventAffectsPlayer(state, placement, participant.playerId)) continue;
    // Disclosure belongs to the physical placement that produced the modifier, never to a global definition ID.
    const append=(...rows:AttackBoundBreakdown[])=>{
      if (includeTotalModifiers && rows.length) {
        const source=publicEventSource(state,placement);
        if(source?.name) for(const row of rows) row.origin={name:source.name};
      }
      if (!includeTotalModifiers && rows.length) {
        const disclosure = publicEventSource(state, placement) ?? false;
        for (const row of rows) row.eventDisclosure=disclosure;
      }
      modifiers.push(...rows);
    };
    const nativeLostbeltAttack = placement.eventCardId === ETERNAL_ICE_FLAME.id || placement.eventCardId === CREATION_DESTRUCTION.id;
    const india=indiaEventDefinition(placement.eventCardId);
    const cycle=currentIndiaCycle(state), suit=india&&indiaAttribute(india.kind), x=cycle&&currentEraValue(cycle);
    if(india){
      const effectiveSuit = suit ? mapReplaceableAttribute(suit, placement.colorTokenAttribute) : undefined;
      if(effectiveSuit && x!==undefined && placement.visibility.scope==='public' && !indiaOpponentImmune(state,participant.playerId)){
        const attackCards=participant.attackCards?.filter(card=>state.abilityRuntime?.attackPlayFacts?.some(f=>
          f.instanceId===card.instanceId&&f.playerId===participant.playerId&&f.round===state.round.roundNumber&&f.regularHand===true&&!f.faceDown))??[];
        append(...getRuleBreakdowns('event',[{sourceId:placement.eventCardId,targetTag:effectiveSuit,value:x,condition:'has_attribute'}],
          {...participant,attackCards},shielded));
      }
      continue;
    }
    const ruin=civilizationRuin(placement.eventCardId);
    if (ruin && placement.visibility.scope==='public') {
      const effectiveRuinAttr = mapReplaceableAttribute(ruin.attribute, placement.colorTokenAttribute);
      const attackCards=participant.attackCards?.filter(c=>{
        const physical=state.cards.find(p=>p.instanceId===c.instanceId);
        const printed=physical && state.abilityRuntime?.pack.cards[physical.definitionId]?.cardFace.basePower;
        return typeof printed==='number' && printed>=5;
      }) ?? [];
      append(...getRuleBreakdowns('event',[{sourceId:placement.eventCardId,targetTag:effectiveRuinAttr,
        value:4,condition:'has_attribute'}],{...participant,attackCards},shielded));
    } else {
      if (!nativeLostbeltAttack && !isNativeEventPowerMirror(state, placement)) {
        append(...getRuleBreakdowns("event", mapCombatModifierRulesByColorToken(placement.battleModifiers, placement.colorTokenAttribute), participant, shielded));
      }
      if (includeTotalModifiers && placement.visibility.scope === 'public') {
        const rows = neutralEventUnoccupiedTerrainTotalPower(state,placement);
        const noBasic = neutralEventNoActiveBasicPower(state,placement);
        const vpGap = neutralEventVpLeaderGapPower(state,placement,participant.playerId);
        if (placement.eventCardId === FAIRY_ROUND_TABLE.id) {
          const amount = fairyRoundTableTotalPower(state, participant.playerId);
          if (amount) vpGap.push({modifierId:FAIRY_ROUND_TABLE.id,amount});
        }
        if (placement.eventCardId === PROPER_HUMAN_HISTORY.id) {
          const amount = properHumanHistoryTotalPower(state, participant.playerId);
          if (amount) vpGap.push({modifierId:PROPER_HUMAN_HISTORY.id,amount});
        }
        if (placement.eventCardId === HUMAN_WISDOM.id && participant.attackCards?.length) {
          const playerId=participant.playerId;
          const runtime=state.abilityRuntime;
          const livePlayedIds=new Set(runtime?.attackPlayFacts?.filter(fact=>
            fact.playerId===playerId && fact.round===state.round.roundNumber).map(fact=>fact.instanceId));
          const attacks=[...new Set(participant.attackCards.map(attack=>attack.instanceId))].flatMap(id=>{
            if (!livePlayedIds.has(id)) return [];
            const card=state.cards.find(candidate=>candidate.instanceId===id && candidate.controllerPlayerId===playerId &&
              candidate.zone==='attack_area' && candidate.visibility.scope==='public');
            const physical=runtime?.cardState[id];
            if (!card || !physical?.active || physical.faceDown) return [];
            const attributes=getEffectiveCardAttributes(state,id,battlefieldId);
            const environment=cardBattleEnvironment(state,battlefieldId,playerId,id,attributes);
            const trace:CardPowerStep[]=[];
            const {value:power}=calculateCardPower(state,id,environment,battlefieldId,[],trace);
            return [{instanceId:id,definitionId:physical.basicAttackConversion?effectiveCardDefinition(state,id)?.id??card.definitionId:card.definitionId,attributes,power,raisedByEnvironment:trace.some(step=>
              (step.stage==='situation'||step.stage==='event') && step.after>step.before)}];
          });
          const alien=state.players.find(p=>p.id===playerId)?.masterCardId===ALIEN_GOD_MASTER && registeredAlienGod(state);
          const amount=alien ? HUMAN_WISDOM.specialAmountPerCondition : HUMAN_WISDOM.amountPerCondition;
          for (const condition of humanWisdomConditions(attacks)) vpGap.push({modifierId:humanWisdomLabels[condition],amount});
        }
        const ocean=oceanRankPower(state,placement,participant.playerId);
        if(ocean)vpGap.push({modifierId:OCEAN_POWER_MARKER,amount:ocean});
        const witch = witchRankPower(state, placement, participant.playerId);
        if (witch) vpGap.push({modifierId:WITCH_RANK_POWER, amount:witch});
        if(isActiveExactEvent(state,placement,POOL_BAR)||isActiveExactEvent(state,placement,SUMMER_ENMATEI)){
          const skillPower=originalServantSkillFacePower(state,participant.playerId,placement.eventCardId===SUMMER_ENMATEI);
          if(skillPower)vpGap.push({modifierId:placement.eventCardId+'.'+ORIGINAL_SERVANT_FACE_POWER,amount:skillPower});
        }
        if (rows.length || noBasic.length || vpGap.length) {
          const player = state.players.find(p=>p.id===participant.playerId && p.status==='active');
          const disabled = modeState(state).closedLocations;
          const closed = Array.isArray(disabled) ? disabled : [];
          const source = moonEventEffectLocation(state,placement.locationId);
          const fields = state.map.locations.filter(location=>groupedAt(state,location.id,battlefieldId) &&
            !closed.includes(location.id) && player && presentInExactField(state,player.id,player.locationId,location.id));
          if (!closed.includes(source) && fields.length) {
            const hasBasic = noBasic.length>0 && state.cards.some(card=>
              card.controllerPlayerId===participant.playerId && card.zone==='attack_area' &&
              card.visibility.scope==='public' && state.abilityRuntime?.cardState[card.instanceId]?.active &&
              !state.abilityRuntime.cardState[card.instanceId]?.faceDown &&
              effectiveCardDefinition(state,card.instanceId)?.cardType==='basic_attack');
            const hasTerrain = rows.length>0 && fields.some(location=>
              assignedTerrainSlotIndex(state,location.id,participant.playerId)!==undefined ||
              phantomTerrainIndex(state,participant.playerId,location.id)!==undefined);
            for (const {modifierId,amount} of [...(hasTerrain?[]:rows),...(hasBasic?[]:noBasic),...vpGap]) {
              append({
                source:'event',label:modifierId,value:amount,
                payload:{kind:'modifier',sourceType:'event',sourceId:placement.eventCardId,targetTag:'total_power'},
              });
              // Evidence belongs to the same physical event and rank snapshot as
              // this real appended total-power row. Never store it in the row.
              if(oceanRankFacts&&modifierId===OCEAN_POWER_MARKER&&placement.eventCardId===VAST_OCEAN&&
                placement.ruleInstanceId&&isOceanRankRewardValue(amount)){
                const reward=oceanSoleWinnerVpComponentAmount(state,placement,amount);
                oceanRankFacts.push({playerId:participant.playerId,placementRuleInstanceId:placement.ruleInstanceId,
                  rankValue:amount,bonus:reward===amount+1?1:0});
              }
            }
          }
        }
      }
      if (participant.attackCards?.length) {
        const disabled = modeState(state).closedLocations; const closed = Array.isArray(disabled) ? disabled : [];
        const controller = state.players.find(p => p.id === participant.playerId && p.status === 'active');
        if (!controller || closed?.includes(battlefieldId) || closed?.includes(placement.locationId) ||
            !state.map.locations.some(location => groupedAt(state, location.id, battlefieldId) &&
              presentInExactField(state, controller.id, controller.locationId, location.id))) continue;
        const live = [...new Map(participant.attackCards.map(attack => [attack.instanceId,attack])).values()].filter(attack => {
          const physical = state.cards.find(c => c.instanceId === attack.instanceId);
          const cs = state.abilityRuntime?.cardState[attack.instanceId];
          return physical?.controllerPlayerId === controller.id && physical.zone === 'attack_area' &&
            physical.visibility.scope === 'public' && cs?.active && !cs.faceDown &&
            (classifyCardPlay(effectiveCardDefinition(state,attack.instanceId)).playKind === 'attack' || isEffectiveMoriartyAmplifiedSkill(state, attack.instanceId));
        });
        if (nativeLostbeltAttack) {
          if (placement.visibility.scope === 'public') for (const attack of live) {
            const tags=getEffectiveCardAttributes(state,attack.instanceId,battlefieldId);
            const value=placement.eventCardId===ETERNAL_ICE_FLAME.id ? eternalIceFlameAttackBonus(state,controller.id,tags,placement) :
              creationDestructionAttackBonus(state,controller.id,attack.instanceId,tags,placement);
            if (value) append({source:'event',label:placement.eventCardId,value,
              payload:{kind:'modifier',sourceType:'event',sourceId:placement.eventCardId,targetTag:'attack_card'},
              ...(shielded?.has(attack.instanceId) ? {attackInstanceId:attack.instanceId} : {})});
          }
          continue;
        }
        for (const {modifierId, amount, instanceId} of neutralEventPowerAdds(state,placement,controller.id,live,includeTotalModifiers,id=>cardManaCost(state,id))) {
          const sourceId = placement.eventCardId;
          append({ source:'event',label:modifierId.startsWith(sourceId+'.') ? modifierId : sourceId+'.'+modifierId,
            value:amount,payload:{kind:'modifier',sourceType:'event',sourceId,targetTag:instanceId?'attack_card':'total_power'},
            ...(instanceId && shielded?.has(instanceId) ? {attackInstanceId:instanceId} : {}) });
        }
      }
    }
  }

  return modifiers;
}

function getLocationBreakdowns(
  state: GameState,
  battlefieldId: CombatResolutionInput["battlefieldId"],
  participant: CombatParticipantInput,
): BattleModifierBreakdown[] {
  const location = getLocationById(state.map, state.locationConfig, battlefieldId);

  if (!location) {
    return [];
  }

  return getRuleBreakdowns("location", location.battleModifiers, participant);
}

function getExternalSkillBreakdowns(
  participant: CombatParticipantInput,
): BattleModifierBreakdown[] {
  if (!participant.attackTags?.length || !participant.externalSkillEffects?.length) {
    return [];
  }

  return participant.externalSkillEffects.flatMap((effect) =>
    (effect.combatModifiers ?? [])
      .filter((rule) => participant.attackTags?.includes(rule.targetTag))
      .map((rule) => createModifierBreakdown("skill", rule)),
  );
}

function getTerrainBreakdowns(
  state: GameState,
  battlefieldId: CombatResolutionInput["battlefieldId"],
  participant: CombatParticipantInput,
  trace: Pick<BattleParticipantBreakdown,"terrainOmittedBy">,
): BattleModifierBreakdown[] {
  const disabled = modeState(state).closedLocations;
  const closed = Array.isArray(disabled) ? disabled : [];
  const player = state.players.find(entry => entry.id === participant.playerId && entry.status === 'active');
  const omission = player && !closed.includes(battlefieldId) &&
      state.map.locations.some(location => groupedAt(state,location.id,battlefieldId) &&
        presentInExactField(state,player.id,player.locationId,location.id)) &&
      state.eventPlacements.find(placement => !closed.includes(placement.locationId) &&
        groupedAt(state,moonEventEffectLocation(state,placement.locationId),battlefieldId) &&
        eventAffectsPlayer(state,placement,participant.playerId) && neutralEventOmitsTerrainPower(state,placement));
  if (omission) {
    const event=publicEventSource(state,omission);
    if(event?.name) trace.terrainOmittedBy={name:event.name};
    return [];
  }
  const terrainField = participant.aliceTerrainField ?? participant.physicalTerrainField ?? battlefieldId;
  // A grouped Alice candidate uses one physical token but still receives the native
  // shared terrain authority. The final grouped participant selection counts it once.
  const contribution = terrainContributionAt(state, terrainField, participant.playerId, participant.terrainSlotIndex ?? -1, !!participant.aliceTerrainField, true);
  if (!contribution) return [];
  if (contribution.slotIndex === -1) {
    const sourceId = terrainField + '.base_terrain_bonus';
    return [{ source: 'location', label: sourceId, value: contribution.value,
      payload: { kind: 'modifier', sourceType: 'location', sourceId, targetTag: 'terrain' } }];
  }
  return [createTerrainBreakdown(terrainField, contribution.slotIndex, contribution.value)];
}

function modeState(state: GameState): Record<string, unknown> {
  return (state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {};
}

function cannotWinBattleThisRound(state: GameState, playerId: string): boolean {
  return isStatusActive(state, 'maiya_cannot_win_battle_this_round', playerId);
}

/**
 * A3：战斗结算结果（战败）不可被任何卡牌豁免；Luck 免疫的是被赋予【败北】状态，
 * 此读点只保护被赋予的败北事实（战前/气息遮断等），不改变正常输赢和军绩。
 */
// Keep the original pending fact (including its real source field) only until
// both affected presences have settled. Never manufacture a second activation.
function consumePreBattleDefeats(s: GameState, field: CombatResolutionInput['battlefieldId']): void {
  const r = s.abilityRuntime;
  if (!r?.pendingPreBattleDefeats?.length) return;
  const completed = new Set(s.battleResults.map(b => b.battlefieldId));
  completed.add(field);
  r.pendingPreBattleDefeats = r.pendingPreBattleDefeats.filter(e => {
    if (e.round !== s.round.roundNumber || !completed.has(e.battlefieldId as CombatResolutionInput['battlefieldId'])) return true;
    return e.targetPlayerIds.some(id => {
      const p = s.players.find(x => x.id === id), ph = alicePhantom(s,id);
      if (!p?.locationId || !ph) return false;
      const fields = [groupLocation(s,p.locationId), groupLocation(s,ph.location)];
      return fields.some(f => f === e.battlefieldId) && fields.some(f => !completed.has(f) &&
        (s.map.locations.find(loc => loc.id === f)?.tags.includes('battlefield') || workshopActive(s,f)));
    });
  });
}

function assignPreBattleDefeats(s:GameState, entries:PendingPreBattleDefeat[], participants:Set<string>):void {
  for(const e of entries){
    const issued=commitDelayedDefeatFact(s,e,applicablePreBattleDefeatTargets(s,e).filter(id=>participants.has(id)));
    if (issued) for (const id of issued.assignedTargetIds) offerDirectCarmillaBloodbath(s,id,issued.ordinal);
  }
}
function applicablePreBattleDefeatTargets(s: GameState, entry: PendingPreBattleDefeat): string[] {
  // Only physical player abilities carry opponent-ability immunity. Keep the
  // recorded controller (not current card control, or the event's revealer).
  const source = s.cards.find(card => card.instanceId === entry.sourceCardId);
  if (!source || s.eventPlacements.some(placement => placement.ruleInstanceId === entry.sourceCardId)) return entry.targetPlayerIds;
  return entry.targetPlayerIds.filter(id =>
    !isProtectedFromOpponentEffects(s, id, entry.controllerId, entry.battlefieldId as CombatResolutionInput['battlefieldId']));
}

function sharedAliceDefeats(s: GameState, field: CombatResolutionInput['battlefieldId']): string[] {
  const runtime = s.abilityRuntime;
  if (!runtime) return [];
  return s.players.flatMap(p => {
    const ph = alicePhantom(s, p.id);
    if (!ph || !p.locationId) return [];
    const fields = [groupLocation(s, p.locationId), groupLocation(s, ph.location)];
    const other = fields.find(id => id !== field);
    if (!other || !fields.includes(field) || immuneToEffectDefeat(s, p.id, other)) return [];
    // The source consumes its own frozen record. A committed prior result
    // can witness concealment, but never infer defeat from ordinary losses.
    const pending = runtime.pendingPresenceConcealmentDefeats?.some(e =>
      e.battlefieldId === other && e.resultId === 'battle-result:' + s.round.roundNumber + ':' + other &&
      e.targetPlayerIds.includes(p.id));
    const settled = s.battleResults.some(b => b.battlefieldId === other &&
      b.presenceConcealmentDefeatedPlayerIds?.includes(p.id));
    const pre = runtime.pendingPreBattleDefeats?.some(e => e.round === s.round.roundNumber &&
      e.battlefieldId === other && applicablePreBattleDefeatTargets(s, e).includes(p.id));
    return pending || settled || pre ? [p.id] : [];
  });
}

function ignoresBattleLossEffects(state: GameState, playerId: string, battlefieldId: CombatResolutionInput["battlefieldId"]): boolean {
  return immuneToEffectDefeat(state, playerId, battlefieldId);
}

/**
 * 远隔操作（`basic.preparation`）：不再按卡 id 判定，改为"该玩家在此战场有一张**激活的**、
 * 且声明了指定规则名的卡"。卡面通过 `ruleModifiers` 声明，resolver 只认规则名。
 */
function committedReturnSilenceSource(s:GameState, field:string) {
  return s.cards.find(c=>c.definitionId===GRIEF_CARD && c.zone==='removed_from_game' &&
    s.players.some(p=>p.id===c.controllerPlayerId && doHasProcessedEvent(s.abilityRuntime?.processedEvents,
      returnSilenceSeatKey(s.round.roundNumber,p.seat,p.id,field,c.instanceId))));
}

/** 卡面声明的胜利战果加成（默认 2，取 `battle.winVpBonus` 的 value）。 */
function declaredWinVpBonus(
  state: GameState,
  playerId: string,
  battlefieldId: CombatResolutionInput["battlefieldId"],
): number | undefined {
  const runtime = state.abilityRuntime;
  if (!runtime || !state.players.some(player => player.id === playerId && player.locationId === battlefieldId)) return;
  const sourceIds = new Set(state.cards.filter(card => card.controllerPlayerId === playerId && card.zone === 'attack_area' &&
    runtime.cardState[card.instanceId]?.active === true && !runtime.cardState[card.instanceId]?.faceDown).map(card => card.instanceId));
  let total: number | undefined;
  // Each independently installed eligible invocation contributes once; ordinary
  // activation remains once per source and all contributions require a live attack.
  for (const modifier of matchingActiveRuleModifiers(state, playerId, 'battle.winVpBonus', 'add',
    { requireActivation: true, sourceIds, uniquePhaseInvocations: true })) {
    const value = Number(modifier.value ?? 2);
    total = (total ?? 0) + (Number.isFinite(value) ? value : 2);
  }
  return total;
}

function isLegacyCombatCard(card: GameState["cards"][number]): boolean {
  if (card.zone !== "field") return false;
  const legacyDefinition = starterPack.servants.find((entry) => entry.id === card.definitionId);
  return legacyDefinition?.type === "servant_attack";
}

function isCombatCardZone(card: GameState["cards"][number]): boolean {
  return card.zone === "attack_area" || isLegacyCombatCard(card);
}


function reverseSituationAndEventIfNeeded(
  state: GameState,
  battlefieldId: CombatResolutionInput["battlefieldId"],
  participant: CombatParticipantInput,
  breakdowns: AttackBoundBreakdown[],
): AttackBoundBreakdown[] {
  const entries = modeState(state).reversedModifierLocations;
  if (!Array.isArray(entries)) return breakdowns;
  const reversals = entries.filter((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const candidate = entry as { locationId?: string; sourceCardId?: string; sourceControllerId?: string };
    if (candidate.sourceCardId) {
      const source = state.cards.find(c => c.instanceId === candidate.sourceCardId);
      const cs = state.abilityRuntime?.cardState[candidate.sourceCardId];
      if (!source || !['field','attack_area'].includes(source.zone) || !cs?.active || cs.faceDown ||
          source.controllerPlayerId !== candidate.sourceControllerId || cs.boardLocationId !== candidate.locationId) return false;
    }
    if (candidate.locationId !== battlefieldId) return false;
    // Only the controller-scoped effect installed by a real activation grants the exemption.
    if (hasActiveRuleModifier(state, participant.playerId, 'netherworld_protection', 'ignore', { requireActivation:true })) return false;
    return true;
  });
  if (!reversals.length) return breakdowns;
  const reversesEvent = reversals.some(entry =>
    !protectedOpposingBattlefieldEvent(state,battlefieldId,(entry as {sourceControllerId?:string}).sourceControllerId));
  return breakdowns.map((breakdown) => {
    if ((breakdown.source !== "event" || !reversesEvent) && breakdown.source !== "situation") return breakdown;
    return {
      ...breakdown,
      value: -breakdown.value,
      label: `${breakdown.label}.reversed`,
    };
  });
}

function bradamanteShieldedAttackIds(state: GameState, battlefieldId: CombatResolutionInput['battlefieldId'],
  participant: CombatParticipantInput): ReadonlySet<string> | undefined {
  const rt = state.abilityRuntime, shield = rt?.pack.cards[BRADAMANTE_SHIELD_CARD];
  if (state.round.activePhase !== 'battle' || !rt || rt.preventEffects || !participant.attackCards?.length ||
      !shield?.abilities.some(a => isBradamanteShieldEnvironment(shield.id,a)) ||
      !getLocationById(state.map,state.locationConfig,battlefieldId)?.tags.includes('battlefield')) return undefined;
  const localPlayers = new Set(state.players.filter(p => p.status === 'active' && p.locationId === battlefieldId).map(p => p.id));
  if (!localPlayers.has(participant.playerId)) return undefined;
  const available = (card: GameState['cards'][number]) =>
    card.zone === 'attack_area' && rt.cardState[card.instanceId]?.active === true && !rt.cardState[card.instanceId]?.faceDown;
  const attributes = new Set<string>();
  for (const source of state.cards) {
    const controller = source.controllerPlayerId;
    if (source.definitionId !== BRADAMANTE_SHIELD_CARD || !(available(source)||isOwnedNativeSkillSlot(state,source)) ||
        rt.abilityUsage[bradamanteShieldCommitKey(source.instanceId,controller)] !== state.round.roundNumber ||
        controller === participant.playerId || !localPlayers.has(controller) ||
        isProtectedFromOpponentEffects(state,participant.playerId,controller)) continue;
    for (const basic of state.cards) {
      if (basic.controllerPlayerId === controller && available(basic) &&
          effectiveCardDefinition(state,basic.instanceId)?.cardType === 'basic_attack') {
        for (const attribute of getEffectiveCardAttributes(state,basic.instanceId,battlefieldId)) attributes.add(attribute);
      }
    }
  }
  if (!attributes.size) return undefined;
  const ids = new Set<string>();
  for (const attack of participant.attackCards) {
    const physical = state.cards.find(c => c.instanceId === attack.instanceId);
    if (physical && physical.controllerPlayerId === participant.playerId && available(physical) &&
        (classifyCardPlay(effectiveCardDefinition(state,physical.instanceId)).playKind === 'attack' || isEffectiveMoriartyAmplifiedSkill(state, physical.instanceId)) &&
        getEffectiveCardAttributes(state,physical.instanceId,battlefieldId).some(attribute => attributes.has(attribute))) ids.add(physical.instanceId);
  }
  return ids.size ? ids : undefined;
}

function environmentPowerBreakdowns(state: GameState, battlefieldId: CombatResolutionInput['battlefieldId'],
  participant: CombatParticipantInput, includeTotalModifiers = true, oceanRankFacts?:OceanRankRewardFact[]): AttackBoundBreakdown[] {
  const shielded = bradamanteShieldedAttackIds(state,battlefieldId,participant);
  const protectedIds = participant.attackCards?.filter(c=>alteraProtectsAttack(state,c.instanceId)).map(c=>c.instanceId) ?? [];
  const tagged = protectedIds.length ? new Set([...(shielded ?? []), ...protectedIds]) : shielded;
  const environmental = reverseSituationAndEventIfNeeded(state,battlefieldId,participant,
    getSituationBreakdowns(state,participant,tagged,battlefieldId,includeTotalModifiers).concat(getEventBreakdowns(state,battlefieldId,participant,tagged,includeTotalModifiers,oceanRankFacts)));
  const suppressed = situationBenefitsSuppressed(state,participant.playerId) ? environmental.filter(row=>row.source!=='situation'||row.value<=0) : environmental;
  // Owner ruling A1 (2026-12-30): Ashwatthama S1 Anger Incarnate doubles positive situation boosts AFTER reversal & suppression.
  const items = hasAshwatthamaAngerDouble(state, participant.playerId)
    ? suppressed.map(row => (row.source === 'situation' && row.value > 0 ? { ...row, value: row.value * 2 } : row))
    : suppressed;
  if (!tagged) return items;
  return items.filter(({value,attackInstanceId}) => !attackInstanceId ||
    !(value > 0 && shielded?.has(attackInstanceId) || value < 0 && protectedIds.includes(attackInstanceId)))
    .map(({attackInstanceId: _internal, ...item}) => item);
}

/** Per-attack environmental rows only. Terrain and aggregate bonuses stay on the participant. */
export function cardBattleEnvironment(state: GameState, battlefieldId: CombatResolutionInput['battlefieldId'],
  playerId: string, instanceId: string, tags = getEffectiveCardAttributes(state,instanceId,battlefieldId)) {
  const physical = {playerId,totalPower:0,attackCards:[{instanceId,tags}]};
  const rows = environmentPowerBreakdowns(state,battlefieldId,physical,false);
  const preventBaseEvent: string[] = [];
  if (neutralEventAttackBaseRules(state,battlefieldId,playerId).length) {
    if (bradamanteShieldedAttackIds(state,battlefieldId,physical)?.has(instanceId)) preventBaseEvent.push('increase');
    if (alteraProtectsAttack(state,instanceId)) preventBaseEvent.push('decrease');
  }
  return {rows,preventBaseEvent};
}

function totalPowerModifierLabel(
  state: GameState,
  participantId: string,
  sourceCardId: string,
  value: number,
): string {
  const sourceCard = state.cards.find((card) => card.instanceId === sourceCardId);
  const ongoingController = state.abilityRuntime?.ongoingEffects.find(
    (entry) => entry.sourceCardId === sourceCardId,
  )?.ruleModifiers.find((m) => m.definition.rule === 'battle.totalPower')?.controllerId;
  const controllerId = ongoingController ?? sourceCard?.controllerPlayerId ?? sourceCard?.ownerPlayerId;
  const cardType = sourceCard ? state.abilityRuntime?.pack.cards[sourceCard.definitionId]?.cardType : undefined;
  if ((cardType === 'command_spell' || sourceCardId.endsWith('.command-spell')) && controllerId === participantId) {
    return value >= 0 ? 'total_power.command_spell' : 'total_power.command_spell_debuff';
  }
  if (controllerId === participantId) {
    return value >= 0 ? 'total_power.self_buff' : 'total_power.self_debuff';
  }
  return value >= 0 ? 'total_power.other_buff' : 'total_power.other_debuff';
}

export function getTotalPowerBreakdowns(
  state: GameState,
  participant: CombatParticipantInput,
  powerBeforeTotalModifiers = participant.totalPower,
  paidBattleAdditions: BattleModifierBreakdown[] = [],
): BattleModifierBreakdown[] {
  const out: BattleModifierBreakdown[] = [];
  out.push(...paidBattleAdditions);
  const settings: Array<{ value: number; sourceId: string; controllerId: string; order: number; origin: PublicImpactSource|undefined }> = [];
  if (!state.abilityRuntime) return out;
  const starter = state.round.startingSeat ?? 1;
  for (const ongoing of liveOngoing(state)) {
    for (const modifier of ongoing.ruleModifiers) {
      if (modifier.definition.rule !== "battle.totalPower" || isSuppressedSealPowerContribution(state,participant.playerId,ongoing,modifier.definition)) continue;
      const scope = node(modifier.definition.scope);
      const subjects = subjectPlayerIds(state, scope, modifier.controllerId, ongoing.sourceCardId);
      if (!subjects.includes(participant.playerId)) continue;
      if (protectedFromOngoingSkillUse(ongoing,participant.playerId) ||
          isProtectedFromOpponentEffects(state, participant.playerId, modifier.controllerId)) continue;
      const applicable = nodes(scope.constraints).every((c) => {
        if (c.type === "opponent_has_no_terrain") return participant.terrainSlotIndex === undefined;
        if (c.type === "is_attack") return true;
        return false;
      });
      if (!applicable) continue;
      const raw = Number(modifier.definition.value ?? 0);
      if (modifier.definition.operation === "set") {
        const seat = state.players.find(player => player.id === modifier.controllerId)?.seat;
        const order = modifier.controllerId === participant.playerId
          ? 0
          : seat === undefined ? Infinity : seat < starter ? seat + state.players.length : seat;
        settings.push({ value: raw, sourceId: ongoing.sourceCardId, controllerId: modifier.controllerId, order, origin:publicImpact(state,ongoing) });
        continue;
      }
      if (blocksOpponentPowerReduction(state,participant.playerId,modifier.controllerId,0,raw)) continue;
      // This hand-stage effect has a private physical source. The ongoing
      // authority keeps its instance internally; historical public result
      // rows must not reveal (or later backfill) that hand identity.
      const privateReinesHandPower=ongoing.abilityId==='reines.hand-power'&&
        ongoing.controllerId===modifier.controllerId&&
        ongoing.sourceCardId===modifier.sourceCardId&&
        state.cards.some(c=>c.instanceId===ongoing.sourceCardId&&c.definitionId==='master.reines.skill.trimmau-slash'&&c.ownerPlayerId===ongoing.controllerId);
      const publicLabel=privateReinesHandPower?'total_power.self_buff':`${ongoing.sourceCardId}.total_power`;
      const origin=publicImpact(state,ongoing);
      out.push({
        source: "skill",
        ...(origin?{origin}:{}),
        label: publicLabel,
        value: raw,
        payload: {
          kind: "modifier",
          sourceType: "skill",
          sourceId: publicLabel,
          targetTag: "total_power",
        },
      });
    }
  }
  const artoira=artoiraRevisedClimaxSource(state,participant.playerId);
  if(artoira)out.push({source:'skill',label:`${artoira.instanceId}.total_power`,value:4,
    payload:{kind:'modifier',sourceType:'skill',sourceId:`${artoira.instanceId}.total_power`,targetTag:'total_power'}});
  const anemia=shikiAnemiaSource(state,participant.playerId);
  if(anemia)out.push({source:'skill',label:`${anemia.instanceId}.total_power`,value:-2,
    payload:{kind:'modifier',sourceType:'skill',sourceId:`${anemia.instanceId}.total_power`,targetTag:'total_power'}});
  const burn=tokiomiBurnPower(state,participant.playerId);
  if(burn)out.push({source:'skill',label:'燃烧',value:burn,payload:{kind:'modifier',sourceType:'skill',sourceId:TOKIOMI_BURN_KEY,targetTag:'total_power'}});
  let currentPower = out.reduce((total, modifier) => total + modifier.value, powerBeforeTotalModifiers);
  for (const setting of settings.sort((left, right) => left.order - right.order)) {
    if (blocksOpponentPowerReduction(state,participant.playerId,setting.controllerId,currentPower,setting.value)) continue;
    out.push({
      source: "skill",
      label: `${setting.sourceId}.total_power`,
      ...(setting.origin?{origin:setting.origin}:{}), setTo: setting.value,
      value: setting.value - currentPower,
      payload: { kind: "modifier", sourceType: "skill", sourceId: `${setting.sourceId}.total_power`, targetTag: "total_power" },
    });
    currentPower = setting.value;
  }
  return out;
}

function buildParticipantBreakdown(
  state: GameState,
  battlefieldId: CombatResolutionInput["battlefieldId"],
  participant: CombatParticipantInput,
  oceanRankFacts?:OceanRankRewardFact[],
): BattleParticipantBreakdown {
  const blasphemer = ryuunosukeBlasphemerBattleEffects(state,battlefieldId,participant.playerId);
  const trace:Pick<BattleParticipantBreakdown,'terrainOmittedBy'>={};
  if(blasphemer[0]) trace.terrainOmittedBy=publicImpact(state,blasphemer[0].o)??{name:'玩家能力'};
  const resolvedModifiers = environmentPowerBreakdowns(state,battlefieldId,participant,true,oceanRankFacts)
    .concat(getLocationBreakdowns(state, battlefieldId, participant))
    .concat(getExternalSkillBreakdowns(participant))
    .concat(blasphemer.length ? [] : getTerrainBreakdowns(state, battlefieldId, participant, trace));
  // Separate the rule correction from both action base and the unmodified environment rows.
  // No card identifiers are necessary in the public subtotal or its historical record.
  if (participant.cardFloorAdjustments) for (const value of participant.cardFloorAdjustments) {
    resolvedModifiers.push({
      source:'rule', label:'单卡威力下限', value,
      payload:{kind:'modifier',sourceType:'rule',sourceId:'rule.card-power-floor',targetTag:'attack_card'},
    });
  }
  const grailCore = shinjiGrailPower(state, participant.playerId, battlefieldId);
  if (grailCore) resolvedModifiers.push(grailCore);
  const tigerBonus=Math.min(3,tigerCount(state,participant.playerId));
  if(tigerBonus) resolvedModifiers.push({source:'skill',label:'老虎标记',value:tigerBonus,payload:{kind:'modifier',sourceType:'skill',sourceId:'status.tiger-stamp',targetTag:'total_power'}});
  const powerBeforeTotalModifiers = resolvedModifiers.reduce((total, modifier) => total + modifier.value, participant.totalPower);
  const paidAdditions: BattleModifierBreakdown[]=[];
  const kadocQuick=kadocQuickPowerSource(state,participant.playerId,battlefieldId);
  if(kadocQuick&&!cardTextSuppressionSource(state,kadocQuick.instanceId,battlefieldId))paidAdditions.push({source:'skill',label:'快速扩张',value:5,payload:{kind:'modifier',sourceType:'skill',sourceId:kadocQuick.instanceId,targetTag:'total_power'}});
  for(const source of kariyaNemesisPowerSources(state,participant.playerId,battlefieldId)){
    if(isProtectedFromOpponentEffects(state,participant.playerId,source.controllerPlayerId,battlefieldId)||
       blocksOpponentPowerReduction(state,participant.playerId,source.controllerPlayerId,0,-2))continue;
    paidAdditions.push({source:'skill',label:'宿敌',value:-2,payload:{kind:'modifier',sourceType:'skill',sourceId:source.instanceId,targetTag:'total_power'}});
  }
  for (const {o,value} of blasphemer) if (value && !blocksOpponentPowerReduction(state,participant.playerId,o.controllerId,0,-2*value))
    paidAdditions.push({source:'skill',origin:publicImpact(state,o)??{name:'渎神者'},label:'渎神者',value:-2*value,payload:{kind:'modifier',
      sourceType:'skill',sourceId:o.sourceCardId,targetTag:'total_power'}});
  const {terrainSlotIndex:_suppressedTerrain,...withoutTerrain}=participant;
  resolvedModifiers.push(...getTotalPowerBreakdowns(state, blasphemer.length ? withoutTerrain : participant, powerBeforeTotalModifiers,paidAdditions));
  const situation=situationById.get(state.currentSituationCardId??'');
  if(situation) for(const row of resolvedModifiers) {
    if(row.source==='situation' && row.payload.sourceId===situation.id) row.origin={name:situation.name};
  }
  if(tohnoRegretEffective(state,participant.playerId)){
    const prior=participant.totalPower+resolvedModifiers.reduce((sum,modifier)=>sum+modifier.value,0);
    if(prior>0)resolvedModifiers.push({source:'skill',label:'\u5f97\u4e0d\u507f\u5931',value:-prior,payload:{kind:'modifier',sourceType:'skill',sourceId:TOHNO_ASCENSION,targetTag:'total_power'}});
  }
  const totalModifier = resolvedModifiers.reduce((sum, modifier) => sum + modifier.value, 0);

  return {
    playerId: participant.playerId,
    ...trace,
    basePower: participant.totalPower,
    totalModifier,
    // Keep signed modifiers for the breakdown; only the final participant total has a floor.
    effectivePower: Math.max(0, participant.totalPower + totalModifier),
    modifiers: resolvedModifiers,
  };
}

export function deriveBattleParticipantsFromState(
  state: GameState,
  battlefieldId: CombatResolutionInput["battlefieldId"],
  requestedPlayerIds?: readonly string[],
): CombatParticipantInput[] {
  return state.players
    .filter((player) => player.status === "active" && presentInExactField(state,player.id,player.locationId,battlefieldId) &&
      (requestedPlayerIds === undefined || requestedPlayerIds.includes(player.id)))
    .map((player) => {
      const publicAttackCards = state.cards.filter((card) => {
        if (card.controllerPlayerId !== player.id || !isCombatCardZone(card)) {
          return false;
        }

        if (card.visibility.scope !== "public") {
          return false;
        }

        const definition = starterPack.servants.find((entry) => entry.id === card.definitionId);
        return definition?.type === "servant_attack";
      });

      const definitions = publicAttackCards
        .map((card) => starterPack.servants.find((entry) => entry.id === card.definitionId))
        .filter((entry): entry is NonNullable<typeof starterPack.servants[number]> => entry !== undefined);

      const publicSkillEffects = state.cards
        .filter((card) => {
          if (card.controllerPlayerId !== player.id || card.zone !== "field") {
            return false;
          }

          if (card.visibility.scope !== "public") {
            return false;
          }

          const definition = starterPack.servants.find((entry) => entry.id === card.definitionId);
          return definition?.type === "servant_skill";
        })
        .map((card) => {
          const definition = starterPack.servants.find((entry) => entry.id === card.definitionId);
          return {
            sourceCardDefinitionId: card.definitionId,
            ownerPlayerId: player.id,
            skillId: card.definitionId,
            ...(definition?.combatModifiers ? { combatModifiers: definition.combatModifiers } : {}),
          };
        });
      const temporaryBattleSkillEffects = (state.battleSkillEffects ?? []).filter(
        (effect) => effect.ownerPlayerId === player.id,
      );
      const externalSkillEffects = publicSkillEffects.concat(temporaryBattleSkillEffects);
      const authoredAttacks = state.abilityRuntime ? state.cards.filter(card =>
        card.controllerPlayerId === player.id && isCombatCardZone(card) &&
        state.abilityRuntime!.cardState[card.instanceId]?.active &&
        state.abilityRuntime!.pack.cards[card.definitionId]) : [];
      const authoredAttackCards: NonNullable<CombatParticipantInput['attackCards']> = [];
      let cardFloorAdjustments: number[] | undefined;
      const authoredPower = authoredAttacks.reduce((sum, card) => {
        if (state.abilityRuntime!.preventEffects && getMoriartyAmplifyForSkill(state, card.instanceId) &&
            classifyCardPlay(effectiveCardDefinition(state, card.instanceId)).playKind !== 'attack') return sum;
        if (state.abilityRuntime!.cardState[card.instanceId]?.faceDown ||
            !qualifiesAsBattleAttack(state,card,battlefieldId,classifyCardPlay(effectiveCardDefinition(state, card.instanceId)).playKind==='attack' || isEffectiveMoriartyAmplifiedSkill(state, card.instanceId))) return sum + calculateCardPower(state,card.instanceId).value;
        const tags = getEffectiveCardAttributes(state,card.instanceId,battlefieldId);
        const context=cardBattleEnvironment(state,battlefieldId,player.id,card.instanceId,tags);
        // Environment is itemized separately at the aggregate layer; include it only once.
        const environment=context.rows.reduce((total,m)=>total+m.value,0);
        const {value:power,floorAdjustment}=calculateCardPower(state,card.instanceId,environment,battlefieldId,context.preventBaseEvent);
        if (floorAdjustment) (cardFloorAdjustments ??= []).push(floorAdjustment);
        authoredAttackCards.push({ instanceId: card.instanceId, tags, power });
        return sum + power - environment - (floorAdjustment ?? 0);
      }, 0);

      const terrainSlotIndex = assignedTerrainSlotIndex(state, battlefieldId, player.id);
      let persistentPowerAdjustment = roundTotalPowerAdjustment(state, player.id);
      persistentPowerAdjustment += roundActiveAttackPaidCostCombatPowerAdjustment(state, battlefieldId, player.id);
      if (logicalDayForPlayer(state, player.id) === 1) {
        persistentPowerAdjustment += state.ruleOverrides?.firstLogicalDayTotalPowerAdjustmentByPlayer?.[player.id] ?? 0;
      }
      const lowerVpAdjustment = roundSkillProfileSuppressed(state,player.id,'gentle_penalties') ? undefined : state.ruleOverrides?.lowerVpBattleTotalPowerAdjustmentByPlayer?.[player.id];
      if (typeof lowerVpAdjustment === 'number' && state.players.some((other) =>
        other.id !== player.id && other.status === 'active' && presentInExactField(state,other.id,other.locationId,battlefieldId) && other.vp < player.vp)) {
        persistentPowerAdjustment += lowerVpAdjustment;
      }
      // Only uncompiled legacy attacks use starter-pack tags; authored instances use
      // their effective physical face.
      const attackCards: NonNullable<CombatParticipantInput['attackCards']> = publicAttackCards
        .filter(card => !state.abilityRuntime?.pack.cards[card.definitionId])
        .map(card => ({ instanceId: card.instanceId, tags: starterPack.servants.find(entry => entry.id === card.definitionId)!.tags }))
        .concat(authoredAttackCards);
      const participant = {
        playerId: player.id,
        totalPower: definitions.filter(entry => !state.abilityRuntime?.pack.cards[entry.id]).reduce((sum, entry) => sum + (entry.basePower ?? 0), 0) + authoredPower + persistentPowerAdjustment,
        attackTags: attackCards.flatMap(card => card.tags),
        ...(state.abilityRuntime ? { attackCards } : {}),
        ...(cardFloorAdjustments ? {cardFloorAdjustments} : {}),

        externalSkillEffects,
      };
      return terrainSlotIndex === undefined ? participant : { ...participant, terrainSlotIndex };
    });
}

/** Current public power breakdown only; never runs battle events, scoring, or winner determination. */
export function projectCurrentPlayerPowerBreakdowns(
  state: GameState,
  playerIds: string[],
): Record<string, BattlePowerBreakdownProjection> {
  const breakdowns: Record<string, BattlePowerBreakdownProjection> = {};
  const pending = state.abilityRuntime?.pendingDecision;
  for (const player of state.players) {
    if (!playerIds.includes(player.id) || !player.locationId) continue;
    try {
      const phantom = alicePhantom(state, player.id);
      const duplicate = phantom && groupedAt(state, phantom.location, player.locationId);
      const field = duplicate ? groupLocation(state, player.locationId) : player.locationId;
      const [participant] = duplicate ? deriveGroupedBattleParticipantsFromState(state, field, [player.id]) :
        deriveBattleParticipantsFromState(state, field, [player.id]);
      if (participant) {
        const b = buildParticipantBreakdown(state, field, participant);
        breakdowns[player.id] = {
          ...(b.terrainOmittedBy?{terrainOmittedBy:b.terrainOmittedBy}:{}),
          basePower: b.basePower,
          ...modifierSubtotals(b.modifiers),
          totalModifier: b.totalModifier,
          effectivePower: b.effectivePower,
          modifiers: b.modifiers.map(m => ({
            ...(m.origin?{origin:m.origin}:{}),
            ...(m.setTo!==undefined?{setTo:m.setTo}:{}),
            source: m.source,
            label: m.label,
            ...(m.payload?.targetTag === 'total_power' && m.label.endsWith('.total_power')
              ? { displayLabel: totalPowerModifierLabel(state, player.id, m.label.slice(0, -'.total_power'.length), m.value) }
              : {}),
            value: m.value,
          })),
        };
      }
    } catch (error) {
      if (pending?.controllerId !== player.id || pending.context.event?.type !== 'on_card_played' ||
          !isUninitializedCardValue(error)) throw error;
    }
  }
  return breakdowns;
}

/** Read current totals for a particular battlefield, including a phantom present there.
 * This is the same pre-settlement total used by table power projections; no event runs here. */
export function projectAbilityFieldPower(state:GameState,battlefieldId:CombatResolutionInput['battlefieldId'],targetIds:readonly string[]) {
  return new Map(deriveGroupedBattleParticipantsFromState(state,battlefieldId,targetIds)
    .map(p=>[p.playerId,buildParticipantBreakdown(state,groupLocation(state,battlefieldId),p).effectivePower] as const));
}

/** Current public power only; never runs battle events, scoring, or winner determination. */
export function projectCurrentPlayerPowers(state: GameState, playerIds: string[]): Record<string, number> {
  const breakdowns = projectCurrentPlayerPowerBreakdowns(state, playerIds);
  const powers: Record<string, number> = {};
  for (const [playerId, breakdown] of Object.entries(breakdowns)) {
    powers[playerId] = breakdown.effectivePower;
  }
  return powers;
}

function buildDefaultVpAdjustments(
  location: LocationDefinition | undefined,
  battlefieldId: CombatResolutionInput["battlefieldId"],
  winnerPlayerIds: string[],
  competitionVpPerWinner: number,
  locationVpPerWinner: number,
  domestic=false,
): VpAdjustment[] | undefined {
  if (!location || winnerPlayerIds.length === 0) {
    return undefined;
  }

  const adjustments: VpAdjustment[] = [];
  const hooks = new Set(location.rewardHooks);

  if (competitionVpPerWinner > 0 && (domestic || hooks.has("competition_rewards"))) {
    for (const playerId of winnerPlayerIds) {
      adjustments.push({
        playerId,
        delta: competitionVpPerWinner,
        source: "competition_vp",
        label: `${battlefieldId}.competition`,
      });
    }
  }

  if (locationVpPerWinner > 0 && hooks.has("location_rewards")) {
    for (const playerId of winnerPlayerIds) {
      adjustments.push({
        playerId,
        delta: locationVpPerWinner,
        source: "location_vp",
        label: `${battlefieldId}.location`,
      });
    }
  }

  return adjustments.length > 0 ? adjustments : undefined;
}

function splitVpPoolPerWinner(pool: number, winnerCount: number): number {
  return winnerCount > 0 && pool > 0 ? Math.ceil(pool / winnerCount) : 0;
}

function currentRoundActiveAttackPaidCost(state: GameState, playerId: string): { hasAttack: boolean; total: number } {
  const runtime = state.abilityRuntime;
  if (!runtime) return { hasAttack: false, total: 0 };
  let hasAttack = false;
  let total = 0;
  for (const attack of state.cards) {
    if (attack.controllerPlayerId !== playerId || attack.zone !== 'attack_area') continue;
    const sourceState = runtime.cardState[attack.instanceId];
    if (!sourceState || sourceState.active !== true || sourceState.faceDown === true || sourceState.playedRound !== state.round.roundNumber) continue;
    const definition = runtime.pack.cards[attack.definitionId];
    const playClassification = isEffectiveMoriartyAmplifiedSkill(state, attack.instanceId)
      ? { playKind: 'attack' as const, destinationZone: 'attack_area' as const }
      : classifyCardPlay(definition);
    if (!definition || playClassification.playKind !== 'attack' || playClassification.destinationZone !== 'attack_area') continue;
    const paid = sourceState.paidManaOnPlay;
    if (!Number.isSafeInteger(paid) || paid! < 0) continue;
    hasAttack = true;
    total += paid!;
  }
  return { hasAttack, total };
}

function roundActiveAttackPaidCostCombatPowerAdjustment(state: GameState, battlefieldId: string, playerId: string): number {
  const runtime = state.abilityRuntime;
  if (!runtime) return 0;
  const battlefieldPlayers = state.players.filter((candidate) => candidate.status === 'active' && candidate.locationId === battlefieldId);
  if (!battlefieldPlayers.some((candidate) => candidate.id === playerId)) return 0;
  const paid = battlefieldPlayers.map((candidate) => ({ playerId: candidate.id, ...currentRoundActiveAttackPaidCost(state, candidate.id) }))
    .filter((entry) => entry.hasAttack);
  if (!paid.length) return 0;
  const highest = Math.max(...paid.map((entry) => entry.total));
  if (!paid.some((entry) => entry.playerId === playerId && entry.total === highest)) return 0;
  const sources = state.cards.filter((source) => {
    if (source.ownerPlayerId !== source.controllerPlayerId) return false;
    const sourceController = state.players.find((candidate) => candidate.id === source.controllerPlayerId);
    if (!sourceController || sourceController.status !== 'active' || sourceController.locationId !== battlefieldId) return false;
    const definition = runtime.pack.cards[source.definitionId];
    return definition?.abilities.some((ability) => {
      if (!isAcceptedRoundActiveAttackPaidCostCombatPowerAbility(ability as unknown as Record<string, unknown>, 'compiled')) return false;
      if (ability.kind === 'phase_action') {
        return !['discard', 'removed_from_game'].includes(source.zone) &&
          runtime.usedAbilities[`${source.instanceId}:${ability.id}`] === state.round.roundNumber;
      }
      return true;
    }) === true;
  });
  // The accepted seam is one exact modifier source; ambiguous duplicate sources fail closed rather than stack implicitly.
  return sources.length === 1 ? 6 : 0;
}

function hasWinningFullRewardEachModifier(state: GameState, winnerPlayerIds: string[]): boolean {
  const runtime = state.abilityRuntime;
  if (!runtime || winnerPlayerIds.length === 0) return false;
  const winners = new Set(winnerPlayerIds);
  return state.cards.some((source) => {
    if (!winners.has(source.controllerPlayerId) || !['field', 'attack_area'].includes(source.zone)) return false;
    const sourceState = runtime.cardState[source.instanceId];
    if (sourceState?.active !== true || sourceState.faceDown === true) return false;
    const definition = runtime.pack.cards[source.definitionId];
    return definition?.abilities.some((ability) => isAcceptedStaticCombatRewardDistributionAbility(ability as unknown as Record<string, unknown>, 'compiled')) === true;
  });
}

function paidCoVictoryParticipants(state: GameState, battlefieldId: CombatResolutionInput['battlefieldId'],
  ranked: BattleParticipantBreakdown[], origins:Map<string,PublicImpactSource[]>): string[] {
  const runtime = state.abilityRuntime;
  if (!runtime || state.round.activePhase !== 'battle') return [];
  const participants = new Set(ranked.map(p => p.playerId));
  return [...new Set(liveOngoing(state).flatMap(entry => {
    const controller = entry.controllerId, [modifier] = entry.ruleModifiers;
    if (entry.startRound !== state.round.roundNumber || entry.ruleModifiers.length !== 1 ||
        modifier?.definition.rule !== BATTLE_CO_VICTORY_RULE || modifier.definition.operation !== 'add' ||
        modifier.sourceCardId !== entry.sourceCardId || modifier.controllerId !== controller ||
        !participants.has(controller) || cannotWinBattleThisRound(state, controller) ||
        !state.players.some(p => p.id === controller && p.status === 'active' && p.locationId === battlefieldId)) return [];
    const scope = node(modifier.definition.scope);
    const source = state.cards.find(c => c.instanceId === entry.sourceCardId && c.controllerPlayerId === controller && c.ownerPlayerId === controller);
    const ability = source && runtime.pack.cards[source.definitionId]?.abilities.find(a => a.id === entry.abilityId);
    if (scope.battlefieldId !== battlefieldId || !ability || !isPaidBattleCoVictory(ability as unknown as Record<string,unknown>) ||
        runtime.usedAbilities[entry.sourceCardId + ':' + entry.abilityId] !== entry.startRound ||
        !state.cards.some(c => c.instanceId === scope.paidCardId && c.zone === 'removed_from_game' &&
          c.controllerPlayerId === controller && c.ownerPlayerId === controller)) return [];
    const origin=publicImpact(state,entry);
    if(origin) origins.set(controller,[...(origins.get(controller)??[]),origin]);
    return [controller];
  }))];
}

function strongerMatchingAttackOutcome(participants: CombatParticipantInput[], winnerPlayerIds: string[]) {
  const ids = winnerPlayerIds.filter(winnerId => {
    const attacks = participants.find(participant => participant.playerId === winnerId)?.attackCards ?? [];
    return participants.some(opponent => opponent.playerId !== winnerId &&
      opponent.attackCards?.some(({ power, tags }) => typeof power === 'number' &&
        attacks.some(attack => typeof attack.power === 'number' && power > attack.power &&
          attack.tags.some(tag => tags.includes(tag)))));
  });
  return ids.length > 0 ? { strongerMatchingAttackWinnerIds: ids } : {};
}

function exclusionVerdicts(state:GameState, field:string, excluded:string[], assigned:string[],
  presence:string[]=[], mountain:string[]=[]):BattleVerdict[] {
  const reasons:BattleVerdict[]=[];
  for (const playerId of new Set(excluded)) {
    if (cannotWinBattleThisRound(state,playerId)) {
      const attachments=(state as GameState & {modeState?:{supportShotAttachments?:Array<{
        sourceOwnerId:string;sourceCardId:string;abilityId:string
      }>}}).modeState?.supportShotAttachments;
      const fact=attachments?.find(a=>a.sourceOwnerId===playerId);
      const source=fact && publicImpact(state,{...fact,controllerId:playerId});
      reasons.push({playerId,kind:'cannot_win',...(source?{sources:[source]}:{})});
    }
    if (mountain.includes(playerId)) reasons.push({playerId,kind:'mountain'});
    if (presence.includes(playerId) || assigned.includes(playerId)) {
      const sources=activeDefeatSources(state,playerId,field);
      reasons.push({playerId,kind:presence.includes(playerId)?'presence':'defeat',
        ...(sources.length?{sources}:{})});
    }
  }
  return reasons;
}

function buildBattleResultFromRanked(
  state: GameState,
  battlefieldId: CombatResolutionInput["battlefieldId"],
  ranked: BattleParticipantBreakdown[],
  participants: CombatParticipantInput[],
  presenceConcealmentDefeatedPlayerIds: string[] = [],
  preBattleDefeatedPlayerIds: string[] = [],
  oceanRankFacts:readonly OceanRankRewardFact[]=[],
): GameState["battleResults"][number] | null {
  if (!ranked.length) return null;
  const location = getLocationById(state.map, state.locationConfig, battlefieldId);
  const mountainDefeats=ranked.filter(row=>mountainHardDefeat(state,battlefieldId,row.playerId,row.effectivePower)).map(row=>row.playerId);
  const excludedPlayerIds = [...new Set([
    ...mountainDefeats,
    ...ranked.filter((participant) => cannotWinBattleThisRound(state, participant.playerId)).map((participant) => participant.playerId),
    ...presenceConcealmentDefeatedPlayerIds.filter((playerId) => ranked.some((participant) => participant.playerId === playerId)),
    ...preBattleDefeatedPlayerIds.filter((playerId) => ranked.some((participant) => participant.playerId === playerId)),
  ])];
  const eligible = ranked.filter((participant) => !excludedPlayerIds.includes(participant.playerId));
  const assignedDefeats = new Set([...effectDefeatedPlayerIds(state, battlefieldId),...mountainDefeats]);
  const allAssignedDefeated = ranked.every(participant => assignedDefeats.has(participant.playerId));
  const highestEligiblePower = eligible[0]?.effectivePower ?? (allAssignedDefeated ? 0 : undefined);
  if (highestEligiblePower === undefined) return null;

  const originalWinners = eligible.filter((participant) => participant.effectivePower === highestEligiblePower);
  const challenger = originalWinners.length && ishtarMarker(state,ISHTAR_NP,ISHTAR_CLAIM)
    ? Object.entries(ishtarClaims(state)??{}).flatMap(([id,c])=>{
      const owner=state.players.find(p=>p.id===id&&p.status==='active'&&!p.locationId);
      if (!owner||c.round!==state.round.roundNumber||c.target!==battlefieldId||
          cannotWinBattleThisRound(state,id)||state.abilityRuntime?.cardState[c.sourceId]?.active!==true||
          ishtarClaimSource(state,id,c.sourceId)?.zone!=='attack_area') return [];
      // Retain her own cards and the situation, not the field events of a place she left.
      const sourceView={...state,eventPlacements:state.eventPlacements.filter(e=>
        !groupedAt(state,moonEventEffectLocation(state,e.locationId),c.origin)),players:state.players.map(p=>p.id===id?{...p,locationId:c.origin}:p)};
      const [participant]=deriveBattleParticipantsFromState(sourceView,c.origin,[id]);
      if (!participant) return [];
      const breakdown=buildParticipantBreakdown(sourceView,c.origin,participant);
      return breakdown.effectivePower>highestEligiblePower?[{participant,breakdown,
        origin:publicImpact(state,{sourceCardId:c.sourceId,sourceDefinitionId:ISHTAR_NP,abilityId:ISHTAR_CLAIM,controllerId:id})}]:[];
    }).sort((a,b)=>b.breakdown.effectivePower-a.breakdown.effectivePower)[0]
    : undefined;
  const normalWinnerIds = challenger ? [challenger.breakdown.playerId] : originalWinners.map(participant=>participant.playerId);
  const origins=new Map<string,PublicImpactSource[]>();
  const paidCoWinners = normalWinnerIds.length ? paidCoVictoryParticipants(state, battlefieldId, ranked, origins).filter(id=>!mountainDefeats.includes(id)) : [];
  const winnerPlayerIds = [...new Set([...normalWinnerIds, ...paidCoWinners])];
  const tied = winnerPlayerIds.length > 1;
  const runnerUp = eligible.find((participant) => participant.effectivePower < highestEligiblePower);
  const margin = challenger ? challenger.breakdown.effectivePower-highestEligiblePower : normalWinnerIds.length > 1 ? 0 : highestEligiblePower - (runnerUp?.effectivePower ?? 0);
  const domestic=workshopActive(state,battlefieldId);
  const effectivePhysicalPool=domestic?0:effectivePhysicalBattleEventPool(state,battlefieldId);
  const eventVpPool = domestic ? 0 : getBattleVpReward(effectivePhysicalPool,battlefieldId,location);
  const pack = state.abilityRuntime?.pack;
  const wantsPrinted = pack && Object.values(pack.cards).some(c => c.abilities.some(isScoredEventCountVpAbility));
  const wantsEffective = requestsEffectiveEventPool(pack);
  const eventRewardFacts = wantsPrinted || wantsEffective ? collectBattleEventRewardFacts(state,battlefieldId) : [];
  const battleEventPrintedVp = wantsPrinted ? eventRewardFacts.flatMap(({printed})=>
    printed.kind==='fixed'?[printed.value]:[]) : undefined;
  const battleEventEffectiveVp = wantsEffective ? effectivePhysicalPool : undefined;
  const printedCompetitionVp = groupedBattlefieldMembers(state,battlefieldId).reduce((sum,field)=>{
    const member=getLocationById(state.map,state.locationConfig,field);
    return sum+(member?.rewardHooks.includes('competition_rewards') && typeof member.vpRewardRules?.competition==='number' ? member.vpRewardRules.competition : 0);
  },0);
  const situation = domestic ? situationById.get(state.currentSituationCardId ?? '') : undefined;
  if(domestic && !situation) throw new Error('Taiga workshop requires a current known situation');
  // C.C.C. shares one participant roster and score settlement, combining both printed pools.
  const garethWolfReductionMap = (state as GameState & { modeState?: { garethWolfContestVpReductionByBattlefield?: Record<string, { round: number; amount: number }> } }).modeState?.garethWolfContestVpReductionByBattlefield;
  const garethWolfReduction = groupedBattlefieldMembers(state, battlefieldId).reduce((sum, field) => {
    const entry = garethWolfReductionMap?.[field];
    return sum + (entry && entry.round === state.round.roundNumber && Number.isSafeInteger(entry.amount) && entry.amount > 0 ? entry.amount : 0);
  }, 0);
  const rawCompetitionVpPool = ranked.length>1 ? (domestic ? situation!.mana : printedCompetitionVp) : 0;
  const competitionVpPool = Math.max(0, rawCompetitionVpPool - garethWolfReduction);
  const hasLocationReward = location?.rewardHooks.includes("location_rewards") === true &&
    typeof location.vpRewardRules?.location === "number";
  const locationVpPool = hasLocationReward ? location!.vpRewardRules!.location! : 0;
  const fullRewardEach = paidCoWinners.length > 0 || hasWinningFullRewardEachModifier(state, winnerPlayerIds);
  const excludedLoserIds = excludedPlayerIds.filter(id => !winnerPlayerIds.includes(id));
  const verdicts=exclusionVerdicts(state,battlefieldId,excludedLoserIds,preBattleDefeatedPlayerIds,
    presenceConcealmentDefeatedPlayerIds,mountainDefeats);
  if(challenger) {
    const origin=challenger.origin?{sources:[challenger.origin]}:{};
    verdicts.push({playerId:challenger.breakdown.playerId,kind:'challenge',...origin});
    for(const row of originalWinners) if(!winnerPlayerIds.includes(row.playerId))
      verdicts.push({playerId:row.playerId,kind:'displaced',...origin});
  } else if(originalWinners.length>1) {
    for(const row of originalWinners) verdicts.push({playerId:row.playerId,kind:'highest_tie'});
  }
  for(const playerId of paidCoWinners) if(!normalWinnerIds.includes(playerId))
    verdicts.push({playerId,kind:'co_victory',...(origins.has(playerId)?{sources:origins.get(playerId)!}:{})});
  const originalBaseVp = fullRewardEach
    ? eventVpPool + competitionVpPool
    : splitVpPoolPerWinner(eventVpPool + competitionVpPool, winnerPlayerIds.length);
  const eventShare=fullRewardEach?eventVpPool:Math.min(splitVpPoolPerWinner(eventVpPool,winnerPlayerIds.length),originalBaseVp);
  // Preserve the existing competition allocation, including its rounding, for all winners.
  const competitionVpPerWinner=fullRewardEach?competitionVpPool:Math.max(0,originalBaseVp-eventShare);
  const whiteout=blankEarthIsCurrent(state);
  const sleep=domestic||whiteout?{removedFromPool:0,awards:[]}:sleepEventAwards(state,battlefieldId,winnerPlayerIds,undefined,p=>eventPoolComponentAmount(state,p));
  const ordinaryEventPool=Math.max(0,eventVpPool-sleep.removedFromPool);
  const vpReward=fullRewardEach?ordinaryEventPool:splitVpPoolPerWinner(ordinaryEventPool,winnerPlayerIds.length);
  // The fallback battle award is not an event card. A normal Last Laugh climax
  // adds an ability reward to the same pool; keep it independent of printed VP.
  const paidSources=domestic?[]:rewardBlockSources(state);
  const embargoed=new Set(paidSources.length ? winnerPlayerIds.filter(id=>paidSources.some(owner=>
    !isProtectedFromOpponentEffects(state,id,owner,battlefieldId))) : []);
  const eventPrintInPool=embargoed.size?state.eventPlacements.filter(p=>groupedAt(state,p.locationId,battlefieldId))
    .reduce((sum,p)=>sum+Math.max(0,p.victoryPoints??0)+
      // Only the new effective printed-pool increment shares the embargo.
      // Keep pre-existing challenge and independent text semantics unchanged.
      (eventPoolComponentAmount(state,p)-effectiveEventPlacementVp(p)),0):0;
  const keptPool=Math.max(0,ordinaryEventPool-Math.max(0,eventPrintInPool-sleep.removedFromPool));
  const payableVp=fullRewardEach?keptPool:splitVpPoolPerWinner(keptPool,winnerPlayerIds.length);
  const protectedShares:VpAdjustment[]=vpReward>payableVp?winnerPlayerIds.filter(id=>!embargoed.has(id)).map(playerId=>({
    playerId,delta:vpReward-payableVp,source:'battle_vp',label:battlefieldId+'.vp'})):[];
  const baseVpPerWinner=payableVp+competitionVpPerWinner;
  const locationVpPerWinner = fullRewardEach
    ? locationVpPool
    : splitVpPoolPerWinner(locationVpPool, winnerPlayerIds.length);
  const defaultVpAdjustments = buildDefaultVpAdjustments(
    location, battlefieldId, winnerPlayerIds, competitionVpPerWinner, locationVpPerWinner, domestic,
  );
  const remoteOperationVpAdjustment = winnerPlayerIds.flatMap(playerId => {
    const delta = declaredWinVpBonus(state, playerId, battlefieldId);
    return delta === undefined ? [] : [{ playerId, delta, source: "battle_vp" as const, label: "basic.preparation.win_bonus" }];
  });

  const lastLaughAbilityAwards: VpAdjustment[] = !domestic && blankEarthIsCurrent(state) && isClimaxRound(state)
    ? state.eventPlacements.flatMap(placement => {
        if (!groupedAt(state,placement.locationId,battlefieldId) || !isActiveExactEvent(state,placement,LAST_LAUGH)) return [];
        const recipients=winnerPlayerIds.filter(id=>eventAffectsPlayer(state,placement,id));
        const textAward=lastLaughTextVpComponentAmount(state,placement);
        const delta=fullRewardEach?textAward:splitVpPoolPerWinner(textAward,recipients.length);
        return recipients.map(playerId=>({playerId,delta,source:'battle_vp' as const,label:LAST_LAUGH+'.climax_bonus'}));
      })
    : [];
  const whiteoutSleepAwards: VpAdjustment[] = domestic||!whiteout ? [] : winnerPlayerIds.flatMap(playerId => {
    // Keep every winner's printed baseline; only an eligible recipient may receive
    // this card ability's difference against that baseline, without reallocating
    // any immune winner's ordinary share.
    const affected=sleepEventAwards(state,battlefieldId,winnerPlayerIds,playerId,p=>eventPoolComponentAmount(state,p));
    if (!affected.removedFromPool) return [];
    const remaining=Math.max(0,eventVpPool-affected.removedFromPool);
    const affectedBase=fullRewardEach?remaining:splitVpPoolPerWinner(remaining,winnerPlayerIds.length);
    const granted=affected.awards.filter(row=>row.playerId===playerId).reduce((sum,row)=>sum+row.delta,0);
    const delta=affectedBase+granted-vpReward;
    return delta ? [{playerId,delta,source:'battle_vp' as const,label:SLEEP_EVENT_AWARD}] : [];
  });
  const vpAdjustments = [...protectedShares,...lastLaughAbilityAwards,...sleep.awards.filter(a=>!embargoed.has(a.playerId)),...whiteoutSleepAwards.filter(a=>!embargoed.has(a.playerId)),...(defaultVpAdjustments ?? []).filter(row => row.source !== "competition_vp" || !danHonorSuppresses(state, row.playerId, battlefieldId)), ...remoteOperationVpAdjustment,...oceanSoleWinnerAward(winnerPlayerIds,challenger?[challenger.breakdown,...ranked]:ranked,oceanRankFacts)];
  // A3: immunity to assigned 【败北】 does not suppress ordinary battle-loss facts.

  return {
    battlefieldId, winnerPlayerIds, tied,
    ...(verdicts.length?{verdicts}:{}),
    ...(excludedLoserIds.length ? { excludedPlayerIds: excludedLoserIds } : {}),
    ...(presenceConcealmentDefeatedPlayerIds.some(id=>!winnerPlayerIds.includes(id)) ? { presenceConcealmentDefeatedPlayerIds: [...new Set(presenceConcealmentDefeatedPlayerIds.filter(id=>!winnerPlayerIds.includes(id)))] } : {}),
    winnerPlayerId: winnerPlayerIds.length === 1 ? winnerPlayerIds[0]! : null,
    margin, vpReward:payableVp, baseVpPerWinner, eventVpPool, competitionVpPool,
    ...(battleEventPrintedVp ? { battleEventPrintedVp } : {}),
    ...(battleEventEffectiveVp !== undefined ? { battleEventEffectiveVp } : {}),
    ...(vpAdjustments.length ? { vpAdjustments } : {}),
    ...strongerMatchingAttackOutcome(challenger ? [...participants,challenger.participant] : participants, winnerPlayerIds),
    participantBreakdowns: challenger ? [challenger.breakdown,...ranked] : ranked,
  };
}

type WeaknessBattleReceipt = { round:number; battlefieldId:string; byPlayer:Record<string,string[]> };
type WeaknessBattleCarrier = GameState & {modeState?:{okitaWeaknessBattle?:WeaknessBattleReceipt}};
function prepareOkitaWeakness(
  state:GameState,input:CombatResolutionInput,participants:CombatParticipantInput[],
): {state:GameState; byPlayer:Record<string,string[]>} {
  const saved=(state as WeaknessBattleCarrier).modeState?.okitaWeaknessBattle;
  if (state.round.activePhase!=='battle' || state.battleResults.some(b=>b.battlefieldId===input.battlefieldId)) return {state,byPlayer:{}};
  const actual=new Set(state.players.filter(p=>p.status==='active' && p.locationId===input.battlefieldId &&
    participants.some(row=>row.playerId===p.id)).map(p=>p.id));
  if (saved?.round===state.round.roundNumber && saved.battlefieldId===input.battlefieldId) {
    return {state,byPlayer:Object.fromEntries(Object.entries(saved.byPlayer).filter(([id])=>actual.has(id)))};
  }
  if (doHasProcessedEvent(state.abilityRuntime?.processedEvents, 'battle-power:'+state.round.roundNumber+':'+input.battlefieldId)) return {state,byPlayer:{}};
  const byPlayer=Object.fromEntries([...actual].map(id=>[id,okitaWeaknessHandIds(state,id)] as const).filter(([,ids])=>ids.length));
  if (!Object.keys(byPlayer).length) return {state,byPlayer};
  const next=(cloneDoExecutionState(state) ?? structuredClone(state)) as WeaknessBattleCarrier;
  next.modeState??={};
  next.modeState.okitaWeaknessBattle={round:next.round.roundNumber,battlefieldId:input.battlefieldId,byPlayer};
  for(const [id,cards] of Object.entries(byPlayer)) for(const cardId of cards) revealOkitaBattleWeakness(next,cardId,id,input.battlefieldId);
  return {state:next,byPlayer};
}
function applyWeaknessTotal(b:BattleParticipantBreakdown,byPlayer:Record<string,string[]>):BattleParticipantBreakdown {
  if (!Object.prototype.hasOwnProperty.call(byPlayer,b.playerId)) return b;
  // Override the signed subtotal, not the already-floored display value.
  const toZero = 0 - (b.basePower + b.totalModifier);
  return {...b,effectivePower:0,totalModifier:b.totalModifier + toZero,modifiers:[...b.modifiers,
    { source:'skill',payload:{kind:'modifier',sourceType:'skill',sourceId:'card.x-weak',targetTag:'total_power'},label:'病弱：合计威力归零',value:toZero }]};
}
function finishOkitaWeakness(state:GameState,battlefieldId:string,byPlayer:Record<string,string[]>):void {
  for (const [playerId,ids] of Object.entries(byPlayer)) for(const id of ids) discardRevealedOkitaBattleWeakness(state,id,playerId);
  const mode=(state as WeaknessBattleCarrier).modeState;
  if (mode?.okitaWeaknessBattle?.battlefieldId===battlefieldId) delete mode.okitaWeaknessBattle;
}
/** Open before publishing any result or scoring. Accepted responses only suppress the loss channel. */
function offerBattleLossWaivers(state: GameState, result: GameState['battleResults'][number]): boolean {
  const r = state.abilityRuntime;
  if (!r) return false;
  if (r.responseWindows.length || r.pendingDecision || r.hostRequests.length) return true;
  const powers = Object.fromEntries(result.participantBreakdowns.map(p => [p.playerId, p.effectivePower]));
  const ids = result.participantBreakdowns.map(p => p.playerId);
  const losers = ids.filter(id => !result.winnerPlayerIds.includes(id));
  if (ids.length < 2 || !losers.length) return false;
  const highest = Math.max(...Object.values(powers));
  const suppressed = new Set(result.lossEffectSuppressedPlayerIds ?? []);
  const resultId = `battle-result:${state.round.roundNumber}:${result.battlefieldId}`;
  for (const id of losers) {
    if (suppressed.has(id) || powers[id] !== highest) continue;
    const eventId = battleLossWaiverEventId(state.round.roundNumber, result.battlefieldId, id);
    if (!doHasProcessedEvent(state.abilityRuntime!.processedEvents, eventId)) {
      if (!state.cards.some(card => card.controllerPlayerId === id && card.ownerPlayerId === id &&
          card.zone === 'attack_area' && r.cardState[card.instanceId]?.active === true &&
          r.cardState[card.instanceId]?.faceDown === false &&
          r.pack.cards[card.definitionId]?.abilities.some(isBattleLossWaiverAbility))) continue;
      processAbilityEvent(state, { id: eventId, type: BATTLE_LOSS_WAIVER_TRIGGER, playerId: id,
        resultId, battlefieldId: result.battlefieldId, locationId: result.battlefieldId,
        battleParticipantIds: ids, battleParticipantPowers: powers,
        battleResult: { winners: result.winnerPlayerIds, loserIds: losers } });
      if (state.abilityRuntime?.responseWindows.length || state.abilityRuntime?.pendingDecision ||
          state.abilityRuntime?.hostRequests.length) return true;
    }
    if (state.abilityRuntime?.events.some(entry => entry.type === BATTLE_LOSS_WAIVER_RECEIPT &&
        entry.triggerEventId === eventId && entry.playerId === id && entry.resultId === resultId &&
        entry.battlefieldId === result.battlefieldId)) suppressed.add(id);
  }
  if (suppressed.size) result.lossEffectSuppressedPlayerIds = [...suppressed];
  return false;
}

export function deriveGroupedBattleParticipantsFromState(
  state: GameState, battlefieldId: CombatResolutionInput["battlefieldId"], requestedPlayerIds?: readonly string[],
): CombatParticipantInput[] {
  const battle = groupLocation(state,battlefieldId);
  const members = groupedBattlefieldMembers(state,battle);
  const rows = members.flatMap(field => deriveBattleParticipantsFromState(state,field,requestedPlayerIds).map(row => ({field,row})));
  return rows.flatMap(({field,row}) => {
    const primary = state.players.find(p => p.id === row.playerId)?.locationId;
    const phantom = alicePhantom(state,row.playerId);
    if (!primary || !phantom || !members.includes(primary) || !members.includes(phantom.location)) {
      return [field === battle ? row : {...row,physicalTerrainField:field}];
    }
    if (field !== primary) return [];
    // One opponent roster and one reward; each candidate retains its authored, physical-position inputs.
    const phantomRow = rows.find(entry => entry.field === phantom.location && entry.row.playerId === row.playerId)?.row;
    if (!phantomRow) return [row];
    const candidate = (base: CombatParticipantInput, location: CombatResolutionInput['battlefieldId'],
      slot: number | undefined): CombatParticipantInput => {
      const { terrainSlotIndex: _previousSlot, ...rest } = base;
      return { ...rest, aliceTerrainField: location, physicalTerrainField: location, ...(slot === undefined ? {} : { terrainSlotIndex: slot }) };
    };
    const body = candidate(row, primary, assignedTerrainSlotIndex(state,primary,row.playerId));
    const other = candidate(phantomRow, phantom.location, phantomTerrainIndex(state,row.playerId,phantom.location));
    return [buildParticipantBreakdown(state,battle,other).effectivePower > buildParticipantBreakdown(state,battle,body).effectivePower ? other : body];
  });
}

function rankBattlePower(state:GameState,battlefieldId:CombatResolutionInput['battlefieldId'],
  participants:CombatParticipantInput[],weakness:Record<string,string[]>,oceanRankFacts?:OceanRankRewardFact[]) {
  return participants.map(p=>applyWeaknessTotal(buildParticipantBreakdown(state,battlefieldId,p,oceanRankFacts),weakness))
    .sort((left,right)=>right.effectivePower-left.effectivePower);
}

/** Side-effect-free view of the same ranking after a real battle-power event already ran. */
export function committedPresencePowerRows(state:GameState,battlefieldId:CombatResolutionInput['battlefieldId']) {
  const round=state.round.roundNumber, ledger=state.abilityRuntime?.processedEvents;
  if (state.round.activePhase!=='battle' || groupLocation(state,battlefieldId)!==battlefieldId ||
      !ledger || !doHasProcessedEvent(ledger, 'battle-power:'+round+':'+battlefieldId) ||
      doHasProcessedEvent(ledger, 'battle:'+round+':'+battlefieldId)) return;
  const participants=deriveGroupedBattleParticipantsFromState(state,battlefieldId);
  const weakness=prepareOkitaWeakness(state,{battlefieldId},participants);
  return rankBattlePower(state,battlefieldId,participants,weakness.byPlayer)
    .map(({playerId,effectivePower}):[string,number]=>[playerId,effectivePower]);
}

function settlePresenceAtFinalPower(settlementState:GameState,field:CombatResolutionInput['battlefieldId'],currentPowerRows:[string,number][],customParticipants=false) {
  const round=settlementState.round.roundNumber;
  const resultId='battle-result:'+round+':'+field;
  const currentParticipantPowers=Object.fromEntries(currentPowerRows);
  settleDeclaredPresenceConcealment(settlementState, {
    id: 'battle-power:'+round+':'+field, type: 'after_battle_power_calculated', battleId: 'battle:'+round+':'+field, resultId,
    battlefieldId: field, battleParticipantIds: currentPowerRows.map(([id]) => id),
    battleParticipantPowers: currentParticipantPowers,
  });
  if(settlementState.abilityRuntime?.responseWindows.length)return;
  const matchingPendingPresence=(settlementState.abilityRuntime?.pendingPresenceConcealmentDefeats??[]).filter(e=>e.resultId===resultId&&e.battlefieldId===field);
  const hasBloodbathChange=matchingPendingPresence.some(entry=>entry.bloodbathPowerChange!==undefined);
  if (hasBloodbathChange
      ? customParticipants || !matchesCarmillaPresenceAttackPayment(settlementState,matchingPendingPresence,currentPowerRows)
      : !matchingPendingPresence.every(entry=>matchesFrozenPresencePower(entry,currentPowerRows))) {
    throw new Error('Presence Concealment frozen battle Power snapshot changed before settlement');
  }

  for (const e of matchingPendingPresence) commitDelayedDefeatFact(settlementState,e,e.targetPlayerIds.filter(id=>
    !isProtectedFromOpponentEffects(settlementState,id,e.controllerId,field)));
}
export function settleSharedFieldDeclaredPresence(state:GameState,field:CombatResolutionInput['battlefieldId']) {
  const rows=committedPresencePowerRows(state,field);
  if(rows) settlePresenceAtFinalPower(state,field,rows);
}

export function resolveBattlefield(
  state: GameState,
  input: CombatResolutionInput,
): ResolverResult {
  if (groupLocation(state,input.battlefieldId)!==input.battlefieldId) return {nextState:state,appliedLogEntries:[]};
  const abilityEventId = `battle:${state.round.roundNumber}:${input.battlefieldId}`;
  if (doHasProcessedEvent(state.abilityRuntime?.processedEvents, abilityEventId)) return { nextState: state, appliedLogEntries: [] };
  if (
    input.battlefieldId === "moon_holy_grail" &&
    state.map.locations.some((location) => location.id === "moon_holy_grail") &&
    getLocationById(state.map, state.locationConfig, "moon_holy_grail") === undefined
  ) {
    const skippedLogEntry = {
      type: "battle_skipped",
      message: "battlefield_skipped:moon_holy_grail",
    } satisfies GameState["log"][number];

    return {
      nextState: {
        ...state,
        log: appendDoNativeLog(state.log, skippedLogEntry),
      },
      appliedLogEntries: ["battlefield_skipped:moon_holy_grail"],
    };
  }

  const newlyRevealed:number[]=[];
  let nextPlacements = state.eventPlacements.map((placement,index) => {
    if (!groupedAt(state,placement.locationId,input.battlefieldId) || !input.revealHiddenEvents) {
      return placement;
    }

    if (placement.visibility.scope !== "hidden_until_trigger") {
      return placement;
    }

    newlyRevealed.push(index);
    const visibility: VisibilityState = {
      scope: "public",
      revealReason: `battle:${input.battlefieldId}`,
    };

    return {
      ...placement,
      visibility,
    };
  });

  if (newlyRevealed.length) {
    state={...state,eventPlacements:nextPlacements};
    for (const index of newlyRevealed) announceEventPlacementReveal(state,index);
    nextPlacements=state.eventPlacements;
    if (state.abilityRuntime?.responseWindows.length || state.abilityRuntime?.pendingDecision || state.abilityRuntime?.hostRequests.length)
      return {nextState:state,appliedLogEntries:[]};
  }
  if (!input.participants && state.players.some(p=>p.status==='active' && presentInExactField(state,p.id,p.locationId,input.battlefieldId))) {
    enterAlteraOrbitalStrike(state,input.battlefieldId);
    if (state.abilityRuntime?.responseWindows.length || state.abilityRuntime?.pendingDecision || state.abilityRuntime?.hostRequests.length)
      return {nextState:state,appliedLogEntries:[]};
  }
  state = withoutInvalidPendingMysticEyes(state);
  const participants = input.participants ?? deriveGroupedBattleParticipantsFromState(state,input.battlefieldId);
  const weakness=prepareOkitaWeakness(state,input,participants);
  state=weakness.state;
  const returnSilenceSource=committedReturnSilenceSource(state,input.battlefieldId);
  if(returnSilenceSource && participants.length>1){
    const sourceCardId=returnSilenceSource.instanceId;
    const ranked = [...participants]
      .map((participant) => applyWeaknessTotal(buildParticipantBreakdown(state,input.battlefieldId,participant),weakness.byPlayer))
      .sort((left, right) => right.effectivePower - left.effectivePower);
    const powers=Object.fromEntries(ranked.map(p=>[p.playerId,p.effectivePower]));
    if (input.preparePowerFor) { input.preparePowerFor(powers);return {nextState:{...state,eventPlacements:nextPlacements},appliedLogEntries:[]}; }
    const allPendingPreBattle = state.abilityRuntime?.pendingPreBattleDefeats ?? [];
    const matchingPendingPreBattle = allPendingPreBattle.filter((entry) =>
      entry.round === state.round.roundNumber && entry.battlefieldId === input.battlefieldId);
    const participantIds = new Set(participants.map((participant) => participant.playerId));
    settleRyougiVoidAtBattlePower(state,input.battlefieldId,participantIds);
    if (state.abilityRuntime?.responseWindows.length || state.abilityRuntime?.pendingDecision || state.abilityRuntime?.hostRequests.length) return {nextState:state,appliedLogEntries:[]};
    assignPreBattleDefeats(state,matchingPendingPreBattle,participantIds);
    const preBattleTargets = [...new Set([
      ...matchingPendingPreBattle.flatMap((entry) => applicablePreBattleDefeatTargets(state, entry)),
      ...effectDefeatedPlayerIds(state, input.battlefieldId),
      ...sharedAliceDefeats(state, input.battlefieldId),
    ])]
      .filter((playerId) => participantIds.has(playerId));
    const ignoredPreBattleTargets = preBattleTargets.filter((playerId) =>
      ignoresBattleLossEffects(state, playerId, input.battlefieldId));
    const defeatedPreBattleTargets = preBattleTargets.filter((playerId) => !ignoredPreBattleTargets.includes(playerId));

    const defeated = new Set(defeatedPreBattleTargets);
    const eligible = ranked.filter(row=>!defeated.has(row.playerId)&&!cannotWinBattleThisRound(state,row.playerId));
    const best=eligible[0]?.effectivePower;
    const winnerPlayerIds=eligible.filter(row=>row.effectivePower===best).map(row=>row.playerId);
    const tied = winnerPlayerIds.length > 1;
    const excludedLoserIds = ranked.filter(row=>!eligible.includes(row)).map(row=>row.playerId);
    const verdicts=exclusionVerdicts(state,input.battlefieldId,excludedLoserIds,defeatedPreBattleTargets);
    for(const playerId of winnerPlayerIds) verdicts.push({playerId,kind:'return_silence'});
    const allAssignedDefeated = participants.every(({ playerId }) => defeated.has(playerId));
    const loserIds = participants.map((participant) => participant.playerId)
      .filter((playerId) => !winnerPlayerIds.includes(playerId));
    const battleResult: GameState["battleResults"][number] = {
      battlefieldId: input.battlefieldId,
      winnerPlayerIds,
      tied,
      ...(excludedLoserIds.length ? { excludedPlayerIds: excludedLoserIds } : {}),
      winnerPlayerId: winnerPlayerIds.length === 1 ? winnerPlayerIds[0]! : null,
      margin: allAssignedDefeated ? 0 : 8,
      vpReward: 0,
      baseVpPerWinner: 0,
      eventVpPool: 0,
      ...(requestsEffectiveEventPool(state.abilityRuntime?.pack)?{battleEventEffectiveVp:0}:{}),
      competitionVpPool: 0,
      ...strongerMatchingAttackOutcome(participants, winnerPlayerIds),
      participantBreakdowns: ranked,
      ...(verdicts.length?{verdicts}:{}),
    };
    if (offerBattleLossWaivers(state, battleResult)) return { nextState: state, appliedLogEntries: [] };
    state=capturePowerEchoes(state,input.battlefieldId,powers,defeatedPreBattleTargets);
    const nextState: GameState = {
      ...state,
      eventPlacements: nextPlacements,
      battleResults: state.battleResults.concat(battleResult),
      log: appendDoNativeLog(state.log, {
        type: "battle_resolved",
        message: `return_silence:${input.battlefieldId}`,
        payload: { winnerPlayerIds, tied, winnerPlayerId: battleResult.winnerPlayerId, loserIds, sourceCardId,
          ...(battleResult.battleEventEffectiveVp!==undefined?{battleEventEffectiveVp:battleResult.battleEventEffectiveVp,eventPoolRound:state.round.roundNumber}:{}) },
      }),
    };
    settleRyuunosukeBlasphemerBattle(nextState,input.battlefieldId,participants.map(p=>p.playerId));
    consumePreBattleDefeats(nextState, input.battlefieldId);
    for (const playerId of defeatedPreBattleTargets) {
      pushDoNativeLog(nextState.log, {
        type: 'prebattle_defeat_applied',
        message: `${input.battlefieldId}:${playerId}`,
        payload: { playerId, battlefieldId: input.battlefieldId, roundNumber: state.round.roundNumber },
      });
    }
    for (const playerId of ignoredPreBattleTargets) {
      pushDoNativeLog(nextState.log, {
        type: 'prebattle_defeat_ignored',
        message: `${input.battlefieldId}:${playerId}`,
        payload: { playerId, battlefieldId: input.battlefieldId, roundNumber: state.round.roundNumber, sourceCardDefinitionId: 'basic.luck' },
      });
    }
    if (nextState.abilityRuntime && !doHasProcessedEvent(nextState.abilityRuntime.processedEvents, abilityEventId)) {
      appendProcessedKey(nextState.abilityRuntime.processedEvents, abilityEventId);
    }
    finishOkitaWeakness(nextState,input.battlefieldId,weakness.byPlayer);
    return { nextState, appliedLogEntries: [`return_silence:${input.battlefieldId}`] };
  }
  const oceanRankFacts:OceanRankRewardFact[]=[];
  const ranked = rankBattlePower(state,input.battlefieldId,participants,weakness.byPlayer,oceanRankFacts);
  const resultId = `battle-result:${state.round.roundNumber}:${input.battlefieldId}`;
  const powerEventId = `battle-power:${state.round.roundNumber}:${input.battlefieldId}`;
  let settlementState = state;

  if (settlementState.abilityRuntime && !doHasProcessedEvent(settlementState.abilityRuntime.processedEvents, powerEventId)) {
    const eventState = cloneDoExecutionState(settlementState) ?? structuredClone(settlementState);
    eventState.eventPlacements = nextPlacements;
    if((eventState as GameState & {modeState?:Record<string,unknown>}).modeState?.izouSwords){
      const values=new Map<string,number>();
      for(const p of participants)for(const c of p.attackCards??[])if(typeof c.power==='number')values.set(c.instanceId,c.power);
      captureChosenAttackPower(eventState,new Set(ranked.map(row=>row.playerId)),values);
    }
    settleHalfPowerDefeats(eventState,input.battlefieldId,Object.fromEntries(ranked.map(p=>[p.playerId,p.effectivePower])));
    processAbilityEvent(eventState, {
      id: powerEventId,
      type: 'after_battle_power_calculated',
      battleId: abilityEventId,
      resultId,
      battlefieldId: input.battlefieldId,
      battleParticipantIds: ranked.map((participant) => participant.playerId),
      battleParticipantPowers: Object.fromEntries(ranked.map((participant) => [participant.playerId, participant.effectivePower])),
    });
    settlementState = eventState;
  }

  if (settlementState.abilityRuntime && (
    settlementState.abilityRuntime.pendingDecision ||
    settlementState.abilityRuntime.responseWindows.length ||
    settlementState.abilityRuntime.hostRequests.length
  )) {
    return {
      nextState: settlementState,
      appliedLogEntries: [`battle_power_response_pending:${input.battlefieldId}`],
    };
  }

  const currentPowerRows = ranked.map(({playerId,effectivePower}):[string,number]=>[playerId,effectivePower]);
  const currentParticipantPowers = Object.fromEntries(currentPowerRows);
  if (input.preparePowerFor) { input.preparePowerFor(currentParticipantPowers); return {nextState:{...settlementState,eventPlacements:nextPlacements},appliedLogEntries:[]}; }
  settlePresenceAtFinalPower(settlementState,input.battlefieldId,currentPowerRows,!!input.participants);
  if (settlementState.abilityRuntime?.responseWindows.length) {
    return { nextState: settlementState, appliedLogEntries: [`battle_power_response_pending:${input.battlefieldId}`] };
  }
  const allPendingPresence = settlementState.abilityRuntime?.pendingPresenceConcealmentDefeats ?? [];
  const matchingPendingPresence = allPendingPresence.filter((entry) =>
    entry.resultId === resultId && entry.battlefieldId === input.battlefieldId);
  const presenceTargets = [...new Set(matchingPendingPresence.flatMap(entry => {
    const source=settlementState.cards.find(card => card.instanceId===entry.sourceCardId);
    const ability=source && settlementState.abilityRuntime?.pack.cards[source.definitionId]?.abilities.find(a => a.id===entry.abilityId);
    return ability && isPresenceConcealmentDeclaration(ability)
      ? entry.targetPlayerIds.filter(id => !isProtectedFromOpponentEffects(settlementState,id,entry.controllerId,input.battlefieldId))
      : entry.targetPlayerIds;
  }))];
  const ignoredPresenceTargets = presenceTargets.filter((playerId) =>
    ignoresBattleLossEffects(settlementState, playerId, input.battlefieldId));
  const defeatedPresenceTargets = presenceTargets.filter((playerId) => !ignoredPresenceTargets.includes(playerId));

  const allPendingPreBattle = settlementState.abilityRuntime?.pendingPreBattleDefeats ?? [];
  const matchingPendingPreBattle = allPendingPreBattle.filter((entry) =>
    entry.round === settlementState.round.roundNumber && entry.battlefieldId === input.battlefieldId);
  const participantIds = new Set(ranked.map((participant) => participant.playerId));
  settleRyougiVoidAtBattlePower(settlementState,input.battlefieldId,participantIds);
  if (settlementState.abilityRuntime?.responseWindows.length || settlementState.abilityRuntime?.pendingDecision || settlementState.abilityRuntime?.hostRequests.length) return {nextState:settlementState,appliedLogEntries:[]};
  assignPreBattleDefeats(settlementState,matchingPendingPreBattle,participantIds);
  const preBattleTargets = [...new Set([
      ...matchingPendingPreBattle.flatMap((entry) => applicablePreBattleDefeatTargets(settlementState, entry)),
      ...effectDefeatedPlayerIds(settlementState, input.battlefieldId),
      ...sharedAliceDefeats(settlementState, input.battlefieldId),
    ])]
    .filter((playerId) => participantIds.has(playerId));
  const ignoredPreBattleTargets = preBattleTargets.filter((playerId) =>
    ignoresBattleLossEffects(settlementState, playerId, input.battlefieldId));
  const defeatedPreBattleTargets = preBattleTargets.filter((playerId) => !ignoredPreBattleTargets.includes(playerId));

  const battleResult = buildBattleResultFromRanked(
    settlementState, input.battlefieldId, ranked, participants, defeatedPresenceTargets, defeatedPreBattleTargets,oceanRankFacts);
  if (battleResult && offerBattleLossWaivers(settlementState, battleResult)) {
    return { nextState: settlementState, appliedLogEntries: [] };
  }
  settlementState=capturePowerEchoes(settlementState,input.battlefieldId,currentParticipantPowers,[...defeatedPresenceTargets,...defeatedPreBattleTargets]);
  const nextBattleResults = battleResult
    ? settlementState.battleResults.concat(battleResult)
    : settlementState.battleResults;
  const logEntry = battleResult
    ? ({
        type: "battle_resolved",
        message: `battlefield:${input.battlefieldId}`,
        payload: {
          winnerPlayerIds: battleResult.winnerPlayerIds,
          tied: battleResult.tied,
          ...(battleResult.verdicts?{verdicts:battleResult.verdicts}:{}),
          excludedPlayerIds: battleResult.excludedPlayerIds,
          presenceConcealmentDefeatedPlayerIds: battleResult.presenceConcealmentDefeatedPlayerIds,
          winnerPlayerId: battleResult.winnerPlayerId,
          margin: battleResult.margin,
          participantBreakdowns: battleResult.participantBreakdowns,
          vpAdjustments: battleResult.vpAdjustments,
          baseVpPerWinner: battleResult.baseVpPerWinner,
          eventVpPool: battleResult.eventVpPool,
          ...(battleResult.battleEventEffectiveVp!==undefined?{battleEventEffectiveVp:battleResult.battleEventEffectiveVp,eventPoolRound:settlementState.round.roundNumber}:{}),
          competitionVpPool: battleResult.competitionVpPool,
        },
      } satisfies GameState["log"][number])
    : ({
        type: "battle_resolved",
        message: `battlefield:${input.battlefieldId}`,
      } satisfies GameState["log"][number]);

  const nextState: GameState = {
      ...settlementState,
      eventPlacements: nextPlacements,
      battleResults: nextBattleResults,
      log: appendDoNativeLog(settlementState.log, logEntry),
  };
  if (battleResult) settleRyuunosukeBlasphemerBattle(nextState,input.battlefieldId,participants.map(p=>p.playerId));
  if (battleResult && nextState.abilityRuntime && !input.participants &&
      nextState.cards.some(c => c.definitionId === 'servant.chiron.skill.sc-chiron-2')) {
    const byPlayer = Object.fromEntries(participants.map(participant => [participant.playerId,
      (participant.attackCards ?? []).flatMap(({instanceId}) => {
        const physical = state.cards.find(c => c.instanceId === instanceId);
        return physical?.zone === 'attack_area' && physical.controllerPlayerId === participant.playerId &&
          state.abilityRuntime?.pack.cards[physical.definitionId]?.cardType === 'basic_attack' &&
          !state.abilityRuntime.cardState[instanceId]?.temporaryAttack ? [instanceId] : [];
      })]));
    const runtime = nextState.abilityRuntime;
    const old = Object.values(runtime.battleBasicCardFacts ?? {}).filter(fact => fact.round === state.round.roundNumber);
    runtime.battleBasicCardFacts = Object.fromEntries(old.map(fact => [fact.battlefieldId, fact]));
    runtime.battleBasicCardFacts[input.battlefieldId] = {round: state.round.roundNumber, battlefieldId: input.battlefieldId, byPlayer};
  }
  if (nextState.abilityRuntime && matchingPendingPresence.length) {
    const consumed = new Set(matchingPendingPresence.map((entry) =>
      `${entry.triggerEventId}:${entry.sourceCardId}:${entry.abilityId}`));
    nextState.abilityRuntime.pendingPresenceConcealmentDefeats = allPendingPresence.filter((entry) =>
      !consumed.has(`${entry.triggerEventId}:${entry.sourceCardId}:${entry.abilityId}`));
  }
  for (const playerId of battleResult?.presenceConcealmentDefeatedPlayerIds ?? []) {
    const effect=matchingPendingPresence.find(entry=>entry.targetPlayerIds.includes(playerId));
    const source=effect && nextState.cards.find(c=>c.instanceId===effect.sourceCardId);
    const runtime=nextState.abilityRuntime;
    if (!effect || !source || !runtime) continue;
    const publicSource=source.visibility.scope==='public' && runtime.cardState[source.instanceId]?.faceDown!==true;
    // Only an actual result is attributed. Session publishes after any
    // continuation that could still abandon the battlefield result.
    runtime.events.push({type:'presence_concealment_defeat_committed',resultId,
      roundNumber:nextState.round.roundNumber,battlefieldId:input.battlefieldId,
      playerId,controllerId:effect.controllerId,sourceCardId:effect.sourceCardId,abilityId:effect.abilityId,
      visibility:publicSource?'public':effect.controllerId});
  }
  for (const playerId of defeatedPresenceTargets) {
    pushDoNativeLog(nextState.log, {
      type: 'presence_concealment_defeat_applied',
      message: `${input.battlefieldId}:${playerId}`,
      payload: { playerId, battlefieldId: input.battlefieldId, resultId },
    });
  }
  for (const playerId of ignoredPresenceTargets) {
    pushDoNativeLog(nextState.log, {
      type: 'presence_concealment_defeat_ignored',
      message: `${input.battlefieldId}:${playerId}`,
      payload: { playerId, battlefieldId: input.battlefieldId, resultId, sourceCardDefinitionId: 'basic.luck' },
    });
  }
  consumePreBattleDefeats(nextState, input.battlefieldId);
  for (const playerId of defeatedPreBattleTargets) {
    pushDoNativeLog(nextState.log, {
      type: 'prebattle_defeat_applied',
      message: `${input.battlefieldId}:${playerId}`,
      payload: { playerId, battlefieldId: input.battlefieldId, roundNumber: settlementState.round.roundNumber },
    });
  }
  for (const playerId of ignoredPreBattleTargets) {
    pushDoNativeLog(nextState.log, {
      type: 'prebattle_defeat_ignored',
      message: `${input.battlefieldId}:${playerId}`,
      payload: { playerId, battlefieldId: input.battlefieldId, roundNumber: settlementState.round.roundNumber, sourceCardDefinitionId: 'basic.luck' },
    });
  }
  if (battleResult) finishOkitaWeakness(nextState,input.battlefieldId,weakness.byPlayer);
  if (settlementState.abilityRuntime && battleResult) {
    const runtime = nextState.abilityRuntime;
    if (runtime && !doHasProcessedEvent(runtime.processedEvents, abilityEventId)) {
      appendProcessedKey(runtime.processedEvents, abilityEventId);
    }

  }
  return {
    nextState,
    appliedLogEntries: [`battlefield:${input.battlefieldId}`],
  };
}
