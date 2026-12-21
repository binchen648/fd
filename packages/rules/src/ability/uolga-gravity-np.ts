import type {GameState} from '../schema/game';
import type {AuthoringAbility} from './types';
export const gravityNpActions = [
  ['muramasa','uolga_remove_top_three_add_printed_power',6],
  ['rasputin','uolga_block_event_battle_rewards_this_round',4],
  ['douman','uolga_schedule_battle_end_steal',2],
] as const;
export const npId=(name:string)=>'master.u-olga-marie.skill.np-'+name;
export const npAction=(name:string)=>'uolga.np-'+name+'.action';
export function acceptsGravityNp(cardId:string,a:AuthoringAbility):boolean {
 const row=gravityNpActions.find(([name])=>cardId===npId(name)&&a.id===npAction(name));
 return !!row&&a.kind==='phase_action'&&a.activation.phase==='action'&&a.activation.opens==='controller_action_window'&&a.activation.requiresSourceState==='active'&&
   Object.keys(a.activation).length===3&&a.execution.mode==='automatic'&&a.cost.length===1&&a.cost[0]?.type==='pay_mana'&&a.cost[0].amount===row[2]&&
   a.effects.length===1&&a.effects[0]?.type===row[1]&&Object.keys(a.effects[0]).length===1&&!a.conditions.length&&!a.targets.length&&!a.creates.length&&!a.ruleModifiers.length;
}
export const gravityUse=(round:number,src:string,actor:string)=>'uolga-gravity:'+round+':'+src+':'+actor;
export const NP_RESTORED_EVENT_SHARE='uolga.np-rasputin.protected_event_share';
export const gravityAwardKey=(round:number,payer:string)=>'uolga-event-award:'+round+':'+payer;
export function rewardBlockSources(s:GameState):string[] {
 const r=s.abilityRuntime;if(!r)return [];
 return s.players.filter(p=>r.abilityUsage[gravityAwardKey(s.round.roundNumber,p.id)]===1).map(p=>p.id);
}
