import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createMatchSession } from '@fd/rules/match-session';

import MatchTable from './MatchTable';
import type { PlaytestClientFixture } from '../state/playtest-fixture-loader';
import { createSevenAuthoringMatchSession, projectSevenAuthoringSessionFixture } from '../state/seven-authoring-smoke-fixture';

// The three projection fixtures below depend on the original completed opening.
function createHistoricalProjectionSession() {
  const session = createMatchSession({ humanPlayerId: 'p1', seed:20260904,preserveRosterOrder:true,startingMasterIds:['master.kuzuki','master.irisviel','master.ryuunosuke','master.tokiomi','master.shishigou','master.leonardo','master.rin'],startingServantIds:['servant.carmilla','servant.meltryllis','servant.gawain','servant.hijikata','servant.donquixote','servant.passionlip','servant.romulus'] });
  session.runUntilHumanInputOrRoundEnd();
  return session;
}

it('shows the ruler seal guide only for a public live seal, without granting a command', async () => {
  const projected = structuredClone(fixture);
  projected.availableActions = [];
  const player = projected.players[0]!;
  const token = { id: 'ruler.seal', labelZh: '裁决者令咒', stacks: 1, tone: 'neutral', cleanup: 'permanent', iconKey: 'ruler' } as const;
  const guide = '全局规则 · 裁决者令咒';
  const { rerender } = render(<MatchTable fixture={projected} />);
  expect(screen.queryByText(guide)).toBeNull();
  const setTokens = (visibility: 'owner_only' | 'public', stacks: number) => {
    rerender(<MatchTable fixture={{ ...projected, players: projected.players.map(p => p.id === player.id
      ? { ...p, tokens: [{ ...token, visibility, stacks }] } : p) }} />);
  };
  setTokens('owner_only', 1); expect(screen.queryByText(guide)).toBeNull();
  setTokens('public', 1);
  await userEvent.click(screen.getByText(guide));
  expect(screen.getByText(/免费打出一张手牌。/)).toBeVisible();
  expect(within(screen.getByText(guide).parentElement!).queryByRole('button')).toBeNull();
  expect(projected.availableActions).toEqual([]);
  setTokens('public', 0); expect(screen.queryByText(guide)).toBeNull();
});

it('shows public hand-reveal history without granting a fresh play action', () => {
  const projected = structuredClone(fixture);
  projected.lastHandReveal = { round: 4, controllerId: 'player-1', cards: [{ cardId: 'old-revealed', definitionId: 'basic.luck', ownerPlayerId: 'player-2', controllerPlayerId: 'player-2', name: '幸运' }] };
  projected.availableActions = [];
  render(<MatchTable fixture={projected} />);
  expect(screen.getByLabelText('最近手牌展示')).toHaveTextContent('幸运');
  expect(screen.getByLabelText('最近手牌展示')).toHaveTextContent('player-2');
  expect(projected.availableActions).toEqual([]);
});

it('projects a controlled attack in the local adapter while retaining its owner label', () => {
  const session = createHistoricalProjectionSession();
  const borrowed = session.state.cards.find(c => c.ownerPlayerId === 'p2' && c.zone === 'hand')!;
  borrowed.controllerPlayerId = 'p1'; borrowed.zone = 'attack_area'; borrowed.visibility = { scope: 'public' };
  const controller = projectSevenAuthoringSessionFixture(session, 'p1');
  const owner = projectSevenAuthoringSessionFixture(session, 'p2');
  expect(controller.self.attackArea).toContain(borrowed.instanceId);
  expect(owner.self.attackArea).not.toContain(borrowed.instanceId);
  expect(controller.players.find(p => p.id === 'p1')!.publicRevealedCardIds).toContain(borrowed.instanceId);
  expect(borrowed.ownerPlayerId).toBe('p2');
});

it('shows and clears the local seat defeat label using the current server view', () => {
  const session = createSevenAuthoringMatchSession();
  const projection = session.projectToClientState('p1');
  const player = projection.view.players.find(entry => entry.id === 'p2')!;
  const project = vi.spyOn(session, 'projectToClientState').mockReturnValue(projection);
  player.effectDefeated = true;
  const { rerender } = render(<MatchTable fixture={projectSevenAuthoringSessionFixture(session, 'p1')} />);
  const seat = screen.getByRole('button', { name: /2：/ });
  expect(within(seat).getByText('效果败北')).toBeVisible();
  expect(screen.getAllByText('效果败北')).toHaveLength(1);
  delete player.effectDefeated;
  rerender(<MatchTable fixture={projectSevenAuthoringSessionFixture(session, 'p1')} />);
  expect(screen.queryByText('效果败北')).not.toBeInTheDocument();
  project.mockRestore();
});

