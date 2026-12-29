import { burstBias } from '../timing';
import type { ActivateAbilityAction, LegalAction, PlayCardAction, StageAttackCardAction } from '../../ability/types';
import { EACH_VERIFIED_WIN_SEAL } from '../../ability/seal-runtime-contract';
import { resolveStandardRoundEnd } from '../../core/elimination-resolver';
import type { Choice, Context } from '../context';
import { independentActionId, isIndependentActionSafeLocation } from './class-scoring';
import { projectedAttackPower } from './deploy';
import { isLeadingHuman } from './team-pressure';
import { battleRiskWeights, battleSealOpportunityCost, exposedInvestmentCost, laterPressureCount, manaOpportunityCost, ownBattleSealAllowance, predictRivalPower, requiresLateSurvivalReason, type RiskBand, visibleAttackPower } from './battle-pressure';

type Pick = PlayCardAction | StageAttackCardAction;
const battleSeal = 'command-spell.power-victory';
const scenarios: readonly RiskBand[] = ['pressure','central','upside'];

function battlefield(ctx: Context, allowPending = false) {
  const { view, matchView } = ctx.input;
  const location = ctx.self.locationId;
  const facts = matchView.publicRouteFacts;
  if (ctx.novice || view.phase !== 'action' || view.responseWindow || (!allowPending && view.pendingDecision) ||
      view.extraPlayerPresences?.length || !facts || (location !== 'miyama_town' && location !== 'shinto')) return;
  const reward = facts.locations[location];
  if (!reward || !facts.activePlayerIds.includes(ctx.self.id)) return;
  const foes = ctx.rivals.filter(p => facts.activePlayerIds.includes(p.id));
  const publicAttackPower = visibleAttackPower(view.cards);
  const base = (player: Context['self'], at: 'miyama_town' | 'shinto' = location) => {
    if (player.totalPower !== undefined) return player.totalPower;
    const terrain = view.terrainSlots?.[at];
    const terrainPower = terrain?.occupants.reduce((power, id, index) =>
      power + (id === player.id ? terrain.bonuses[index] ?? 0 : 0), 0) ?? 0;
    return terrainPower + (publicAttackPower.get(player.id) ?? 0);
  };
  const parallelByBand = new Map<RiskBand,ParallelPayouts>();
  return { location, foes, reward, facts, base, parallelByBand, laterThreats:laterPressureCount(ctx,foes) };
}

type Field = NonNullable<ReturnType<typeof battlefield>>;
type ParallelPayouts = { gains: Map<string,number>; miyamaWinners: string[] };

/** Project only the public payout races outside the seat's current battlefield. */
function parallelPayouts(ctx: Context, field: Field, players: readonly Context['self'][], band: RiskBand): ParallelPayouts {
  const gains = new Map<string, number>();
  const recon = field.facts.locations.recon?.reconVp ?? 0;
  for (const p of players) if (p.locationId === 'recon') gains.set(p.id,recon);
  let miyamaWinners: string[] = [];
  const elsewhere = field.location === 'miyama_town' ? 'shinto' : 'miyama_town';
  const reward = field.facts.locations[elsewhere];
  if (!reward) return { gains, miyamaWinners };

  const crowd = players.filter(p=>p.locationId===elsewhere);
  const powers = crowd.filter(p=>!p.effectDefeated).map(p=>({ id:p.id,
    power:predictRivalPower(p,field.base(p,elsewhere),band,ctx.input.laterActionPlayerIds?.includes(p.id)),
  }));
  const high = Math.max(...powers.map(p=>p.power));
  const winners = powers.filter(p=>p.power===high).map(p=>p.id);
  if (winners.length) {
    const share = Math.ceil((reward.eventVp + (crowd.length>1 ? reward.competitionVp ?? 0 : 0))/winners.length);
    for (const id of winners) gains.set(id,share);
    if (elsewhere==='miyama_town' && !(reward.eventVpIncomplete && band==='pressure')) miyamaWinners=winners;
  }
  return { gains, miyamaWinners };
}

