import type { GameState } from '../schema/game';
import type { RuleNode } from './types';
export const MANA_STORAGE_CAP_EFFECT = 'modify_mana_storage_cap';
export function isManaStorageCapEffect(effect: RuleNode): boolean {
 return effect.type === MANA_STORAGE_CAP_EFFECT && effect.player === 'controller' &&
   (effect.operation === 'set' || effect.operation === 'add') && Number.isSafeInteger(effect.amount) &&
   Number(effect.amount) >= (effect.operation === 'set' ? 1 : 0) &&
   Object.keys(effect).every(key=>['type','player','operation','amount'].includes(key));
}
/** Pure preflight; lowering below current holdings is unsupported rather than silently losing mana. */
export function plannedManaStorageCap(state: GameState, playerId: string, effect: RuleNode): number | undefined {
 if (!isManaStorageCapEffect(effect)) return undefined;
 const player = state.players.find(player=>player.id===playerId);
 const old = state.abilityRuntime?.manaCaps[playerId] ?? 12;
 const next = effect.operation === 'set' ? Number(effect.amount) : old + Number(effect.amount);
 return player && Number.isSafeInteger(old) && old >= 0 && Number.isSafeInteger(next) && next > 0 && next >= player.mana ? next : undefined;
}

/** Structural detection includes malformed nodes so failed commands still receive rollback. */
export function containsManaStorageCapEffect(value: unknown): boolean {
 if (Array.isArray(value)) return value.some(containsManaStorageCapEffect);
 if (!value || typeof value !== 'object') return false;
 const entry=value as Record<string,unknown>;
 return entry.type === MANA_STORAGE_CAP_EFFECT || Object.values(entry).some(containsManaStorageCapEffect);
}
