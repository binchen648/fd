import { eventAffectsPlayer } from './alien-blank-earth';
import { actualSealUsedThisRound } from './actual-seal-use';
import { ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';
import { groupLocation, groupedAt } from './moon-merge';
import { moonEventEffectLocation } from './moon-event-locality';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';

export const INTERSTELLAR_MOUNTAIN_RANGE = {
  id:'event.alien_god.interstellar_mountain_range', name:'星间都市山脉', printedReward:5,
} as const;

const advanceDeploy = (location:string) => 'lostbelt.olympus.advance-deploy:'+location;

export function recordMountainAdvanceDeployment(state:GameState, playerId:string, location:string):void {
  const runtime=state.abilityRuntime;
  if(!runtime || state.round.activePhase!=='advance' || !state.map.locations.some(row=>row.id===location) ||
    !state.eventPlacements.some(source=>source.eventCardId===INTERSTELLAR_MOUNTAIN_RANGE.id))return;
  const bags=runtime.structuredPlayerFlagsByPlayer??={};
  (bags[playerId]??={})[advanceDeploy(location)]=state.round.roundNumber;
}

/** Neutral event's terminal defeat cannot be ignored by other cards. */
export function mountainHardDefeat(state:GameState, battlefieldId:LocationId, playerId:string, effectivePower:number):boolean {
  if(effectivePower>=21) return false;
  const player=state.players.find(candidate=>candidate.id===playerId && candidate.status==='active');
  if(!player)return false;
  if(player.masterCardId===ALIEN_GOD_MASTER && registeredAlienGod(state))return false;
  const master=player.masterCardId?state.abilityRuntime?.pack.characters?.[player.masterCardId]:undefined;
  if(master?.kind==='master' && master.publicInformation.role==='lostbelt_crypter' &&
      master.publicInformation.lostbeltRegion==='olympus')return false;
  const closed=(state as GameState&{modeState?:{closedLocations?:LocationId[]}}).modeState?.closedLocations??[];
  if(closed.includes(battlefieldId))return false;
  const active=state.eventPlacements.some(source=>source.eventCardId===INTERSTELLAR_MOUNTAIN_RANGE.id &&
    source.visibility.scope==='public' && eventAffectsPlayer(state,source,playerId) && !closed.includes(source.locationId) &&
    groupLocation(state,moonEventEffectLocation(state,source.locationId))===battlefieldId);
  if(!active)return false;
  if(!actualSealUsedThisRound(state,playerId))return true;
  const flags=state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId];
  return state.map.locations.some(location=>groupedAt(state,location.id,battlefieldId) &&
    flags?.[advanceDeploy(location.id)]===state.round.roundNumber);
}