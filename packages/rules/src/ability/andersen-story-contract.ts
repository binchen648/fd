import type { RuleNode } from './types';

export const ANDERSEN_STORY = 'servant.andersen.skill.sc-andersen-2';
export const STORY_RESIDUAL = 'sc-andersen-2.story-residual';
export const BASE_VP_RULE = 'vp.gain_from_base';
export const BASIC_LUCK_RULE = 'card.basic_special_luck';

export function isStoryModifier(mod: RuleNode): boolean {
  const scope = mod.scope as RuleNode | undefined;
  return ((mod.rule === BASE_VP_RULE && mod.operation === 'forbid') ||
          (mod.rule === BASIC_LUCK_RULE && mod.operation === 'add')) &&
    !!scope && Object.keys(scope).length === 1 && scope.subject === 'controller' &&
    Object.keys(mod).every(key => ['rule','operation','scope'].includes(key));
}
