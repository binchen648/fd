import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import type { InspectableCard } from '../../state/playtest-fixture-loader';
import { projectRemoteRoomFixture } from '../../state/remote-room-fixture';
import { RemoteMatchRoomClient } from '../../state/match-room-client';
import { feedbackFace, interactionFace, targetChoiceLabel } from './target-choice-display';
import { resolveF05DSkillDisplayMeta } from './f05d/f05d-card-meta';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';
import { V3SeatPublicTokenStrip, V3SelfStatusTokenBar } from './f05b/V3TokenSystem';
import type { ProjectedPlayerToken } from './f05b/f05b-types';

function makeCard(overrides: Partial<InspectableCard>): InspectableCard {
  return {
    instanceId: 'card-1',
    definitionId: 'basic.strength.3',
    name: '力量攻击3',
    cardType: '手牌',
    cardRole: 'combat_card',
    zone: 'hand',
    ownerLabel: 'p2',
    visibility: '公开',
    rulesSummaryZh: '基础攻击',
    revealPolicy: '公开',
    ...overrides,
  };
}

describe('PR 1: BUG-004 / BUG-003 / BUG-002 & V3TokenSystem summaryZh', () => {
  describe('BUG-004: granted peek ("获准查看") visibility in interactionFace & feedbackFace', () => {
    it('recognizes "获准查看" for authorized viewer across all 4 private-peek scenarios while masking unauthorized/spectator views', () => {
      const waverHandPeek = makeCard({
        instanceId: 'waver-target-1',
        definitionId: 'basic.magecraft.4',
        name: '魔术攻击4',
        zone: 'hand',
        visibility: '获准查看',
      });
      const battlefieldHandPeek = makeCard({
        instanceId: 'bf-hand-1',
        definitionId: 'basic.agility.5',
        name: '敏捷攻击5',
        zone: 'hand',
        visibility: '获准查看',
      });
      const sameLocationSkillPeek = makeCard({
        instanceId: 'opp-skill-1',
        definitionId: 'servant.billy.skill.sc-billy-3',
        name: '快速拔枪',
        cardType: '技能区',
        cardRole: 'skill_effect',
        zone: 'skill',
        visibility: '获准查看',
      });
      const discardPeek = makeCard({
        instanceId: 'opp-discard-1',
        definitionId: 'basic.luck',
        name: '幸运',
        cardType: '弃牌',
        zone: 'discard',
        visibility: '获准查看',
      });
      const hiddenSecret = makeCard({
        instanceId: 'opp-hidden-1',
        definitionId: 'opp-hidden-1',
        name: '暗置卡',
        zone: 'hand',
        visibility: '暗置',
      });

      const cards = new Map<string, InspectableCard>(
        [waverHandPeek, battlefieldHandPeek, sameLocationSkillPeek, discardPeek, hiddenSecret].map((c) => [c.instanceId, c]),
      );

      // 1. Waver Investigation (waver.investigation): authorized viewer sees real face; spectator gets masked
      expect(interactionFace(waverHandPeek, 'p1')).toBe(waverHandPeek);
      expect(
        targetChoiceLabel(
          { id: waverHandPeek.instanceId, label: '魔术攻击4', kind: 'card', zone: 'hand' },
          0,
          cards,
          'p1',
          { id: 'dec-waver', controllerId: 'p1', abilityId: 'waver.investigation' },
        ),
      ).toBe('魔术攻击4');
      expect(interactionFace(waverHandPeek, undefined)).toBeUndefined();
      expect(
        targetChoiceLabel(
          { id: waverHandPeek.instanceId, label: '魔术攻击4', kind: 'card', zone: 'hand' },
          0,
          cards,
          undefined,
          { id: 'dec-waver', controllerId: 'p1', abilityId: 'waver.investigation' },
        ),
      ).toBe('暗置牌 1');

      // 2. same_battlefield_private_hand_return_v1
      expect(
        targetChoiceLabel(
          { id: battlefieldHandPeek.instanceId, label: '敏捷攻击5', kind: 'card', zone: 'hand' },
          0,
          cards,
          'p1',
          { id: 'dec-bf-return', controllerId: 'p1', abilityId: 'same_battlefield_private_hand_return_v1' },
        ),
      ).toBe('敏捷攻击5');

      // 3. sameLocationSkillChoices
      expect(
        targetChoiceLabel(
          { id: sameLocationSkillPeek.instanceId, label: '快速拔枪', kind: 'card', zone: 'skill' },
          0,
          cards,
          'p1',
          { id: 'dec-skill', controllerId: 'p1', abilityId: 'sameLocationSkillChoices' },
        ),
      ).toBe('快速拔枪');

      // 4. mayInspectOpponentDiscard -> choice & feedbackFace receipt
      expect(
        targetChoiceLabel(
          { id: discardPeek.instanceId, label: '幸运', kind: 'card', zone: 'discard' },
          0,
          cards,
          'p1',
          { id: 'dec-discard', controllerId: 'p1', abilityId: 'pepe.inspect-discard' },
        ),
      ).toBe('幸运');
      expect(feedbackFace({ cardInstanceId: discardPeek.instanceId }, cards, 'p1')).toBe(discardPeek);
      expect(feedbackFace({ cardInstanceId: discardPeek.instanceId }, cards, undefined)).toBeUndefined();

      // Anti-leakage: unauthorized hidden card NEVER leaks even if candidate.label has sensitive text
      expect(interactionFace(hiddenSecret, 'p1')).toBeUndefined();
      expect(
        targetChoiceLabel(
          { id: hiddenSecret.instanceId, label: '未授权宝具真名', kind: 'card', zone: 'hand' },
          2,
          cards,
          'p1',
          { id: 'dec-waver', controllerId: 'p1', abilityId: 'waver.investigation' },
        ),
      ).toBe('暗置牌 3');
      expect(feedbackFace({ cardInstanceId: hiddenSecret.instanceId }, cards, 'p1')).toBeUndefined();
    });
  });

  describe('BUG-003: peekedHiddenEvents inspector renders authorized displayCard without polluting cardsById', () => {
    it('opens V3CardInspector with real peeked hidden event details instead of hidden-event placeholder', () => {
      const room = createMatchRoom({
        roomId: 'pr1-peeked-event',
        hostClientId: 'host',
        hostName: '房主',
        seed: 20260911,
      });
      room.selectSeat('host', 1);
      room.manageBotSeat('host', 'fill_all');
      room.startMatch('host');
      const view = structuredClone(room.getProjection('host'));
      const match = view.match!;
      const hiddenKey = 'hidden-event:shinto:0';
      match.currentEventPlacements = [
        { key: hiddenKey, locationId: 'shinto', visibility: 'hidden' },
      ];
      match.peekedHiddenEvents = [
        {
          key: hiddenKey,
          locationId: 'shinto',
          definitionId: 'event.secret.test-ritual',
          name: '秘仪·冬木密约',
          rulesText: '战斗结算后，胜者额外获得 2 点魔力。',
          poolVp: 3,
        },
      ];

      // Confirm cardsById itself still holds the hidden-event placeholder (never polluted)
      const projectedFixture = projectRemoteRoomFixture(view)!;
      const rawPlaceholder = projectedFixture.cards.find((c) => c.instanceId === `board-placement:${hiddenKey}`);
      expect(rawPlaceholder).toMatchObject({ definitionId: 'hidden-event', visibility: '暗置' });

      const client = new RemoteMatchRoomClient({
        clientId: 'host',
        reconnectToken: '',
        roomId: view.roomId,
        httpBaseUrl: '',
        wsBaseUrl: '',
      });
      client.connected = true;
      client.projection = view;
      vi.spyOn(client, 'send').mockImplementation(() => {});
      vi.spyOn(client, 'subscribe').mockImplementation(() => () => {});

      const { unmount } = render(
        <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
      );

      const eventBtn = screen.getByRole('button', { name: /秘仪·冬木密约（暗置·仅你可见）/ });
      fireEvent.click(eventBtn);

      const dialog = screen.getByRole('dialog', { name: /检视卡牌：秘仪·冬木密约/ });
      expect(within(dialog).getByText('秘仪·冬木密约')).toBeInTheDocument();
      expect(within(dialog).getByText(/战斗结算后，胜者额外获得 2 点魔力。/)).toBeInTheDocument();
      expect(within(dialog).queryByText('此牌当前为暗置未公开状态，公开前不展示卡面与规则内容。')).toBeNull();
      unmount();
    });
  });

  describe('BUG-002: f05d-card-meta symmetric 0 cost / 0 power without playKind', () => {
    it('preserves 费 0 and 威 0 on playable skill/NP cards lacking playKind, while never tagging ability_only passives', () => {
      const zeroCostNp = makeCard({
        instanceId: 'tesla-s2',
        definitionId: 'servant.tesla.skill.sc-tesla-2',
        name: '人类神话·雷电降临',
        cardType: '技能区',
        cardRole: 'skill_effect',
        zone: 'skill',
        playKind: undefined,
        cost: 0,
        power: 3,
        keywords: ['宝具'],
      });
      const zeroCostOzyNp = makeCard({
        instanceId: 'ozy-s3',
        definitionId: 'servant.ozymandias.skill.sc-ozymandias-3',
        name: '丹德拉大电球',
        cardType: '技能区',
        cardRole: 'skill_effect',
        zone: 'skill',
        playKind: undefined,
        cost: 0,
        power: 8,
        keywords: ['特殊', '宝具'],
      });
      const billyZeroBoth = makeCard({
        instanceId: 'billy-s3',
        definitionId: 'servant.billy.skill.sc-billy-3',
        name: '快速拔枪',
        cardType: '技能区',
        cardRole: 'skill_effect',
        zone: 'skill',
        playKind: undefined,
        cost: 0,
        power: 0,
        keywords: ['特殊'],
      });
      const ereshZeroBoth = makeCard({
        instanceId: 'eresh-s2',
        definitionId: 'servant.ereshkigal.skill.sc-ereshkigal-2',
        name: '冥界佑护',
        cardType: '技能区',
        cardRole: 'skill_effect',
        zone: 'skill',
        playKind: undefined,
        cost: 0,
        power: 0,
        keywords: ['特殊'],
      });
      const abilityOnlyPassive = makeCard({
        instanceId: 'achilles-s1',
        definitionId: 'servant.achilles.skill.sc-achilles-1',
        name: '勇者的不凋花',
        cardType: '技能区',
        cardRole: 'skill_effect',
        zone: 'skill',
        playKind: 'ability_only',
        cost: 0,
        power: 0,
        currentManaCost: 0,
        currentPower: 0,
        keywords: ['特殊'],
      });
      const remotePassiveMissingStats = makeCard({
        instanceId: 'remote-passive-1',
        definitionId: 'servant.achilles.skill.sc-achilles-1',
        name: '勇者的不凋花',
        cardType: '技能区',
        cardRole: 'skill_effect',
        zone: 'skill',
        playKind: undefined,
        cost: undefined,
        power: undefined,
        currentManaCost: 0,
        currentPower: 0,
        keywords: ['特殊'],
      });

      const opts = { group: 'servant' as const, isSpectator: false };
      expect(resolveF05DSkillDisplayMeta(zeroCostNp, [], opts)).toMatchObject({
        manaCostLabel: '费 0',
        powerLabel: '威 3',
      });
      expect(resolveF05DSkillDisplayMeta(zeroCostOzyNp, [], opts)).toMatchObject({
        manaCostLabel: '费 0',
        powerLabel: '威 8',
      });
      expect(resolveF05DSkillDisplayMeta(billyZeroBoth, [], opts)).toMatchObject({
        manaCostLabel: '费 0',
        powerLabel: '威 0',
      });
      expect(resolveF05DSkillDisplayMeta(ereshZeroBoth, [], opts)).toMatchObject({
        manaCostLabel: '费 0',
        powerLabel: '威 0',
      });

      // Boundary guard: pure ability_only or unprinted passive skills NEVER show 费 0 or 威 0
      expect(resolveF05DSkillDisplayMeta(abilityOnlyPassive, [], opts)).toMatchObject({
        manaCostLabel: null,
        powerLabel: null,
      });
      expect(resolveF05DSkillDisplayMeta(remotePassiveMissingStats, [], opts)).toMatchObject({
        manaCostLabel: null,
        powerLabel: null,
      });
    });
  });

  describe('V3TokenSystem: popover body renders token.summaryZh', () => {
    it('renders non-empty summaryZh in both self and seat popovers and omits empty summary rows cleanly', () => {
      const tokens: ProjectedPlayerToken[] = [
        {
          id: 'trauma.head',
          labelZh: '头部创伤',
          stacks: 1,
          tone: 'debuff',
          visibility: 'public',
          cleanup: 'permanent',
          summaryZh: '每次行动阶段结束时失去 1 点魔力。',
        },
        {
          id: 'plain.counter',
          labelZh: '无说明计数',
          stacks: 2,
          tone: 'neutral',
          visibility: 'public',
          cleanup: 'expire_at_round_end',
        },
      ];

      // 1. Self status bar overflow popover (maxVisible=1 triggers "+1" button)
      const selfView = render(<V3SelfStatusTokenBar rawTokens={tokens} ownerPlayerId="p1" maxVisible={1} />);
      fireEvent.click(screen.getByRole('button', { name: /展开其余 1 枚状态标记/ }));
      const selfDialog = screen.getByRole('dialog', { name: '全部本家状态标记' });
      expect(within(selfDialog).getByText('减益 · 永久持续')).toBeInTheDocument();
      expect(within(selfDialog).getByText('每次行动阶段结束时失去 1 点魔力。')).toBeInTheDocument();
      // Empty summaryZh must not produce blank summary nodes
      const selfSummaries = selfDialog.querySelectorAll('.v3-f05b-popover__summary');
      expect(selfSummaries.length).toBe(3); // 2 status texts + 1 summaryZh
      selfView.unmount();

      // 2. Opponent/seat public token strip popover (maxVisible=1 triggers "+1" button)
      const seatView = render(
        <V3SeatPublicTokenStrip rawTokens={tokens} ownerPlayerId="p2" playerLabel="对手" maxVisible={1} />,
      );
      fireEvent.click(screen.getByRole('button', { name: /展开 对手 其余 1 枚公开标记/ }));
      const seatDialog = screen.getByRole('dialog', { name: '对手 全部公开标记' });
      expect(within(seatDialog).getByText('减益 · 永久持续')).toBeInTheDocument();
      expect(within(seatDialog).getByText('每次行动阶段结束时失去 1 点魔力。')).toBeInTheDocument();
      const seatSummaries = seatDialog.querySelectorAll('.v3-f05b-popover__summary');
      expect(seatSummaries.length).toBe(3);
      seatView.unmount();
    });
  });
});
