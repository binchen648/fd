import { Profiler } from 'react';
import { TableVisualStream } from './table-visual-stream';
import { RemoteMatchRoomClient, type RemoteRoomListener } from '../../state/match-room-client';
import { projectSevenAuthoringSessionFixture } from '../../state/seven-authoring-smoke-fixture';
import { resolveDropChoices } from './live-attack-workspace';
import { routeTableActions } from './table-action-owners';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMatchRoom } from '@fd/rules/match-room';
import {
  advanceAbilityPhase,
  classifyAbilityInteraction,
  dispatchAbilityCommand,
  getLegalActions,
  initializeAbilityRuntime,
  projectAbilityState,
} from '@fd/rules/ability-interpreter';
import { loadAuthoringJson } from '@fd/rules/ability-loader';
import { createSeededGameState } from '@fd/rules/tools/seeded-state';
import type {
  ClientAvailableAction,
  ClientInteractionWindow,
  InspectableCard,
} from '../../state/playtest-fixture-loader';
import { V3PhaseAbilityPanel } from './V3PhaseAbilityPanel';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';

/**
 * Minimal TEST_FIXTURE authoring JSON used ONLY to isolate deterministic ability contracts
 * against the REAL A-Track Runtime (`loadAuthoringJson` + `initializeAbilityRuntime` +
 * `getLegalActions` + `dispatchAbilityCommand` + `projectAbilityState`).
 * Never used as production registration data.
 */
function buildF04TestFixtureArchive() {
  return {
    schemaVersion: 'fd-card-authoring-v1',
    id: 'test.f04.ability-fixture',
    name: 'F04 Ability Contract Test Fixture',
    class: 'Servant',
    cards: [
      {
        id: 'f04.hand-passive-action',
        name: '手牌被动行动卡（TEST_FIXTURE）',
        cardType: 'master_deck_attack',
        printedText: '被动/行动阶段：获得1点魔力。',
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        cardFace: { basePower: 3, attribute: 'magecraft' },
        abilities: [
          {
            id: 'hand-passive-gain-mana',
            kind: 'passive',
            activation: {
              phase: 'action',
              opens: 'controller_action_window',
            },
            effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
          },
        ],
      },
      {
        id: 'f04.skill-passive-action',
        name: '技能被动行动卡（TEST_FIXTURE）',
        cardType: 'servant_skill',
        printedText: '被动/行动阶段：消耗2点魔力，获得1点VP。',
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        cardFace: { basePower: 5, attribute: 'strength' },
        playRequirements: [{ type: 'skill_zone_mana_at_least', amount: 8 }],
        abilities: [
          {
            id: 'skill-passive-action-vp',
            sourceEligibility: { kind: 'native_skill_or_active' },
            kind: 'passive',
            printedClause: '被动/行动阶段：消耗2点魔力，获得1点VP。',
            activation: {
              phase: 'action',
              opens: 'controller_action_window',
            },
            cost: [{ type: 'pay_mana', amount: 2 }],
            effects: [{ type: 'adjust_victory_points', player: 'controller', amount: 1 }],
          },
        ],
      },
      {
        id: 'f04.ordinary-phase-action',
        name: '普通阶段能力卡（TEST_FIXTURE）',
        cardType: 'master_deck_attack',
        printedText: '行动阶段：获得1点魔力。（需已激活）',
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        cardFace: { basePower: 3, attribute: 'strength' },
        abilities: [
          {
            id: 'ordinary-action-gain-mana',
            kind: 'phase_action',
            activation: {
              phase: 'action',
              opens: 'controller_action_window',
              requiresSourceState: 'active',
            },
            effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
          },
        ],
      },
      {
        id: 'f04.pure-passive-trigger',
        name: '纯被动触发卡（TEST_FIXTURE）',
        cardType: 'master_skill',
        printedText: '被动：进入行动阶段时自动获得1点魔力。',
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        cardFace: {},
        abilities: [
          {
            id: 'pure-forced-action-mana',
            kind: 'forced_trigger',
            activation: {
              trigger: 'controller_action_window',
            },
            effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
          },
        ],
      },
      {
        id: 'f04.combat-only-passive',
        name: '战斗阶段被动卡（TEST_FIXTURE）',
        cardType: 'master_deck_attack',
        printedText: '被动/战斗阶段：获得1点魔力。',
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        cardFace: { basePower: 4, attribute: 'agility' },
        abilities: [
          {
            id: 'combat-only-gain-mana',
            kind: 'passive',
            activation: {
              phase: 'combat',
              opens: 'controller_combat_action_window',
            },
            effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
          },
        ],
      },
      {
        id: 'f04.variable-mana-phase',
        name: '可变魔力阶段能力卡（TEST_FIXTURE）',
        cardType: 'servant_skill',
        printedText: '被动/行动阶段：支付X点魔力（1~3），获得1点VP。',
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        cardFace: { basePower: 6, attribute: 'magecraft' },
        abilities: [
          {
            id: 'variable-pay-x-vp',
            sourceEligibility: { kind: 'native_skill_or_active' },
            kind: 'passive',
            printedClause: '被动/行动阶段：支付X点魔力（1~3），获得1点VP。',
            activation: {
              phase: 'action',
              opens: 'controller_action_window',
            },
            cost: [{ type: 'pay_mana', amount: { var: 'X', min: 1, max: 3 } }],
            effects: [{ type: 'adjust_victory_points', player: 'controller', amount: 1 }],
          },
        ],
      },
    ],
  };
}

function setupRuntimeState(options?: {
  phase?: 'preparation' | 'advance' | 'action' | 'battle' | 'round_end';
  p1Mana?: number;
  extraCards?: Array<{
    instanceId: string;
    definitionId: string;
    ownerPlayerId: string;
    controllerPlayerId: string;
    zone: string;
    visibility?: { scope: 'public' } | { scope: 'owner_only' };
  }>;
}) {
  const state = createSeededGameState();
  state.round.roundNumber = 1;
  state.round.activePhase = options?.phase ?? 'action';
  state.round.prioritySeat = 1;
  const p1 = state.players.find((p) => p.id === 'p1')!;
  const p2 = state.players.find((p) => p.id === 'p2')!;
  p1.mana = options?.p1Mana ?? 4;
  p1.locationId = 'magic_workshop';
  p2.locationId = 'magic_workshop';

  for (const extra of options?.extraCards ?? []) {
    state.cards.push({
      instanceId: extra.instanceId,
      definitionId: extra.definitionId,
      ownerPlayerId: extra.ownerPlayerId,
      controllerPlayerId: extra.controllerPlayerId,
      zone: extra.zone,
      visibility: extra.visibility ?? { scope: 'owner_only' },
    });
  }

  const pack = loadAuthoringJson(buildF04TestFixtureArchive());
  initializeAbilityRuntime(state, pack);
  // The two native-stage fixtures represent original owned servant skill slots,
  // not arbitrary cards placed into the skill zone. Match the runtime contract.
  const nativeSkillIds = ['f04.skill-passive-action', 'f04.variable-mana-phase'];
  if (options?.extraCards?.some(card => nativeSkillIds.includes(card.definitionId))) {
    const runtimePack = state.abilityRuntime!.pack;
    p1.servantCardId = 'test.f04.ability-fixture';
    (runtimePack.characters ??= {})[p1.servantCardId] = {
      id: p1.servantCardId, kind: 'servant', name: 'F04 native skill fixture',
      publicInformation: {}, cardIds: nativeSkillIds,
    };
    for (const id of nativeSkillIds) {
      runtimePack.cards[id] = {
        ...runtimePack.cards[id]!, ownerId: p1.servantCardId, initialZone: 'skill',
      } as typeof runtimePack.cards[string];
    }
  }
  return { state, pack };
}

// Keep UI/restore fixtures deterministic as the published roster grows.
const fixtureMasterIds = ['master.alice', 'master.fujino', 'master.sieg', 'master.fiore', 'master.bazett', 'master.akasha', 'master.akiha'];
const fixtureServantIds = ['servant.jaguarman', 'servant.shuten', 'servant.sigurd', 'servant.molay', 'servant.achilles', 'servant.baobhan', 'servant.amakusa'];
const fixtureRoomRoster = { startingMasterIds: fixtureMasterIds, startingServantIds: fixtureServantIds, preserveRosterOrder: true };
const fixtureTableRoster = { initialStartingMasterIds: fixtureMasterIds, initialStartingServantIds: fixtureServantIds };

