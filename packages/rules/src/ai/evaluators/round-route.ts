import { coverageValue, teamHumans } from './team-pressure';
import type { LegalAction } from '../../ability/types';
import { resolveStandardRoundEnd } from '../../core/elimination-resolver';
import type { LocationId } from '../../schema/location';
import type { Choice, Context } from '../context';
import { computeRouteHabitBias } from '../habit-bias';
import { isIndependentActionSafeLocation, safeIndependentActionMana } from './class-scoring';
import { projectedAttackPower } from './deploy';
import { battleRiskWeights, battleSealOpportunityCost, exposedInvestmentCost, laterPressureCount, manaOpportunityCost, ownBattleSealAllowance, predictRivalPower, requiresLateSurvivalReason, visibleAttackPower } from './battle-pressure';

type Route = Extract<LegalAction,{type:'deploy_player'|'normal_move'|'skip_normal_move'}>;
type Player = Context['self'];
type Case = -1 | 0 | 1; // Conservative / central / upside for this seat.
const fields = ['miyama_town','shinto'] as const;
const keepCount: Readonly<Record<number,number>> = {8:4,9:3,10:2};

function routeLocation(ctx: Context, action: Route): LocationId | undefined {
  return (action.type === 'skip_normal_move' ? ctx.self.locationId : action.locationId) as LocationId | undefined;
}
function isRoute(a: LegalAction): a is Route {
  return a.type === 'deploy_player' || a.type === 'normal_move' || a.type === 'skip_normal_move';
}

/** Do not compare a baseline score for an expansion route to a Grail/survival score for a base route. */
export function canCompareRoundRoutes(ctx: Context, actions: readonly LegalAction[]): boolean {
  const facts = ctx.input.matchView.publicRouteFacts;
  if (ctx.novice || !facts || ctx.input.view.extraPlayerPresences?.length) return false;
  const routes = actions.filter(isRoute);
  return routes.length > 0 && routes.every(route => {
    const loc = routeLocation(ctx,route);
    return !!loc && !!facts.locations[loc];
  });
}

type HandLine = {power:number;mana:number};
export function projectedHandLines(ctx: Context, spendable: number, location: string): HandLine[] {
  const {playDiagnostics,playSummary} = ctx.input.view;
  const slots = playSummary ? Math.max(0,Math.min(3,playSummary.attackAllowance-playSummary.attacksDeclaredThisRound)) : 2;
  const attacks = playDiagnostics && new Set(playDiagnostics.filter(d=>d.playKind==='attack' &&
    d.destinationZone==='attack_area' && !d.faceDown &&
    (!d.reasonCode || (ctx.input.view.phase === 'advance' && d.reasonCode === 'illegal_timing' &&
      ctx.cards.get(d.cardInstanceId)?.zone === 'hand'))).map(d=>d.cardInstanceId));
  const known = ctx.input.view.cards.filter(c=>(c.controllerPlayerId ?? c.ownerPlayerId) === ctx.self.id &&
    (c.zone==='hand' || (attacks && c.zone==='skill')) && !c.requiredAdditionalPlay && !c.faceDown &&
    (!attacks || attacks.has(c.instanceId)) &&
    c.currentPower != null && Number.isFinite(c.currentPower) &&
    c.currentManaCost != null && Number.isFinite(c.currentManaCost) && c.currentManaCost >= 0 &&
    c.currentManaCost <= spendable)
    .map(c => ({ mana: c.currentManaCost!, power: projectedAttackPower(ctx, c, location) }))
    .sort((a,b)=>b.power-a.power || a.mana-b.mana);
  // Retain cheap alternatives even when an expanded hand contains many expensive attacks.
  const pool = known.length<=24 ? known : [...known.slice(0,16),
    ...known.slice(16).sort((a,b)=>a.mana-b.mana).slice(0,8)];
  const layers=Array.from({length:slots+1},()=>new Map<number,number>());
  layers[0]!.set(0,0);
  for (const card of pool) {
    // Descending depth ensures a zero-cost card is used at most once.
    for (let depth=slots;depth>0;depth--) {
      const next=layers[depth]!;
      for (const [spent,power] of layers[depth-1]!) {
        const cost=spent+card.mana;
        if (cost<=spendable) next.set(cost,Math.max(next.get(cost)??-Infinity,power+card.power));
      }
    }
  }
  const frontier=new Map<number,number>();
  for (const layer of layers) for (const [cost,power] of layer)
    frontier.set(cost,Math.max(frontier.get(cost)??-Infinity,power));
  let best=-Infinity;
  const out:HandLine[]=[];
  for (const [mana,power] of [...frontier.entries()].sort((a,b)=>a[0]-b[0])) {
    if(power>best){out.push({power,mana});best=power;}
  }
  return out.length ? out : [{power:0,mana:0}];
}
function terrainPower(ctx: Context, location: string, playerId: string, arriving: boolean): number {
  const slots = ctx.input.view.terrainSlots?.[location];
  if (!slots) return 0;
  const own = slots.occupants.reduce((sum,id,index)=>sum+(id === playerId ? (slots.bonuses[index] ?? 0) : 0),0);
  return own || (arriving ? (slots.bonuses[slots.occupants.indexOf(null)] ?? 0) : 0);
}

