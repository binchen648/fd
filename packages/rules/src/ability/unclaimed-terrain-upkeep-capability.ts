import {commitVictoryPoints} from '../core/victory-point-transaction';
import type { GameState } from '../schema/game';
import { getEnabledLocations } from '../core/map-engine';
import { isActiveAbilitySource } from '../core/card-source-state';
import { occupiedTerrainSlots, releaseTerrain } from './terrain-state';
import type { AuthoringAbility, ExecutableCardDefinition } from './types';

export const UNCLAIMED_TERRAIN = 'unclaimed_battlefield_terrain_bonus';
export const TERRAIN_UPKEEP = 'same_battlefield_opponent_terrain_upkeep';
export function containsTerrainCapability(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsTerrainCapability);
  if (!value || typeof value !== 'object') return false;
  const node = value as Record<string, unknown>;
  return node.type === UNCLAIMED_TERRAIN || node.type === TERRAIN_UPKEEP || Object.values(node).some(containsTerrainCapability);
}
/** Preserve the reviewed identity-free passive envelope; arbitrary nested effects are not accepted. */
export function isTerrainCapability(a: AuthoringAbility): boolean {
  const empty = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0;
  const effect = a.effects?.[0];
  return a.kind === 'passive' && empty(a.activation) && a.conditions?.length === 0 && a.targets?.length === 0 &&
    a.cost?.length === 0 && a.creates?.length === 0 && a.ruleModifiers?.length === 0 && empty(a.lifecycle) && empty(a.limit) && empty(a.visibility) &&
    a.responseWindow?.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window' &&
    Object.keys(a.responseWindow).length === 2 && a.execution?.mode === 'automatic' &&
    Array.isArray(a.execution.allowedOperations) && !a.execution.allowedOperations.length && a.effects.length === 1 &&
    !!effect && (effect.type === UNCLAIMED_TERRAIN && Object.keys(effect).length === 1 ||
      effect.type === TERRAIN_UPKEEP && effect.victoryPointCost === 2 && Object.keys(effect).length === 2);
}
function providers(s: GameState, ownerId: string, type: string) {
  const owner = s.players.find(p => p.id === ownerId && p.status === 'active');
  if (!owner || !s.abilityRuntime) return [];
  return s.cards.flatMap(source => {
    const definition = s.abilityRuntime!.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
    if (source.ownerPlayerId !== ownerId || source.controllerPlayerId !== ownerId ||
        !isActiveAbilitySource(s, source.instanceId, { allowPlayableSkillZonePassive: true }) ||
        definition?.cardType !== 'master_skill' ||
        definition.ownerId !== owner.masterCardId) return [];
    return definition.abilities.filter(a => isTerrainCapability(a) && a.effects[0]!.type === type)
      .map(ability => ({ sourceCardId: source.instanceId, abilityId: ability.id, controllerId: ownerId }));
  });
}
function battlefield(s: GameState, locationId: string) {
  return getEnabledLocations(s.map, s.locationConfig).find(l => l.id === locationId && l.tags.includes('battlefield'));
}
export function unclaimedBattlefieldTerrainBonus(s: GameState, playerId: string, locationId: string): number {
  const owner = s.players.find(p => p.id === playerId && p.status === 'active' && p.locationId === locationId);
  const location = battlefield(s, locationId);
  if (!owner || !location || !providers(s, playerId, UNCLAIMED_TERRAIN).length) return 0;
  const occupied = occupiedTerrainSlots(s, locationId);
  return (location.terrainBonuses ?? []).reduce((sum, value, index) => sum + (occupied[index] === null ? value : 0), 0);
}
/** Called only at the shared, deduplicated action-turn event boundary. */
export function settleTerrainUpkeep(s: GameState, eventId: string, targetId: string,
  protectedFrom: (targetId: string, controllerId: string) => boolean): void {
  const target = s.players.find(p => p.id === targetId && p.status === 'active');
  if (!target?.locationId || s.round.activePhase !== 'action' || s.round.prioritySeat !== target.seat ||
      !battlefield(s, target.locationId)) return;
  const locationId=target.locationId;
  const mode=(s as GameState & {modeState?:{terrainBonuses?:Record<string,unknown>[]}}).modeState;
  const isDeploymentTerrain=(e:Record<string,unknown>)=>{
    if(e.playerId!==targetId || e.locationId!==locationId || e.layer!=='base' || e.duration!=='this_round' ||
       e.sourceMustRemainActive!==undefined || e.expiresAtRound!==s.round.roundNumber+1 || typeof e.abilityId!=='string')return false;
    const card=s.cards.find(c=>c.instanceId===e.sourceCardId);
    if(!card || card.generatedBy || card.ownerPlayerId!==targetId)return false;
    const def=s.abilityRuntime?.pack.cards[card.definitionId] as ExecutableCardDefinition|undefined;
    return def?.cardType==='master_skill' && def.ownerId===target.masterCardId &&
      def.abilities.some(a=>a.id===e.abilityId && a.activation.trigger==='after_player_deployed_to_location');
  };
  const hasCurrentTerrain=()=>occupiedTerrainSlots(s,locationId).includes(targetId) ||
    (Array.isArray(mode?.terrainBonuses)&&mode.terrainBonuses.some(isDeploymentTerrain));
  if(!hasCurrentTerrain())return;
  const sources = s.players.filter(p => p.id !== targetId && p.status === 'active' && p.locationId === target.locationId)
    .sort((a, b) => a.seat - b.seat).flatMap(p => providers(s, p.id, TERRAIN_UPKEEP));
  for (const source of sources) {
    if (protectedFrom(targetId, source.controllerId) || !hasCurrentTerrain()) continue;
    if (target.vp >= 2) {
      commitVictoryPoints(s,{...source,eventType:'ability_cost_paid',playerId:targetId,after:target.vp-2,semantic:'cost',
        details:{paymentKey:`terrain-upkeep:${eventId}:${source.sourceCardId}`}});
    } else {
      if(occupiedTerrainSlots(s,locationId).includes(targetId))releaseTerrain(s,targetId);
      if(Array.isArray(mode?.terrainBonuses))mode.terrainBonuses=mode.terrainBonuses.filter(e=>!isDeploymentTerrain(e));
      s.abilityRuntime!.events.push({ type: 'terrain_upkeep_lost', playerId: targetId, ...source, details: { locationId: target.locationId } });
    }
  }
}