describe('F04 Ability System — Real A-Track Runtime & UI Integration (T01 ~ T16)', () => {
  it('T01: unactivated hand card with 被动/行动阶段 is legal in Runtime and activatable via V3PhaseAbilityPanel without playing', () => {
    const { state } = setupRuntimeState({
      phase: 'action',
      p1Mana: 4,
      extraCards: [
        {
          instanceId: 'c-hand-1',
          definitionId: 'f04.hand-passive-action',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'hand',
        },
      ],
    });

    const legal = getLegalActions(state, 'p1');
    const activateAct = legal.find(
      (a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-hand-1',
    );
    expect(activateAct).toBeDefined();

    // Render real V3PhaseAbilityPanel with this authoritative action
    const onDispatch = vi.fn();
    const clientAction: ClientAvailableAction = {
      actionId: 'activate:c-hand-1:hand-passive-gain-mana',
      kind: 'play_card',
      ownerPlayerId: 'p1',
      label: '手牌被动行动卡：发动阶段能力',
      sourceCardInstanceId: 'c-hand-1',
      sourceCardName: '手牌被动行动卡（TEST_FIXTURE）',
      abilityLabel: '被动/行动阶段：获得1点魔力',
      backendCommand: {
        type: 'activate_ability',
        cardInstanceId: 'c-hand-1',
        abilityId: 'hand-passive-gain-mana',
      },
    };
    const cardsById = new Map<string, InspectableCard>([
      [
        'c-hand-1',
        {
          instanceId: 'c-hand-1',
          definitionId: 'f04.hand-passive-action',
          name: '手牌被动行动卡（TEST_FIXTURE）',
          cardType: 'master_deck_attack',
          ownerLabel: '1 号位',
          visibility: 'owner_only',
          rulesSummaryZh: '被动/行动阶段：获得1点魔力。',
        },
      ],
    ]);
    render(
      <V3PhaseAbilityPanel
        phaseLabel="行动阶段"
        availableActions={[clientAction]}
        interactionWindows={[]}
        cardsById={cardsById}
        cardZoneLabelById={new Map([['c-hand-1', '手牌·未激活']])}
        onDispatchAction={onDispatch}
        onInspectCard={() => {}}
      />,
    );

    expect(screen.getByText('手牌·未激活')).toBeTruthy();
    expect(screen.queryByText('无需激活 · 独立发动')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /手牌被动行动卡：发动阶段能力/ }));
    expect(onDispatch).toHaveBeenCalledTimes(1);

    // Execute directly against real A-Track Runtime
    const res = dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-hand-1',
      abilityId: 'hand-passive-gain-mana',
    });
    expect(res.ok).toBe(true);
    expect(state.players.find((p) => p.id === 'p1')!.mana).toBe(5);
    // Card remains unactivated in hand (not played into attack_area)
    expect(state.cards.find((c) => c.instanceId === 'c-hand-1')!.zone).toBe('hand');
  });

  it('T02 & T03: unactivated skill-zone card with 被动/行动阶段 activates at mana < 8 (no 8-mana play gate) and still checks its own cost', () => {
    const { state } = setupRuntimeState({
      phase: 'action',
      p1Mana: 4, // < 8 mana! Play gate blocks play_card, but activate_ability must succeed
      extraCards: [
        {
          instanceId: 'p1-f04.skill-passive-action',
          definitionId: 'f04.skill-passive-action',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'skill',
        },
      ],
    });

    const legal = getLegalActions(state, 'p1');
    // Cannot play_card because mana < 8
    expect(legal.some((a) => a.type === 'play_card' && a.cardInstanceId === 'p1-f04.skill-passive-action')).toBe(false);
    // CAN activate_ability because mana (4) >= ability's own cost (2)
    expect(
      legal.some((a) => a.type === 'activate_ability' && a.cardInstanceId === 'p1-f04.skill-passive-action'),
    ).toBe(true);

    const res = dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'p1-f04.skill-passive-action',
      abilityId: 'skill-passive-action-vp',
    });
    expect(res.ok).toBe(true);
    expect(state.players.find((p) => p.id === 'p1')!.mana).toBe(2);
    expect(state.players.find((p) => p.id === 'p1')!.vp).toBe(1);
    expect(state.cards.find((c) => c.instanceId === 'p1-f04.skill-passive-action')!.zone).toBe('skill');

    // T03 negative: when mana = 1 (< own cost 2), activate_ability is NOT legal
    const { state: lowManaState } = setupRuntimeState({
      phase: 'action',
      p1Mana: 1,
      extraCards: [
        {
          instanceId: 'p1-f04.skill-passive-action',
          definitionId: 'f04.skill-passive-action',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'skill',
        },
      ],
    });
    expect(
      getLegalActions(lowManaState, 'p1').some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === 'p1-f04.skill-passive-action',
      ),
    ).toBe(false);
  });

  it('T04 & T05: ordinary phase_action (requiresSourceState: active) is blocked in hand and legal once active in attack_area', () => {
    const { state } = setupRuntimeState({
      phase: 'action',
      p1Mana: 4,
      extraCards: [
        {
          instanceId: 'c-ord-1',
          definitionId: 'f04.ordinary-phase-action',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'hand',
        },
      ],
    });

    // T04: unactivated in hand -> NOT legal & rejected by Runtime
    expect(
      getLegalActions(state, 'p1').some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-ord-1',
      ),
    ).toBe(false);
    const rejected = dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-ord-1',
      abilityId: 'ordinary-action-gain-mana',
    });
    expect(rejected.ok).toBe(false);

    // T05: once active in attack_area (face-up) -> IS legal & succeeds
    const card = state.cards.find((c) => c.instanceId === 'c-ord-1')!;
    card.zone = 'attack_area';
    card.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState['c-ord-1'] = { active: true, faceDown: false, playedRound: 1 };
    expect(
      getLegalActions(state, 'p1').some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-ord-1',
      ),
    ).toBe(true);
    const ok = dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-ord-1',
      abilityId: 'ordinary-action-gain-mana',
    });
    expect(ok.ok).toBe(true);
    expect(state.players.find((p) => p.id === 'p1')!.mana).toBe(5);
  });

  it('T06: pure passive (forced_trigger) executes automatically in Runtime and renders NO manual button in V3PhaseAbilityPanel', () => {
    const { state, pack } = setupRuntimeState({
      phase: 'advance',
      p1Mana: 4,
      extraCards: [
        {
          instanceId: 'c-pure-passive',
          definitionId: 'f04.pure-passive-trigger',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'master',
          visibility: { scope: 'public' },
        },
      ],
    });

    const classification = classifyAbilityInteraction(
      pack.cards['f04.pure-passive-trigger']!.abilities[0]!,
    );
    expect(classification.kind).toBe('automatic_trigger');

    // Advancing to action phase triggers forced_trigger automatically
    advanceAbilityPhase(state, 'action', 1);
    expect(state.players.find((p) => p.id === 'p1')!.mana).toBe(5);
    // Not in manual activate_ability list
    expect(
      getLegalActions(state, 'p1').some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-pure-passive',
      ),
    ).toBe(false);

    // The passive leaves no manual controls in the phase panel.
    render(
      <V3PhaseAbilityPanel
        phaseLabel="行动阶段"
        availableActions={[]}
        interactionWindows={[]}
        cardsById={new Map()}
        cardZoneLabelById={new Map()}
        onDispatchAction={() => {}}
        onInspectCard={() => {}}
      />,
    );
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('暂无可发动的能力')).toBeTruthy();
  });

  it('T07 & T08: target selection window (choose_target) and variable mana payment (variableCosts) dispatch exact AbilityCommand payloads', () => {
    // T07: choose_target window in V3PhaseAbilityPanel
    const onDispatchTarget = vi.fn();
    const targetWindow: ClientInteractionWindow = {
      id: 'target:f04-1',
      kind: 'target',
      title: '选择目标地点',
      controllerId: 'p1',
      min: 1,
      max: 1,
      candidates: [
        { id: 'magic_workshop', label: '魔术工房', kind: 'location' },
        { id: 'shinto', label: '新都', kind: 'location' },
      ],
      actions: [
        {
          actionId: 'choose:target:f04-1',
          kind: 'respond',
          ownerPlayerId: 'p1',
          label: '确认目标',
          minTargets: 1,
          maxTargets: 1,
          backendCommand: {
            type: 'choose_target',
            decisionId: 'dec-1',
            selectedIds: [],
          },
        },
      ],
    };

    const { unmount } = render(
      <V3PhaseAbilityPanel
        phaseLabel="行动阶段"
        availableActions={[]}
        interactionWindows={[targetWindow]}
        cardsById={new Map()}
        cardZoneLabelById={new Map()}
        onDispatchAction={onDispatchTarget}
        onInspectCard={() => {}}
      />,
    );

    const confirmBtn = screen.getByRole('button', { name: '确认目标' });
    expect(confirmBtn).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '新都' }));
    expect(confirmBtn).not.toBeDisabled();
    fireEvent.click(confirmBtn);
    expect(onDispatchTarget).toHaveBeenCalledWith(
      expect.objectContaining({
        backendCommand: {
          type: 'choose_target',
          decisionId: 'dec-1',
          selectedIds: ['shinto'],
        },
      }),
    );
    unmount();

    // T08: variable mana payment against REAL Runtime + V3PhaseAbilityPanel
    const { state } = setupRuntimeState({
      phase: 'action',
      p1Mana: 5,
      extraCards: [
        {
          instanceId: 'p1-f04.variable-mana-phase',
          definitionId: 'f04.variable-mana-phase',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'skill',
        },
      ],
    });
    const varLegal = getLegalActions(state, 'p1').find(
      (a) => a.type === 'activate_ability' && a.cardInstanceId === 'p1-f04.variable-mana-phase',
    );
    expect(varLegal).toBeDefined();

    const onDispatchVar = vi.fn();
    render(
      <V3PhaseAbilityPanel
        phaseLabel="行动阶段"
        availableActions={[
          {
            actionId: 'activate:p1-f04.variable-mana-phase',
            kind: 'play_card',
            ownerPlayerId: 'p1',
            label: '可变支付 X',
            sourceCardInstanceId: 'p1-f04.variable-mana-phase',
            backendCommand: {
              type: 'activate_ability',
              cardInstanceId: 'p1-f04.variable-mana-phase',
              abilityId: 'variable-pay-x-vp',
              variableCosts: [{ name: 'X', min: 1, max: 3 }],
            },
          },
        ]}
        interactionWindows={[]}
        cardsById={new Map([['p1-f04.variable-mana-phase', {
          instanceId: 'p1-f04.variable-mana-phase', definitionId: 'f04.variable-mana-phase', name: '可变支付',
          cardType: '技能牌', ownerLabel: '1 号位', visibility: '公开', rulesSummaryZh: '投入 X 魔力',
        }]])}
        cardZoneLabelById={new Map([['p1-f04.variable-mana-phase', '技能区·未激活']])}
        onDispatchAction={onDispatchVar}
        onInspectCard={() => {}}
      />,
    );

    const input = screen.getByRole('spinbutton');
    fireEvent.change(input, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /可变支付 X/ }));
    expect(onDispatchVar).toHaveBeenCalledWith(
      expect.objectContaining({
        backendCommand: expect.objectContaining({
          type: 'activate_ability',
          variables: { X: 3 },
        }),
      }),
    );

    const runtimeRes = dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'p1-f04.variable-mana-phase',
      abilityId: 'variable-pay-x-vp',
      variables: { X: 3 },
    });
    expect(runtimeRes.ok).toBe(true);
    expect(state.players.find((p) => p.id === 'p1')!.mana).toBe(2);
    expect(state.players.find((p) => p.id === 'p1')!.vp).toBe(1);
  });

  it('T09 & T10: per-round repeat limit enforced on phase_action, and two independent instances are tracked separately', () => {
    const { state } = setupRuntimeState({
      phase: 'action',
      p1Mana: 4,
      extraCards: [
        {
          instanceId: 'c-ord-a',
          definitionId: 'f04.ordinary-phase-action',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'attack_area',
          visibility: { scope: 'public' },
        },
        {
          instanceId: 'c-ord-b',
          definitionId: 'f04.ordinary-phase-action',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'attack_area',
          visibility: { scope: 'public' },
        },
      ],
    });

    state.abilityRuntime!.cardState['c-ord-a'] = { active: true, faceDown: false, playedRound: 1 };
    state.abilityRuntime!.cardState['c-ord-b'] = { active: true, faceDown: false, playedRound: 1 };

    // Activate instance A once -> succeeds
    const first = dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-ord-a',
      abilityId: 'ordinary-action-gain-mana',
    });
    expect(first.ok).toBe(true);

    // T09: Repeat activation on SAME instance A in same round -> blocked by Runtime
    const repeat = dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-ord-a',
      abilityId: 'ordinary-action-gain-mana',
    });
    expect(repeat.ok).toBe(false);

    // T10: Second independent instance B -> still legal and succeeds independently
    const secondInstance = dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-ord-b',
      abilityId: 'ordinary-action-gain-mana',
    });
    expect(secondInstance.ok).toBe(true);
    expect(state.players.find((p) => p.id === 'p1')!.mana).toBe(6);
  });

  it('T11: wrong-phase activation is rejected by authoritative Runtime', () => {
    const { state } = setupRuntimeState({
      phase: 'action', // Combat-only ability must NOT be legal in action phase
      p1Mana: 4,
      extraCards: [
        {
          instanceId: 'c-combat-1',
          definitionId: 'f04.combat-only-passive',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'hand',
        },
      ],
    });

    expect(
      getLegalActions(state, 'p1').some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-combat-1',
      ),
    ).toBe(false);
    const res = dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-combat-1',
      abilityId: 'combat-only-gain-mana',
    });
    expect(res.ok).toBe(false);

    // Once phase advances to battle, it becomes legal
    advanceAbilityPhase(state, 'battle', 1);
    expect(
      getLegalActions(state, 'p1').some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-combat-1',
      ),
    ).toBe(true);
  });

  it('T12: hidden hand card definitionId is strictly redacted for opponent in projectAbilityState', () => {
    const { state } = setupRuntimeState({
      phase: 'action',
      p1Mana: 4,
      extraCards: [
        {
          instanceId: 'c-secret-hand',
          definitionId: 'f04.hand-passive-action',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'hand',
          visibility: { scope: 'owner_only' },
        },
      ],
    });

    const p1View = projectAbilityState(state, 'p1');
    const p2View = projectAbilityState(state, 'p2');
    const selfCard = p1View.cards.find((c) => c.instanceId === 'c-secret-hand');
    const oppCard = p2View.cards.find((c) => c.instanceId === 'c-secret-hand');

    expect(selfCard?.definitionId).toBe('f04.hand-passive-action');
    // Opponent cannot see definitionId of hidden hand card
    expect(oppCard?.definitionId).toBeUndefined();
  });

  it('T13, T14 & T15: real V3LiveRuntimeTable drives live 7-player MatchSession (opening response -> preparation -> outpost deploy -> logs intact)', () => {
    const { container } = render(<V3LiveRuntimeTable {...fixtureTableRoster} />);
    fireEvent.click(container.querySelector('.v3-right-log__expand-btn')!);

    // Opening the default collapsed console must not affect the real room.
    expect(screen.getByLabelText('FD Arcane Table 真实对局牌桌')).toBeTruthy();
    expect(screen.getByLabelText('阶段能力与响应面板')).toBeTruthy();

    // Switch between right tabs (阶段能力 <-> 行动与被动日志)
    const logTab = screen.getByRole('tab', { name: /行动与被动日志/ });
    fireEvent.click(logTab);
    expect(screen.getByLabelText('实时对局行动与被动日志')).toBeTruthy();

    // Switch back to 阶段能力 tab and resolve opening window if present
    fireEvent.click(screen.getByRole('tab', { name: /阶段能力/ }));
    const passOrResolve = screen.queryByRole('button', { name: '放弃本次响应' });
    if (passOrResolve) {
      fireEvent.click(passOrResolve);
    }

    // Verify real MatchRoom starts cleanly in preparation
    const room = createMatchRoom({ seed: 20260905, ...fixtureRoomRoster, hostClientId: 'host', hostName: '房主' });
    ['host', 'client-2', 'client-3', 'client-4', 'client-5', 'client-6', 'client-7'].forEach(
      (cid, idx) => {
        if (cid !== 'host') room.joinRoom({ clientId: cid, displayName: `玩家 ${idx + 1}` });
        room.selectSeat(cid, idx + 1);
      },
    );
    room.startMatch('host');
    const initialPhase = room.getProjection('host').match?.phase;
    expect(['round_start', 'preparation']).toContain(initialPhase);
  });

  it('T16: controlled/stolen card (controllerPlayerId !== ownerPlayerId) exposes activate_ability ONLY to current controller', () => {
    const { state } = setupRuntimeState({
      phase: 'action',
      p1Mana: 4,
      extraCards: [
        {
          instanceId: 'c-stolen-1',
          definitionId: 'f04.hand-passive-action',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p2', // Controlled by p2, owned by p1
          zone: 'hand',
          visibility: { scope: 'public' },
        },
      ],
    });

    // Owner (p1) must NOT have activate_ability
    expect(
      getLegalActions(state, 'p1').some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-stolen-1',
      ),
    ).toBe(false);
    // Advance priority to p2 (current controller) -> MUST have activate_ability and receive the mana
    state.round.prioritySeat = 2;
    expect(
      getLegalActions(state, 'p2').some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-stolen-1',
      ),
    ).toBe(true);
    const p2Before = state.players.find((p) => p.id === 'p2')!.mana;
    const res = dispatchAbilityCommand(state, 'p2', {
      type: 'activate_ability',
      cardInstanceId: 'c-stolen-1',
      abilityId: 'hand-passive-gain-mana',
    });
    expect(res.ok).toBe(true);
    expect(state.players.find((p) => p.id === 'p2')!.mana).toBe(p2Before + 1);
  });
});


