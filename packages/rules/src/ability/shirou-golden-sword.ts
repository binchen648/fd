import type { AuthoringAbility } from './types';

export const SHIROU_SWORD = 'master.shirou-emiya.skill.ascension';
export const SHIROU_SWORD_CLIMAX = 'shirou.golden-sword.climax';
export const SHIROU_SWORD_AURA = 'shirou.golden-sword.basic-power';
export const SHIROU_SWORD_AURA_EFFECT = 'shirou_golden_sword_basic_power';

export function isShirouSwordAura(a: AuthoringAbility): boolean {
  const [effect] = a.effects;
  return a.id === SHIROU_SWORD_AURA && a.kind === 'passive' &&
    a.activation.trigger === 'while_active' && Object.keys(a.activation).length === 1 &&
    a.effects.length === 1 && effect?.type === SHIROU_SWORD_AURA_EFFECT && Object.keys(effect).length === 1 &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.creates.length &&
    !a.ruleModifiers.length && !a.bindings?.length &&
    [a.lifecycle,a.limit,a.visibility].every(value=>Object.keys(value).length===0) &&
    Object.entries(a.responseWindow).every(([key,value])=>
      (key==='order'&&value==='turn_order')||(key==='passBehavior'&&value==='decline_this_window')) &&
    a.execution.mode==='automatic' && !a.execution.allowedOperations.length;
}
