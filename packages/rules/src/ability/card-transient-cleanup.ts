import { retainedSionTerritoryValues } from './sion-class-ex-training-source';
import {logicalDayCounterSourceLive} from './logical-day-cycle';
import type {GameState} from '../schema/game';

export function clearTransientCardTransformStateCore(state: GameState, cardInstanceId: string): void {
  // Direct zone/close writers call this after moving the physical card. Retire only an
  // invalid arm for that card; leave a still-active (including residual) counter and its history alone.
  const counterArms = state.abilityRuntime?.logicalDayCounterArms;
  const counterArm = counterArms?.[cardInstanceId];
  if (counterArms && counterArm && !logicalDayCounterSourceLive(state, counterArm)) {
    delete counterArms[cardInstanceId];
  }
  const cardState = state.abilityRuntime?.cardState[cardInstanceId];
  if (!cardState) return;
  delete cardState.basicAttackConversion;
  delete cardState.reversed;
  delete cardState.attributeOverrides;
  delete cardState.avalonGrantedAttribute;
  delete cardState.colorTokenAttribute;
  delete cardState.colorTokenExpiresAtRound;
  delete cardState.garethOverloadStrengthRound;
  const retained = retainedSionTerritoryValues(state, cardInstanceId);
  if (retained) cardState.values = retained;
  else delete cardState.values;
  if (state.abilityRuntime) state.abilityRuntime.ongoingEffects = state.abilityRuntime.ongoingEffects.filter(o =>
    o.sourceCardId !== cardInstanceId || !o.ruleModifiers.some(m => m.definition.rule === 'card.attributes' ||
      ['attack.basePower','attack.currentPower'].includes(String(m.definition.rule)) && m.definition.operation === 'multiply'));
}
