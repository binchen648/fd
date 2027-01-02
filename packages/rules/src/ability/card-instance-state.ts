import {tohnoInvasion,tohnoSerpent} from './shiki-tohno-native';
import {isReinesNamedPhysical,reinesAscensionSource} from './reines-abilities';
import {rocheBetrayalUpgrade} from './master-deck-draw-bonus';
import {activeJinakoAscension} from './jinako-basic-conversion';
import { brynMultiplier } from './brynhildr-bond';
import { isEffectiveMoriartyPenCopy, moriartyAmplifyGrantedAttributes } from './moriarty-abilities';
import { activeCardColorToken, mapReplaceableAttributes, sameColorTokenAttribute } from './color-token';
import { matchesLuckName } from './andersen-story';
import { cardTextSuppressionSource, retainedAttackAttributes, lionKingHasActiveRoundTable } from './interpreter';
import { conditionalRevealedSourceAttributes } from './revealed-card-mechanics';
import { isActiveCardSource } from '../core/card-source-state';
import { effectiveCardDefinition } from './temporary-attacks';
import { clearTransientCardTransformStateCore } from './card-transient-cleanup';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';

/** Current physical-card attributes after instance-scoped transforms. Printed definitions remain immutable. */
const lionKingLuckGuard = new Set<string>();

export function getEffectiveCardAttributes(state: GameState, cardInstanceId: string, battleLocation?: LocationId): string[] {
  const card = state.cards.find((candidate) => candidate.instanceId === cardInstanceId);
  if (!card) return [];
  const runtime = state.abilityRuntime;
  const override = runtime?.cardState[cardInstanceId]?.attributeOverrides;
  const colorToken = activeCardColorToken(state, cardInstanceId);

  const printedRaw = effectiveCardDefinition(state, cardInstanceId)?.cardFace.attributes;
  const printed = Array.isArray(printedRaw) ? printedRaw.filter((attribute): attribute is string => typeof attribute === 'string') : [];
  let base: string[];
  if (colorToken) {
    const replacedPrinted = mapReplaceableAttributes(printed, colorToken);
    const extraGranted = Array.isArray(override)
      ? override.filter(
          (attr): attr is string =>
            typeof attr === 'string' && !printed.some((p) => sameColorTokenAttribute(attr, p)),
        )
      : [];
    base = [...replacedPrinted, ...extraGranted];
  } else {
    const attributes = override ?? printed;
    base = Array.isArray(attributes) ? attributes.filter((attribute): attribute is string => typeof attribute === 'string') : [];
  }
  // All consumers in this read use the same unchanged physical source.
  const activeSource = isActiveCardSource(state, cardInstanceId);
  const gained = (runtime?.ongoingEffects ?? []).filter(o => o.sourceCardId === cardInstanceId &&
    o.sourceMustRemainActive === true && activeSource &&
    (o.expiresAtRound === undefined || state.round.roundNumber < o.expiresAtRound)).flatMap(o => o.ruleModifiers)
    .filter(m => m.definition.rule === 'card.attributes' && m.definition.operation === 'add')
    .flatMap(m => Array.isArray(m.definition.attributes) ? m.definition.attributes.filter((a): a is string => typeof a === 'string') : []);
  const passiveGranted: string[] = [];
  if (runtime && activeSource) {
    for (const source of state.cards) {
      if (source.controllerPlayerId !== card.controllerPlayerId || !['skill', 'attack_area', 'field'].includes(source.zone)) continue;
      if (runtime.cardState[source.instanceId]?.faceDown) continue;
      const sourceDef = runtime.pack.cards[source.definitionId];
      for (const ability of sourceDef?.abilities ?? []) {
        if (ability.kind !== 'passive' || ability.execution.mode !== 'automatic') continue;
        for (const mod of ability.ruleModifiers) {
          if (mod.rule !== 'card.attributes' || mod.operation !== 'add') continue;
          const scope = (mod.scope && typeof mod.scope === 'object' ? mod.scope : {}) as Record<string, unknown>;
          const defIds = Array.isArray(scope.definitionIds) ? scope.definitionIds : [];
          if (!defIds.includes(card.definitionId)) continue;
          if (Array.isArray(mod.attributes)) {
            for (const attr of mod.attributes) if (typeof attr === 'string') passiveGranted.push(attr);
          }
        }
      }
    }
  }
  const borrowedAttributes = activeSource
    ? (runtime?.amakusaDeckLoans ?? []).filter(loan => loan.sourceId === cardInstanceId &&
      loan.controllerId === card.controllerPlayerId && loan.round === state.round.roundNumber).flatMap(loan => loan.attributes)
    : [];
  const isTextSuppressed = (st: GameState, id: string) => Boolean(cardTextSuppressionSource(st, id, battleLocation));
  const penCopyActive = Boolean(isEffectiveMoriartyPenCopy(state, cardInstanceId, isTextSuppressed));
  const reinesAsc=reinesAscensionSource(state,card.controllerPlayerId);
  if(reinesAsc&&isReinesNamedPhysical(state,card)&&!state.abilityRuntime?.preventEffects&&!isTextSuppressed(state,reinesAsc.instanceId))passiveGranted.push('\u529b\u91cf');
  if(tohnoInvasion(state,card.controllerPlayerId,card)&&tohnoSerpent(state,card.controllerPlayerId)&&!runtime?.preventEffects)passiveGranted.push('\u9b54\u672f');
  const effective=[...(penCopyActive ? [] : base),...gained,...passiveGranted,...borrowedAttributes,...conditionalRevealedSourceAttributes(state, cardInstanceId),...(rocheBetrayalUpgrade(state,card)!==undefined?['魔术']:[]),...(activeSource && runtime?.cardState[cardInstanceId]?.garethOverloadStrengthRound===state.round.roundNumber?['力量']:[]),...moriartyAmplifyGrantedAttributes(state, cardInstanceId, isTextSuppressed)];
  const transformed=brynMultiplier(state,card)===2
    ? (colorToken
        ? [...effective, colorToken]
        : [...effective.filter(a=>!sameColorTokenAttribute(a,'迅捷')),'力量'])
    : effective;
  const result=retainedAttackAttributes(state,card,[...new Set(transformed)],battleLocation);
  if (card.zone === 'attack_area' && activeSource &&
      !lionKingLuckGuard.has(cardInstanceId) &&
      lionKingHasActiveRoundTable(state, card.controllerPlayerId)) {
    lionKingLuckGuard.add(cardInstanceId);
    try {
      if (matchesLuckName(state, cardInstanceId, card.definitionId)) {
        return [...new Set([...result, '力量', '迅捷', '魔术', '特殊', '宝具'])];
      }
    } finally {
      lionKingLuckGuard.delete(cardInstanceId);
    }
  }
  if(activeJinakoAscension(state,card.controllerPlayerId)&&activeSource){
    const original=runtime?.pack.cards[card.definitionId]?.cardFace.attributes;
    if(Array.isArray(original))return [...new Set([...result,...original.filter((a):a is string=>typeof a==='string')])];
  }
  return result;
}

/** Reverse/attribute transforms are physical-card state and expire whenever that card leaves board zones. */
export function clearTransientCardTransformState(state: GameState, cardInstanceId: string): void {
  clearTransientCardTransformStateCore(state, cardInstanceId);
}

export { isStoredCardValueId } from './stored-card-value-id';