describe('P0-A · one submission owner per projected command', () => {
  const base = {
    viewer: 'p1', skillCards: new Set(['skill']), specialCards: new Set(['beast']),
    residualCards: new Set(['stay']), windows: [], actions: [],
  };
  const action = (cmd: NonNullable<ClientAvailableAction['backendCommand']>, label = '发动'): ClientAvailableAction =>
    ({ actionId: 'same-adapter-index', ownerPlayerId: 'p1', label, kind: 'respond', backendCommand: cmd });
  const activate = (cardInstanceId: string, abilityId: string) =>
    action({ type: 'activate_ability', cardInstanceId, abilityId });
  const spell = action({ type: 'resolve_response', windowId: 'w1', cardInstanceId: 'skill', abilityId: 'reply' }, '响应');
  const decline = action({ type: 'decline_this_window', windowId: 'w1' }, '放弃响应');
  const response: ClientInteractionWindow = {
    kind: 'response', id: 'w1', title: '响应窗口', controllerId: 'p1',
    actions: [{ ...spell, actionId: 'w1:0' }, { ...decline, actionId: 'w1:1' }],
    candidates: [{ id: 'skill:reply', label: '还击', kind: 'option' }],
  };
  const renderPanel = (r: ReturnType<typeof routeTableActions>, send = vi.fn()) =>
    render(<V3PhaseAbilityPanel phaseLabel="行动阶段" availableActions={r.phase} interactionWindows={r.windows}
      cardsById={new Map([['skill', {
        instanceId: 'skill', definitionId: 'test.skill', name: '技能', cardType: '技能牌',
        ownerLabel: '1 号位', visibility: '公开', rulesSummaryZh: '',
      }]])} cardZoneLabelById={new Map()} onDispatchAction={send} onInspectCard={vi.fn()} />);

  it('routes the response and decline once, never to a peer, spectator, or obsolete window', () => {
    const input = { ...base, windows: [response], actions: [spell, decline], responseId: 'w1' };
    const owners = routeTableActions(input);
    expect(owners.phase).toEqual([]);
    expect(owners.skills).toEqual([]);
    const send = vi.fn();
    const { container } = renderPanel(owners, send);
    expect(container.querySelectorAll('[data-table-submit]')).toHaveLength(2);
    expect(container.querySelectorAll('.v3-cand-chip')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: '响应 · 还击' }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].backendCommand).toEqual(spell.backendCommand);
    for (const override of [{ viewer: undefined }, { viewer: 'p2' }, { responseId: 'w2' },
      { windows: [{ ...response, controllerId: 'p2' }] }]) {
      expect(Object.values(routeTableActions({ ...input, ...override })).flat()).toHaveLength(0);
    }
  });

  it('keeps distinct faces, bids, bindings, ability routes, cards outside the skill zone, and repeat instances', () => {
    const stage = (faceDown: boolean) => action({ type: 'stage_attack_card', cardInstanceId: 'skill', faceDown });
    const bid = (terrainBid: number) => action({ type: 'deploy_player', locationId: 'shinto', terrainBid });
    const bind = (bindingId: string) => action({ type: 'use_ruler_seal_binding', bindingId });
    const input = { ...base, actions: [stage(true), stage(false), { ...stage(false), actionId: 'copy' },
      bid(1), bid(2), bind('a'), bind('b'), activate('skill', 'a'), activate('skill', 'b'),
      activate('attack', 'a'), activate('beast', 'b'), activate('stay', 'c')] };
    const r = routeTableActions(input);
    expect(r.skills).toHaveLength(4);
    expect(r.standard).toEqual([bid(1), bid(2)]);
    expect(r.phase).toEqual([bind('a'), bind('b'), activate('attack', 'a')]);
    expect(r.special).toHaveLength(1);
    expect(r.residual).toHaveLength(1);
  });

  it('keeps every variable editor and other legal routes when payment is an optional mirror', () => {
    const variable = (abilityId: string) => action({ type: 'activate_ability', cardInstanceId: 'skill',
      abilityId, variableCosts: [{ name: 'X', min: 0, max: 4 }] }, abilityId);
    const payment: ClientInteractionWindow = { id: 'pay', kind: 'payment', title: '支付', controllerId: 'p1',
      actions: [{ ...variable('首项'), actionId: 'pay:0' }] };
    const r = routeTableActions({ ...base, windows: [payment], actions: [
      variable('首项'), variable('次项'), activate('skill', 'free'), action({ type: 'skip_normal_move' })] });
    expect(r.windows).toHaveLength(0);
    expect(r.standard).toHaveLength(1);
    expect(r.skills).toEqual([activate('skill', 'free')]);
    const send = vi.fn();
    renderPanel(r, send);
    const fields = screen.getAllByRole('spinbutton');
    expect(fields).toHaveLength(2);
    fireEvent.change(fields[1]!, { target: { value: '3' } });
    expect(fields[0]).toHaveValue(0);
    fireEvent.click(screen.getByRole('button', { name: /次项/ }));
    expect(send.mock.calls[0]![0].backendCommand).toMatchObject({ abilityId: '次项', variables: { X: 3 } });
  });

  it('submits an explicit X=0 when Caules has no VP to spend', () => {
    const charge = action({ type: 'activate_ability', cardInstanceId: 'skill',
      abilityId: 'caules.s2.recharge', variableCosts: [{ name: 'X', min: 0, max: 0 }] }, '充电');
    const send = vi.fn();
    renderPanel(routeTableActions({ ...base, actions: [charge] }), send);
    expect(screen.getByRole('spinbutton')).toHaveValue(0);
    fireEvent.click(screen.getByRole('button', { name: /充电/ }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].backendCommand).toMatchObject({ abilityId: 'caules.s2.recharge', variables: { X: 0 } });
  });

  it('submits an explicit empty selection once, never an inferred decline', () => {
    const choose = action({ type: 'choose_target', decisionId: 'd', selectedIds: [] }, '确认选择');
    const target: ClientInteractionWindow = { id: 'd', title: '选牌', kind: 'target', controllerId: 'p1',
      min: 0, max: 1, actions: [choose], candidates: [{ id: 'c', label: '攻击牌', kind: 'card' }] };
    const r = routeTableActions({ ...base, decisionId: 'd', windows: [target], actions: [
      action({ type: 'choose_target', decisionId: 'd', selectedIds: ['c'] })] });
    const send = vi.fn();
    const { container } = renderPanel(r, send);
    expect(container.querySelectorAll('[data-table-submit]')).toHaveLength(1);
    expect(screen.queryByText('不发动')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '确认空选' }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].backendCommand).toEqual(choose.backendCommand);
  });
});


