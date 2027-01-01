import { liveMoriartyNativeCopy,MORIARTY_S3 } from './moriarty-abilities';
import type { SafeEvent } from './types';
import { doEventPositionsOfTypesInOrder } from '../do-incremental-capture';
import { nativeRoundAttempt } from './round-attempt-event';
import { isFaceUpActualAttackPlayFact } from './attack-entry-facts';
import type { GameState } from '../schema/game';
import { namedServantForMeltCopy } from './meltryllis-copy-origin';
import type { LocationId } from '../schema/location';

export const ISHTAR='servant.ishtar';
export const CROWN_CARD=ISHTAR+'.skill.sc-ishtar-1';
export const ISHTAR_NP=ISHTAR+'.skill.sc-ishtar-2';
export const CROWN_PASSIVE='sc-ishtar-1.designate-luck';
export const CROWN_PLAY='sc-ishtar-1.exchange-luck';
export const ISHTAR_DEPART='sc-ishtar-2.leave-board';
export const ISHTAR_BOARD_DEPARTURE='ishtar_board_departure_committed';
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
   ['hand','skill','attack_area','field'].includes(c.zone)&&!s.abilityRuntime?.cardState[c.instanceId]?.faceDown)??
   s.cards.find(c=>c.definitionId===MORIARTY_S3&&!!liveMoriartyNativeCopy(s,c.instanceId,id,CROWN_CARD,CROWN_PASSIVE));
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

/** Observe only the committed public board change; the actual attack identity
 * and later claim target remain in the existing server-owned claim contract. */
export function committedIshtarBoardDeparture(s:GameState,event:SafeEvent):string|undefined {
 const r=s.abilityRuntime,id=event.playerId;
 const shape=(e:SafeEvent)=>e.type===ISHTAR_BOARD_DEPARTURE&&Object.keys(e).length===4&&
  !!e.playerId&&Number.isSafeInteger(e.roundNumber)&&!!e.details&&Object.keys(e.details).length===1&&
  typeof e.details.fromLocationId==='string';
 if(!r||!id||!shape(event)||event.roundNumber!==s.round.roundNumber)return;
 const claim=ishtarClaim(s,id),origin=event.details!.fromLocationId!;
 if(!claim||claim.origin!==origin||!s.map.locations.some(l=>l.id===origin)||
    !s.players.some(p=>p.id===id&&p.status==='active'&&!p.locationId)||
    !ishtarClaimSource(s,id,claim.sourceId)||!ishtarMarker(s,ISHTAR_NP,ISHTAR_DEPART)||
    !(r.attackPlayFacts??[]).some(f=>f.instanceId===claim.sourceId&&f.definitionId===ISHTAR_NP&&
      f.playerId===id&&f.round===claim.round&&isFaceUpActualAttackPlayFact(f)))return;
 // The same numbered round may contain several independently verified Nursery attempts.
 // Only the actual committed event from the current attempt can publish a fact.
 const eventIndex=r.events.indexOf(event),attempt=nativeRoundAttempt(s,claim.round);
 if(eventIndex<0||nativeRoundAttempt(s,claim.round,eventIndex)!==attempt)return;
 const matching=doEventPositionsOfTypesInOrder(r.events,[ISHTAR_BOARD_DEPARTURE]).filter(({position,value})=>
  value.playerId===id&&value.roundNumber===claim.round&&nativeRoundAttempt(s,claim.round,position)===attempt);
 if(matching.length!==1||matching[0]!.position!==eventIndex||matching[0]!.value!==event)return;
 return origin;
}
