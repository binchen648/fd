import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  advanceAbilityPhase,
  calculateCardPower,
  initializeAbilityRuntime,
  processAbilityEvent,
} from '../../src/ability/interpreter';
import { currentDeploymentBonus } from '../../src/core/terrain-advantage';
import { assertExecutableCardPack } from '../../src/ability/executable-card-pack';
import { isActiveAbilitySource, isActiveCardSource } from '../../src/core/card-source-state';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { ExecutableCardDefinition } from '../../src/ability/types';
import type { CardInstance } from '../../src/schema/card';
import {
  activate,
  createPostOpeningSession,
  dispatch,
  humans,
  player,
  referenceSevenMasters,
  referenceSevenServants,
} from '../acceptance/seven-roster-test-helpers';

const library = JSON.parse(
  readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8'),
);
const pack: unknown = library.rules;
assertExecutableCardPack(pack, library);

function makeIsolatedState(defId: string) {
  const def = pack.cards[defId] as ExecutableCardDefinition;
  expect(def, `missing production definition ${defId}`).toBeDefined();
  const s = createSeededGameState({ activeSeats: [1, 2] });
  initializeAbilityRuntime(s, pack, { seed: 91 });
  const p = s.players[0]!;
  p.masterCardId = def.ownerId!;
  const c: CardInstance = {
    instanceId: `${p.id}-${def.id}`,
    definitionId: def.id,
    ownerPlayerId: p.id,
    controllerPlayerId: p.id,
    zone: 'skill',
    visibility: { scope: 'owner_only', ownerPlayerId: p.id },
  };
  s.cards = [c];
  s.abilityRuntime!.cardState[c.instanceId] = { active: false, faceDown: false, playedRound: 1 };
  return { s, p, c, face: s.abilityRuntime!.cardState[c.instanceId]! };
}

function createActionSession(masterId: string, servantId = 'servant.shakespeare') {
  const otherMasters = referenceSevenMasters.filter((m) => m !== masterId).slice(0, 6);
  const otherServants = referenceSevenServants.filter((s) => s !== servantId).slice(0, 6);
  const session = createPostOpeningSession({
    eventPoolId: 'event-set.moon_holy_grail',
    humanPlayerIds: humans,
    preserveRosterOrder: true,
    startingMasterIds: [masterId, ...otherMasters],
    startingServantIds: [servantId, ...otherServants],
  });
  const s = session.state;
  s.round.activePhase = 'action';
  s.round.prioritySeat = player(session, 'p1').seat;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], currentSituationIsClimax: false });
  for (const p of s.players) {
    p.locationId = p.id === 'p1' || p.id === 'p2' ? 'shinto' : 'miyama_town';
  }
  player(session, 'p1').mana = 16;
  return session;
}

