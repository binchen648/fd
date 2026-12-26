import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

describe('A-F05-P0-PROJECTIONS: RFC-F05-PLAY, RFC-F05-ABILITY, RFC-F05-EXPOSURE', () => {
  it('RFC-F05-PLAY: projects requiredAdditionalPlay, slotKind, playLifecycle, and abilityUsageStates without leaking to opponents', () => {
    const archive = {
      schemaVersion: 'fd-card-authoring-v1',
      id: 'servant.f05.play.fixture',
      name: 'F05 Play Fixture',
      class: 'Archer',
      cards: [
        {
          id: 'fixture.additional-attack',
          name: '追加攻击牌',
          cardType: 'servant_deck_card',
          cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 0, basePower: 3 },
          playTiming: { phase: 'action', window: 'controller_play_card_window' },
          playRequirements: [],
          abilities: [
            {
              id: 'additional-attack.append-only',
              kind: 'passive',
              printedClause: '此牌只能作为追加打出。',
              activation: { trigger: 'while_active' },
              conditions: [],
              targets: [],
              cost: [],
              effects: [{ type: 'append_only_rule' }],
              creates: [],
              ruleModifiers: [],
              lifecycle: {},
              responseWindow: { order: 'turn_order', passBehavior: 'decline_this_window' },
              limit: {},
              visibility: {},
              execution: { mode: 'automatic', allowedOperations: [] },
            },
          ],
        },
        {
          id: 'fixture.once-per-game-skill',
          name: '本局限一次技能',
          cardType: 'servant_skill',
          cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 1, basePower: 2 },
          playTiming: { phase: 'action', window: 'controller_play_card_window' },
          playRequirements: [],
          abilities: [
            {
              id: 'once-per-game-skill.action',
              kind: 'phase_action',
              printedClause: '行动阶段：每局游戏限一次，获得1点魔力。',
              activation: { phase: 'action', opens: 'controller_action_window' },
              conditions: [],
              targets: [],
              cost: [],
              effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
              creates: [],
              ruleModifiers: [],
              lifecycle: {},
              responseWindow: {},
              limit: { type: 'per_game', scope: 'this_card', uses: 1 },
              visibility: {},
              execution: { mode: 'automatic', allowedOperations: [] },
            },
          ],
        },
      ],
    };

    const loaded = rules.loadAuthoringJson(archive);
    expect(loaded.report.filter(r => r.status === 'unsupported')).toEqual([]);

    const session = rules.createMatchSession({ seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.mana = 10;
    state.cards = [
      { instanceId: 'p1-add', definitionId: 'fixture.additional-attack', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-basic', definitionId: 'basic.strength.2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-skill', definitionId: 'fixture.once-per-game-skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });

    // In advance phase: action-only skill is temporarily_unavailable, NOT exhausted_for_match
    state.round = { roundNumber: 1, activePhase: 'advance', prioritySeat: 1, startingSeat: 1 };
    const advView = session.getPlayerView('p1');
    const skillAdv = advView.cards.find(c => c.instanceId === 'p1-skill')!;
    expect(skillAdv.playLifecycle).toBe('temporarily_unavailable');
    expect(skillAdv.abilityUsageStates).toEqual([{ abilityId: 'once-per-game-skill.action', state: 'temporarily_unavailable' }]);

    // Opponent cannot see p1's private card lifecycle or requiredAdditionalPlay
    const oppView = session.getPlayerView('p2');
    expect(oppView.cards.some(c => c.playLifecycle !== undefined || c.requiredAdditionalPlay !== undefined)).toBe(false);

    // In action phase: stage ordinary + additional attack -> slotKind distinguishes ordinary vs additional
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-basic' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-add' }).ok).toBe(true);

    const stagedView = session.getPlayerView('p1');
    const stagedCards = stagedView.stagedAttacks?.[0]?.cards ?? [];
    expect(stagedCards.find(c => c.cardInstanceId === 'p1-basic')?.slotKind).toBe('ordinary');
    expect(stagedCards.find(c => c.cardInstanceId === 'p1-add')?.slotKind).toBe('additional');
    expect(stagedView.cards.find(c => c.instanceId === 'p1-add')?.requiredAdditionalPlay).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'cancel_staged_attack' }).ok).toBe(true);

    // Play p1-skill face-up in action phase, then activate per_game ability -> usageState becomes exhausted_for_match and survives next round
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-skill', faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-basic', faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-skill', abilityId: 'once-per-game-skill.action' });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    rules.advanceAbilityPhase(state, 'action', 2);
    const nextRoundSkill = session.getPlayerView('p1').cards.find(c => c.instanceId === 'p1-skill')!;
    expect(nextRoundSkill.abilityUsageStates).toEqual([{ abilityId: 'once-per-game-skill.action', state: 'exhausted_for_match' }]);
  });

  it('RFC-F05-ABILITY: projects passiveStatus (active / inactive / suppressed) and phase_action usageState only for !hidden cards', () => {
    const archive = {
      schemaVersion: 'fd-card-authoring-v1',
      id: 'servant.f05.ability.fixture',
      name: 'F05 Ability Fixture',
      class: 'Caster',
      cards: [
        {
          id: 'fixture.passive-cond-skill',
          name: '条件被动技能',
          cardType: 'servant_skill',
          cardFace: { typeLabel: '被动', attributes: [], cost: 0, basePower: 0 },
          playTiming: { phase: 'action', window: 'controller_play_card_window' },
          playRequirements: [],
          abilities: [
            {
              id: 'passive-cond.aura',
              kind: 'passive',
              printedClause: '被动：若你位于战场，此被动生效。',
              activation: { trigger: 'while_active' },
              conditions: [{ type: 'controller_at_battlefield' }],
              targets: [],
              effects: [],
              cost: [],
              creates: [],
              ruleModifiers: [],
              lifecycle: { duration: 'while_card_active', cleanup: 'when_card_leaves_active_area' },
              responseWindow: {},
              limit: {},
              visibility: {},
              execution: { mode: 'automatic', allowedOperations: [] },
            },
          ],
        },
      ],
    };

    const loaded = rules.loadAuthoringJson(archive);
    expect(loaded.report.filter(r => r.status === 'unsupported')).toEqual([]);

    const session = rules.createMatchSession({ seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.locationId = 'magic_workshop'; // Not a battlefield
    state.cards = [
      { instanceId: 'p1-passive', definitionId: 'fixture.passive-cond-skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });

    expect(session.getPlayerView('p1').abilityStates).toContainEqual({
      cardInstanceId: 'p1-passive',
      abilityId: 'passive-cond.aura',
      category: 'passive_continuous',
      passiveStatus: 'inactive',
    });

    // Move to battlefield -> active
    state.players[0]!.locationId = 'miyama_town';
    expect(session.getPlayerView('p1').abilityStates).toContainEqual({
      cardInstanceId: 'p1-passive',
      abilityId: 'passive-cond.aura',
      category: 'passive_continuous',
      passiveStatus: 'active',
    });

    // Suppressed when preventEffects is true
    state.abilityRuntime!.preventEffects = true;
    expect(session.getPlayerView('p1').abilityStates).toContainEqual({
      cardInstanceId: 'p1-passive',
      abilityId: 'passive-cond.aura',
      category: 'passive_continuous',
      passiveStatus: 'suppressed',
    });

    // Hidden card never leaks into opponent abilityStates
    expect(session.getPlayerView('p2').abilityStates?.some(entry => entry.cardInstanceId === 'p1-passive')).not.toBe(true);
  });

  it('RFC-F05-EXPOSURE: enforces 4-level privacy boundaries for public, private_viewers, owner_only, and spectator', () => {
    const session = rules.createMatchSession({ seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'trusted_authoring_fixture' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.mana = 10;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'p1-pub', definitionId: 'basic.strength.2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-extra', definitionId: 'basic.strength.3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-priv', definitionId: 'basic.agility.2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-notif', definitionId: 'basic.magecraft.2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

    // Play p1-pub + p1-extra face-up -> public exposure
    const stg = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-pub' });
    expect(stg.ok, JSON.stringify(stg.rejection)).toBe(true);
    const stg2 = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-extra' });
    expect(stg2.ok, JSON.stringify(stg2.rejection)).toBe(true);
    const cfm = session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(cfm.ok, JSON.stringify(cfm.rejection)).toBe(true);

    // Simulate private peek (ownerNotified: false) by p2, and rule-authorized peek (ownerNotified: true) by p2
    state.abilityRuntime!.cardExposureLedger!.push(
      { instanceId: 'p1-priv', definitionId: 'basic.agility.2', ownerPlayerId: 'p1', scope: 'private_viewers', viewerIds: ['p2'], ownerNotified: false, firstExposedRound: 1 },
      { instanceId: 'p1-notif', definitionId: 'basic.magecraft.2', ownerPlayerId: 'p1', scope: 'private_viewers', viewerIds: ['p2'], ownerNotified: true, firstExposedRound: 1 },
    );

    const p1View = rules.projectAbilityState(state, 'p1');
    const p2View = rules.projectAbilityState(state, 'p2');
    const p3View = rules.projectAbilityState(state, 'p3');
    const specView = rules.projectAbilityState(state, 'spectator:1');

    // Public card visible to all including spectator
    expect(p1View.exposedIntelByPlayer?.p1?.map(e => e.instanceId)).toContain('p1-pub');
    expect(p3View.exposedIntelByPlayer?.p1?.map(e => e.instanceId)).toEqual(['p1-pub', 'p1-extra']);
    expect(specView.exposedIntelByPlayer?.p1?.map(e => e.instanceId)).toEqual(['p1-pub', 'p1-extra']);

    // Private peek (ownerNotified: false): visible ONLY to p2; p1 (owner) sees ownerKnownExposure === 'none' and NOT in exposedIntelByPlayer
    expect(p2View.exposedIntelByPlayer?.p1?.map(e => e.instanceId)).toEqual(['p1-pub', 'p1-extra', 'p1-priv', 'p1-notif']);
    expect(p1View.exposedIntelByPlayer?.p1?.map(e => e.instanceId)).toEqual(['p1-pub', 'p1-extra', 'p1-notif']);
    expect(p1View.cards.find(c => c.instanceId === 'p1-pub')?.ownerKnownExposure).toBe('public_revealed');
    expect(p1View.cards.find(c => c.instanceId === 'p1-priv')?.ownerKnownExposure).toBe('none');
    expect(p1View.cards.find(c => c.instanceId === 'p1-notif')?.ownerKnownExposure).toBe('rule_authorized_peek_notice');
    expect(p2View.cards.some(c => c.ownerKnownExposure !== undefined)).toBe(false);
  });

  it('allows complete_empty_regular_play when hand has 0 attack cards even if skill zone has playable attacks', () => {
    const session = rules.createMatchSession({ seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'production_executable' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.servantCardId = 'servant.ibaraki';
    state.players[0]!.mana = 9;
    state.players[0]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'iba-s3', definitionId: 'servant.ibaraki.skill.sc-ibaraki-3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

    const view = session.getPlayerView('p1');
    expect(view.legalActions.some(a => a.type === 'complete_empty_regular_play')).toBe(true);
    expect(view.legalActions.some(a => a.type === 'stage_attack_card' && a.cardInstanceId === 'iba-s3')).toBe(true);

    const res = session.dispatchPlayerAction('p1', { type: 'complete_empty_regular_play' });
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
  });

  it('distinguishes skill_zone_mana_at_least in playDiagnostics and omits synthetic fixed-payment window for ordinary play_card', () => {
    const session = rules.createMatchSession({ seed: 20261208, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'production_executable' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.servantCardId = 'servant.ibaraki';
    state.players[0]!.mana = 6;
    state.players[0]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'iba-s3', definitionId: 'servant.ibaraki.skill.sc-ibaraki-3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-hand-1', definitionId: 'card.cardb1', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: state.players[0]!.seat, startingSeat: state.players[0]!.seat };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

    // Below 8 mana -> playDiagnostics reports exact 'skill_zone_mana_at_least'
    const lowView = session.getPlayerView('p1');
    expect(lowView.playDiagnostics?.find(d => d.cardInstanceId === 'iba-s3' && !d.faceDown)?.reasonCode).toBe('skill_zone_mana_at_least');

    // At 9 mana -> iba-s3 (cost > 0) is playable, and projectToClientState must NOT emit a synthetic fixed-payment window
    state.players[0]!.mana = 9;
    const clientState = session.projectToClientState('p1');
    expect(clientState.view.playDiagnostics?.find(d => d.cardInstanceId === 'iba-s3' && !d.faceDown)?.reasonCode).toBeUndefined();
    expect(clientState.interactionWindows.some(w => w.id.startsWith('fixed-payment:'))).toBe(false);
  });
});
