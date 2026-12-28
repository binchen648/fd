import { createPostOpeningSession, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

describe('A-F05-P1-PROJECTIONS: RFC-F05-TOKEN, RFC-F05-RESIDUAL, Battle totalPower & Breakdown', () => {
  it('RFC-F05-TOKEN: projects player tokens (reaction, ruler.seal, activeStatuses) and card-attached tokens while hiding hidden card tokens', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' }));
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    // This token-only fixture asserts the printed power, without a situation modifier.
    delete state.currentSituationCardId;
    delete state.currentSituationModifiers;
    state.cards = [
      { instanceId: 'p1-pub', definitionId: 'basic.strength.2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'p1-hid', definitionId: 'basic.agility.2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);

    state.abilityRuntime!.structuredPlayerFlagsByPlayer = { p1: { 'xiangyu.reaction': 3 } };
    state.abilityRuntime!.rulerSealBindings = [
      { id: 'rs-1', issuerPlayerId: 'p2', boundPlayerId: 'p1', sourceCardId: 's1', abilityId: 'a1', grantedRound: 1, spent: false },
    ];
    state.abilityRuntime!.cardState['p1-pub'] = {
      active: true, faceDown: false, playedRound: 1,
      tokens: [{ id: 'buff.power', labelZh: '增威', stacks: 2, tone: 'buff', visibility: 'public', cleanup: 'expire_at_round_end', expiresAtRound: 1 }],
    };
    state.abilityRuntime!.cardState['p1-hid'] = {
      active: false, faceDown: true, playedRound: 1,
      tokens: [{ id: 'secret.mark', labelZh: '暗印', stacks: 1, tone: 'neutral', visibility: 'owner_only', cleanup: 'manual' }],
    };

    const p1View = rules.projectAbilityState(state, 'p1');
    const p2View = rules.projectAbilityState(state, 'p2');

    const p1Tokens = p1View.players.find(p => p.id === 'p1')?.tokens ?? [];
    expect(p1Tokens.find(t => t.id === 'xiangyu.reaction')?.stacks).toBe(3);
    expect(p1Tokens.find(t => t.id === 'ruler.seal')?.stacks).toBe(1);

    expect(p1View.cards.find(c => c.instanceId === 'p1-pub')?.tokens?.[0]?.id).toBe('buff.power');
    expect(p1View.cards.find(c => c.instanceId === 'p1-pub')?.currentPower).toBe(2);
    expect(p1View.cards.find(c => c.instanceId === 'p1-hid')?.tokens?.[0]?.id).toBe('secret.mark');
    expect(p2View.cards.some(c => c.tokens?.some(t => t.id === 'secret.mark'))).toBe(false);
  });

  it('RFC-F05-RESIDUAL: projects 4-tuple residual metadata for location-bound and player-bound cards including controller transfer', () => {
    const archive = {
      schemaVersion: 'fd-card-authoring-v1',
      id: 'servant.f05.residual.fixture',
      name: 'F05 Residual Fixture',
      class: 'Lancer',
      cards: [
        {
          id: 'fixture.player-residual',
          name: '玩家绑定残留牌',
          cardType: 'servant_skill',
          cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 0, basePower: 0 },
          playTiming: { phase: 'action', window: 'controller_play_card_window' },
          playRequirements: [],
          abilities: [
            {
              id: 'player-residual.aura',
              kind: 'residual',
              printedClause: '残留：持续生效。',
              activation: { trigger: 'on_card_played', opens: 'immediate' },
              conditions: [],
              targets: [],
              cost: [],
              effects: [],
              creates: [],
              ruleModifiers: [],
              lifecycle: { starts: 'immediate', duration: 'while_card_active', cleanup: 'remain_active' },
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

    const session = afterKiritsuguSetup(rules.createMatchSession({ seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' }));
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.locationId = 'shinto';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'loc-res', definitionId: 'fixture.player-residual', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'field', visibility: { scope: 'public' } },
      { instanceId: 'plr-res', definitionId: 'fixture.player-residual', ownerPlayerId: 'p1', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
    state.abilityRuntime!.cardState['loc-res'] = { active: true, faceDown: false, playedRound: 1, boardLocationId: 'miyama_town' };
    state.abilityRuntime!.cardState['plr-res'] = { active: true, faceDown: false, playedRound: 1 };

    const view = rules.projectAbilityState(state, 'p1');
    expect(view.cards.find(c => c.instanceId === 'loc-res')?.residual).toEqual({
      isResidual: true,
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      bindingTarget: { kind: 'location', locationId: 'miyama_town' },
      currentLocationId: 'miyama_town',
      cleanupPolicy: 'remain_active',
      hasActivePhaseAbility: false,
    });
    expect(view.cards.find(c => c.instanceId === 'plr-res')?.residual).toEqual({
      isResidual: true,
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p2',
      bindingTarget: { kind: 'player', playerId: 'p2' },
      currentLocationId: 'miyama_town',
      cleanupPolicy: 'remain_active',
      hasActivePhaseAbility: false,
    });
  });

  it('Battle totalPower & breakdown: MatchSession continuously projects totalPower and battlePowerBreakdownsByPlayer in battle phase', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({ seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' }));
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'p1-atk', definitionId: 'basic.strength.5', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.abilityRuntime!.cardState['p1-atk'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 1 };
    state.abilityRuntime!.roundTotalPowerAdjustments = { round: 1, byPlayer: { p1: 4 } };
    state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1, startingSeat: 1 };

    const view = session.getPlayerView('p1');
    const breakdown = view.battlePowerBreakdownsByPlayer?.p1;
    expect(breakdown).toBeDefined();
    expect(breakdown!.basePower).toBe(9);
    expect(breakdown!.effectivePower).toBe(breakdown!.basePower + breakdown!.totalModifier);
    expect(view.players.find(p => p.id === 'p1')?.totalPower).toBe(breakdown!.effectivePower);
  });

  it('Muramasa Tameshigiri: projects removedForCounterKey on removed_from_game cards, player token, and live currentPower on Tsumukari', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({ seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'production_executable' }));
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.servantCardId = 'servant.muramasa';
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'm-s2', definitionId: 'servant.muramasa.skill.sc-muramasa-2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'm-s1', definitionId: 'servant.muramasa.skill.sc-muramasa-1', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'h-3', definitionId: 'basic.strength.3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'h-5', definitionId: 'basic.strength.5', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.abilityRuntime!.cardState['m-s2'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 5 };
    state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1, startingSeat: 1 };

    // Before Tameshigiri: Tsumukari currentPower is 0
    expect(session.getPlayerView('p1').cards.find(c => c.instanceId === 'm-s1')?.currentPower).toBe(0);

    // Activate Tameshigiri battle ability and select h-3 + h-5
    const tameshigiriId = basePack.cards['servant.muramasa.skill.sc-muramasa-2']!.abilities.find(a => a.activation.phase === 'combat')!.id;
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'm-s2', abilityId: tameshigiriId });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const decisionId = session.getPlayerView('p1').pendingDecision!.id;
    const choose = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId, selectedIds: ['h-3', 'h-5'] });
    expect(choose.ok, JSON.stringify(choose.rejection)).toBe(true);

    const afterView = session.getPlayerView('p1');
    expect(afterView.cards.find(c => c.instanceId === 'm-s1')?.currentPower).toBe(8);
    expect(afterView.players.find(p => p.id === 'p1')?.tokens?.find(t => t.id === 'muramasa.tameshigiri_power')?.stacks).toBe(8);
    expect(afterView.cards.find(c => c.instanceId === 'h-3')?.removedForCounterKey).toBe('muramasa_tameshigiri_power');
    expect(afterView.cards.find(c => c.instanceId === 'h-5')?.removedForCounterKey).toBe('muramasa_tameshigiri_power');
    expect(session.getPlayerView('p2').cards.find(c => c.instanceId === 'h-3')?.removedForCounterKey).toBe('muramasa_tameshigiri_power');
  });

  it('derivedReferenceCards: projects unentered derived cards (sc-oberon-4, card.x-avenger) to owner and post-reveal opponents only', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({ seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'production_executable' }));
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.servantCardId = 'servant.oberon';
    state.cards = [
      { instanceId: 'obe-s1', definitionId: 'servant.oberon.skill.sc-oberon-1', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);

    const p1Refs = session.getPlayerView('p1').derivedReferenceCards ?? [];
    expect(p1Refs.map(r => r.definitionId)).toContain('servant.oberon.skill.sc-oberon-4');
    expect(p1Refs.map(r => r.definitionId)).toContain('card.x-avenger');

    // Unrevealed opponent cannot see p1's derived cards
    const p2Before = session.getPlayerView('p2').derivedReferenceCards ?? [];
    expect(p2Before.some(r => r.ownerPlayerId === 'p1')).toBe(false);

    // Once p1's servant is revealed, p2 can also inspect them
    state.abilityRuntime!.revealedServants.push('p1');
    const p2After = session.getPlayerView('p2').derivedReferenceCards ?? [];
    expect(p2After.filter(r => r.ownerPlayerId === 'p1').map(r => r.definitionId)).toContain('servant.oberon.skill.sc-oberon-4');
  });

  it('Oberon Ruler Seal: accepts requiresSourceState=active on ruler-binding and auto-spawns sc-oberon-4 use entry in skill zone', () => {
    const session = createPostOpeningSession({ seed: 20261202, preserveRosterOrder: true, startingMasterIds: referenceSevenMasters, startingServantIds: ['servant.oberon', ...referenceSevenServants.slice(1)], humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'production_executable' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    const bindingDef = basePack.cards['servant.oberon.skill.sc-oberon-3']!;
    const bindingAbility = bindingDef.abilities.find(a => a.id === 'sc-oberon-3.ruler-binding')!;
    expect(rules.isRulerSealBindingSemantic({ ...bindingAbility, activation: { ...bindingAbility.activation, requiresSourceState: 'active' } })).toBe(true);

    expect(state.players[0]!.servantCardId).toBe('servant.oberon');
    state.players[0]!.mana = 12;
    state.players[0]!.locationId = 'miyama_town';
    const nativeBinding = state.cards.find(c => c.instanceId === 'p1-servant.oberon.skill.sc-oberon-3')!;
    expect(nativeBinding).toBeDefined();
    nativeBinding.zone = 'attack_area';
    nativeBinding.visibility = { scope: 'public' };
    state.cards = [nativeBinding];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    seedPaidRulerPlay(state, 'p1', 'servant.oberon.skill.sc-oberon-3');
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

    // Activate sc-oberon-3.ruler-binding and choose p2 + p3
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: nativeBinding.instanceId, abilityId: 'sc-oberon-3.ruler-binding' });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const d1 = session.getPlayerView('p1').pendingDecision!;
    const choose = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['p2', 'p3'] });
    expect(choose.ok, JSON.stringify(choose.rejection)).toBe(true);

    // sc-oberon-4 is auto-spawned in skill zone, exposes activate_ability, and cannot be staged as an attack
    const sealCard = state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.oberon.skill.sc-oberon-4');
    expect(sealCard?.zone).toBe('skill');
    const view = session.getPlayerView('p1');
    expect(view.legalActions).toContainEqual({
      type: 'activate_ability',
      cardInstanceId: sealCard!.instanceId,
      abilityId: 'sc-oberon-4.ruler-seal-use',
    });
    expect(view.legalActions.some(a => (a.type === 'stage_attack_card' || a.type === 'play_card') && a.cardInstanceId === sealCard!.instanceId)).toBe(false);
  });

  it('Non-Oberon Ruler (Jeanne): projects ruler-seal derivedReferenceCards and spawns usable ruler-seal entry', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({
      seed: 20261202,
      preserveRosterOrder: true,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2', 'p3'],
      startingServantIds: ['servant.jeanne', 'servant.oberon', 'servant.ibaraki', 'servant.billy', 'servant.hokusai', 'servant.ozymandias', 'servant.suzuka'],
      restorePackKind: 'production_executable',
    }));
    expect(session.state.players.slice(0, 2).map(p => p.servantCardId)).toEqual(['servant.jeanne', 'servant.oberon']);
    const original = rules.restoreMatchSession(session.serializeSession());
    for (const viewer of ['p1', 'spectator:ruler-reference']) {
      expect(JSON.stringify(original.projectToClientState(viewer))).not.toContain('servant.oberon');
    }
    expect(original.getPlayerView('p1').derivedReferenceCards?.map(r => r.definitionId)).toContain('rule.ruler-seal');
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;

    state.players[0]!.servantCardId = 'servant.jeanne';
    state.cards = [];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    const refs = session.getPlayerView('p1').derivedReferenceCards ?? [];
    for (const viewer of ['p1', 'spectator:ruler-reference']) {
      expect(JSON.stringify(session.projectToClientState(viewer))).not.toContain('servant.oberon');
    }
    expect(refs.map(r => r.definitionId)).toContain('rule.ruler-seal');
    expect(session.getPlayerView('p2').derivedReferenceCards?.some(r => r.ownerPlayerId === 'p1') ?? false).toBe(false);
    state.abilityRuntime!.revealedServants.push('p1');
    for (const viewer of ['p2', 'spectator:ruler-reference']) {
      const revealed = session.getPlayerView(viewer).players.find(p => p.id === 'p1')?.servantPackage;
      expect(revealed?.knownCardDefinitions.map(c => c.id)).toContain('rule.ruler-seal');
      expect(revealed?.knownCardDefinitions.some(c => c.id.startsWith('servant.oberon'))).toBe(false);
    }

    state.players[0]!.servantCardId = 'servant.jeanne';
    state.players[0]!.mana = 12;
    state.players[0]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'jeanne-s1', definitionId: 'servant.jeanne.skill.sc-jeanne-1', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    seedPaidRulerPlay(state, 'p1', 'servant.jeanne.skill.sc-jeanne-1');
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'jeanne-s1', abilityId: 'sc-jeanne-1.ruler-binding' });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const d1 = session.getPlayerView('p1').pendingDecision!;
    const choose = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['p2', 'p3'] });
    expect(choose.ok, JSON.stringify(choose.rejection)).toBe(true);

    const sealCard = state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.oberon.skill.sc-oberon-4');
    expect(sealCard?.zone).toBe('skill');
    const view = session.getPlayerView('p1');
    expect(view.cards.find(c => c.instanceId === sealCard!.instanceId)?.definitionId).toBe('rule.ruler-seal');
    expect(view.derivedReferenceCards?.find(r => r.definitionId === 'rule.ruler-seal')?.name).toBe('裁决者令咒');
    expect(JSON.stringify(view)).not.toContain('servant.oberon');
    expect(view.legalActions).toContainEqual({
      type: 'activate_ability',
      cardInstanceId: sealCard!.instanceId,
      abilityId: 'sc-oberon-4.ruler-seal-use',
    });
  });

  it('skill_effect_feedback: emits top-deck revealed/discarded cards, cost delta, and power response when playing 三千大千世界', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({
      seed: 20261202,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      startingServantIds: ['servant.suzuka', 'servant.achilles', 'servant.ibaraki', 'servant.billy', 'servant.hokusai', 'servant.ozymandias', 'servant.jeanne'],
      restorePackKind: 'production_executable',
    }));
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.servantCardId = 'servant.suzuka';
    state.players[0]!.mana = 10;
    state.players[0]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'sz-1', definitionId: 'servant.suzuka.skill.sc-suzuka-1', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'sz-2', definitionId: 'servant.suzuka.skill.sc-suzuka-2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'sz-3', definitionId: 'servant.suzuka.skill.sc-suzuka-3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'dk-1', definitionId: 'card.cardb2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'deck', visibility: { scope: 'hidden' } },
      { instanceId: 'dk-2', definitionId: 'card.cardq3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'deck', visibility: { scope: 'hidden' } },
      { instanceId: 'dk-3', definitionId: 'card.cardb1', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'deck', visibility: { scope: 'hidden' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: state.players[0]!.seat, startingSeat: state.players[0]!.seat };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

    const playAction = session.getPlayerView('p1').legalActions.find(
      a => (a.type === 'stage_attack_card' || a.type === 'play_card') && a.cardInstanceId === 'sz-3' && !a.faceDown,
    );
    expect(playAction, JSON.stringify(session.getPlayerView('p1').playDiagnostics?.filter(d => d.cardInstanceId === 'sz-3'))).toBeDefined();
    const played = session.dispatchPlayerAction('p1', playAction!);
    expect(played.ok, JSON.stringify(played.rejection)).toBe(true);
    if (playAction?.type === 'stage_attack_card') {
      const confirm = session.dispatchPlayerAction('p1', { type: 'confirm_staged_attacks' });
      expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);
    }

    const feedback = session.projectToClientState('p1').recentVisualEvents?.find(ev => ev.kind === 'skill_effect_feedback');
    expect(feedback).toBeDefined();
    expect(feedback?.cardName).toBe('三千大千世界');
    expect(feedback?.costDelta).toBe(1);
    expect(feedback?.newCost).toBe(1);
    expect(feedback?.matched).toBe(true);
    expect(feedback?.powerDelta).toBe(1);
    expect(feedback?.revealedDiscardCards?.map(c => c.cardInstanceId)).toEqual(['dk-1', 'dk-2', 'dk-3']);
    expect(feedback?.revealedDiscardCards?.some(c => c.basePower === 4 && c.matched === true)).toBe(true);
  });

  it('F05-B contracts: projects whitelist iconKey on tokens, nullable currentLocationId on residuals, and targetPurpose on pendingDecision/interactionWindows', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({
      startingMasterIds: referenceSevenMasters, seed: 20261206,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      startingServantIds: ['servant.jeanne', 'servant.achilles', 'servant.ibaraki', 'servant.billy', 'servant.hokusai', 'servant.ozymandias', 'servant.suzuka'],
      restorePackKind: 'production_executable',
    }));
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    p1.locationId = undefined;

    // 1. Player & card token iconKey + residual currentLocationId: null when unplaced
    state.abilityRuntime!.rulerSealBindings.push({
      id: 'seal-icon-1',
      issuerPlayerId: p2.id,
      boundPlayerId: p1.id,
      sourceCardId: 'src',
      abilityId: 'ab',
      grantedRound: 1,
      spent: false,
    });
    const residualCard = state.cards.find(c => c.definitionId === 'servant.ozymandias.skill.sc-ozymandias-3')
      ?? state.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'skill')!;
    residualCard.ownerPlayerId = p1.id;
    residualCard.controllerPlayerId = p1.id;
    residualCard.zone = 'field';
    residualCard.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[residualCard.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: 1,
      tokens: [{ id: 'flame.mark', labelZh: '灼烧', stacks: 2, tone: 'debuff', visibility: 'public', cleanup: 'manual' }],
    };

    const view1 = session.getPlayerView(p1.id);
    expect(view1.players.find(p => p.id === p1.id)?.tokens?.find(t => t.id === 'ruler.seal')?.iconKey).toBe('ruler');
    const projCard = view1.cards.find(c => c.instanceId === residualCard.instanceId)!;
    expect(projCard.tokens?.find(t => t.id === 'flame.mark')?.iconKey).toBe('flame');
    if (projCard.residual) {
      expect(projCard.residual.currentLocationId).toBeNull();
    }

    // 2. targetPurpose: 'card_token_attachment' vs 'general_target'
    const handCard = state.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    state.abilityRuntime!.pendingDecision = {
      id: 'dec-token-attach',
      controllerId: p1.id,
      target: { id: 'target_card', type: 'card', count: { min: 1, max: 1 } },
      candidates: [handCard.instanceId],
      min: 1,
      max: 1,
      context: { controllerId: p1.id, sourceCardId: residualCard.instanceId, abilityId: 'ab', selections: {}, variables: {} },
      remainingEffects: [{ type: 'add_card_token', target: 'target_card', tokenId: 'mark' }],
    };
    const tokenClient = session.projectToClientState(p1.id);
    expect(tokenClient.view.pendingDecision?.targetPurpose).toBe('card_token_attachment');
    expect(tokenClient.interactionWindows.find(w => w.id === 'dec-token-attach')?.targetPurpose).toBe('card_token_attachment');

    state.abilityRuntime!.pendingDecision = {
      id: 'dec-general',
      controllerId: p1.id,
      target: { id: 'target_player', type: 'player', count: { min: 1, max: 1 } },
      candidates: [p2.id],
      min: 1,
      max: 1,
      context: { controllerId: p1.id, sourceCardId: residualCard.instanceId, abilityId: 'ab', selections: {}, variables: {} },
      remainingEffects: [{ type: 'gain_vp', target: 'target_player', amount: 1 }],
    };
    const generalClient = session.projectToClientState(p1.id);
    expect(generalClient.view.pendingDecision?.targetPurpose).toBe('general_target');
    expect(generalClient.interactionWindows.find(w => w.id === 'dec-general')?.targetPurpose).toBe('general_target');
    expect(basePack).toBeDefined();
  });
});

