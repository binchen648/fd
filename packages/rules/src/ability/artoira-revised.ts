import {doEventsOfType,doHasProcessedEvent} from '../do-incremental-capture';
import {exactKeys} from './native-master-contracts';
import type {GameState} from '../schema/game';
import type {CardInstance} from '../schema/card';
import type {ExecutableCardDefinition} from './types';
import {isActiveAbilitySource} from '../core/card-source-state';
import {isClimaxRound} from '../core/rule-overrides';
import {ARTOIRA_REVISED,ARTOIRA_REVISED_SOURCE,ARTOIRA_OPENING,isArtoiraCanonicalLuck,isArtoiraRevisedOverviewDefinition} from './artoira-revised-contracts';

/** Read the canonical original master card, not an arbitrary owned instance.
 * The caller supplies the current shared text suppression read. */
export function liveArtoiraRevisedSource(s:GameState,actor:string,suppressed:(s:GameState,id:string)=>unknown):CardInstance|undefined {
 const r=s.abilityRuntime;
 if(!r?.pack.cards[ARTOIRA_REVISED_SOURCE]||r.preventEffects||!s.players.some(p=>p.id===actor&&p.status==='active'&&p.masterCardId===ARTOIRA_REVISED))return;
 const d=r.pack.cards[ARTOIRA_REVISED_SOURCE] as ExecutableCardDefinition;
 if(!isArtoiraRevisedOverviewDefinition(d)||r.pack.characters?.[ARTOIRA_REVISED]?.kind!=='master'||
    !r.pack.characters[ARTOIRA_REVISED]!.cardIds.includes(d.id))return;
 const source=s.cards.find(c=>c.instanceId===actor+'-'+d.id&&c.definitionId===d.id&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&c.zone==='skill'&&!c.generatedBy);
 return source&&!r.cardState[source.instanceId]?.temporaryAttack&&isActiveAbilitySource(s,source.instanceId)&&!suppressed(s,source.instanceId)?source:undefined;
}
export function liveArtoiraRevisedClimax(s:GameState,actor:string,suppressed:(s:GameState,id:string)=>unknown):CardInstance|undefined {
 return isClimaxRound(s)?liveArtoiraRevisedSource(s,actor,suppressed):undefined;
}
/** A normal starter Luck can already exist. Only the original exact opening
 * generation receipt establishes the extra entity and its physical membership. */
export function validArtoiraRevisedOpening(s:GameState):boolean {
 const r=s.abilityRuntime;if(!r)return true;
 const receipts=doEventsOfType(r.events,'visual_card_transition_committed').filter(e=>e.type==='visual_card_transition_committed'&&e.abilityId===ARTOIRA_OPENING);
 const owners=s.players.filter(p=>p.masterCardId===ARTOIRA_REVISED);
 if(!owners.length)return receipts.length===0;
 if(!isArtoiraRevisedOverviewDefinition(r.pack.cards[ARTOIRA_REVISED_SOURCE] as ExecutableCardDefinition)||
    !isArtoiraCanonicalLuck(r.pack.cards['basic.luck'] as ExecutableCardDefinition))return false;
 const started=doHasProcessedEvent(r.processedEvents,'match-session-game-start');
 if(!started)return receipts.length===0;
 if(receipts.length!==owners.length)return false;
 return owners.every(p=>{
   const src=p.id+'-'+ARTOIRA_REVISED_SOURCE,rows=receipts.filter(e=>e.playerId===p.id),cards=s.cards.filter(c=>c.generatedBy===src);
   if(rows.length!==1||cards.length!==1||!s.cards.some(c=>c.instanceId===src&&c.definitionId===ARTOIRA_REVISED_SOURCE&&c.ownerPlayerId===p.id&&!c.generatedBy))return false;
   const row=rows[0]!,card=cards[0]!;
   return exactKeys(row,['type','playerId','visibility','cardInstanceId','fromZone','toZone','details','sourceCardId','abilityId'])&&row.controllerId===undefined&&
     row.sourceCardId===src&&row.visibility===p.id&&row.cardInstanceId===card.instanceId&&/^created-[1-9][0-9]*$/.test(card.instanceId)&&
     card.definitionId==='basic.luck'&&row.fromZone==='outside_game'&&row.toZone==='deck'&&exactKeys(row.details,['transitionKind'])&&row.details?.transitionKind==='generate'&&
     (r.openingDeckMembership?.status!=='finalized'||r.openingDeckMembership.membersByPlayer[p.id]?.includes(card.instanceId)===true);
 });
}