function forecastBattle(ctx: Context, field: Field, power: number, seals: number, independentActions = 0) {
  const { self, weights } = ctx;
  const round = ctx.input.view.round;
  const active = new Set(field.facts.activePlayerIds);
  const players = ctx.input.view.players.filter(p => active.has(p.id));
  const keep = ({ 8: 4, 9: 3, 10: 2 } as Record<number, number>)[round];
  const reservedVp = 2 * ctx.input.matchView.directives.filter(d =>
    (d.label === 'normalized_command_spell_victory' || d.label === EACH_VERIFIED_WIN_SEAL) && d.controllerId === self.id &&
    d.payload?.round === round && !d.payload?.settled).length;
  const pressure = round === 11 || (keep !== undefined && players.length > keep);
  const pool = field.reward.eventVp + (field.foes.length ? field.reward.competitionVp ?? 0 : 0);
  const bands=battleRiskWeights(field.laterThreats);
  return scenarios.reduce((value, band, i) => {
    const weight=bands[i]!;
    const rivals = field.foes.map(p => ({ id:p.id, power:predictRivalPower(p,field.base(p),band,
      ctx.input.laterActionPlayerIds?.includes(p.id)) }));
    const high = Math.max(power, ...rivals.map(p => p.power));
    const wins = high === power;
    const winners = [...(wins ? [self.id] : []), ...rivals.filter(p => p.power === high).map(p => p.id)];
    const uncertain = field.reward.eventVpIncomplete && band === 'pressure';
    const share = uncertain ? 0 : Math.ceil(pool / winners.length);
    const battleGain = wins && !uncertain ? share + reservedVp + seals * 2 : 0;
    const humanThreatVp = !uncertain && ctx.advanced && ctx.input.humanOpponentIds?.length
      ? field.foes.reduce((sum, foe) =>
          winners.includes(foe.id) && ctx.input.humanOpponentIds!.includes(foe.id)
            ? sum + share * (isLeadingHuman(ctx, foe) ? 1.25 : 0.85)
            : sum, 0)
      : 0;
    const exposed = independentActions > 0 && field.foes.length > 0 && (!wins || uncertain);
    const claimed = Math.min(independentActions,Math.max(0,(ctx.input.optionalActionsRemaining ?? 2)-seals));
    const gain = Math.max(-self.vp,battleGain + 3*claimed - (exposed ? 5*independentActions : 0));
    let objective = 0;
    if (pressure && players.length === active.size) {
      let parallel = field.parallelByBand.get(band);
      if (!parallel) {
        parallel = parallelPayouts(ctx,field,players,band);
        field.parallelByBand.set(band,parallel);
      }
      const ranked = players.map(p => ({
        id: p.id, status: 'active' as const, pseudoVp:p.pseudoVp ?? 0,
        vp: p.vp + (p.id === self.id ? gain : winners.includes(p.id) ? share : parallel.gains.get(p.id) ?? 0),
      }));
      const miyamaWinners = field.location === 'miyama_town' ? (uncertain ? [] : winners) : parallel.miyamaWinners;
      const resolved = resolveStandardRoundEnd(ranked, round, miyamaWinners);
      const met = round === 11 ? resolved.outcome?.kind === 'winner' && resolved.outcome.winnerPlayerId === self.id
        : !resolved.eliminatedPlayerIds.includes(self.id);
      objective = met ? 16 : 0;
    }
    return {
      score: value.score + weight * ((gain - humanThreatVp) * 1.6 * weights.vpGreed + objective),
      winShare: value.winShare + (wins && !uncertain ? weight / winners.length : 0),
      winChance: value.winChance + (wins && !uncertain ? weight : 0),
      objectiveChance: value.objectiveChance + (objective > 0 ? weight : 0),
    };
  }, { score: 0, winShare: 0, winChance: 0, objectiveChance: 0 });
}

/** Forecast a resource detour without executing it or predicting a draw. */
export function assessPrePlayPower(ctx: Context, current: number, after?: number) {
  const field = battlefield(ctx);
  if (!field?.foes.length || field.reward.eventVpIncomplete) return;
  const base = field.base(ctx.self);
  const before = forecastBattle(ctx,field,base+current,0);
  const ready = field.foes.every(p => p.totalPower !== undefined) && field.laterThreats === 0;
  const gap = Math.max(...field.foes.map(p=>field.base(p))) - base - current;
  if (after === undefined)
    return { needsRefill: ready && gap >= 0 && gap <= 4, buysResult: false };
  const next = forecastBattle(ctx,field,base+after,0);
  const buysResult = next.objectiveChance > before.objectiveChance + 0.001 ||
    (next.winShare > before.winShare + 0.001 && next.score - before.score > 1);
  return { needsRefill: false, buysResult };
}

