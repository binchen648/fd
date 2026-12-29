import { isActiveCardSource } from '../core/card-source-state';
import type { GameState } from '../schema/game';
import { skillCurrentlyFaceUp } from './visibility';

export const TAMETOMO = 'servant.tametomo';
export const TAMETOMO_S1 = `${TAMETOMO}.skill.sc-tametomo-1`;
export const TAMETOMO_S2 = `${TAMETOMO}.skill.sc-tametomo-2`;
export const TAMETOMO_S3 = `${TAMETOMO}.skill.sc-tametomo-3`;

const TAMETOMO_SKILL_SET = new Set<string>([TAMETOMO_S1, TAMETOMO_S2, TAMETOMO_S3]);

/** Counts distinct native Tametomo skills currently face-up (active on board or face-up in skill zone). */
export function countFaceUpTametomoSkills(state: GameState, playerId: string): number {
  const r = state.abilityRuntime;
  if (!r) return 0;
  const p = state.players.find(pl => pl.id === playerId && pl.status === 'active');
  if (!p || p.servantCardId !== TAMETOMO) return 0;
  const reads = {
    runtime: (s: GameState) => s.abilityRuntime!,
    definition: (s: GameState, id: string) => {
      const found = s.cards.find(c => c.instanceId === id);
      return found ? s.abilityRuntime?.pack.cards[found.definitionId] : undefined;
    },
    player: (s: GameState, id: string) => s.players.find(pl => pl.id === id)!,
  };
  let count = 0;
  for (const c of state.cards) {
    if (c.ownerPlayerId !== playerId || c.generatedBy !== undefined) continue;
    if (!TAMETOMO_SKILL_SET.has(c.definitionId)) continue;
    if (c.instanceId !== `${playerId}-${c.definitionId}`) continue;
    if ((c.zone === 'attack_area' || c.zone === 'field') && isActiveCardSource(state, c.instanceId)) {
      count += 1;
    } else if (c.zone === 'skill' && skillCurrentlyFaceUp(state, c, reads)) {
      count += 1;
    }
  }
  return count;
}

/** Overview rule: "当源为朝的2个技能被明置时，其【真名解放】". */
export function shouldRevealTametomo(state: GameState, playerId: string): boolean {
  const r = state.abilityRuntime;
  if (!r || r.revealedServants.includes(playerId)) return false;
  return countFaceUpTametomoSkills(state, playerId) >= 2;
}
