import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AuthoringAbility, EffectContext, ExecutableCardDefinition } from './types';
import { doEventsOfType, doHasProcessedEvent } from '../do-incremental-capture';
import { KUZUKI_OPENING, KUZUKI_ASC, KUZUKI_SNAKE, isOpeningDeckProvision, isKuzukiHandGrant, isKuzukiGrantPolicy, isKuzukiPurge, isPrintedKuzukiSnake } from './kuzuki-contracts';
import { liveGrantedMasterSource } from './native-master-granted-source';
const ASSASSINATION='master.kuzuki.skill.assassination';
export function trustedKuzukiPurge(s:GameState,ctx:EffectContext,a:AuthoringAbility):boolean {
  const r=s.abilityRuntime, event=ctx.event;
  return !!r && isKuzukiPurge(a) && liveGrantedMasterSource(s,ctx.controllerId,KUZUKI_ASC,isKuzukiPurge)?.instanceId===ctx.sourceCardId &&
    event?.type==='after_master_ascension_unlocked' && event.playerId===ctx.controllerId && event.sourceCardId===ctx.sourceCardId &&
    /^master-ascension-unlocked-[1-9][0-9]*$/.test(event.id) && doHasProcessedEvent(r.processedEvents,event.id);
}

export function kuzukiHandGrantAvailable(s:GameState,ctx:EffectContext,a:AuthoringAbility):CardInstance|undefined {
  const r=s.abilityRuntime, physical=s.cards.find(c=>c.instanceId===ctx.sourceCardId);
  if(!r || ctx.event || !isKuzukiHandGrant(a) || !isPrintedKuzukiSnake(r.pack.cards[KUZUKI_SNAKE] as ExecutableCardDefinition|undefined) || physical?.definitionId!==KUZUKI_SNAKE ||
    physical.ownerPlayerId!==ctx.controllerId || physical.controllerPlayerId!==ctx.controllerId || physical.zone!=='hand' ||
    !(physical.visibility.scope==='public'||physical.visibility.scope==='owner_only'&&physical.visibility.ownerPlayerId===ctx.controllerId) ||
    physical.generatedBy!==ctx.controllerId+'-'+ASSASSINATION || !doHasProcessedEvent(r.processedEvents,'match-session-game-start'))return;
  const opening=s.cards.find(c=>c.instanceId===physical.generatedBy&&c.ownerPlayerId===ctx.controllerId&&c.definitionId===ASSASSINATION);
  if(!opening||!r.pack.cards[ASSASSINATION]?.abilities.some(a=>a.id===KUZUKI_OPENING&&isOpeningDeckProvision(a)))return;
  const receipts=doEventsOfType(r.events,'visual_card_transition_committed').filter(e=>e.type==='visual_card_transition_committed'&&e.playerId===ctx.controllerId&&
    e.visibility===ctx.controllerId&&e.sourceCardId===opening.instanceId&&e.abilityId===KUZUKI_OPENING&&e.fromZone==='outside_game'&&e.toZone==='deck'&&e.details?.transitionKind==='generate');
  if(receipts.length!==2 || new Set(receipts.map(e=>e.cardInstanceId)).size!==2 ||
    !receipts.some(e=>e.cardInstanceId===physical.instanceId)||
    // The other original's historical physical provenance remains relevant,
    // but its current controller or definition cannot revoke this card's grant.
    !receipts.every(e=>typeof e.cardInstanceId==='string'&&/^created-[1-9][0-9]*$/.test(e.cardInstanceId)))return;
  return liveGrantedMasterSource(s,ctx.controllerId,KUZUKI_ASC,isKuzukiGrantPolicy);
}