const fixture: PlaytestClientFixture = {
  match: { round: 4, phase: '行动阶段', priorityPlayerId: 'player-1' },
  phaseTrack: [
    { id: 'round_start', label: '回合开始', status: 'done' },
    { id: 'preparation', label: '准备阶段', status: 'done' },
    { id: 'advance', label: '移动阶段', status: 'done' },
    { id: 'action', label: '行动阶段', status: 'current' },
    { id: 'battle', label: '战斗阶段', status: 'upcoming' },
    { id: 'cleanup', label: '清理阶段', status: 'upcoming' },
    { id: 'round_end', label: '回合结束', status: 'upcoming' },
  ],
  players: [
    {
      id: 'player-1',
      seat: 1,
      name: '你',
      masterName: '久宇舞弥',
      servantName: '弗朗西斯·德雷克',
      location: '新都',
      vp: 3,
      mana: 4,
      commandSpells: 3,
      isSelf: true,
      publicMasterCardId: 'public-master-card-1',
      publicMasterSkillIds: ['public-master-skill-1'],
      publicAscensionSkillIds: ['public-ascension-skill-1'],
    },
    {
      id: 'player-2',
      seat: 2,
      name: '对手',
      masterName: '间桐慎二',
      servantName: '弗朗西斯·德雷克',
      location: '深山町',
      vp: 2,
      mana: 3,
      commandSpells: 2,
      isSelf: false,
      publicMasterCardId: 'public-master-card-2',
      publicMasterSkillIds: ['public-master-skill-2'],
      publicAscensionSkillIds: ['public-ascension-skill-2'],
    },
  ],
  locations: [
    {
      id: 'magic_workshop',
      name: '魔术工房',
      subtitle: '非战场 · 通常容量 4',
      occupants: [],
      mapArea: 'A2',
      capacityLabel: '通常 4',
      workshopManaSlots: [2, 1, 1, 1],
      moveCostToNext: 1,
    },
    {
      id: 'miyama_town',
      name: '深山町',
      subtitle: '战场 · 明置事件',
      occupants: ['player-2'],
      mapArea: 'B2',
      terrainSlots: [3, 1],
      contestVp: 2,
      moveCostToNext: 2,
    },
    {
      id: 'shinto',
      name: '新都',
      subtitle: '战场 · 暗置后展示',
      occupants: ['player-1'],
      mapArea: 'B3',
      terrainSlots: [3, 1],
      contestVp: 3,
      moveCostToNext: 2,
    },
    {
      id: 'recon',
      name: '侦察',
      subtitle: '非战场 · 容量 1',
      occupants: [],
      mapArea: 'G',
      capacityLabel: '1',
      reconVp: 2,
    },
  ],
  situation: {
    cardId: 'public-situation-1',
    effectText: '魔术攻击于深山町和新都获得威力 +2。',
    manaRecovery: 2,
  },
  battleEvents: [
    { id: 'battle-event-miyama', locationId: 'miyama_town', label: '深山町明置事件', cardId: 'public-event-miyama' },
    { id: 'battle-event-shinto', locationId: 'shinto', label: '新都暗置事件', cardId: 'hidden-event-shinto' },
    { id: 'battle-event-shinto-extra', locationId: 'shinto', label: '新都追加事件', cardId: 'public-event-shinto-extra' },
  ],
  self: {
    masterName: '久宇舞弥',
    servantName: '弗朗西斯·德雷克',
    deck: {
      size: 12,
      attributeCounts: { strength: 3, agility: 5, magecraft: 0, special: 4 },
      entries: [],
    },
    hand: ['own-card-1'],
    stagedAttackArea: ['own-card-1'],
    attackArea: ['own-attack-area-1'],
    discard: ['own-discard-1'],
    skills: [],
    masterSkills: ['public-master-skill-1'],
    commandSpells: ['own-command-spell-1'],
    ascensionSkills: ['public-ascension-skill-1'],
    servantDeckGuideCardId: 'self-servant-deck-guide',
  },
  cards: [
    {
      instanceId: 'public-master-card-1',
      definitionId: 'master.maiya.overview',
      name: '久宇舞弥',
      cardType: '御主主卡',
      cardRole: 'public_state',
      ownerLabel: '你 · 久宇舞弥',
      visibility: '公开',
      rulesSummaryZh: '御主主卡卡面能力为公开信息。',
    },
    {
      instanceId: 'public-master-card-2',
      definitionId: 'master.shinji.overview',
      name: '间桐慎二',
      cardType: '御主主卡',
      cardRole: 'public_state',
      ownerLabel: '对手 · 间桐慎二',
      visibility: '公开',
      rulesSummaryZh: '御主主卡卡面能力为公开信息。',
    },
    {
      instanceId: 'own-card-1',
      definitionId: 'servant.francis_drake.skill.stormy_voyager',
      name: '星之开拓者',
      cardType: '从者技能',
      cardRole: 'skill_effect',
      effectTiming: '行动阶段',
      revealPolicy: '发动时公开',
      ownerLabel: '你 · 弗朗西斯·德雷克',
      visibility: '仅本人',
      rulesSummaryZh: '本回合你的移动无视地图路径且不消耗魔力。',
    },
    {
      instanceId: 'own-attack-area-1',
      definitionId: 'master.maiya.deck.support-shot',
      name: '援护射击',
      cardType: '攻击区',
      cardRole: 'combat_card',
      ownerLabel: '你 · 久宇舞弥',
      visibility: '公开',
      rulesSummaryZh: '已加入本回合攻击区，战斗结算前公开可检视。',
    },
    {
      instanceId: 'self-servant-deck-guide',
      definitionId: 'servant.francis_drake.overview',
      name: '弗朗西斯·德雷克牌库构成',
      cardType: '从者牌库说明',
      cardRole: 'public_state',
      ownerLabel: '你 · 弗朗西斯·德雷克',
      visibility: '仅本人',
      rulesSummaryZh: '从者卡牌组第一张图。当前基础牌库：力量 2×3、敏捷 2×3、魔术 2×3、远隔操作×1、急行×1、幸运×1。',
    },
    {
      instanceId: 'own-command-spell-1',
      definitionId: 'master.maiya.command-spell',
      name: '令咒',
      cardType: '令咒',
      cardRole: 'skill_effect',
      effectTiming: '行动阶段',
      ownerLabel: '你 · 久宇舞弥',
      visibility: '仅本人',
      rulesSummaryZh: '令咒效果只在后端返回合法 action 时可发动。',
    },
    {
      instanceId: 'own-discard-1',
      definitionId: 'basic.luck',
      name: '幸运',
      cardType: '弃牌',
      cardRole: 'combat_card',
      ownerLabel: '你 · 弃牌堆',
      visibility: '仅本人',
      rulesSummaryZh: '本人弃牌堆可查看；其他玩家不能提前读取。幸运基础攻击威力为 4。',
    },
    {
      instanceId: 'public-opponent-1',
      definitionId: 'servant.francis_drake.skill.riding',
      name: '骑乘',
      cardType: '公开技能',
      ownerLabel: '对手 · 德雷克',
      visibility: '公开',
      rulesSummaryZh: '已公开的对手技能牌。',
    },
    {
      instanceId: 'public-master-skill-1',
      definitionId: 'master.maiya.skill.demo',
      name: '支援射击',
      cardType: '御主技能',
      masterSkillKind: 'native',
      ownerLabel: '你 · 久宇舞弥',
      visibility: '公开',
      rulesSummaryZh: '御主本体技能示例。',
    },
    {
      instanceId: 'public-ascension-skill-1',
      definitionId: 'master.maiya.ascension.demo',
      name: '战术升华',
      cardType: '升华技',
      masterSkillKind: 'ascension',
      ownerLabel: '你 · 久宇舞弥',
      visibility: '公开',
      rulesSummaryZh: '御主升华技示例。',
    },
    {
      instanceId: 'public-master-skill-2',
      definitionId: 'master.shinji.skill.demo',
      name: '虚张声势',
      cardType: '御主技能',
      masterSkillKind: 'native',
      ownerLabel: '对手 · 间桐慎二',
      visibility: '公开',
      rulesSummaryZh: '对手御主本体技能示例。',
    },
    {
      instanceId: 'public-ascension-skill-2',
      definitionId: 'master.shinji.ascension.demo',
      name: '伪臣升华',
      cardType: '升华技',
      masterSkillKind: 'ascension',
      ownerLabel: '对手 · 间桐慎二',
      visibility: '公开',
      rulesSummaryZh: '对手御主升华技示例。',
    },
    {
      instanceId: 'public-situation-1',
      definitionId: 'situation.perfect_flow',
      name: '完美的流动',
      cardType: '局势牌',
      ownerLabel: '公共区域',
      visibility: '公开',
      rulesSummaryZh: '魔术攻击于深山町和新都获得威力 +2。所有玩家立即获得 2 点魔力。',
    },
    {
      instanceId: 'public-event-miyama',
      definitionId: 'event.miyama.demo',
      name: '深山町明置事件',
      cardType: '事件牌',
      ownerLabel: '深山町',
      visibility: '公开',
      rulesSummaryZh: '深山町战斗事件示例。',
    },
    {
      instanceId: 'hidden-event-shinto',
      definitionId: 'event.shinto.demo',
      name: '新都暗置事件',
      cardType: '事件牌',
      ownerLabel: '新都',
      visibility: '暗置',
      rulesSummaryZh: '暗置事件尚未展示。',
    },
    {
      instanceId: 'public-event-shinto-extra',
      definitionId: 'event.shinto.extra',
      name: '新都追加事件',
      cardType: '事件牌',
      ownerLabel: '新都',
      visibility: '公开',
      rulesSummaryZh: '新都追加事件示例。',
    },
  ],
  publicCardIds: ['public-master-card-1', 'public-master-card-2', 'public-opponent-1', 'public-master-skill-1', 'public-ascension-skill-1', 'public-master-skill-2', 'public-ascension-skill-2', 'public-situation-1', 'public-event-miyama', 'hidden-event-shinto'],
  powerPreview: {
    title: '权限访问后续攻击预览',
    total: 8,
    terms: [
      { label: '基础威力', value: 2 },
      { label: '新都地利', value: 3 },
      { label: '局势牌', value: 1 },
      { label: '事件牌', value: 2 },
    ],
  },
  availableActions: [
    {
      actionId: 'play:own-card-1',
      kind: 'play_card',
      ownerPlayerId: 'player-1',
      label: '加入常规出牌',
      sourceCardInstanceId: 'own-card-1',
    },
    {
      actionId: 'stage:own-card-1',
      kind: 'play_card',
      ownerPlayerId: 'player-1',
      label: '加入待确认攻击',
      sourceCardInstanceId: 'own-card-1',
      backendCommand: {
        type: 'stage_attack_card',
        cardInstanceId: 'own-card-1',
      },
    },
    {
      actionId: 'confirm:staged',
      kind: 'pass',
      ownerPlayerId: 'player-1',
      label: '确认打出攻击区',
      backendCommand: {
        type: 'confirm_staged_attack',
      },
    },
    {
      actionId: 'cancel:staged',
      kind: 'pass',
      ownerPlayerId: 'player-1',
      label: '取消待确认攻击',
      backendCommand: {
        type: 'cancel_staged_attack',
      },
    },
    {
      actionId: 'deploy:magic_workshop',
      kind: 'deploy',
      ownerPlayerId: 'player-1',
      label: '部署到 魔术工房',
      backendCommand: {
        type: 'deploy_player',
        locationId: 'magic_workshop',
      },
    },
    {
      actionId: 'activate:own-card-1:stormy-voyager',
      kind: 'play_card',
      ownerPlayerId: 'player-1',
      label: '发动能力 stormy_voyager.action',
      sourceCardInstanceId: 'own-card-1',
      sourceCardName: '星之开拓者',
      sourceCardType: '从者技能',
      abilityId: 'stormy_voyager.action',
      abilityLabel: '行动阶段：本回合你的移动无视地图路径且不消耗魔力。',
      effectTiming: '行动阶段',
      backendCommand: {
        type: 'activate_ability',
        cardInstanceId: 'own-card-1',
        abilityId: 'stormy_voyager.action',
      },
    },
  ],
  interactionWindows: [
    {
      id: 'payment:own-card-1',
      kind: 'payment',
      title: '支付窗口',
      controllerId: 'player-1',
      sourceCardInstanceId: 'own-card-1',
      min: 1,
      max: 3,
      currentMana: 4,
      actions: [
        {
          actionId: 'activate:x-cost',
          kind: 'play_card',
          ownerPlayerId: 'player-1',
          label: '支付 X=1',
          sourceCardInstanceId: 'own-card-1',
          backendCommand: {
            type: 'activate_ability',
            cardInstanceId: 'own-card-1',
            abilityId: 'demo.x',
          },
        },
      ],
      variableCosts: [{ name: 'X', min: 1, max: 3 }],
    },
    {
      id: 'target:demo',
      kind: 'target',
      title: '选择目标',
      controllerId: 'player-1',
      min: 1,
      max: 2,
      candidates: [
        { id: 'own-card-1', label: '星之开拓者', kind: 'card', zone: 'hand' },
        { id: 'player-2', label: '对手', kind: 'player' },
        { id: 'shinto', label: '新都', kind: 'location' },
      ],
      actions: [
        {
          actionId: 'choose-target:demo',
          kind: 'respond',
          ownerPlayerId: 'player-1',
          label: '确认目标',
          targetId: 'own-card-1',
          backendCommand: {
            type: 'choose_target',
            decisionId: 'target:demo',
            selectedIds: [],
          },
        },
      ],
    },
    {
      id: 'response:demo',
      kind: 'response',
      title: '唯一触发选择',
      controllerId: 'player-1',
      actions: [
        {
          actionId: 'response:activate',
          kind: 'respond',
          ownerPlayerId: 'player-1',
          label: '发动响应',
          responseWindowId: 'response:demo',
          backendCommand: {
            type: 'resolve_response',
            windowId: 'response:demo',
            cardInstanceId: 'own-card-1',
            abilityId: 'demo.response',
          },
        },
        {
          actionId: 'response:decline',
          kind: 'pass',
          ownerPlayerId: 'player-1',
          label: '放弃响应',
          responseWindowId: 'response:demo',
          backendCommand: {
            type: 'decline_this_window',
            windowId: 'response:demo',
          },
        },
      ],
    },
    {
      id: 'mode:demo',
      kind: 'mode',
      title: '模式选择',
      controllerId: 'player-1',
      candidates: [
        { id: 'face-up', label: '公开打出', kind: 'option' },
        { id: 'face-down', label: '盖放', kind: 'option' },
        { id: 'additional-play', label: '追加打出', kind: 'option' },
      ],
      actions: [
        {
          actionId: 'mode:face-down',
          kind: 'play_card',
          ownerPlayerId: 'player-1',
          label: '盖放',
          sourceCardInstanceId: 'own-card-1',
          backendCommand: {
            type: 'play_card',
            cardInstanceId: 'own-card-1',
            faceDown: true,
          },
        },
      ],
    },
    {
      id: 'variable:replacement',
      kind: 'variable',
      title: '替换方向',
      controllerId: 'player-1',
      candidates: [
        { id: 'replace-master', label: '替换御主', kind: 'option' },
        { id: 'replace-servant', label: '替换从者', kind: 'option' },
      ],
      actions: [
        {
          actionId: 'replacement:host',
          kind: 'respond',
          ownerPlayerId: 'player-1',
          label: '提交房主裁定',
        },
      ],
    },
  ],
  directives: [
    {
      id: 'directive:demo',
      controllerId: 'player-1',
      kind: 'host_adjudicated',
      status: 'pending',
      label: 'create_independent_deck',
    },
  ],
  zones: [
    { id: 'hand', label: '手牌', cardIds: ['own-card-1'], count: 1, status: 'enabled' },
    { id: 'event_deck', label: '事件牌库', cardIds: [], count: 20, status: 'enabled' },
    { id: 'unowned_servant_pool', label: '无主从者池', cardIds: [], count: 0, status: 'host_adjudicated' },
  ],
  logs: [{ id: 'log:1', type: 'dispatch_ok', message: 'player-1:play_card' }],
  replay: [{ id: 'checkpoint:1', round: 1, phase: '行动阶段', revision: 1, label: 'round 1 start' }],
  finalRanking: [
    { playerId: 'player-1', seat: 1, vp: 7, rank: 1 },
    { playerId: 'player-2', seat: 2, vp: 5, rank: 2 },
  ],
  backendRejection: 'illegal_target: Selected targets are not legal',
  optionalAbilityReminder: '久宇舞弥的支援射击尚未处理',
};

