import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { isActiveCardSource } from '../core/card-source-state';
import type { AuthoringAbility, OngoingEffect } from './types';

export const ORTLINDE = 'card.x-commanderortlinde';
export const ORTLINDE_ACTION = ORTLINDE + '.commander-mana';
export const VALKYRIE = 'servant.valkyrie';
const TARGETS = [ORTLINDE, 'card.x-commanderhildr', 'card.x-commanderthrud',
  ...[1,2,3].map(n => VALKYRIE + '.skill.sc-valkyrie-' + n)];
export function rawOrtlindeManaAbility() {
  return {
    id: ORTLINDE_ACTION, kind: 'phase_action',
    printedClause: '\u884c\u52a8\u9636\u6bb5\uff1a\u74e6\u5c14\u57fa\u91cc\u7684\u6280\u80fd\u724c\u548c\u3010\u6307\u6325\u5b98\u3011\u7684\u9b54\u529b\u6d88\u8017-2\u4e14\u9b54\u529b\u5c11\u4e8e8\u70b9\u4e5f\u53ef\u4f7f\u7528\u3002',
    activation: { phase:'action', opens:'controller_action_window', requiresSourceState:'active' },
    conditions:[{ type:'source_owned' }], targets:[], effects:[], cost:[], creates:[],
    ruleModifiers:[{ rule:'card.manaCost', operation:'add', value:-2, scope:{
      subject:'controller', location:'source_location', zone:['hand','skill'],
      constraints:[{type:'or', conditions:TARGETS.map(cardId=>({type:'has_card_id',cardId}))}],
    }}],
    lifecycle:{ duration:'this_round' }, visibility:{}, limit:{},
    responseWindow:{ order:'turn_order',passBehavior:'decline_this_window' },
    execution:{ mode:'automatic',allowedOperations:[] },
  };
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)]));
  return value;
}
function equals(a:unknown,b:unknown):boolean {
  return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
}
export function isOrtlindeManaAbility(ability:AuthoringAbility):boolean {
  return equals(ability,rawOrtlindeManaAbility());
}
function valkyrieDefinition(s:GameState,id:string):boolean {
  const definition=s.abilityRuntime?.pack.cards[id];
  return !!definition && 'ownerId' in definition && definition.ownerId===VALKYRIE;
}
export function isOrtlindeManaSource(s:GameState,source:CardInstance,controllerId:string):boolean {
  return ['attack_area','field'].includes(source.zone) &&
    source.definitionId===ORTLINDE && source.ownerPlayerId===controllerId && source.controllerPlayerId===controllerId &&
    s.players.some(p=>p.id===controllerId && p.servantCardId===VALKYRIE && p.status==='active') &&
    valkyrieDefinition(s,ORTLINDE) && isActiveCardSource(s,source.instanceId);
}
function validInstalledOrtlinde(s:GameState, ongoing:OngoingEffect,target:CardInstance):boolean {
  const source=s.cards.find(c=>c.instanceId===ongoing.sourceCardId), r=s.abilityRuntime;
  const round=s.round.roundNumber;
  const controller=target.controllerPlayerId;
  const modifier=ongoing.ruleModifiers[0];
  return !!source && !!r && ongoing.id===source.instanceId+':'+ORTLINDE_ACTION && ongoing.abilityId===ORTLINDE_ACTION &&
    ongoing.controllerId===controller && ongoing.duration==='this_round' && ongoing.starts==='immediate' &&
    ongoing.startRound===round && ongoing.expiresAtRound===round+1 &&
    r.usedAbilities[source.instanceId+':'+ORTLINDE_ACTION]===round &&
    isOrtlindeManaSource(s,source,controller) &&
    r.pack.cards[ORTLINDE]?.abilities.some(isOrtlindeManaAbility)===true &&
    ongoing.ruleModifiers.length===1 && modifier?.controllerId===controller && modifier.sourceCardId===source.instanceId &&
    equals(modifier.definition,rawOrtlindeManaAbility().ruleModifiers[0]);
}
export function hasActivatedOrtlindeMana(s:GameState,target:CardInstance):boolean {
  return target.ownerPlayerId===target.controllerPlayerId && ['hand','skill'].includes(target.zone) &&
    TARGETS.includes(target.definitionId) && valkyrieDefinition(s,target.definitionId) &&
    s.abilityRuntime?.ongoingEffects.some(ongoing=>validInstalledOrtlinde(s,ongoing,target))===true;
}