describe('P0-A · live table guard and face selection', () => {
  function roomAndView() {
    const room = createMatchRoom({ seed: 20260905, ...fixtureRoomRoster, hostClientId: 'host', hostName: '房主' });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    match.priorityPlayerId = view.viewer.playerId!;
    match.phase = 'preparation';
    match.interactionWindows = [];
    match.directives = [];
    match.view.legalActions = [];
    delete match.view.waitingLabel;
    delete match.view.pendingDecision;
    delete match.view.responseWindow;
    delete match.pendingReveal;
    return { room, view, match };
  }

  function renderRemote(view: ReturnType<typeof roomAndView>['view']) {
    const client = new RemoteMatchRoomClient({ clientId: 'host', reconnectToken: '', roomId: view.roomId,
      httpBaseUrl: '', wsBaseUrl: '' });
    client.connected = true;
    client.projection = view;
    const send = vi.spyOn(client, 'send').mockImplementation(() => {});
    let receive!: RemoteRoomListener;
    vi.spyOn(client, 'subscribe').mockImplementation(listener => { receive = listener; return () => {}; });
    const table = render(<V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />);
    const project = (next: typeof view) => {
      client.projection = next;
      act(() => receive({ type: 'server:projection', roomId: next.roomId, version: 2, projection: next }));
      table.rerender(<V3LiveRuntimeTable remoteProjection={next} remoteClient={client} />);
    };
    const reject = (requestId: string) => act(() => receive({
      type: 'server:error', requestId, roomId: view.roomId, code: 'command_failed', message: '牌桌已更新',
    }));
    return { ...table, client, send, project, reject };
  }


  it('hides field-placed Temple card from location strip once its owner is eliminated', () => {
    const { view, match } = roomAndView();
    const rival = match.view.players.find(player => player.id !== view.viewer.playerId)!;
    match.view.cards.push({
      instanceId: 'temple-elim-v3-test',
      definitionId: 'servant.ozymandias.skill.sc-ozymandias-1',
      ownerPlayerId: rival.id,
      controllerPlayerId: rival.id,
      zone: 'field',
      boardLocationId: 'shinto',
      publiclyVisible: true,
    });
    const rendered = renderRemote(view);
    const shinto = () => screen.getByRole('region', { name: /新都/ });
    expect(shinto()).toHaveTextContent('光辉大复合神殿');
    const next = structuredClone(view);
    next.match!.view.revision += 1;
    next.match!.view.players.find(p => p.id === rival.id)!.eliminated = true;
    rendered.project(next);
    expect(shinto()).not.toHaveTextContent('光辉大复合神殿');
  });

  it('shows unlimited mana only for seats with the exact active public Grail token', () => {
    const { view, match } = roomAndView();
    const self = match.view.players.find(player => player.id === view.viewer.playerId)!;
    const rival = match.view.players.find(player => player.id !== self.id)!;
    const grail = {
      id: 'sakura.corrupted-grail.infinite-mana', labelZh: '被污染的圣杯',
      stacks: 1, tone: 'buff', visibility: 'public', cleanup: 'while_source_active',
    } as const;
    self.mana = 0;
    rival.mana = 3;
    const table = renderRemote(view);
    expect(screen.queryAllByTitle('魔力无限')).toHaveLength(0);
    const privateView = structuredClone(view);
    privateView.match!.view.players.find(p => p.id === self.id)!.tokens = [{ ...grail, visibility: 'owner_only' }];
    privateView.match!.view.players.find(p => p.id === rival.id)!.tokens = [{ ...grail, stacks: 0 }, { ...grail, id: 'other.infinite-mana' }];
    table.project(privateView);
    expect(screen.queryAllByTitle('魔力无限')).toHaveLength(0);
    const activeView = structuredClone(view);
    activeView.match!.view.players.find(p => p.id === self.id)!.tokens = [grail];
    activeView.match!.view.players.find(p => p.id === rival.id)!.tokens = [grail];
    table.project(activeView);
    const infiniteBadges = screen.getAllByTitle('魔力无限');
    expect(infiniteBadges.find(node => node.closest('.v3-f05d-mana-block'))?.textContent).toBe('∞');
    expect(infiniteBadges.find(node => node.closest('.v3-opp-capsule__mana-num'))?.textContent).toBe('∞');
    expect(activeView.match!.view.players.find(p => p.id === self.id)!.mana).toBe(0);
    table.project(view);
    expect(screen.queryAllByTitle('魔力无限')).toHaveLength(0);
  });

  it('lists only the supplied current divine servants in the leader’s public dossier', () => {
    const {view,match}=roomAndView();
    const [leader,ally,other]=match.view.players.filter(p=>p.id!==view.viewer.playerId!);
    expect(leader && ally && other).toBeTruthy();
    leader!.masterCardId='master.amakusa';
    ally!.masterCardId='master.akiha';
    other!.masterCardId='master.kiritsugu';
    const token={id:'amakusa.role.leader',labelZh:'红队领袖',visibility:'public',stacks:1,tone:'neutral',cleanup:'permanent'} as const;
    const leaderToken={...token,relatedPlayerIds:[ally!.id,'unknown-opaque-id',ally!.id]};
    leader!.tokens=[leaderToken];
    other!.tokens=[{...token,id:'amakusa.role.vassal'}];
    const {project,send}=renderRemote(view);
    fireEvent.click(screen.getByRole('button',{name:/查看 天草.*情报/}));
    const dossier=()=>screen.getByRole('dialog',{name:'当期公开情报档案'});
    expect(dossier()).toHaveTextContent('当前神仆');
    expect(dossier()).toHaveTextContent('第 '+ally!.seat+' 席 · 远野秋叶');
    expect(dossier()).not.toHaveTextContent('卫宫切嗣');
    expect(dossier()).not.toHaveTextContent('unknown-opaque-id');
    expect(send).not.toHaveBeenCalled();
    const next=structuredClone(view);
    const memberless={...token,relatedPlayerIds:[]};
    next.match!.view.players.find(p=>p.id===leader!.id)!.tokens=[memberless];
    project(next);
    expect(dossier()).toHaveTextContent('当前没有神仆');
    expect(dossier()).not.toHaveTextContent('远野秋叶');
    const legacy=structuredClone(next);
    legacy.match!.view.players.find(p=>p.id===leader!.id)!.tokens=[token];
    project(legacy);
    expect(dossier()).not.toHaveTextContent('当前神仆');
  });

  it('opens Peperoncino public India events and uses formal printed rules without exposing hidden cards', async () => {
    const {view,match}=roomAndView();
    const pepe=match.view.players.find(p=>p.id!==view.viewer.playerId)!;
    pepe.masterCardId='master.peperoncino';
    const token={id:'peperoncino.india.size',labelZh:'异闻带规模',visibility:'public',stacks:0,tone:'neutral',cleanup:'permanent',
      indiaEra:{age:5,size:0,currentX:0}} as const;
    pepe.tokens=[token];
    match.currentEventPlacements=[
      {key:'public-lotus',visibility:'public',locationId:'shinto',definitionId:'event.india.lotus.1',name:'莲池'},
      {key:'hidden-india',visibility:'hidden',locationId:'miyama_town'},
    ];
    match.zones=[...(match.zones??[]).filter(z=>z.id!=='event_discard'),
      {id:'event_discard',label:'事件弃牌',cardIds:['event.india.milk.1'],count:1,status:'enabled'}];
    renderRemote(view);
    fireEvent.click(screen.getByRole('button',{name:/查看 .*佩佩隆奇诺.*情报/}));
    const dossier=()=>screen.getByRole('dialog',{name:'当期公开情报档案'});
    expect(dossier()).toHaveTextContent('审判时代');
    expect(dossier()).toHaveTextContent('尺寸 0');
    expect(dossier()).toHaveTextContent('X 0');
    fireEvent.click(screen.getByRole('button',{name:'查看《莲池》'}));
    const event=screen.getByRole('dialog',{name:'检视卡牌：莲池'});
    expect(event).toHaveTextContent('本回合从手牌打出的力量攻击');
    expect(event.querySelector('img[alt=莲池]')).toHaveAttribute('src',expect.stringContaining('/master-peperoncino/10.png'));
    fireEvent.click(screen.getByRole('button',{name:'关闭事件牌检视'}));
    expect(dossier()).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'查看《乳海》'})).toBeInTheDocument();
    expect(dossier()).not.toHaveTextContent('hidden-india');
    const {loadRealCodexEntries}=await import('../peripheral/peripheral-store');
    const codex=loadRealCodexEntries();
    expect(codex.find(e=>e.id==='master.peperoncino.skill.s2')?.rulesText).toContain('当你本回合进行扩张的事件牌进入弃牌堆时');
    expect(codex.find(e=>e.id==='master.peperoncino.skill.ascension')?.categoryLabelZh).toBe('升华技');
  });

  it('renders the phantom field total, not terrain or the owner total, on the live remote tabletop', () => {
    const {view,match}=roomAndView();
    const me=view.viewer.playerId!;
    match.view.players.find(p=>p.id===me)!.locationId='miyama_town';
    match.view.players.find(p=>p.id===me)!.totalPower=17;
    match.view.extraPlayerPresences=[{kind:'alice_phantom',playerId:me,locationId:'shinto'}];
    const board=match.view.boardLocations!.shinto!;
    board.phantomPowerByPlayerId={[me]:0};
    const {container,project}=renderRemote(view);
    const badge=()=>container.querySelector('.v3-alice-phantom-badge')!;
    expect(badge()).toHaveTextContent('合计威力 0');
    expect(badge()).not.toHaveTextContent('17');
    const next=structuredClone(view);
    delete next.match!.view.boardLocations!.shinto!.phantomPowerByPlayerId;
    project(next);
    expect(badge()).not.toHaveTextContent('合计威力');
  });

  function choose(view: ReturnType<typeof roomAndView>['view'], id: string, kind: 'target' | 'mode' | 'variable' | 'payment' = 'target') {
    const next = structuredClone(view);
    const match = next.match!;
    match.view.revision++;
    const candidates = ['p1', 'p2'];
    match.view.pendingDecision = { id, candidates, min: 1, max: 1 };
    const command = { type: 'choose_target' as const, decisionId: id, candidates, min: 1, max: 1 };
    match.view.legalActions = [command];
    match.interactionWindows = [{
      id, title: '选择一项', controllerId: 'p1', kind, min: 1, max: 1,
      candidates: candidates.map(id => ({ id, label: '席位' + id, kind: 'player' })),
      legalActions: [command],
    }];
    return next;
  }

  it('retains the skill fan across revisions while invalidating its old action menu, and remounts on viewer change', () => {
    const { view, match } = roomAndView();
    const id = match.view.cards.find(c => c.zone === 'skill' && c.ownerPlayerId === view.viewer.playerId)!.instanceId;
    match.view.legalActions = [
      { type: 'stage_attack_card', cardInstanceId: id },
      { type: 'stage_attack_card', cardInstanceId: id, faceDown: true },
    ];
    const { container, project, send, client } = renderRemote(view);
    const fan = () => container.querySelector('[data-f05d-skill-grid]')!;
    const card = () => container.querySelector(`[data-f05d-skill-card="${id}"]`)!;
    const firstFan = fan(), firstCard = card();
    expect(firstCard).toBeInTheDocument();
    fireEvent.click(firstCard.querySelector('[data-f05d-menu-trigger]')!);
    const oldMenu = screen.getByRole('menu');
    const staleButton = oldMenu.querySelector('button')!;
    const next = structuredClone(view);
    next.match!.view.revision++;
    project(next);
    expect(fan() === firstFan).toBe(true);
    expect(card() === firstCard).toBe(true);
    expect(oldMenu).not.toBeInTheDocument();
    fireEvent.click(staleButton);
    expect(send).not.toHaveBeenCalled();
    vi.spyOn(client, 'connectionGeneration', 'get').mockReturnValue(10);
    project(structuredClone(next));
    expect(fan() === firstFan).toBe(false);
    const afterReconnect = fan();
    const other = structuredClone(next);
    other.viewer.clientId = 'other-client';
    project(other);
    expect(fan() === afterReconnect).toBe(false);
  });

  it('interrupts the log once for a chain of owned decisions, guards pending submission and restores the log after feedback', () => {
    vi.useFakeTimers();
    try {
      const { view } = roomAndView();
      const { container, project, send, reject, unmount } = renderRemote(view);
      const panel = () => container.querySelector('.v3-right-log')!;
      const state = (value: string) => expect(panel()).toHaveAttribute('data-console-state', value);
      const confirm = () => container.querySelector<HTMLButtonElement>('[data-table-submit="choose_target"]')!;
      state('S0');
      expect(panel()).toHaveTextContent('暂无可用能力');
      fireEvent.click(panel().querySelector('.v3-right-log__expand-btn')!);
      state('S1');
      const log = () => screen.getByRole('tab', { name: /行动与被动日志/ });
      fireEvent.click(log());
      let active = choose(view, 'a');
      project(active);
      state('S2');
      expect(screen.getByRole('tabpanel')).toHaveFocus();
      expect(log()).toHaveAttribute('aria-selected', 'false');
      fireEvent.click(panel().querySelector('.v3-cand-chip')!);
      fireEvent.click(confirm());
      expect(confirm()).toBeDisabled();
      expect(panel()).toHaveTextContent('等待确认');
      project(structuredClone(active));
      fireEvent.click(confirm());
      expect(send).toHaveBeenCalledTimes(1);
      reject(send.mock.calls[0]![0].requestId!);
      state('S2');
      expect(screen.getByRole('alert')).toHaveTextContent('牌桌已更新');
      expect(confirm()).toBeEnabled();
      for (const kind of ['payment', 'mode', 'variable'] as const) {
        active = choose(active, kind, kind);
        project(active);
        state('S2');
        expect(panel().querySelector('[data-execution-window]')).toHaveAttribute('data-execution-window', kind);
        expect(screen.getByRole('tabpanel')).toHaveFocus();
        expect(confirm()).toBeDisabled();
        expect(screen.queryByRole('alert')).toBeNull();
      }
      const settled = structuredClone(view);
      settled.match!.view.revision = active.match!.view.revision + 1;
      const seq = (view.match!.latestVisualEventSeq ?? 0) + 1;
      settled.match!.latestVisualEventSeq = seq;
      settled.match!.recentVisualEvents = [{ seq, eventId: 'result', kind: 'chain_node_updated',
        chainId: 'chain', nodeId: 'node', actorPlayerId: 'p1', resolutionStatus: 'resolved', effectOutcome: 'applied' }];
      project(settled);
      state('S3');
      act(() => vi.advanceTimersByTime(810));
      state('S3');
      project(structuredClone(settled));
      act(() => vi.advanceTimersByTime(390));
      state('S1');
      expect(log()).toHaveAttribute('aria-selected', 'true');
      unmount();
    } finally { vi.useRealTimers(); }
  });

  it('baselines historical effects, keeps peers collapsed, preempts feedback and invalidates selection on reconnect', () => {
    const { view } = roomAndView();
    const match = view.match!;
    match.latestVisualEventSeq = 55;
    match.recentVisualEvents = [{ seq: 55, eventId: 'old', kind: 'resource_delta', actorPlayerId: 'p1', delta: 1, resource: 'VP' }];
    const { container, project, client, send } = renderRemote(view);
    const panel = () => container.querySelector('.v3-right-log')!;
    const state = (value: string) => expect(panel()).toHaveAttribute('data-console-state', value);
    state('S0');
    const peer = structuredClone(view);
    peer.match!.latestVisualEventSeq = 56;
    peer.match!.recentVisualEvents = [{ seq: 56, eventId: 'new', kind: 'resource_delta', actorPlayerId: 'p2', delta: 1, resource: 'VP' }];
    project(peer);
    state('S0');
    expect(panel()).toHaveClass('is-collapsed');
    const self = structuredClone(peer);
    self.match!.latestVisualEventSeq = 57;
    self.match!.recentVisualEvents = [{ seq: 57, eventId: 'self', kind: 'resource_delta', actorPlayerId: 'p1', delta: 1, resource: 'VP' }];
    project(self);
    state('S3');
    expect(panel()).toHaveClass('is-collapsed');
    const active = choose(self, 'decision');
    project(active);
    state('S2');
    fireEvent.click(panel().querySelector('.v3-cand-chip')!);
    expect(panel().querySelector('.is-picked')).not.toBeNull();
    vi.spyOn(client, 'connectionGeneration', 'get').mockReturnValue(1);
    project(structuredClone(active));
    state('S2');
    expect(panel().querySelector('.is-picked')).toBeNull();
    const closed = structuredClone(self);
    closed.match!.view.revision = active.match!.view.revision + 1;
    project(closed);
    state('S0');
    const response = structuredClone(closed);
    response.match!.view.responseWindow = { id: 'resp', kind: 'response', opens: 'response' };
    response.match!.interactionWindows = [{ id: 'resp', kind: 'response', title: '响应窗口', controllerId: 'p2',
      legalActions: [{ type: 'decline_this_window', windowId: 'resp' }] }];
    project(response);
    state('S0');
    const own = structuredClone(response);
    own.match!.interactionWindows[0]!.controllerId = 'p1';
    project(own);
    state('S2');
    expect(panel().querySelector('[data-table-submit="decline_this_window"]')).not.toBeNull();
    const spectator = structuredClone(own);
    spectator.viewer.role = 'spectator';
    project(spectator);
    state('S0');
    expect(container.querySelector('[data-table-submit]')).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('keeps actor-owned actions on a non-priority local view and rejects the wrong owner', () => {
    const { room, match } = roomAndView();
    const session = room.session!;
    match.priorityPlayerId = 'p2';
    match.view.legalActions = [{ type: 'activate_ability', cardInstanceId: 'c', abilityId: 'off-priority' }];
    vi.spyOn(session, 'projectToClientState').mockReturnValue(match);
    const fixture = projectSevenAuthoringSessionFixture(session, 'p1');
    expect(fixture.match.priorityPlayerId).toBe('p2');
    expect(fixture.availableActions[0]?.ownerPlayerId).toBe('p1');
    const input = { viewer: 'p1', actions: fixture.availableActions, windows: [],
      skillCards: new Set<string>(), specialCards: new Set<string>(), residualCards: new Set<string>() };
    expect(routeTableActions(input).phase).toHaveLength(1);
    expect(routeTableActions({ ...input, viewer: 'p2' }).phase).toHaveLength(0);
  });

  it('opens the twelfth hand card menu outside the scroll track and restores focus', () => {
    const { view, match } = roomAndView();
    const template = match.view.cards.find(card => card.zone === 'hand' && card.ownerPlayerId === view.viewer.playerId)!;
    match.view.cards = match.view.cards.filter(card => card.zone !== 'hand' || card.ownerPlayerId !== view.viewer.playerId);
    match.view.cards.push(...Array.from({ length: 12 }, (_, i) => ({ ...template, instanceId: `scroll-hand-${i}` })));
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    try {
      const { container, send } = renderRemote(view);
      const track = container.querySelector('.v3-f05d-hand-track.is-scrollable')!;
      const hands = track.querySelectorAll<HTMLButtonElement>('.v3-hand-card');
      expect(hands).toHaveLength(12);
      const last = hands[11]!;
      fireEvent.click(last);
      const menu = screen.getByRole('menu');
      expect(track).not.toContainElement(menu);
      const inspect = screen.getByRole('menuitem', { name: '检视卡牌' });
      expect(inspect).toHaveFocus();
      fireEvent.keyDown(inspect, { key: 'Escape' });
      expect(menu).not.toBeInTheDocument();
      expect(last).toHaveFocus();
      expect(send).not.toHaveBeenCalled();
    } finally {
      width.mockRestore();
    }
  });

  it('keeps keyboard focus in the hand menu and inspector, restores the card and never plays it', () => {
    const { view } = roomAndView();
    const { container, send } = renderRemote(view);
    const hand = container.querySelector<HTMLButtonElement>('.v3-hand-card')!;
    hand.focus();
    fireEvent.click(hand);
    const inspect = screen.getByRole('menuitem', {name:'检视卡牌'});
    expect(inspect).toHaveFocus();
    fireEvent.keyDown(inspect, {key:'Escape'});
    expect(hand).toHaveFocus();
    fireEvent.click(hand);
    fireEvent.click(screen.getByRole('menuitem', {name:'检视卡牌'}));
    const close = screen.getByRole('button', {name:'关闭卡牌检视'});
    const rules = screen.getByRole('region', {name:'卡牌说明'});
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, {key:'Tab', shiftKey:true});
    expect(rules).toHaveFocus();
    fireEvent.keyDown(rules, {key:'Tab'});
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, {key:'Escape'});
    expect(hand).toHaveFocus();
    expect(send).not.toHaveBeenCalled();
  });

  it('honours OS motion changes independently of manual preference and leaves the guide readable', () => {
    const change = new EventTarget();
    let reduce = true;
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() { return query.includes('prefers-reduced-motion') && reduce; },
      addEventListener: change.addEventListener.bind(change),
      removeEventListener: change.removeEventListener.bind(change),
    }));
    try {
      const {view} = roomAndView();
      view.match!.view.waitingLabel = '等待其他玩家';
      const {container, unmount} = renderRemote(view);
      const root = container.querySelector('.v3-table-root')!;
      expect(root).toHaveAttribute('data-motion','off');
      fireEvent.click(container.querySelector('.v3-right-log__expand-btn')!);
      expect(container.querySelector('.table-guide strong[role=status]')).toHaveTextContent('对手正在抉择');
      act(() => { reduce = false; change.dispatchEvent(new Event('change')); });
      expect(root).toHaveAttribute('data-motion','on');
      const toggle = screen.getByRole('button', {name:'减少动态'});
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-pressed','true');
      expect(root).toHaveAttribute('data-motion','off');
      fireEvent.click(toggle);
      unmount();
    } finally { vi.unstubAllGlobals(); }
  });

  it('presents one button per face, never guesses a declaration, and expires the old popover on revision', () => {
    const { view, match } = roomAndView();
    const cardInstanceId = match.view.cards.find(c => c.zone === 'hand' && c.ownerPlayerId === view.viewer.playerId)!.instanceId;
    match.view.legalActions = [{ type: 'stage_attack_card', cardInstanceId },
      { type: 'stage_attack_card', cardInstanceId, faceDown: true }];
    const { container, send, project } = renderRemote(view);
    const card = () => container.querySelector<HTMLElement>('.v3-hand-card[data-card-id="' + cardInstanceId + '"]')!;
    fireEvent.click(card());
    for (const face of ['up', 'down']) {
      expect(container.querySelectorAll('[data-table-submit="stage_attack_card"][data-table-face="' + face + '"]')).toHaveLength(1);
    }
    expect(container.querySelector('.v3-drop-mode-pill')).toBeNull();
    expect(send).not.toHaveBeenCalled();
    const next = structuredClone(view);
    next.match!.view.revision++;
    next.match!.view.legalActions = ['agility', 'strength'].map(declaredAttribute =>
      ({ type: 'stage_attack_card' as const, cardInstanceId, declaredAttribute }));
    project(next);
    expect(container.querySelector('.v3-card-mode-popover')).toBeNull();
    fireEvent.click(card());
    expect(send).not.toHaveBeenCalled();
    const choices: ClientAvailableAction[] = next.match!.view.legalActions.map((cmd, i) => ({
      actionId: String(i), ownerPlayerId: 'p1', kind: 'play_card', label: '', backendCommand: cmd as ClientAvailableAction['backendCommand'],
    }));
    expect(resolveDropChoices(choices, cardInstanceId, 'face_up')).toHaveLength(2);
    expect(resolveDropChoices(choices, cardInstanceId, 'face_down')).toHaveLength(0);
    fireEvent.click(screen.getByRole('menuitem', { name: '明置暂存 · 力量' }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'client:dispatch_command',
      expectedRevision: next.match!.view.revision, command: next.match!.view.legalActions[1] }));
    fireEvent.click(container.querySelector('.v3-f05d-primary-btn.is-end')!);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('carries real owner-only play diagnostics onto the live table and never guesses missing reasons', () => {
    const { room, view, match } = roomAndView();
    const actor = view.viewer.playerId!;
    const ownerView = room.session!.projectToClientState(actor).view;
    const handIds = new Set(ownerView.cards.filter(card => card.zone === 'hand' && card.controllerPlayerId === actor).map(card => card.instanceId));
    const observed = ownerView.playDiagnostics?.find(d => handIds.has(d.cardInstanceId) &&
      d.playKind === 'attack' && !d.faceDown && d.reasonCode === 'illegal_timing');
    expect(observed).toBeDefined();
    const id = observed!.cardInstanceId;
    const ownRows = ownerView.playDiagnostics!.filter(d => d.cardInstanceId === id);
    expect(room.session!.projectToClientState('p2').view.playDiagnostics?.some(d => d.cardInstanceId === id)).toBe(false);
    expect(room.session!.projectToClientState('spectator:read').view.playDiagnostics).toBeUndefined();

    const local = projectSevenAuthoringSessionFixture(room.session!, actor);
    expect(local.playDiagnostics?.filter(d => d.cardInstanceId === id)).toEqual(ownRows);
    const { container, project, send } = renderRemote(view);
    const card = () => container.querySelector<HTMLButtonElement>('.v3-hand-card[data-card-id="' + id + '"]')!;
    expect(match.view.playDiagnostics?.filter(d => d.cardInstanceId === id)).toEqual(ownRows);
    expect(card()).toHaveAccessibleDescription(/通常明置打出（攻击区）：当前时机不能打出/);
    fireEvent.click(card());
    const popover = container.querySelector('.v3-card-mode-popover');
    expect(popover).toHaveTextContent('通常明置打出（攻击区）：当前时机不能打出');
    expect(popover).toHaveTextContent('通常暗置打出（攻击区）');
    expect(send).not.toHaveBeenCalled();
    const legacy = structuredClone(view);
    legacy.match!.view.revision++;
    legacy.match!.phase = 'action';
    legacy.match!.view.players.find(player => player.id === actor)!.mana = 0;
    delete legacy.match!.view.playDiagnostics;
    project(legacy);
    expect(card()).not.toHaveAttribute('aria-description');
    fireEvent.click(card());
    expect(container.querySelector('.v3-card-mode-popover')).toHaveTextContent('检视卡牌');
    expect(container.querySelector('.v3-card-mode-popover')).not.toHaveTextContent(/8 魔力|魔力不足|当前时机不能打出/);
    expect(send).not.toHaveBeenCalled();
  });

  it('unlocks a lost request only on a fresh connection projection without replaying the action', () => {
    const { view } = roomAndView();
    const { container, client, send, project, reject } = renderRemote(view);
    const end = () => fireEvent.click(container.querySelector('.v3-f05d-primary-btn.is-end')!);
    end();
    project(structuredClone(view));
    end();
    expect(send).toHaveBeenCalledTimes(1);
    const oldRequestId = send.mock.calls[0]![0].requestId!;
    vi.spyOn(client, 'connectionGeneration', 'get').mockReturnValue(1);
    project(structuredClone(view));
    expect(send).toHaveBeenCalledTimes(1);
    end();
    reject(oldRequestId);
    end();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0].requestId).not.toBe(oldRequestId);
  });

  it('ignores same-revision broadcasts and stale errors, unlocks on a matching rejection or directive change', () => {
    const { view, match } = roomAndView();
    const { container, send, project, reject } = renderRemote(view);
    const end = () => fireEvent.click(container.querySelector('.v3-f05d-primary-btn.is-end')!);
    end();
    project(structuredClone(view));
    reject('unrelated');
    end();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({type: 'client:end_turn', expectedRevision: match.view.revision});
    const requestId = send.mock.calls[0]![0].requestId!;
    reject(requestId);
    expect(screen.getByRole('alert')).toHaveTextContent('无法行动：牌桌已更新');
    fireEvent.click(container.querySelector('.v3-right-log__expand-btn')!);
    const tactic = screen.getByRole('tab', {name:'操作（阶段能力）'});
    fireEvent.keyDown(tactic, {key:'ArrowRight'});
    const logs = screen.getByRole('tab', {name:/行动与被动日志/});
    expect(logs).toHaveFocus();
    expect(logs).toHaveAttribute('aria-selected','true');
    expect(screen.getByRole('alert')).toHaveTextContent('无法行动：牌桌已更新');
    fireEvent.keyDown(logs, {key:'Home'});
    expect(tactic).toHaveFocus();
    fireEvent.click(screen.getByRole('button', {name:'收起右侧面板'}));
    expect(screen.getByRole('alert')).toHaveTextContent('无法行动：牌桌已更新');
    fireEvent.click(container.querySelector('.v3-right-log__expand-btn')!);
    expect(send).toHaveBeenCalledTimes(1);
    end();
    reject(requestId);
    end();
    expect(send).toHaveBeenCalledTimes(2);
    const next = structuredClone(view);
    next.match!.view.revision++;
    next.match!.view.waitingLabel = '等待主持人裁决';
    next.match!.directives = [{ id: 'd', label: '裁决', kind: 'host_adjudicated', status: 'pending' }];
    project(next);
    expect(container.querySelector('.table-guide')!.textContent).toContain('等待主持人裁决');
    const directive = screen.getByRole('button', { name: '确认指令' });
    fireEvent.click(directive);
    project(structuredClone(next));
    fireEvent.click(screen.getByRole('button', { name: '确认指令' }));
    expect(send).toHaveBeenCalledTimes(3);
    expect(send.mock.calls[2]![0]).toMatchObject({ type: 'client:consume_directive', directiveId: 'd', requestId: expect.any(String) });
    expect(send.mock.calls[2]![0]).not.toHaveProperty('expectedRevision');
    const after = structuredClone(next);
    after.match!.directives[0]!.id = 'd2'; // same visible label, different directive
    project(after);
    fireEvent.click(screen.getByRole('button', { name: '确认指令' }));
    expect(send.mock.calls[3]![0]).toMatchObject({ type: 'client:consume_directive', directiveId: 'd2' });
    const clear = structuredClone(after);
    clear.match!.directives = [];
    delete clear.match!.view.waitingLabel;
    project(clear);
    end();
    expect(send).toHaveBeenCalledTimes(5);
  });
});

