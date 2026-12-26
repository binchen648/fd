import { doHasProcessedEvent } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import type { AuthoringAbility, EffectContext, RuleNode } from './types';
import { effectiveSourceAttribute, sameColorTokenAttribute } from './color-token';
import { isAcceptedMasterAscensionUnlockAbility } from './master-ascension-unlock-capability';

export const MAIYA_ASCENSION = 'master.maiya.skill.ascension';
export const MAIYA_DESSERT_EFFECT = 'maiya_dessert_fanatic' as const;
export const MAIYA_DESSERT_ABILITY = 'maiya.ascension.dessert-fanatic';
export const MAIYA_SUPPORT_SHOT = 'master.maiya.deck.support-shot';
const master = 'master.maiya';

export function containsMaiyaDessertNode(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsMaiyaDessertNode);
  if (!value || typeof value !== 'object') return false;
  const node = value as RuleNode;
  return node.type === MAIYA_DESSERT_EFFECT || Object.values(node).some(containsMaiyaDessertNode);
}

export function acceptsMaiyaDessert(sourceId: string, a: AuthoringAbility): boolean {
  const effect = a.effects[0];
  const keys = Object.keys(a.responseWindow);
  return sourceId === MAIYA_ASCENSION && a.id === MAIYA_DESSERT_ABILITY && a.kind === 'forced_trigger' &&
    Object.keys(a.activation).length === 1 && a.activation.trigger === 'after_master_ascension_unlocked' &&
    a.effects.length === 1 && effect?.type === MAIYA_DESSERT_EFFECT && Object.keys(effect).length === 1 &&
    a.execution.mode === 'automatic' && !a.execution.allowedOperations.length &&
    !a.cost.length && !a.conditions.length && !a.targets.length && !a.creates.length && !a.ruleModifiers.length && !a.bindings?.length &&
    !Object.keys(a.lifecycle).length && !Object.keys(a.limit).length && !Object.keys(a.visibility).length &&
    keys.every(k => k === 'order' && a.responseWindow.order === 'turn_order' ||
      k === 'passBehavior' && a.responseWindow.passBehavior === 'decline_this_window');
}

export function trustedMaiyaDessert(s: GameState, ctx: EffectContext, a: AuthoringAbility): boolean {
  const r = s.abilityRuntime, e = ctx.event, pid = ctx.controllerId;
  const p = s.players.find(p => p.id === pid && p.masterCardId === master && p.status === 'active');
  const host = s.cards.find(c => c.instanceId === ctx.sourceCardId && c.instanceId === 'master-ascension:'+pid+':'+MAIYA_ASCENSION &&
    c.definitionId === MAIYA_ASCENSION && c.ownerPlayerId === pid && c.controllerPlayerId === pid &&
    c.zone === 'skill' && c.visibility.scope === 'public');
  if (!r || !p || !host?.generatedBy || r.cardState[host.instanceId]?.faceDown || !e ||
      e.type !== 'after_master_ascension_unlocked' || e.playerId !== pid || e.sourceCardId !== host.instanceId ||
      !/^master-ascension-unlocked-[1-9][0-9]*$/.test(e.id) || !doHasProcessedEvent(r.processedEvents,e.id) ||
      !acceptsMaiyaDessert(host.definitionId,a)) return false;
  const controlled = s.cards.find(c => c.instanceId === host.generatedBy && c.zone === 'skill' &&
    c.ownerPlayerId === pid && c.controllerPlayerId === pid && c.visibility.scope === 'public');
  const provider = controlled && r.pack.cards[controlled.definitionId], shot = r.pack.cards[MAIYA_SUPPORT_SHOT];
  return provider?.cardType === 'servant_skill' && 'ownerId' in provider && provider.ownerId === p.servantCardId &&
    provider.abilities.some(isAcceptedMasterAscensionUnlockAbility) &&
    shot?.cardType === 'master_skill' && 'ownerId' in shot && shot.ownerId === master &&
    !s.cards.some(c => c.generatedBy === host.instanceId && c.definitionId === MAIYA_SUPPORT_SHOT);
}

export function maiyaDessertCandidates(s: GameState, playerId: string, sourceCardId?: string) {
  const targetAttr = effectiveSourceAttribute(s, sourceCardId, '魔术');
  return s.cards.filter(c => {
    const attributes = s.abilityRuntime?.pack.cards[c.definitionId]?.cardFace.attributes;
    return c.ownerPlayerId === playerId && c.controllerPlayerId === playerId &&
      ['hand','deck','discard'].includes(c.zone) && Array.isArray(attributes) &&
      attributes.some(attr => sameColorTokenAttribute(attr, targetAttr));
  });
}
