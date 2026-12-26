import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import { RemoteMatchRoomClient } from '../../state/match-room-client';
import type { ClientInteractionWindow } from '../../state/playtest-fixture-loader';
import { V3PhaseAbilityPanel } from './V3PhaseAbilityPanel';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';

describe('V3 target group selector (PR 3)', () => {
  it('renders group tabs in V3PhaseAbilityPanel, filters candidates while preserving original indices, and hides tabs for single-group windows', () => {
    const chooseAction = {
      actionId: 'w1:0',
      kind: 'respond' as const,
      ownerPlayerId: 'p1',
      label: '确认选择',
      minTargets: 1,
      maxTargets: 2,
      backendCommand: { type: 'choose_target' as const, decisionId: 'w1', selectedIds: [] },
    };
    const multiGroupWin: ClientInteractionWindow = {
      id: 'w1',
      kind: 'target',
      title: '森罗万象：选择目标',
      controllerId: 'p1',
      min: 1,
      max: 2,
      candidates: [
        { id: 'c1', label: '力量 3', kind: 'card', groupKey: 'player:p1', groupLabel: '1号位 · 你' },
        { id: 'c2', label: '迅捷 2', kind: 'card', groupKey: 'player:p2', groupLabel: '2号位 · 凛' },
        { id: 'ev1', label: '事件（深山町）：寸土不让', kind: 'option', groupKey: 'events', groupLabel: '公开事件' },
      ],
      actions: [chooseAction],
    };

    const { container, rerender } = render(
      <V3PhaseAbilityPanel
        phaseLabel="行动阶段"
        viewerPlayerId="p1"
        availableActions={[]}
        interactionWindows={[multiGroupWin]}
        cardsById={new Map()}
        cardZoneLabelById={new Map()}
        onDispatchAction={vi.fn()}
        onInspectCard={vi.fn()}
      />,
    );

    const tabs = container.querySelectorAll<HTMLButtonElement>('.v3-target-group-tab');
    expect(Array.from(tabs).map(t => t.textContent)).toEqual([
      '全部 (3)',
      '1号位 · 你 (1)',
      '2号位 · 凛 (1)',
      '公开事件 (1)',
    ]);
    expect(container.querySelectorAll('.v3-cand-chip')).toHaveLength(3);

    // Filter to 2号位 · 凛 -> keeps original index "2"
    fireEvent.click(tabs[2]!);
    const filteredChips = container.querySelectorAll<HTMLButtonElement>('.v3-cand-chip');
    expect(filteredChips).toHaveLength(1);
    expect(filteredChips[0]?.querySelector('.table-choice-number')?.textContent).toBe('2');

    // Pick candidate in 2号位 · 凛 -> tab shows 已选1
    fireEvent.click(filteredChips[0]!);
    expect(container.querySelectorAll('.v3-target-group-tab')[2]?.textContent).toContain('已选1');

    // Click same tab again -> resets to 全部
    fireEvent.click(container.querySelectorAll('.v3-target-group-tab')[2]!);
    expect(container.querySelectorAll('.v3-cand-chip')).toHaveLength(3);

    // Single-group window -> no tabs rendered
    const singleGroupWin: ClientInteractionWindow = {
      ...multiGroupWin,
      id: 'w2',
      candidates: [
        { id: 'c1', label: '力量 3', kind: 'card', groupKey: 'player:p1', groupLabel: '1号位 · 你' },
        { id: 'c3', label: '魔术 4', kind: 'card', groupKey: 'player:p1', groupLabel: '1号位 · 你' },
      ],
      actions: [{ ...chooseAction, actionId: 'w2:0', backendCommand: { type: 'choose_target', decisionId: 'w2', selectedIds: [] } }],
    };
    rerender(
      <V3PhaseAbilityPanel
        phaseLabel="行动阶段"
        viewerPlayerId="p1"
        availableActions={[]}
        interactionWindows={[singleGroupWin]}
        cardsById={new Map()}
        cardZoneLabelById={new Map()}
        onDispatchAction={vi.fn()}
        onInspectCard={vi.fn()}
      />,
    );
    expect(container.querySelectorAll('.v3-target-group-tab')).toHaveLength(0);
    expect(container.querySelectorAll('.v3-cand-chip')).toHaveLength(2);
  });

  it('links .v3-opp-capsule and .v3-opp-capsule__tarot in V3SessionTable to target group selection', () => {
    const room = createMatchRoom({
      roomId: 'ROOM-TARGET-GROUPS',
      hostClientId: 'host',
      hostName: '房主',
      seed: 20261226,
    });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    const selfId = view.viewer.playerId!;
    const opp = match.view.players.find(p => p.id !== selfId)!;
    match.priorityPlayerId = selfId;
    match.phase = 'action';
    match.directives = [];

    const candidates = ['self-card-1', 'opp-card-1', 'situation:current'];
    const chooseLegal = {
      type: 'choose_target' as const,
      decisionId: 'group-dec:1:1',
      min: 1,
      max: 1,
      candidates,
    };
    match.view.legalActions = [chooseLegal];
    match.view.pendingDecision = { id: chooseLegal.decisionId, min: 1, max: 1, candidates };
    match.interactionWindows = [
      {
        id: chooseLegal.decisionId,
        kind: 'target',
        title: '选择目标',
        controllerId: selfId,
        min: 1,
        max: 1,
        candidates: [
          { id: 'self-card-1', label: '己方牌', kind: 'card', groupKey: `player:${selfId}`, groupLabel: '1号位 · 你' },
          { id: 'opp-card-1', label: '对手牌', kind: 'card', groupKey: `player:${opp.id}`, groupLabel: `${opp.seat}号位` },
          { id: 'situation:current', label: '当前局势', kind: 'option', groupKey: 'situation', groupLabel: '当前局势' },
        ],
        legalActions: [chooseLegal],
      },
    ];

    const client = new RemoteMatchRoomClient({
      clientId: 'host',
      reconnectToken: '',
      roomId: view.roomId,
      httpBaseUrl: '',
      wsBaseUrl: '',
    });
    client.connected = true;
    client.projection = view;
    vi.spyOn(client, 'subscribe').mockImplementation(() => () => {});

    const { container } = render(<V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />);

    const oppCapsule = container.querySelector<HTMLElement>(`.v3-opp-capsule[data-intel-trigger="${opp.id}"]`)!;
    const oppTarot = oppCapsule.querySelector<HTMLButtonElement>('.v3-opp-capsule__tarot')!;
    const nonGroupCapsule = container.querySelector<HTMLElement>(
      `.v3-opp-capsule[data-intel-trigger="${match.view.players.find(p => p.id !== selfId && p.id !== opp.id)!.id}"]`,
    )!;
    const nonGroupTarot = nonGroupCapsule.querySelector<HTMLButtonElement>('.v3-opp-capsule__tarot')!;
    expect(oppCapsule.classList.contains('is-target-group-selectable')).toBe(true);
    expect(oppTarot.classList.contains('is-target-group-selectable')).toBe(true);
    expect(oppTarot.getAttribute('aria-label')).toContain('筛选');
    expect(oppTarot.getAttribute('aria-label')).toContain('候选目标');
    expect(oppTarot.getAttribute('title')).toContain('筛选');
    expect(nonGroupTarot.classList.contains('is-target-group-selectable')).toBe(false);
    expect(nonGroupTarot.getAttribute('aria-label')).toContain('情报档案');
    expect(nonGroupTarot.getAttribute('title')).toContain('情报');
    expect(container.querySelectorAll('.v3-cand-chip')).toHaveLength(3);

    // Clicking .v3-opp-capsule filters panel to opp's group and activates breathing highlight
    fireEvent.click(oppCapsule);
    expect(oppCapsule.classList.contains('is-target-group-active')).toBe(true);
    expect(oppTarot.classList.contains('is-target-group-active')).toBe(true);
    expect(container.querySelectorAll('.v3-cand-chip')).toHaveLength(1);
    expect(container.querySelector('.v3-cand-chip .table-choice-number')?.textContent).toBe('2');

    // Clicking .v3-opp-capsule__tarot toggles back to all
    fireEvent.click(oppTarot);
    expect(oppCapsule.classList.contains('is-target-group-active')).toBe(false);
    expect(container.querySelectorAll('.v3-cand-chip')).toHaveLength(3);
  });

  it('highlights situation card and public event banner as selectable targets without highlighting hidden events', () => {
    const room = createMatchRoom({
      roomId: 'ROOM-4ZONE-HIGHLIGHT',
      hostClientId: 'host',
      hostName: '房主',
      seed: 20261226,
    });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    const selfId = view.viewer.playerId!;
    match.priorityPlayerId = selfId;
    match.phase = 'action';
    match.directives = [];

    match.currentSituation = {
      id: 'situation.angra_mainyu_substance',
      name: '安哥拉·曼纽的实质',
      rulesText: '魔术+1',
      manaRecovery: 1,
      effects: [],
      colorTokenAttribute: '力量',
    };
    match.currentEventPlacements = [
      {
        key: 'pub-ev-1',
        locationId: 'miyama_town',
        visibility: 'public',
        definitionId: 'event.moon_holy_grail.stand_firm',
        name: '寸土不让',
        poolVp: 2,
        colorTokenAttribute: '魔术',
      },
      {
        key: 'pub-ev-same-def-other-loc',
        locationId: 'magic_workshop',
        visibility: 'public',
        definitionId: 'event.moon_holy_grail.stand_firm',
        name: '寸土不让',
        poolVp: 1,
      },
      {
        key: 'hid-ev-1',
        locationId: 'shinto',
        visibility: 'hidden',
      },
    ];

    const selfSkillId = match.view.cards.find(c => c.ownerPlayerId === selfId && c.zone === 'skill')?.instanceId;
    const pubEvCandidate = 'event_placement:0:event.moon_holy_grail.stand_firm';
    const candidates = ['situation:current', pubEvCandidate, ...(selfSkillId ? [selfSkillId] : [])];
    const chooseLegal = {
      type: 'choose_target' as const,
      decisionId: '4zone-dec:1:1',
      min: 1,
      max: 1,
      candidates,
    };
    match.view.legalActions = [chooseLegal];
    match.view.pendingDecision = { id: chooseLegal.decisionId, min: 1, max: 1, candidates };
    match.interactionWindows = [
      {
        id: chooseLegal.decisionId,
        kind: 'target',
        title: '森罗万象：选择目标',
        controllerId: selfId,
        min: 1,
        max: 1,
        candidates: [
          { id: 'situation:current', label: '当前局势：安哥拉·曼纽的实质', kind: 'option', groupKey: 'situation', groupLabel: '当前局势' },
          { id: pubEvCandidate, label: '事件（深山町）：寸土不让', kind: 'option', groupKey: 'events', groupLabel: '公开事件' },
          ...(selfSkillId ? [{ id: selfSkillId, label: '己方技能', kind: 'card' as const, groupKey: `player:${selfId}`, groupLabel: '1号位 · 你' }] : []),
        ],
        legalActions: [chooseLegal],
      },
    ];

    const client = new RemoteMatchRoomClient({
      clientId: 'host',
      reconnectToken: '',
      roomId: view.roomId,
      httpBaseUrl: '',
      wsBaseUrl: '',
    });
    client.connected = true;
    client.projection = view;
    vi.spyOn(client, 'subscribe').mockImplementation(() => () => {});

    const { container } = render(<V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />);

    // 1. Situation button is selectable, has badge, and clicking toggles selection
    const sitBtn = container.querySelector<HTMLButtonElement>('.v3-situation-card-btn')!;
    expect(sitBtn.classList.contains('is-target-group-selectable')).toBe(true);
    expect(sitBtn.getAttribute('data-choice')).toBe('legal');
    expect(sitBtn.querySelector('.v3-color-token-badge')?.textContent).toBe('颜色·力量');

    fireEvent.click(sitBtn);
    expect(sitBtn.getAttribute('data-choice')).toBe('selected');
    expect(sitBtn.classList.contains('is-target-group-active')).toBe(true);

    // 2. Public event banner at miyama_town is selectable; same-definition event at magic_workshop and hidden event at shinto are NOT selectable
    const miyamaBanner = container.querySelector<HTMLButtonElement>('.v3-loc-card[data-location-id="miyama_town"] .v3-event-banner')!;
    const workshopBanner = container.querySelector<HTMLButtonElement>('.v3-loc-card[data-location-id="magic_workshop"] .v3-event-banner')!;
    const hidBanner = container.querySelector<HTMLButtonElement>('.v3-loc-card[data-location-id="shinto"] .v3-event-banner')!;
    expect(miyamaBanner.classList.contains('is-target-group-selectable')).toBe(true);
    expect(miyamaBanner.getAttribute('data-choice')).toBe('legal');
    expect(miyamaBanner.querySelector('.v3-color-token-badge')?.textContent).toBe('颜色·魔术');
    expect(workshopBanner.classList.contains('is-target-group-selectable')).toBe(false);
    expect(workshopBanner.getAttribute('data-choice')).toBeNull();
    expect(hidBanner.classList.contains('is-target-group-selectable')).toBe(false);
    expect(hidBanner.getAttribute('data-choice')).toBeNull();

    // Clicking public event banner selects it (replacing situation since max=1)
    fireEvent.click(miyamaBanner);
    expect(miyamaBanner.getAttribute('data-choice')).toBe('selected');
    expect(sitBtn.getAttribute('data-choice')).toBe('legal');

    // 3. Own visible skill card in V3UnifiedSkillGrid exposes data-choice="legal"
    if (selfSkillId) {
      const skillEl = container.querySelector<HTMLElement>(`.v3-f05d-skill-card[data-f05d-skill-card="${selfSkillId}"]`);
      if (skillEl) {
        expect(skillEl.getAttribute('data-choice')).toBe('legal');
      }
    }
  });
});
