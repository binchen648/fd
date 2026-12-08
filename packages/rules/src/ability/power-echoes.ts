import type { AuthoringAbility, RuleNode } from './types';
import type { GameState } from '../schema/game';

export const ECHO_COLLECTION_CARD='servant.baobhan.skill.sc-baobhan-1';
export const ECHO_HUNT_CARD='servant.baobhan.skill.sc-baobhan-2';
export const ECHO_COLLECTION='sc-baobhan-1.blessed-successor';
export const ECHO_HUNT='sc-baobhan-2.fairy-vampirism';
export const DECLARE_ECHO_COLLECTION='bind_opponent_power_echoes';
export const DECLARE_ECHO_HUNT='compare_bound_echo_and_defeat_body';
export const ECHO_COLLECTION_CHOICE='power-echo-players';
export const ECHO_HUNT_CHOICE='power-echo-instance';
export const ECHO_CREATED='power_echo_created';
export const ECHO_HUNT_SETTLED='power_echo_hunt_settled';
export const ECHO_ARMED='power_echo_armed';

type Echo={id:string; bodyId:string; power:number; round:number; sourceId:string; controllerId:string; battlefieldId:string};
type Claim={id:string; round:number; sourceId:string; controllerId:string; battlefieldId:string; targets:string[]; departed:string[]};
type Hunt={id:string; round:number; sourceId:string; controllerId:string; echoId:string};
export type PowerEchoState={echoes:Echo[]; claims:Claim[]; hunts:Hunt[]};
export function powerEchoState(s:GameState):PowerEchoState|undefined {
  return (s as GameState&{modeState?:{powerEchoes?:PowerEchoState}}).modeState?.powerEchoes;
}
export function isPowerEchoAbility(cardId:string,a:AuthoringAbility,e:RuleNode):boolean {
  const collect=e.type===DECLARE_ECHO_COLLECTION;
  const phase=collect?'combat':'action';
  return (collect || e.type===DECLARE_ECHO_HUNT) && Object.keys(e).length===1 &&
    cardId===(collect?ECHO_COLLECTION_CARD:ECHO_HUNT_CARD) && a.id===(collect?ECHO_COLLECTION:ECHO_HUNT) &&
    a.kind==='phase_action' && a.execution?.mode==='automatic' &&
    a.activation?.phase===phase && a.activation?.requiresSourceState==='active' &&
    a.activation?.opens===(collect?'controller_combat_action_window':'controller_action_window') &&
    Object.keys(a.activation).length===3 && a.effects?.length===1 &&
    [a.targets,a.conditions,a.cost,a.ruleModifiers,a.creates].every(x=>x===undefined||Array.isArray(x)&&x.length===0);
}
