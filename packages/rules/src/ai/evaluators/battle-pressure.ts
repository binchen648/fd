import type { Context } from '../context';

export type RiskBand = 'pressure' | 'central' | 'upside';
type Player = Context['self'];

/** Index only committed attacks visible to every seat. */
export function visibleAttackPower(cards: Context['input']['view']['cards']): ReadonlyMap<string,number> {
  const power = new Map<string,number>();
  for (const card of cards) {
    if (card.zone !== 'attack_area' || card.publiclyVisible !== true || card.faceDown ||
        typeof card.currentPower !== 'number' || !Number.isFinite(card.currentPower)) continue;
    const id = card.controllerPlayerId ?? card.ownerPlayerId;
    power.set(id,(power.get(id) ?? 0) + card.currentPower);
  }
  return power;
}

/** Only already-public resources. This is a stress range, not an invented enemy command. */
export function predictRivalPower(player: Player, terrain: number, band: RiskBand, canStillAct = false): number {
  if (player.totalPower != null && Number.isFinite(player.totalPower)) {
    // A later seat with a projected board still has conditional public seal headroom.
    const extra = !canStillAct ? 0 : 2*Math.min(band==='pressure'?2:band==='central'?1:0,Math.max(0,player.commandSpells ?? 0));
    return player.totalPower + extra;
  }
  const hand = Math.min(2, Math.max(0, player.handCount));
  const mana = Math.max(0, player.mana);
  const seals = Math.max(0, player.commandSpells ?? 0);
  const swing = band === 'pressure' ? 2 * Math.min(2,seals) : band === 'central' ? 2 * Math.min(1,seals) : 0;
  return terrain + (band === 'pressure' ? hand*5 + Math.min(4,mana)
    : band === 'central' ? hand*3 + Math.min(3,Math.floor(mana/2)) : hand*2) + swing;
}

export function laterPressureCount(ctx: Context, rivals: readonly Player[]): number {
  const later = ctx.input.laterActionPlayerIds;
  if (!later?.length) return 0;
  return rivals.filter(p=>!p.effectDefeated && later.includes(p.id) &&
    (p.totalPower === undefined && (p.handCount>0 || p.mana>=8) || (p.commandSpells ?? 0)>0)).length;
}

export function battleRiskWeights(laterThreats: number): readonly [number,number,number] {
  return laterThreats>=2 ? [0.65,0.28,0.07] : laterThreats===1 ? [0.55,0.35,0.10] : [0.35,0.50,0.15];
}

export function exposedInvestmentCost(laterThreats: number, winChance: number, investment: number): number {
  return laterThreats > 0 ? Math.max(0,1-winChance) * investment * 0.7 : 0;
}

export function ownBattleSealAllowance(ctx: Context, requireSource = false): number {
  if (requireSource && !ctx.input.view.cards.some(c =>
    (c.controllerPlayerId ?? c.ownerPlayerId) === ctx.self.id && c.zone === 'skill' && !c.faceDown &&
    c.definitionId?.endsWith('.command-spell'))) return 0;
  const reserve = ctx.input.view.round < 8 ? 1 : 0;
  return Math.min(3, Math.max(0, ctx.input.optionalActionsRemaining ?? 3),
    Math.max(0, (ctx.self.commandSpells ?? 0)-reserve));
}

export function battleSealOpportunityCost(ctx: Context, count: number): number {
  if (!count) return 0;
  const price = ctx.input.view.round < 8 ? 3.4 : 2.3;
  return (count * price + (count - 1) * 0.8) * Math.max(0.85, ctx.weights.manaConservation);
}

export function manaOpportunityCost(ctx: Context, totalPaid: number): number {
  const late = ctx.input.view.round >= 9;
  const losesGate = !late && totalPaid > 0 && ctx.self.mana >= 8 && ctx.self.mana - totalPaid < 8;
  return (totalPaid * (late ? 0.26 : 0.78) + (losesGate ? 0.8 : 0)) * ctx.weights.manaConservation;
}

export function requiresLateSurvivalReason(ctx: Context, count: number): boolean {
  return ctx.input.view.round >= 8 && count > 0 && count === ctx.self.commandSpells;
}
