import type { GameState } from '../../src/schema/game';

// Simulate a live Second Blade arriving between an offer and its confirmation.
export function addPhaseSeal(s: GameState, actor: string) {
  const target = s.players.find(p => p.id === actor)!;
  const owner = s.players.find(p => p.id !== actor && p.status === 'active')!;
  target.locationId ??= 'shinto';
  owner.locationId = target.locationId;
  const sourceCardId = 'active-second-blade';
  const r = s.abilityRuntime!;
  const startRound = s.round.roundNumber;
  s.cards.push({ instanceId: sourceCardId, definitionId: 'servant.sasaki.skill.sc-sasaki-2',
    ownerPlayerId: owner.id, controllerPlayerId: owner.id, zone: 'attack_area', visibility: { scope: 'public' } });
  r.cardState[sourceCardId] = { active: true, faceDown: false, playedRound: startRound };
  r.ongoingEffects.push({ id: 'phase-seal', sourceCardId, controllerId: owner.id,
    abilityId: 'sc-sasaki-2.same-battlefield-silence', starts: 'immediate', duration: 'this_round',
    startRound, expiresAtRound: startRound + 1, cleanup: 'round_end', ruleModifiers: [], publicZones: [] });
}
