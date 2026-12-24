import type { GameState } from '../schema/game';
import { doHasProcessedEvent } from '../do-incremental-capture';
import type { AuthoringAbility, EffectContext, ExecutableCardDefinition } from './types';

export const KUZUKI_OPENING='kuzuki.assassination.opening-deck';
const MASTER='master.kuzuki';
const SOURCE=MASTER+'.skill.assassination';
const SNAKE=MASTER+'.deck.snake';
const GAME_START='match-session-game-start';

function exactKeys(value:unknown, keys:string[]):boolean {
  if(!value || typeof value!=='object' || Array.isArray(value)) return false;
  const actual=Object.keys(value);
  return actual.length===keys.length && keys.every(key=>actual.includes(key));
}

export function isKuzukiOpeningDeckShape(ability:AuthoringAbility):boolean {
  const [add,shuffle]=ability.effects;
  return ability.id===KUZUKI_OPENING && ability.kind==='forced_trigger' &&
    ability.activation.trigger==='game_start' && exactKeys(ability.activation,['trigger']) &&
    ability.execution.mode==='automatic' && ability.execution.allowedOperations.length===0 &&
    ![ability.conditions,ability.targets,ability.cost,ability.creates,ability.ruleModifiers].some(list=>list.length) &&
    [ability.lifecycle,ability.limit,ability.visibility].every(meta=>exactKeys(meta,[])) &&
    exactKeys(ability.responseWindow,['order','passBehavior']) && ability.responseWindow.order==='turn_order' &&
    ability.responseWindow.passBehavior==='decline_this_window' &&
    ability.effects.length===2 && add?.type==='create_card' && add.cardId===SNAKE && add.count===2 &&
    exactKeys(add,['type','cardId','count','to']) && exactKeys(add.to,['zone']) &&
    (add.to as {zone:unknown}).zone==='deck' && shuffle?.type==='shuffle_deck' && exactKeys(shuffle,['type']);
}

function isKuzukiGrantedSnake(a:AuthoringAbility):boolean {
  const [c]=a.conditions, [e]=a.effects, [cost]=a.cost;
  return a.id==='kuzuki.perfect-breathing.snake-join' && a.kind==='phase_action' && a.activation.phase==='combat' &&
    a.activation.opens==='controller_combat_action_window' && exactKeys(a.activation,['phase','opens']) &&
    a.conditions.length===1 && c?.type==='source_card_in_zone' && c.zone==='hand' && c.owner==='controller' &&
    c.accessProviderDefinitionId===MASTER+'.skill.ascension' && exactKeys(c,['type','zone','owner','accessProviderDefinitionId']) &&
    a.cost.length===1 && cost?.type==='pay_mana' && cost.amount===6 && exactKeys(cost,['type','amount']) &&
    a.effects.length===1 && e?.type==='move_card' && e.target==='this_card' && e.face==='face_up' &&
    exactKeys(e,['type','target','to','face']) && exactKeys(e.to,['zone']) && (e.to as {zone:string}).zone==='attack_area' &&
    !a.targets.length && !a.creates.length && !a.ruleModifiers.length && [a.lifecycle,a.limit,a.visibility].every(x=>exactKeys(x,[])) &&
    a.execution.mode==='automatic' && !a.execution.allowedOperations.length;
}

export function isKuzukiOpeningDeckDefinitions(
  source:ExecutableCardDefinition|undefined, target:ExecutableCardDefinition|undefined,
):boolean {
  const attributes=target?.cardFace.attributes;
  return source?.id===SOURCE && source.ownerId===MASTER && source.cardType==='master_skill' &&
    source.initialZone==='skill' && source.playKind==='ability_only' && source.mode==='automatic' &&
    target?.id===SNAKE && target.ownerId===MASTER && target.cardType==='master_deck_card' &&
    target.playKind==='attack' && target.initialZone===undefined && (target.abilities.length===0 || (target.abilities.length===1 && isKuzukiGrantedSnake(target.abilities[0]!))) &&
    target.cardFace.cost===0 && target.cardFace.basePower===5 && Array.isArray(attributes) && attributes.length===2 &&
    attributes.includes('\u529b\u91cf') && attributes.includes('\u8fc5\u6377');
}

export function isAuthoritativeKuzukiOpeningDeck(s:GameState,ctx:EffectContext,a:AuthoringAbility):boolean {
  const r=s.abilityRuntime;
  const source=s.cards.find(c=>c.instanceId===ctx.sourceCardId);
  const owner=s.players.find(p=>p.id===ctx.controllerId);
  const status=source && r?.cardState[source.instanceId];
  if(!r?.pack.contentIdentity || r.preventEffects || !owner || owner.status!=='active' ||
    owner.masterCardId!==MASTER || !source || source.instanceId!==owner.id+'-'+SOURCE ||
    source.definitionId!==SOURCE || source.ownerPlayerId!==owner.id || source.controllerPlayerId!==owner.id ||
    source.zone!=='skill' || source.generatedBy!==undefined || source.visibility.scope!=='owner_only' ||
    source.visibility.ownerPlayerId!==owner.id ||
    status?.active!==false || status.faceDown!==false || status.playedRound!==1 ||
    s.round.roundNumber!==1 || s.round.activePhase!=='preparation' ||
    ctx.event?.type!=='game_start' || ctx.event.id!==GAME_START || !exactKeys(ctx.event,['id','type']) ||
    !doHasProcessedEvent(r.processedEvents,GAME_START) ||
    !isKuzukiOpeningDeckShape(a) ||
    !isKuzukiOpeningDeckDefinitions(
      r.pack.cards[SOURCE] as ExecutableCardDefinition|undefined,
      r.pack.cards[SNAKE] as ExecutableCardDefinition|undefined,
    )) return false;
  return !s.cards.some(c=>c.definitionId===SNAKE) &&
    s.cards.some(c=>c.ownerPlayerId===owner.id && c.controllerPlayerId===owner.id && c.zone==='deck');
}
