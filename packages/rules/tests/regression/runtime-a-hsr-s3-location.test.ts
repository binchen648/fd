import { describe, expect, it } from 'vitest';
import {
  createMatchSession,
  getLegalActions,
  initializeAbilityRuntime,
  initializeActionTurns,
  loadAuthoringJson,
  playAbilityCardBatch,
} from '../../src/index';
import * as rules from '../../src/ability/interpreter';
import type { LocationId } from '../../src/schema/location';

const hsrS3Id = 'servant.hassanser.skill.sc-hassanser-3';
const abilityId = 'sc-hassanser-3.battlefield-move';

function buildBattlefieldMoveArchive(
  constraints: Array<Record<string, unknown>>,
  conditions: Array<Record<string, unknown>> = [{ type: 'controller_at_battlefield' }],
  limit: Record<string, unknown> = { type: 'per_round', uses: 1, scope: 'this_card' },
) {
  return {
    schemaVersion: 'fd-card-authoring-v1',
    archiveType: 'servant_skill_card_archive',
    id: 'servant.hassanser.fixture',
    name: 'Hassan of the Serenity Fixture',
    class: 'Assassin',
    cards: [
      {
        id: hsrS3Id,
        name: '静谧之舞',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.hassanser' },
        printedText: '行动阶段：从一处战场移动至另一处战场。',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 3, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            id: abilityId,
            kind: 'phase_action',
            printedClause: '行动阶段：从一处战场移动至另一处战场。',
            activation: {
              phase: 'action',
              opens: 'controller_action_window',
              requiresSourceState: 'active',
            },
            conditions,
            targets: [
              {
                id: 'destination',
                type: 'location',
                count: { min: 1, max: 1 },
                constraints,
              },
            ],
            effects: [
              {
                type: 'move_player',
                player: 'controller',
                to: 'destination',
              },
            ],
            cost: [],
            creates: [],
            ruleModifiers: [],
            lifecycle: {},
            responseWindow: {},
            limit,
            visibility: {},
            execution: { mode: 'automatic' },
          },
        ],
      },
    ],
  };
}

function setupSession(
  constraints: Array<Record<string, unknown>>,
  p1Location: LocationId = 'miyama_town',
  conditions: Array<Record<string, unknown>> = [{ type: 'controller_at_battlefield' }],
  limit: Record<string, unknown> = { type: 'per_round', uses: 1, scope: 'this_card' },
) {
  const session = createMatchSession({
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261125,
    preserveRosterOrder: true,
    // Freeze the pre-expansion seed: Fiore's native initial movement lock is not under test.
    startingMasterIds: ['master.chaos','master.shinji','master.peperoncino','master.sieg','master.sakura','master.shirou-emiya','master.fujino'],
    startingServantIds: ['servant.hokusai','servant.diarmuid','servant.artoria-alt','servant.mordred','servant.bedivere','servant.benkei','servant.emiya-alt'],
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = loadAuthoringJson(buildBattlefieldMoveArchive(constraints, conditions, limit));
  expect(loaded.report).toEqual([]);
  const pack = state.abilityRuntime!.pack;
  state.locationConfig = {
    ...state.locationConfig,
    enabledLocationIds: ['miyama_town', 'shinto', 'magic_workshop', 'recon', 'moon_holy_grail'],
  };
  state.players[0]!.mana = 10;
  state.players[0]!.locationId = p1Location;
  state.players[1]!.mana = 10;
  state.players[1]!.locationId = 'shinto';
  state.cards = [
    {
      instanceId: 'hsr-s3',
      definitionId: hsrS3Id,
      zone: 'skill',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    },
  ];
  delete state.abilityRuntime;
  initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...loaded.cards } });
  state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: 1 };
  state.modeState = {};
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'hsr-s3' }]);
  state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: 1 };
  initializeActionTurns(state);
  return { session, state };
}

