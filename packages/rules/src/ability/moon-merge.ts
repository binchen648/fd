import type {GameState} from '../schema/game';
import type {LocationId} from '../schema/location';
export interface MoonMerge {round:number;other:LocationId;source:string}
export function activeMoonMerge(s:GameState):MoonMerge|undefined {
 const merge=(s as GameState & {modeState?:{moonMerge?:MoonMerge}}).modeState?.moonMerge;
 return merge?.round===s.round.roundNumber && s.round.activePhase!=='round_end' ? merge : undefined;
}
export function groupLocation(s:GameState,location:LocationId):LocationId {
 const m=activeMoonMerge(s);if(!m||(location!==m.other&&location!=='moon_holy_grail'))return location;
 return s.map.locations.find(l=>l.id===m.other)?.tags.includes('battlefield')?m.other:'moon_holy_grail';
}
export function groupedAt(s:GameState,location:LocationId|undefined,battlefield:LocationId):boolean {
 return !!location&&groupLocation(s,location)===groupLocation(s,battlefield);
}

export function groupedBattlefieldMembers(s:GameState,battlefield:LocationId):LocationId[]{
 const merge=activeMoonMerge(s);
 return merge && groupedAt(s,merge.other,battlefield) ? [merge.other,'moon_holy_grail'] : [battlefield];
}