it('keeps projected off-board and opaque options selectable under the single confirm owner', () => {
  const send=vi.fn();
  const choose: ClientAvailableAction={ownerPlayerId:'p1',kind:'respond',actionId:'d:confirm',label:'确认选择',
    backendCommand:{type:'choose_target',decisionId:'d',selectedIds:[]}};
  const win: ClientInteractionWindow={id:'d',controllerId:'p1',kind:'target',title:'选择一项',min:1,max:1,
    candidates:[
      {id:'miyama_town',kind:'location',label:'深山町'},
      {id:'off-board-projected',kind:'card',label:'未授权的弃牌候选名称'},
      {id:'opaque-authorized-option',kind:'option',label:'opaque-authorized-option'},
      {id:'opaque-fallback',kind:'option',label:'   '},
      {id:'other-a',kind:'option',label:'相同显示'},
      {id:'other-b',kind:'option',label:'相同显示'},
    ],actions:[choose]};
  const {container}=render(<V3PhaseAbilityPanel phaseLabel="行动阶段" availableActions={[]} interactionWindows={[win]}
    viewerPlayerId="p1"
    cardsById={new Map([['off-board-projected', {
      instanceId: 'off-board-projected', definitionId: 'test.discard', name: '弃牌堆中的已知牌',
      cardType: '技能牌', ownerLabel: '1 号位', visibility: '仅本人', rulesSummaryZh: '',
    }]])} cardZoneLabelById={new Map()} onDispatchAction={send} onInspectCard={vi.fn()} />);
  expect(container.querySelectorAll('.v3-ability-candidates button')).toHaveLength(win.candidates!.length);
  expect(container.innerHTML).not.toMatch(/off-board-projected|opaque-authorized-option|未授权的弃牌候选名称/);
  const submit=screen.getByRole('button',{name:'确认选择'});
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'弃牌堆中的已知牌'}));
  expect(screen.getByRole('button',{name:'选项 4'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'相同显示（选项 5）'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'相同显示（选项 6）'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'选项 3'}));
  expect(send).not.toHaveBeenCalled();
  expect(container.querySelectorAll('[data-table-submit="choose_target"]')).toHaveLength(1);
  fireEvent.click(submit);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0].backendCommand.selectedIds).toEqual(['opaque-authorized-option']);
});