describe('A-HSR-S3-LOCATION-KIND: battlefield-only locationConstraint (not_location_kind recon & location_kind battlefield)', () => {
  it('filters a reachable arrow destination by its existing location kind constraint', () => {
    const { session, state } = setupSession([
      { type: 'reachable_along_arrows', maxSteps: 2 },
      { type: 'not_location_kind', locationKind: 'recon' },
    ]);
    expect(rules.getReachableLocationsAlongArrows(state, 'miyama_town', 2, 'p1')).toContain('recon');
    expect(session.dispatchPlayerAction('p1', {
      type: 'activate_ability', cardInstanceId: 'hsr-s3', abilityId,
    }).ok).toBe(true);
    const decision = state.abilityRuntime!.pendingDecision!;
    expect(decision.candidates).toContain('shinto');
    expect(decision.candidates).not.toContain('recon');
    const before = JSON.stringify(state);
    const invalid = session.dispatchPlayerAction('p1', {
      type: 'choose_target', decisionId: decision.id, selectedIds: ['recon'],
    });
    expect(invalid.ok).toBe(false);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('excludes recon and workshop when using location_kind: battlefield, allowing only other battlefields', () => {
    const { session, state } = setupSession([
      { type: 'any_enabled_location' },
      { type: 'location_kind', locationKind: 'battlefield' },
    ]);
    const legal = getLegalActions(state, 'p1');
    const activate = legal.find(
      a => a.type === 'activate_ability' && a.cardInstanceId === 'hsr-s3' && a.abilityId === abilityId,
    );
    expect(activate).toBeDefined();

    const step1 = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'hsr-s3',
      abilityId,
    });
    expect(step1.ok).toBe(true);
    const pending = state.abilityRuntime?.pendingDecision;
    expect(pending).toBeDefined();
    expect(pending!.candidates).toContain('shinto');
    expect(pending!.candidates).toContain('moon_holy_grail');
    expect(pending!.candidates).not.toContain('recon');
    expect(pending!.candidates).not.toContain('magic_workshop');
    expect(pending!.candidates).not.toContain('miyama_town');

    const step2 = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: pending!.id,
      selectedIds: ['shinto'],
    });
    expect(step2.ok, JSON.stringify(step2.rejection)).toBe(true);
    expect(state.players[0]!.locationId).toBe('shinto');
  });

  it('excludes recon when using not_location_kind: workshop + not_location_kind: recon', () => {
    const { session, state } = setupSession([
      { type: 'any_enabled_location' },
      { type: 'not_location_kind', locationKind: 'workshop' },
      { type: 'not_location_kind', locationKind: 'recon' },
    ]);
    const step1 = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'hsr-s3',
      abilityId,
    });
    expect(step1.ok).toBe(true);
    const pending = state.abilityRuntime?.pendingDecision;
    expect(pending).toBeDefined();
    expect(pending!.candidates).not.toContain('recon');
    expect(pending!.candidates).not.toContain('magic_workshop');
    expect(pending!.candidates).toEqual(expect.arrayContaining(['shinto', 'moon_holy_grail']));
  });

  it('rejects direct selection of recon or workshop during select_targets without mutating player location', () => {
    const { session, state } = setupSession([
      { type: 'any_enabled_location' },
      { type: 'location_kind', locationKind: 'battlefield' },
    ]);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: 'hsr-s3',
        abilityId,
      }).ok,
    ).toBe(true);

    const decisionId = state.abilityRuntime!.pendingDecision!.id;
    const badRecon = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId,
      selectedIds: ['recon'],
    });
    expect(badRecon.ok).toBe(false);
    expect(state.players[0]!.locationId).toBe('miyama_town');

    const badWorkshop = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId,
      selectedIds: ['magic_workshop'],
    });
    expect(badWorkshop.ok).toBe(false);
    expect(state.players[0]!.locationId).toBe('miyama_town');
  });

  it('is illegal when controller is not at a battlefield (e.g. at magic_workshop or recon)', () => {
    const atWorkshop = setupSession(
      [
        { type: 'any_enabled_location' },
        { type: 'location_kind', locationKind: 'battlefield' },
      ],
      'magic_workshop',
    );
    expect(
      getLegalActions(atWorkshop.state, 'p1').find(
        a => a.type === 'activate_ability' && a.cardInstanceId === 'hsr-s3',
      ),
    ).toBeUndefined();

    const atRecon = setupSession(
      [
        { type: 'any_enabled_location' },
        { type: 'location_kind', locationKind: 'battlefield' },
      ],
      'recon',
    );
    expect(
      getLegalActions(atRecon.state, 'p1').find(
        a => a.type === 'activate_ability' && a.cardInstanceId === 'hsr-s3',
      ),
    ).toBeUndefined();
  });

  it('respects closed battlefields and exposes no legal activation when no other battlefield is enterable', () => {
    const { state } = setupSession([
      { type: 'any_enabled_location' },
      { type: 'location_kind', locationKind: 'battlefield' },
    ]);
    (state as unknown as { modeState?: Record<string, unknown> }).modeState = {
      closedLocations: ['shinto', 'moon_holy_grail'],
    };
    expect(
      getLegalActions(state, 'p1').find(
        a => a.type === 'activate_ability' && a.cardInstanceId === 'hsr-s3',
      ),
    ).toBeUndefined();
  });

  it('enforces per_round uses: 1 limit after completing one battlefield-to-battlefield move', () => {
    const { session, state } = setupSession([
      { type: 'any_enabled_location' },
      { type: 'location_kind', locationKind: 'battlefield' },
    ]);
    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: 'hsr-s3',
        abilityId,
      }).ok,
    ).toBe(true);
    const decisionId = state.abilityRuntime!.pendingDecision!.id;
    const chosen = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId,
      selectedIds: ['shinto'],
    });
    expect(chosen.ok, JSON.stringify(chosen.rejection)).toBe(true);
    expect(state.players[0]!.locationId).toBe('shinto');

    expect(
      getLegalActions(state, 'p1').find(
        a => a.type === 'activate_ability' && a.cardInstanceId === 'hsr-s3',
      ),
    ).toBeUndefined();
  });

  it('rejects location_kind or not_location_kind with empty locationKind in loader and keeps malformed bare any_enabled_location rejected', () => {
    const badArchive = buildBattlefieldMoveArchive([
      { type: 'any_enabled_location' },
      { type: 'location_kind', locationKind: '' },
    ]);
    const loaded = loadAuthoringJson(badArchive);
    expect(loaded.report.length).toBeGreaterThan(0);

    const bareArchive = buildBattlefieldMoveArchive([{ type: 'any_enabled_location' }], [], {});
    const bareLoaded = loadAuthoringJson(bareArchive);
    const ability = bareLoaded.cards[hsrS3Id]!.abilities[0]!;
    expect(rules.isAnyLocationExceptWorkshopMovementCandidate(ability)).toBe(true);
    expect(rules.isAnyLocationExceptWorkshopMovementSemantic(ability)).toBe(false);
  });
});