it('revealed Robin prints one official face in all granted views and never leaks it before reveal', () => {
  const session=rules.createMatchSession({seed:23,humanPlayerIds:['p1','p2'],preserveRosterOrder:true,
    startingServantIds:['servant.robin','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  const state=session.state, owner=state.players.find(p=>p.servantCardId==='servant.robin')!.id;
  const key='servant.robin.skill.sc-robin-2', other=state.players.find(p=>p.id!==owner)!.id;
  const pack=(viewer:string)=>session.getPlayerView(viewer).players.find(p=>p.id===owner)?.servantPackage;
  expect(pack(other)).toBeUndefined(); expect(pack('spectator')).toBeUndefined();
  state.abilityRuntime!.revealedServants.push(owner);
  for (const viewer of [owner,other,'spectator']) {
    const view=pack(viewer)!;
    for(const list of [view.skillCards,view.knownCardDefinitions]) expect(list.find(c=>c.id===key)!.printedText.split('\n')).toHaveLength(2);
  }
});

it('preserves complete printed text; fallback deduplicates only identical whole nonempty clauses', async () => {
  const {cardFaceText}=await import('../../src/projection/card-face-text');
  const abilities=[{printedClause:'A。\nB。'},{printedClause:' '},{printedClause:'A。\nB。'},{printedClause:'A。'},{printedClause:'B。 ' } ];
  expect(cardFaceText({id:'servant.robin.skill.sc-robin-2',abilities},'old-pack')).toBe('A。\nB。\nA。\nB。 ');
  expect(cardFaceText({printedText:'A。\nA。',abilities})).toBe('A。\nA。');
});

it('servant-package and derived-reference prose follow the complete official faces, also for repeated rules', () => {
  const session=rules.createMatchSession({seed:23,humanPlayerId:'p1'});
  const state=session.state, runtime=state.abilityRuntime!;
  const faces=new Map(library.cards.map(c=>[String(c.id),c.printedText]));
  const seat=state.players[0]!;
  runtime.revealedServants.push(seat.id);
  // Isolate the definition-level reads: absence of the instance selects the legitimate derived-reference route.
  state.cards=state.cards.filter(c=>c.ownerPlayerId!==seat.id || !['skill','field'].includes(c.zone));
  for (const ch of Object.values(runtime.pack.characters??{}).filter(c=>c.kind==='servant')) {
    seat.servantCardId=ch.id;
    const view=session.getPlayerView(seat.id);
    const pack=view.players.find(p=>p.id===seat.id)!.servantPackage!;
    for(const card of [...pack.skillCards,...pack.knownCardDefinitions]){
      const face=faces.get(card.id);
      if(face?.trim()) expect(card.printedText,card.id).toBe(face);
    }
    for(const ref of (view.derivedReferenceCards??[]).filter(c=>c.ownerPlayerId===seat.id)){
      const face=faces.get(ref.definitionId);
      if(face?.trim()) expect(ref.printedText,ref.definitionId).toBe(face);
    }
  }
});
