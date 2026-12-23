import type { AuthoringAbility } from './types';
const str = (v: unknown) => typeof v === 'string' ? v : '';
export const RYUUNOSUKE = 'master.ryuunosuke';
export const RYUUNOSUKE_SERIAL = RYUUNOSUKE + '.skill.s1';
export const RYUUNOSUKE_ART = RYUUNOSUKE + '.skill.s2';
export const RYUUNOSUKE_DEPLOY = 'ryuunosuke.serial.workshop-deploy';
export const RYUUNOSUKE_WIN = 'ryuunosuke.serial.battle-win';

/** Only the two printed triggers may route to this owned, provisioned card. */
export function isRyuunosukeArtActivation(a: AuthoringAbility): boolean {
  const [effect] = a.effects;
  if (a.kind !== 'forced_trigger' || a.effects.length !== 1 ||
      effect?.type !== 'activate_card_by_id' || effect.definitionId !== RYUUNOSUKE_ART ||
      Object.keys(effect).length !== 2 || Object.keys(a.activation).length !== 1 ||
      a.targets.length || a.cost.length || a.creates.length || a.ruleModifiers.length || a.bindings?.length ||
      Object.keys(a.lifecycle).length || Object.keys(a.limit).length || Object.keys(a.visibility).length ||
      a.execution.mode !== 'automatic' || a.execution.allowedOperations.length ||
      Object.entries(a.responseWindow).some(([key,value])=>
        !(key==='order' && value==='turn_order') && !(key==='passBehavior' && value==='decline_this_window'))) return false;
  if (a.id === RYUUNOSUKE_WIN) return a.activation.trigger === 'after_controller_wins_battle' && a.conditions.length===0;
  const [location] = a.conditions;
  return a.id === RYUUNOSUKE_DEPLOY && a.activation.trigger === 'after_player_deployed_to_location' &&
    a.conditions.length===1 && location?.type==='event_location_is' &&
    location.locationId==='magic_workshop' && Object.keys(location).length===2;
}

export function isActivateCardByIdTrigger(a: AuthoringAbility): boolean {
  if (isRyuunosukeArtActivation(a)) return true;
  if (a.kind !== 'forced_trigger' || str(a.activation.trigger) !== 'after_controller_first_loses_battle') return false;
  if (a.conditions.length || a.targets.length || a.cost.length || a.creates.length || a.effects.length !== 1) return false;
  const [effect] = a.effects;
  return str(effect?.type) === 'activate_card_by_id' && typeof effect?.definitionId === 'string' && effect.definitionId.length > 0;
}
