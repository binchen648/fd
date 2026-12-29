import {validatedParticipantDefeatAssignmentHistory} from './participant-defeat-history';
import {ROCHE_ASCENSION,ROCHE_BETRAYAL,ROCHE_DISPUTE_ABILITY} from './roche-ascension-contract';
import { situationById } from '../core/match-situations';
import { sakuraAscensionUnlockRoundAllowed } from './sakura-master';
import type { GameState } from '../schema/game';
import type { AuthoringAbility, EffectContext, RuleNode } from './types';

export const MASTER_ASCENSION_UNLOCK_EFFECT = 'unlock_controller_master_ascension' as const;

function exactKeys(value: RuleNode, keys: readonly string[]): boolean { const actual=Object.keys(value); return actual.length===keys.length&&actual.every(k=>keys.includes(k)); }
function empty(value: RuleNode): boolean { return Object.keys(value).length===0; }
export function isMasterAscensionUnlockEffect(effect: RuleNode): boolean { return effect.type===MASTER_ASCENSION_UNLOCK_EFFECT&&exactKeys(effect,['type']); }
function common(a: AuthoringAbility): boolean {
  const responseKeys=Object.keys(a.responseWindow); const responseOk=responseKeys.every(k=>['order','passBehavior'].includes(k))&&(a.responseWindow.order===undefined||a.responseWindow.order==='turn_order')&&(a.responseWindow.passBehavior===undefined||a.responseWindow.passBehavior==='decline_this_window');
  return a.effects.length===1&&isMasterAscensionUnlockEffect(a.effects[0]!)&&a.conditions.length===0&&a.targets.length===0&&a.cost.length===0&&a.ruleModifiers.length===0&&a.creates.length===0&&empty(a.lifecycle)&&responseOk&&empty(a.limit)&&empty(a.visibility)&&a.execution.mode==='automatic'&&a.execution.allowedOperations.length===0;
}
export function isAcceptedMasterAscensionUnlockAbility(a: AuthoringAbility): boolean {
  if(!common(a)) return false;
  if(a.kind==='phase_action') return exactKeys(a.activation,['phase','opens'])&&a.activation.phase==='action'&&a.activation.opens==='controller_action_window';
  return false;
}
export function containsMasterAscensionUnlockPrivilegedNode(value: unknown): boolean {
  if(Array.isArray(value)) return value.some(containsMasterAscensionUnlockPrivilegedNode);
  if(!value||typeof value!=='object') return false;
  const node=value as Record<string,unknown>; if(node.type===MASTER_ASCENSION_UNLOCK_EFFECT)return true;
  return Object.values(node).some(containsMasterAscensionUnlockPrivilegedNode);
}
function runtime(state: GameState){ if(!state.abilityRuntime) throw new Error('MASTER_ASCENSION_UNLOCK_RUNTIME_REQUIRED'); return state.abilityRuntime; }
export function canExecuteMasterAscensionUnlock(state:GameState,ctx:EffectContext,a:AuthoringAbility):boolean{
 if(!isAcceptedMasterAscensionUnlockAbility(a)||state.round.activePhase!=='action')return false;
 const player=state.players.find(p=>p.id===ctx.controllerId&&p.status==='active'),r=runtime(state);
 const source=state.cards.find(c=>c.instanceId===ctx.sourceCardId),src=source&&r.pack.cards[source.definitionId];
 if(player?.masterCardId==='master.u-olga-marie' && (state.round.roundNumber>8||!state.currentSituationCardId||!situationById.has(state.currentSituationCardId)||situationById.get(state.currentSituationCardId)?.isClimax)) return false;
 if(!player||!sakuraAscensionUnlockRoundAllowed(player.masterCardId,state.round.roundNumber)||
    !source||source.ownerPlayerId!==player.id||source.controllerPlayerId!==player.id||source.zone!=='skill'||
    !src||src.cardType!=='servant_skill'||!('ownerId' in src)||src.ownerId!==player.servantCardId)return false;
 const id=player.masterCardId+'.skill.ascension',target=r.pack.cards[id];
 if(id===ROCHE_ASCENSION&&validatedParticipantDefeatAssignmentHistory(state,player.id,ROCHE_BETRAYAL,ROCHE_DISPUTE_ABILITY)!==false)return false;
 return !!target && target.id===id && target.cardType==='master_skill' && 'ownerId' in target && target.ownerId===player.masterCardId &&
   'initialPlacement' in target && target.initialPlacement==='outside_game' && 'mode' in target && target.mode==='automatic' &&
   !state.cards.some(c=>c.definitionId===id||c.instanceId==='master-ascension:'+player.id+':'+id);
}
export function grantMasterAscension(state:GameState,ctx:EffectContext,a:AuthoringAbility):string|undefined{
 if(!canExecuteMasterAscensionUnlock(state,ctx,a))return;
 const pid=ctx.controllerId,id=state.players.find(p=>p.id===pid)!.masterCardId+'.skill.ascension',instanceId='master-ascension:'+pid+':'+id;
 state.cards.push({instanceId,definitionId:id,ownerPlayerId:pid,controllerPlayerId:pid,zone:'skill',visibility:{scope:'public'},generatedBy:ctx.sourceCardId});
 const r=runtime(state);r.cardState[instanceId]={active:false,faceDown:false,playedRound:state.round.roundNumber};
 r.events.push({type:'card_created',playerId:pid,sourceCardId:ctx.sourceCardId,abilityId:a.id,cardInstanceId:instanceId,toZone:'skill',movedCount:1});
 return instanceId;
}

export interface OwnerAscensionPreview {
  definitionId: string;
  name: string;
  rulesText: string;
}

/** An authored reference face, never an in-game grant or a usable card. */
export function projectOwnerAscensionPreview(state: GameState, viewerId: string, printedFaces: ReadonlyMap<string, string | undefined>): OwnerAscensionPreview | undefined {
  const owner = state.players.find(p => p.id === viewerId && p.status === 'active' &&
    p.servantCardId === 'servant.shakespeare');
  if (!owner) return;
  const definitionId = owner.masterCardId + '.skill.ascension';
  const def = state.abilityRuntime?.pack.cards[definitionId];
  if (!def || def.id !== definitionId || def.cardType !== 'master_skill' ||
      !('ownerId' in def) || def.ownerId !== owner.masterCardId ||
      !('initialPlacement' in def) || def.initialPlacement !== 'outside_game' ||
      !('mode' in def) || def.mode !== 'automatic') return;
  // A real, closed, spent, or relocated grant is not an ungranted preview.
  if (state.cards.some(c => c.ownerPlayerId === viewerId &&
      (c.definitionId === definitionId || c.instanceId === 'master-ascension:' + viewerId + ':' + definitionId))) return;
  const rulesText = printedFaces.get(definitionId);
  if (rulesText) return { definitionId, name: def.name, rulesText };
}