function expectedReturn(ctx: Context, field: Field, power: number, seals: number) {
  return forecastBattle(ctx, field, power, seals).score;
}

type PlayForecast = {
  score: number;
  winChance: number;
  objectiveChance: number;
  sealCost: number;
};

function bestSealContinuation(ctx: Context, field: Field, power: number, max: number, independentActions = 0) {
  const baseline = forecastBattle(ctx, field, power, 0, independentActions);
  for (let n = 1; n <= max; n++) {
    const forecast = forecastBattle(ctx, field, power + 2 * n, n, independentActions);
    const betterBattle = forecast.winShare > baseline.winShare + 0.001;
    const betterObjective = forecast.objectiveChance > baseline.objectiveChance + 0.001;
    if ((!betterBattle && !betterObjective) || (requiresLateSurvivalReason(ctx,n) && !betterObjective)) continue;
    const cost=battleSealOpportunityCost(ctx,n);
    const gain = forecast.score - baseline.score - cost - exposedInvestmentCost(field.laterThreats,forecast.winChance,cost);
    if (gain > 0.45) return { score: baseline.score + gain, gain, winChance:forecast.winChance,
      objectiveChance: forecast.objectiveChance, sealCost: cost };
  }
  return { score: baseline.score, gain: 0, winChance:baseline.winChance,
    objectiveChance: baseline.objectiveChance, sealCost: 0 };
}

function quote(ctx: Context, location: string | undefined, pick: Pick) {
  const c = ctx.cards.get(pick.cardInstanceId);
  if(pick.basicAttackConversion){
    const conversion=ctx.input.view.basicAttackConversionQuotes?.find(q=>q.cardInstanceId===pick.cardInstanceId&&q.target===pick.basicAttackConversion);
    return c&&conversion?{power:conversion.power,mana:conversion.mana}:undefined;
  }
  // Special declarations, payment variants and extra slots are not a two-card quote.
  if (!c || (c.controllerPlayerId ?? c.ownerPlayerId) !== ctx.self.id ||
      !['hand','skill'].includes(c.zone) || c.requiredAdditionalPlay || pick.declaredAttribute ||
      Object.keys(pick).some(key => !['type','cardInstanceId','faceDown','slotKind','cremationMode'].includes(key))) return;
  if (pick.faceDown) return { power: 0, mana: 0 };
  if (c.currentPower == null || c.currentManaCost == null || !Number.isFinite(c.currentPower) ||
      !Number.isFinite(c.currentManaCost) || c.currentManaCost < 0) return;
  const cost=pick.cremationMode==='additional'?c.cremationAdditionalManaCost:c.currentManaCost;
  if(cost===undefined||cost===null||!Number.isFinite(cost)||cost<0)return;
  return { power: projectedAttackPower(ctx, c, location), mana: cost };
}

/** Compare confirmation with up to two optional ordinary hand attacks.
 * For now only the owner-visible native basic face is safe to classify as an
 * ordinary candidate; do not infer the quota of additional skills or special payments. */
