import { doHasProcessedEvent } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import type { AuthoringAbility, AuthoringCard, EffectContext, RuleNode } from './types';
import { isAcceptedMasterAscensionUnlockAbility } from './master-ascension-unlock-capability';

export const KIRITSUGU_ASCENSION = 'master.kiritsugu.skill.ascension';
export const KIRITSUGU_ASCENSION_ABILITY = 'kiritsugu.ascension.cold-blooded-killer';
export const KIRITSUGU_ORIGIN_BULLET = 'master.kiritsugu.deck.origin-bullet';
const master = 'master.kiritsugu';

function same(actual: unknown, expected: unknown): boolean {
  if (Object.is(actual, expected)) return true;
  if (!actual || !expected || typeof actual !== 'object' || typeof expected !== 'object' || Array.isArray(actual) !== Array.isArray(expected)) return false;
  const a = actual as Record<string, unknown>, b = expected as Record<string, unknown>;
  return Object.keys(a).length === Object.keys(b).length &&
    Object.keys(b).every(key => Object.prototype.hasOwnProperty.call(a, key) && same(a[key], b[key]));
}

function target(id: string, min: number, max: number, all = false): RuleNode {
  return { id, type: 'card_instance', scope: { zone:'discard', owner:'controller', controller:'self' },
    count: { min, max }, ...(all ? { selection:'all' } : {}) };
}
function move(id: string): RuleNode {
  return { type:'move_card', target:id, to:{zone:'removed_from_game'} };
}

export function isKiritsuguAscensionCardCreationShape(effect: RuleNode): boolean {
  return same(effect, { type:'create_card', cardId:KIRITSUGU_ORIGIN_BULLET, count:2, to:{zone:'hand'} });
}

export function isKiritsuguAscensionStockAbility(ability: AuthoringAbility, source: AuthoringCard | undefined, bullet: AuthoringCard | undefined): boolean {
  return source?.id === KIRITSUGU_ASCENSION && source.cardType === 'master_skill' && 'ownerId' in source && source.ownerId === master &&
    source.initialPlacement === 'outside_game' && source.ascensionSkill === true && same(source.playTiming, { mode:'ability_only' }) &&
    bullet?.id === KIRITSUGU_ORIGIN_BULLET && bullet.cardType === 'master_deck_card' && 'ownerId' in bullet && bullet.ownerId === master &&
    ability.id === KIRITSUGU_ASCENSION_ABILITY && ability.kind === 'forced_trigger' &&
    ability.execution.mode === 'automatic' && same(ability.activation,{trigger:'after_master_ascension_unlocked'}) &&
    same(ability.conditions,[{type:'source_owned'},{type:'event_source_card_is_source'},{type:'source_card_in_zone',zone:'skill'}]) &&
    same(ability.targets,[target('remaining_discard',0,1,true),target('discard_pair',2,2)]) &&
    same(ability.effects[0],{type:'branch',branches:[
      {if:{type:'lte',left:{op:'count_cards',zone:'discard',owner:'controller',constraints:[]},right:{op:'const',value:1}},then:[move('remaining_discard')]},
      {else:[move('discard_pair')]},
    ]}) && ability.effects.length === 2 && isKiritsuguAscensionCardCreationShape(ability.effects[1]!) &&
    same(ability.limit,{type:'per_game',scope:'this_card',uses:1}) &&
    !ability.cost.length && !ability.creates.length && !ability.ruleModifiers.length && !ability.bindings?.length &&
    same(ability.lifecycle,{}) && same(ability.visibility,{}) &&
    Object.keys(ability.responseWindow).every(key => key === 'order' && ability.responseWindow.order === 'turn_order' ||
      key === 'passBehavior' && ability.responseWindow.passBehavior === 'decline_this_window');
}

/** Only a real unlock issued through a native, controlled servant-skill can provision these copies. */
export function trustedKiritsuguAscensionStock(state: GameState, ctx: EffectContext, ability: AuthoringAbility): boolean {
  const r = state.abilityRuntime;
  const event = ctx.event;
  const owner = state.players.find(p => p.id === ctx.controllerId && p.masterCardId === master && p.status === 'active');
  const asc = state.cards.find(c => c.instanceId === ctx.sourceCardId && c.instanceId === 'master-ascension:'+ctx.controllerId+':'+KIRITSUGU_ASCENSION &&
    c.definitionId === KIRITSUGU_ASCENSION && c.ownerPlayerId === ctx.controllerId && c.controllerPlayerId === ctx.controllerId &&
    c.zone === 'skill' && c.visibility.scope === 'public');
  if (!r || !owner || !asc?.generatedBy || r.cardState[asc.instanceId]?.faceDown ||
      !event || !/^master-ascension-unlocked-[1-9][0-9]*$/.test(event.id) || !doHasProcessedEvent(r.processedEvents, event.id) ||
      event.type !== 'after_master_ascension_unlocked' || event.playerId !== owner.id || event.sourceCardId !== asc.instanceId ||
      state.cards.some(c => c.generatedBy === asc.instanceId && c.definitionId === KIRITSUGU_ORIGIN_BULLET) ||
      !isKiritsuguAscensionStockAbility(ability,r.pack.cards[asc.definitionId],r.pack.cards[KIRITSUGU_ORIGIN_BULLET])) return false;
  const servant = state.cards.find(c => c.instanceId === asc.generatedBy && c.ownerPlayerId === owner.id &&
    c.controllerPlayerId === owner.id && c.zone === 'skill' && c.visibility.scope === 'public');
  const definition = servant && r.pack.cards[servant.definitionId];
  return definition?.cardType === 'servant_skill' && 'ownerId' in definition && definition.ownerId === owner.servantCardId &&
    definition.abilities.some(isAcceptedMasterAscensionUnlockAbility);
}
