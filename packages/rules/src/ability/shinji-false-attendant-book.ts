import { setManaBalance, notifyManaAdjusted } from '../core/rule-overrides';
import { commitSealInventory } from './seal-inventory';
import type { CardInstance } from '../schema/card';
import type { GameState, PlayerState } from '../schema/game';
import type { AbilityEvent, EffectContext, RuleNode } from './types';
import type { ExecutableCardPack } from './executable-card-pack';

export const SHINJI_BOOK = 'master.shinji.skill.false-attendant-book';
export const SHINJI_BOOK_ABILITY = 'false-attendant-book.first-empty-seals';
export const SHINJI_BOOK_EFFECT = 'false_attendant_book_replacement';
const SHINJI = 'master.shinji';
const SAKURA = 'master.sakura';
const SHINJI_SETUP = 'master.shinji.skill.useless-person';
const armKey = (id: string) => id + ':shinji-book-due';
const doneKey = (id: string) => id + ':shinji-book-done';
type SealOwner = PlayerState & { commandSpells?: number };

function nativeBook(state: GameState, playerId: string, sourceId: string) {
  const runtime = state.abilityRuntime;
  const player = state.players.find(p => p.id === playerId && p.status === 'active' && p.masterCardId === SHINJI);
  const source = state.cards.find(c => c.instanceId === sourceId && c.definitionId === SHINJI_BOOK &&
    c.ownerPlayerId === playerId && c.controllerPlayerId === playerId && c.zone === 'skill');
  if (!runtime || !player || !source || source.generatedBy !== playerId + '-' + SHINJI_SETUP ||
      runtime.cardState[sourceId]?.faceDown) return;
  const provisioner = state.cards.find(c => c.instanceId === source.generatedBy && c.definitionId === SHINJI_SETUP &&
    c.ownerPlayerId === playerId && c.controllerPlayerId === playerId);
  const def = runtime.pack.cards[SHINJI_BOOK];
  if (!provisioner || !def || def.cardType !== 'master_skill' ||
      !def.abilities.some(a => a.id === SHINJI_BOOK_ABILITY && a.kind === 'forced_trigger' &&
        a.activation.trigger === 'after_controller_loses_all_command_seals' && a.effects.length === 1 &&
        exactBookEffect(a.effects[0]!))) return;
  return { runtime, player:player as SealOwner, source };
}

function exactBookEffect(effect: RuleNode): boolean {
  return effect.type === SHINJI_BOOK_EFFECT && effect.sakuraMasterId === SAKURA &&
    effect.preserveVictoryPoints === true && Object.keys(effect).length === 3;
}

export function hasSeatedSakura(state: GameState): boolean {
  return state.abilityRuntime?.pack.characters?.[SAKURA]?.kind === 'master' &&
    state.players.some(p => p.status === 'active' && p.masterCardId === SAKURA);
}

/** Keep non-formal fixtures and the previously-seated, eliminated boundary on their existing route. */
export function usesNativeBookRoute(state: GameState): boolean {
  return hasSeatedSakura(state) || (state.abilityRuntime?.pack.schemaVersion === 'fd-executable-card-pack-v1' &&
    state.abilityRuntime.pack.characters?.[SAKURA]?.kind === 'master' &&
    !state.players.some(p => p.masterCardId === SAKURA));
}
const masterDueKey = (id:string) => id + ':shinji-book-master-due';

