import { servantTarget, preferFreeWinModifier } from './evaluators/servant-tactics';
import {JINAKO_ASCENSION_SKIP} from '../ability/jinako-basic-conversion';
import { positionBias, roundPlan } from './timing';
import type { LegalAction } from '../ability/types';
import { decisionContext, type Choice, type Context } from './context';
import { preferColourBurst } from './evaluators/okita-burst';
import { evaluateAction } from './evaluators/action';
import { evaluateBattleSeal, evaluateRidingOffer, evaluateRidingTargets, preferRegularBattlePlay } from './evaluators/battle-plan';
import { preferPublicHowlBurst } from './evaluators/public-howl-burst';
import { evaluateIndependentAction } from './evaluators/class-scoring';
import { evaluateDeploy, locationScore } from './evaluators/deploy';
import { assessRoundRoute, canCompareRoundRoutes } from './evaluators/round-route';
import { evaluateResponse } from './evaluators/response';
import { evaluateResourceAbility, isPrePlayResourceOffer } from './evaluators/resource-plan';
import { evaluatePresenceResponse, matchPresencePower } from './evaluators/presence-concealment';
import { evaluateTarget } from './evaluators/target';
import { evaluateAlternateRulerUse, evaluateRulerTarget, evaluateRulerUse } from './evaluators/ruler-seal';
import { ownAbilityHumanBonus } from './evaluators/team-pressure';
import { createAiRandom } from './prng';
import { computeActionHabitBias, computeRouteHabitBias } from './habit-bias';
import { deriveRecentOwnActionKeys } from './telemetry-codec';
import type { AiDecisionInput, AiDecisionResult, AiPolicy } from './types';
import { automationTargetCandidates, automationTargetMinimum } from './staged-play-continuation';

function evaluate(ctx: Context, offer: LegalAction, compareRoutes: boolean): Choice | undefined {
  switch (offer.type) {
    case 'choose_target': return servantTarget(ctx, offer) ?? evaluateRulerTarget(ctx, offer) ?? evaluateRidingTargets(ctx, offer) ?? evaluateTarget(ctx, offer);
    case 'resolve_response': return evaluatePresenceResponse(ctx,offer) ?? evaluateResponse(ctx,offer);
    case 'decline_this_window': return evaluateResponse(ctx,offer);
    case 'deploy_player':
    case 'normal_move': {
      const baseline = evaluateDeploy(ctx,offer);
      return (compareRoutes ? assessRoundRoute(ctx,offer,baseline.score) : undefined) ?? baseline;
    }
    case 'skip_normal_move': return (compareRoutes
      ? assessRoundRoute(ctx,offer,locationScore(ctx,ctx.self.locationId ?? '',false)+0.5) : undefined) ?? evaluateAction(ctx,offer);
    case 'activate_ability': return preferFreeWinModifier(ctx, offer) ?? evaluateAlternateRulerUse(ctx, offer) ?? evaluateIndependentAction(ctx, offer) ?? evaluateResourceAbility(ctx, offer) ?? evaluateBattleSeal(ctx, offer) ?? evaluateRidingOffer(ctx, offer) ?? evaluateAction(ctx, offer);
    case 'use_ruler_seal_binding': return evaluateRulerUse(ctx,offer) ?? evaluateAction(ctx,offer);
    default: return evaluateAction(ctx, offer);
  }
}

