import type { RuleNode } from './types';
import type { GameState,EventPlacementState } from '../schema/game';

export const EVENT_PLACEMENT_REVEALED = 'after_event_placement_revealed';
export const EVENT_CHALLENGE = 'challenge_revealed_event';
export const CONTROLLER_CHALLENGED_EVENT_HERE = 'controller_challenged_event_at_current_battlefield';
export const BASE_POWER_WHERE_RULE = 'attack.basePowerWhere';
const record = (x:unknown):RuleNode => x && typeof x==='object' && !Array.isArray(x) ? x as RuleNode : {};
export function isControllerBasePowerMultiplier(m: RuleNode): boolean {
 const s=record(m.scope);
 return m.type==='power_bonus' && m.rule==='attack.basePower' && m.operation==='multiply' && m.amount===3 &&
   m.duration==='this_round' && Object.keys(m).length===6 && s.subject==='controller' && s.value===3 && Object.keys(s).length===2;
}
export function eventRevealAttributes(text:string|undefined):string[]{
 const t=text??'';
 return [['力量',/力量/],['迅捷',/迅捷|敏捷/],['魔术',/魔术/],['特殊',/特殊/],['宝具',/宝具/]]
   .filter(([,re])=>(re as RegExp).test(t)).map(([name])=>name as string);
}
export function effectiveEventPlacementVp(p: EventPlacementState): number {
 return (p.victoryPoints??0)+3*(p.challengedByPlayerIds?.length??0);
}
export function challengedEventAtController(s:GameState,id:string):boolean {
 const loc=s.players.find(p=>p.id===id)?.locationId;
 return !!loc && s.eventPlacements.some(p=>p.locationId===loc && p.visibility.scope==='public' && p.challengedByPlayerIds?.includes(id));
}
