import type { LegalAction } from '../../ability/types';
import type { Choice, Context } from '../context';
import { situationBonus } from './deploy';
import { ownBattleSealAllowance } from './battle-pressure';

// Projected estimates only. Re-evaluate on each native quote; never cache or queue a command.
const three = 'servant.okita.skill.sc-okita-2';
const create = 'sc-okita-2.create-attacks';

export function preferColourBurst(ctx: Context, actions: readonly LegalAction[]): Choice | undefined {
  const { input, self, rivals } = ctx;
  const { view, matchView, ownCardFacts, laterActionPlayerIds, optionalActionsRemaining } = input;
  const here = self.locationId;
  if (ctx.novice || !Number.isSafeInteger(optionalActionsRemaining) || !ownCardFacts || view.phase !== 'action' || view.round >= 8 ||
      matchView.priorityPlayerId !== self.id || laterActionPlayerIds?.length !== 0 ||
      view.pendingDecision || view.responseWindow || view.extraPlayerPresences?.length ||
      !view.actionTurn || view.actionTurn.movement === 'pending' || self.effectDefeated ||
      (here !== 'miyama_town' && here !== 'shinto') || rivals.length !== 1 ||
      (optionalActionsRemaining ?? 0) < 1) return;

  const attack = view.cards.find(c => c.definitionId === three && c.ownerPlayerId === self.id &&
    (c.controllerPlayerId ?? c.ownerPlayerId) === self.id);
  const rival = rivals[0]!;
  const high = rival.totalPower;
  if (!attack || high == null || !Number.isSafeInteger(high) || !matchView.publicRouteFacts ||
      ![rival.id,self.id].every(id => matchView.publicRouteFacts!.activePlayerIds.includes(id)) ||
      view.cards.some(c => c.zone === 'attack_area' && (c.controllerPlayerId ?? c.ownerPlayerId) === rival.id &&
        (!c.publiclyVisible || c.faceDown || !c.definitionId))) return;

  // Session must witness both public receipts and confirm their current identities.
  // Scores are consistency checks, never placement evidence.
  if (input.publicDriveLocation !== here) return;
  const events = matchView.zones.find(z => z.id === 'event_placements');
  const route = matchView.publicRouteFacts.locations[here];
  const other = matchView.publicRouteFacts.locations[here === 'shinto' ? 'miyama_town' : 'shinto'];
  if (events?.count !== 2 || events.cardIds.length !== 2 ||
      !events.cardIds.includes('event.midsummer.happy_drive') ||
      !events.cardIds.includes('event.midsummer.seaside_corner_racer') ||
      !route || route.eventVpIncomplete || route.eventVp !== 2 || (route.competitionVp ?? 0) < 2 ||
      !other || other.eventVpIncomplete || other.eventVp !== 3 ||
      matchView.currentSituation?.id !== 'situation.calm_before_storm') return;

  const choose = (command: Extract<LegalAction, {type:'stage_attack_card'|'activate_ability'}> | undefined, reasonCode: string): Choice | undefined =>
    command ? { command, score: 160, reasonCode } : undefined;
  if (view.actionTurn.regularPlay === 'complete') {
    if (attack.zone !== 'attack_area' || attack.faceDown || !attack.publiclyVisible) return;
    return choose(actions.find((a): a is Extract<LegalAction,{type:'activate_ability'}> => a.type === 'activate_ability' && a.cardInstanceId === attack.instanceId &&
      a.abilityId === create && !a.variableCosts?.length), 'burst.release');
  }

  const summary = view.playSummary;
  const terrain = view.terrainSlots?.[here];
  if (self.tokens?.some(t => t.id === 'aura.leonidas.face_up_limit')) return;
  const skill = ownCardFacts[attack.instanceId];
  if (situationBonus(ctx,attack,here) !== 2 || attack.zone !== 'skill' || attack.currentPower !== 4 || attack.currentManaCost !== 8 ||
      skill?.printedBasePower !== 4 || skill.attributes.length !== 1 || skill.attributes[0] !== '迅捷' ||
      attack.temporaryAttack || attack.attributeOverrides || attack.effectiveName || attack.grantedRulesText ||
      attack.requiredAdditionalPlay || attack.reversed || !terrain || !summary || summary.attackAllowance !== 2 ||
      summary.attacksDeclaredThisRound !== 0 || summary.attackAreaOccupancy !== 0) return;
  const slot = terrain.occupants.indexOf(self.id);
  const base = slot < 0 ? 0 : terrain.bonuses[slot];
  if (base == null || !Number.isFinite(base)) return;
  const staged = view.stagedAttacks?.find(row => row.playerId === self.id)?.cards ?? [];
  if (staged.length > 1 || (staged.length === 1 && (staged[0]!.cardInstanceId !== attack.instanceId ||
      staged[0]!.faceDown || staged[0]!.slotKind !== 'ordinary'))) return;
  const quote = (id: string) => actions.find((a): a is Extract<LegalAction,{type:'stage_attack_card'}> => a.type === 'stage_attack_card' &&
    a.cardInstanceId === id && !a.faceDown && !a.declaredAttribute && !('slotKind' in a && a.slotKind === 'additional'));
  const hand = view.cards.filter(c => c.zone === 'hand' && c.ownerPlayerId === self.id);
  if (hand.length !== self.handCount || hand.length < 2 || hand.some(c =>
      !/^(card\.card[bq][1-4]|basic\.luck)$/.test(c.definitionId ?? '') ||
      c.temporaryAttack || c.attributeOverrides || c.declaredAttribute || c.effectiveName || c.reversed ||
      c.grantedRulesText || c.requiredAdditionalPlay || (c.controllerPlayerId ?? c.ownerPlayerId) !== self.id ||
      !quote(c.instanceId) || !ownCardFacts[c.instanceId] ||
      c.currentPower == null || !Number.isSafeInteger(c.currentPower) ||
      c.currentManaCost == null || !Number.isSafeInteger(c.currentManaCost) || c.currentManaCost < 0)) return;
  const offers = hand.map(c => ({
    id:c.instanceId, cost:c.currentManaCost!, agility:ownCardFacts[c.instanceId]!.attributes.includes('迅捷'),
    power:c.currentPower! + (ownCardFacts[c.instanceId]!.attributes.includes('迅捷') ? 2 + 3 : 0),
  }));
  // Don't spend eight mana if two cards (or two cards with a safe seal reserve) suffice.
  const bestPair = offers.map(o => o.power).sort((a,b) => b-a).slice(0,2);
  if (base + bestPair[0]! + bestPair[1]! + 2 * ownBattleSealAllowance(ctx,true) >= high) return;
  // In MatchSession, this pre-play mandatory step leaves the optional activation intact.
  // Fiore's publicly known per-round cap can already be exhausted, and no
  // exact remaining allowance is projected. Never assume her top-up will work.
  // Even an accepted seal may grant zero. Don't retry it on the next revision.
  const forbidden = self.masterCardId === 'master.fiore' || self.tokens?.some(t =>
    t.id === 'aura.skadi.forbid_mana' || t.id === 'aura.sitonai.forbid_mana');
  const spent = matchView.logs.some(entry => entry.round === view.round && entry.phase === 'action' &&
    entry.type === 'dispatch_ok' && Array.isArray(entry.payload?.events) &&
    entry.payload.events.some(e => e?.type === 'command_seals_adjusted' && e.playerId === self.id &&
      e.abilityId === 'command-spell.gain-mana' && e.delta === -1));
  const topUp = forbidden || spent ? undefined : actions.find((a): a is Extract<LegalAction,{type:'activate_ability'}> => a.type === 'activate_ability' && a.abilityId === 'command-spell.gain-mana' &&
    !a.variableCosts?.length && ctx.cards.get(a.cardInstanceId)?.definitionId?.endsWith('.command-spell') === true);
  const budget = !staged.length && topUp && (self.commandSpells ?? 0) >= 2
    ? Math.min(self.manaCap, self.mana + 4) : self.mana;
  // The two created attacks get situation power but are not plays for Happy Drive.
  const total = base + 4 + 2 + 3 + 2 * (4 + 2);
  const best = offers.filter(o => o.agility && o.cost + 8 <= budget && total + o.power > high)
    .sort((a,b) => a.cost - b.cost || b.power - a.power)[0];
  if (!best) return;
  if (staged.length) return choose(quote(best.id), 'burst.partner');
  if (self.mana >= 8 + best.cost) return choose(quote(attack.instanceId), 'burst.opener');
  const diag = view.playDiagnostics?.find(d => d.cardInstanceId === attack.instanceId && !d.faceDown);
  if (diag?.playKind !== 'attack' || diag.destinationZone !== 'attack_area' ||
      (diag.reasonCode && diag.reasonCode !== 'skill_zone_mana_at_least' && diag.reasonCode !== 'insufficient_mana')) return;
  return choose(topUp,'burst.reserve');
}
