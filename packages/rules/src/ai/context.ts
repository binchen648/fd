import type { AbilityPlayerView } from '../ability/types';
import { mergeIntent, strategyProfile } from './profiles';
import type { AiDecisionInput, AiDecisionResult } from './types';

export function decisionContext(input: AiDecisionInput) {
  const { view, playerId } = input;
  const self = view.players.find(p => p.id === playerId);
  if (!self || self.seat !== input.seat) throw new Error('AI seat and projected player must match');
  const intent = input.intent?.round === view.round ? input.intent : undefined;
  const weights = mergeIntent(strategyProfile(input.config, self.servantPackage?.class ?? input.ownServant?.class), intent);
  const opponents = view.players.filter(p => p.id !== playerId && !p.effectDefeated);
  const ownPower = self.totalPower ?? 0;
  const rivals = opponents.filter(p => self.locationId && p.locationId === self.locationId);
  const gap = Math.max(0, ...rivals.map(p => p.totalPower ?? 0)) - ownPower;
  const cards = new Map(view.cards.map(card => [card.instanceId, card]));
  return { input, self, intent, weights, opponents, rivals, gap, cards,
    novice: input.config.difficulty === 'novice', advanced: input.config.difficulty === 'advanced',
    climax: view.round >= 9 };
}

export type Context = ReturnType<typeof decisionContext>;
export type Card = AbilityPlayerView['cards'][number];
export type Choice = AiDecisionResult & { score: number };