describe('DR-P01 action-turn projection', () => {
  it('shows the real local Session public power including zero only after ordinary play completes', () => {
    // Exact successful pre-Rani main 49c67f72 assignment: this projection assertion
    // requires no pending global refill and must not depend on the growing roster pool.
    const session = createMatchSession({ humanPlayerId: 'p1', seed: 20260904,
      preserveRosterOrder: true, randomizeInitialSeats: false,
      startingMasterIds: ['master.shirou-emiya', 'master.goredolf', 'master.fiore', 'master.irisviel', 'master.sion', 'master.celenike', 'master.caules'],
      startingServantIds: ['servant.carmilla', 'servant.meltryllis', 'servant.gawain', 'servant.hijikata', 'servant.donquixote', 'servant.passionlip', 'servant.romulus'] });
    session.runUntilHumanInputOrRoundEnd();
    session.state.round.activePhase = 'action';
    session.state.round.prioritySeat = 1;
    session.state.players[0]!.locationId = 'magic_workshop';
    session.state.currentSituationModifiers = [];
    session.state.eventPlacements = [];
    const before = projectSevenAuthoringSessionFixture(session);
    const rendered = render(<MatchTable fixture={before} />);
    expect(before.players.find(player => player.id === 'p1')?.totalPower).toBeUndefined();
    expect(screen.queryByLabelText('当前公开合计威力')).not.toBeInTheDocument();
    expect(session.dispatchPlayerCommand('p1', { type: 'skip_normal_move' }).ok).toBe(true);
    for (let index = 0; index < 2; index++) {
      const action = session.getPlayerView('p1').legalActions.find(action => action.type === 'stage_attack_card' && action.faceDown)!;
      expect(action).toBeDefined();
      if (action.type !== 'stage_attack_card') throw new Error('Expected a legal staged attack');
      expect(session.dispatchPlayerCommand('p1', action).ok).toBe(true);
    }
    expect(session.dispatchPlayerCommand('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);
    const serverPower = session.getPlayerView('p1').players.find(player => player.id === 'p1')!.totalPower;
    expect(serverPower).toBe(0);
    const after = projectSevenAuthoringSessionFixture(session);
    expect(after.players.find(player => player.id === 'p1')?.totalPower).toBe(serverPower);
    rendered.rerender(<MatchTable fixture={after} />);
    expect(screen.getByLabelText('当前公开合计威力')).toHaveTextContent('合计威力 0');
    expect(session.passPriority('p1').ok).toBe(true);
    const next = projectSevenAuthoringSessionFixture(session, 'p2');
    expect(next.players.find(player => player.id === 'p1')?.totalPower).toBe(0);
    expect(next.players.find(player => player.id === 'p2')?.totalPower).toBeUndefined();
    rendered.rerender(<MatchTable fixture={next} />);
    expect(screen.queryByLabelText('当前公开合计威力')).not.toBeInTheDocument();
  });

  it('renders only backend movement actions and keeps ending disabled until the complete batch', async () => {
    const onAction = vi.fn();
    const onEndTurn = vi.fn();
    const movement = { actionId: 'normal:recon', kind: 'move' as const, ownerPlayerId: 'player-1', label: '常规移动至 侦察 · 5 魔力', backendCommand: { type: 'normal_move' as const, locationId: 'recon', manaCost: 5 } };
    const next = { ...fixture, optionalAbilityReminder: undefined, actionTurn: { movement: 'pending' as const, regularPlay: 'pending' as const }, availableActions: [movement] };
    const rendered = render(<MatchTable fixture={next} onAction={onAction} onEndTurn={onEndTurn} />);
    expect(screen.getByLabelText('行动回合进度')).toHaveTextContent('先常规移动');
    const end = rendered.container.querySelector('.decision-panel__confirm')!;
    expect(end).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: movement.label }));
    expect(onAction).toHaveBeenCalledWith(movement);
    expect(onEndTurn).not.toHaveBeenCalled();
    rendered.rerender(<MatchTable fixture={{ ...next, actionTurn: { movement: 'moved', regularPlay: 'complete' }, availableActions: [], players: next.players.map(player => player.id === 'player-1' ? { ...player, totalPower: 8 } : player) }} onEndTurn={onEndTurn} />);
    expect(screen.getByLabelText('行动回合进度')).toHaveTextContent('常规出牌已完成');
    expect(screen.getByLabelText('当前公开合计威力')).toHaveTextContent('8');
    expect(rendered.container.querySelector('.decision-panel__confirm')).toBeEnabled();
  });
});

