import { crownSource } from './ishtar-claim';
import { getEffectiveCardAttributes } from './card-instance-state';
import type { GameState } from '../schema/game';
import type { RuleNode } from './types';
import { isActiveCardSource } from '../core/card-source-state';

export const ANDERSEN_STORY = 'servant.andersen.skill.sc-andersen-2';
export const STORY_RESIDUAL = 'sc-andersen-2.story-residual';
export const BASE_VP_RULE = 'vp.gain_from_base';
export const BASIC_LUCK_RULE = 'card.basic_special_luck';
export const LUCK_IDS = ['basic.luck','card.luck','card.cardluck'];
export const GRANTED_LUCK_TEXT = '战斗阶段：你无视【败北】效果。';

export function isStoryModifier(mod: RuleNode): boolean {
  const scope = mod.scope as RuleNode | undefined;
  return ((mod.rule === BASE_VP_RULE && mod.operation === 'forbid') ||
          (mod.rule === BASIC_LUCK_RULE && mod.operation === 'add')) &&
    !!scope && Object.keys(scope).length === 1 && scope.subject === 'controller' &&
    Object.keys(mod).every(key => ['rule','operation','scope'].includes(key));
}

function activeStoryRule(state: GameState, playerId: string, rule: string): boolean {
  const r = state.abilityRuntime;
  if (!r?.pack.cards[ANDERSEN_STORY]) return false;
  return state.cards.some(c => c.definitionId === ANDERSEN_STORY && c.controllerPlayerId === playerId &&
    !r.cardState[c.instanceId]?.temporaryAttack && isActiveCardSource(state,c.instanceId) &&
    r.pack.cards[ANDERSEN_STORY]!.abilities.some(a => a.id === STORY_RESIDUAL &&
      a.kind === 'residual' && a.activation.trigger === 'while_active' && a.execution.mode === 'automatic' &&
      a.ruleModifiers.some(mod => mod.rule === rule && isStoryModifier(mod))));
}

export function blocksBaseVpGain(state: GameState, playerId: string): boolean {
  return activeStoryRule(state,playerId,BASE_VP_RULE);
}

export function hasStoryLuck(state: GameState, instanceId: string): boolean {
  const r = state.abilityRuntime;
  if (!r?.pack.cards[ANDERSEN_STORY]) return false;
  const c = state.cards.find(card => card.instanceId === instanceId);
  if (!c || c.ownerPlayerId !== c.controllerPlayerId || r.cardState[instanceId]?.temporaryAttack) return false;
  const def = r.pack.cards[c.definitionId];
  return def?.cardType === 'basic_attack' && Array.isArray(def.cardFace.attributes) &&
    def.cardFace.attributes.includes('特殊') && activeStoryRule(state,c.controllerPlayerId,BASIC_LUCK_RULE);
}

export function hasCrownLuck(state: GameState, instanceId: string):boolean {
  if (!state.abilityRuntime?.pack.cards['servant.ishtar.skill.sc-ishtar-1']) return false;
  const c=state.cards.find(card=>card.instanceId===instanceId);
  return !!c && c.ownerPlayerId===c.controllerPlayerId && !!crownSource(state,c.controllerPlayerId) &&
    !state.abilityRuntime.cardState[instanceId]?.faceDown && getEffectiveCardAttributes(state,instanceId).includes('特殊');
}

export function matchesLuckName(state: GameState, instanceId: string, definitionId: string): boolean {
  return LUCK_IDS.includes(definitionId) || hasStoryLuck(state, instanceId) || hasCrownLuck(state,instanceId);
}
