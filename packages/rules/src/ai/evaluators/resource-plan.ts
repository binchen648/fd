import {JINAKO_CONVERSION_ABILITY,JINAKO_ASCENSION_SKIP,JINAKO_CONVERSION_CARD} from '../../ability/jinako-basic-conversion';
import type { ActivateAbilityAction } from '../../ability/types';
import type { Choice, Context } from '../context';
import { assessPrePlayPower } from './battle-plan';
import { projectedAttackPower, situationBonus } from './deploy';

const drawCards = 'waver.strategic-deployment';
const conversion = 'conversion-magic.preparation';
const alchemist = 'alchemist.draw-volumen';
const gainMana = 'command-spell.gain-mana';

export function isPrePlayResourceOffer(action: ActivateAbilityAction): boolean {
  return action.abilityId === alchemist || action.abilityId === gainMana || action.abilityId===JINAKO_CONVERSION_ABILITY;
}

function portfolio(ctx: Context) {
  const diagnostics = new Map(ctx.input.view.playDiagnostics?.filter(d => !d.faceDown)
    .map(d => [d.cardInstanceId, d]));
  return ctx.input.view.cards.flatMap(card => {
    const d = diagnostics.get(card.instanceId);
    if ((card.controllerPlayerId ?? card.ownerPlayerId) !== ctx.self.id || card.faceDown ||
        !['hand','skill'].includes(card.zone) || card.requiredAdditionalPlay || d?.playKind !== 'attack' ||
        d.destinationZone !== 'attack_area' || card.currentPower == null || card.currentManaCost == null ||
        !Number.isFinite(card.currentPower) || !Number.isFinite(card.currentManaCost) || card.currentManaCost < 0) return [];
    return [{ definitionId:card.definitionId, zone: card.zone, power: card.currentPower + situationBonus(ctx, card, ctx.self.locationId),
      cost: card.currentManaCost, reason: d.reasonCode }];
  });
}

function maxPower(values: ReturnType<typeof portfolio>) {
  return Math.max(0, ...values.map(c => c.power));
}

/** Compare two ordinary slots from the acting seat's quotes. A quote
 * enabled by mana is a forecast only; the next command still comes from Runtime. */
function ordinaryPower(ctx: Context, budget: number, afterGain: boolean): number | undefined {
  const { self, input: {view} } = ctx;
  const summary = view.playSummary;
  if (!summary || summary.attackAllowance - summary.attacksDeclaredThisRound !== 2 ||
      !view.playDiagnostics || view.playDiagnostics.length > 96) return;
  const picks = view.playDiagnostics.flatMap(d => {
    const card = ctx.cards.get(d.cardInstanceId);
    if (!card || (card.controllerPlayerId ?? card.ownerPlayerId) !== self.id ||
        !['hand','skill'].includes(card.zone) || card.requiredAdditionalPlay ||
        d.playKind !== 'attack' || d.destinationZone !== 'attack_area') return [];
    const cost = d.faceDown ? 0 : card.currentManaCost;
    if (cost == null || !Number.isFinite(cost) || cost < 0 || cost > budget) return [];
    if (d.reasonCode && (!afterGain ||
        (d.reasonCode !== 'insufficient_mana' &&
         !(d.reasonCode === 'skill_zone_mana_at_least' && self.mana < 8 && budget >= 8)))) return [];
    const offers = view.legalActions.filter(a => (a.type === 'stage_attack_card' || a.type === 'play_card') &&
      a.cardInstanceId === d.cardInstanceId && Boolean(a.faceDown) === d.faceDown && !a.declaredAttribute &&
      (!('slotKind' in a) || a.slotKind !== 'additional') &&
      Object.keys(a).every(k => ['type','cardInstanceId','faceDown','slotKind'].includes(k)));
    if (!afterGain && !offers.length) return [];
    if (!d.faceDown && (typeof card.currentPower !== 'number' || !Number.isFinite(card.currentPower))) return [];
    return [{ id:card.instanceId, hand:card.zone==='hand', dark:d.faceDown, cost,
      power:d.faceDown?0:projectedAttackPower(ctx,card,self.locationId),
      single:offers.some(a => a.type === 'play_card'), stage:offers.some(a => a.type === 'stage_attack_card') }];
  });
  const hand = new Set(picks.filter(p => p.hand).map(p => p.id));
  let best = -Infinity;
  for (const a of picks) {
    if (a.dark) continue;
    // Current one-card batches require a Runtime offer. A hypothetical
    // top-up may also leave only one playable hand attack, or none.
    if (a.single || (afterGain && (hand.size === 0 || hand.size === 1 && a.hand)))
      best = Math.max(best, a.power);
    if (!afterGain && !a.stage) continue;
    for (const b of picks) {
      if (a.id === b.id || a.cost + b.cost > budget || (!afterGain && !b.stage)) continue;
      best = Math.max(best, a.power + b.power);
    }
  }
  return Number.isFinite(best) ? best : picks.length === 0 ? 0 : undefined;
}

