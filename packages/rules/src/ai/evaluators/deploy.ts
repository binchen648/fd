import type { DeployPlayerAction, NormalMoveAction } from '../../ability/types';
import type { Card, Choice, Context } from '../context';

export function attributes(card: Card, ctx?: Context): readonly string[] {
  const own = ctx?.input.ownCardFacts?.[card.instanceId];
  if (own) return own.attributes;
  if (card.declaredAttribute) return [card.declaredAttribute];
  const values = card.attributeOverrides ?? card.temporaryAttack?.attributes;
  if (values) return values;
  const id = card.definitionId ?? '';
  if (id.includes('strength')) return ['力量'];
  if (id.includes('agility')) return ['迅捷'];
  if (id.includes('magecraft')) return ['魔术'];
  return [];
}

/** Only the owner's visible cards are used to estimate situation synergy. */
export function situationBonus(ctx: Context, card: Card, location?: string): number {
  if (ctx.novice || !['miyama_town','shinto'].includes(location ?? '')) return 0;
  const tags = attributes(card, ctx).map(tag => tag === '敏捷' ? '迅捷' : tag);
  const effects = ctx.input.matchView.currentSituation?.effects ?? [];
  let bonus = 0;
  for (const effect of effects) {
    if (effect.kind !== 'power' || effect.status !== 'active') continue;
    if (tags.some(tag => effect.label.startsWith(tag))) bonus += Number(effect.label.match(/\+(\d+)/)?.[1] ?? 1);
  }
  return bonus;
}

/** Bounded estimate for known ordinary color modifiers; not a play/settlement authority. */
export function projectedAttackPower(ctx: Context, card: Card, location?: string): number {
  const canonical = (tag: string) => tag === '敏捷' ? '迅捷' : tag;
  const tags = attributes(card, ctx).map(canonical);
  const rules = location === 'miyama_town' || location === 'shinto'
    ? ctx.input.matchView.publicRouteFacts?.locations[location]?.publicCardPower : undefined;
  const event = ctx.novice || (!ctx.input.ownCardFacts?.[card.instanceId] && tags.length === 0) ? 0 : (rules ?? []).reduce((sum, rule) => {
    const matches = tags.includes(canonical(rule.targetTag));
    return sum + (matches !== (rule.condition === 'lacks_attribute') ? rule.value : 0);
  }, 0);
  return (card.currentPower ?? 0) + situationBonus(ctx, card, location) + event;
}

export function locationScore(ctx: Context, location: string, deploying: boolean): number {
  const { input, self, weights, opponents, intent, climax } = ctx;
  const effects = input.matchView.currentSituation?.effects ?? [];
  const closed = effects.some(e => e.status === 'active' && e.id.endsWith(':entry:' + location));
  if (closed) return -1000;
  const crowd = opponents.filter(p => p.locationId === location);
  const preferred = intent?.preferredLocations?.includes(location) ? 2 : 0;
  if (location === 'magic_workshop') {
    if (!deploying) return preferred; // moving into the workshop gives no deployment mana
    return preferred + Math.min(4, self.manaCap - self.mana) * weights.manaConservation
      + (self.mana < 4 ? 1 : 0) - (climax ? 3 : 0);
  }
  if (location === 'recon') return preferred + 2 * weights.vpGreed + (self.handCount < 2 ? 2 : 0);
  const slots = input.view.terrainSlots?.[location];
  const terrain = deploying && slots ? slots.bonuses.find((_, index) => !slots.occupants[index]) ?? 0 : 0;
  const bonuses = input.view.cards.filter(c => c.ownerPlayerId === self.id && c.zone === 'hand')
    .map(card => situationBonus(ctx, card, location)).sort((a,b) => b-a);
  const extras = effects.filter(e => e.kind === 'event' && e.id.endsWith(':event:' + location))
    .reduce((sum, e) => sum + Number(e.label.match(/\+(\d+)/)?.[1] ?? 1), 0);
  const danger = ctx.advanced ? Math.max(0, ...crowd.map(p => (p.totalPower ?? 0) - (self.totalPower ?? 0))) / 4 : 0;
  return preferred + 3 * weights.aggression + (climax ? 2 : 0) + terrain * 0.7
    + (bonuses[0] ?? 0) + (bonuses[1] ?? 0) + extras * weights.vpGreed
    - crowd.length * (1.8 - weights.riskTolerance) - danger;
}

export function evaluateDeploy(ctx: Context, action: DeployPlayerAction | NormalMoveAction): Choice {
  const moving = action.type === 'normal_move';
  let score = locationScore(ctx, action.locationId, !moving);
  if (moving) {
    score -= (action.manaCost ?? 0) * ctx.weights.manaConservation;
  } else {
    // Each bid is its own offer in the Session. Never synthesize a non-enumerated bid.
    const bid = action.terrainBid ?? 0;
    if (bid > 0) {
      const contested = ctx.opponents.some(p => p.locationId === action.locationId);
      score += contested ? 2 * ctx.weights.aggression : 0;
      score -= bid * ctx.weights.vpGreed + (bid >= ctx.self.vp ? 100 : 0);
    }
  }
  return { command: action, reasonCode: moving ? 'move.position' : 'deploy.position', score };
}
