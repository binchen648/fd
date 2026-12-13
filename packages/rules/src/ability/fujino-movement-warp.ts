import type { GameState } from '../schema/game';
import type { LocationId, MapDefinition } from '../schema/location';
import type { AuthoringAbility } from './types';

export const FUJINO_WARP_CARD = 'master.fujino.skill.s2';
export const FUJINO_WARP_ACTIVATE = 'activate_movement_topology_override';
const ARROWS = [
  {from:'magic_workshop', original:'miyama_town', to:'shinto'},
  {from:'shinto', original:'recon', to:'miyama_town'},
  {from:'miyama_town', original:'shinto', to:'recon'},
] as const;

export function isFujinoWarpAbility(a: AuthoringAbility | undefined, id: string): boolean {
  const e = a?.effects[0];
  return id==='master.fujino.skill.s3' && a?.id==='fujino.s3.bend-space' &&
    a.kind==='phase_action' && a.execution.mode==='automatic' && !a.execution.allowedOperations.length &&
    a.activation.phase==='action' && a.activation.opens==='controller_action_window' &&
    a.activation.requiresSourceState==='active' && Object.keys(a.activation).length===3 &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    a.effects.length===1 && e?.type===FUJINO_WARP_ACTIVATE && Object.keys(e).length===4 &&
    e.stateKey==='fujino.injury-warp' && e.linkedOverrideDefinitionId===FUJINO_WARP_CARD &&
    Array.isArray(e.replacements) && e.replacements.length===ARROWS.length && e.replacements.every((edge,i) =>
      !!edge && typeof edge==='object' && Object.keys(edge).length===2 && edge.from===ARROWS[i]?.from && edge.to===ARROWS[i]?.to);
}

function activeWarpSource(s: GameState, instanceId: string): boolean {
  const r=s.abilityRuntime;
  const c=s.cards.find(card=>card.instanceId===instanceId);
  return !!r && !!c && c.definitionId===FUJINO_WARP_CARD && c.zone==='skill' && c.visibility.scope==='public' &&
    c.ownerPlayerId===c.controllerPlayerId && r.cardState[instanceId]?.active === true &&
    r.cardState[instanceId]?.faceDown === false && s.players.some(p=>p.id===c.controllerPlayerId &&
      p.status==='active' && p.masterCardId==='master.fujino') &&
    (r.pack.cards['master.fujino.skill.s3']?.abilities.some(a=>isFujinoWarpAbility(a,'master.fujino.skill.s3')) ?? false);
}

function warpActive(s: GameState): boolean {
  return s.cards.some(c => c.definitionId===FUJINO_WARP_CARD && activeWarpSource(s,c.instanceId));
}

/** Warp is explicitly activated in the skill zone, not played as an active attack. */
export function canRepairFujinoWarp(s: GameState, sourceId: string, a: AuthoringAbility): boolean {
  const phase = a.activation.phase;
  return (phase==='preparation'||phase==='advance'||phase==='action'||phase==='combat') &&
    a.id===`fujino.s2.repair.${phase}` && a.kind==='phase_action' && a.execution.mode==='automatic' &&
    a.activation.requiresSourceState==='active' &&
    a.activation.opens===(phase==='combat'?'controller_combat_action_window':'controller_action_window') &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    a.effects.length===1 && a.effects[0]?.type==='close_source_card' && Object.keys(a.effects[0]).length===1 &&
    activeWarpSource(s,sourceId);
}

export function effectiveMovementMap(s: GameState): MapDefinition {
  if (!warpActive(s)) return s.map;
  return {...s.map, locations:s.map.locations.map(l=>{
    const edge=ARROWS.find(e=>e.from===l.id);
    if (!edge || !l.movementLinks.includes(edge.original)) return l;
    const replacement=s.map.locations.find(loc=>loc.id===edge.to);
    const usable=!!replacement && (replacement.enabledByDefault || s.locationConfig.enabledLocationIds.includes(edge.to));
    return {...l,movementLinks:[...new Set(l.movementLinks.flatMap(to=>to===edge.original ? (usable ? [edge.to] : []) : [to]))]};
  })};
}

export function printedMovementArrow(s:GameState, from:LocationId, to:LocationId): LocationId {
  const edge=ARROWS.find(e=>e.from===from&&e.to===to);
  return edge && warpActive(s) && s.map.locations.some(l=>l.id===from&&l.movementLinks.includes(edge.original)) ? edge.original : to;
}
