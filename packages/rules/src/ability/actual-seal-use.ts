import {commitVictoryPoints} from '../core/victory-point-transaction';
import type {GameState} from '../schema/game';
import type {PlayerId} from './types';
import { fujinoPhysicalInjury, FUJINO_INJURY_ABILITY } from './fujino-injury-draw';

// One last-use round per actor, not a list of commands. An ordinary and a Ruler seal
// used by the same player still qualify as one opponent. These are numeric, persisted flags.
const lastUse = 'seal.use.lastRound';
const boundUse = (id: PlayerId) => 'seal.ruler.target.lastRound:' + id;

export function recordActualSealUse(state:GameState, actor:PlayerId, rulerTarget?:PlayerId):void {
  const runtime=state.abilityRuntime, round=state.round.roundNumber;
  if(!runtime || !Number.isSafeInteger(round) || round<1 || !state.players.some(p=>p.id===actor) ||
    (rulerTarget!==undefined && (!state.players.some(p=>p.id===rulerTarget) || rulerTarget===actor)))
    throw new Error('Invalid actual seal use');
  const bags=runtime.structuredPlayerFlagsByPlayer ??= {};
  const bag=bags[actor] ??= {};
  bag[lastUse]=round;
  if(rulerTarget!==undefined) bag[boundUse(rulerTarget)]=round;
  const wrist = fujinoPhysicalInjury(state,actor,'wrist');
  const wearer = wrist && state.players.find(p => p.id === actor);
  if (wrist && wearer && wearer.vp > 0) {
    commitVictoryPoints(state,{eventType:'injury_seal_vp_loss',playerId:actor,after:Math.max(0,wearer.vp-1),
      semantic:'rule',sourceCardId:wrist.instanceId,abilityId:FUJINO_INJURY_ABILITY,controllerId:actor});
  }
}

// Pass authoritative participants, not all colocated players. The caller decides
// which combat window is being resolved. Querying does not allocate or mutate state.
export function countActualSealUsingOpponents(state:GameState, controller:PlayerId, participants:readonly PlayerId[]):number {
  const ids=new Set(participants);
  if(!ids.delete(controller)) return 0;
  let count=0;
  for(const id of ids) if(state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[id]?.[lastUse]===state.round.roundNumber) count++;
  return count;
}

export function lastRulerUseAgainst(state:GameState, actor:PlayerId, target:PlayerId):number|undefined {
  const value=state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[actor]?.[boundUse(target)];
  return typeof value==='number' && Number.isSafeInteger(value) && value>=1 && value<=state.round.roundNumber ? value:undefined;
}

export function actualSealUsedThisRound(state: GameState, actor: PlayerId): boolean {
  return state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[actor]?.[lastUse] === state.round.roundNumber;
}
