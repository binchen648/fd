import { describe, expect, it } from 'vitest';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {
  advanceAbilityPhase,
  getLegalActions,
  initializeActionTurns,
} from '../../src/ability/interpreter';
import { createMatchSession } from '../../src/match-session';

function createSessionWithServants(servants: string[], seed = 20261224) {
  const humans = Array.from({ length: 7 }, (_, i) => `p${i + 1}`);
  const session = createMatchSession({
    seed,
    startingMasterIds: referenceSevenMasters,
    startingServantIds: servants,
    humanPlayerIds: humans,
  });
  afterKiritsuguSetup(session);
  for (let i = 0; i < 12 && session.state.round.activePhase === 'round_start'; i++) {
    const w = session.state.abilityRuntime!.responseWindows[0];
    if (!w) break;
    expect(session.dispatchPlayerAction(w.controllerId, { type: 'decline_this_window', windowId: w.id }).ok).toBe(true);
  }
  const s = session.state;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  return { session, s };
}

function playSkillWithBasic(
  session: ReturnType<typeof createMatchSession>,
  playerId: string,
  skillId: string,
  faceDown = false,
) {
  const s = session.state;
  const partner = s.cards.find(
    (c) =>
      c.ownerPlayerId === playerId &&
      c.instanceId !== skillId &&
      ['hand', 'deck'].includes(c.zone) &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack',
  )!;
  partner.zone = 'hand';
  partner.visibility = { scope: 'owner_only', ownerPlayerId: playerId };
  expect(session.dispatchPlayerAction(playerId, { type: 'skip_normal_move' }).ok).toBe(true);
  const stage1 = session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: skillId, faceDown });
  expect(stage1.ok, JSON.stringify(stage1.rejection)).toBe(true);
  const stage2 = session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: partner.instanceId });
  expect(stage2.ok, JSON.stringify(stage2.rejection)).toBe(true);
  const res = session.dispatchPlayerAction(playerId, { type: 'confirm_staged_attack' });
  expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
}

