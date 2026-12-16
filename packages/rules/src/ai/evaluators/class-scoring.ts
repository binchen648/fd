import type { ActivateAbilityAction } from '../../ability/types';
import type { Card, Choice, Context } from '../context';

// Exact printed Independent Action family, not every Archer or similarly named card.
const independentActionSkills: Readonly<Record<string,string>> = {
  atalanta:'3', baobhan:'3', chiron:'1', 'emiya-alt':'1', gil:'1',
  ishtar:'3', napoleon:'3', robin:'1', tomoe:'1', tristan:'3',
};

export function independentActionId(card: Card | undefined, ownerId: string): string | undefined {
  if (!card || (card.controllerPlayerId ?? card.ownerPlayerId) !== ownerId) return;
  const match = /^servant\.([a-z-]+)\.skill\.sc-\1-([1-3])$/.exec(card.definitionId ?? '');
  if (!match || !Object.prototype.hasOwnProperty.call(independentActionSkills,match[1]!) ||
      independentActionSkills[match[1]!] !== match[2]) return;
  return `sc-${match[1]}-${match[2]}.independent-action`;
}

export function isIndependentActionSafeLocation(location: string | undefined): boolean {
  return location === 'magic_workshop' || location === 'recon';
}

/** Use own diagnostics before the mandatory movement step. Re-evaluate native offers after moving. */
export function safeIndependentActionMana(ctx: Context, moveCost: number): number | undefined {
  const {view,optionalActionsRemaining} = ctx.input;
  const {self} = ctx;
  if (view.phase !== 'action' || self.effectDefeated || view.actionTurn?.regularPlay !== 'pending' ||
      (optionalActionsRemaining ?? 2) < 1 || view.stagedAttacks?.some(s=>s.playerId===self.id && s.cards.length)) return;
  const available = self.mana-moveCost;
  // Do not assume a skill-zone mana waiver after paying for movement.
  const costs = (view.playDiagnostics ?? []).flatMap(d=>{
    if (d.faceDown || d.reasonCode || d.playKind!=='attack' || d.destinationZone!=='attack_area') return [];
    const c=ctx.cards.get(d.cardInstanceId);
    if (!c || c.faceDown || c.requiredAdditionalPlay || !['hand','skill'].includes(c.zone) ||
        !independentActionId(c,self.id) || (c.zone==='skill' && moveCost>0 && available<8)) return [];
    const cost=c.currentManaCost;
    return typeof cost==='number' && Number.isFinite(cost) && cost>=0 && cost<=available ? [cost] : [];
  });
  return costs.length ? Math.min(...costs) : undefined;
}

/** Once played face up, declining +3 does not undo the -5 loss exposure. */
export function evaluateIndependentAction(ctx: Context, action: ActivateAbilityAction): Choice | undefined {
  if (ctx.novice || action.variableCosts?.length ||
      independentActionId(ctx.cards.get(action.cardInstanceId),ctx.self.id) !== action.abilityId) return;
  return {command:action, score:5.5, reasonCode:'class.independent-action'};
}