function preferOptionalBasicAttack(ctx: Context, field: Field, actions: readonly LegalAction[], staged: readonly (PlayCardAction & {slotKind?: 'ordinary' | 'additional'})[], remaining: number): Choice | undefined {
  // Additional spending requires a known current battlefield, not a speculative opponent hand.
  if (!field.foes.length || field.reward.eventVpIncomplete || field.laterThreats > 0 ||
      field.foes.some(p => p.totalPower === undefined || !Number.isFinite(p.totalPower)) || remaining <= 2 || staged.length < 2 ||
      staged.length >= remaining || staged.some(p => p.slotKind !== 'ordinary') ||
      !actions.some(a => a.type === 'confirm_staged_attack')) return;
  const { view, ownCardFacts } = ctx.input;
  const candidates = actions.filter((a): a is StageAttackCardAction => {
    if (a.type !== 'stage_attack_card' || a.faceDown || a.declaredAttribute || !ownCardFacts?.[a.cardInstanceId]?.basic ||
        staged.some(p => p.cardInstanceId === a.cardInstanceId)) return false;
    const c = ctx.cards.get(a.cardInstanceId);
    return !!c && c.zone === 'hand' && !!c.definitionId && !c.faceDown && !c.temporaryAttack && !c.grantedRulesText &&
      !c.requiredAdditionalPlay && c.ownerPlayerId === ctx.self.id && c.controllerPlayerId === ctx.self.id &&
      !!view.playDiagnostics?.some(d => d.cardInstanceId === a.cardInstanceId && !d.faceDown &&
        d.playKind === 'attack' && d.destinationZone === 'attack_area');
  });
  // Bound pair evaluation to at most 276 distinct pairs.
  if (!candidates.length || candidates.length > 24) return;
  const quotes = staged.map(p => quote(ctx, field.location, p));
  if (quotes.some(q => !q || !Number.isFinite(q.power))) return;
  const paid = quotes.reduce((sum,q) => sum + q!.mana, 0);
  if (paid > ctx.self.mana) return;
  const power = quotes.reduce((sum,q) => sum + q!.power, field.base(ctx.self));
  const independent = staged.filter(p => !p.faceDown && independentActionId(ctx.cards.get(p.cardInstanceId),ctx.self.id)).length;
  const sealAllowance = ownBattleSealAllowance(ctx,true);
  const before = bestSealContinuation(ctx,field,power,sealAllowance,independent);
  const netValue = (forecast: PlayForecast, mana: number) => {
    const cost = manaOpportunityCost(ctx,mana);
    return forecast.score - cost - exposedInvestmentCost(field.laterThreats,forecast.winChance,cost);
  };
  const baseline = netValue(before,paid);
  const epsilon = 1e-6;
  let best: { action: StageAttackCardAction; objective: number; value: number } | undefined;
  const options = candidates.flatMap(action => {
    const q = quote(ctx,field.location,action);
    if (!q || !Number.isFinite(q.power) || q.power <= 0 || paid + q.mana > ctx.self.mana) return [];
    const handValue = Math.min(60,Math.max(0,ctx.cards.get(action.cardInstanceId)?.currentPower ?? 0))*0.035;
    return [{action,...q,handValue}];
  });
  type Option = typeof options[number];
  const forecasts = new Map<number,PlayForecast>();
  const consider = (first: Option, second?: Option) => {
    const cost = paid + first.mana + (second?.mana ?? 0);
    if (cost > ctx.self.mana) return;
    const total = power + first.power + (second?.power ?? 0);
    let after = forecasts.get(total);
    if (!after) {
      after = bestSealContinuation(ctx,field,total,sealAllowance,independent);
      forecasts.set(total,after);
    }
    const objectiveGain = after.objectiveChance > before.objectiveChance + epsilon;
    if (after.objectiveChance + epsilon < before.objectiveChance || (!objectiveGain && after.score <= before.score + epsilon)) return;
    const value = netValue(after,cost) - first.handValue - (second?.handValue ?? 0);
    if (!objectiveGain && value <= baseline + epsilon) return;
    if (!best || after.objectiveChance > best.objective + epsilon ||
        (Math.abs(after.objectiveChance-best.objective) <= epsilon && value > best.value + epsilon))
      best = { action:first.action, objective:after.objectiveChance, value };
  };
  // A pair can cross a threshold neither card reaches alone. Send only the
  // first legal command and re-evaluate the new offers before spending again.
  for (const option of options) consider(option);
  if (remaining - staged.length >= 2) {
    for (let i=0;i<options.length;i++) for (let j=i+1;j<options.length;j++) {
      const first=options[i]!, second=options[j]!;
      if (first.action.cardInstanceId !== second.action.cardInstanceId) consider(first,second);
    }
  }
  return best ? { command:best.action, reasonCode:'battle.optional-ordinary-play', score:120 } : undefined;
}

