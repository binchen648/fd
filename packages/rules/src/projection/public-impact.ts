import type { GameState, PublicImpactSource } from '../schema/game';

type Source = { sourceCardId: string; sourceDefinitionId?: string; abilityId: string; controllerId: string };

/** Resolve the exact ability only while its real face is public at this adjudication. */
export function publicImpact(state: GameState, fact: Source): PublicImpactSource | undefined {
  // A later reveal cannot make a hand-stage activation public retroactively.
  if (fact.abilityId === 'reines.hand-power') return;
  const runtime = state.abilityRuntime;
  const card = state.cards.find(c => c.instanceId === fact.sourceCardId);
  if (!runtime || !card || card.visibility.scope !== 'public' ||
      !['field','attack_area','skill','discard'].includes(card.zone) ||
      card.instanceId.startsWith('master-ascension:') ||
      runtime.cardState[card.instanceId]?.faceDown || runtime.cardState[card.instanceId]?.temporaryAttack ||
      (fact.sourceDefinitionId && fact.sourceDefinitionId !== card.definitionId)) return;
  const def = runtime.pack.cards[card.definitionId];
  const ability = def?.abilities.find(a => a.id === fact.abilityId);
  if (!def || !ability) return;
  const seat = state.players.find(p => p.id === fact.controllerId)?.seat;
  return { name: def.name, ...(seat !== undefined ? {controllerSeat:seat} : {}),
    ...(ability.printedClause ? {clause:ability.printedClause} : {}) };
}
