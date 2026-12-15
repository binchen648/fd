import type { GameState } from '../schema/game';
import { dropWitchEventBoost } from './witch-paid-event-power';
import type { CardInstance } from '../schema/card';

export const ATTACK_ENTRY_RECEIPT_PREFIX = 'neutral-attack-entry:';
type EntryKind = 'join' | 'activate';
const key = (kind:EntryKind,card:CardInstance) =>
  ATTACK_ENTRY_RECEIPT_PREFIX + JSON.stringify([kind,card.instanceId,card.definitionId,card.controllerPlayerId]);

/** Write only at an explicit successful join or activation, never at cleanup/relocation or projection. */
export function recordAttackEntry(state:GameState,card:CardInstance,kind:EntryKind):void {
  const runtime=state.abilityRuntime;
  if (!runtime || !Object.keys(runtime.pack.eventRules??{}).length || card.zone!=='attack_area') return;
  dropWitchEventBoost(state,{attack:card.instanceId});
  runtime.abilityUsage[key(kind,card)]=state.round.roundNumber;
}

export function hasCurrentRoundAttackEntry(state:GameState, card:CardInstance, allowActivation:boolean):boolean {
  const runtime=state.abilityRuntime;
  if (!runtime) return false;
  const round=state.round.roundNumber;
  return runtime.attackPlayFacts?.some(f=>f.round===round&&f.instanceId===card.instanceId&&
    f.definitionId===card.definitionId&&f.playerId===card.controllerPlayerId)===true ||
    runtime.abilityUsage[key('join',card)]===round ||
    allowActivation&&runtime.abilityUsage[key('activate',card)]===round;
}
