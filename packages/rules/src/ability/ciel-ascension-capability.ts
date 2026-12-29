import type {GameState} from '../schema/game';
import type {AuthoringAbility} from './types';
import {liveGrantedMasterSource} from './native-master-granted-source';
import {exactKeys,hasDefaultResponse} from './native-master-contracts';

export const CIEL_ASCENSION='master.ciel.skill.ascension';
export const CIEL_STRENGTH_TRAITS='ciel.ascension.strength-traits';
export const CIEL_STRENGTH_MARKER='grant_ciel_strength_attack_traits';
export const CIEL_GRANTED_SOUL_CRUSH='ciel.ascension.granted-soul-crush';

export function isCielStrengthTraits(a:AuthoringAbility):boolean {
  return a.id===CIEL_STRENGTH_TRAITS&&a.kind==='passive'&&exactKeys(a.activation,['trigger'])&&a.activation.trigger==='while_active'&&
    a.effects.length===1&&exactKeys(a.effects[0],['type'])&&a.effects[0]?.type===CIEL_STRENGTH_MARKER&&
    !a.conditions.length&&!a.targets.length&&!a.cost.length&&!a.creates.length&&!a.ruleModifiers.length&&
    !Object.keys(a.limit).length&&!Object.keys(a.visibility).length&&!Object.keys(a.lifecycle).length&&hasDefaultResponse(a)&&
    a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}

/** Reuse exact native Shakespeare grant history and current source eligibility. */
export function cielAscensionStrengthSource(s:GameState,playerId:string) {
  return liveGrantedMasterSource(s,playerId,CIEL_ASCENSION,isCielStrengthTraits);
}
