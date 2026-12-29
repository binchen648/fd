import { timingById } from '../roster';
import { burstBias } from '../timing';
import type { ActivateAbilityAction, LegalAction } from '../../ability/types';
import type { Choice, Context } from '../context';
import { locationScore, situationBonus } from './deploy';
import { shouldParticipate } from './participation';

function ability(ctx: Context, action: ActivateAbilityAction): Choice | undefined {
  const { self, climax, gap, weights } = ctx;
  const variables: Record<string, number> = {};
  const costs = action.variableCosts ?? [];
  let remaining = self.mana - costs.reduce((sum, c) => sum + c.min, 0);
  if (remaining < 0) return undefined;
  const desired = climax || ctx.advanced ? Math.max(1, gap + 1) : 1;
  const reserve = climax ? 0 : Math.ceil(weights.manaConservation * 2);
  for (const cost of costs) {
    if (cost.min < 0 || cost.max < cost.min || !Number.isSafeInteger(cost.min) || !Number.isSafeInteger(cost.max)) return undefined;
    const extra = Math.max(0, Math.min(remaining - reserve, cost.max - cost.min, Math.ceil(desired) - cost.min));
    variables[cost.name] = cost.min + extra;
    remaining -= extra;
  }
  const recovery = /mana.recover|recover.mana|restore.mana|gain.mana/i.test(action.abilityId);
  const seal = /command[-_.]?(spell|seal)/i.test(action.abilityId);
  const combat = /battle|power|combat|boost|attack|mana.burst/i.test(action.abilityId);
  let score = 1 + weights.aggression / 2;
  if (action.abilityId.endsWith('sc-shuten-1.place-banquet') ||
      (action.abilityId.endsWith('sc-ozymandias-1.place-temple') &&
       ['shinto','miyama_town'].includes(self.locationId ?? '') && ctx.rivals.length)) score += 4;
  if (!seal && !recovery && ctx.input.view.phase === 'action') {
    const tag=timingById[ctx.cards.get(action.cardInstanceId)?.definitionId??''];
    const powerSkill=tag==='burst' || tag==='allIn' || tag==='gift' || tag==='combo';
    const timing=burstBias(ctx,action.cardInstanceId);
    if (self.locationId==='magic_workshop') {
      if (powerSkill && /power|boost|mana.burst/i.test(action.abilityId)) score-=12;
    } else if (timing>0 || combat || powerSkill) score+=timing;
  }
  if (combat && !shouldParticipate(ctx)) score -= 8;
  if (seal && !climax) score -= 3 * weights.manaConservation;
  if (recovery) score += self.mana < 4 && self.mana < self.manaCap ? 4 : -4;
  if (self.masterCardId==='master.rin') {
    if (action.abilityId==='rin.gem.gandr') {
      score=ctx.rivals.length && ctx.gap>=0 && ['miyama_town','shinto'].includes(self.locationId??'') ? 3 : -4;
    }
    if (action.abilityId==='rin.gem.mana') score=self.mana<Math.min(8,self.manaCap)?3:-4;
    if (action.abilityId==='rin.gem.exchange') score=self.handCount>=2 && !ctx.rivals.length ? 0.5 : -4;
  }
  // An available seal is not a reason to move again or keep boosting an uncontested field.
  if (action.abilityId === 'command-spell.free-move') score = -5;
  if (seal && combat && (ctx.rivals.length === 0 || gap < 0)) score = -5;
  return { command: costs.length ? { ...action, variables } : action, score, reasonCode:'action.ability' };
}

type Action = Exclude<LegalAction, { type: 'choose_target' | 'deploy_player' | 'normal_move' | 'resolve_response' | 'decline_this_window' }>;

export function evaluateAction(ctx: Context, action: Action): Choice | undefined {
  const { self, weights, climax } = ctx;
  const choice = (score: number, reasonCode: string) => ({command: action, score, reasonCode});
  switch (action.type) {
    case 'confirm_staged_attack': return choice(100, 'action.confirm');
    case 'complete_empty_regular_play': return choice(100, 'action.empty');
    case 'cancel_staged_attack': return choice(-100, 'action.cancel');
    case 'undo_last_action': return undefined;
    case 'skip_normal_move': return choice(locationScore(ctx, self.locationId ?? '', false) + 0.5, 'action.hold');
    case 'use_ruler_seal_binding': return { command: { type: 'use_ruler_seal_binding', bindingId: action.bindingId }, score: ctx.rivals.length && ctx.gap >= 0 ? 1 : -1, reasonCode: 'action.seal' };
    case 'activate_ability': return ability(ctx, action);
    case 'stage_attack_card':
    case 'play_card': {
      const card = ctx.cards.get(action.cardInstanceId);
      const conversion=action.basicAttackConversion?ctx.input.view.basicAttackConversionQuotes?.find(q=>q.cardInstanceId===action.cardInstanceId&&q.target===action.basicAttackConversion):undefined;
      const cost = action.cremationMode==='additional'?(card?.cremationAdditionalManaCost??Number.POSITIVE_INFINITY):(conversion?.mana ?? card?.currentManaCost ?? 0);
      const power = (conversion?.power??card?.currentPower ?? 1) + (card ? situationBonus(ctx, card, self.locationId) : 0);
      const save = weights.manaConservation * (climax ? 0.25 : self.mana <= cost + 2 ? 1.4 : 0.65);
      const faceUp = 1 + power * weights.aggression - cost * save;
      const bluff = weights.bluffFaceDown + (climax ? -1 : 0)
        + (self.masterCardId==='master.iliya' && !climax && self.mana<self.manaCap ? 0.7 : 0);
      const visible = faceUp + burstBias(ctx, action.cardInstanceId);
      const quiet = self.locationId==='magic_workshop' && !card?.requiredAdditionalPlay;
      const score = (action.faceDown ? bluff : quiet ? Math.min(visible,bluff-5) : visible) - (shouldParticipate(ctx) ? 0 : 12);
      return choice(score, action.faceDown ? 'action.bluff' : 'action.play');
    }
  }
}
