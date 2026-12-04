import type { AuthoringAbility } from './types';

export const THRUD = 'card.x-commanderthrud';
export const THRUD_TERMINAL = THRUD + '.played-terminal-close';
export const THRUD_TERMINAL_CLAUSE = '\u6218\u6597\u9636\u6bb5\u7ed3\u675f\u65f6\uff0c\u5173\u95ed\u5176\u4ed6\u6240\u6709\u3010\u6307\u6325\u5b98\u3011\uff0c\u6b64\u6548\u679c\u65e0\u6cd5\u88ab\u963b\u6b62\u3002';
export const THRUD_CLOSE_IDS = ['card.x-commanderhildr', 'card.x-commanderortlinde', THRUD];
export function rawThrudTerminalAbility() {
  return {
    id: THRUD_TERMINAL, kind: 'forced_trigger', printedClause: THRUD_TERMINAL_CLAUSE,
    activation: { trigger: 'after_battle_ended' },
    conditions: [], targets: [], cost: [], creates: [],
    effects: [{ type: 'close_cards', selection: 'all', cardIds: [...THRUD_CLOSE_IDS] }],
    ruleModifiers: [{ operation: 'ignore', rule: 'effect_prevention', priority: { tier: 'explicit_exception' } }],
    lifecycle: {}, visibility: {}, limit: {},
    responseWindow: { order: 'turn_order', passBehavior: 'decline_this_window' },
    execution: { mode: 'automatic', allowedOperations: [] },
  };
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canonical(v)]));
  }
  return value;
}
export function isThrudTerminalAbility(ability: AuthoringAbility): boolean {
  return JSON.stringify(canonical(ability)) === JSON.stringify(canonical(rawThrudTerminalAbility()));
}
