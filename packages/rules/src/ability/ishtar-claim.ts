import type { GameState } from '../schema/game';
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
 if (!ishtarMarker(s,CROWN_CARD,CROWN_PASSIVE)||!s.players.some(p=>p.id===id&&p.status==='active'&&p.servantCardId===ISHTAR)) return;
 return s.cards.find(c=>c.definitionId===CROWN_CARD&&c.controllerPlayerId===id&&c.ownerPlayerId===id&&
   ['hand','skill','attack_area','field'].includes(c.zone)&&!s.abilityRuntime?.cardState[c.instanceId]?.faceDown);
}
export function validIshtarClaims(s:GameState):boolean {
 const rows=ishtarClaims(s);
 if (rows===undefined) return true;
 if(!rows||typeof rows!=='object'||Array.isArray(rows)) return false;
 return Object.entries(rows).every(([id,c])=>c&&typeof c==='object'&&
  Object.keys(c).every(k=>['round','sourceId','origin','target'].includes(k))&&c.round===s.round.roundNumber&&
  s.players.some(p=>p.id===id&&p.servantCardId===ISHTAR&&!p.locationId)&&
  s.cards.some(card=>card.instanceId===c.sourceId&&card.ownerPlayerId===id&&card.definitionId===ISHTAR_NP)&&
  ishtarMarker(s,ISHTAR_NP,ISHTAR_DEPART)&&ishtarMarker(s,ISHTAR_NP,ISHTAR_CLAIM)&&
  s.map.locations.some(l=>l.id===c.origin)&&
  (c.target===undefined||s.map.locations.some(l=>l.id===c.target&&l.tags.includes('battlefield'))));
}
