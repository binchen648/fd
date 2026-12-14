import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';

describe('Choice option and response ability Chinese display labels', () => {
  it('projects authoring target.options[].label in Chinese (e.g. Enkidu double/lock) while keeping protocol IDs unchanged', () => {
    const session = createMatchSession({
      seed: 20261210,
      startingMasterIds: referenceSevenMasters,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      startingServantIds: ['servant.jeanne', 'servant.achilles', 'servant.enkidu', 'servant.billy', 'servant.hokusai', 'servant.ozymandias', 'servant.suzuka'],
      restorePackKind: 'production_executable',
    });
    const state = session.state;
    const achillesCard = state.cards.find((c) => c.definitionId === 'servant.achilles.skill.sc-achilles-2')!;
    const pid = achillesCard.ownerPlayerId;

    // 1. Real Achilles 3-choice authoring options
    const achillesAbility = state.abilityRuntime!.pack.cards[achillesCard.definitionId]!.abilities.find((a) => a.id === 'sc-achilles-2.blue-sky')!;
    const achillesTarget = achillesAbility.targets[0]!;
    state.abilityRuntime!.pendingDecision = {
      id: 'dec-achilles-blue-sky',
      controllerId: pid,
      target: structuredClone(achillesTarget),
      candidates: ['discard_hand', 'forbid_skills', 'hide_true_name'],
      min: 1,
      max: 1,
      context: { controllerId: pid, sourceCardId: achillesCard.instanceId, abilityId: achillesAbility.id, selections: {}, variables: {} },
      remainingEffects: [],
    };
    const achillesWin = session.projectToClientState(pid).interactionWindows.find((w) => w.id === 'dec-achilles-blue-sky');
    expect(achillesWin?.candidates).toEqual([
      { id: 'discard_hand', label: '与你位于同一战场的对手立即随机弃置一张手牌', kind: 'option' },
      { id: 'forbid_skills', label: '与你位于同一战场的对手无法使用技能牌', kind: 'option' },
      { id: 'hide_true_name', label: '花费3点魔力，隐藏你的从者真名直至回合结束', kind: 'option' },
    ]);

    // 2. Real Enkidu 2-choice authoring options triggered through live MatchSession play
    const enkiduCard = state.cards.find((c) => c.definitionId === 'servant.enkidu.skill.sc-enkidu-2')!;
    const enkiduPid = enkiduCard.ownerPlayerId;
    const enkiduPlayer = state.players.find((p) => p.id === enkiduPid)!;
    enkiduPlayer.locationId = 'miyama_town';
    enkiduPlayer.mana = 12;
    const companion = state.cards.find((c) => c.ownerPlayerId === enkiduPid && (c.zone === 'hand' || c.zone === 'deck'))!;
    companion.zone = 'hand';
    delete state.abilityRuntime!.pendingDecision;
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: enkiduPlayer.seat, startingSeat: enkiduPlayer.seat };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { [enkiduPid]: { movement: 'skipped', regularPlay: 'pending' } } } };

    expect(session.dispatchPlayerAction(enkiduPid, { type: 'stage_attack_card', cardInstanceId: enkiduCard.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(enkiduPid, { type: 'stage_attack_card', cardInstanceId: companion.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(enkiduPid, { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(enkiduPid, { type: 'activate_ability', cardInstanceId: enkiduCard.instanceId, abilityId: 'sc-enkidu-2.enuma-choice' }).ok).toBe(true);

    const enkiduWin = session.projectToClientState(enkiduPid).interactionWindows.find((w) => w.kind === 'target');
    expect(enkiduWin?.candidates).toEqual([
      { id: 'double', label: '跟此牌一同打出的另一张攻击威力翻倍', kind: 'option' },
      { id: 'lock', label: '你的战场除你以外的所有人无法使用宝具', kind: 'option' },
    ]);
  });

  it('projects Chinese labels for unlabeled authoring and runtime-synthesized choice options', () => {
    const session = createMatchSession({
      seed: 20261210,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      startingServantIds: ['servant.jeanne', 'servant.achilles', 'servant.ibaraki', 'servant.billy', 'servant.hokusai', 'servant.ozymandias', 'servant.suzuka'],
      restorePackKind: 'production_executable',
    });
    const state = session.state;
    const jeanneCard = state.cards.find((c) => c.definitionId === 'servant.jeanne.skill.sc-jeanne-1')!;
    const pid = jeanneCard.ownerPlayerId;

    // 1. Ruler Seal options
    state.abilityRuntime!.pendingDecision = {
      id: 'dec-ruler-seal',
      controllerId: pid,
      target: {
        id: 'ruler_seal_option',
        type: 'choice',
        count: { min: 1, max: 1 },
        options: [{ id: 'move' }, { id: 'lock_movement' }, { id: 'free_play_reward' }],
      },
      candidates: ['move', 'lock_movement', 'free_play_reward'],
      min: 1,
      max: 1,
      context: { controllerId: pid, sourceCardId: jeanneCard.instanceId, abilityId: 'sc-jeanne-1.ruler-binding', selections: {}, variables: {} },
      remainingEffects: [],
    };
    const sealWin = session.projectToClientState(pid).interactionWindows.find((w) => w.id === 'dec-ruler-seal');
    expect(sealWin?.candidates).toEqual([
      { id: 'move', label: '移动至【深山町】或【新都】', kind: 'option' },
      { id: 'lock_movement', label: '无法移动至本回合结束', kind: 'option' },
      { id: 'free_play_reward', label: '免费打出一张手牌（若其获胜你获得2点战果）', kind: 'option' },
    ]);

    // 2. Close-or-pay and counter-spend runtime options
    state.abilityRuntime!.pendingDecision = {
      id: 'dec-close-pay',
      controllerId: pid,
      target: {
        id: 'close_or_pay_option',
        type: 'choice',
        count: { min: 1, max: 1 },
        options: [{ id: 'close_and_refund' }, { id: 'pay_to_prevent' }],
      },
      candidates: ['close_and_refund', 'pay_to_prevent'],
      min: 1,
      max: 1,
      context: { controllerId: pid, sourceCardId: jeanneCard.instanceId, abilityId: 'sc-jeanne-1.ruler-binding', selections: {}, variables: {} },
      remainingEffects: [],
    };
    const closeWin = session.projectToClientState(pid).interactionWindows.find((w) => w.id === 'dec-close-pay');
    expect(closeWin?.candidates).toEqual([
      { id: 'close_and_refund', label: '关闭此牌并返还魔力', kind: 'option' },
      { id: 'pay_to_prevent', label: '支付魔力防止关闭', kind: 'option' },
    ]);

    state.abilityRuntime!.pendingDecision = {
      id: 'dec-counter',
      controllerId: pid,
      target: {
        id: 'counter_spend',
        type: 'choice',
        count: { min: 1, max: 1 },
        options: [{ id: 'counter:0' }, { id: 'counter:2' }],
      },
      candidates: ['counter:0', 'counter:2'],
      min: 1,
      max: 1,
      context: { controllerId: pid, sourceCardId: jeanneCard.instanceId, abilityId: 'sc-jeanne-1.ruler-binding', selections: {}, variables: {} },
      remainingEffects: [],
    };
    const counterWin = session.projectToClientState(pid).interactionWindows.find((w) => w.id === 'dec-counter');
    expect(counterWin?.candidates).toEqual([
      { id: 'counter:0', label: '不消耗计数', kind: 'option' },
      { id: 'counter:2', label: '消耗 2 点计数', kind: 'option' },
    ]);
  });

  it('projects responseWindow choice labels in Chinese without leaking raw English abilityId', () => {
    const session = createMatchSession({
      seed: 20261210,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      startingServantIds: ['servant.jeanne', 'servant.achilles', 'servant.ibaraki', 'servant.billy', 'servant.hokusai', 'servant.ozymandias', 'servant.suzuka'],
      restorePackKind: 'production_executable',
    });
    const state = session.state;
    const jeanneCard = state.cards.find((c) => c.definitionId === 'servant.jeanne.skill.sc-jeanne-1')!;
    const pid = jeanneCard.ownerPlayerId;

    delete state.abilityRuntime!.pendingDecision;
    state.abilityRuntime!.responseWindows = [
      {
        id: 'rw-test-1',
        kind: 'optional_trigger',
        opens: 'on_card_played',
        controllerId: pid,
        event: { id: 'ev-1', type: 'on_card_played', playerId: pid },
        choices: [{ cardInstanceId: jeanneCard.instanceId, abilityId: 'sc-jeanne-1.ruler-binding', controllerId: pid }],
      },
    ];
    const win = session.projectToClientState(pid).interactionWindows.find((w) => w.id === 'rw-test-1');
    expect(win?.candidates?.[0]?.label).toContain('裁决者');
    expect(win?.candidates?.[0]?.label).not.toContain('sc-jeanne-1.ruler-binding');
  });
});