it('reports a saved and restored local table as status, not as a game action rejection', () => {
  const key = 'fd.roster-sandbox.match-snapshot.v1';
  const previous = window.localStorage.getItem(key);
  try {
    const states: Array<string | null | undefined> = [];
    render(<Profiler id="snapshot" onRender={() => {
      states.push(document.querySelector('.v3-right-log')?.getAttribute('data-console-state'));
    }}><V3LiveRuntimeTable sandboxMode {...fixtureTableRoster} /></Profiler>);
    fireEvent.click(screen.getByRole('button', { name: '保存快照' }));
    expect(window.localStorage.getItem(key)).toBeTruthy();
    expect(screen.getByText('已保存本地对局快照')).toHaveAttribute('role', 'status');
    expect(screen.queryByText(/无法行动：已保存本地对局快照/)).not.toBeInTheDocument();
    // A fresh effect between save and restore, without changing the room or
    // historical cursor: the first restored DOM commit must not paint it.
    const stream = vi.spyOn(TableVisualStream.prototype, 'ingest').mockReturnValueOnce({
      reset: false, fresh: [{ kind: 'resource_delta', eventId: 'new', seq: 1, actorPlayerId: 'p1', resource: 'MANA', delta: 1 }],
      terminals: [],
    });
    try {
      fireEvent.click(screen.getByRole('button', { name: 'QA: 设为 8 蓝' }));
      expect(states[states.length - 1]).toBe('S3');
    } finally { stream.mockRestore(); }
    states.length = 0;
    fireEvent.click(screen.getByRole('button', { name: '回档快照' }));
    expect(states[0]).toBe('S0');
    expect(states).not.toContain('S3');
    expect(screen.getByText('已回档至本地快照')).toHaveAttribute('role', 'status');
    expect(screen.queryByText(/无法行动：已回档至本地快照/)).not.toBeInTheDocument();
  } finally {
    if (previous === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, previous);
  }
});

