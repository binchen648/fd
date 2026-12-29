import {effectiveCardDefinition} from './temporary-attacks';
import { crownSource } from './ishtar-claim';
import { cardMatchesSourceAttribute } from './color-token';
import { getEffectiveCardAttributes } from './card-instance-state';
import type { GameState } from '../schema/game';
import { isActiveCardSource } from '../core/card-source-state';
import { ANDERSEN_STORY, STORY_RESIDUAL, BASE_VP_RULE, BASIC_LUCK_RULE, isStoryModifier } from './andersen-story-contract';

export { ANDERSEN_STORY, STORY_RESIDUAL, BASE_VP_RULE, BASIC_LUCK_RULE, isStoryModifier } from './andersen-story-contract';

export const LUCK_IDS = ['basic.luck','card.luck','card.cardluck'];
export const GRANTED_LUCK_TEXT = '战斗阶段：你无视【败北】效果。';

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
  const def = r.cardState[instanceId]?.basicAttackConversion?effectiveCardDefinition(state,instanceId):r.pack.cards[c.definitionId];
  return def?.cardType === 'basic_attack' && Array.isArray(def.cardFace.attributes) &&
    def.cardFace.attributes.includes('特殊') && activeStoryRule(state,c.controllerPlayerId,BASIC_LUCK_RULE);
}

export function hasCrownLuck(state: GameState, instanceId: string):boolean {
  if (!state.abilityRuntime?.pack.cards['servant.ishtar.skill.sc-ishtar-1']) return false;
  const c=state.cards.find(card=>card.instanceId===instanceId);
  const crown = c && c.ownerPlayerId===c.controllerPlayerId ? crownSource(state,c.controllerPlayerId) : undefined;
  return !!c && !!crown && !state.abilityRuntime.cardState[instanceId]?.faceDown &&
    cardMatchesSourceAttribute(state, crown.instanceId, getEffectiveCardAttributes(state,instanceId), '特殊');
}

export function matchesLuckName(state: GameState, instanceId: string, definitionId: string): boolean {
  return LUCK_IDS.includes(state.abilityRuntime?.cardState[instanceId]?.basicAttackConversion?effectiveCardDefinition(state,instanceId)?.id??definitionId:definitionId) || hasStoryLuck(state, instanceId) || hasCrownLuck(state,instanceId);
}
