import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AuthoringAbility, AuthoringCard, ExecutableCardDefinition } from './types';
import { isInnateMasterAbilityDefinition, exactKeys, hasDefaultResponse } from './native-master-contracts';
import { isActiveAbilitySource } from '../core/card-source-state';
import { sameColorTokenAttribute,cardMatchesSourceAttribute } from './color-token';
import { matchOpeningNativeStarterTemplate, nativeStarterDeckMembers } from './opening-deck-members';

export const JINAKO_MASTER='master.jinako';
export const JINAKO_POWER_SOURCE=JINAKO_MASTER+'.skill.s1';
export const JINAKO_POWER='jinako.opening-special-power';
export const JINAKO_POWER_RULE='attack.openingNativeBasicSpecialPower';
export const JINAKO_DEPARTURE='jinako.workshop-departure';
export const JINAKO_DEPARTURE_RULE='movement.workshopDepartureManaLoss';

export function isJinakoPowerCandidate(a:AuthoringAbility):boolean {
  return a.id===JINAKO_POWER || a.id===JINAKO_DEPARTURE || a.ruleModifiers.some(m=>m.rule===JINAKO_POWER_RULE||m.rule===JINAKO_DEPARTURE_RULE);
}
export function isJinakoPrintedPower(a:AuthoringAbility,sourceId:string):boolean {
  const m=a.ruleModifiers[0], scope=m?.scope as Record<string,unknown>|undefined;
  return sourceId===JINAKO_POWER_SOURCE && a.id===JINAKO_POWER && a.kind==='passive' &&
    a.activation.trigger==='while_active' && exactKeys(a.activation,['trigger']) &&
    a.lifecycle.duration==='while_card_active' && exactKeys(a.lifecycle,['duration']) &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.effects.length &&
    !a.creates.length && !a.bindings?.length && a.sourceEligibility===undefined && exactKeys(a.limit,[]) && exactKeys(a.visibility,[]) &&
    hasDefaultResponse(a) && a.execution.mode==='automatic' && !a.execution.allowedOperations.length &&
    a.ruleModifiers.length===1 && !!m && exactKeys(m,['rule','operation','value','amount','min','scope']) &&
    m.rule===JINAKO_POWER_RULE && m.operation==='add' && m.value===8 && m.amount===2 && m.min===1 &&
    exactKeys(scope,['subject','object','cardType','attribute']) && scope?.subject==='controller' &&
    scope.object==='attack_card' && scope.cardType==='basic_attack' &&
    typeof scope.attribute==='string' && sameColorTokenAttribute(scope.attribute,'特殊');
}
export function isJinakoPrintedDeparture(a:AuthoringAbility,sourceId:string):boolean {
  const m=a.ruleModifiers[0], scope=m?.scope as Record<string,unknown>|undefined;
  return sourceId===JINAKO_POWER_SOURCE && a.id===JINAKO_DEPARTURE && a.kind==='passive' &&
    a.activation.trigger==='while_active' && exactKeys(a.activation,['trigger']) &&
    a.lifecycle.duration==='while_card_active' && exactKeys(a.lifecycle,['duration']) &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.effects.length &&
    !a.creates.length && !a.bindings?.length && a.sourceEligibility===undefined && exactKeys(a.limit,[]) && exactKeys(a.visibility,[]) &&
    hasDefaultResponse(a) && a.execution.mode==='automatic' && !a.execution.allowedOperations.length &&
    a.ruleModifiers.length===1 && !!m && exactKeys(m,['rule','operation','value','scope']) &&
    m.rule===JINAKO_DEPARTURE_RULE && m.operation==='add' && m.value===-3 &&
    exactKeys(scope,['subject','fromLocationId']) && scope?.subject==='controller' && scope.fromLocationId==='magic_workshop';
}
export function isJinakoPowerDefinition(d:ExecutableCardDefinition|undefined):boolean {
  return !!d && d.id===JINAKO_POWER_SOURCE && d.ownerId===JINAKO_MASTER && d.initialZone==='skill' &&
    isInnateMasterAbilityDefinition(d) && !d.playRequirements.length && d.initialPlacement===undefined &&
    d.ascensionSkill!==true && d.additionalPlay!==true && (d.abilities.length===1||d.abilities.length===2) &&
    isJinakoPrintedPower(d.abilities[0]!,d.id) && (d.abilities.length===1||isJinakoPrintedDeparture(d.abilities[1]!,d.id));
}
export function liveJinakoPowerSource(s:GameState,playerId:string):CardInstance|undefined {
  const r=s.abilityRuntime;
  if(!r?.pack.contentIdentity || r.preventEffects ||
    !s.players.some(p=>p.id===playerId&&p.status==='active'&&p.masterCardId===JINAKO_MASTER) ||
    r.pack.characters?.[JINAKO_MASTER]?.kind!=='master' ||
    !r.pack.characters[JINAKO_MASTER]?.cardIds.includes(JINAKO_POWER_SOURCE) ||
    !isJinakoPowerDefinition(r.pack.cards[JINAKO_POWER_SOURCE] as ExecutableCardDefinition|undefined)) return;
  const rows=s.cards.filter(c=>c.definitionId===JINAKO_POWER_SOURCE&&c.ownerPlayerId===playerId);
  if(rows.length!==1) return;
  const c=rows[0]!;
  return c.instanceId===playerId+'-'+JINAKO_POWER_SOURCE && c.controllerPlayerId===playerId &&
    c.generatedBy===undefined && c.zone==='skill' && isActiveAbilitySource(s,c.instanceId) ? c : undefined;
}