/** A pass is a Session operation, not an interpreter response or a way around mandatory play. */
function offers({ view, playerId, config }: AiDecisionInput) {
  const all = view.legalActions.filter(a => a.type !== 'undo_last_action');
  const targets = all.filter(a => a.type === 'choose_target');
  if (view.pendingDecision || targets.length) return { mandatory: true, actions: targets };
  if (view.responseWindow || all.some(a => a.type === 'resolve_response' || a.type === 'decline_this_window')) {
    return { mandatory: true, actions: all.filter(a =>
      a.type === 'activate_ability' || ((a.type === 'resolve_response' || a.type === 'decline_this_window')
        && (!view.responseWindow || a.windowId === view.responseWindow.id))) };
  }
  const deployment = all.filter(a => a.type === 'deploy_player');
  if (deployment.length) return { mandatory: true, actions: [...deployment,...all.filter(a=>a.type==='activate_ability'&&a.abilityId===JINAKO_ASCENSION_SKIP)] };
  const movement = all.filter(a => a.type === 'skip_normal_move' || a.type === 'normal_move');
  if (movement.length) return { mandatory: true, actions: movement };
  const staged = view.stagedAttacks?.some(s => s.playerId === playerId && s.cards.length);
  const regular = all.filter(a => ['play_card','stage_attack_card','confirm_staged_attack',
    'cancel_staged_attack','complete_empty_regular_play'].includes(a.type));
  if (staged || view.actionTurn?.regularPlay === 'pending' || regular.some(a => a.type !== 'play_card')) {
    const resources = config.difficulty !== 'novice' && !staged && view.actionTurn?.regularPlay === 'pending'
      ? all.filter(a => a.type === 'activate_ability' && isPrePlayResourceOffer(a)) : [];
    return { mandatory: true, actions: regular.length ? [...regular, ...resources] : all };
  }
  return { mandatory: false, actions: all };
}

function canPass({ playerId, view, matchView }: AiDecisionInput): boolean {
  return playerId === matchView.priorityPlayerId && !matchView.outcome && !view.waitingLabel
    && ['preparation','advance','action','battle'].includes(view.phase)
    && !matchView.directives.some(d => d.status === 'pending' && d.kind === 'host_adjudicated')
    && (view.phase !== 'action' || !view.actionTurn
      || (view.actionTurn.movement !== 'pending' && view.actionTurn.regularPlay === 'complete'));
}

/** Most commands must be exact offers. Only selections and X payments expand a template. */
function feasible(ctx: Context, offer: LegalAction, { command }: Choice): boolean {
  if (command.type === 'choose_target') {
    if (offer.type !== 'choose_target' || command.decisionId !== offer.decisionId) return false;
    const ids = command.selectedIds;
    const min = automationTargetMinimum(ctx.input.view, offer, ctx.input.playerId);
    const candidates = automationTargetCandidates(ctx.input.view, offer, ctx.input.playerId);
    if (ids.length < min || ids.length > offer.max || new Set(ids).size !== ids.length
        || !ids.every(id => candidates.includes(id))) return false;
    const budget = ctx.input.view.pendingDecision?.playBudget;
    return !budget || ids.reduce((n,id) => n + (budget.costs[id] ?? Infinity), 0) <= budget.mana;
  }
  if (command.type === 'activate_ability' && offer.type === 'activate_ability' && offer.variableCosts?.length) {
    const values = command.variables ?? {};
    return command.abilityId === offer.abilityId && command.cardInstanceId === offer.cardInstanceId
      && Object.keys(values).length === offer.variableCosts.length
      && offer.variableCosts.every(c => {
        const n = values[c.name];
        return n !== undefined && Number.isSafeInteger(n) && n >= c.min && n <= c.max;
      }) && Object.values(values).reduce((a,b) => a+b, 0) <= ctx.self.mana;
  }
  if (command.type === 'deploy_player') {
    const bid = command.terrainBid ?? 0;
    if (!Number.isSafeInteger(bid) || bid < 0 || bid > Math.min(command.maxTerrainBid ?? 0, ctx.self.vp)) return false;
  }
  if (command.type === 'use_ruler_seal_binding') {
    return offer.type === 'use_ruler_seal_binding'
      && command.bindingId === offer.bindingId
      && Object.keys(command).length === 2;
  }
  return command === offer;
}

