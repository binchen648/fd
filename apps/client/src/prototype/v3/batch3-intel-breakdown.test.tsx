import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import type { MatchSessionLogEntry } from '@fd/rules/match-session';
import { RemoteMatchRoomClient } from '../../state/match-room-client';
import contentLibrary from '../../../../../data/generated/fd-playtest-v1.content-library.json';
import {
  classifyPowerModifierCategory,
  formatSixCategoryPowerBreakdown,
} from './effect-labels';
import { automaticJournalRows } from './f06a/journal-receipts';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';

function makeRoomClient(view: ReturnType<ReturnType<typeof createMatchRoom>['getProjection']>) {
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
  return client;
}

describe('Batch 3: Player Public Intel Drawer, 6-Category Power Breakdown, Role-Card Inspect & Source Attribution', () => {
  it('classifies all 6 power categories accurately and preserves authoritative effectivePower without recalculating', () => {
    expect(classifyPowerModifierCategory('terrain_3', 'location')).toBe('terrain');
    expect(classifyPowerModifierCategory('b2.terrain_1', 'rule')).toBe('terrain');
    expect(classifyPowerModifierCategory('event_bonus', 'event')).toBe('event');
    expect(classifyPowerModifierCategory('situation_buff', 'situation')).toBe('situation');
    expect(classifyPowerModifierCategory('total_power.command_spell', 'skill')).toBe('command_spell');
    expect(classifyPowerModifierCategory('total_power.command_spell_debuff', 'rule')).toBe('command_spell');
    // Real backend combat-resolver shape puts 'total_power.command_spell' in displayLabel while label is '<cardId>.total_power'
    expect(classifyPowerModifierCategory('p1.cs-1.total_power', 'skill', 'total_power.command_spell')).toBe('command_spell');
    expect(classifyPowerModifierCategory('p2.cs-2.total_power', 'skill', 'total_power.command_spell_debuff')).toBe('command_spell');
    expect(classifyPowerModifierCategory('total_power.self_buff', 'skill')).toBe('ability');

    const result = formatSixCategoryPowerBreakdown({
      basePower: 8,
      totalModifier: 10,
      // Deliberately distinct from 8 + 10 to prove frontend never recalculates effectivePower
      effectivePower: 0,
      modifiers: [
        { source: 'location', label: 'terrain_3', value: 3 },
        { source: 'event', label: 'event_power', displayLabel: '迦勒底 · 风暴', value: 2 },
        { source: 'situation', label: 'situation_power', displayLabel: '狂风骤雨', value: -1 },
        { source: 'skill', label: 'total_power.self_buff', value: 4 },
        { source: 'skill', label: 'p1.command-spell.total_power', displayLabel: 'total_power.command_spell', value: 2 },
      ],
    });

    expect(result.effectivePower).toBe(0);
    expect(result.categories.map((c) => [c.key, c.label, c.total])).toEqual([
      ['base', '基础威力', 8],
      ['terrain', '地利', 3],
      ['event', '事件修正', 2],
      ['situation', '局势修正', -1],
      ['ability', '玩家能力', 4],
      ['command_spell', '令咒', 2],
    ]);

    expect(result.detailLines).toEqual([
      '基础威力 8',
      '地利 +3',
      '事件修正 +2（迦勒底·风暴 +2）',
      '局势修正 -1（狂风骤雨 -1）',
      '玩家能力 +4（自身效果加战 +4）',
      '令咒 +2（令咒加战 +2）',
      '合计 0',
    ]);
    // Every detail line must be free of the TablePower split delimiter
    for (const line of result.detailLines) {
      expect(line).not.toContain(' · ');
    }

    const terrainExcluded = formatSixCategoryPowerBreakdown(
      { basePower: 4, totalModifier: 0, effectivePower: 4, modifiers: [] },
      { terrainExcluded: true },
    );
    expect(terrainExcluded.detailLines).toEqual([
      '基础威力 4',
      '地利 0（当前未计入）',
      '合计 4',
    ]);
  });

  it('opens player public intel drawer on seat click, shows face-up skills + 6-category breakdown, and hides face-down opponent skills', () => {
    const room = createMatchRoom({ roomId: 'ROOM-B3-INTEL', hostClientId: 'host', hostName: '房主', seed: 20261225 });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const matchView = view.match!.view;
    const selfId = view.viewer.playerId!;
    const opp = matchView.players.find((p) => p.id !== selfId)!;

    // Pick real catalog definitions directly from the published content library so knownKind() resolves naturally
    const catalogEntries = Object.entries(
      contentLibrary.rules.cards as Record<string, { cardType: string; name: string }>,
    );
    const masterSkillEntry = catalogEntries.find(([, card]) => card.cardType === 'master_skill')!;
    const servantSkillEntries = catalogEntries.filter(([, card]) => card.cardType === 'servant_skill');
    const [masterSkillDefId, masterSkillInfo] = masterSkillEntry;
    const [publicServantDefId, publicServantInfo] = servantSkillEntries[0]!;
    const [secretServantDefId, secretServantInfo] =
      servantSkillEntries.find(([, card]) => card.name !== publicServantInfo.name) ?? servantSkillEntries[1]!;

    matchView.cards.push(
      {
        instanceId: 'opp-public-servant-skill',
        definitionId: publicServantDefId,
        zone: 'skill',
        faceDown: false,
        publiclyVisible: true,
        ownerPlayerId: opp.id,
        controllerPlayerId: opp.id,
        exhausted: false,
      } as never,
      {
        instanceId: 'opp-public-master-skill',
        definitionId: masterSkillDefId,
        zone: 'skill',
        faceDown: false,
        publiclyVisible: true,
        ownerPlayerId: opp.id,
        controllerPlayerId: opp.id,
        exhausted: false,
      } as never,
      {
        instanceId: 'opp-hidden-secret-skill',
        definitionId: secretServantDefId,
        zone: 'skill',
        faceDown: true,
        publiclyVisible: false,
        ownerPlayerId: opp.id,
        controllerPlayerId: opp.id,
        exhausted: false,
      } as never,
    );
    matchView.battlePowerBreakdownsByPlayer = {
      ...(matchView.battlePowerBreakdownsByPlayer ?? {}),
      [opp.id]: {
        basePower: 5,
        totalModifier: 4,
        effectivePower: 9,
        modifiers: [
          { source: 'location' as const, label: 'terrain_3', value: 3 },
          { source: 'event' as const, label: 'event_boost', displayLabel: '地脉涌动', value: 1 },
        ],
      },
    };

    const client = makeRoomClient(view);
    const { container, unmount } = render(
      <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
    );

    const oppCapsule = container.querySelector<HTMLElement>(`.v3-opp-capsule[data-intel-trigger="${opp.id}"]`);
    expect(oppCapsule).not.toBeNull();

    // Clicking nested interactive controls inside the seat capsule (e.g. master name button) must NOT open the intel drawer
    const masterNameBtn = oppCapsule!.querySelector<HTMLButtonElement>('.v3-opp-capsule__name');
    if (masterNameBtn) {
      fireEvent.click(masterNameBtn);
      expect(screen.queryByRole('dialog', { name: '当期公开情报档案' })).toBeNull();
      const closeInspectorBtn = screen.queryByRole('button', { name: '关闭卡牌检视' });
      if (closeInspectorBtn) fireEvent.click(closeInspectorBtn);
    }

    fireEvent.click(oppCapsule!);

    const dialog = screen.getByRole('dialog', { name: '当期公开情报档案' });
    const skillsSection = dialog.querySelector('[data-intel-section="public-skills"]')!;
    expect(skillsSection).not.toBeNull();
    const skillButtons = within(skillsSection as HTMLElement).getAllByRole('button');
    // Both face-up Master and Servant skills appear
    expect(skillButtons.length).toBeGreaterThanOrEqual(2);
    expect(skillsSection.textContent).toContain(masterSkillInfo.name);
    expect(skillsSection.textContent).toContain(publicServantInfo.name);
    expect(skillsSection.textContent).toContain('御主技能');
    expect(skillsSection.textContent).toContain('从者技能');

    // Privacy redline reverse assertion: face-down opponent skill must NEVER leak
    expect(dialog.textContent).not.toContain(secretServantInfo.name);
    expect(skillsSection.textContent).not.toContain('opp-hidden-secret-skill');

    // Six-category power breakdown section displays all 6 categories + authoritative total
    const powerSection = dialog.querySelector('[data-intel-section="power-breakdown"]')!;
    expect(powerSection).not.toBeNull();
    expect(powerSection.textContent).toContain('合计 9');
    for (const key of ['base', 'terrain', 'event', 'situation', 'ability', 'command_spell']) {
      expect(powerSection.querySelector(`[data-power-category="${key}"]`)).not.toBeNull();
    }

    // Clicking a face-up skill card inside the drawer opens V3CardInspector
    fireEvent.click(skillButtons[0]!);
    const inspector = screen.getByRole('dialog', { name: /^检视卡牌：/ });
    expect(inspector).toBeTruthy();
    unmount();
  });

  it('opens V3CardInspector for temporary remote role-card-servant without auto-closing (PR #882 F-02 carry-over)', () => {
    const room = createMatchRoom({ roomId: 'ROOM-B3-ROLE', hostClientId: 'host', hostName: '房主', seed: 20261226 });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const client = makeRoomClient(view);

    const { container, unmount } = render(
      <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
    );

    const servantPill = container.querySelector<HTMLButtonElement>('.v3-f05d-id-pill.is-servant');
    expect(servantPill).not.toBeNull();
    fireEvent.click(servantPill!);

    const inspector = screen.getByRole('dialog', { name: /^检视卡牌：/ });
    expect(inspector).toBeTruthy();
    expect(inspector.textContent).toContain('从者主卡');
    unmount();
  });

  it('blocks temporary private role-card-servant inspection in spectator view', () => {
    const room = createMatchRoom({ roomId: 'ROOM-B3-SPEC', hostClientId: 'host', hostName: '房主', seed: 20261227 });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    view.viewer.role = 'spectator';
    view.viewer.playerId = undefined;
    const client = makeRoomClient(view);

    const { container, unmount } = render(
      <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
    );

    const servantPill = container.querySelector<HTMLButtonElement>('.v3-f05d-id-pill.is-servant');
    if (servantPill) {
      fireEvent.click(servantPill);
    }
    expect(screen.queryByRole('dialog', { name: /^检视卡牌：/ })).toBeNull();
    unmount();
  });

  it('preserves named automatic resource sources and falls back to safe Chinese category labels without leaking raw ids', () => {
    const ctx = {
      playerLabelById: new Map([
        ['p1', '甲'],
        ['p2', '乙'],
      ]),
      locationLabelById: new Map([['shinto', '新都']]),
      cardsById: new Map(),
    };

    const log: MatchSessionLogEntry = {
      id: 'log-b3-sources',
      round: 2,
      phase: 'action',
      type: 'automatic_settlement',
      message: '',
      payload: {
        automaticFacts: [
          {
            id: 'named-sit',
            stage: 'situation',
            source: { kind: 'situation', id: 's1', name: '魔力回流' },
            playerId: 'p1',
            audience: 'public',
            change: { kind: 'resource', resource: 'mana', before: 4, after: 5, delta: 1 },
          },
          {
            id: 'unnamed-event',
            stage: 'action',
            source: { kind: 'event', id: 'secret_internal_event_id' },
            playerId: 'p1',
            audience: 'public',
            change: { kind: 'resource', resource: 'mana', before: 5, after: 7, delta: 2 },
          },
          {
            id: 'unnamed-ability-owned',
            stage: 'action',
            source: { kind: 'ability', id: 'secret_servant_skill_99' },
            sourceOwnerPlayerId: 'p1',
            playerId: 'p2',
            audience: 'public',
            change: { kind: 'resource', resource: 'vp', before: 3, after: 5, delta: 2 },
          },
          {
            id: 'unnamed-ability-anon',
            stage: 'battle',
            source: { kind: 'ability', id: 'hidden_ability_xyz' },
            playerId: 'p2',
            audience: 'public',
            change: { kind: 'resource', resource: 'power', before: 2, after: 5, delta: 3 },
          },
          {
            id: 'unnamed-seal',
            stage: 'action',
            source: { kind: 'command_spell', id: 'cs_raw_1' },
            playerId: 'p1',
            audience: 'public',
            change: { kind: 'resource', resource: 'mana', before: 7, after: 9, delta: 2 },
          },
        ],
      },
    };

    const rows = automaticJournalRows(log, ctx);
    expect(rows.map((r) => r.message)).toEqual([
      '《魔力回流》 · 魔力 +1',
      '事件效果 · 魔力 +2',
      '甲的能力 · 战果 +2',
      '玩家能力 · 威力 +3',
      '令咒效果 · 魔力 +2',
    ]);

    // Reverse privacy assertion: raw internal source IDs never appear in user-visible messages
    const serialized = JSON.stringify(rows);
    expect(serialized).not.toContain('secret_internal_event_id');
    expect(serialized).not.toContain('secret_servant_skill_99');
    expect(serialized).not.toContain('hidden_ability_xyz');
    expect(serialized).not.toContain('cs_raw_1');
  });
});