export function assessRoundRoute(ctx: Context, route: Route, localScore: number): Choice | undefined {
  const { input,self,weights } = ctx;
  const facts = input.matchView.publicRouteFacts;
  const location = routeLocation(ctx,route);
  if (ctx.novice || !facts || !location || !facts.locations[location] || !facts.activePlayerIds.includes(self.id) ||
      input.view.extraPlayerPresences?.length) return;
  const bid = route.type === 'deploy_player' ? (route.terrainBid ?? 0) : 0;
  if (bid > 0 && bid >= self.vp) return; // Retain the previous no-last-VP preference.
  const mana = route.type === 'normal_move' ? (route.manaCost ?? 0) : 0;
  const active = new Set(facts.activePlayerIds);
  const participants = input.view.players.filter(p=>active.has(p.id));
  if (participants.length !== active.size) return;
  const round = input.view.round;
  const pressured = keepCount[round] !== undefined && participants.length > keepCount[round]!;
  const atFinal = round === 11;
  const fighting = fields.some(f => f === location);
  const workshopSources = location === 'magic_workshop' && route.type === 'deploy_player'
    ? input.workshopTerritorySources ?? 0 : 0;
  const ownReady = input.view.actionTurn?.regularPlay === 'complete';
  const nonCombatSkill = isIndependentActionSafeLocation(location) ? safeIndependentActionMana(ctx,mana) : undefined;
  const lines: Array<HandLine & {skillVp?:number}> = !fighting || ownReady ? [{power:0,mana:0}]
    : projectedHandLines(ctx,self.mana-mana,location);
  if (nonCombatSkill !== undefined) lines.push({power:0,mana:nonCombatSkill,skillVp:3});
  const maxSeals = fighting ? ownBattleSealAllowance(ctx,true) : 0;
  const myTerrain = terrainPower(ctx,location,self.id,route.type==='deploy_player');
  const ownInPlace = location === self.locationId && self.totalPower != null && Number.isFinite(self.totalPower);
  const ownBase = ownInPlace ? self.totalPower! : myTerrain;
  const shown = visibleAttackPower(input.view.cards);
  const rivalPower = (p: Player, field: string, scenario: Case) =>
    predictRivalPower(p,terrainPower(ctx,field,p.id,false)+(shown.get(p.id) ?? 0),scenario < 0 ? 'pressure' : scenario === 0 ? 'central' : 'upside',
      input.laterActionPlayerIds?.includes(p.id));
  const laterThreats = fighting ? laterPressureCount(ctx,participants.filter(p=>p.id!==self.id && p.locationId===location)) : 0;

  const humans=teamHumans(ctx).filter(p=>active.has(p.id));
  const coverage=coverageValue(ctx,location,ownBase+Math.max(0,...lines.map(l=>l.power)));
  const forecast = (scenario: Case, line: HandLine & {skillVp?:number}, seals: number) => {
    const pos = (p: Player) => p.id === self.id ? location : p.locationId;
    const gains = new Map<string,number>(participants.map(p=>[
      p.id, pos(p) === 'recon' ? facts.locations.recon?.reconVp ?? 0 : 0,
    ]));
    if (workshopSources || line.skillVp) gains.set(self.id, (gains.get(self.id) ?? 0) + 2*workshopSources + (line.skillVp ?? 0));
    // Before every rival deploys, allow at least a public map reward as a pressure-case estimate.
    const highestVisibleRoute = Math.max(0,...Object.values(facts.locations).map(row=>
      Math.max(row?.reconVp ?? 0,(row?.competitionVp ?? 0)+(row?.eventVp ?? 0))));
    for (const p of participants) if (p.id !== self.id && !pos(p) && scenario !== 1)
      gains.set(p.id,scenario < 0 ? highestVisibleRoute : Math.min(2,highestVisibleRoute));
    let miyamaWinners: string[] = [];
    let ownShare=0;
    for (const field of fields) {
      const projected = facts.locations[field];
      if (!projected) continue;
      const crowd = participants.filter(p=>pos(p) === field);
      const powers = crowd.filter(p=>!p.effectDefeated).map(p=>({id:p.id,
        power:p.id === self.id ? ownBase+line.power+2*seals : rivalPower(p,field,scenario),
      }));
      const best = Math.max(...powers.map(p=>p.power));
      const winners = powers.filter(row=>row.power === best).map(row=>row.id);
      if (!winners.length) continue;
      if (field === 'miyama_town') miyamaWinners=winners;
      // No VP from an unrevealed card, no personal bonuses guessed from private identity.
      const pool = projected.eventVp + (crowd.length > 1 ? projected.competitionVp ?? 0 : 0);
      // An unresolved event can change the combat itself; do not certify this seat's gain in that scenario.
      if (projected.eventVpIncomplete && scenario < 0 && winners.includes(self.id)) {
        if (field === 'miyama_town') miyamaWinners = miyamaWinners.filter(id=>id!==self.id);
        for (const id of winners) if (id !== self.id) gains.set(id,Math.ceil(pool/winners.length));
        continue;
      }
      for (const id of winners) gains.set(id,Math.ceil(pool/winners.length)+(id===self.id ? 2*seals : 0));
      if (winners.includes(self.id)) ownShare=1/winners.length;
    }
    const estimates = participants.map(p=>({id:p.id,status:'active' as const,pseudoVp:p.pseudoVp ?? 0,
      vp:Math.max(0,p.vp+(gains.get(p.id) ?? 0)-(p.id===self.id ? bid : 0)),
    }));
    // Value allied scoring and denial only in advanced games with active humans.
    let gain = (gains.get(self.id) ?? 0)-bid;
    if (humans.length && !atFinal) {
      for (const [id,vp] of gains) if (id!==self.id)
        gain+=vp*(humans.some(p=>p.id===id) ? -1.4 : 0.4);
    }
    if (!pressured && !atFinal) return { gain, success:false, deficit:0, ownShare };
    const result = resolveStandardRoundEnd(estimates,round,miyamaWinners);
    if (humans.length && pressured) {
      for (const id of result.eliminatedPlayerIds)
        gain+=humans.some(p=>p.id===id) ? 12 : -6;
    }
    const success = atFinal ? result.outcome?.kind === 'winner' && result.outcome.winnerPlayerId === self.id
      : !result.eliminatedPlayerIds.includes(self.id);
    const mine = estimates.find(row=>row.id===self.id)!.vp + (atFinal ? 0 : self.pseudoVp ?? 0);
    const bar = atFinal ? Math.max(...estimates.map(row=>row.vp)) : result.cutoffVp ?? mine;
    return { gain, success, deficit:Math.max(0,bar-mine), ownShare };
  };

  const resources = location === 'magic_workshop' && route.type === 'deploy_player'
    ? Math.min(4+workshopSources,self.manaCap-self.mana)*0.9*weights.manaConservation : 0;
  const routeHabitBias = computeRouteHabitBias(ctx, location, mana, ownBase, fighting);
  const evaluate = (line:HandLine & {skillVp?:number},seals:number) => {
    const safe=forecast(-1,line,seals), likely=forecast(0,line,seals), upside=forecast(1,line,seals);
    const [a,b,c]=battleRiskWeights(laterThreats);
    const gain=a*safe.gain + b*likely.gain + c*upside.gain;
    const winShare=a*safe.ownShare + b*likely.ownShare + c*upside.ownShare;
    const winChance=a*Number(safe.ownShare>0) + b*Number(likely.ownShare>0) + c*Number(upside.ownShare>0);
    const pressureScore=(safe.success ? 4 : 0) + (likely.success ? 2 : 0) + (upside.success ? 1 : 0);
    const cost=manaOpportunityCost(ctx,mana+line.mana)+battleSealOpportunityCost(ctx,seals);
    const utility=gain*1.35*weights.vpGreed + resources - cost - exposedInvestmentCost(laterThreats,winChance,cost)
      + Math.max(-8,Math.min(8,localScore))*0.12 + routeHabitBias;
    const deficit=(safe.deficit+2*likely.deficit+upside.deficit)/4;
    // A safe Independent Action route that clears all three forecasts does
    // not need a battle win. Keep it above speculative combat utility and
    // seat noise, without changing the scoring of any uncertified escape.
    const safeExit = pressured && !fighting && (line.skillVp ?? 0) > 0 && pressureScore === 7 ? 50 : 0;
    const score=pressured || atFinal ? pressureScore*100-Math.min(9,deficit)*8+utility+safeExit : utility;
    return {score,winShare,pressureScore};
  };
  let score=-Infinity;
  for (const line of lines) {
    const baseline=evaluate(line,0);
    score=Math.max(score,baseline.score);
    // Forecast a continuation, not a new command. Do not buy extra VP with
    // seals if no result improves, and prefer the first worthwhile rescue.
    for (let seals=1;seals<=maxSeals;seals++) {
      const candidate=evaluate(line,seals);
      const betterGoal=candidate.pressureScore>baseline.pressureScore;
      if ((!betterGoal && candidate.winShare<=baseline.winShare+0.001) ||
          (requiresLateSurvivalReason(ctx,seals) && !betterGoal)) continue;
      if (candidate.score>baseline.score+0.45) {
        score=Math.max(score,candidate.score);
        break;
      }
    }
  }
  return { command:route, score:score+coverage, reasonCode:atFinal?'route.grail':pressured?'route.survival':'route.economy' };
}
