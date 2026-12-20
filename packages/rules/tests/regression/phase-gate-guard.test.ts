import { expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { classifyAbilityInteraction, dispatchAbilityCommand } from '../../src/ability/interpreter';
import { addPhaseSeal } from './phase-gate-fixture';

// Contract probe, not a claim that each card satisfies its play prerequisites.
// A sealed phase command must reach the common rejection before a native handler,
// even if that handler has no normal offer or uses its own activation window.
it.each(['action', 'combat'] as const)('guards direct %s submissions from the compiled pack', phase => {
  const s = createMatchSession({ seed: 73 }).state;
  const r = s.abilityRuntime!;
  const actor = s.players[0]!;
  actor.locationId = 'shinto';
  s.round.activePhase = phase === 'combat' ? 'battle' : 'action';
  s.round.prioritySeat = actor.seat;
  s.cards = [];
  delete r.pendingDecision;
  r.responseWindows = [];
  addPhaseSeal(s, actor.id);
  const source = { instanceId: 'phase-probe', definitionId: '', zone: 'attack_area' as const,
    visibility: { scope: 'public' as const }, ownerPlayerId: actor.id, controllerPlayerId: actor.id };
  s.cards.push(source);
  r.cardState[source.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
  const missed: string[] = [];
  let checked = 0;
  for (const card of Object.values(r.pack.cards)) {
    for (const ability of card.abilities) {
      const interaction = classifyAbilityInteraction(ability);
      if (interaction.phase !== phase || (interaction.kind !== 'phase_activation' &&
          !(interaction.kind === 'response_window' && interaction.trigger !== 'on_card_played'))) continue;
      source.definitionId = card.id;
      const ids = { cardInstanceId: source.instanceId, abilityId: ability.id };
      const result = dispatchAbilityCommand(s, actor.id, interaction.kind === 'phase_activation'
        ? { type: 'activate_ability', ...ids }
        : { type: 'resolve_response', windowId: 'stale', ...ids });
      if (result.ok || result.rejection?.code !== 'ability_forbidden_by_sasaki') missed.push(card.id + '/' + ability.id);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(0);
  expect(missed).toEqual([]);
});