describe('MatchTable', () => {
  it('loads the default seven-player authoring reference table without Moon Cancer or Babbage cards', () => {
    render(<MatchTable />);

    expect(screen.getByLabelText('中央地图')).toBeInTheDocument();
    expect(screen.getByLabelText('侦察')).toHaveTextContent('G 侦察 +2 战果');
    expect(screen.getAllByRole('button', { name: /查看玩家 \d+：/ })).toHaveLength(7);
    expect(screen.queryByText('B.B.')).not.toBeInTheDocument();
    expect(screen.queryByText('查尔斯·巴贝奇')).not.toBeInTheDocument();
    expect(screen.queryByText('月之圣杯')).not.toBeInTheDocument();
  });

  it('lets public opponent cards be inspected but never acted on', async () => {
    const user = userEvent.setup();
    render(<MatchTable fixture={fixture} />);

    await user.click(screen.getByRole('button', { name: '查看玩家 2：对手' }));
    await user.click(screen.getByRole('button', { name: '检视 虚张声势' }));
    expect(screen.getByRole('dialog', { name: '虚张声势' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '加入常规出牌' })).not.toBeInTheDocument();
  });

  it('opens a public-only player dossier from an opponent seat', async () => {
    const user = userEvent.setup();
    render(<MatchTable fixture={fixture} />);

    await user.click(screen.getByRole('button', { name: '查看玩家 2：对手' }));
    expect(screen.getByRole('dialog', { name: '对手公开情报' })).toHaveTextContent('间桐慎二');
    expect(screen.getByRole('dialog', { name: '对手公开情报' })).toHaveTextContent('弗朗西斯·德雷克');
    expect(screen.getByRole('dialog', { name: '对手公开情报' })).toHaveTextContent('御主主卡');
    expect(screen.getByRole('dialog', { name: '对手公开情报' })).toHaveTextContent('魔力3');
    expect(screen.getByRole('dialog', { name: '对手公开情报' })).toHaveTextContent('令咒2');
    expect(screen.getByRole('dialog', { name: '对手公开情报' })).toHaveTextContent('仅展示公开信息');
  });

  it('keeps master identity cards in each player dossier instead of crowding the map dock', () => {
    render(<MatchTable fixture={fixture} />);

    expect(screen.queryByLabelText('公开效果牌')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /检视 间桐慎二/ })).not.toBeInTheDocument();
  });

  it('opens the full master identity card from the public dossier', async () => {
    const user = userEvent.setup();
    render(<MatchTable fixture={fixture} />);

    await user.click(screen.getByRole('button', { name: '查看玩家 2：对手' }));
    await user.click(screen.getByRole('button', { name: '检视 间桐慎二' }));
    expect(screen.getByRole('dialog', { name: '间桐慎二' })).toHaveTextContent('御主主卡卡面能力为公开信息');
  });

  it('renders an action for an own card only when the server supplied its action ID', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<MatchTable fixture={fixture} onAction={onAction} />);

    await user.click(screen.getByRole('button', { name: /检视 星之开拓者/ }));
    await user.click(screen.getByRole('button', { name: '加入常规出牌' }));
    expect(onAction).toHaveBeenCalledWith(fixture.availableActions[0]);
  });

  it('renders preparation deployment actions in the decision panel', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<MatchTable fixture={fixture} onAction={onAction} />);

    await user.click(screen.getByRole('button', { name: '部署到 魔术工房' }));

    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({
      backendCommand: { type: 'deploy_player', locationId: 'magic_workshop' },
    }));
  });

  it('shows the servant deck guide card in the self workbench', async () => {
    const user = userEvent.setup();
    render(<MatchTable fixture={fixture} />);

    expect(screen.getByLabelText('从者牌库说明')).toHaveTextContent('从者牌库说明');
    await user.click(screen.getByRole('button', { name: /检视 弗朗西斯·德雷克牌库构成/ }));

    expect(screen.getByRole('dialog', { name: '弗朗西斯·德雷克牌库构成' })).toHaveTextContent('当前基础牌库');
  });

  it('shows the current round attack area separately from hand cards', () => {
    render(<MatchTable fixture={fixture} />);

    expect(screen.getByText('待确认攻击 · 1 张')).toBeInTheDocument();
    expect(screen.getByText('攻击区 · 1 张')).toBeInTheDocument();
    expect(screen.getByText('手牌 · 0 张')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '检视 援护射击' })).toBeInTheDocument();
  });

  it('shows command spell and private discard zones in the self workbench', async () => {
    const user = userEvent.setup();
    render(<MatchTable fixture={fixture} />);

    expect(screen.getByText('令咒区 · 1 张')).toBeInTheDocument();
    expect(screen.getByText('弃牌堆 · 1 张')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '检视 幸运' }));

    expect(screen.getByRole('dialog', { name: '幸运' })).toHaveTextContent('威力为 4');
  });

  it('expands the self workbench into focus mode while the player has operations', () => {
    const { container } = render(<MatchTable fixture={fixture} />);

    expect(container.querySelector('.match-table--workbench-focused')).toBeTruthy();
    expect(screen.getByRole('button', { name: /本人操作台/ })).toHaveTextContent('操作聚焦');
    expect(screen.getByRole('button', { name: /CONFIRM\s*结束行动/ })).toBeInTheDocument();
    expect(screen.getByText('牌库构成')).toBeInTheDocument();
    expect(screen.getByText('手牌 · 0 张').nextElementSibling).toHaveClass('card-row--fan');
    expect(screen.getByText('御主本体技能')).toBeInTheDocument();
    expect(screen.getByText('令咒区 · 1 张')).toBeInTheDocument();
    expect(screen.getByText('攻击区 · 1 张')).toBeInTheDocument();
    expect(screen.getByText('弃牌堆 · 1 张')).toBeInTheDocument();
  });

  it('collapses the self workbench into a zone summary when there is no own operation', async () => {
    const idleFixture: PlaytestClientFixture = {
      ...fixture,
      availableActions: [],
      interactionWindows: [],
      optionalAbilityReminder: undefined,
    };

    render(<MatchTable fixture={idleFixture} />);

    await waitFor(() => expect(screen.getByLabelText('本人操作台区域概览')).toBeInTheDocument());
    expect(screen.getByLabelText('本人操作台区域概览')).toHaveTextContent('御主技能');
    expect(screen.getByLabelText('本人操作台区域概览')).toHaveTextContent('令咒');
    expect(screen.queryByText('御主本体技能')).not.toBeInTheDocument();
  });

  it('re-expands the workbench when the priority player changes to another playable decision', async () => {
    const idleFixture: PlaytestClientFixture = {
      ...fixture,
      availableActions: [],
      interactionWindows: [],
      optionalAbilityReminder: undefined,
    };
    const nextFixture: PlaytestClientFixture = {
      ...fixture,
      match: { ...fixture.match, priorityPlayerId: 'player-2' },
    };
    const { container, rerender } = render(<MatchTable fixture={idleFixture} />);

    await waitFor(() => expect(screen.getByLabelText('本人操作台区域概览')).toBeInTheDocument());
    rerender(<MatchTable fixture={nextFixture} />);

    await waitFor(() => expect(container.querySelector('.match-table--workbench-focused')).toBeTruthy());
    expect(screen.getByRole('button', { name: /本人操作台/ })).toHaveTextContent('操作聚焦');
  });

  it('renders staged attack confirm and cancel actions from the backend', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<MatchTable fixture={fixture} onAction={onAction} />);

    await user.click(screen.getByRole('button', { name: '确认打出攻击区' }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({
      backendCommand: { type: 'confirm_staged_attack' },
    }));

    await user.click(screen.getByRole('button', { name: '取消待确认攻击' }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({
      backendCommand: { type: 'cancel_staged_attack' },
    }));
  });

  it('renders phase ability prompts with activate and decline choices', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<MatchTable fixture={fixture} onAction={onAction} />);

    const abilityWindow = screen.getByLabelText('技能发动窗口');
    expect(abilityWindow).toHaveTextContent('星之开拓者');
    expect(abilityWindow).toHaveTextContent('行动阶段：本回合你的移动无视地图路径且不消耗魔力。');

    await user.click(within(abilityWindow).getByRole('button', { name: '发动' }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({
      backendCommand: { type: 'activate_ability', cardInstanceId: 'own-card-1', abilityId: 'stormy_voyager.action' },
    }));

    await user.click(within(abilityWindow).getByRole('button', { name: '不发动' }));
    expect(screen.queryByLabelText('技能发动窗口')).not.toBeInTheDocument();
  });

  it('places public cards and scoring marks according to the rulebook map', async () => {
    const user = userEvent.setup();
    render(<MatchTable fixture={fixture} />);

    expect(screen.getByLabelText('实战阶段流程')).toHaveTextContent('准备阶段');
    expect(screen.getByLabelText('实战阶段流程')).toHaveTextContent('移动阶段');
    expect(screen.getByLabelText('当前局势牌')).toHaveTextContent('完美的流动');
    expect(screen.getByLabelText('当前局势牌')).toHaveTextContent('回蓝 2');
    expect(screen.getByLabelText('当前局势牌')).toHaveTextContent('魔术攻击于深山町和新都获得威力 +2');
    expect(screen.getByLabelText('魔术工房')).toHaveTextContent('C 工房位');
    expect(screen.getByLabelText('魔术工房')).toHaveTextContent('+2');
    expect(screen.getByLabelText('魔术工房')).toHaveTextContent('+1');
    expect(screen.getByLabelText('深山町')).toHaveTextContent('D 地利');
    expect(screen.getByLabelText('深山町')).toHaveTextContent('+3');
    expect(within(screen.getByLabelText('深山町')).getByRole('button', { name: '查看玩家 2' })).toBeInTheDocument();
    expect(screen.getByLabelText('深山町')).toHaveTextContent('F 竞争战果 2');
    expect(screen.getByLabelText('新都')).toHaveTextContent('F 竞争战果 3');
    expect(screen.getByLabelText('侦察')).toHaveTextContent('G 侦察 +2 战果');
    expect(screen.getByLabelText('深山町')).toHaveTextContent('深山町明置事件');
    expect(screen.getByLabelText('新都事件牌')).toHaveTextContent('新都暗置事件');
    expect(screen.getByLabelText('新都事件牌')).toHaveTextContent('新都追加事件');

    await user.click(screen.getByRole('button', { name: /检视 新都暗置事件/ }));
    expect(screen.getByRole('dialog', { name: '新都暗置事件' })).toHaveTextContent('暗置事件尚未展示');
  });

  it('shows effect-only cards without fake cost or power values', async () => {
    const user = userEvent.setup();
    render(<MatchTable fixture={fixture} />);

    await user.click(screen.getByRole('button', { name: /检视 星之开拓者/ }));
    const dialog = screen.getByRole('dialog', { name: '星之开拓者' });
    expect(dialog).toHaveTextContent('行动阶段');
    expect(dialog).toHaveTextContent('发动时公开');
    expect(dialog).not.toHaveTextContent('费用');
    expect(dialog).not.toHaveTextContent('威力');
  });

  it('shows master native skills and ascension skills as separate public groups', async () => {
    const user = userEvent.setup();
    render(<MatchTable fixture={fixture} />);

    await user.click(screen.getByRole('button', { name: '查看玩家 2：对手' }));
    const dossier = screen.getByRole('dialog', { name: '对手公开情报' });
    expect(dossier).toHaveTextContent('御主本体技能');
    expect(dossier).toHaveTextContent('虚张声势');
    expect(dossier).toHaveTextContent('升华技');
    expect(dossier).toHaveTextContent('伪臣升华');
  });

  it('displays server-style power calculation terms and total', () => {
    render(<MatchTable fixture={fixture} />);

    expect(screen.getByLabelText('威力计算预览')).toHaveTextContent('基础威力');
    expect(screen.getByLabelText('威力计算预览')).toHaveTextContent('事件牌');
    expect(screen.getByLabelText('威力计算预览')).toHaveTextContent('最终 8');
  });

  it('reminds the player about an optional ability before ending the phase-turn', async () => {
    const user = userEvent.setup();
    render(<MatchTable fixture={fixture} />);

    await user.click(screen.getByRole('button', { name: '结束行动' }));
    expect(screen.getByRole('alertdialog', { name: '可选能力提醒' })).toHaveTextContent(
      '久宇舞弥的支援射击尚未处理',
    );
  });

  it('can switch to a server-supplied non-priority view without losing inspection', async () => {
    const user = userEvent.setup();
    const switchableFixture = {
      ...fixture,
      nonPriorityView: {
        priorityPlayerId: 'player-2',
        availableActions: [],
      },
    } as PlaytestClientFixture;
    render(<MatchTable fixture={switchableFixture} />);

    await user.click(screen.getByRole('button', { name: '切换至非优先视角' }));
    expect(screen.getByText('非优先视角')).toBeInTheDocument();
    expect(screen.getByText('0', { selector: '.decision-panel__metric strong' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '查看玩家 2：对手' }));
    await user.click(screen.getByRole('button', { name: /检视 间桐慎二/ }));
    expect(screen.getByRole('dialog', { name: '间桐慎二' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '加入常规出牌' })).not.toBeInTheDocument();
  });

  it('renders payment, target, response, directive, zones, logs, and backend rejection windows', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const onConsumeDirective = vi.fn();
    const onPauseForFix = vi.fn();
    const onRestoreReplay = vi.fn();
    render(
      <MatchTable
        fixture={fixture}
        onAction={onAction}
        onConsumeDirective={onConsumeDirective}
        onPauseForFix={onPauseForFix}
        onRestoreReplay={onRestoreReplay}
        canAdjudicate
      />,
    );

    expect(screen.getByLabelText('交互窗口')).toHaveTextContent('支付窗口');
    expect(screen.getByLabelText('交互窗口')).toHaveTextContent('当前魔力');
    expect(screen.getByLabelText('交互窗口')).toHaveTextContent('支付后');
    expect(screen.getByLabelText('交互窗口')).toHaveTextContent('选择目标');
    expect(screen.getByLabelText('交互窗口')).toHaveTextContent('最小');
    expect(screen.getByLabelText('交互窗口')).toHaveTextContent('最大');
    expect(screen.getByLabelText('交互窗口')).toHaveTextContent('唯一触发选择');
    expect(screen.getByLabelText('交互窗口')).toHaveTextContent('模式选择');
    expect(screen.getByLabelText('模式选择选项')).toHaveTextContent('追加打出');
    expect(screen.getByLabelText('交互窗口')).toHaveTextContent('替换方向');
    expect(screen.getByLabelText('directive 面板')).toHaveTextContent('create_independent_deck');
    expect(screen.getByLabelText('游戏区域投影')).toHaveTextContent('事件牌库');
    expect(screen.getByLabelText('游戏区域投影')).toHaveTextContent('无主从者池');
    await user.click(screen.getByRole('button', { name: /手牌/ }));
    expect(screen.getByLabelText('手牌区域详情')).toHaveTextContent('1 张');
    await user.click(screen.getByRole('button', { name: /事件牌库/ }));
    expect(screen.getByLabelText('事件牌库区域详情')).toHaveTextContent('20 张');
    expect(screen.getByLabelText('事件牌库区域详情')).toHaveTextContent('当前没有可检视卡牌');
    expect(screen.getByLabelText('日志与回放')).toHaveTextContent('dispatch_ok');
    expect(screen.getByLabelText('最终排名')).toHaveTextContent('#1');
    expect(screen.getByLabelText('最终排名')).toHaveTextContent('7 战果');
    expect(screen.getByLabelText('最终排名')).not.toHaveTextContent('军功');
    expect(screen.getByRole('alert')).toHaveTextContent('illegal_target');

    await user.click(screen.getByRole('button', { name: '发动响应' }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ actionId: 'response:activate' }));

    await user.click(screen.getByRole('button', { name: '人工确认继续' }));
    expect(onConsumeDirective).toHaveBeenCalledWith('directive:demo');

    await user.click(screen.getByRole('button', { name: '暂停并保存现场' }));
    expect(onPauseForFix).toHaveBeenCalledWith('directive:demo');

    await user.click(screen.getByRole('button', { name: /round 1 start/ }));
    expect(onRestoreReplay).toHaveBeenCalledWith('checkpoint:1');
  });

  it('submits X payment and selected targets through backend commands', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<MatchTable fixture={fixture} onAction={onAction} />);

    const xInput = screen.getByRole('spinbutton');
    await user.clear(xInput);
    await user.type(xInput, '3');
    await user.click(screen.getByRole('button', { name: '支付 X=1' }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({
      backendCommand: expect.objectContaining({ variables: { X: 3 } }),
    }));

    const targetWindow = screen.getByText('选择目标').closest('article');
    expect(targetWindow).not.toBeNull();
    const targetControls = within(targetWindow as HTMLElement);
    await user.click(targetControls.getByRole('button', { name: /星之开拓者/ }));
    await user.click(targetControls.getByRole('button', { name: /对手/ }));
    await user.click(targetControls.getByRole('button', { name: '确认目标' }));
    expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({
      backendCommand: expect.objectContaining({ selectedIds: ['own-card-1', 'player-2'] }),
    }));
  });
});


