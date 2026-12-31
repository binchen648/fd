import type { GameState } from '../schema/game';
import { resolveStandardRoundEnd } from '../core/elimination-resolver';
import { withStartingAlienElimination } from './starting-alien-god';
import { shirouAvalonCanPrevent } from './shirou-elimination-rescue';
import { oliveEliminationSubstitution } from './olga-olive-branch';

/** Predict the next ordinary elimination checkpoint from the present public
 * score/seat state. The authoritative resolver (including pseudo VP and ties)
 * computes the cutoff; this read does not consume any protective ability. */
export function parvatiAtEliminationRisk(s:GameState,actor:string):boolean {
  if(!s.players.some(p=>p.id===actor&&p.status==='active')||s.round.roundNumber>10)return false;
  const round=Math.max(8,s.round.roundNumber);
  const prediction:GameState={...s,round:{...s.round,roundNumber:round,activePhase:'round_end'}};
  const candidates=withStartingAlienElimination(prediction,resolveStandardRoundEnd(s.players,round)).eliminatedPlayerIds;
  return candidates.includes(actor)&&!shirouAvalonCanPrevent(prediction,actor)&&!oliveEliminationSubstitution(prediction,actor);
}
