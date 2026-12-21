import type { GameState } from '../schema/game';
import { activeExactEvents } from './event-reward-routing';
import { effectiveCardDefinition } from './temporary-attacks';

export const SUPERIOR_FIREPOWER = 'event.moon_holy_grail.superior_firepower';

/** Rechecked both when offering the action and when committing it. */
export function superiorFirepowerSourceLive(state: GameState, actorId: string, sourceId: string): boolean {
  const actor = state.players.find(p => p.id === actorId && p.status === 'active');
  return !!actor?.locationId && activeExactEvents(state, actor.locationId, SUPERIOR_FIREPOWER, actorId)
    .some(source => source.ruleInstanceId === sourceId);
}

export function superiorFirepowerTargetIds(
  state: GameState, actorId: string, sourceId: string,
  isAttack: (id: string) => boolean, effectiveAttributes: (id: string) => readonly string[],
): string[] {
  if (state.round.activePhase !== 'action' || !superiorFirepowerSourceLive(state, actorId, sourceId)) return [];
  const runtime = state.abilityRuntime!;
  return state.cards.flatMap(card => {
    const physical = runtime.cardState[card.instanceId];
    if (card.controllerPlayerId !== actorId || card.visibility.scope !== 'public' ||
        card.zone !== 'attack_area' || physical?.active !== true || physical.faceDown === true) return [];
    const definition = effectiveCardDefinition(state, card.instanceId);
    if (!definition || (physical.temporaryAttack && physical.temporaryAttack.version !== 1) || !isAttack(card.instanceId) || definition.mode !== 'automatic' || definition.abilities.some(a => a.execution.mode !== 'automatic')) return [];
    return definition.cardType === 'basic_attack' || effectiveAttributes(card.instanceId).includes('\u7279\u6b8a')
      ? [card.instanceId] : [];
  });
}

export const SUPERIOR_COPY = SUPERIOR_FIREPOWER + '.temporary_attack_copy';
const usageKey = (round: number, source: string, actor: string) =>
  'superior-firepower:' + round + ':' + source + ':' + actor;

export function createSuperiorFirepowerCopy(
  state: GameState, actorId: string, sourceId: string, originalId: string,
  isAttack: (id: string) => boolean, effectiveAttributes: (id: string) => readonly string[],
  allocate: () => string,
): string | undefined {
  const runtime = state.abilityRuntime;
  const round = state.round.roundNumber;
  const key = usageKey(round, sourceId, actorId);
  if (!runtime || runtime.abilityUsage[key] ||
      !superiorFirepowerTargetIds(state, actorId, sourceId, isAttack, effectiveAttributes).includes(originalId)) return;
  const original = state.cards.find(c => c.instanceId === originalId)!;
  const printed = effectiveCardDefinition(state, originalId)!;
  const synthetic = runtime.cardState[originalId]?.temporaryAttack?.version === 1;
  if (printed.mode !== 'automatic' || printed.abilities.some(a => a.execution.mode !== 'automatic')) return;
  const qualifiedSpecial = effectiveAttributes(originalId).includes('\u7279\u6b8a');
  const id = allocate();
  const temporaryAttack = {
    version: 4 as const, sourceCardId: sourceId, sourceDefinitionId: SUPERIOR_FIREPOWER, creatorPlayerId: actorId,
    abilityId: SUPERIOR_COPY, createdRound: round, basePower: typeof printed.cardFace.basePower === 'number' ? printed.cardFace.basePower : 0,
    attributes: Array.isArray(printed.cardFace.attributes)?printed.cardFace.attributes.filter((tag):tag is string=>typeof tag==='string'):[], basic: printed.cardType === 'basic_attack',
    copiedFrom: originalId, ...(synthetic ? { neutralSynthetic: true as const } : {}),
  };
  state.cards.push({ instanceId: id, definitionId: original.definitionId, ownerPlayerId: actorId,
    controllerPlayerId: actorId, zone: 'attack_area', visibility: { scope: 'public' }, generatedBy: sourceId });
  runtime.cardState[id] = { active: true, faceDown: false, playedRound: round, paidManaOnPlay: 0, temporaryAttack };
  runtime.abilityUsage[key] = 1;
  runtime.events.push({ type: 'superior_firepower_copy_created', cardInstanceId: id, sourceCardId: sourceId,
    playerId: actorId, abilityId: SUPERIOR_COPY, details: { originalId, originalDefinitionId: original.definitionId,
      qualification: qualifiedSpecial ? 'special' : 'basic', copy: JSON.stringify(temporaryAttack) } });
  return id;
}

export function validSuperiorFirepowerCopy(state: GameState, id: string): boolean {
  const runtime = state.abilityRuntime!;
  const temp = runtime.cardState[id]?.temporaryAttack;
  const copy = state.cards.find(c => c.instanceId === id);
  if (temp?.version !== 4 || !copy || temp.sourceDefinitionId !== SUPERIOR_FIREPOWER ||
      temp.abilityId !== SUPERIOR_COPY || copy.ownerPlayerId !== temp.creatorPlayerId ||
      copy.controllerPlayerId !== temp.creatorPlayerId || !temp.copiedFrom || temp.copiedFrom === id ||
      temp.residual !== undefined || temp.templateDefinitionId !== undefined || temp.copiedPlayIndex !== undefined ||
      !superiorFirepowerSourceLive(state, temp.creatorPlayerId, temp.sourceCardId) ||
      runtime.abilityUsage[usageKey(temp.createdRound, temp.sourceCardId, temp.creatorPlayerId)] !== 1) return false;
  const receipt = runtime.events.filter(e => e.type === 'superior_firepower_copy_created' && e.cardInstanceId === id &&
    e.sourceCardId === temp.sourceCardId && e.playerId === temp.creatorPlayerId && e.abilityId === SUPERIOR_COPY);
  if (receipt.length !== 1 || receipt[0]?.details?.originalId !== temp.copiedFrom ||
      receipt[0]?.details?.originalDefinitionId !== copy.definitionId ||
      (receipt[0]?.details?.qualification !== 'special' && !(temp.basic && receipt[0]?.details?.qualification === 'basic')) ||
      receipt[0]?.details?.copy !== JSON.stringify(temp)) return false;
  const original = state.cards.find(c => c.instanceId === temp.copiedFrom);
  if (original && (original.definitionId !== copy.definitionId ||
      (runtime.cardState[original.instanceId]?.temporaryAttack?.version === 4))) return false;
  const canonical = runtime.pack.cards[copy.definitionId];
  if (!canonical || canonical.mode !== 'automatic' || canonical.abilities.some(a => a.execution.mode !== 'automatic')) return false;
  if (temp.neutralSynthetic) return (!original || runtime.cardState[original.instanceId]?.temporaryAttack?.version === 1) &&
    Number.isSafeInteger(temp.basePower) && temp.basePower >= 0 && temp.basePower <= 100 &&
    temp.attributes.length === 1;
  return temp.basic === (canonical.cardType === 'basic_attack') &&

    temp.basePower === (typeof canonical.cardFace.basePower === 'number' ? canonical.cardFace.basePower : 0) &&
    JSON.stringify(temp.attributes) === JSON.stringify(canonical.cardFace.attributes ?? []);
}
