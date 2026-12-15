import type { ResolveResponseAction, DeclineWindowAction } from '../../ability/types';
import type { Choice, Context } from '../context';
import { shouldParticipate } from './participation';
import { evaluatePaidBattleResponse } from './paid-battle-response';

export function evaluateResponse(ctx: Context, action: ResolveResponseAction | DeclineWindowAction): Choice {
  if (action.type === 'decline_this_window') return { command: action, reasonCode: 'response.save', score: 0 };
  const priced = evaluatePaidBattleResponse(ctx,action);
  if (priced) return priced;
  const window = ctx.input.view.responseWindow;
  const token = [window?.kind, window?.opens, action.abilityId].join(' ');
  const combat = /battle|power|attack|combat|participation/i.test(token);
  const defensive = /protect|defeat|eliminat|rescue|prevent/i.test(token);
  const close = Math.abs(ctx.gap) <= 2 && ctx.rivals.length > 0;
  const score = ctx.weights.responseReadiness + (defensive ? 4 : 0)
    + (combat && close && ctx.advanced ? 2 : 0)
    - (combat && !shouldParticipate(ctx) && !defensive ? 6 : 0);
  return { command: action, reasonCode: 'response.resolve', score };
}