/** Rank one offered step by bounded two-slot continuations. The engine revalidates every next step. */
export function preferRegularBattlePlay(ctx: Context, actions: readonly LegalAction[]): Choice | undefined {
  const field = battlefield(ctx);
  const { view } = ctx.input;
  const { self } = ctx;
  const turn = view.actionTurn;
  const plays = view.playSummary;
  const safe = !ctx.novice && !view.extraPlayerPresences?.length && isIndependentActionSafeLocation(self.locationId);
  if ((!field && !safe) || self.effectDefeated || turn?.regularPlay !== 'pending' || turn.movement === 'pending' || !plays) return;
  const staged = view.stagedAttacks?.find(s => s.playerId === self.id)?.cards ?? [];
  const remaining = plays.attackAllowance - plays.attacksDeclaredThisRound;
  // Extra allowance does not turn the opening pair into optional plays.
  const stagedCremation = staged.some(p => p.cremationMode === 'additional');
  const offeredCremation = actions.some(a => a.type === 'stage_attack_card' && a.cremationMode === 'additional');
  if (!stagedCremation && !offeredCremation && remaining > 2 && staged.length >= 2) {
    return field ? preferOptionalBasicAttack(ctx,field,actions,staged,remaining) : undefined;
  }
  if (remaining < 1 || staged.filter(p => p.cremationMode !== 'additional').length > remaining || staged.some(p => p.slotKind === 'additional' && p.cremationMode !== 'additional')) return;
  // Append-only offers can appear beside ordinary follow-ups after the first
  // staging. They do not fill either ordinary slot and need a separate quote.
  const stages = actions.filter((a): a is StageAttackCardAction => a.type === 'stage_attack_card' &&
    !ctx.cards.get(a.cardInstanceId)?.requiredAdditionalPlay);
  const location=field?.location ?? self.locationId;
  if (safe && ![...staged,...actions].some(a=>(a.type==='stage_attack_card' || a.type==='play_card') &&
      !a.faceDown && independentActionId(ctx.cards.get(a.cardInstanceId),self.id))) return;
  if (stages.length > 48 || stages.some(p => !quote(ctx, location, p))) return;
  type Move = Pick | Extract<LegalAction,{type:'confirm_staged_attack'}>;
  type Line = { action: Move; value: number; investment: number; objectiveChance: number };
  const portfolio: { conserve?: Line; score?: Line; cutoff?: Line } = {};
  const forecast = new Map<string, PlayForecast>();
  const epsilon = 1e-6;
  const betterValue = (line: Line, incumbent: Line) =>
    line.value > incumbent.value + epsilon ||
    (Math.abs(line.value - incumbent.value) <= epsilon && line.investment < incumbent.investment);
  const assess = (action: Move, picks: readonly Pick[]) => {
    const ids = new Set(picks.map(p => p.cardInstanceId));
    if (ids.size !== picks.length) return;
    const quotes = picks.map(p => quote(ctx, location, p));
    if (quotes.some(q => !q)) return;
    const mana = quotes.reduce((n, q) => n + q!.mana, 0);
    if (mana > self.mana) return;
    const power = quotes.reduce((n, q) => n + q!.power, 0);
    const manaCost = manaOpportunityCost(ctx,mana);
    // Small power term breaks otherwise equal lines, not enough to buy needless overkill.
    const independentActions = picks.filter(p => !p.faceDown && independentActionId(ctx.cards.get(p.cardInstanceId),self.id)).length;
    const key = `${power}:${independentActions}`;
    let projected = forecast.get(key);
    if (projected === undefined) {
      projected = field
        ? bestSealContinuation(ctx,field,field.base(self)+power,ownBattleSealAllowance(ctx,true),independentActions)
        : {score:3*Math.min(independentActions,ctx.input.optionalActionsRemaining ?? 2)*1.6*ctx.weights.vpGreed,
          winChance:1,objectiveChance:0,sealCost:0};
      forecast.set(key, projected);
    }
    // At safe locations power is worthless this round; save paid mana and preserve
    // stronger hand cards when the mandatory play offers a choice.
    const handPowerSpent = picks.reduce((n,p) => {
      const c=ctx.cards.get(p.cardInstanceId);
      return n + (c?.zone==='hand' ? Math.max(0,c.currentPower ?? 0) : 0);
    },0);
    const insurance = exposedInvestmentCost(field?.laterThreats ?? 0,projected.winChance,manaCost);
    // With native ordering, retain scarce hand strength when two lines buy the same outcome.
    const tiebreak = field && !ctx.input.laterActionPlayerIds ? Math.min(30,power)*0.055 : -Math.min(60,handPowerSpent)*0.035;
    // Keep the forecast dominant. Only reward late spending that can win.
    const timing = picks.reduce((sum,p) => {
      if (p.faceDown || independentActionId(ctx.cards.get(p.cardInstanceId),self.id)) return sum;
      const bias = burstBias(ctx,p.cardInstanceId);
      return sum + (bias > 0 && !projected.winChance ? 0 : bias * 0.24);
    },0);
    const value = projected.score - manaCost - insurance + tiebreak + timing;
    const line = { action, value, objectiveChance: projected.objectiveChance,
      investment: manaCost + projected.sealCost + Math.min(60,handPowerSpent)*0.035 };
    if (!portfolio.conserve || line.investment < portfolio.conserve.investment - epsilon ||
        (Math.abs(line.investment - portfolio.conserve.investment) <= epsilon && betterValue(line,portfolio.conserve)))
      portfolio.conserve = line;
    if (!portfolio.score || betterValue(line,portfolio.score)) portfolio.score = line;
    if (line.objectiveChance > 0 && (!portfolio.cutoff ||
        line.objectiveChance > portfolio.cutoff.objectiveChance + epsilon ||
        (Math.abs(line.objectiveChance - portfolio.cutoff.objectiveChance) <= epsilon && betterValue(line,portfolio.cutoff))))
      portfolio.cutoff = line;
  };
  const confirm = actions.find(a => a.type === 'confirm_staged_attack');
  if (confirm) assess(confirm, staged);
  if (!staged.length) {
    // A directly offered attack is a legal one-card batch. Other play_card
    // commands (for example setup cards) do not complete regular play.
    for (const a of actions) {
      if (a.type === 'play_card' && view.playDiagnostics?.some(d =>
        d.cardInstanceId === a.cardInstanceId && d.faceDown === Boolean(a.faceDown) &&
        d.playKind === 'attack' && d.destinationZone === 'attack_area')) assess(a, [a]);
    }
    const ordinary=stages.filter(a=>a.cremationMode!=='additional');
    const additional=stages.filter(a=>a.cremationMode==='additional');
    if (remaining === 1) {
      for (const a of ordinary) if (!a.faceDown) {
        assess(a,[a]);for(const extra of additional)assess(extra,[a,extra]);
      }
    } else for (const a of ordinary) for (const b of ordinary) {
      if (a !== b && (!a.faceDown || !b.faceDown)) {
        assess(a,[a,b]);for(const extra of additional)assess(extra,[a,b,extra]);
      }
    }
  } else if (staged.length===1) {
    const ordinary=stages.filter(a=>a.cremationMode!=='additional');
    if(stagedCremation) {
      if(remaining===1)for(const a of ordinary)if(!a.faceDown)assess(a,[...staged,a]);
      if(remaining>=2)for(const a of ordinary)for(const b of ordinary)if(a!==b&&(!a.faceDown||!b.faceDown))assess(a,[...staged,a,b]);
    } else if(remaining>=2)for(const a of ordinary)assess(a,[...staged,a]);
    else for(const a of stages.filter(a=>a.cremationMode==='additional'))assess(a,[...staged,a]);
  } else if(staged.length===2) {
    for(const a of stages.filter(a=>stagedCremation?remaining>=2&&a.cremationMode!=='additional':a.cremationMode==='additional'))assess(a,[...staged,a]);
  }
  const { conserve, score, cutoff } = portfolio;
  if (!conserve || !score) return;
  // Take a real improvement in survival/final-win bands over nominal points.
  // Otherwise do not spend extra mana or hand strength on a marginal edge when
  // a later opponent can still raise the price. A tie can be the scoring line.
  const threshold = field?.laterThreats ? 0.45 : epsilon;
  const best = cutoff && cutoff.objectiveChance > score.objectiveChance + epsilon
    ? cutoff
    : conserve.objectiveChance + epsilon >= score.objectiveChance && score.value <= conserve.value + threshold
      ? conserve : score;
  return { command: best.action, reasonCode: safe ? 'class.safe-independent-plan' : 'battle.plan-play', score: 120 };
}

