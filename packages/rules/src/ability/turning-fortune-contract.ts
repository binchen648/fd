import type {AuthoringAbility} from './types';
import {sameOwnerDeckGrantValue as exact} from './owner-deck-grant';

export const TURNING_FORTUNE_EVENT = 'event.moon_holy_grail.turning_fortune';
export const TURNING_FORTUNE_ACTION = TURNING_FORTUNE_EVENT + '.draw-discard-matching-power';
export const fortuneUseKey = (id:string, playerId:string) => 'neutral-fortune-use:' + id + ':' + playerId;
const neutralActionActivation={phase:'action',opens:'controller_action_window',trigger:'controller_action_window',eventController:'event_player'};
const neutralActionLimit={type:'per_round',uses:1,scope:'this_card'};

/** Exact shared authored event definition; selection/locality remain owned by the event's normal activation gate. */
export function acceptedTurningFortuneDefinition(a:AuthoringAbility|undefined):a is AuthoringAbility {
 return !!a&&a.kind==='phase_action'&&a.execution.mode==='automatic'&&!a.cost.length&&!a.creates.length&&
  !a.conditions.length&&!a.ruleModifiers.length&&a.effects.length===3&&
  exact(a.activation,neutralActionActivation)&&exact(a.limit,neutralActionLimit)&&
  exact(a.lifecycle,{duration:'while_card_active',cleanup:'when_card_leaves_active_area'})&&
  exact(a.effects[0],{type:'draw_cards',count:1})&&
  exact(a.effects[1],{type:'move_card',random:'hand',count:1,scope:{subject:'controller'},to:{zone:'discard'},bind:'discarded',target:'current_hand_pool'})&&a.effects[2]?.type==='branch';
}