it('shows the authoritative standard outcome through the actual local Session projection, including overflow', () => {
 const session=createHistoricalProjectionSession(); session.state.round={roundNumber:11,activePhase:'round_end',prioritySeat:1};
 session.state.players.forEach(p=>p.vp=10); session.runUntilHumanInputOrRoundEnd();
 const projected=projectSevenAuthoringSessionFixture(session);
 expect(projected.outcome?.kind).toBe('grail_overflow');
 render(<MatchTable fixture={projected} />);
 expect(screen.getByLabelText('正式对局结果')).toHaveTextContent('圣杯溢出：全员失败');
});


it('shows only the authorized deck bottom alongside the public deck count', () => {
  const projected = structuredClone(fixture);
  const eventDeck = projected.zones!.find(zone => zone.id === 'event_deck')!;
  const situationDeck = { id: 'situation_deck', label: '局势牌库', cardIds: [], count: 7, status: 'enabled' as const };
  projected.zones!.push(situationDeck);
  const { rerender } = render(<MatchTable fixture={projected} />);
  expect(screen.getByLabelText('事件牌库区')).toHaveTextContent('20');
  expect(screen.getByLabelText('局势牌库区')).toHaveTextContent('7');
  expect(screen.queryByLabelText('事件牌堆底')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('局势牌堆底')).not.toBeInTheDocument();

  eventDeck.bottomCard = { id: 'event.bottom', name: '盈月之仪' };
  Object.assign(situationDeck, { bottomCard: { id: 'situation.bottom', name: '转机' } });
  rerender(<MatchTable fixture={projected} />);
  expect(screen.getByLabelText('事件牌堆底')).toHaveTextContent('盈月之仪');
  expect(screen.getByLabelText('局势牌堆底')).toHaveTextContent('转机');
});

