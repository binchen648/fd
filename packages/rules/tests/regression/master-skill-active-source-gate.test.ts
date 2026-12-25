import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  advanceAbilityPhase,
  calculateCardPower,
  initializeAbilityRuntime,
} from '../../src/ability/interpreter';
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

    // Closed -> rejected
    s.abilityRuntime!.cardState[ascId]!.active = false;
    expect(isActiveAbilitySource(s, ascId)).toBe(false);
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
});
