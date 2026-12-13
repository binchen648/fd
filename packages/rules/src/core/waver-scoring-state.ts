import type {GameState} from '../schema/game';
export const predictionKey=(id:string,round:number)=>JSON.stringify([id,round]);
export function blocksPredictedRecon(s:GameState,id:string):boolean {
  return s.abilityRuntime?.abilityUsage['recon-excluded:'+predictionKey(id,s.round.roundNumber)]===1;
}
