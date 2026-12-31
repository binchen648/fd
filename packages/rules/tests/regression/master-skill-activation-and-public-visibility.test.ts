import { describe, expect, it } from 'vitest';
import {
  advanceAbilityPhase,
  initializeActionTurns,
} from '../../src/ability/interpreter';
import { isRedSkillCard } from '../../src/ability/skill-copy-stance';
import { isActiveAbilitySource, isActiveCardSource } from '../../src/core/card-source-state';
import {
  createPostOpeningSession,
  dispatch,
  humans,
  player,
  referenceSevenMasters,
  referenceSevenServants,
} from '../acceptance/seven-roster-test-helpers';

function createRosterSession(masterId: string, servantId = 'servant.shakespeare') {
  const otherMasters = referenceSevenMasters.filter((m) => m !== masterId).slice(0, 6);
  const otherServants = referenceSevenServants.filter((s) => s !== servantId).slice(0, 6);
  return createPostOpeningSession({
    seed: 20261225,
    humanPlayerIds: humans,
    preserveRosterOrder: true,
    startingMasterIds: [masterId, ...otherMasters],
    startingServantIds: [servantId, ...otherServants],
  });
}

function unlockAscensionForP1(session: ReturnType<typeof createRosterSession>) {
  const s = session.state;
  const p1 = player(session, 'p1');
  s.round.roundNumber = 3;
  s.round.activePhase = 'action';
  s.round.prioritySeat = p1.seat;
  s.round.startingSeat = p1.seat;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], currentSituationIsClimax: false });
  for (const p of s.players) {
    p.locationId = p.id === 'p1' || p.id === 'p2' ? 'shinto' : 'miyama_town';
    p.mana = 12;
  }
  const shakespeareUnlock = s.cards.find(
    (c) => c.ownerPlayerId === 'p1' && c.zone === 'skill' &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some((a) =>
        a.effects.some((e) => e.type === 'unlock_controller_master_ascension'),
      ),
  )!;
  expect(shakespeareUnlock).toBeDefined();
  const unlockAbility = s.abilityRuntime!.pack.cards[shakespeareUnlock.definitionId]!.abilities.find((a) =>
    a.effects.some((e) => e.type === 'unlock_controller_master_ascension'),
  )!;
  dispatch(session, 'p1', {
    type: 'activate_ability',
    cardInstanceId: shakespeareUnlock.instanceId,
    abilityId: unlockAbility.id,
  });
  const ascensionId = `${p1.masterCardId}.skill.ascension`;
  const asc = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === ascensionId)!;
  expect(asc).toBeDefined();
  return asc;
}

