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
