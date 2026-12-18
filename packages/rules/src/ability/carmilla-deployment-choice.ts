import { doHasProcessedEvent } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import type { AuthoringCard, SafeEvent } from './types';

export const CARMILLA_DEPLOYMENT_SOURCE = 'servant.carmilla.skill.sc-carmilla-2';
export const CARMILLA_DEPLOYMENT_ABILITY = CARMILLA_DEPLOYMENT_SOURCE + '.torture-deployment';
export const CARMILLA_DEPLOYMENT_OPTION = 'carmilla-deployment:';
export const CARMILLA_DEPLOYMENT_DECLINE = CARMILLA_DEPLOYMENT_OPTION + 'decline';
const VAMPIRISM_SOURCE = 'servant.carmilla.skill.sc-carmilla-1';
const VAMPIRISM_ABILITY = VAMPIRISM_SOURCE + '.vampirism';
const VAMPIRISM_RECEIPT = 'carmilla_vampirism_mana_transferred';
export const CARMILLA_VAMPIRISM_MANA_FACT = 'carmilla_vampirism_mana_adjusted';
export const CARMILLA_VAMPIRISM_CROSSING = 'carmilla_vampirism_mana_crossing';
const DEPLOYMENT_PRINT = '被动：当一名被你上回合以【吸血】偷取过魔力的玩家即将于前哨阶段进行部署时，若可能，你可以花费2点魔力为其选定部署的位置。';

/** Session-owned exact print marker; separate from the combat clause and not card admission. */
export function rawCarmillaDeploymentMarker() {
  return {
    id:CARMILLA_DEPLOYMENT_ABILITY, kind:'passive', printedClause:DEPLOYMENT_PRINT,
    activation:{trigger:'while_active'}, conditions:[], effects:[],
    execution:{mode:'automatic', allowedOperations:[]},
  };
}

export function isCarmillaDeploymentSource(definition: AuthoringCard | undefined): boolean {
  if (definition?.id !== CARMILLA_DEPLOYMENT_SOURCE || definition.cardType !== 'servant_skill' ||
      definition.cardFace.cost !== 0 || definition.cardFace.basePower !== 4 ||
      !Array.isArray(definition.cardFace.attributes) || definition.cardFace.attributes.length !== 1 ||
      definition.cardFace.attributes[0] !== '魔术') return false;
  const markers = definition.abilities.filter(a => a.id === CARMILLA_DEPLOYMENT_ABILITY);
  const a = markers[0];
  return markers.length === 1 && !!a && a.kind === 'passive' && a.printedClause === DEPLOYMENT_PRINT &&
    a.activation.trigger === 'while_active' && Object.keys(a.activation).length === 1 &&
    [a.conditions,a.effects,a.targets,a.cost,a.creates,a.ruleModifiers,a.execution.allowedOperations].every(x=>!x?.length) &&
    [a.lifecycle,a.limit,a.visibility].every(x=>!Object.keys(x??{}).length) &&
    Object.keys(a.responseWindow??{}).every(k =>
      k==='order' && a.responseWindow.order==='turn_order' ||
      k==='passBehavior' && a.responseWindow.passBehavior==='decline_this_window') &&
    a.execution.mode === 'automatic';
}

/** A positive historical resource receipt must agree with the retained canonical result. */
export function hasCarmillaVampirismReceipt(s:GameState, issuerId:string, victimId:string):boolean {
  const r = s.abilityRuntime;
  const previous = s.round.roundNumber-1;
  if (!r || previous < 1 || issuerId===victimId) return false;
  const phase = 'battle-phase:'+previous;
  return r.events.some(e=>{
    if (e.type!==VAMPIRISM_RECEIPT || e.visibility!==issuerId || e.controllerId!==issuerId || e.playerId!==victimId ||
        e.abilityId!==VAMPIRISM_ABILITY || e.resource!=='mana' || (e.delta!==1 && e.delta!==2) ||
        typeof e.before!=='number' || typeof e.after!=='number' || !Number.isSafeInteger(e.before) ||
        !Number.isSafeInteger(e.after) || e.after<0 || e.before-e.after!==e.delta ||
        e.battlePhaseResolutionId!==phase || !e.resultId || !e.battleId || !e.battlefieldId ||
        e.triggerEventId!==e.resultId || !doHasProcessedEvent(r.processedEvents, e.resultId)) return false;
    const result = r.trustedBattleResultSnapshots?.[e.resultId];
    const source = s.cards.find(c=>c.instanceId===e.sourceCardId);
    return source?.definitionId===VAMPIRISM_SOURCE && source.ownerPlayerId===issuerId &&
      !!result && result.resultId===e.resultId && result.battleId===e.battleId && result.battlefieldId===e.battlefieldId &&
      result.battlePhaseResolutionId===phase && result.winners.includes(victimId) &&
      result.battleParticipantIds.includes(issuerId) && result.battleParticipantIds.includes(victimId);
  });
}

/** MatchSession deploy/pass responses also use this filter because they return retained historical events. */
export function redactCarmillaVampirismReceipts(events:readonly SafeEvent[], viewer:string):SafeEvent[] {
  return events.filter(e=>{
    const privateFact=e.type===VAMPIRISM_RECEIPT || e.type===CARMILLA_VAMPIRISM_MANA_FACT ||
      e.type==='definition_skill_removed_on_first_mana_crossing' && e.details?.reason===CARMILLA_VAMPIRISM_CROSSING;
    return !privateFact || e.visibility===viewer;
  });
}