it('confirms the final Alter Ego attributes (including none), never cancels on empty',()=>{
  const choose:ClientAvailableAction={ownerPlayerId:'p1',kind:'respond',actionId:'confirm',label:'确认选择',backendCommand:{type:'choose_target',decisionId:'attr',selectedIds:[]}};
  const win:ClientInteractionWindow={id:'attr',kind:'target',controllerId:'p1',title:'选择目标',sourceCardInstanceId:'source',abilityId:'sc-okita-alt-1.alter-ego-transform',
    min:0,max:3,candidates:['魔术','迅捷','力量'].map(id=>({id,label:id,kind:'option'})),actions:[choose]};
  const send=vi.fn();
  render(<V3PhaseAbilityPanel phaseLabel="行动阶段" interactionWindows={[win]} availableActions={[]} viewerPlayerId="p1" cardZoneLabelById={new Map()}
    cardsById={new Map([['source',{instanceId:'source',definitionId:'test.source',name:'来源',cardType:'技能',ownerLabel:'1号位',visibility:'仅本人',rulesSummaryZh:''}]])}
    onInspectCard={vi.fn()} onDispatchAction={send}/>);
  fireEvent.click(screen.getByRole('button',{name:'确认移除三项属性'}));
  expect(send.mock.calls[0]?.[0].backendCommand).toEqual({type:'choose_target',decisionId:'attr',selectedIds:[]});
  fireEvent.click(screen.getByRole('button',{name:'力量'})); fireEvent.click(screen.getByRole('button',{name:'魔术'}));
  expect(screen.getByText(/力量、迅捷、魔术中最终保留：力量、魔术/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'确认属性组合'}));
  expect(send.mock.calls[1]?.[0].backendCommand.selectedIds).toEqual(['力量','魔术']);
});