describe('per_game skill removal & recovery contract (Gate B)', () => {
  it('removes played Golden Impact at round end, enables Golden Eater in R2 combat, and clears per_game usage so recovered Golden Impact can be played again', () => {
    const { session, s } = createSessionWithServants([
      'servant.kintoki',
      'servant.orion',
      'servant.hassanser',
      'servant.leonidas',
      'servant.scathach',
      'servant.nobunaga',
      'servant.edison',
    ]);
    const kintoki = s.players.find((p) => p.servantCardId === 'servant.kintoki')!;
    const peer = s.players.find((p) => p.id !== kintoki.id)!;

    // Round 1: play sc-kintoki-1 (黄金冲击) face-up.
    advanceAbilityPhase(s, 'action');
    s.round.prioritySeat = kintoki.seat;
    for (const p of s.players) {
      p.locationId = p.id === kintoki.id || p.id === peer.id ? 'shinto' : 'miyama_town';
      p.mana = 20;
    }
    initializeActionTurns(s);

    const impact1 = s.cards.find((c) => c.ownerPlayerId === kintoki.id && c.definitionId === 'servant.kintoki.skill.sc-kintoki-1')!;
    const eater = s.cards.find((c) => c.ownerPlayerId === kintoki.id && c.definitionId === 'servant.kintoki.skill.sc-kintoki-3')!;
    playSkillWithBasic(session, kintoki.id, impact1.instanceId);

    expect(s.abilityRuntime!.cardState[impact1.instanceId]?.removeAtRoundEnd).toBe(true);

    // Real MatchSession cleanup at end of Round 1 -> impact1 MUST move to removed_from_game (NOT skill).
    advanceAbilityPhase(s, 'cleanup', 1);
    expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
    const impactAfterR1 = session.state.cards.find((c) => c.instanceId === impact1.instanceId)!;
    expect(impactAfterR1.zone).toBe('removed_from_game');

    // Round 2: play sc-kintoki-3 (黄金噬者), enter battle phase -> sc-kintoki-3.golden-eater MUST be legal!
    advanceAbilityPhase(session.state, 'round_start', 2);
    advanceAbilityPhase(session.state, 'action', 2);
    session.state.round.prioritySeat = kintoki.seat;
    for (const p of session.state.players) {
      p.locationId = p.id === kintoki.id || p.id === peer.id ? 'shinto' : 'miyama_town';
      p.mana = 20;
    }
    initializeActionTurns(session.state);
    playSkillWithBasic(session, kintoki.id, eater.instanceId);

    advanceAbilityPhase(session.state, 'battle', 2);
    session.state.round.prioritySeat = kintoki.seat;
    const combatActions = getLegalActions(session.state, kintoki.id);
    expect(
      combatActions.some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === eater.instanceId && a.abilityId === 'sc-kintoki-3.golden-eater',
      ),
    ).toBe(true);

    // Activate Golden Eater and recover impact1 back into skill zone.
    const actRes = session.dispatchPlayerAction(kintoki.id, {
      type: 'activate_ability',
      cardInstanceId: eater.instanceId,
      abilityId: 'sc-kintoki-3.golden-eater',
    });
    expect(actRes.ok, JSON.stringify(actRes.rejection)).toBe(true);
    const d1 = session.state.abilityRuntime!.pendingDecision!;
    expect(
      session.dispatchPlayerAction(kintoki.id, {
        type: 'choose_target',
        decisionId: d1.id,
        selectedIds: [impact1.instanceId],
      }).ok,
    ).toBe(true);

    const impactRecovered = session.state.cards.find((c) => c.instanceId === impact1.instanceId)!;
    expect(impactRecovered.zone).toBe('skill');
    // per_game usage must be cleared so impact1 can be played again in Round 3!
    expect(session.state.abilityRuntime!.abilityUsage[`play:${impact1.instanceId}:sc-kintoki-1.once-per-game`]).toBeUndefined();

    // Round 3: verify recovered impact1 is genuinely playable again!
    advanceAbilityPhase(session.state, 'cleanup', 2);
    expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
    advanceAbilityPhase(session.state, 'round_start', 3);
    advanceAbilityPhase(session.state, 'action', 3);
    session.state.round.prioritySeat = kintoki.seat;
    session.state.players.find((p) => p.id === kintoki.id)!.mana = 20;
    initializeActionTurns(session.state);
    playSkillWithBasic(session, kintoki.id, impact1.instanceId);
    expect(session.state.cards.find((c) => c.instanceId === impact1.instanceId)?.zone).toBe('attack_area');
  });

  it('removes other non-residual once-per-game skills (Medea NP, Jeanne S3, Muramasa S1) at round end, while ordinary & multi-use skills return to skill', () => {
    const { session, s } = createSessionWithServants([
      'servant.medea',
      'servant.jeanne',
      'servant.muramasa',
      'servant.kintoki',
      'servant.orion',
      'servant.hassanser',
      'servant.leonidas',
    ]);
    const medea = s.players.find((p) => p.servantCardId === 'servant.medea')!;
    const jeanne = s.players.find((p) => p.servantCardId === 'servant.jeanne')!;
    const muramasa = s.players.find((p) => p.servantCardId === 'servant.muramasa')!;
    const kintoki = s.players.find((p) => p.servantCardId === 'servant.kintoki')!;

    advanceAbilityPhase(s, 'action');
    for (const p of s.players) {
      p.locationId = 'shinto';
      p.mana = 20;
    }
    initializeActionTurns(s);

    const medeaNp = s.cards.find((c) => c.ownerPlayerId === medea.id && c.definitionId === 'servant.medea.skill.sc-medea-np')!;
    const jeanneS3 = s.cards.find((c) => c.ownerPlayerId === jeanne.id && c.definitionId === 'servant.jeanne.skill.sc-jeanne-3')!;
    const jeanneRuler = s.cards.find((c) => c.ownerPlayerId === jeanne.id && c.definitionId === 'servant.jeanne.skill.sc-jeanne-1')!;
    const muramasaS1 = s.cards.find((c) => c.ownerPlayerId === muramasa.id && c.definitionId === 'servant.muramasa.skill.sc-muramasa-1')!;
    const kintokiEater = s.cards.find((c) => c.ownerPlayerId === kintoki.id && c.definitionId === 'servant.kintoki.skill.sc-kintoki-3')!;

    // Play Medea NP (once-per-game), Jeanne S3 (once-per-game) + Jeanne Ruler (uses: 3), Kintoki Eater (ordinary), and Muramasa S1 (once-per-game, sole play).
    session.state.round.prioritySeat = medea.seat;
    playSkillWithBasic(session, medea.id, medeaNp.instanceId);

    session.state.round.prioritySeat = jeanne.seat;
    expect(session.dispatchPlayerAction(jeanne.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(jeanne.id, { type: 'stage_attack_card', cardInstanceId: jeanneS3.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(jeanne.id, { type: 'stage_attack_card', cardInstanceId: jeanneRuler.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(jeanne.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    session.state.round.prioritySeat = kintoki.seat;
    playSkillWithBasic(session, kintoki.id, kintokiEater.instanceId);

    session.state.round.prioritySeat = muramasa.seat;
    expect(session.dispatchPlayerAction(muramasa.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(muramasa.id, { type: 'stage_attack_card', cardInstanceId: muramasaS1.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(muramasa.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    advanceAbilityPhase(session.state, 'cleanup', 1);
    expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');

    expect(session.state.cards.find((c) => c.instanceId === medeaNp.instanceId)?.zone).toBe('removed_from_game');
    expect(session.state.cards.find((c) => c.instanceId === jeanneS3.instanceId)?.zone).toBe('removed_from_game');
    expect(session.state.cards.find((c) => c.instanceId === muramasaS1.instanceId)?.zone).toBe('removed_from_game');
    // Ordinary skill (Kintoki Eater) and multi-use skill (Jeanne Ruler, uses: 3) must return to skill, NOT removed_from_game.
    expect(session.state.cards.find((c) => c.instanceId === kintokiEater.instanceId)?.zone).toBe('skill');
    expect(session.state.cards.find((c) => c.instanceId === jeanneRuler.instanceId)?.zone).toBe('skill');
  });
});
