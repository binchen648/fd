import type { RuleNode } from './types';

export const ARM_BATTLE_CO_VICTORY = 'arm_battle_co_victory';
export const BATTLE_CO_VICTORY_RULE = 'battle.join_co_winners';

const record = (x: unknown): RuleNode => x && typeof x === 'object' && !Array.isArray(x) ? x as RuleNode : {};
const list = (x: unknown): RuleNode[] => Array.isArray(x) ? x.map(record) : [];
const keys = (x: RuleNode, ...allowed: string[]) => Object.keys(x).length === allowed.length && allowed.every(k => Object.prototype.hasOwnProperty.call(x,k));

// Reusable paid co-victory contract: an own-hand single-card payment must be moved first.
export function isPaidBattleCoVictory(a: RuleNode): boolean {
  const act=record(a.activation), limit=record(a.limit), effects=list(a.effects), targets=list(a.targets);
  const [move, arm]=effects, [target]=targets, scope=record(target?.scope), count=record(target?.count);
  if (!move || !arm || !target || effects.length!==2 || targets.length!==1 || a.kind!=='phase_action' ||
      act.phase!=='combat' || act.opens!=='controller_combat_action_window' ||
      (act.requiresSourceState!==undefined && act.requiresSourceState!=='active') ||
      limit.type!=='per_game' || limit.uses!==1 || limit.scope!=='this_card' ||
      list(a.cost).length || list(a.ruleModifiers).length || list(a.creates).length ||
      Object.keys(record(a.lifecycle)).length || record(a.execution).mode!=='automatic') return false;
  return target.type==='card_instance' && typeof target.id==='string' &&
    keys(scope,'zone','owner','controller') && scope.zone==='hand' && scope.owner==='controller' && scope.controller==='self' &&
    keys(count,'min','max') && count.min===1 && count.max===1 &&
    keys(move,'type','target','to','bind') && move.type==='move_card' && move.target===target.id &&
    keys(record(move.to),'zone') && record(move.to).zone==='removed_from_game' &&
    typeof move.bind==='string' && keys(arm,'type','binding') && arm.type===ARM_BATTLE_CO_VICTORY && arm.binding===move.bind;
}
