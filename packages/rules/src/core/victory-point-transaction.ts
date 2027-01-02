import {observeTohnoVp} from '../ability/shiki-tohno-native';
import {ensureCielRoundVpLedger,observeCielRoundVpCredits} from '../ability/ciel-doctrine';
import type { SafeEvent } from '../ability/types';
import type { GameState } from '../schema/game';
import { akihaVictoryPointGain } from '../ability/akiha-red-vermilion';
import { ivanBeastFormVictoryPointGain } from '../ability/ivan-mandricardo';
import { isLocationResourceGainForbidden } from './rule-overrides';

export type VictoryPointSemantic='ability'|'cost'|'refund'|'score'|'rule'|'transfer'|'correction';
export type VictoryPointGainPolicy='standard'|'battle_adjusted'|'bypass';
type VictoryPointProof={before:number;after:number;delta:number};
export interface VictoryPointCommit {
  playerId:string;
  after:number;
  semantic:VictoryPointSemantic;
  /** Controls gain-side rule enforcement on positive deltas:
   * - 'standard' (default): enforces location VP gain forbid + Akiha Red Vermilion halving.
   * - 'battle_adjusted': enforces location VP gain forbid; caller already applied battle-scoped remainder halving.
   * - 'bypass': skips gain-side forbid/halving (reserved for balance swaps such as Fou rescue). */
  gainPolicy?:VictoryPointGainPolicy;
  /** Only an actual conversion may add or retract an earned receipt. Ordinary balance corrections do neither. */
  correctionCredit?:'earned_from_conversion'|'remove_converted_credit';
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
  /** Scoring plans defer card effects until the returned state is actually adopted. */
  deferCielRoundReceipt?:boolean;
}

/** Internal balance-only primitive; all external VP mutations must go through commitVictoryPoints. */
function setVictoryPoints(player:{vp:number},after:number):VictoryPointProof {
  const before=player.vp;
  player.vp=after;
  return {before,after,delta:after-before};
}

// Keep receipts by recipient, including equal consecutive gains. Costs and
// refunds never offset earnings. Only a conversion corrects a prior credit.
export function noteRoundVp(state:GameState,playerId:string,delta:number,semantic:VictoryPointSemantic,correctionCredit?:VictoryPointCommit['correctionCredit']):void {
  const credits=state.roundVpCredits;
  if (!credits || semantic==='cost' || semantic==='refund' || !delta) return;
  if (delta>0) {
    if(semantic!=='correction'||correctionCredit==='earned_from_conversion')credits.push({playerId,amount:delta});
  }
  else if (semantic==='correction'&&correctionCredit==='remove_converted_credit') {
    for (let i=credits.length-1;i>=0;i--) {
      const row=credits[i]!;
      if (row.playerId!==playerId) continue;
      row.amount=Math.max(0,row.amount+delta);
      break;
    }
  }
}

export const HASSAN_ROUND_VP='servant.hassan.skill.sc-hassan-np.double-win-vp';

/** Single authoritative VP write gate. Enforces gain-side forbid/halving, records round ledger, and emits receipts. */
export function commitVictoryPoints(
  state:GameState, input:VictoryPointCommit, sink:SafeEvent[]|undefined=state.abilityRuntime?.events,
): VictoryPointProof & {event?:SafeEvent} {
  const {playerId,after,semantic,gainPolicy='standard',eventType,details,emitZero,correctionCredit,deferCielRoundReceipt,...provenance}=input;
  const player=state.players.find(entry=>entry.id===playerId);
  if (!player) throw new Error('UNKNOWN_VICTORY_POINT_PLAYER');
  let resolvedAfter=after;
  const rawDelta=after-player.vp;
  if (rawDelta>0 && semantic!=='cost' && semantic!=='refund' && semantic!=='correction' && gainPolicy!=='bypass') {
    const lionKingNoVp = state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId]?.lionking_no_vp_round === state.round.roundNumber;
    const effectiveDelta=(isLocationResourceGainForbidden(state,playerId,'vp') || lionKingNoVp)
      ? 0
      : (gainPolicy==='battle_adjusted'
        ? rawDelta
        : ivanBeastFormVictoryPointGain(state,playerId,akihaVictoryPointGain(state,playerId,rawDelta),{
          ...(provenance.battlefieldId ? { battlefieldId: provenance.battlefieldId } : {}),
          autoRevealOnBattleWin: false,
        }));
    resolvedAfter=player.vp+effectiveDelta;
  }
  const proof=setVictoryPoints(player,Math.max(0,resolvedAfter));
  ensureCielRoundVpLedger(state);
  noteRoundVp(state,playerId,proof.delta,semantic,correctionCredit);
  observeTohnoVp(state,input,proof);
  const settleReceipt=()=>{if(!deferCielRoundReceipt&&semantic!=='ability'&&semantic!=='correction'&&proof.delta>0)observeCielRoundVpCredits(state);};
  if (!sink || (!emitZero&&proof.delta===0)) {settleReceipt();return proof;}
  const event:SafeEvent={
    ...provenance,type:eventType??(semantic==='ability'?'victory_points_adjusted':'victory_points_committed'),
    playerId,resource:'victory_points',...proof,
    details:{...details,vpSemantic:semantic},
  };
  sink.push(event);
  settleReceipt();
  return {...proof,event};
}
