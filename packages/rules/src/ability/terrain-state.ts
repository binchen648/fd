import { alicePhantom } from './alice-play-and-loss';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { neutralEventTerrainSlotAdjustment } from './event-rule';

export type TerrainSlots = Array<string | null>;
type TerrainStore = {
  terrainAssignments?: Record<string, TerrainSlots>;
  terrainBonuses?: Array<Record<string, unknown>>;
  terrainStateVersion?: number;
  retainedTerrain?: Record<string,{locationId:string;round:number;value:number}>;
  terrainCompatibility?: { strategy: 'saved-index-only'; historicalIdentityVerified: false };
};
const peek = (s: GameState) => (s as unknown as { modeState?: TerrainStore }).modeState;
const store = (s: GameState) => ((s as unknown as { modeState?: TerrainStore }).modeState ??= {});

/** Shared low-level writer. The caller owns source, timing and location
 * authorization; recording a bonus never occupies a physical terrain slot. */
export function terrainBonusWriteRows(s:GameState):Array<Record<string,unknown>> {
  return store(s).terrainBonuses??=[];
}
/** A retained base is personal; it never occupies a destination slot. */
export function retainedTerrainValue(s:GameState,actor:string,location:string):number|undefined {
  const v=peek(s)?.retainedTerrain?.[actor];
  return v&&v.round===s.round.roundNumber&&v.locationId===location&&s.players.some(p=>p.id===actor&&p.status==='active'&&p.locationId===location)?v.value:undefined;
}
export function terrainSlotValues(s:GameState,location:LocationId,values:readonly number[],playerId?:string):readonly number[] {
  const {addition,disabled}=neutralEventTerrainSlotAdjustment(s,location,playerId);
  if(disabled)return values.map(()=>0);
  return addition?values.map(value=>value+addition):values;
}
export function ownedTerrainBase(s:GameState,actor:string,location:string):number {
  const retained=retainedTerrainValue(s,actor,location);if(retained!==undefined)return retained;
  const field=s.map.locations.find(l=>l.id===location);
  const values=field?terrainSlotValues(s,field.id,field.terrainBonuses??[],actor):[];
  return terrainIndexes(s,actor,location).reduce((sum,idx)=>sum+(values[idx]??0),0);
}
export function retainTerrainBase(s:GameState,actor:string,location:string,value:number):void {
  if(value!==0)(store(s).retainedTerrain??={})[actor]={locationId:location,round:s.round.roundNumber,value};
}
/** Pure compatibility read. Saved indexes cannot prove a legacy array's historical slot identities. */
export function terrainSlots(s: GameState, locationId: string): TerrainSlots {
  const location = s.map.locations.find(l => l.id === locationId);
  const count = location?.terrainBonuses?.length ?? 0;
  const saved = peek(s)?.terrainAssignments?.[locationId];
  if ((!location && saved !== undefined) || saved === null) throw new Error(`Invalid terrain snapshot at ${locationId}; manual review required`);
  const raw = saved ?? [];
  if (!Array.isArray(raw) || raw.length > count || raw.some(id => id !== null &&
    (typeof id !== 'string' || !s.players.some(p => p.id === id)))) throw new Error(`Invalid terrain snapshot at ${locationId}; manual review required`);
  return Array.from({ length: count }, (_, i) => raw[i] ?? null);
}
export function occupiedTerrainSlots(s: GameState, locationId: string): TerrainSlots {
  return terrainSlots(s, locationId).map(id => id && s.players.some(p => p.id === id && p.status === 'active' && p.locationId === locationId) ? id : null);
}
export function phantomTerrainIndex(s:GameState,id:string,location:string):number|undefined {
  const ph=alicePhantom(s,id),idx=ph?.terrainSlot;
  if(ph?.location!==location || idx===undefined || !Number.isSafeInteger(idx) || idx<0)return undefined;
  return occupiedTerrainSlots(s,location)[idx]===null ? idx : undefined;
}
export function terrainSlotsWithPhantoms(s:GameState,location:string):TerrainSlots {
  const slots=occupiedTerrainSlots(s,location);
  for(const p of s.players){
    const i=phantomTerrainIndex(s,p.id,location);
    if(i!==undefined && slots[i]===null)slots[i]=p.id;
  }
  return slots;
}
export function terrainIndexes(s: GameState, playerId: string, locationId: string): number[] {
  return occupiedTerrainSlots(s, locationId).flatMap((id, i) => id === playerId ? [i] : []);
}
/** Validate everything before changing any state; never guess missing historical positions. */
export function normalizeTerrainState(s: GameState): void {
  const previous = peek(s);
  if (previous?.terrainStateVersion !== undefined && previous.terrainStateVersion !== 1) throw new Error('Unsupported terrain snapshot version');
  if (previous?.terrainAssignments !== undefined && (!previous.terrainAssignments ||
    typeof previous.terrainAssignments !== 'object' || Array.isArray(previous.terrainAssignments))) throw new Error('Invalid terrain snapshot assignments');
  const normalized = Object.fromEntries(Object.keys(previous?.terrainAssignments ?? {}).map(id => [id, occupiedTerrainSlots(s, id)]));
  const target = store(s);
  if (previous?.terrainStateVersion === undefined && Object.keys(normalized).length) {
    target.terrainCompatibility = { strategy: 'saved-index-only', historicalIdentityVerified: false };
  }
  target.terrainAssignments = normalized;
  target.terrainStateVersion = 1;
}
export function releaseTerrain(s: GameState, playerId: string): boolean {
  const personal=peek(s)?.retainedTerrain;
  if(personal)delete personal[playerId];
  const assignments = peek(s)?.terrainAssignments;
  if (!assignments) return false;
  const changes = Object.keys(assignments).map(id => {
    const slots = terrainSlots(s, id);
    return { id, had: slots.includes(playerId), slots: slots.map(p => p === playerId ? null : p) };
  });
  for (const entry of changes) if (entry.had) assignments[entry.id] = entry.slots;
  return changes.some(entry => entry.had);
}
/** Pure slot selection shared with the deployment preview. */
export function preferredDeploymentTerrainIndex(s: GameState, playerId: string, locationId: string, allowed: number[]): number | undefined {
  const slots = occupiedTerrainSlots(s, locationId);
  const values = s.map.locations.find(l => l.id === locationId)?.terrainBonuses ?? [];
  const existing = slots.indexOf(playerId);
  if (existing >= 0) return existing;
  const unavailable=terrainSlotsWithPhantoms(s,locationId);
  const index = allowed.filter(i => Number.isInteger(i) && i >= 0 && i < slots.length && unavailable[i] === null)
    .sort((a, b) => values[b]! - values[a]! || a - b)[0];
  return index;
}
/** Ordinary deployment only: a future NP cannot use this to bypass its separate ruling. */
export function assignDeploymentTerrain(s: GameState, playerId: string, locationId: string, allowed: number[]): number | undefined {
  const slots = occupiedTerrainSlots(s, locationId);
  const existing = slots.indexOf(playerId);
  if (existing >= 0) return existing;
  const index = preferredDeploymentTerrainIndex(s, playerId, locationId, allowed);
  if (index === undefined) return undefined;
  slots[index] = playerId;
  normalizeTerrainState(s);
  store(s).terrainAssignments![locationId] = slots;
  return index;
}
export function resetTerrain(s: GameState): void {
  delete store(s).retainedTerrain;
  store(s).terrainAssignments = {};
  store(s).terrainStateVersion = 1;
}

