import type {GameState} from '../schema/game';
const DOUMAN = 'master.u-olga-marie.skill.apostle-douman';
const TERRAIN = 'uolga.douman.terrain';

/** The terrain award and the phase-use fact must both belong to this exact play. */
export function doumanTerrainActivated(s:GameState, sourceId:string, controllerId:string):boolean {
  const round=s.round.roundNumber;
  const source=s.cards.find(c=>c.instanceId===sourceId);
  if(!source || source.controllerPlayerId!==controllerId) return false;
  const playedNP=source.definitionId==='master.u-olga-marie.skill.np-douman';
  if(!playedNP && (source.definitionId!==DOUMAN || s.abilityRuntime?.usedAbilities[sourceId+':'+TERRAIN]!==round)) return false;
  const origin=playedNP?'uolga.np-douman.terrain':TERRAIN;
  const entries=(s as GameState & {modeState?:{terrainMultipliers?:Record<string,unknown>[]}}).modeState?.terrainMultipliers;
  return Array.isArray(entries) && entries.some(e=>e.sourceCardId===sourceId && e.abilityId===origin &&
    e.playerId===controllerId && e.multiplier===3 && e.expiresAtRound===round+1);
}