export class HeuristicPolicy implements AiPolicy {
  // Offline probes use the same scoring path. Never attach private diagnostics to room state.
  inspect(input: AiDecisionInput) {
    const candidates: AiDecisionResult[] = [];
    const decision = this.select(input, candidates);
    return {decision,candidates};
  }

  decide(input: AiDecisionInput): AiDecisionResult {
    return this.select(input);
  }

  private select(input: AiDecisionInput, diagnostics?: AiDecisionResult[]): AiDecisionResult {
    const ctx = decisionContext(input);
    const random = createAiRandom(input.seed, input.seat, input.view.revision);
    const { mandatory, actions } = offers(input);
    const howl=preferPublicHowlBurst(ctx);
    const legalHowl=howl&&actions.find(a=>howl.command===a);
    if (legalHowl && feasible(ctx,legalHowl,howl)) {
      diagnostics?.push(howl);
      return howl;
    }
    const tactic = matchPresencePower(ctx,actions) ?? preferColourBurst(ctx,actions) ?? preferRegularBattlePlay(ctx,actions);
    const compareRoutes = canCompareRoundRoutes(ctx,actions);
    const hasHabitGuidance = Boolean(input.config.habitProfile || input.config.playbookId);
    const recentOwnKeys = hasHabitGuidance
      ? deriveRecentOwnActionKeys(input.view, input.matchView, input.playerId)
      : undefined;
    let best: Choice | undefined;
    for (const offer of actions) {
      const next = tactic?.command === offer ? tactic : evaluate(ctx, offer, compareRoutes);
      if (!next || !Number.isFinite(next.score) || !feasible(ctx, offer, next)) continue;
      if (next.score > -100 && (offer.type==='deploy_player' || offer.type==='normal_move' || offer.type==='skip_normal_move')) {
        const location=offer.type==='skip_normal_move'?ctx.self.locationId:offer.locationId;
        if (location) {
          const deploying=offer.type==='deploy_player';
          const cost=offer.type==='normal_move' ? offer.manaCost??0 : deploying ? offer.entryManaCost??0 : 0;
          next.score+=positionBias(ctx,location,deploying,next.reasonCode.startsWith('route.'))
            +roundPlan(ctx,location,deploying,cost);
          if (hasHabitGuidance && !next.reasonCode.startsWith('route.')) {
            const fighting = location === 'miyama_town' || location === 'shinto';
            next.score += computeRouteHabitBias(ctx, location, cost, ctx.self.totalPower ?? 0, fighting);
          }
        }
      }
      // Only break close choices among already feasible activations.
      if (offer.type==='activate_ability' && next.score>0 && (input.ownServant || input.ownMaster)) {
        if (input.ownServant) {
          const {sources}=input.ownServant;
          const {mana,manaCap,handCount,deckCount}=ctx.self;
          if (sources.mana?.includes(offer.abilityId) && mana<manaCap && mana<4) next.score+=0.35;
          else if (sources.draw?.includes(offer.abilityId) && handCount<3 && deckCount>0) next.score+=0.25;
          else if (sources.copy?.includes(offer.abilityId) && ctx.rivals.length && ctx.gap>=0) next.score+=0.3;
        }
        next.score += ownAbilityHumanBonus(ctx, offer.abilityId);
      }
      if (hasHabitGuidance && next.score > -100) {
        next.score += computeActionHabitBias(ctx, offer, recentOwnKeys);
      }
      next.score += (random() * 2 - 1) * ctx.weights.noiseLevel;
      diagnostics?.push(next);
      if (!best || next.score > best.score) best = next;
    }
    if (!mandatory && canPass(input) && (!best || best.score <= 0)) {
      best = { command:{type:'pass_turn'}, reasonCode:'action.save', score:0 };
      diagnostics?.push(best);
    }
    if (!best) throw new Error('No feasible projected command for this AI decision');
    return { ...best, ...(ctx.intent?.dialogue ? {dialogue:ctx.intent.dialogue} : {}) };
  }
}
