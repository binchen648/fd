import { doHasProcessedEvent } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import type { AuthoringAbility, EffectContext, ExecutableCardDefinition } from './types';
import { isSetupCreateToSkillSemantic, isSetupCreateToSkillTargetDefinition } from './setup-create-to-skill';
/** Isolated candidate for the trusted unlock consumer; never expose as a player action. */
export function isTriggeredSkillCopyOnAscension(a: AuthoringAbility): boolean {
  return a.id==='fujino.ascension.copy-distortion' && a.effects[0]?.cardId==='master.fujino.skill.s3' && a.activation.trigger === 'after_master_ascension_unlocked' &&
    Object.keys(a.activation).length===1 && (a.execution.allowedOperations ?? []).length === 0 &&
    isSetupCreateToSkillSemantic({...a,activation:{trigger:'game_start'}});
}
export function copySkillFromPublicAscensionGrant(s: GameState, ctx: EffectContext, a: AuthoringAbility): boolean {
  if (!isTriggeredSkillCopyOnAscension(a) || !s.abilityRuntime || ctx.abilityId !== a.id) return false;
  const r=s.abilityRuntime, ev=ctx.event, actor=s.players.find(p=>p.id===ctx.controllerId);
  if (!actor || ev?.type!=='after_master_ascension_unlocked' || ev.playerId!==actor.id || ev.sourceCardId!==ctx.sourceCardId ||
      !/^master-ascension-unlocked-[1-9][0-9]*$/.test(ev.id) || !doHasProcessedEvent(r.processedEvents, ev.id)) return false;
  const source=s.cards.find(c=>c.instanceId===ctx.sourceCardId), targetId=a.effects[0]!.cardId;
  if (typeof targetId!=='string' || !source || source.ownerPlayerId!==actor.id ||source.controllerPlayerId!==actor.id ||
      source.zone!=='skill' || source.visibility.scope!=='public' || r.cardState[source.instanceId]?.faceDown!==false ||
      source.definitionId!==actor.masterCardId+'.skill.ascension' || !source.generatedBy) return false;
  const sd=r.pack.cards[source.definitionId], td=r.pack.cards[targetId];
  if (!sd || !td || !('ownerId' in sd) || !('ownerId' in td) || sd.initialPlacement!=='outside_game' ||
      sd.ownerId!==actor.masterCardId || !('playKind' in sd && 'destinationZone' in sd && 'playKind' in td && 'destinationZone' in td) || !isSetupCreateToSkillTargetDefinition(sd as ExecutableCardDefinition,td as ExecutableCardDefinition) ||
      !sd.abilities.some(bound=>bound.id===a.id && isTriggeredSkillCopyOnAscension(bound) && bound.effects[0]!.cardId===targetId)) return false;
  const grantor=s.cards.find(card=>card.instanceId===source.generatedBy), grant=grantor&&r.pack.cards[grantor.definitionId];
  if(!grantor || !grant || !r.events.some(row=>row.type==='card_created' && row.playerId===actor.id &&
    row.sourceCardId===grantor.instanceId && row.cardInstanceId===source.instanceId &&
    grant.abilities.some(x=>x.id===row.abilityId && x.effects.some(e=>e.type==='unlock_controller_master_ascension')))) return false;
  // Bind the canonical public-before-resolution receipt to this exact unlock instead of
  // treating any old processed event or a card that happens to be public as authority.
  if(!r.events.some(row=>row.type==='source_card_revealed' && row.playerId===actor.id &&
    row.sourceCardId===source.instanceId && row.abilityId===a.id && row.triggerEventId===ev.id))return false;
  // A printed copy does not require the original physical card to remain here after theft/removal.
  // The target is nevertheless bounded to the same master's signed opening-provision definition.
  const printedTarget=Object.values(r.pack.cards).some(def=>'ownerId' in def && def.ownerId===actor.masterCardId &&
    def.abilities.some(x=>x.kind==='forced_trigger' && x.activation.trigger==='game_start' &&
      x.effects.some(e=>e.type==='provision_skill_cards' && Array.isArray(e.targetDefinitionIds)&&e.targetDefinitionIds.includes(targetId))));
  const usage='unlock-created-skill:'+JSON.stringify([source.instanceId,a.id]); if(!printedTarget || r.abilityUsage[usage])return false;
  const id='unlock-copy:'+JSON.stringify([source.instanceId,targetId]); if(s.cards.some(c=>c.instanceId===id))return false;
  s.cards.push({instanceId:id,definitionId:targetId,ownerPlayerId:actor.id,controllerPlayerId:actor.id,zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:actor.id},generatedBy:source.instanceId});
  r.cardState[id]={active:false,faceDown:false,playedRound:s.round.roundNumber};r.abilityUsage[usage]=1;
  r.events.push({type:'card_created',playerId:actor.id,sourceCardId:source.instanceId,abilityId:a.id,cardInstanceId:id,toZone:'skill',movedCount:1});
  return true;
}