/** Both characters' ordinary body positions, not personal retained terrain or phantom tokens.
 * Preparation is pure and preserves the exact indexes rather than reselecting a free slot. */
type DeploymentExchange = Readonly<{
  actorId: string; targetId: string; from: LocationId; to: LocationId;
  actorSlots: readonly number[]; targetSlots: readonly number[];
  sameLocationDistinctPosition: boolean;
}>;
export function prepareDeploymentPositionExchange(s: GameState, actorId: string, targetId: string): DeploymentExchange | undefined {
  const actor = s.players.find(p => p.id === actorId && p.status === 'active');
  const target = s.players.find(p => p.id === targetId && p.status === 'active');
  const from = actor?.locationId, to = target?.locationId;
  if (!from || !to || actorId === targetId) return undefined;
  const actorSlots = terrainIndexes(s, actorId, from), targetSlots = terrainIndexes(s, targetId, to);
  // A two-slot deployment is a special position, not two independently moveable players.
  // Until a multi-slot exchange is ruled, do not redistribute either player's slots.
  if (actorSlots.length > 1 || targetSlots.length > 1) return undefined;
  return { actorId, targetId, from, to, actorSlots, targetSlots,
    sameLocationDistinctPosition: from === to && (actorSlots.length > 0 || targetSlots.length > 0) };
}

/** Commit both physical positions before either player's movement/deployment effects run.
 * Callers perform the shared movement/deployment legality and payment checks first. */
export function commitDeploymentPositionExchange(s: GameState, exchange: DeploymentExchange): boolean {
  const live = prepareDeploymentPositionExchange(s, exchange.actorId, exchange.targetId);
  if (!live || JSON.stringify(live) !== JSON.stringify(exchange) ||
      (live.from === live.to && !live.sameLocationDistinctPosition)) return false;
  const {actorId, targetId, from, to} = live;
  const actor = s.players.find(p => p.id === actorId)!, target = s.players.find(p => p.id === targetId)!;
  const locations = [...new Set([from, to])];
  const swapped = locations.map(location => ({
    location, slots: occupiedTerrainSlots(s, location).map(id => id === actorId ? targetId : id === targetId ? actorId : id),
  }));
  normalizeTerrainState(s);
  if (from !== to) {
    releaseTerrain(s, actorId);
    releaseTerrain(s, targetId);
  }
  actor.locationId = to;
  target.locationId = from;
  for (const {location, slots} of swapped) {
    if (slots.length) store(s).terrainAssignments![location] = slots;
  }
  return true;
}