function replaceWithSakura(state:GameState, source:CardInstance, player:SealOwner, event:AbilityEvent) {
  const runtime = state.abilityRuntime!;
  const pack = runtime.pack as ExecutableCardPack;
  const role = pack.characters[SAKURA]!;
  const mana = Number(role.publicInformation.initialMana);
  const seal = pack.fallbackCommandSpells[SAKURA];
  const skillIds = role.cardIds.filter(id => pack.cards[id]?.cardType === 'master_skill' && pack.cards[id]?.initialZone === 'skill');
  if (!Number.isSafeInteger(mana) || mana < 0 || !seal || pack.cards[seal]?.cardType !== 'command_spell' || !skillIds.length)
    throw new Error('SHINJI_BOOK_INVALID_SAKURA_PACKAGE');
  const slots = [...skillIds, seal].map(id => ({definitionId:id, instanceId: id === seal ? player.id+'-'+seal : 'shinji-book-master:'+player.id+':'+id}));
  if (slots.some(slot => state.cards.some(c=>c.instanceId===slot.instanceId))) throw new Error('SHINJI_BOOK_DUPLICATE_SLOT');
  const retired = new Set<string>();
  for (const c of state.cards) {
    const def = pack.cards[c.definitionId];
    if(c.ownerPlayerId!==player.id || def?.ownerId!==SHINJI || !['command_spell','master_skill'].includes(def.cardType)) continue;
    retired.add(c.instanceId);
    c.zone='removed_from_game';
    const live=runtime.cardState[c.instanceId];
    if(live){ live.active=false; delete live.boardLocationId; }
  }
  runtime.ongoingEffects=runtime.ongoingEffects.filter(e=>!retired.has(e.sourceCardId));
  for(const slot of slots) {
    state.cards.push({...slot, generatedBy:source.instanceId, ownerPlayerId:player.id, controllerPlayerId:player.id,
      zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:player.id}});
    runtime.cardState[slot.instanceId]={active:false,faceDown:false,playedRound:0};
  }
  player.masterCardId=SAKURA;
  const {before,after}=setManaBalance(state,player.id,mana);
  const provenance={controllerId:player.id,sourceCardId:source.instanceId,abilityId:SHINJI_BOOK_ABILITY};
  if(before!==after)notifyManaAdjusted(state,player.id,before,after,provenance);
  const change=commitSealInventory(player,{kind:'conversion',amount:2-(player.commandSpells??3)});
  if(change.delta)runtime.events.push({type:'command_seals_adjusted',resource:'command_seals',playerId:player.id,...provenance,...change,triggerEventId:event.id});
}
/** The existing forced empty-seals event is the only entry into this branch. */
export function armShinjiBook(state: GameState, ctx: EffectContext, effect: RuleNode): void {
  if (ctx.abilityId !== SHINJI_BOOK_ABILITY || ctx.event?.type !== 'after_controller_loses_all_command_seals' ||
      ctx.event.playerId !== ctx.controllerId || !exactBookEffect(effect) || !usesNativeBookRoute(state)) return;
  const row = nativeBook(state, ctx.controllerId, ctx.sourceCardId);
  if (!row || row.player.commandSpells !== 0) return;
  const used = row.runtime.abilityUsage;
  const legacy = (state as GameState & {modeState?:{falseAttendantBookResolved?:Record<string, boolean>}})
    .modeState?.falseAttendantBookResolved?.[row.player.id];
  if (legacy || used[doneKey(row.source.instanceId)] !== undefined || used[armKey(row.source.instanceId)] !== undefined) return;
  used[armKey(row.source.instanceId)] = state.round.roundNumber;
  if(!hasSeatedSakura(state)) used[masterDueKey(row.source.instanceId)] = state.round.roundNumber;
}

export interface ShinjiBookServant { id:string; deck:string[]; skills:string[] }

/** Formal only: never select a held, previously used, unadmitted, or incomplete servant. */
export function unusedShinjiBookServants(state: GameState): ShinjiBookServant[] {
  const pack = state.abilityRuntime?.pack as ExecutableCardPack | undefined;
  if (pack?.schemaVersion !== 'fd-executable-card-pack-v1' || !state.servantOwnership) return [];
  const used = new Set([...Object.keys(state.servantOwnership), ...state.players.map(p => p.servantCardId)]);
  return Object.keys(pack.characters).sort().flatMap(id => {
    const character = pack.characters[id]!;
    const deck = pack.decks[id];
    if (used.has(id) || character.kind !== 'servant' || character.publicInformation?.initialRoster === 'replacement_only' ||
      deck?.length !== 12 || !deck.every(cardId => !!pack.cards[cardId])) return [];
    const skills = character.cardIds.filter(cardId => pack.cards[cardId]?.initialZone === 'skill');
    return skills.length ? [{ id, deck, skills }] : [];
  });
}

export function settleShinjiBook(state: GameState, event: AbilityEvent, hooks: {
  choose: (ids: string[]) => string | undefined;
  replace: (source: CardInstance, plan: ShinjiBookServant) => boolean;
}): void {
  if (event.type !== 'round_end' || state.round.activePhase !== 'round_end') return;
  const controller = state.players.find(p => p.status === 'active' && p.masterCardId === SHINJI);
  if (!controller) return;
  const candidate = state.cards.find(c => c.definitionId === SHINJI_BOOK && c.ownerPlayerId === controller.id &&
    state.abilityRuntime?.abilityUsage[armKey(c.instanceId)] === state.round.roundNumber);
  const row = candidate && nativeBook(state, controller.id, candidate.instanceId);
  if (!row) return;
  const used = row.runtime.abilityUsage;
  delete used[armKey(row.source.instanceId)];
  if (used[doneKey(row.source.instanceId)] !== undefined) return;
  used[doneKey(row.source.instanceId)] = state.round.roundNumber;
  if(used[masterDueKey(row.source.instanceId)]===state.round.roundNumber) {
    delete used[masterDueKey(row.source.instanceId)];
    replaceWithSakura(state,row.source,row.player,event);
    return;
  }
  const plans = unusedShinjiBookServants(state);
  const chosen = hooks.choose(plans.map(plan => plan.id));
  const plan = plans.find(option => option.id === chosen);
  if (!plan) return;
  const previous = row.player.servantCardId;
  if (!hooks.replace(row.source, plan) || row.player.servantCardId !== plan.id)
    throw new Error('SHINJI_BOOK_REPLACEMENT_DID_NOT_COMMIT');
  state.servantOwnership![previous] = null;
  state.servantOwnership![plan.id] = row.player.id;
  const before = row.player.commandSpells ?? 0;
  row.player.commandSpells = 3;
  if (before !== 3) row.runtime.events.push({type:'command_seals_adjusted',resource:'command_seals',
    playerId:row.player.id,controllerId:row.player.id,sourceCardId:row.source.instanceId,abilityId:SHINJI_BOOK_ABILITY,
    before,after:3,delta:3-before,triggerEventId:event.id});
}
