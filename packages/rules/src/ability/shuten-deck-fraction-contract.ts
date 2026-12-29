import type { AuthoringAbility } from './types';
import { node } from './authoring-value-readers';

export const SHUTEN_DECK_EFFECT='remove_top_starting_deck_fraction_and_defeat_if_empty';
export const SHUTEN_SOURCE='servant.shuten.skill.sc-shuten-3';
export function isShutenDeckFraction(a:AuthoringAbility,id:string):boolean {
  const t=a.targets[0],e=a.effects[0],c=node(t?.count);
  return id===SHUTEN_SOURCE && a.id==='sc-shuten-3.bone-collector' && a.kind==='phase_action' &&
    a.activation.phase==='combat' && a.activation.opens==='controller_combat_action_window' &&
    a.activation.requiresSourceState==='active' && Object.keys(a.activation).length===3 &&
    a.execution.mode==='automatic' && ![a.cost,a.conditions,a.creates,a.ruleModifiers].some(x=>x.length) &&
    a.targets.length===1 && t?.type==='player' && t.selector==='engaged_opponents' && t.id==='engaged-opponent' &&
    c.min===1 && c.max===1 && Object.keys(c).length===2 && Object.keys(t).length===4 &&
    a.effects.length===1 && e?.type===SHUTEN_DECK_EFFECT && e.target==='engaged-opponent' && Object.keys(e).length===2;
}
