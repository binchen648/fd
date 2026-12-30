import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMatchRoom, type MatchRoomProjection } from '@fd/rules/match-room';
import { MobileLandscapeShell } from '../../components/MobileLandscapeShell';
import { RemoteMatchRoomClient, type RemoteRoomListener } from '../../state/match-room-client';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';
import { V3CardInspector } from './V3SessionTable';
import { V3UnifiedSkillGrid } from './f05d/V3UnifiedSkillGrid';

const FIXED_MASTER_IDS = [
  'master.waver',
  'master.shirou-emiya',
  'master.sieg',
  'master.celenike',
  'master.amakusa',
  'master.maiya',
  'master.peperoncino',
];

const FIXED_SERVANT_IDS = [
  'servant.sitonai',
  'servant.saber',
  'servant.drake',
  'servant.diarmuid',
  'servant.amakusa',
  'servant.shuten',
  'servant.kagetora',
];

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height });
  Object.defineProperty(window, 'visualViewport', { configurable: true, writable: true, value: undefined });
}

function makeRoomProjection(opts?: { withDecision?: boolean; withMoonHolyGrail?: boolean }): MatchRoomProjection {
  const room = createMatchRoom({
    roomId: 'ROOM-MOBILE-P2A',
    hostClientId: 'host',
    hostName: '房主',
    seed: 20261228,
    startingMasterIds: FIXED_MASTER_IDS,
    startingServantIds: FIXED_SERVANT_IDS,
  });
  room.selectSeat('host', 1);
  room.manageBotSeat('host', 'fill_all');
  room.startMatch('host');
  const projection = structuredClone(room.getProjection('host')) as MatchRoomProjection;
  const viewerId = projection.viewer.playerId!;
  const match = projection.match!;
  match.phase = 'battle';
  match.priorityPlayerId = viewerId;
  match.directives = [];
  match.view.phase = 'battle';

  if (opts?.withMoonHolyGrail) {
    match.view.terrainSlots = {
      ...match.view.terrainSlots,
      moon_holy_grail: { bonuses: [3, 1], occupants: [null, null] },
    };
  }

  if (opts?.withDecision) {
    const chooseLegal = {
      type: 'choose_target' as const,
      decisionId: 'dec-portrait-1',
      candidates: ['opt_alpha', 'opt_beta'],
      min: 1,
      max: 1,
    };
    match.view.pendingDecision = {
      id: chooseLegal.decisionId,
      candidates: chooseLegal.candidates,
      min: 1,
      max: 1,
    };
    match.view.legalActions = [chooseLegal];
    match.interactionWindows = [
      {
        id: chooseLegal.decisionId,
        kind: 'target',
        title: '竖屏响应选择',
        controllerId: viewerId,
        min: 1,
        max: 1,
        candidates: [
          { id: 'opt_alpha', label: '选项甲', kind: 'option' },
          { id: 'opt_beta', label: '选项乙', kind: 'option' },
        ],
        legalActions: [chooseLegal],
      },
    ];
  } else {
    match.view.pendingDecision = undefined;
    match.interactionWindows = [];
  }
  return projection;
}

function makeClient(projection: MatchRoomProjection) {
  const client = new RemoteMatchRoomClient({
    clientId: 'host',
    reconnectToken: '',
    roomId: projection.roomId,
    httpBaseUrl: '',
    wsBaseUrl: '',
  });
  client.connected = true;
  client.projection = projection;
  const send = vi.spyOn(client, 'send').mockImplementation(() => {});
  vi.spyOn(client, 'subscribe').mockImplementation(() => () => {});
  return { client, send };
}

afterEach(() => {
  setViewport(1280, 720);
  vi.restoreAllMocks();
});

