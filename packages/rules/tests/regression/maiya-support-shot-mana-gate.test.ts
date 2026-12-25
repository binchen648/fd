import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { initializeActionTurns } from '../../src/ability/interpreter';
import { createPostOpeningSession, dispatch, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

function setupMaiyaSession(phase: 'advance' | 'action', mana: number, locationId: 'shinto' | 'magic_workshop') {
  const m = createPostOpeningSession({
    seed: 20261225,
    humanPlayerIds: humans,
    preserveRosterOrder: true,
    startingMasterIds: ['master.maiya', ...referenceSevenMasters.filter((id) => id !== 'master.maiya')].slice(0, 7),
    startingServantIds: [...referenceSevenServants].slice(0, 7),
  });
  const s = m.state;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
  Object.assign(s.round, { activePhase: phase, prioritySeat: 1, startingSeat: 1 });
  for (const p of s.players) {
    p.locationId = p.id === 'p1' ? locationId : 'shinto';
    p.mana = p.id === 'p1' ? mana : 10;
  }
  if (phase === 'action') initializeActionTurns(s);
  const supportShot = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === 'master.maiya.deck.support-shot')!;
  const military = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === 'master.maiya.skill.military')!;
  const basics = s.cards.filter(
    (c) => c.ownerPlayerId === 'p1' && c.zone === 'hand' && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack',
  );
  expect(supportShot).toBeDefined();
  expect(military).toBeDefined();
  expect(basics.length).toBeGreaterThanOrEqual(2);
  return { m, s, supportShot, military, basics };
}

describe('Maiya Support Shot 8-mana skill-zone gate', () => {
  it('blocks playing Support Shot from skill zone below 8 mana, and allows it at 8+ mana', () => {
    const { m, s, supportShot, basics } = setupMaiyaSession('action', 7, 'shinto');
    dispatch(m, 'p1', { type: 'skip_normal_move' });
    dispatch(m, 'p1', { type: 'stage_attack_card', cardInstanceId: basics[0]!.instanceId, faceDown: false });
    dispatch(m, 'p1', { type: 'stage_attack_card', cardInstanceId: basics[1]!.instanceId, faceDown: false });

    expect(
      m.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'stage_attack_card' && a.cardInstanceId === supportShot.instanceId && !a.faceDown,
      ),
    ).toBe(false);
    const blocked = m.dispatchPlayerAction('p1', {
      type: 'stage_attack_card',
      cardInstanceId: supportShot.instanceId,
      faceDown: false,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.rejection?.code).toBe('play_requirement');

    // Raising mana to 8 unlocks staging and confirming Support Shot as an additional attack (still paying 2 mana).
    s.players[0]!.mana = 8;
    expect(
      m.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'stage_attack_card' && a.cardInstanceId === supportShot.instanceId && !a.faceDown,
      ),
    ).toBe(true);
    dispatch(m, 'p1', { type: 'stage_attack_card', cardInstanceId: supportShot.instanceId, faceDown: false });
    dispatch(m, 'p1', { type: 'confirm_staged_attack' });
    expect(m.state.cards.find((c) => c.instanceId === supportShot.instanceId)?.zone).toBe('attack_area');
    expect(m.state.players[0]!.mana).toBe(6);
  });

  it('still allows attaching Support Shot to another player via Military below 8 mana', () => {
    const { m, s, supportShot, military } = setupMaiyaSession('advance', 2, 'magic_workshop');
    const act = m.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: military.instanceId,
      abilityId: 'military.attach-support-shot',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const pending = m.getPlayerView('p1').pendingDecision!;
    expect(pending.candidates).toContain('p2');
    dispatch(m, 'p1', { type: 'choose_target', decisionId: pending.id, selectedIds: ['p2'] });
    expect(m.state.players[0]!.mana).toBe(0);
    const attached = m.state.cards.find(
      (c) => c.definitionId === 'master.maiya.deck.support-shot' && c.zone === 'attack_area' && c.controllerPlayerId === 'p2',
    );
    expect(attached).toBeDefined();
  });

  it('enforces skill_zone_mana_at_least: 8 on Maiya Support Shot and the 17 other audited master skill cards in the compiled pack', () => {
    const lib = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));
    const auditedIds = [
      'master.maiya.deck.support-shot',
      'master.caules.skill.s3',
      'master.caules-yggdmillennia.skill.s3',
      'master.celenike.skill.ascension',
      'master.taiga.skill.ascension',
      'master.akiha.skill.ascension',
      'master.alice.skill.ascension',
      'master.fujino.skill.s3',
      'master.fiore.skill.s5',
      'master.fiore.skill.s7',
      'master.u-olga-marie.skill.apostle-muramasa',
      'master.u-olga-marie.skill.apostle-rasputin',
      'master.u-olga-marie.skill.apostle-douman',
      'master.u-olga-marie.skill.np-muramasa',
      'master.u-olga-marie.skill.np-rasputin',
      'master.u-olga-marie.skill.np-douman',
      'master.sion.skill.s17',
      'master.rin.skill.ascension',
    ];
    for (const id of auditedIds) {
      const card = lib.rules.cards[id];
      expect(card, id).toBeDefined();
      expect(card.playRequirements, id).toContainEqual({ type: 'skill_zone_mana_at_least', value: 8 });
    }
    // Ciel's printed low-mana exception is not part of the general 8-mana gate.
    const ciel = lib.rules.cards['master.ciel.skill.s2'];
    expect(ciel.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 0 }]);
    expect(ciel.cardFace.cost).toBe(1);
  });
});
