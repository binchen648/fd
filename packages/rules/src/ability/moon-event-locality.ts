import { discardBattlefieldEvents } from '../core/alien-lostbelt-event-pile';
import type {GameState} from '../schema/game';
import type {LocationId} from '../schema/location';
type Locality={round:number;actor:string;locationId:LocationId;source:string};
const store=(s:GameState)=>(s as GameState & {modeState?:{moonEventLocality?:Locality}}).modeState;
export function currentMoonLocality(s:GameState):Locality|undefined{const m=store(s)?.moonEventLocality;return m&&m.round===s.round.roundNumber?m:undefined;}
export function moonEventEffectLocation(s:GameState,location:LocationId):LocationId{return (location==='moon_holy_grail'?currentMoonLocality(s)?.locationId:undefined)??location;}
export function expireLocalizedMoonEvent(s:GameState):void {
 const m=currentMoonLocality(s);if(!m)return;
 const affected=s.eventPlacements.filter(e=>e.locationId==='moon_holy_grail');
 if(affected.length){discardBattlefieldEvents(s,affected);s.eventPlacements=s.eventPlacements.filter(e=>e.locationId!=='moon_holy_grail');if(s.abilityRuntime)s.abilityRuntime.eventRuleZoneRevision++;}
 delete store(s)!.moonEventLocality;
}

/** Keep the submission token opaque to clients; one canonical decoder for the
 * native exchange and read-only owner projection. */
export function moonEventPairId(localIndex:number,moonIndex:number):string {
 return `event-slots:${localIndex}:${moonIndex}`;
}
export function moonEventPairSelection(s:GameState,actorId:string,id:string){
 const actor=s.players.find(p=>p.id===actorId&&p.status==='active');
 const pair=/^event-slots:(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(id);
 if(!actor?.locationId||actor.locationId==='moon_holy_grail'||!pair)return;
 const localIndex=Number(pair[1]),moonIndex=Number(pair[2]);
 if(!Number.isSafeInteger(localIndex)||!Number.isSafeInteger(moonIndex))return;
 const local=s.eventPlacements[localIndex],moon=s.eventPlacements[moonIndex];
 if(!local||!moon||local.locationId!==actor.locationId||moon.locationId!=='moon_holy_grail')return;
 return {local,moon,localIndex,moonIndex};
}
