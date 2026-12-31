import { publicToolDecisionStage } from '../../ability/tokiomi-public-tools';
import type { ChooseTargetAction } from '../../ability/types';
import type { Choice, Context } from '../context';
import { automationTargetCandidates, automationTargetMinimum } from '../staged-play-continuation';
import { isLeadingHuman } from './team-pressure';

// Single-victim printed abilities whose identifiers do not describe their effect.
const harmfulSelections=new Set([
  'origin-bullet.cut-bind', 'sion.s10.execution', 'sc-medea-np.rule-breaker',
  'sc-ibaraki-3.rashomon', 'sc-shakespeare-3.tragic-creation', 'sc-shuten-3.bone-collector',
]);

function value(ctx: Context, id: string, purpose: string, label: string): number {
  const { input, self, intent, weights } = ctx;
  const card = ctx.cards.get(id);
  const actor = card?.controllerPlayerId ?? card?.ownerPlayerId ?? id;
  const owner = input.view.players.find(p => p.id === actor);
  if (!owner) return /decline|cancel|放弃|不发动/i.test(label) ? -0.1 : 0;
  const mine = actor === self.id;
  const power = card?.currentPower ?? 0;
  const hostile = harmfulSelections.has(input.view.pendingDecision?.abilityId??'') || /debuff|destroy|discard|steal|opponent|disable|weaken|close|remove|seal|对手|破坏|弃置|封印/i.test(purpose);
  const friendly = !hostile && (/buff|boost|restore|heal|grant|protect|replay|attach|增益|回复|保护/i.test(purpose)
    || !!input.view.pendingDecision?.playBudget);
  if (friendly) return mine ? 10 + power : -4;
  if (mine) return hostile ? -10 - power : 0;
  const leader = Math.min(10, Math.max(0, owner.vp - self.vp)) * weights.leaderTargeting;
  const local = owner.locationId && owner.locationId === self.locationId ? 2 + (owner.totalPower ?? 0) / 4 : 0;
  const threat = ctx.advanced ? Math.min(3, input.memory.knownThreats[actor] ?? 0) : 0;
  const pressure = ctx.advanced && input.humanOpponentIds?.includes(actor)
    ? (hostile || /defeat|poison|curse|drain|败北|中毒|诅咒/i.test(purpose)
      ? 30 + (isLeadingHuman(ctx, owner) ? 12 : 0)
      : isLeadingHuman(ctx, owner) ? 6 : 2)
    : 0;
  const priority = intent?.priorityTargetPlayerId === actor ? 8 : 0;
  return 1 + leader + local + power + threat + priority + pressure;
}

export function evaluateTarget(ctx: Context, action: ChooseTargetAction): Choice | undefined {
  if(ctx.input.view.pendingDecision?.abilityId==='jinako.basic-conversion'){
    const selected=action.candidates.find(id=>['basic.luck','basic.surveil','basic.preparation'].includes(id))??action.candidates.find(id=>id==='original');
    if(selected)return {command:{type:'choose_target',decisionId:action.decisionId,selectedIds:[selected]},score:100,reasonCode:'target.basic-conversion-mode'};
  }
  const { view, matchView, playerId } = ctx.input;
  const pending = view.pendingDecision;
  if (pending && pending.id !== action.decisionId) return undefined;
  const window = matchView.interactionWindows.find(w => w.id === action.decisionId && w.controllerId === playerId);
  const purpose = [pending?.abilityId, pending?.targetPurpose, window?.abilityId, window?.title].join(' ');
  const publicTool=publicToolDecisionStage(action.decisionId);
  if(publicTool){
    const candidates=[...new Set(action.candidates)].filter(id=>!pending||pending.candidates.includes(id));
    const discard=['book-first','book-second','book-owner-discard'].includes(publicTool);
    const power=(id:string)=>ctx.cards.get(id)?.currentPower??0;
    candidates.sort((a,b)=>(discard?power(a)-power(b):power(b)-power(a))||a.localeCompare(b));
    const legalMax=Math.min(action.max,pending?.max??action.max),minimum=Math.max(action.min,pending?.min??0);
    const selectedIds=legalMax&&candidates.length?[candidates[0]!]:[];
    if(selectedIds.length<minimum)return undefined;
    return {command:{type:'choose_target',decisionId:action.decisionId,selectedIds},score:1,reasonCode:'target.select'};
  }
  const budget = pending?.playBudget;
  const min = Math.max(automationTargetMinimum(view, action, playerId), pending?.min ?? 0);
  const max = Math.min(action.max, pending?.max ?? action.max);
  let left = budget?.mana ?? Infinity;
  const ranked = [...new Set(automationTargetCandidates(view, action, playerId))]
    .filter(id => !pending || pending.candidates.includes(id))
    .map(id => ({ id, cost: budget ? budget.costs[id] ?? Infinity : 0,
      score: value(ctx, id, purpose, window?.candidates?.find(c => c.id === id)?.label ?? id) }))
    .filter(c => Number.isFinite(c.cost) && c.cost >= 0 && c.cost <= left)
    .sort((a, b) => b.score - a.score);
  if (min > max || ranked.length < min) return undefined;
  const selectedIds: string[] = [];
  for (const [index, candidate] of ranked.entries()) {
    if (selectedIds.length >= max) break;
    if (selectedIds.length >= min && candidate.score <= 0) break;
    // Reserve the cheapest possible completion before paying for this candidate.
    const required = min - selectedIds.length - 1;
    if (ranked.length - index - 1 < required) return undefined;
    const reserve = required > 0 && budget ? ranked.slice(index + 1).map(c => c.cost)
      .sort((a,b) => a-b).slice(0, required).reduce((sum, n) => sum + n, 0) : 0;
    if (candidate.cost + reserve > left) continue;
    selectedIds.push(candidate.id);
    left -= candidate.cost;
  }
  if (selectedIds.length < min) return undefined;
  return { command: { type: 'choose_target', decisionId: action.decisionId, selectedIds }, score: 1, reasonCode: 'target.select' };
}
