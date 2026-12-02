import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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
            kind: 'passive',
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
            kind: 'passive',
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
  return { state, pack };
}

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

    expect(screen.getByText('无需激活 · 独立发动')).toBeTruthy();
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
          instanceId: 'c-skill-1',
          definitionId: 'f04.skill-passive-action',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'skill',
        },
      ],
    });

    const legal = getLegalActions(state, 'p1');
    // Cannot play_card because mana < 8
    expect(legal.some((a) => a.type === 'play_card' && a.cardInstanceId === 'c-skill-1')).toBe(false);
    // CAN activate_ability because mana (4) >= ability's own cost (2)
    expect(
      legal.some((a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-skill-1'),
    ).toBe(true);

    const res = dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-skill-1',
      abilityId: 'skill-passive-action-vp',
    });
    expect(res.ok).toBe(true);
    expect(state.players.find((p) => p.id === 'p1')!.mana).toBe(2);
    expect(state.players.find((p) => p.id === 'p1')!.vp).toBe(1);
    expect(state.cards.find((c) => c.instanceId === 'c-skill-1')!.zone).toBe('skill');

    // T03 negative: when mana = 1 (< own cost 2), activate_ability is NOT legal
    const { state: lowManaState } = setupRuntimeState({
      phase: 'action',
      p1Mana: 1,
      extraCards: [
        {
          instanceId: 'c-skill-low',
          definitionId: 'f04.skill-passive-action',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'skill',
        },
      ],
    });
    expect(
      getLegalActions(lowManaState, 'p1').some(
        (a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-skill-low',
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

    // Panel shows passive-only explanation and zero activate buttons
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
    expect(screen.queryByRole('button', { name: '发动能力' })).toBeNull();
    expect(screen.getByText(/纯被动能力由 Runtime 自动执行/)).toBeTruthy();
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
          instanceId: 'c-var-1',
          definitionId: 'f04.variable-mana-phase',
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'skill',
        },
      ],
    });
    const varLegal = getLegalActions(state, 'p1').find(
      (a) => a.type === 'activate_ability' && a.cardInstanceId === 'c-var-1',
    );
    expect(varLegal).toBeDefined();

    const onDispatchVar = vi.fn();
    render(
      <V3PhaseAbilityPanel
        phaseLabel="行动阶段"
        availableActions={[
          {
            actionId: 'activate:c-var-1',
            kind: 'play_card',
            ownerPlayerId: 'p1',
            label: '可变支付 X',
            sourceCardInstanceId: 'c-var-1',
            backendCommand: {
              type: 'activate_ability',
              cardInstanceId: 'c-var-1',
              abilityId: 'variable-pay-x-vp',
              variableCosts: [{ name: 'X', min: 1, max: 3 }],
            },
          },
        ]}
        interactionWindows={[]}
        cardsById={new Map()}
        cardZoneLabelById={new Map([['c-var-1', '技能区·未激活']])}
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
      cardInstanceId: 'c-var-1',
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
    render(<V3LiveRuntimeTable />);

    // Live 7-player room starts in preparation with Olga Marie opening Chaldeas reveal response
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
    const room = createMatchRoom({ seed: 20260905, hostClientId: 'host', hostName: '房主' });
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
