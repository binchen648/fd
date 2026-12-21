import type { SafeEvent } from '../ability/types';
import type { GameState } from '../schema/game';

export type VictoryPointSemantic='ability'|'cost'|'refund'|'score'|'rule'|'transfer'|'correction';
type VictoryPointProof={before:number;after:number;delta:number};
export interface VictoryPointCommit {
  playerId:string;
  after:number;
  semantic:VictoryPointSemantic;
  eventType?:string;
  sourceCardId?:string;
  controllerId?:string;
  abilityId?:string;
  sourceAbilityId?:string;
  visibility?:string;
  battlefieldId?:string;
  battleId?:string;
  battlePhaseResolutionId?:string;
  triggerEventId?:string;
  resultId?:string;
  revision?:number;
  requestedDelta?:number;
  roundNumber?:number;
  qualifyingPlayerIds?:string[];
  details?:Record<string,string|undefined>;
  emitZero?:boolean;
}

/** Balance-only primitive for cloned reducers/simulations and established non-ability receipts. */
export function setVictoryPoints(player:{vp:number},after:number):VictoryPointProof {
  const before=player.vp;
  player.vp=after;
  return {before,after,delta:after-before};
}

// Keep receipts by recipient, including equal consecutive gains. Costs and
// refunds never offset earnings. Only a conversion corrects a prior credit.
export function noteRoundVp(state:GameState,playerId:string,delta:number,semantic:VictoryPointSemantic):void {
  const credits=state.roundVpCredits;
  if (!credits || semantic==='cost' || semantic==='refund' || !delta) return;
  if (delta>0) credits.push({playerId,amount:delta});
  else if (semantic==='correction') {
    for (let i=credits.length-1;i>=0;i--) {
      const row=credits[i]!;
      if (row.playerId!==playerId) continue;
      row.amount=Math.max(0,row.amount+delta);
      break;
    }
  }
}

export const HASSAN_ROUND_VP='servant.hassan.skill.sc-hassan-np.double-win-vp';

/** One before/after proof at the actual write. Rules still own amount/eligibility, timing and visibility. */
export function commitVictoryPoints(
  state:GameState, input:VictoryPointCommit, sink:SafeEvent[]|undefined=state.abilityRuntime?.events,
): VictoryPointProof & {event?:SafeEvent} {
  const {playerId,after,semantic,eventType,details,emitZero,...provenance}=input;
  const player=state.players.find(entry=>entry.id===playerId);
  if (!player) throw new Error('UNKNOWN_VICTORY_POINT_PLAYER');
  const proof=setVictoryPoints(player,after);
  noteRoundVp(state,playerId,proof.delta,semantic);
  if (!sink || (!emitZero&&proof.delta===0)) return proof;
  const event:SafeEvent={
    ...provenance,type:eventType??(semantic==='ability'?'victory_points_adjusted':'victory_points_committed'),
    playerId,resource:'victory_points',...proof,
    details:{...details,vpSemantic:semantic},
  };
  sink.push(event);
  return {...proof,event};
}
