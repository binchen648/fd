import type { GameState } from '../schema/game';
import type { AuthoringAbility, EffectContext, ExecutableCardDefinition } from './types';
import { doHasProcessedEvent } from '../do-incremental-capture';
import { isActiveAbilitySource } from '../core/card-source-state';
import { isOpeningDeckProvisionForSource, openingDeckDefinitions } from './kuzuki-contracts';
import { exactKeys } from './native-master-contracts';
import {ARTOIRA_OPENING} from './artoira-revised-contracts';

const ROOT='match-session-game-start';
/** The producer is a native, dealt master source, not an action or a replayed root. */
export function trustedOpeningDeckProvision(s:GameState,ctx:EffectContext,a:AuthoringAbility):boolean {
  const r=s.abilityRuntime, owner=s.players.find(p=>p.id===ctx.controllerId&&p.status==='active');
  const source=s.cards.find(c=>c.instanceId===ctx.sourceCardId);
  const from=source&&r?.pack.cards[source.definitionId] as ExecutableCardDefinition|undefined;
  const to=r?.pack.cards[String(a.effects[0]?.cardId)] as ExecutableCardDefinition|undefined;
  if (!r?.pack.contentIdentity || r.preventEffects || !owner || !source || from?.ownerId!==owner.masterCardId ||
      source.instanceId!==owner.id+'-'+source.definitionId || source.generatedBy!==undefined ||
      source.ownerPlayerId!==owner.id || source.controllerPlayerId!==owner.id || source.zone!=='skill' ||
      !isActiveAbilitySource(s,source.instanceId) ||
      r.cardState[source.instanceId]?.playedRound!==1 || s.round.roundNumber!==1 ||
      s.round.activePhase!=='preparation' || ctx.event?.type!=='game_start' || ctx.event.id!==ROOT ||
      !exactKeys(ctx.event,['type','id']) || !doHasProcessedEvent(r.processedEvents,ROOT) ||
      Object.keys(ctx.selections).length || Object.keys(ctx.variables).length ||
      !isOpeningDeckProvisionForSource(a,source.definitionId) || !openingDeckDefinitions(from,to) ||
      !from?.abilities.some(candidate=>candidate===a || candidate.id===a.id && isOpeningDeckProvisionForSource(candidate,source.definitionId) &&
        candidate.effects[0]!.cardId===a.effects[0]!.cardId)) return false;
  return !s.cards.some(c=>c.ownerPlayerId===owner.id && ((a.id===ARTOIRA_OPENING?c.generatedBy===source.instanceId:c.definitionId===to!.id) || c.zone==='hand')) &&
    s.cards.some(c=>c.ownerPlayerId===owner.id&&c.controllerPlayerId===owner.id&&c.zone==='deck');
}