function preservesConcealment(ctx: Context, field: Field, power: number) {
  const seen = ctx.input.view.presenceConcealment;
  if (!seen?.sourceCardIds.some(id => {
    const card = ctx.cards.get(id);
    return card && !card.faceDown && ['attack_area','field'].includes(card.zone);
  }) || field.foes.some(p => p.totalPower === undefined)) return false;
  const leaders = field.foes.filter(p => p.totalPower! > power);
  return leaders.length > 0 && field.foes.some(p => p.totalPower === power) &&
    new Set(leaders.map(p => p.totalPower)).size === 1 &&
    leaders.every(p => !seen.knownImmunePlayerIds.includes(p.id));
}

export function evaluateBattleSeal(ctx: Context, action: ActivateAbilityAction): Choice | undefined {
  if (action.abilityId !== battleSeal || ctx.novice) return;
  const choice = (score: number, reasonCode: string) => ({ command: action, score, reasonCode });
  const field = battlefield(ctx);
  if (!field) return;
  if (ctx.self.effectDefeated || ctx.input.view.actionTurn?.regularPlay !== 'complete')
    return choice(-6, 'battle.save-seal');
  const power = field.base(ctx.self);
  if (preservesConcealment(ctx, field, power)) return choice(-6, 'battle.save-seal');
  const plan = bestSealContinuation(ctx,field,power,ownBattleSealAllowance(ctx));
  if (plan.gain > 0.45) return choice(6 + plan.gain, 'battle.spend-seal');
  return choice(-6, 'battle.save-seal');
}

