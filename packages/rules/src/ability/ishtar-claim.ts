import type { GameState } from '../schema/game';
import { namedServantForMeltCopy } from './meltryllis-copy-origin';
import type { LocationId } from '../schema/location';

export const ISHTAR='servant.ishtar';
export const CROWN_CARD=ISHTAR+'.skill.sc-ishtar-1';
export const ISHTAR_NP=ISHTAR+'.skill.sc-ishtar-2';
export const CROWN_PASSIVE='sc-ishtar-1.designate-luck';
export const CROWN_PLAY='sc-ishtar-1.exchange-luck';
export const ISHTAR_DEPART='sc-ishtar-2.leave-board';
export const ISHTAR_CLAIM='sc-ishtar-2.claim-victory';
export const ISHTAR_FIELD='ishtar-claim-field';
export const ISHTAR_CROWN_CLOSE='ishtar-close-luck';
export const CROWN_NEXT='ishtar-next-luck';
type Claim={round:number;sourceId:string;origin:LocationId;target?:LocationId};
type Carrier=GameState&{modeState?:{ishtarClaims?:Record<string,Claim>}};
export const ishtarClaims=(s:GameState)=>(s as Carrier).modeState?.ishtarClaims;
export function ishtarClaim(s:GameState,id:string):Claim|undefined {
 const claim=ishtarClaims(s)?.[id];
 return claim?.round===s.round.roundNumber?claim:undefined;
}
export function ishtarMarker(s:GameState,defId:string,abilityId:string):boolean {
 return !!s.abilityRuntime?.pack.cards[defId]?.abilities.some(a=>a.id===abilityId&&a.kind==='passive'&&
  a.activation.trigger==='while_active'&&a.execution.mode==='automatic'&&!a.effects.length&&!a.ruleModifiers.length);
}
export function crownSource(s:GameState,id:string) {
 const holder=s.players.find(p=>p.id===id&&p.status==='active');
 if (!holder||!ishtarMarker(s,CROWN_CARD,CROWN_PASSIVE)) return;
 return s.cards.find(c=>c.definitionId===CROWN_CARD&&c.controllerPlayerId===id&&c.ownerPlayerId===id&&
   holder.servantCardId===namedServantForMeltCopy(s,c,ISHTAR)&&
   ['hand','skill','attack_area','field'].includes(c.zone)&&!s.abilityRuntime?.cardState[c.instanceId]?.faceDown);
}
export function ishtarClaimSource(s:GameState,id:string,sourceId:string) {
 const source=s.cards.find(c=>c.instanceId===sourceId&&c.definitionId===ISHTAR_NP&&
   c.ownerPlayerId===id&&c.controllerPlayerId===id);
 return source&&s.players.some(p=>p.id===id&&p.servantCardId===namedServantForMeltCopy(s,source,ISHTAR))?source:undefined;
}
export function validIshtarClaims(s:GameState):boolean {
 const rows=ishtarClaims(s);
 if (rows===undefined) return true;
 if(!rows||typeof rows!=='object'||Array.isArray(rows)) return false;
 return Object.entries(rows).every(([id,c])=>c&&typeof c==='object'&&
  Object.keys(c).every(k=>['round','sourceId','origin','target'].includes(k))&&c.round===s.round.roundNumber&&
  s.players.some(p=>p.id===id&&!p.locationId)&&!!ishtarClaimSource(s,id,c.sourceId)&&
  ishtarMarker(s,ISHTAR_NP,ISHTAR_DEPART)&&ishtarMarker(s,ISHTAR_NP,ISHTAR_CLAIM)&&
  s.map.locations.some(l=>l.id===c.origin)&&
  (c.target===undefined||s.map.locations.some(l=>l.id===c.target&&l.tags.includes('battlefield'))));
}