it('refreshes an open temporary attack inspection and closes it on server removal', async () => {
 const user = userEvent.setup();
 const projected = structuredClone(fixture);
 const id = 'temporary-attack-999';
 const name = '临时复制 · 动态魔术';
 projected.cards.push({
  instanceId:id,definitionId:'fixture.copy',name,cardType:'攻击区',cardRole:'combat_card',
  ownerLabel:'你',visibility:'公开',power:4,rulesSummaryZh:'复制服从当前印刷公式。',
 });
 projected.self.attackArea = [id];
 const {rerender} = render(<MatchTable fixture={projected}/>);
 await user.click(screen.getByRole('button',{name:`检视 ${name}`}));
 expect(screen.getByRole('dialog',{name})).toHaveTextContent('4');
 const updated = {...projected,cards:projected.cards.map(card=>card.instanceId===id?{...card,power:9}:card)};
 rerender(<MatchTable fixture={updated}/>);
 expect(screen.getByRole('dialog',{name})).toHaveTextContent('9');
 rerender(<MatchTable fixture={{...updated,cards:updated.cards.filter(card=>card.instanceId!==id),self:{...updated.self,attackArea:[]}}}/>);
 expect(screen.queryByRole('dialog',{name})).not.toBeInTheDocument();
});

it('uses projected true-name permission for a public physical card owner label', () => {
  const session = createHistoricalProjectionSession();
  const card = session.state.cards.find(c => c.ownerPlayerId === 'p2' && c.zone === 'hand')!;
  const trueName = session.pairings.find(p => p.playerId === 'p2')!.servant.name;
  card.zone = 'attack_area';
  card.visibility = { scope: 'public' };
  const label = (viewer: string) =>
    projectSevenAuthoringSessionFixture(session, viewer).cards.find(c => c.instanceId === card.instanceId)!.ownerLabel;
  expect(session.projectToClientState('p1').view.players.find(p => p.id === 'p2')?.servantPackage).toBeUndefined();
  expect(label('p1')).not.toContain(trueName);
  expect(label('p2')).toContain(trueName);

  const revealed = session.projectToClientState('p1');
  const projectedPlayer = revealed.view.players.find(p => p.id === 'p2')!;
  const stub = vi.spyOn(session, 'projectToClientState').mockReturnValue(revealed);
  try {
    projectedPlayer.servantPackage = { name: trueName } as NonNullable<typeof projectedPlayer.servantPackage>;
    expect(label('p1')).toContain(trueName);
  } finally {
    stub.mockRestore();
  }
});