describe('Rin / Alice / Bazett active-source gates & public master skill projection', () => {
  it('Rin Jewel Sword requires physical play to activate gain-spent-mana, while unlocked ascension is public', () => {
    const session = createRosterSession('master.rin', 'servant.shakespeare');
    const asc = unlockAscensionForP1(session);
    const s = session.state;

    // 1. Unlocked master ascension must be publicly visible to opponent & spectator
    for (const viewer of ['p2', 'spectator:rin-asc'] as const) {
      const projected = session.projectToClientState(viewer).view.cards.find((c) => c.instanceId === asc.instanceId);
      expect(projected, `${viewer} should see unlocked Rin ascension`).toBeDefined();
      expect(projected?.definitionId).toBe('master.rin.skill.ascension');
      expect(projected?.publiclyVisible).toBe(true);
    }

    // 2. While still unplayed in skill zone, gain-spent-mana MUST NOT be activatable
    expect(isActiveCardSource(s, asc.instanceId)).toBe(false);
    expect(
      session.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === asc.instanceId && a.abilityId === 'rin.ascension.gain-spent-mana',
      ),
    ).toBe(false);
    const rejected = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: asc.instanceId,
      abilityId: 'rin.ascension.gain-spent-mana',
    });
    expect(rejected.ok).toBe(false);

    // 3. After playing Jewel Sword face-up into attack_area, gain-spent-mana becomes legal and executes
    initializeActionTurns(s);
    dispatch(session, 'p1', { type: 'skip_normal_move' });
    const handAttack = s.cards.find(
      (c) => c.ownerPlayerId === 'p1' && c.zone === 'hand' && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack',
    )!;
    dispatch(session, 'p1', { type: 'stage_attack_card', cardInstanceId: asc.instanceId, faceDown: false });
    dispatch(session, 'p1', { type: 'stage_attack_card', cardInstanceId: handAttack.instanceId, faceDown: true });
    dispatch(session, 'p1', { type: 'confirm_staged_attack' });
    expect(session.state.cards.find((c) => c.instanceId === asc.instanceId)?.zone).toBe('attack_area');
    expect(isActiveCardSource(session.state, asc.instanceId)).toBe(true);

    expect(
      session.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === asc.instanceId && a.abilityId === 'rin.ascension.gain-spent-mana',
      ),
    ).toBe(true);
    dispatch(session, 'p1', {
      type: 'activate_ability',
      cardInstanceId: asc.instanceId,
      abilityId: 'rin.ascension.gain-spent-mana',
    });
  });

  it('Alice Queen Castle requires physical play to activate sacrifice, while unlocked ascension is public', () => {
    const session = createRosterSession('master.alice', 'servant.shakespeare');
    const asc = unlockAscensionForP1(session);
    const s = session.state;

    // Put Phantom Alice at shinto with p2 so sacrifice target condition is met
    const aliceDeploy = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === 'master.alice.skill.s1')!;
    (s.modeState as Record<string, unknown>).alicePhantoms = {
      p1: { location: 'shinto', source: aliceDeploy.instanceId, round: s.round.roundNumber },
    };

    // 1. Unlocked master ascension must be publicly visible to opponent & spectator
    for (const viewer of ['p2', 'spectator:alice-asc'] as const) {
      const projected = session.projectToClientState(viewer).view.cards.find((c) => c.instanceId === asc.instanceId);
      expect(projected, `${viewer} should see unlocked Alice ascension`).toBeDefined();
      expect(projected?.definitionId).toBe('master.alice.skill.ascension');
      expect(projected?.publiclyVisible).toBe(true);
    }

    // 2. While unplayed in skill zone, sacrifice MUST NOT be activatable
    expect(isActiveCardSource(s, asc.instanceId)).toBe(false);
    expect(
      session.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === asc.instanceId && a.abilityId === 'alice.ascension.sacrifice',
      ),
    ).toBe(false);
    const rejected = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: asc.instanceId,
      abilityId: 'alice.ascension.sacrifice',
    });
    expect(rejected.ok).toBe(false);

    // 3. After playing Queen Castle face-up into attack_area, sacrifice becomes legal and executes
    initializeActionTurns(s);
    dispatch(session, 'p1', { type: 'skip_normal_move' });
    const handAttack = s.cards.find(
      (c) => c.ownerPlayerId === 'p1' && c.zone === 'hand' && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack',
    )!;
    dispatch(session, 'p1', { type: 'stage_attack_card', cardInstanceId: asc.instanceId, faceDown: false });
    dispatch(session, 'p1', { type: 'stage_attack_card', cardInstanceId: handAttack.instanceId, faceDown: true });
    dispatch(session, 'p1', { type: 'confirm_staged_attack' });
    expect(session.state.cards.find((c) => c.instanceId === asc.instanceId)?.zone).toBe('attack_area');
    expect(isActiveCardSource(session.state, asc.instanceId)).toBe(true);

    expect(
      session.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === asc.instanceId && a.abilityId === 'alice.ascension.sacrifice',
      ),
    ).toBe(true);
    dispatch(session, 'p1', {
      type: 'activate_ability',
      cardInstanceId: asc.instanceId,
      abilityId: 'alice.ascension.sacrifice',
    });
  });

  it('Bazett Third Day is a red skill attack (not ability_only), cannot be played face-down, and requires active play for combat win-vp', () => {
    const session = createRosterSession('master.bazett', 'servant.altera');
    const s = session.state;
    const def = s.abilityRuntime!.pack.cards['master.bazett.skill.s5']!;
    expect(def.playTiming.mode).not.toBe('ability_only');
    expect(isRedSkillCard(def)).toBe(true);

    // Put Third Day into skill zone on Day 3
    const clock = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === 'master.bazett.skill.s1a')!;
    const s5 = {
      instanceId: 'test-bazett-s5',
      definitionId: 'master.bazett.skill.s5',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'skill' as const,
      visibility: { scope: 'public' as const },
      generatedBy: clock.instanceId,
    };
    s.cards.push(s5);
    s.abilityRuntime!.cardState[s5.instanceId] = { active: false, faceDown: false, playedRound: 1 };
    s.ruleOverrides = {
      ...(s.ruleOverrides ?? {}),
      logicalDayByPlayer: { ...(s.ruleOverrides?.logicalDayByPlayer ?? {}), p1: 3 },
    };

    const p1 = player(session, 'p1');
    s.round.roundNumber = 3;
    s.round.activePhase = 'action';
    s.round.prioritySeat = p1.seat;
    s.round.startingSeat = p1.seat;
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
    for (const p of s.players) {
      p.locationId = p.id === 'p1' || p.id === 'p2' ? 'shinto' : 'miyama_town';
      p.mana = 12;
    }

    // Cannot be staged face-down
    initializeActionTurns(s);
    dispatch(session, 'p1', { type: 'skip_normal_move' });
    expect(
      session.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'stage_attack_card' && a.cardInstanceId === s5.instanceId && a.faceDown === true,
      ),
    ).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: s5.instanceId, faceDown: true }).ok,
    ).toBe(false);

    // Passive/Action join IS allowed from skill zone
    expect(isActiveAbilitySource(s, s5.instanceId)).toBe(false);
    expect(
      session.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === s5.instanceId && a.abilityId === 'bazett.s5.join',
      ),
    ).toBe(true);

    // Without playing/joining it, entering battle MUST NOT allow bazett.s5.win-vp
    advanceAbilityPhase(session.state, 'battle');
    session.state.round.prioritySeat = player(session, 'p1').seat;
    expect(
      session.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === s5.instanceId && a.abilityId === 'bazett.s5.win-vp',
      ),
    ).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: s5.instanceId,
        abilityId: 'bazett.s5.win-vp',
      }).ok,
    ).toBe(false);

    // Return to action, join via bazett.s5.join into attack_area, then enter battle: combat win-vp IS allowed
    advanceAbilityPhase(session.state, 'action');
    session.state.round.prioritySeat = player(session, 'p1').seat;
    dispatch(session, 'p1', {
      type: 'activate_ability',
      cardInstanceId: s5.instanceId,
      abilityId: 'bazett.s5.join',
    });
    expect(session.state.cards.find((c) => c.instanceId === s5.instanceId)?.zone).toBe('attack_area');
    advanceAbilityPhase(session.state, 'battle');
    session.state.round.prioritySeat = player(session, 'p1').seat;
    expect(
      session.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === s5.instanceId && a.abilityId === 'bazett.s5.win-vp',
      ),
    ).toBe(true);
    dispatch(session, 'p1', {
      type: 'activate_ability',
      cardInstanceId: s5.instanceId,
      abilityId: 'bazett.s5.win-vp',
    });
  });

  it.each([
    { label: 'Day 4', day: 4, awake: false },
    { label: 'Day 1 (after reset)', day: 1, awake: false },
    { label: 'Awakened', day: undefined, awake: true },
  ])('Bazett Third Day cannot be played or activated at all on $label', ({ day, awake }) => {
    const session = createRosterSession('master.bazett', 'servant.altera');
    const s = session.state;
    const clock = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === 'master.bazett.skill.s1a')!;
    const s5 = {
      instanceId: 'test-bazett-s5-non-day3',
      definitionId: 'master.bazett.skill.s5',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'skill' as const,
      visibility: { scope: 'public' as const },
      generatedBy: clock.instanceId,
    };
    s.cards.push(s5);
    s.abilityRuntime!.cardState[s5.instanceId] = { active: false, faceDown: false, playedRound: 0 };

    const cycle = s.abilityRuntime!.logicalDayCycles?.['p1:bazett.lost-in-time'];
    expect(cycle).toBeDefined();
    cycle!.awake = awake;
    if (day !== undefined) {
      s.ruleOverrides = {
        ...(s.ruleOverrides ?? {}),
        logicalDayByPlayer: { ...(s.ruleOverrides?.logicalDayByPlayer ?? {}), p1: day },
      };
    } else if (s.ruleOverrides?.logicalDayByPlayer) {
      delete s.ruleOverrides.logicalDayByPlayer.p1;
    }

    const p1 = player(session, 'p1');
    s.round.roundNumber = 4;
    s.round.activePhase = 'action';
    s.round.prioritySeat = p1.seat;
    s.round.startingSeat = p1.seat;
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
    for (const p of s.players) {
      p.locationId = p.id === 'p1' || p.id === 'p2' ? 'shinto' : 'miyama_town';
      p.mana = 12;
    }

    initializeActionTurns(s);
    dispatch(session, 'p1', { type: 'skip_normal_move' });

    const actions = session.getPlayerView('p1').legalActions;
    expect(actions.some((a) => 'cardInstanceId' in a && a.cardInstanceId === s5.instanceId)).toBe(false);

    const beforeAction = structuredClone(session.state);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: s5.instanceId }).ok).toBe(false);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: s5.instanceId, faceDown: true }).ok).toBe(false);
    expect(session.dispatchPlayerAction('p1', { type: 'play_card', cardInstanceId: s5.instanceId }).ok).toBe(false);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: s5.instanceId, abilityId: 'bazett.s5.join' }).ok).toBe(false);
    expect(session.state).toEqual(beforeAction);

    // Even in battle phase, bazett.s5.win-vp must not be offered or executable.
    advanceAbilityPhase(session.state, 'battle');
    session.state.round.prioritySeat = player(session, 'p1').seat;
    expect(
      session.getPlayerView('p1').legalActions.some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === s5.instanceId && a.abilityId === 'bazett.s5.win-vp',
      ),
    ).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: s5.instanceId, abilityId: 'bazett.s5.win-vp' }).ok,
    ).toBe(false);
  });

  it('Opening Maiya Support Shot and U-Olga-Marie Apostles are publicly projected to opponent and spectator', () => {
    const maiyaSession = createRosterSession('master.maiya', 'servant.altera');
    const supportShot = maiyaSession.state.cards.find(
      (c) => c.ownerPlayerId === 'p1' && c.definitionId === 'master.maiya.deck.support-shot',
    )!;
    expect(supportShot).toBeDefined();
    expect(supportShot.zone).toBe('skill');
    for (const viewer of ['p1', 'p2', 'spectator:maiya'] as const) {
      const projected = maiyaSession.projectToClientState(viewer).view.cards.find((c) => c.instanceId === supportShot.instanceId);
      expect(projected, `${viewer} should see Maiya Support Shot`).toBeDefined();
      expect(projected?.definitionId).toBe('master.maiya.deck.support-shot');
      expect(projected?.publiclyVisible).toBe(true);
    }

    const alienSession = createRosterSession('master.u-olga-marie', 'servant.altera');
    for (const apostleDefId of [
      'master.u-olga-marie.skill.apostle-muramasa',
      'master.u-olga-marie.skill.apostle-rasputin',
      'master.u-olga-marie.skill.apostle-douman',
    ]) {
      const apostle = alienSession.state.cards.find(
        (c) => c.ownerPlayerId === 'p1' && c.definitionId === apostleDefId,
      )!;
      expect(apostle).toBeDefined();
      expect(apostle.zone).toBe('skill');
      for (const viewer of ['p1', 'p2', 'spectator:alien'] as const) {
        const projected = alienSession.projectToClientState(viewer).view.cards.find((c) => c.instanceId === apostle.instanceId);
        expect(projected, `${viewer} should see ${apostleDefId}`).toBeDefined();
        expect(projected?.definitionId).toBe(apostleDefId);
        expect(projected?.publiclyVisible).toBe(true);
      }
    }
  });

  it('Sion ascension unlock still provisions all 6 New Chaldea skills as publicly visible', () => {
    const session = createRosterSession('master.sion', 'servant.shakespeare');
    const s = session.state;
    // Release any Sion opening school card covering Shakespeare's unlock skill so role-reversal can fire.
    const shakespeareSkill = s.cards.find(
      (c) => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.shakespeare.skill.sc-shakespeare-2',
    )!;
    for (const [schoolId, cs] of Object.entries(s.abilityRuntime!.cardState)) {
      if (cs.trainingCover?.coveredInstanceId === shakespeareSkill.instanceId) {
        delete cs.trainingCover;
        const school = s.cards.find((c) => c.instanceId === schoolId);
        if (school) school.zone = 'removed_from_game';
      }
    }
    const asc = unlockAscensionForP1(session);
    const expectedIds = [
      'master.sion.skill.new-chaldea.magic-resistance-saber',
      'master.sion.skill.new-chaldea.battle-continuation',
      'master.sion.skill.new-chaldea.independent-action',
      'master.sion.skill.new-chaldea.riding',
      'master.sion.skill.new-chaldea.concealment',
      'master.sion.skill.new-chaldea.berserker',
    ];
    expect(s.abilityRuntime!.abilityUsage['display-provision:' + asc.instanceId]).toBe(1);
    for (const defId of expectedIds) {
      const card = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === defId && c.zone === 'skill');
      expect(card, `missing provisioned ${defId}`).toBeDefined();
      for (const viewer of ['p2', 'spectator:sion-chaldea'] as const) {
        const projected = session.projectToClientState(viewer).view.cards.find((c) => c.instanceId === card!.instanceId);
        expect(projected, `${viewer} should see ${defId}`).toBeDefined();
        expect(projected?.definitionId).toBe(defId);
        expect(projected?.publiclyVisible).toBe(true);
      }
    }
  });
});
