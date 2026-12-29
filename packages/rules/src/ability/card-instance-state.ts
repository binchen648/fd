import { brynMultiplier } from './brynhildr-bond';
import { activeCardColorToken, mapReplaceableAttributes, sameColorTokenAttribute } from './color-token';
import { retainedAttackAttributes, retainedSionTerritoryValues } from './interpreter';
import { conditionalRevealedSourceAttributes } from './revealed-card-mechanics';
import { isActiveCardSource } from '../core/card-source-state';
import { effectiveCardDefinition } from './temporary-attacks';
import { logicalDayCounterSourceLive } from './logical-day-cycle';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';

/** Current physical-card attributes after instance-scoped transforms. Printed definitions remain immutable. */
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
  const gained = (runtime?.ongoingEffects ?? []).filter(o => o.sourceCardId === cardInstanceId &&
    o.sourceMustRemainActive === true && isActiveCardSource(state,cardInstanceId) &&
    (o.expiresAtRound === undefined || state.round.roundNumber < o.expiresAtRound)).flatMap(o => o.ruleModifiers)
    .filter(m => m.definition.rule === 'card.attributes' && m.definition.operation === 'add')
    .flatMap(m => Array.isArray(m.definition.attributes) ? m.definition.attributes.filter((a): a is string => typeof a === 'string') : []);
  const passiveGranted: string[] = [];
  if (runtime && isActiveCardSource(state, cardInstanceId)) {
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
  const borrowedAttributes = isActiveCardSource(state,cardInstanceId)
    ? (runtime?.amakusaDeckLoans ?? []).filter(loan => loan.sourceId === cardInstanceId &&
      loan.controllerId === card.controllerPlayerId && loan.round === state.round.roundNumber).flatMap(loan => loan.attributes)
    : [];
  const effective=[...base,...gained,...passiveGranted,...borrowedAttributes,...conditionalRevealedSourceAttributes(state, cardInstanceId)];
  const transformed=brynMultiplier(state,card)===2
    ? (colorToken
        ? [...effective, colorToken]
        : [...effective.filter(a=>!sameColorTokenAttribute(a,'迅捷')),'力量'])
    : effective;
  return retainedAttackAttributes(state,card,[...new Set(transformed)],battleLocation);
}

/** Reverse/attribute transforms are physical-card state and expire whenever that card leaves board zones. */
export function clearTransientCardTransformState(state: GameState, cardInstanceId: string): void {
  // Direct zone/close writers call this after moving the physical card. Retire only an
  // invalid arm for that card; leave a still-active (including residual) counter and its history alone.
  const counterArms = state.abilityRuntime?.logicalDayCounterArms;
  const counterArm = counterArms?.[cardInstanceId];
  if (counterArms && counterArm && !logicalDayCounterSourceLive(state, counterArm)) {
    delete counterArms[cardInstanceId];
  }
  const cardState = state.abilityRuntime?.cardState[cardInstanceId];
  if (!cardState) return;
  delete cardState.reversed;
  delete cardState.attributeOverrides;
  delete cardState.avalonGrantedAttribute;
  delete cardState.colorTokenAttribute;
  delete cardState.colorTokenExpiresAtRound;
  const retained = retainedSionTerritoryValues(state, cardInstanceId);
  if (retained) cardState.values = retained;
  else delete cardState.values;
  if (state.abilityRuntime) state.abilityRuntime.ongoingEffects = state.abilityRuntime.ongoingEffects.filter(o =>
    o.sourceCardId !== cardInstanceId || !o.ruleModifiers.some(m => m.definition.rule === 'card.attributes' ||
      ['attack.basePower','attack.currentPower'].includes(String(m.definition.rule)) && m.definition.operation === 'multiply'));
}


/** IDs are source-local data keys, never prototype/object traversal instructions. */
export function isStoredCardValueId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/.test(value) &&
    !['__proto__', 'constructor', 'prototype'].includes(value);
}
