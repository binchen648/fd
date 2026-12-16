import { decisionContext, type Context } from '../context';
import type { AiDecisionInput } from '../types';

/** Cost of staying in a fight, also used to value optional actions and responses. */
export function shouldParticipate(ctx: Context): boolean {
  const { gap, weights, self, climax } = ctx;
  const recoverable = Math.min(4, self.mana) + 2 * weights.riskTolerance + (climax ? 2 : 0);
  return gap <= recoverable;
}

/** Advisory only. Resistance is host-adjudicated on main; there is no player toggle. */
export function evaluateParticipation(input: AiDecisionInput): boolean {
  return shouldParticipate(decisionContext(input));
}
