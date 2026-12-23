/** A known printed face never authorizes an opaque source. Only retain the server-published original. */
export const OLGA_GRIEF_FACE = 'master.olga-marie.skill.trismegistus-grief';
type ProjectedFace = { definitionId?:string; instanceId:string; ownerPlayerId?:string; controllerPlayerId?:string; zone:string; publiclyVisible?:boolean; faceDown?:boolean };
export function publishedNativeGrief(card:ProjectedFace | undefined) {
  return !!card && card.definitionId===OLGA_GRIEF_FACE && card.instanceId===card.ownerPlayerId+'-'+OLGA_GRIEF_FACE &&
    !!card.ownerPlayerId && card.ownerPlayerId===card.controllerPlayerId && card.publiclyVisible===true && !card.faceDown &&
    (card.zone==='field'||card.zone==='skill');
}
export function griefInspection(card:ProjectedFace, printed:string) {
  return publishedNativeGrief(card) ? (card.zone==='skill'?'未激活':'已激活')+' · '+printed : printed;
}
