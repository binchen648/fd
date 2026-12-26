import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, calculateCardPower } from '../../src/ability/interpreter';
import { hasCrownLuck } from '../../src/ability/andersen-story';
import { maiyaDessertCandidates } from '../../src/ability/maiya-ascension';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { finishOpening, humans, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

describe('Hokusai 森罗万象 PR 2: unambiguous real-time consumers & 3 runtime bypasses', () => {
  it('routes witch paid event upgrade candidates & persistence through placement colorTokenAttribute', () => {
    const session = createMatchSession({
      seed: 20261226,
      preserveRosterOrder: true,
      startingMasterIds: referenceSevenMasters,
      startingServantIds: [
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
        'servant.sasaki',
      ],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    const state = session.state;
    const p1 = state.players[0]!;
    state.round.activePhase = 'action';
    state.round.prioritySeat = p1.seat;
    state.abilityRuntime!.responseWindows = [];
    state.abilityRuntime!.pendingDecision = undefined;
    state.currentSituationModifiers = [];
    p1.locationId = 'miyama_town';
    p1.mana = 6;
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);

    // Witch Magic Bullet normally boosts 魔术; dye it to 力量
    state.eventPlacements = [
      {
        eventCardId: 'event.witch_on_the_holy_night.magic_bullet',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'ev-witch-magic-1',
        colorTokenAttribute: '力量',
      },
    ];
    const strAttacks = state.cards.filter(c => {
      const def = state.abilityRuntime?.pack.cards[c.definitionId];
      return c.ownerPlayerId === p1.id && def?.cardType === 'basic_attack' && def.cardFace.attributes?.includes('力量');
    }).slice(0, 2);
    expect(strAttacks).toHaveLength(2);
    const strAttack = strAttacks[0]!;
    for (const c of strAttacks) {
      c.zone = 'attack_area';
      c.visibility = { scope: 'public' };
      state.abilityRuntime!.cardState[c.instanceId] = {
        active: true,
        faceDown: false,
        playedRound: state.round.roundNumber,
        playedAtSequence: 1,
      };
    }

    const actions = session.projectToClientState(p1.id).view.legalActions;
    const upgradeAction = actions.find(a => a.type === 'activate_ability' && a.cardInstanceId === 'ev-witch-magic-1');
    expect(upgradeAction).toBeDefined();

    const act = session.dispatchPlayerAction(p1.id, upgradeAction!);
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const d = state.abilityRuntime!.pendingDecision;
    if (d) {
      expect(d.candidates).toContain(strAttack.instanceId);
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d.id, selectedIds: [strAttack.instanceId] }).ok).toBe(true);
    }

    // Persist across cleanupOngoing in battle phase (must not get pruned!)
    advanceAbilityPhase(state, 'battle', state.round.roundNumber);
    expect(calculateCardPower(state, strAttack.instanceId).value).toBeGreaterThanOrEqual(
      (state.abilityRuntime!.pack.cards[strAttack.definitionId]!.cardFace.basePower ?? 0) + 3,
    );
  });

  it('routes neutralEventBansAttackAttributes and neutralEventAllowsSituationNoble through placement colorTokenAttribute', () => {
    const session = createMatchSession({
      seed: 20261226,
      preserveRosterOrder: true,
      startingMasterIds: referenceSevenMasters,
      startingServantIds: [
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
        'servant.sasaki',
      ],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    const state = session.state;
    const p1 = state.players[0]!;
    state.round.activePhase = 'action';
    state.round.prioritySeat = p1.seat;
    state.abilityRuntime!.responseWindows = [];
    state.abilityRuntime!.pendingDecision = undefined;
    p1.locationId = 'miyama_town';
    p1.mana = 12;
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);

    // 1. Intimidation bans 特殊 attacks; when dyed to 力量, it bans 力量 attacks instead of 特殊
    state.eventPlacements = [
      {
        eventCardId: 'event.moon_holy_grail.intimidation',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'ev-intimidation-1',
        colorTokenAttribute: '力量',
      },
    ];
    refreshDerivedCardPlayForbids(state);

    const strBasic = state.cards.find(c => {
      const def = state.abilityRuntime?.pack.cards[c.definitionId];
      return c.ownerPlayerId === p1.id && def?.cardType === 'basic_attack' && def.cardFace.attributes?.includes('力量');
    })!;
    strBasic.zone = 'hand';
    const specBasic = state.cards.find(c => {
      const def = state.abilityRuntime?.pack.cards[c.definitionId];
      return c.ownerPlayerId === p1.id && def?.cardType === 'basic_attack' && !def.cardFace.attributes?.includes('力量');
    })!;
    specBasic.zone = 'hand';
    specBasic.attributeOverrides = ['特殊'];

    const legal = session.projectToClientState(p1.id).view.legalActions;
    expect(legal.some(a => a.type === 'stage_attack_card' && a.cardInstanceId === strBasic.instanceId && !a.faceDown)).toBe(false);
    expect(legal.some(a => a.type === 'stage_attack_card' && a.cardInstanceId === specBasic.instanceId && !a.faceDown)).toBe(true);

    // 2. neutralEventAllowsSituationNoble: situation forbids 力量; event's 宝具-ignore rule exempts 力量 only when dyed to 力量
    state.abilityRuntime!.pack.eventRules = {
      ...(state.abilityRuntime!.pack.eventRules ?? {}),
      'event.test.situation_noble_ignore': {
        id: 'event.test.situation_noble_ignore',
        cardType: 'event',
        mode: 'automatic',
        abilities: [
          {
            id: 'ignore_sit_np',
            kind: 'passive',
            execution: { mode: 'automatic' },
            activation: { trigger: 'while_active', eventController: 'event_player' },
            conditions: [],
            targets: [],
            effects: [],
            cost: [],
            creates: [],
            limit: {},
            lifecycle: { duration: 'while_card_active', cleanup: 'when_card_leaves_active_area' },
            ruleModifiers: [
              {
                id: 'rm_ignore_sit_np',
                rule: 'situation_play_forbid',
                operation: 'ignore',
                scope: {
                  subject: 'controller',
                  object: 'attack_card',
                  constraints: [{ type: 'has_attribute', attribute: '宝具' }],
                },
              },
            ],
          },
        ],
      } as never,
    };
    (state as unknown as { modeState?: Record<string, unknown> }).modeState = {
      ...((state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {}),
      cardPlayForbids: [{ sourceType: 'situation', attribute: '力量', rule: 'situation_play_forbid' }],
    };

    // Un-dyed (宝具): does not exempt situation's 力量 forbid -> strBasic blocked
    state.eventPlacements = [
      {
        eventCardId: 'event.test.situation_noble_ignore',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'ev-sit-ignore-1',
      },
    ];
    expect(
      session.projectToClientState(p1.id).view.legalActions.some(
        a => a.type === 'stage_attack_card' && a.cardInstanceId === strBasic.instanceId && !a.faceDown,
      ),
    ).toBe(false);

    // Dyed to 力量: exempts situation's 力量 forbid -> strBasic allowed
    state.eventPlacements[0]!.colorTokenAttribute = '力量';
    expect(
      session.projectToClientState(p1.id).view.legalActions.some(
        a => a.type === 'stage_attack_card' && a.cardInstanceId === strBasic.instanceId && !a.faceDown,
      ),
    ).toBe(true);

    // Dyed to 魔术: mismatch with 力量 forbid -> strBasic blocked again
    state.eventPlacements[0]!.colorTokenAttribute = '魔术';
    expect(
      session.projectToClientState(p1.id).view.legalActions.some(
        a => a.type === 'stage_attack_card' && a.cardInstanceId === strBasic.instanceId && !a.faceDown,
      ),
    ).toBe(false);
  });

  it('routes Maiya dessert candidates and Ishtar Crown Luck through source colorTokenAttribute', () => {
    const session = createMatchSession({
      seed: 20261226,
      preserveRosterOrder: true,
      startingMasterIds: ['master.maiya', ...referenceSevenMasters.filter(id => id !== 'master.maiya')],
      startingServantIds: [
        'servant.ishtar',
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
      ],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    const state = session.state;
    const p1 = state.players[0]!;

    // Maiya dessert source dyed to 力量 -> selects 力量 cards instead of 魔术 cards
    const maiyaSrc = state.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'skill')!;
    state.abilityRuntime!.cardState[maiyaSrc.instanceId] = {
      active: false,
      faceDown: false,
      playedRound: 1,
      colorTokenAttribute: '力量',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };
    const candidates = maiyaDessertCandidates(state, p1.id, maiyaSrc.instanceId);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every(c => state.abilityRuntime?.pack.cards[c.definitionId]?.cardFace.attributes?.includes('力量'))).toBe(true);

    // Ishtar Crown Luck: crown dyed to 魔术 -> grants Luck to 魔术 card instead of 特殊
    const crown = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.ishtar.skill.sc-ishtar-1')!;
    crown.zone = 'attack_area';
    crown.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[crown.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
      colorTokenAttribute: '魔术',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };
    const magicBasic = state.cards.find(c => {
      const def = state.abilityRuntime?.pack.cards[c.definitionId];
      return c.ownerPlayerId === p1.id && def?.cardType === 'basic_attack' && def.cardFace.attributes?.includes('魔术');
    })!;
    expect(hasCrownLuck(state, magicBasic.instanceId)).toBe(true);
  });
});