// Decide only from an actual committed departure, including an explicit off-board exit; never infer from missing location/cleanup.
export function jinakoCommittedWorkshopDepartureSource(s:GameState,playerId:string,from:string|undefined,to:string|undefined):CardInstance|undefined {
  if(from!=='magic_workshop'||from===to||!s.players.some(p=>p.id===playerId&&p.locationId===to))return;
  const ability=s.abilityRuntime?.pack.cards[JINAKO_POWER_SOURCE]?.abilities[1];
  return ability&&isJinakoPrintedDeparture(ability,JINAKO_POWER_SOURCE)?liveJinakoPowerSource(s,playerId):undefined;
}

/** Fail closed only for the unadmitted WIP master on a new incompatible opening.
 * Without a new persisted witness, a mutation retaining the original ID cannot
 * be distinguished later, so confirm exact current definitions before freezing. */
export function requireJinakoNativeOpeningComposition(s:GameState):void {
  for(const p of s.players) {
    if(p.masterCardId!==JINAKO_MASTER) continue;
    const members=nativeStarterDeckMembers(s,p.id,p.servantCardId);
    const actual=s.cards.filter(c=>c.ownerPlayerId===p.id&&c.controllerPlayerId===p.id&&(c.zone==='deck'||c.zone==='hand'));
    if(!members||!liveJinakoPowerSource(s,p.id)||actual.length!==Object.keys(members).length ||
        actual.some(c=>c.generatedBy!==undefined||members[c.instanceId]!==c.definitionId))
      throw Error('Jinako WIP requires an exact native opening servant deck');
  }
}
 /** Only this WIP role verifies exact opening definitions before finalization.
 * The template match is not general proof for e.g. Goredolf's replacements. */
export function openingNativePrintedBasicSpecialCount(state:GameState,playerId:string):number|undefined {
  const r=state.abilityRuntime;
  if(!r||!state.players.some(p=>p.id===playerId&&p.masterCardId===JINAKO_MASTER)||
      !isJinakoPowerDefinition(r.pack.cards[JINAKO_POWER_SOURCE] as ExecutableCardDefinition|undefined)) return;
  const native=matchOpeningNativeStarterTemplate(state,playerId);
  if(!native) return;
  return native.filter(id=>r.pack.cards[id]?.cardType==='basic_attack'&&
    Array.isArray(r.pack.cards[id]?.cardFace.attributes)&&
    (r.pack.cards[id]!.cardFace.attributes as string[]).some(attribute=>sameColorTokenAttribute(attribute,'特殊'))).length;
}
export function jinakoPrintedSpecialPower(y:number):number|undefined {
  return Number.isSafeInteger(y)&&y>=0 ? Math.max(1,8-2*y) : undefined;
}
export function jinakoCurrentBasicSpecialPower(s:GameState, target:CardInstance, effectiveDefinition:AuthoringCard|undefined,
    effectiveAttributes:readonly string[]):{source:CardInstance;bonus:number}|undefined {
  if(effectiveDefinition?.cardType!=='basic_attack') return;
  const source=liveJinakoPowerSource(s,target.controllerPlayerId);
  if(!source||!cardMatchesSourceAttribute(s,source.instanceId,effectiveAttributes,'特殊')) return;
  const y=openingNativePrintedBasicSpecialCount(s,target.controllerPlayerId);
  const bonus=y===undefined?undefined:jinakoPrintedSpecialPower(y);
  return bonus===undefined?undefined:{source,bonus};
}