describe('BUG-005 / #860: tighten isActiveAbilitySource for playable master_skill definitions', () => {
  const playableMasterSkills = [
    // 1. Maiya
    'master.maiya.deck.support-shot',
    // 2. Sion s5~s17 & new-chaldea.*
    'master.sion.skill.s5',
    'master.sion.skill.s6',
    'master.sion.skill.s7',
    'master.sion.skill.s8',
    'master.sion.skill.s9',
    'master.sion.skill.s10',
    'master.sion.skill.s11',
    'master.sion.skill.s12',
    'master.sion.skill.s16',
    'master.sion.skill.s17',
    'master.sion.skill.new-chaldea.battle-continuation',
    'master.sion.skill.new-chaldea.berserker',
    'master.sion.skill.new-chaldea.concealment',
    'master.sion.skill.new-chaldea.independent-action',
    'master.sion.skill.new-chaldea.magic-resistance-saber',
    'master.sion.skill.new-chaldea.riding',
    // 3. U-Olga-Marie
    'master.u-olga-marie.skill.apostle-rasputin',
    'master.u-olga-marie.skill.apostle-douman',
    'master.u-olga-marie.skill.np-muramasa',
    'master.u-olga-marie.skill.np-rasputin',
    'master.u-olga-marie.skill.np-douman',
    // 4. Other playable / ascension master skills
    'master.gatou.skill.ascension',
    'master.irisviel.skill.ascension',
    'master.ryuunosuke.skill.ascension',
    'master.darnic.skill.ascension',
    'master.fiore.skill.s5',
    'master.fiore.skill.s7',
    'master.ciel.skill.s2',
    'master.caules-yggdmillennia.skill.s3',
    'master.fujino.skill.s3',
  ] as const;

  it.each(playableMasterSkills)(
    'rejects unplayed %s in skill zone, accepts active attack_area/field, and rejects closed/dark/discarded',
    (defId) => {
      const { s, c, face } = makeIsolatedState(defId);
      // Unplayed in skill zone -> must be false even if active flag is flipped in skill
      expect(isActiveCardSource(s, c.instanceId)).toBe(false);
      expect(isActiveAbilitySource(s, c.instanceId)).toBe(false);
      face.active = true;
      expect(isActiveAbilitySource(s, c.instanceId)).toBe(false);

      // Played & active in attack_area or field -> true
      for (const zone of ['attack_area', 'field'] as const) {
        c.zone = zone;
        face.active = true;
        face.faceDown = false;
        expect(isActiveCardSource(s, c.instanceId)).toBe(true);
        expect(isActiveAbilitySource(s, c.instanceId)).toBe(true);

        // Closed -> false
        face.active = false;
        expect(isActiveAbilitySource(s, c.instanceId)).toBe(false);

        // Face-down -> false
        face.active = true;
        face.faceDown = true;
        expect(isActiveAbilitySource(s, c.instanceId)).toBe(false);
      }

      // Discarded / removed -> false
      for (const zone of ['discard', 'removed_from_game'] as const) {
        c.zone = zone;
        face.active = true;
        face.faceDown = false;
        expect(isActiveAbilitySource(s, c.instanceId)).toBe(false);
      }
    },
  );

  it('keeps pure innate ability_only master_skill passives active in skill zone', () => {
    const innatePassives = [
      'master.waver.skill.s1',
      'master.kayneth.skill.ascension',
      'master.fujino.skill.s1',
      'master.darnic.skill.s1',
      'master.zouken.skill.s3',
      'master.rin.skill.s1',
    ];
    for (const defId of innatePassives) {
      const { s, c, face } = makeIsolatedState(defId);
      expect(isActiveCardSource(s, c.instanceId)).toBe(false);
      expect(isActiveAbilitySource(s, c.instanceId)).toBe(true);

      // Face-down or discarded still rejected
      face.faceDown = true;
      expect(isActiveAbilitySource(s, c.instanceId)).toBe(false);
      face.faceDown = false;
      c.zone = 'discard';
      expect(isActiveAbilitySource(s, c.instanceId)).toBe(false);
    }
  });

  it('rejects unplayed Irisviel ascension abilities in skill zone and accepts them once played to attack_area', () => {
    const session = createActionSession('master.irisviel');
    const s = session.state;
    const ascId = 'p1-master.irisviel.skill.ascension';
    s.cards.push(
      {
        instanceId: ascId,
        definitionId: 'master.irisviel.skill.ascension',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'skill',
        visibility: { scope: 'public' },
      },
      {
        instanceId: 'p1-basic-attack-target',
        definitionId: 'basic.magecraft.2',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'attack_area',
        visibility: { scope: 'public' },
      },
    );
    s.abilityRuntime!.cardState[ascId] = { active: false, faceDown: false, playedRound: 1 };
    s.abilityRuntime!.cardState['p1-basic-attack-target'] = { active: true, faceDown: false, playedRound: 1 };

    // Unplayed in skill zone: retain-basic (action) must be hidden and rejected
    expect(isActiveAbilitySource(s, ascId)).toBe(false);
    expect(
      session.getPlayerView('p1').legalActions.some((a) => a.type === 'activate_ability' && a.cardInstanceId === ascId),
    ).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: ascId,
        abilityId: 'irisviel.ascension.retain-basic',
      }).ok,
    ).toBe(false);

    // Combat phase while still unplayed in skill zone: magic-power must be hidden and rejected
    advanceAbilityPhase(s, 'battle');
    expect(isActiveAbilitySource(s, ascId)).toBe(false);
    expect(
      session
        .getPlayerView('p1')
        .legalActions.some(
          (a) =>
            a.type === 'activate_ability' &&
            a.cardInstanceId === ascId &&
            a.abilityId === 'irisviel.ascension.magic-power',
        ),
    ).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: ascId,
        abilityId: 'irisviel.ascension.magic-power',
      }).ok,
    ).toBe(false);

    // Move to attack_area as active face-up source -> magic-power becomes legal and resolves
    const card = s.cards.find((c) => c.instanceId === ascId)!;
    card.zone = 'attack_area';
    s.abilityRuntime!.cardState[ascId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
    expect(isActiveAbilitySource(s, ascId)).toBe(true);
    expect(
      session
        .getPlayerView('p1')
        .legalActions.some(
          (a) =>
            a.type === 'activate_ability' &&
            a.cardInstanceId === ascId &&
            a.abilityId === 'irisviel.ascension.magic-power',
        ),
    ).toBe(true);
    const res = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: ascId,
      abilityId: 'irisviel.ascension.magic-power',
    });
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);

    // Closed / face-down / discarded -> all rejected in session
    const latestState = session.state;
    const latestCard = latestState.cards.find((c) => c.instanceId === ascId)!;
    latestState.abilityRuntime!.cardState[ascId]!.active = false;
    expect(isActiveAbilitySource(latestState, ascId)).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: ascId,
        abilityId: 'irisviel.ascension.magic-power',
      }).ok,
    ).toBe(false);

    latestState.abilityRuntime!.cardState[ascId]!.active = true;
    latestState.abilityRuntime!.cardState[ascId]!.faceDown = true;
    expect(isActiveAbilitySource(latestState, ascId)).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: ascId,
        abilityId: 'irisviel.ascension.magic-power',
      }).ok,
    ).toBe(false);

    latestState.abilityRuntime!.cardState[ascId]!.faceDown = false;
    latestCard.zone = 'discard';
    expect(isActiveAbilitySource(latestState, ascId)).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: ascId,
        abilityId: 'irisviel.ascension.magic-power',
      }).ok,
    ).toBe(false);
  });

  it('rejects unplayed U-Olga-Marie apostle ability in skill zone and accepts once active in attack_area', () => {
    const session = createActionSession('master.u-olga-marie');
    const s = session.state;
    const rasputinId = 'p1-master.u-olga-marie.skill.apostle-rasputin';
    s.cards.push({
      instanceId: rasputinId,
      definitionId: 'master.u-olga-marie.skill.apostle-rasputin',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'skill',
      visibility: { scope: 'public' },
    });
    s.abilityRuntime!.cardState[rasputinId] = { active: false, faceDown: false, playedRound: 1 };

    expect(isActiveAbilitySource(s, rasputinId)).toBe(false);
    expect(
      session
        .getPlayerView('p1')
        .legalActions.some(
          (a) =>
            a.type === 'activate_ability' &&
            a.cardInstanceId === rasputinId &&
            a.abilityId === 'uolga.rasputin.power',
        ),
    ).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: rasputinId,
        abilityId: 'uolga.rasputin.power',
      }).ok,
    ).toBe(false);

    // Activate in attack_area -> legal in combat phase
    s.cards.find((c) => c.instanceId === rasputinId)!.zone = 'attack_area';
    s.abilityRuntime!.cardState[rasputinId] = { active: true, faceDown: false, playedRound: 1 };
    advanceAbilityPhase(s, 'battle');
    expect(isActiveAbilitySource(s, rasputinId)).toBe(true);
    expect(
      session
        .getPlayerView('p1')
        .legalActions.some(
          (a) =>
            a.type === 'activate_ability' &&
            a.cardInstanceId === rasputinId &&
            a.abilityId === 'uolga.rasputin.power',
        ),
    ).toBe(true);
  });

  it('rejects unplayed Sion s9 territory ability in skill zone and accepts once active in attack_area', () => {
    const session = createActionSession('master.sion');
    const s = session.state;
    const sionS9Id = 'p1-master.sion.skill.s9';
    s.cards.push({
      instanceId: sionS9Id,
      definitionId: 'master.sion.skill.s9',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'skill',
      visibility: { scope: 'public' },
    });
    s.abilityRuntime!.cardState[sionS9Id] = { active: false, faceDown: false, playedRound: 1 };
    expect(isActiveAbilitySource(s, sionS9Id)).toBe(false);

    expect(
      session
        .getPlayerView('p1')
        .legalActions.some(
          (a) =>
            a.type === 'activate_ability' &&
            a.cardInstanceId === sionS9Id,
        ),
    ).toBe(false);
    const sionS9AbilityId = pack.cards['master.sion.skill.s9']!.abilities[0]!.id;
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: sionS9Id,
        abilityId: sionS9AbilityId,
      }).ok,
    ).toBe(false);

    s.cards.find((c) => c.instanceId === sionS9Id)!.zone = 'attack_area';
    s.abilityRuntime!.cardState[sionS9Id] = { active: true, faceDown: false, playedRound: 1 };
    expect(isActiveAbilitySource(s, sionS9Id)).toBe(true);
  });

  it('rejects Fujino s2 (Warp Space) repair before activation, accepts when active, and rejects after closing', () => {
    const session = createActionSession('master.fujino');
    const s = session.state;
    const warp = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === 'master.fujino.skill.s2')!;
    expect(warp).toBeDefined();
    expect(warp.zone).toBe('skill');

    // Before activation: repair must NOT be offered and forced dispatch must reject
    expect(
      session
        .getPlayerView('p1')
        .legalActions.some(
          (a) =>
            a.type === 'activate_ability' &&
            a.cardInstanceId === warp.instanceId &&
            a.abilityId === 'fujino.s2.repair.action',
        ),
    ).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: warp.instanceId,
        abilityId: 'fujino.s2.repair.action',
      }).ok,
    ).toBe(false);

    // Explicitly activate via active skill-zone state + public visibility (as fujino.s3.bend-space does)
    warp.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[warp.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    expect(
      session
        .getPlayerView('p1')
        .legalActions.some(
          (a) =>
            a.type === 'activate_ability' &&
            a.cardInstanceId === warp.instanceId &&
            a.abilityId === 'fujino.s2.repair.action',
        ),
    ).toBe(true);
    const closed = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: warp.instanceId,
      abilityId: 'fujino.s2.repair.action',
    });
    expect(closed.ok, JSON.stringify(closed.rejection)).toBe(true);

    // After closing: rejected again
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: warp.instanceId,
        abilityId: 'fujino.s2.repair.action',
      }).ok,
    ).toBe(false);
  });

  it('preserves innate passive aura on mixed card (Shirou Golden Sword) while rejecting its unplayed attack ability', () => {
    const session = createActionSession('master.shirou-emiya');
    const s = session.state;
    const r = s.abilityRuntime!;
    const provider = 'servant.shakespeare.skill.sc-shakespeare-2';
    const grant = s.cards.find((c) => c.definitionId === provider && c.ownerPlayerId === 'p1')!.instanceId;
    s.cards.push({
      instanceId: 'red-basic',
      definitionId: 'basic.strength.2',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'attack_area',
      visibility: { scope: 'public' },
    });
    r.cardState['red-basic'] = { active: true, faceDown: false, playedRound: 1 };
    dispatch(session, 'p1', { type: 'skip_normal_move' });
    const unlock = r.pack.cards[provider]!.abilities.find((a) =>
      a.effects.some((e) => e.type === 'unlock_controller_master_ascension'),
    )!;
    const powerBefore = calculateCardPower(s, 'red-basic').value;
    activate(session, 'p1', grant, unlock.id);

    const sword = s.cards.find((c) => c.definitionId === 'master.shirou-emiya.skill.ascension')!;
    expect(sword.zone).toBe('skill');
    // Unplayed attack card: isActiveAbilitySource is false, climax attack ability rejected
    expect(isActiveAbilitySource(s, sword.instanceId)).toBe(false);
    // Innate skill-zone passive aura still gives +2 to strength basic attack
    expect(calculateCardPower(s, 'red-basic').value).toBe(powerBefore + 2);
    // Unplayed combat ability rejected even in climax battle phase
    Object.assign(s.modeState!, { currentSituationIsClimax: true });
    advanceAbilityPhase(s, 'battle');
    expect(
      session
        .getPlayerView('p1')
        .legalActions.some(
          (a) =>
            a.type === 'activate_ability' &&
            a.cardInstanceId === sword.instanceId &&
            a.abilityId === 'shirou.golden-sword.climax',
        ),
    ).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: sword.instanceId,
        abilityId: 'shirou.golden-sword.climax',
      }).ok,
    ).toBe(false);
  });

  it('preserves Darnic Old Acquaintance skill-zone passive while requiring real play for air-support', () => {
    const session = createActionSession('master.darnic');
    const s = session.state;
    const r = s.abilityRuntime!;
    const provider = 'servant.shakespeare.skill.sc-shakespeare-2';
    const grant = s.cards.find((c) => c.definitionId === provider && c.ownerPlayerId === 'p1')!.instanceId;
    const unlock = r.pack.cards[provider]!.abilities.find((a) =>
      a.effects.some((e) => e.type === 'unlock_controller_master_ascension'),
    )!;
    Object.assign(s.modeState!, { terrainAssignments: { shinto: ['p1', 'p2'] } });
    dispatch(session, 'p1', { type: 'skip_normal_move' });
    activate(session, 'p1', grant, unlock.id);

    const unlockedState = session.state;
    const asc = unlockedState.cards.find((c) => c.definitionId === 'master.darnic.skill.ascension' && c.ownerPlayerId === 'p1')!;
    expect(asc.zone).toBe('skill');
    expect(isActiveAbilitySource(unlockedState, asc.instanceId)).toBe(false);

    // 1. Air Support (phase_action doubling terrain) is REJECTED while unplayed in skill zone
    expect(
      session
        .getPlayerView('p1')
        .legalActions.some(
          (a) =>
            a.type === 'activate_ability' &&
            a.cardInstanceId === asc.instanceId &&
            a.abilityId === 'darnic.ascension.air-support',
        ),
    ).toBe(false);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: asc.instanceId,
        abilityId: 'darnic.ascension.air-support',
      }).ok,
    ).toBe(false);

    // 2. Scorched Earth (passive) STILL triggers while unlocked in skill zone
    const opp = () => unlockedState.players.find((p) => p.id === 'p2')!;
    opp().vp = 3;
    unlockedState.round.prioritySeat = opp().seat;
    processAbilityEvent(unlockedState, { id: 'darnic-skill-upkeep', type: 'on_controller_action_turn_start', playerId: opp().id });
    expect(opp().vp).toBe(1);

    // 3. Face-down in skill zone suppresses Scorched Earth passive
    unlockedState.abilityRuntime!.cardState[asc.instanceId] = { active: false, faceDown: true, playedRound: unlockedState.round.roundNumber };
    opp().vp = 3;
    processAbilityEvent(unlockedState, { id: 'darnic-dark-upkeep', type: 'on_controller_action_turn_start', playerId: opp().id });
    expect(opp().vp).toBe(3);
    unlockedState.abilityRuntime!.cardState[asc.instanceId]!.faceDown = false;

    // 4. Real play via stage_attack_card + confirm_staged_attack enables Air Support and doubles terrain
    unlockedState.round.prioritySeat = player(session, 'p1').seat;
    const buddy = unlockedState.cards.find((c) => c.controllerPlayerId === 'p1' && c.zone === 'hand')!;
    player(session, 'p1').mana = 20;
    dispatch(session, 'p1', { type: 'stage_attack_card', cardInstanceId: asc.instanceId, faceDown: false });
    dispatch(session, 'p1', { type: 'stage_attack_card', cardInstanceId: buddy.instanceId, faceDown: true });
    dispatch(session, 'p1', { type: 'confirm_staged_attack' });
    const playedState = session.state;
    expect(playedState.cards.find((c) => c.instanceId === asc.instanceId)?.zone).toBe('attack_area');
    expect(isActiveAbilitySource(playedState, asc.instanceId)).toBe(true);

    const terrainBefore = currentDeploymentBonus(playedState, 'p1');
    expect(terrainBefore).toBeGreaterThan(0);
    const airRes = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: asc.instanceId,
      abilityId: 'darnic.ascension.air-support',
    });
    expect(airRes.ok, JSON.stringify(airRes.rejection)).toBe(true);
    expect(currentDeploymentBonus(session.state, 'p1')).toBe(terrainBefore * 2);

    // 5. Discarded suppresses Scorched Earth passive
    const afterAirState = session.state;
    afterAirState.cards.find((c) => c.instanceId === asc.instanceId)!.zone = 'discard';
    const oppAfter = player(session, 'p2');
    oppAfter.vp = 3;
    afterAirState.round.prioritySeat = oppAfter.seat;
    processAbilityEvent(afterAirState, { id: 'darnic-discard-upkeep', type: 'on_controller_action_turn_start', playerId: oppAfter.id });
    expect(oppAfter.vp).toBe(3);
  });

  it('enforces four-state boundary on Rin Jeweled Sword passive aura (skill closed/dark/discard/field)', () => {
    const session = createActionSession('master.rin');
    const s = session.state;
    const r = s.abilityRuntime!;
    const provider = 'servant.shakespeare.skill.sc-shakespeare-2';
    const grant = s.cards.find((c) => c.definitionId === provider && c.ownerPlayerId === 'p1')!.instanceId;
    const unlock = r.pack.cards[provider]!.abilities.find((a) =>
      a.effects.some((e) => e.type === 'unlock_controller_master_ascension'),
    )!;
    s.cards.push({
      instanceId: 'p1-magic-basic',
      definitionId: 'basic.magecraft.2',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'attack_area',
      visibility: { scope: 'public' },
    });
    r.cardState['p1-magic-basic'] = { active: true, faceDown: false, playedRound: 1 };
    const basePower = calculateCardPower(s, 'p1-magic-basic').value;

    dispatch(session, 'p1', { type: 'skip_normal_move' });
    activate(session, 'p1', grant, unlock.id);
    const curState = session.state;
    const curRuntime = curState.abilityRuntime!;
    const sword = curState.cards.find((c) => c.definitionId === 'master.rin.skill.ascension' && c.ownerPlayerId === 'p1')!;
    expect(sword.zone).toBe('skill');
    expect(isActiveAbilitySource(curState, sword.instanceId)).toBe(false);

    // skill + active: false + face-up -> passive aura +2 active
    curRuntime.cardState[sword.instanceId] = { active: false, faceDown: false, playedRound: 1 };
    expect(calculateCardPower(curState, 'p1-magic-basic').value).toBe(basePower + 2);

    // skill + faceDown: true -> aura suppressed
    curRuntime.cardState[sword.instanceId]!.faceDown = true;
    expect(calculateCardPower(curState, 'p1-magic-basic').value).toBe(basePower);
    curRuntime.cardState[sword.instanceId]!.faceDown = false;

    // field -> aura suppressed
    sword.zone = 'field';
    curRuntime.cardState[sword.instanceId]!.active = true;
    expect(calculateCardPower(curState, 'p1-magic-basic').value).toBe(basePower);

    // discard -> aura suppressed
    sword.zone = 'discard';
    expect(calculateCardPower(curState, 'p1-magic-basic').value).toBe(basePower);

    // attack_area + active: true -> aura active again
    sword.zone = 'attack_area';
    curRuntime.cardState[sword.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    expect(calculateCardPower(curState, 'p1-magic-basic').value).toBe(basePower + 2);
  });
});