/** Score only audited, currently offered resource actions. No deck order or hidden card is consulted. */
export function evaluateResourceAbility(ctx: Context, action: ActivateAbilityAction): Choice | undefined {
  const { input, self, weights } = ctx;
  const { view, matchView } = input;
  if (ctx.novice || view.responseWindow || view.pendingDecision || action.variableCosts?.length ||
      matchView.priorityPlayerId !== self.id) return;
  const source = ctx.cards.get(action.cardInstanceId);
  if (!source || (source.controllerPlayerId ?? source.ownerPlayerId) !== self.id) return;
  const choice = (score: number, reasonCode: string) => ({ command: action, score, reasonCode });
  const skip = () => choice(-12, 'resource.hold');
  const beforePlay = view.phase === 'action' && view.actionTurn?.movement !== 'pending' &&
    view.actionTurn?.regularPlay === 'pending' &&
    !view.stagedAttacks?.some(s => s.playerId === self.id && s.cards.length);
  const final = view.round === 11;

  if(action.abilityId===JINAKO_CONVERSION_ABILITY&&source.definitionId===JINAKO_CONVERSION_CARD){
    if(!beforePlay||self.mana<2||self.locationId==='magic_workshop')return skip();
    const eligible=view.cards.filter(c=>{
      const f=input.ownCardFacts?.[c.instanceId];
      return c.ownerPlayerId===self.id&&c.zone==='hand'&&f?.basic&&[2,3,4].includes(f.printedBasePower??0)&&!f.attributes.includes('特殊');
    });
    return eligible.length&&(ctx.climax||ctx.rivals.length||eligible.length>=2)?choice(140+eligible.length,'resource.basic-conversion'):skip();
  }
  if(action.abilityId===JINAKO_ASCENSION_SKIP&&view.phase==='advance'){
    const used=view.cards.some(c=>c.definitionId===JINAKO_CONVERSION_CARD&&c.ownerPlayerId===self.id&&c.abilityUsageStates?.some(a=>a.state==='exhausted_for_match'));
    return used&&!final&&self.handCount<=2&&self.mana>=4?choice(20,'resource.regain-conversion'):skip();
  }

  if (action.abilityId === drawCards && source.definitionId === 'master.waver.skill.s2' && view.phase === 'advance') {
    const stock = self.deckCount + (matchView.zones.find(z=>z.id==='discard')?.count ?? 0);
    if (self.mana < 1 || stock < 1 || self.handCount >= 4) return skip();
    const attacks = portfolio(ctx);
    const hand = attacks.filter(c=>c.zone==='hand' && c.cost <= self.mana);
    const paired=input.ownMaster?.id===self.masterCardId &&
      input.ownMaster.sources.draw?.includes(action.abilityId) ? input.ownServant : undefined;
    // Preserve a known skill option if drawing would cost its threshold.
    // Empty hands still need a regular attack. Do not assume the draw result.
    const gateAtRisk=self.mana===8 && attacks.some(c=>c.zone==='skill' && c.power>=4 && c.cost<=8 &&
      c.definitionId && paired?.sources.eightManaAttack?.includes(c.definitionId));
    if (gateAtRisk && maxPower(hand)>=4) return skip();
    const seekOriginal=paired?.tags.includes('copy') && self.mana>8 && stock>=2 &&
      self.handCount===2 && hand.length===2 && maxPower(hand)<=3;
    const need = (seekOriginal?0.75:0) + Math.max(0, 2 - self.handCount) * 2.6 +
      (self.handCount <= 2 ? 1.4 : 0) + (hand.length > 0 && maxPower(hand) < 3 ? 0.8 : 0);
    const gate = self.mana === 8 && attacks.some(c=>c.zone==='skill' && c.power >= 4 && c.cost <= 8);
    const price = (ctx.climax ? 0.45 : 0.95) * weights.manaConservation +
      (gate ? 2.0 : 0) + (self.mana === 1 && self.handCount > 0 ? 0.8 : 0) + (stock < 2 ? 0.6 : 0);
    return need - price > 0.4 ? choice(4 + need - price, 'resource.draw') : skip();
  }

  if (action.abilityId === conversion && source.definitionId === 'master.irisviel.skill.conversion-magic' &&
      view.phase === 'advance') {
    const gain = Math.min(self.handCount, Math.max(0, self.manaCap - self.mana));
    if (gain < 1 || self.mana >= 8 || self.mana + gain < 8 || gain < self.handCount) return skip();
    const attacks = portfolio(ctx);
    const lost = attacks.filter(c => c.zone === 'hand' && c.cost <= self.mana)
      .map(c=>Math.max(0,c.power)).sort((a,b)=>b-a).slice(0,2).reduce((a,b)=>a+b,0);
    const paired=input.ownMaster?.id===self.masterCardId &&
      input.ownMaster.sources.handConversion?.includes(action.abilityId) ? input.ownServant : undefined;
    const unlocked = maxPower(attacks.filter(c=>c.zone==='skill' && c.cost <= self.mana + gain &&
      (!paired || c.cost>self.mana || (c.definitionId && paired.sources.eightManaAttack?.includes(c.definitionId)))));
    // Conversion empties the entire hand, not just the weakest card. Only buy through
    // the gate if an actual known skill justifies leaving with no normal hand.
    return self.handCount <= 2 && lost <= 4 && unlocked >= Math.max(5, lost + 3)
      ? choice(6, 'resource.convert') : skip();
  }

  if (action.abilityId === alchemist && source.definitionId === 'master.kayneth.skill.alchemist' &&
      view.phase === 'action') {
    const stock = matchView.zones.find(z=>z.id==='independent_deck')?.count ?? 0;
    if (!stock) return skip();
    const short = self.handCount < 2;
    if (short && (!final || beforePlay)) return choice(beforePlay ? 140 : 3, 'resource.side-draw');
    // A full but weak two-card hand is not a reason to commit to a poor pair.
    // Do not repeatedly fish through the supply: once one card is drawn we replan.
    if (!beforePlay || self.handCount !== 2) return skip();
    const ready = ordinaryPower(ctx,self.mana,false);
    return ready !== undefined && assessPrePlayPower(ctx,ready)?.needsRefill
      ? choice(140, 'resource.side-draw') : skip();
  }

  if (action.abilityId !== gainMana || !source.definitionId?.endsWith('.command-spell') || view.phase !== 'action') return;
  const gain = Math.min(4, Math.max(0, self.manaCap - self.mana));
  // A stored seal can buy the same mana later. Don't spend one after ordinary
  // play simply to carry blue, or before play when these four mana buy no option.
  if (!beforePlay || gain < 2 || (self.commandSpells ?? 0) < 1 || ctx.rivals.length === 0 ||
      !['miyama_town','shinto'].includes(self.locationId ?? '')) return skip();
  const current = ordinaryPower(ctx,self.mana,false);
  const boosted = ordinaryPower(ctx,self.mana+gain,true);
  // Buy a scoring change, not a larger number on one card. The Runtime may
  // still keep a previewed card illegal; never carry a simulated play forward.
  if (current === undefined || boosted === undefined || boosted <= current ||
      !assessPrePlayPower(ctx,current,boosted)?.buysResult) return skip();
  return choice(130, 'resource.unlock-play');
}