const mountSummon = /^sc-[a-z0-9-]+\.mount-summon$/;

export function evaluateRidingOffer(ctx: Context, action: ActivateAbilityAction): Choice | undefined {
  if (ctx.novice || !mountSummon.test(action.abilityId)) return;
  const field = battlefield(ctx);
  if (!field || ctx.input.view.actionTurn?.regularPlay !== 'complete') return;
  const base = field.base(ctx.self);
  // Cheap, potentially eligible ordinary hand cards only. The private selector
  // independently confirms the actual candidates and whether playing helps.
  const previews = ctx.input.view.cards.filter(c => {
    if ((c.controllerPlayerId ?? c.ownerPlayerId) !== ctx.self.id || c.zone !== 'hand' ||
        c.currentManaCost !== 0 || c.currentPower == null) return false;
    const own = ctx.input.ownCardFacts?.[c.instanceId];
    return own ? (own.printedBasePower ?? Infinity) <= 3 :
      (/^basic[.][a-z]+[.][1-3]$/.test(c.definitionId ?? '') || (c.temporaryAttack?.basePower ?? Infinity) <= 3);
  });
  const power = previews.map(c => projectedAttackPower(ctx, c, field.location)).filter(n=>n>0).sort((a,b)=>b-a).slice(0,3).reduce((a,b)=>a+b,0);
  const useful = power > 0 && expectedReturn(ctx, field, base + power, 0) > expectedReturn(ctx, field, base, 0) + 0.4;
  // Open the reversible no-cost offer before committing a seal.
  return { command: action, score: useful ? 40 : -5, reasonCode: useful ? 'battle.riding' : 'battle.save-hand' };
}

export function evaluateRidingTargets(ctx: Context, action: Extract<LegalAction,{type:'choose_target'}>): Choice | undefined {
  const pending = ctx.input.view.pendingDecision;
  if (ctx.novice || pending?.id !== action.decisionId || !mountSummon.test(pending.abilityId ?? '') ||
      action.min !== 0 || action.max > 3 || action.candidates.length > 24) return;
  const field = battlefield(ctx, true);
  if (!field || ctx.self.effectDefeated) return;
  const limit = pending.playBudget?.mana ?? ctx.self.mana;
  const candidates = [...new Set(action.candidates)].flatMap(id => {
    const card = ctx.cards.get(id);
    const mana = pending.playBudget ? pending.playBudget.costs[id] : card?.currentManaCost;
    if (!pending.candidates.includes(id) || !card || (card.controllerPlayerId ?? card.ownerPlayerId) !== ctx.self.id ||
        card.zone !== 'hand' || mana == null || !Number.isFinite(mana) || mana < 0 ||
        card.currentPower == null || !Number.isFinite(card.currentPower)) return [];
    return [{ id, mana, power: projectedAttackPower(ctx, card, field.location) }];
  });
  const baseline = field.base(ctx.self);
  const forecasts = new Map<number, number>();
  const outcomes = (power: number) => {
    const cached = forecasts.get(power);
    if (cached !== undefined) return cached;
    const value = expectedReturn(ctx, field, baseline + power, 0);
    forecasts.set(power, value);
    return value;
  };
  let best = { picks: [] as string[], score: outcomes(0) };
  const visit = (start: number, picks: string[], mana: number, power: number) => {
    const score = outcomes(power) - 0.32 * picks.length -
      mana * (ctx.climax ? 0.26 : 0.78) * ctx.weights.manaConservation;
    if (score > best.score) best = { picks, score };
    if (picks.length >= action.max) return;
    for (let i = start; i < candidates.length; i++) {
      const c = candidates[i]!;
      if (mana + c.mana <= limit) visit(i + 1, [...picks, c.id], mana + c.mana, power + c.power);
    }
  };
  visit(0, [], 0, 0);
  return { command: { type: 'choose_target', decisionId: action.decisionId, selectedIds: best.picks },
    score: 1, reasonCode: best.picks.length ? 'battle.riding-play' : 'battle.save-hand' };
}