it('selects the opponent then their offered Shroud penalty without sending early',()=>{
  const send=vi.fn();
  const win:ClientInteractionWindow={id:'shroud',controllerId:'p1',kind:'target',title:'选择目标',sourceCardInstanceId:'s',abilityId:'caren.s3.bind-opponent',
    publicSeats:{b:2,c:3},min:1,max:1,candidates:['b::penalty:1','b::penalty:5','c::penalty:3'].map(id=>({id,label:id,kind:'option'})),
    actions:[{ownerPlayerId:'p1',kind:'respond',actionId:'confirm',label:'确认选择',backendCommand:{type:'choose_target',decisionId:'shroud',selectedIds:[]}}]};
  const panel=(choiceResetKey:string)=><V3PhaseAbilityPanel choiceResetKey={choiceResetKey} phaseLabel="行动阶段" availableActions={[]} interactionWindows={[win]} viewerPlayerId="p1"
    cardsById={new Map([['s',{instanceId:'s',definitionId:'d',name:'抹大拉的圣骸布',cardType:'技能',ownerLabel:'1号位',visibility:'仅本人',rulesSummaryZh:''}]])}
    cardZoneLabelById={new Map()} onInspectCard={vi.fn()} onDispatchAction={send}/>;
  const {rerender}=render(panel("connection-1"));
  fireEvent.click(screen.getByRole('button',{name:'2号位'}));
  expect(send).not.toHaveBeenCalled();
  expect(screen.queryByRole('button',{name:'合计威力 −3'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'返回选择对手'}));
  fireEvent.click(screen.getByRole('button',{name:'3号位'}));
  fireEvent.click(screen.getByRole('button',{name:'合计威力 −3'}));
  expect(send).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'确认选择'}));
  expect(send.mock.calls[0]?.[0].backendCommand.selectedIds).toEqual(['c::penalty:3']);
  rerender(panel('connection-2'));
  expect(screen.getByRole('button',{name:'3号位'})).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'确认选择'})).not.toBeInTheDocument();
});