describe('P2-A Mobile Native Responsive Tabletop, Dynamic Locations & Portrait Actionable Response', () => {
  it('enables 1:1 native mobile table layout (no transform: scale), switches dock tabs with 0 commands, and preserves desktop', () => {
    setViewport(852, 393);
    const projection = makeRoomProjection();
    const { client, send } = makeClient(projection);

    const { unmount } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    const stage = document.querySelector('.fd-mobile-stage') as HTMLElement;
    expect(stage.getAttribute('data-mobile-scaled')).toBe('false');
    expect(stage.getAttribute('data-mobile-scale')).toBe('1');
    expect(stage.getAttribute('data-mobile-native-table')).toBe('true');

    const root = document.querySelector('.v3-table-root') as HTMLElement;
    expect(root.getAttribute('data-mobile-native-layout')).toBe('true');
    expect(root.getAttribute('data-mobile-dock-tab')).toBe('hand');

    expect(root.getAttribute('data-phone-dock')).toBe('normal');
    fireEvent.click(screen.getByText(/收起$/, {selector: '.mt-handle'}));
    expect(root.getAttribute('data-phone-dock')).toBe('folded');
    // Switch through all 4 dock tabs: 0 game commands dispatched
    fireEvent.click(screen.getByTestId('mobile-tab-skills'));
    expect(root.getAttribute('data-phone-dock')).toBe('large');
    expect(root.getAttribute('data-mobile-dock-tab')).toBe('skills');
    expect(root.getAttribute('data-mobile-drawer')).toBe('closed');
    fireEvent.click(screen.getByTestId('mobile-tab-master'));
    expect(root.getAttribute('data-mobile-dock-tab')).toBe('master');
    fireEvent.click(screen.getByTestId('mobile-tab-log'));
    expect(root.getAttribute('data-mobile-drawer')).toBe('open');
    fireEvent.click(screen.getByTestId('mobile-tab-hand'));
    expect(root.getAttribute('data-mobile-dock-tab')).toBe('hand');
    expect(root.getAttribute('data-mobile-drawer')).toBe('closed');
    expect(send).not.toHaveBeenCalled();

    unmount();

    // Desktop (1440x900) has zero mobile native layout attributes or dock tabs
    setViewport(1440, 900);
    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    const desktopRoot = document.querySelector('.v3-table-root') as HTMLElement;
    expect(desktopRoot.getAttribute('data-mobile-native-layout')).toBeNull();
    expect(desktopRoot.querySelector('.mt-tray')).toBeNull();
    expect(desktopRoot.querySelector('[data-f05d-col=staging-action]')).toBeTruthy();
    expect(screen.queryByTestId('mobile-dock-tabs')).toBeNull();
  });

  it('folds on handoff and surfaces a private choice during another seat’s turn', () => {
    setViewport(874, 402);
    const mine = makeRoomProjection();
    const waiting = structuredClone(mine);
    const choosing = makeRoomProjection({ withDecision: true });
    const other = mine.seats.find(s => s.playerId && s.playerId !== mine.viewer.playerId)!.playerId!;
    waiting.match!.priorityPlayerId = choosing.match!.priorityPlayerId = other;
    const { client, send } = makeClient(mine);
    const table = (projection: MatchRoomProjection) => {
      client.projection = projection;
      return <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>;
    };
    const { rerender } = render(table(mine));
    const dock = () => document.querySelector('.v3-table-root')?.getAttribute('data-phone-dock');
    expect(dock()).toBe('normal');
    rerender(table(waiting));
    expect(dock()).toBe('folded');
    rerender(table(choosing));
    expect(screen.getByRole('button', { name: /选项甲/ })).toBeTruthy();
    rerender(table(waiting));
    expect(dock()).toBe('folded');
    rerender(table(mine));
    expect(dock()).toBe('normal');
    expect(send).not.toHaveBeenCalled();
  });

  it.each([2, 0])('keeps %i contest seals distinct from zero normal seals in the phone summary', remaining => {
    setViewport(874, 402);
    const projection = makeRoomProjection();
    const view = projection.match!.view;
    const me = view.players.find(p => p.id === projection.viewer.playerId)!;
    me.commandSpells = 0;
    view.contestSeals = { remaining, max: 3 };
    const { client } = makeClient(projection);
    render(<MobileLandscapeShell>
      <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
    </MobileLandscapeShell>);
    for (const tab of ['hand', 'skills', 'master']) {
      fireEvent.click(screen.getByTestId('mobile-tab-' + tab));
      const profile = document.querySelector('.mt-profile')!;
      expect(profile.textContent).toContain('争夺令咒 ' + remaining + '/3');
      expect(profile.querySelector('.mt-seals')?.textContent).toBe('令咒 0');
    }
  });

  it('does not attach owner counters to the spectator fallback profile', () => {
    setViewport(874, 402);
    const projection = makeRoomProjection();
    projection.viewer.role = 'spectator';
    projection.match!.view.contestSeals = { remaining:2, max:3 };
    const { client } = makeClient(projection);
    render(<MobileLandscapeShell>
      <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
    </MobileLandscapeShell>);
    expect(document.querySelector('.mt-profile')).toBeTruthy();
    expect(document.querySelector('.mt-counters')).toBeNull();
    expect(screen.queryByText(/争夺令咒 2\/3/)).toBeNull();
  });

  it('shows projected player counters across phone tabs without mixing in other seats', () => {
    setViewport(667, 375);
    const projection = makeRoomProjection();
    const players = projection.match!.view.players;
    const base = { cleanup:'permanent', tone:'buff', visibility:'owner_only' } as const;
    players.find(p => p.id === projection.viewer.playerId)!.tokens = [
      {...base, id:'xiangyu.reaction', labelZh:'反应', stacks:0},
      {...base, id:'tokiomi.burn', labelZh:'燃烧', stacks:2, tone:'debuff', visibility:'public'},
      {...base, id:'mark.musashi.wheels', labelZh:'五轮', stacks:2, visibility:'public'},
    ];
    players.find(p => p.id !== projection.viewer.playerId)!.tokens = [
      {...base, id:'mark.suzuka.wisdom', labelZh:'才智', stacks:4, visibility:'public'},
    ];
    const { client } = makeClient(projection);
    render(<MobileLandscapeShell>
      <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
    </MobileLandscapeShell>);
    fireEvent.click(screen.getByTestId('mobile-tab-skills'));
    const text = document.querySelector('.mt-profile')!.textContent;
    expect(text).toContain('反应 ×0');
    expect(text).toContain('五轮 ×2');
    expect(text).toContain('燃烧 ×2');
    expect(text).not.toContain('才智');
    expect(text).not.toContain('争夺令咒');
  });

  it('keeps one live staging tray across phone tabs and dispatches a single confirmation', () => {
    setViewport(874, 402);
    const projection = makeRoomProjection();
    const view = projection.match!.view;
    const playerId = projection.viewer.playerId!;
    const card = view.cards.find(c => c.ownerPlayerId === playerId && c.zone === 'hand')!;
    view.stagedAttacks = [{ playerId, cards: [{ type: 'play_card', cardInstanceId: card.instanceId, faceDown: true }] }];
    view.legalActions = [{ type: 'confirm_staged_attack' }, { type: 'cancel_staged_attack' }];
    const { client, send } = makeClient(projection);
    render(<MobileLandscapeShell>
      <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
    </MobileLandscapeShell>);
    for (const tab of ['hand', 'skills', 'master']) {
      fireEvent.click(screen.getByTestId('mobile-tab-' + tab));
      expect(document.querySelectorAll('.v3-commit-tray')).toHaveLength(1);
      expect(screen.getByTestId('mobile-action-cancel-staged')).toBeTruthy();
      expect(screen.queryByTestId('mobile-dock-quick-action')).toBeNull();
      expect(document.querySelector('.mt-cards small')?.textContent).toBe('暗置');
    }
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('mobile-action-confirm-staged'));
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(send.mock.calls[0])).toContain('confirm_staged_attack');
  });

  it('dynamically renders 5 locations when moon_holy_grail is enabled without creating a dangling ground connector', () => {
    setViewport(640, 360);
    const projection = makeRoomProjection({ withMoonHolyGrail: true });
    const { client } = makeClient(projection);

    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    const locCards = document.querySelectorAll('.v3-loc-card');
    expect(locCards.length).toBe(5);
    expect(document.querySelector('.v3-live-moon-row')).not.toBeNull();
    // 4 ground locations have exactly 3 connectors; moon_holy_grail never adds a dangling 4th connector
    expect(document.querySelectorAll('.v3-move-connector').length).toBe(3);
  });

  it('portrait mode (393x852) suppresses rotate blocker and renders actionable response sheet when a decision window is active', () => {
    setViewport(393, 852);
    const projection = makeRoomProjection({ withDecision: true });
    const { client, send } = makeClient(projection);

    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    // Blocking rotate overlay MUST be suppressed while actionable response is open
    expect(screen.queryByRole('dialog', { name: '横屏游玩提示' })).toBeNull();

    const overlayRoot = document.querySelector('[data-mobile-overlay-root="true"]')!;
    const portraitSheet = screen.getByTestId('mobile-portrait-response-sheet');
    expect(overlayRoot.contains(portraitSheet)).toBe(true);
    expect(portraitSheet.textContent).toContain('竖屏响应选择');

    // Select candidate 0 and confirm -> dispatches exactly 1 choose_target command
    const confirmBtn = screen.getByTestId('portrait-action-confirm') as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    fireEvent.click(screen.getByTestId('portrait-choice-0'));
    expect(confirmBtn.disabled).toBe(false);

    fireEvent.click(confirmBtn);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toMatchObject({
      type: 'client:dispatch_command',
      command: { type: 'choose_target', decisionId: 'dec-portrait-1', selectedIds: ['opt_alpha'] },
    });
  });

  it('portrait response sheet enforces composite-prefix & playBudget guards and suppresses sheet for shroud/spectator windows', () => {
    setViewport(393, 852);
    // 1. Duplicate composite prefix & over-budget blocked
    const proj = makeRoomProjection({ withDecision: true });
    const viewerId = proj.viewer.playerId!;
    const chooseComposite = {
      type: 'choose_target' as const,
      decisionId: 'dec-composite',
      candidates: ['c1::zoneA', 'c1::zoneB', 'c2::zoneA'],
      min: 1,
      max: 2,
    };
    proj.match!.view.pendingDecision = {
      id: chooseComposite.decisionId,
      candidates: chooseComposite.candidates,
      min: 1,
      max: 2,
      playBudget: { mana: 3, costs: { 'c1::zoneA': 1, 'c1::zoneB': 1, 'c2::zoneA': 5 } },
    };
    proj.match!.view.legalActions = [chooseComposite];
    proj.match!.interactionWindows = [
      {
        id: chooseComposite.decisionId,
        kind: 'target',
        title: '复合选择窗口',
        controllerId: viewerId,
        min: 1,
        max: 2,
        candidates: [
          { id: 'c1::zoneA', label: '牌1·区A', kind: 'option' },
          { id: 'c1::zoneB', label: '牌1·区B', kind: 'option' },
          { id: 'c2::zoneA', label: '牌2·区A', kind: 'option' },
        ],
        legalActions: [chooseComposite],
      },
    ];
    const { client } = makeClient(proj);
    const { unmount } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={proj} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    const confirmBtn = screen.getByTestId('portrait-action-confirm') as HTMLButtonElement;
    // Budget & per-candidate cost suffixes are shown in full in portrait sheet
    expect(screen.getByTestId('portrait-play-budget').textContent).toContain('0 / 3');
    expect(screen.getByTestId('portrait-choice-0').textContent).toContain('1 魔');
    expect(screen.getByTestId('portrait-choice-2').textContent).toContain('5 魔');
    // Select c1::zoneA -> valid (cost 1 <= 3)
    fireEvent.click(screen.getByTestId('portrait-choice-0'));
    expect(screen.getByTestId('portrait-play-budget').textContent).toContain('1 / 3');
    expect(screen.getByTestId('portrait-choice-0').getAttribute('aria-pressed')).toBe('true');
    expect(confirmBtn.disabled).toBe(false);
    // Select c1::zoneB (same composite prefix c1::) -> mutually replaces c1::zoneA instead of duplicating prefix
    fireEvent.click(screen.getByTestId('portrait-choice-1'));
    expect(screen.getByTestId('portrait-choice-0').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('portrait-choice-1').getAttribute('aria-pressed')).toBe('true');
    expect(confirmBtn.disabled).toBe(false);
    // Deselect and select c2::zoneA (cost 5 > mana 3) -> over-budget disabled!
    fireEvent.click(screen.getByTestId('portrait-action-clear'));
    fireEvent.click(screen.getByTestId('portrait-choice-2'));
    expect(confirmBtn.disabled).toBe(true);
    unmount();

    // 2. Shroud penalty window does NOT suppress rotate blocker or open empty portrait sheet
    const shroudProj = makeRoomProjection({ withDecision: true });
    const shroudLegal = {
      type: 'choose_target' as const,
      decisionId: 'dec-shroud',
      candidates: ['c1::penalty:1', 'c1::penalty:2'],
      min: 1,
      max: 1,
    };
    shroudProj.match!.view.pendingDecision = {
      id: shroudLegal.decisionId,
      candidates: shroudLegal.candidates,
      min: 1,
      max: 1,
    };
    shroudProj.match!.view.legalActions = [shroudLegal];
    shroudProj.match!.interactionWindows = [
      {
        id: shroudLegal.decisionId,
        kind: 'target',
        title: '遮蔽惩罚',
        controllerId: viewerId,
        min: 1,
        max: 1,
        candidates: [
          { id: 'c1::penalty:1', label: '1', kind: 'option' },
          { id: 'c1::penalty:2', label: '2', kind: 'option' },
        ],
        legalActions: [shroudLegal],
      },
    ];
    const { client: shroudClient } = makeClient(shroudProj);
    const { unmount: unmountShroud } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={shroudProj} remoteClient={shroudClient} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    expect(screen.queryByTestId('mobile-portrait-response-sheet')).toBeNull();
    expect(screen.getByRole('dialog', { name: '横屏游玩提示' })).toBeTruthy();
    unmountShroud();

    // 3. Spectator NEVER gets portrait actionable response sheet
    const specProj = makeRoomProjection({ withDecision: true });
    specProj.viewer.role = 'spectator';
    specProj.viewer.playerId = undefined;
    const { client: specClient } = makeClient(specProj);
    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={specProj} remoteClient={specClient} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    expect(screen.queryByTestId('mobile-portrait-response-sheet')).toBeNull();
  });

  it('renders full 1807-char inspector rules & full-text mobile rejection banner without truncation', () => {
    setViewport(640, 360);
    // 1. Extreme 1807-char rules text + 21-char name in V3CardInspector inside MobileOverlayRoot
    const tailMarker = '【末尾完整校验段-1807字】';
    const extremeText = '紫苑超长印文测试段落。'.repeat(165) + tailMarker;
    expect(extremeText.length).toBeGreaterThanOrEqual(1800);
    const { unmount } = render(
      <MobileLandscapeShell>
        <V3CardInspector
          previewCard={{
            instanceId: 'sion-extreme-1',
            definitionId: 'master.sion',
            name: '紫苑·艾尔特纳姆·阿特拉西亚（二十一字名）',
            cardType: '御主主卡',
            ownerLabel: '你',
            visibility: '公开',
            rulesSummaryZh: extremeText,
          }}
          cardsById={new Map()}
          onClose={vi.fn()}
        />
      </MobileLandscapeShell>,
    );
    const overlayRoot = document.querySelector('[data-mobile-overlay-root="true"]')!;
    const inspector = screen.getByRole('dialog', { name: /检视卡牌/ });
    expect(overlayRoot.contains(inspector)).toBe(true);
    expect(inspector.textContent).toContain('紫苑·艾尔特纳姆·阿特拉西亚（二十一字名）');
    expect(inspector.textContent).toContain(tailMarker);
    unmount();

    // 2. Full-text mobile rejection banner when server rejects a command
    const projection = makeRoomProjection({ withDecision: true });
    const { client, send } = makeClient(projection);
    let receive!: RemoteRoomListener;
    vi.spyOn(client, 'subscribe').mockImplementation((listener) => {
      receive = listener;
      return () => {};
    });
    const longRejection = '当前魔力不足以支付额外费用且本回合所在战场已被事件封锁，无法打出宝具牌（完整理由末尾校验标记）。';

    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    const optBtn = screen.getByRole('button', { name: /选项甲/ });
    fireEvent.click(optBtn);
    fireEvent.click(screen.getByRole('button', { name: '确认选择' }));
    const reqId = send.mock.calls[0]?.[0]?.requestId;
    act(() => {
      receive({
        type: 'server:error',
        requestId: reqId,
        roomId: projection.roomId,
        code: 'ILLEGAL_ACTION',
        message: longRejection,
      });
    });
    const banner = screen.getByTestId('mobile-rejection-banner');
    expect(banner.textContent).toContain(longRejection);
    fireEvent.click(screen.getByRole('button', { name: '关闭无法行动提示' }));
    expect(screen.queryByTestId('mobile-rejection-banner')).toBeNull();
  });

  it('mobile skill grid renders with zero overlap and tapping an actionable skill card opens MobileOverlayRoot menu to add skill to attack', () => {
    setViewport(640, 360);
    const onInspectCard = vi.fn();
    const onDispatch = vi.fn();
    const skillCard1 = {
      instanceId: 'sk-attack-1',
      definitionId: 'sc-test-1',
      name: '火箭飞拳',
      cardType: '从者技能',
      cardRole: 'combat_card' as const,
      ownerLabel: '你',
      visibility: '公开' as const,
      cost: 1,
      power: 2,
      rulesSummaryZh: '可加入攻击区的从者技能攻击牌。',
    };
    const skillCard2 = {
      ...skillCard1,
      instanceId: 'sk-attack-2',
      name: '他人格',
    };
    const stageFaceUp = {
      actionId: 'act-sk-faceup',
      kind: 'play_card' as const,
      ownerPlayerId: 'p1',
      label: '明置加入攻击区：火箭飞拳',
      sourceCardInstanceId: 'sk-attack-1',
      backendCommand: {
        type: 'stage_attack_card' as const,
        cardInstanceId: 'sk-attack-1',
        faceDown: false,
      },
    };
    const stageFaceDown = {
      actionId: 'act-sk-facedown',
      kind: 'play_card' as const,
      ownerPlayerId: 'p1',
      label: '暗置加入攻击区：火箭飞拳',
      sourceCardInstanceId: 'sk-attack-1',
      backendCommand: {
        type: 'stage_attack_card' as const,
        cardInstanceId: 'sk-attack-1',
        faceDown: true,
      },
    };

    render(
      <MobileLandscapeShell>
        <V3UnifiedSkillGrid
          servantSkills={[skillCard1, skillCard2]}
          masterSkills={[]}
          masterAttackCards={[]}
          availableActions={[stageFaceUp, stageFaceDown]}
          isSpectator={false}
          onInspectCard={onInspectCard}
          onDispatch={onDispatch}
        />
      </MobileLandscapeShell>,
    );

    // Zero overlap: second skill card has marginLeft: 0px (no negative overlap)
    const cards = document.querySelectorAll<HTMLElement>('[data-f05d-skill-card]');
    expect(cards.length).toBe(2);
    expect(cards[1]!.style.marginLeft).toBe('0px');

    // Tapping the actionable skill card body opens the action menu inside MobileOverlayRoot
    fireEvent.click(cards[0]!);
    const overlayRoot = document.querySelector('[data-mobile-overlay-root="true"]')!;
    const menu = overlayRoot.querySelector('[data-f05d-action-menu="true"]') as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.textContent).toContain('明置加入攻击区：火箭飞拳');
    expect(menu.textContent).toContain('暗置加入攻击区：火箭飞拳');

    // Clicking the face-up play option dispatches stage_attack_card cleanly
    const faceUpBtn = screen.getByRole('menuitem', { name: /明置加入攻击区/ });
    fireEvent.click(faceUpBtn);
    expect(onDispatch).toHaveBeenCalledTimes(1);
    expect(onDispatch).toHaveBeenCalledWith(stageFaceUp);
  });

  it('pure-option decision windows (e.g. BB slot machine) auto-open mobile drawer, and "查看可选项" / "查看选项" reopen drawer cleanly without losing bottom dock', () => {
    setViewport(640, 360);
    const projection = makeRoomProjection({ withDecision: false });
    const { client, send } = makeClient(projection);

    const { rerender } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    const root = document.querySelector('.v3-table-root') as HTMLElement;
    expect(root.getAttribute('data-mobile-drawer')).toBe('closed');

    // Push a pure-option window (like BB slot machine) -> mobile drawer MUST auto-open on abilities tab
    const withOptionWin = makeRoomProjection({ withDecision: true });
    client.projection = withOptionWin;
    rerender(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={withOptionWin} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    expect(root.getAttribute('data-mobile-drawer')).toBe('open');
    expect(screen.getByRole('button', { name: /选项甲/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /选项乙/ })).toBeTruthy();
    // Action bar hides while drawer is open to prevent top-bar overlap
    expect(screen.queryByTestId('mobile-overlay-action-bar')).toBeNull();

    // Collapse drawer -> bottom hand dock stays intact and mobile action bar appears with "查看选项"
    const collapseBtn = screen.getByRole('button', { name: '收起右侧面板' }) as HTMLButtonElement;
    expect(collapseBtn.disabled).toBe(false);
    fireEvent.click(collapseBtn);
    expect(root.getAttribute('data-mobile-drawer')).toBe('closed');
    expect(screen.getByTestId('mobile-overlay-action-bar')).toBeTruthy();
    const openOptionsBtn = screen.getByTestId('mobile-action-open-options');
    fireEvent.click(openOptionsBtn);
    expect(root.getAttribute('data-mobile-drawer')).toBe('open');

    // Collapse again and click "查看可选项" in V3PendingDecisionBar -> also opens the outer mobile drawer!
    fireEvent.click(screen.getByRole('button', { name: '收起右侧面板' }));
    expect(root.getAttribute('data-mobile-drawer')).toBe('closed');
    fireEvent.click(screen.getByRole('button', { name: '查看可选项' }));
    expect(root.getAttribute('data-mobile-drawer')).toBe('open');

    // Select option and submit from inside the drawer -> dispatches exactly 1 command
    fireEvent.click(screen.getByRole('button', { name: /选项甲/ }));
    fireEvent.click(screen.getByRole('button', { name: '确认选择' }));
    expect(send).toHaveBeenCalledTimes(1);
  });
});
