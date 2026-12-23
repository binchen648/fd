import { expect } from 'vitest';
import { activate, card, fixture, player, playPair, type Session } from './seven-roster-test-helpers';

const nobleId = 'servant.ereshkigal.skill.sc-ereshkigal-3';
const fieldId = 'servant.ereshkigal.skill.sc-ereshkigal-2';

// Isolate the printed already-placed branch; not a claim that the same player can
// declare Bloom twice in one action phase. Copy only the field state produced by
// an independent real declaration, never its command history or usage counters.
export function seedAlreadyPlacedNetherworld(target: Session, location: 'miyama_town' | 'shinto') {
  const { session, playerId, sourceId } = fixture(nobleId);
  player(session, playerId).locationId = location;
  playPair(session, playerId, sourceId);
  activate(session, playerId, sourceId, 'sc-ereshkigal-3.blooming-netherworld');
  const placed = session.state.cards.find(c => c.definitionId === fieldId)!;
  expect(placed.zone).toBe('field');
  const targetCard = card(target, placed.instanceId);
  expect(targetCard.definitionId).toBe(fieldId);
  Object.assign(targetCard, structuredClone(placed));
  target.state.abilityRuntime!.cardState[placed.instanceId] = structuredClone(session.state.abilityRuntime!.cardState[placed.instanceId]!);
  Object.assign(target.state.modeState!, { reversedModifierLocations: structuredClone((session.state.modeState as Record<string, unknown>).reversedModifierLocations) });
}
