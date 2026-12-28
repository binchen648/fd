import type { LegalAction, StageAttackCardAction } from '../../ability/types';
import type { Choice, Context } from '../context';

type PlayOffer = Extract<LegalAction, {type:'stage_attack_card' | 'play_card' | 'confirm_staged_attack'}>;
type Pick = { cardInstanceId: string; faceDown?: boolean; declaredAttribute?: string };

function quote(ctx: Context, pick: Pick) {
  const card = ctx.cards.get(pick.cardInstanceId);
  if (!card || pick.declaredAttribute || card.requiredAdditionalPlay) return;
  const power = pick.faceDown ? 0 : card.currentPower;
  const mana = pick.faceDown ? 0 : card.currentManaCost;
  if (power == null || mana == null || !Number.isFinite(power) || !Number.isFinite(mana) || mana < 0) return;
  return { power, mana };
}

/** Estimate only same-field, already published power; send one offered command, then recompute. */
export function matchPresencePower(ctx: Context, offers: LegalAction[]): Choice | undefined {
  const { view } = ctx.input;
  const facts = view.presenceConcealment;
  const { id, locationId, totalPower, mana } = ctx.self;
  if (!facts?.sourceCardIds.length || facts.playerId !== id || ctx.novice || view.phase !== 'action' ||
      view.actionTurn?.regularPlay !== 'pending' || view.actionTurn.movement === 'pending' ||
      !['miyama_town','shinto'].includes(locationId ?? '') || totalPower == null ||
      !Number.isFinite(totalPower) || view.extraPlayerPresences?.length) return;

  const peers = view.players.filter(p => p.id !== id && p.locationId === locationId);
  if (peers.length < 2 || peers.some(p => p.totalPower == null || !Number.isFinite(p.totalPower))) return;
  const peak = Math.max(...peers.map(p => p.totalPower!));
  const leaders = peers.filter(p => p.totalPower === peak);
  if (leaders.every(p => p.effectDefeated) ||
      leaders.some(p => facts.knownImmunePlayerIds.includes(p.id))) return;
  const belowPeak = peers.filter(p => p.totalPower! < peak);
  if (!belowPeak.length) return;
  const target = Math.max(...belowPeak.map(p => p.totalPower!));
  if (!belowPeak.some(p => p.totalPower === target && !p.effectDefeated)) return;

  if (ctx.advanced && ctx.input.humanOpponentIds?.some(id=>belowPeak.some(p=>p.id===id && p.totalPower===target && !p.effectDefeated)) &&
      !leaders.some(p=>ctx.input.humanOpponentIds?.includes(p.id))) return;
  const staged = view.stagedAttacks?.find(p => p.playerId === id)?.cards ?? [];
  if (staged.length > 1 || staged.some(p => p.slotKind === 'additional') ||
      (view.playSummary && view.playSummary.attackAllowance - view.playSummary.attacksDeclaredThisRound !== 2)) return;
  const sourceIds = new Set(facts.sourceCardIds);
  const alreadyActive = facts.sourceCardIds.some(sourceId => {
    const c = ctx.cards.get(sourceId);
    return c && ['attack_area','field'].includes(c.zone) && !c.faceDown;
  });
  const stage = offers.filter((a): a is StageAttackCardAction => a.type === 'stage_attack_card');
  const confirm = offers.find(a => a.type === 'confirm_staged_attack');
  let cheapestWin = Infinity;
  let best: { command: PlayOffer; mana: number; usesSource: boolean } | undefined;
  const consider = (command: PlayOffer, picks: readonly Pick[]) => {
    if (new Set(picks.map(p => p.cardInstanceId)).size !== picks.length ||
        !picks.some(p => !p.faceDown)) return;
    const quotes = picks.map(p => quote(ctx,p));
    if (quotes.some(q => q === undefined)) return;
    const cost = quotes.reduce((sum,q) => sum + q!.mana,0);
    if (cost > mana) return;
    const projectedPower = totalPower + quotes.reduce((sum,q) => sum + q!.power,0);
    if (projectedPower > peak) cheapestWin = Math.min(cheapestWin,cost);
    if (projectedPower !== target ||
        !(alreadyActive || picks.some(p => !p.faceDown && sourceIds.has(p.cardInstanceId)))) return;
    const usesSource = command.type === 'stage_attack_card' && !command.faceDown && sourceIds.has(command.cardInstanceId);
    if (!best || cost < best.mana || (cost === best.mana && usesSource && !best.usesSource))
      best = { command, mana: cost, usesSource };
  };
  if (confirm && staged.length) consider(confirm,staged);
  for (const a of offers) if (a.type === 'play_card') consider(a,[a]);
  for (const a of stage) {
    if (staged.length) consider(a,[...staged,a]);
    else for (const b of stage) consider(a,[a,b]);
  }
  return best && best.mana < cheapestWin
    ? { command:best.command, reasonCode:'action.presence-match', score:150 } : undefined;
}

export function evaluatePresenceResponse(ctx: Context, action: Extract<LegalAction,{type:'resolve_response'}>): Choice | undefined {
  const facts = ctx.input.view.presenceConcealment;
  const r = facts?.response;
  if (!r || r.windowId !== action.windowId || r.abilityId !== action.abilityId || r.cardInstanceId !== action.cardInstanceId) return;
  const opponents = Object.entries(r.powers).filter(([id]) => id !== ctx.self.id);
  const peak = Math.max(...opponents.map(([,power]) => power));
  const leaders = opponents.filter(([,power]) => power === peak).map(([id]) => id);
  const humans = ctx.input.humanOpponentIds;
  const helpsHuman = ctx.advanced && humans?.length && !leaders.some(id=>humans.includes(id)) &&
    opponents.some(([id,power])=>humans.includes(id) && power===r.powers[ctx.self.id] &&
      !ctx.input.view.players.some(p=>p.id===id && p.effectDefeated));
  const beneficial = !helpsHuman && !leaders.some(id => facts.knownImmunePlayerIds.includes(id)) &&
    leaders.some(id => !ctx.input.view.players.some(p => p.id === id && p.effectDefeated));
  return { command:action, reasonCode:'response.presence', score:beneficial ? 12 : -12 };
}
