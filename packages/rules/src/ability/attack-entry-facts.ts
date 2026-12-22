import type { GameState } from '../schema/game';
import { dropWitchEventBoost } from './witch-paid-event-power';
import type { CardInstance } from '../schema/card';

export const ATTACK_ENTRY_RECEIPT_PREFIX = 'neutral-attack-entry:';
type EntryKind = 'join' | 'activate';
const key = (kind:EntryKind,card:CardInstance) =>
  ATTACK_ENTRY_RECEIPT_PREFIX + JSON.stringify([kind,card.instanceId,card.definitionId,card.controllerPlayerId]);

/** Write only at an explicit successful join or activation, never at cleanup/relocation or projection. */
function recordAttackEntry(state:GameState,card:CardInstance,kind:EntryKind):void {
  const runtime=state.abilityRuntime;
  if (!runtime || !Object.keys(runtime.pack.eventRules??{}).length || card.zone!=='attack_area') return;
  dropWitchEventBoost(state,{attack:card.instanceId});
  runtime.abilityUsage[key(kind,card)]=state.round.roundNumber;
}

export function recordAttackActivation(state:GameState, card:CardInstance):void {
  recordAttackEntry(state,card,'activate');
}

/** Eligibility, costs, visibility and post-join effects belong to the original rule.
 * An existing mover may perform source-zone cleanup; special pools have their own prerequisites. */
export function joinAttackArea(state:GameState, card:CardInstance,
  options:{controllerId?:string; move?:()=>number}={}):number {
  if (card.zone==='attack_area' || !state.cards.includes(card) ||
      (options.controllerId!==undefined && !state.players.some(player=>player.id===options.controllerId))) return 0;
  if (options.move) {
    if (options.move()!==1) return 0;
    if ((card as CardInstance).zone!=='attack_area') throw new Error('Attack join mover did not enter the attack area');
  } else card.zone='attack_area';
  if (options.controllerId!==undefined) card.controllerPlayerId=options.controllerId;
  recordAttackEntry(state,card,'join');
  return 1;
}

/** A newly generated physical entity enters directly; never replay an existing entity's creation. */
export function joinGeneratedAttack(state:GameState, card:CardInstance):void {
  if (!card.generatedBy || !state.cards.some(c=>c.instanceId===card.generatedBy) || card.zone!=='attack_area' ||
      state.cards.some(c=>c.instanceId===card.instanceId))
    throw new Error('Invalid generated attack entry');
  state.cards.push(card);
  recordAttackEntry(state,card,'join');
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
