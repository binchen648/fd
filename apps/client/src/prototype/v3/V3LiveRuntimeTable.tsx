import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createMatchRoom, restoreMatchRoom, type MatchRoom } from '@fd/rules/match-room';
import { projectSevenAuthoringSessionFixture, deckEntryLabel } from '../../state/seven-authoring-smoke-fixture';
import { deriveArcaneTableViewModel } from '../../state/arcane-table-adapter';
import type {
  ClientAvailableAction,
  InspectableCard,
} from '../../state/playtest-fixture-loader';
import { V3PhaseAbilityPanel } from './V3PhaseAbilityPanel';
import {
  resolveCardStageActions,
  V3MasterAttackCards,
  V3StagedAttackCards,
} from './live-attack-workspace';
import { V3OwnDiscard } from './own-discard';
import { MovementCostDiamond, CommandSealCrest, TarotCardBackSvg } from './V3SvgOrnaments';
import { animationManager } from './vfx/AnimationManager';
import type { AnimationSpeed, GameVisualEvent } from './vfx/vfx-types';
import { V3VfxOverlay } from './vfx/V3VfxOverlay';
import { V3PhaserVfxLayer, type PhaserVfxHandle } from './vfx/V3PhaserVfxLayer';
import './v3-tokens.css';
import './v3-table.css';

const HOST_CLIENT_ID = 'host';
const PLAYER_CLIENT_IDS = ['host', 'client-2', 'client-3', 'client-4', 'client-5', 'client-6', 'client-7'];
const WATCHER_CLIENT_ID = 'watcher';

export function V3CardPower({card}: {card: InspectableCard}) {
  const value = card.currentPower ?? card.power;
  if (value === undefined) return null;
  return <span className="v3-card-pip is-power" aria-label={`${card.currentPower !== undefined ? '当前' : '印刷'}威力 ${value}`}
    title={card.currentPower !== undefined && card.power !== undefined ? `印刷威力：${card.power}` : undefined}>威 {value}</span>;
}

export function V3CardInspector({cardId,cardsById,onClose}: {cardId?: string;cardsById:ReadonlyMap<string,InspectableCard>;onClose:()=>void}) {
  const card = cardId ? cardsById.get(cardId) : undefined;
  useEffect(() => { if (cardId && !card) onClose(); }, [cardId,card,onClose]);
  if (!card) return null;
  return <div className="v3-inspector-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
    <div className="v3-inspector-card" onClick={event=>event.stopPropagation()}>
      <button type="button" className="v3-inspector-card__close" onClick={onClose}>✕</button>
      <div className="v3-inspector-card__media">
        {card.imageUrl ? <img src={card.imageUrl} alt={card.name} className="v3-inspector-card__art" /> : <TarotCardBackSvg />}
      </div>
      <div className="v3-inspector-card__details">
        <div className="v3-inspector-card__kicker">
          <span>{card.cardType}</span><span>{card.visibility}</span>
          {card.cost !== undefined && <span>费 {card.cost}</span>}
          <V3CardPower card={card} />
          {card.keywords && card.keywords.length>0 && <span>{card.keywords.join(' / ')}</span>}
        </div>
        <h3 className="v3-inspector-card__title">{card.name}</h3>
        <p className="v3-inspector-card__rules">{card.rulesSummaryZh}</p>
      </div>
    </div>
  </div>;
}

function createLiveSevenPlayerRoom(
  seed = 20260905,
  startingServantIds?: readonly string[],
): MatchRoom {
  const room = createMatchRoom({
    seed,
    hostClientId: HOST_CLIENT_ID,
    hostName: '房主',
    ...(startingServantIds && startingServantIds.length === 7 ? { startingServantIds } : {}),
  });
  PLAYER_CLIENT_IDS.forEach((clientId, index) => {
    if (clientId !== HOST_CLIENT_ID) {
      room.joinRoom({ clientId, displayName: `玩家 ${index + 1}` });
    }
    room.selectSeat(clientId, index + 1);
  });
  room.joinRoom({ clientId: WATCHER_CLIENT_ID, displayName: '观战者', role: 'spectator' });
  room.startMatch(HOST_CLIENT_ID);
  return room;
}

export interface V3LiveRuntimeTableProps {
  initialStartingServantIds?: readonly string[];
  sandboxMode?: boolean;
  onBackToRosterSetup?: () => void;
}

const SANDBOX_SNAPSHOT_KEY = 'fd.roster-sandbox.match-snapshot.v1';

/**
 * Real A-Track Runtime Live Tabletop (F04 & Roster Sandbox).
 * Directly consumes `createMatchRoom` / `MatchSession` via `projectSevenAuthoringSessionFixture`
 * and `deriveArcaneTableViewModel`. ZERO second ability engine, ZERO local rule duplication.
 * Accessible at `?prototype=f04-live` and `?prototype=roster-sandbox` without touching production `MatchTable.tsx`.
 */
export function V3LiveRuntimeTable({
  initialStartingServantIds,
  sandboxMode = false,
  onBackToRosterSetup,
}: V3LiveRuntimeTableProps = {}) {
  const [room, setRoom] = useState<MatchRoom>(() =>
    createLiveSevenPlayerRoom(20260905, initialStartingServantIds),
  );
  const [activeClientId, setActiveClientId] = useState<string>(HOST_CLIENT_ID);
  const [autoFollowPriority, setAutoFollowPriority] = useState<boolean>(!sandboxMode);
  const [sandboxNotice, setSandboxNotice] = useState<string | null>(null);
  const [revision, setRevision] = useState<number>(0);
  const [rightTab, setRightTab] = useState<'abilities' | 'log'>('abilities');
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(false);
  const [modePopoverCardId, setModePopoverCardId] = useState<string | null>(null);
  const [intelSeatPlayerId, setIntelSeatPlayerId] = useState<string | null>(null);
  const [vpNoticeBanner, setVpNoticeBanner] = useState<string | null>(null);
  const [shieldNoticeBanner, setShieldNoticeBanner] = useState<string | null>(null);
  const [defeatNoticeBanner, setDefeatNoticeBanner] = useState<string | null>(null);
  const [dismissedOutcomeRound, setDismissedOutcomeRound] = useState<number | null>(null);
  const [inspectedCard, setInspectedCard] = useState<InspectableCard | null>(null);
  const [deckModalOpen, setDeckModalOpen] = useState<boolean>(false);
  const [masterSkillsModalOpen, setMasterSkillsModalOpen] = useState<boolean>(false);
  const [undoCount, setUndoCount] = useState<number>(0);
  const undoStackRef = useRef<Array<{ serialized: string; clientId: string }>>([]);
  const [vfxSpeed, setVfxSpeed] = useState<AnimationSpeed>(() => animationManager.getSettings().speed);
  const [reduceMotion, setReduceMotion] = useState<boolean>(
    () => animationManager.getSettings().reduceMotion,
  );
  const prevSnapshotRef = useRef<
    Map<string, { mana: number; vp: number; commandSpells: number; revealed: boolean }> | null
  >(null);
  const lastConsumedEventSeqRef = useRef<number | null>(null);
  const processedEventIdsRef = useRef<Set<string>>(new Set());
  const phaserVfxRef = useRef<PhaserVfxHandle | null>(null);
  const lastVisualSeqRef = useRef<number | null>(null);

  const projection = useMemo(
    () => room.getProjection(activeClientId),
    [activeClientId, revision, room],
  );

  // Follow authoritative priority player when enabled (unless viewing as spectator)
  useEffect(() => {
    if (!autoFollowPriority || activeClientId === WATCHER_CLIENT_ID) return;
    const priorityPlayerId = projection.match?.priorityPlayerId;
    if (!priorityPlayerId) return;
    const nextClient = projection.seats.find(
      (seat) => seat.playerId === priorityPlayerId && seat.controller === 'human',
    )?.clientId;
    if (nextClient && nextClient !== activeClientId) {
      setActiveClientId(nextClient);
    }
  }, [activeClientId, autoFollowPriority, projection]);

  const fixture = useMemo(() => {
    if (!room.session) return null;
    const viewerId = projection.viewer.playerId ?? `spectator:${activeClientId}`;
    return projectSevenAuthoringSessionFixture(room.session, viewerId);
  }, [activeClientId, projection.viewer.playerId, revision, room.session]);

  const vm = useMemo(() => {
    if (!fixture) return null;
    return deriveArcaneTableViewModel({
      fixture,
      usingNonPriorityView: false,
      dismissedAbilityPrompts: {},
      canAdjudicate: activeClientId === HOST_CLIENT_ID,
    });
  }, [activeClientId, fixture]);

  const pushUndoSnapshot = () => {
    try {
      const serialized = JSON.stringify(room.serializeRoom());
      undoStackRef.current = [
        ...undoStackRef.current.slice(-29),
        { serialized, clientId: activeClientId },
      ];
      setUndoCount(undoStackRef.current.length);
    } catch {
      // Ignore if room cannot serialize in an intermediate state
    }
  };

  const handleUndoStep = () => {
    const entry = undoStackRef.current.pop();
    setUndoCount(undoStackRef.current.length);
    if (!entry) return;
    try {
      animationManager.flushAll();
      prevSnapshotRef.current = null;
      lastConsumedEventSeqRef.current = null;
      processedEventIdsRef.current.clear();
      setShieldNoticeBanner(null);
      setDefeatNoticeBanner(null);
      setRoom(restoreMatchRoom(JSON.parse(entry.serialized)));
      setActiveClientId(entry.clientId);
      setSandboxNotice('已回退至上一步');
      setRevision((v) => v + 1);
    } catch {
      setSandboxNotice('回退失败');
    }
  };

  const dispatchCommand = (action: ClientAvailableAction) => {
    if (!action.backendCommand || !projection.viewer.playerId) return;
    const cmdType = action.backendCommand.type;
    if (cmdType === 'confirm_staged_attack') {
      const loc = fixture?.players.find((p) => p.isSelf)?.location ?? 'miyama_town';
      phaserVfxRef.current?.play({
        type: 'CARD_PLAY',
        fromSelector: '.v3-commit-tray',
        toSelector: `[data-location-id="${loc}"]`,
      });
    } else if (cmdType === 'activate_ability') {
      phaserVfxRef.current?.play({
        type: 'ABILITY_ACTIVATE',
        selector: '.v3-wb-skills',
      });
    }
    pushUndoSnapshot();
    room.dispatchClientCommand(activeClientId, action.backendCommand);
    setRevision((v) => v + 1);
  };

  const handleEndTurn = () => {
    pushUndoSnapshot();
    const res = room.endClientTurn(activeClientId);
    if (!res.ok && res.rejection) {
      setSandboxNotice(`无法结束：${res.rejection.message}`);
    } else {
      setSandboxNotice(null);
    }
    setRevision((v) => v + 1);
  };

  const handleConsumeDirective = (directiveId: string) => {
    pushUndoSnapshot();
    room.consumeDirective(HOST_CLIENT_ID, directiveId);
    setSandboxNotice(null);
    setRevision((v) => v + 1);
  };

  const handleResetLiveMatch = () => {
    animationManager.flushAll();
    prevSnapshotRef.current = null;
    lastConsumedEventSeqRef.current = null;
    processedEventIdsRef.current.clear();
    setShieldNoticeBanner(null);
    setDefeatNoticeBanner(null);
    undoStackRef.current = [];
    setUndoCount(0);
    setRoom(createLiveSevenPlayerRoom(20260905, initialStartingServantIds));
    setActiveClientId(HOST_CLIENT_ID);
    setSandboxNotice(null);
    setRevision((v) => v + 1);
  };

  const handleSandboxSetMana = (targetMana: number) => {
    const pid = projection.viewer.playerId;
    if (!room.session || !pid) return;
    const p = room.session.state.players.find((entry) => entry.id === pid);
    if (!p) return;
    pushUndoSnapshot();
    p.mana = Math.max(0, Math.min(12, targetMana));
    setSandboxNotice(`已将当前席位魔力调整为 ${p.mana}`);
    setRevision((v) => v + 1);
  };

  const handleSandboxSaveSnapshot = () => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(SANDBOX_SNAPSHOT_KEY, JSON.stringify(room.serializeRoom()));
    setSandboxNotice('已保存本地对局快照');
  };

  const handleSandboxRestoreSnapshot = () => {
    if (typeof window === 'undefined') return;
    const raw = window.localStorage.getItem(SANDBOX_SNAPSHOT_KEY);
    if (!raw) {
      setSandboxNotice('当前浏览器尚无已保存的快照');
      return;
    }
    try {
      animationManager.flushAll();
      prevSnapshotRef.current = null;
      lastConsumedEventSeqRef.current = null;
      processedEventIdsRef.current.clear();
      setShieldNoticeBanner(null);
      setDefeatNoticeBanner(null);
      lastVisualSeqRef.current = null;
      setRoom(restoreMatchRoom(JSON.parse(raw)));
      setSandboxNotice('已回档至本地快照');
      setRevision((v) => v + 1);
    } catch {
      setSandboxNotice('快照回档失败，请重新保存');
    }
  };

  // Authoritative snapshot + RFC-F05-VFX-EVENT monotonic cursor bridge (zero replay on load/reconnect)
  useEffect(() => {
    if (!fixture) return;
    const events: GameVisualEvent[] = [];
    const nameById = new Map(fixture.players.map((p) => [p.id, p.isSelf ? '你' : p.masterName]));

    // 1. Consume authoritative RFC-F05-VFX-EVENT stream with monotonic cursor & bounded deduplication
    const latestSeq = fixture.latestVisualEventSeq ?? 0;
    const stream = fixture.recentVisualEvents ?? [];
    const vpHandledPlayers = new Set<string>();
    if (lastConsumedEventSeqRef.current === null) {
      // Initial load / reconnect / restore target: syncCursorOnly — never replay historical events
      lastConsumedEventSeqRef.current = latestSeq;
      for (const ev of stream) {
        processedEventIdsRef.current.add(ev.eventId);
      }
    } else {
      for (const ev of stream) {
        if (ev.seq <= lastConsumedEventSeqRef.current || processedEventIdsRef.current.has(ev.eventId)) {
          continue;
        }
        processedEventIdsRef.current.add(ev.eventId);
        if (processedEventIdsRef.current.size > 256) {
          const oldest = processedEventIdsRef.current.values().next().value;
          if (oldest) processedEventIdsRef.current.delete(oldest);
        }
        if (ev.seq > lastConsumedEventSeqRef.current) {
          lastConsumedEventSeqRef.current = ev.seq;
        }
        const actorName = ev.actorPlayerId ? nameById.get(ev.actorPlayerId) ?? ev.actorPlayerId : '玩家';
        const targetIds = ev.targetPlayerIds ?? (ev.actorPlayerId ? [ev.actorPlayerId] : []);
        const targetNames = targetIds.map((id) => nameById.get(id) ?? id).join(' / ');

        if (ev.kind === 'vp_source_label' && ev.actorPlayerId && ev.delta) {
          vpHandledPlayers.add(ev.actorPlayerId);
          setVpNoticeBanner(
            `${actorName} 战果 +${ev.delta} VP（${ev.vpSourceLabelZh ?? '权威结算'}）`,
          );
          events.push({
            id: ev.eventId,
            type: 'RESOURCE_DELTA',
            playerId: ev.actorPlayerId,
            playerName: actorName,
            resource: 'VP',
            delta: ev.delta,
            reason: ev.vpSourceLabelZh,
          });
        } else if (ev.kind === 'immunity_shield') {
          const shieldLabel =
            ev.immunityKind === 'luck_ignore_defeat'
              ? '幸运 · 免疫败北'
              : '不受其他玩家能力影响';
          setShieldNoticeBanner(`🛡 ${targetNames || actorName} 触发【${shieldLabel}】金色护盾防御`);
          const firstTarget = targetIds[0] ?? ev.actorPlayerId;
          if (firstTarget) {
            phaserVfxRef.current?.play({
              type: 'ABILITY_ACTIVATE',
              selector: `[data-vfx-anchor="player:${firstTarget}"]`,
            });
          }
          events.push({
            id: ev.eventId,
            type: 'CAUSAL_LINK',
            sourcePlayerId: ev.actorPlayerId,
            scope: 'SINGLE',
            targetPlayerIds: targetIds,
            tone: 'BUFF',
            label: shieldLabel,
          });
        } else if (ev.kind === 'effect_defeat_timing') {
          const prefix =
            ev.defeatTiming === 'immediate_in_phase'
              ? '⚡ 阶段中即时败北（已锁定出牌）'
              : '⚔ 战斗结算后效果败北';
          setDefeatNoticeBanner(`${prefix}：${targetNames || actorName}`);
        } else if (ev.kind === 'temporary_remove_started') {
          setVpNoticeBanner(`⏳ ${actorName} 临时移出【${ev.cardName ?? ev.definitionId ?? '卡牌'}】`);
        } else if (ev.kind === 'temporary_remove_returned') {
          const dest = ev.returnZone === 'discard' ? '弃牌堆' : '技能区';
          setVpNoticeBanner(`↩ ${actorName} 临时移出返回${dest}：【${ev.cardName ?? ev.definitionId ?? '卡牌'}】`);
        }
      }
    }

    // 2. Snapshot delta fallback for basic resource / true-name / seal floaters
    const prev = prevSnapshotRef.current;
    const nextMap = new Map<
      string,
      { mana: number; vp: number; commandSpells: number; revealed: boolean }
    >();

    for (const p of fixture.players) {
      const revealed = Boolean(p.servantName && !p.servantName.includes('未知'));
      nextMap.set(p.id, {
        mana: p.mana,
        vp: p.vp,
        commandSpells: p.commandSpells,
        revealed,
      });
      if (!prev) continue;
      const old = prev.get(p.id);
      if (!old) continue;

      if (p.mana !== old.mana) {
        events.push({
          id: `rev:${revision}:${p.id}:mana:${old.mana}->${p.mana}`,
          type: 'RESOURCE_DELTA',
          playerId: p.id,
          playerName: p.masterName,
          resource: 'MANA',
          delta: p.mana - old.mana,
        });
      }
      if (p.vp !== old.vp && !vpHandledPlayers.has(p.id)) {
        if (p.vp > old.vp) {
          setVpNoticeBanner((prevBanner) => prevBanner ?? `${p.isSelf ? '你' : p.masterName} 战果 +${p.vp - old.vp}（当前 ${p.vp} VP）`);
        }
        events.push({
          id: `rev:${revision}:${p.id}:vp:${old.vp}->${p.vp}`,
          type: 'RESOURCE_DELTA',
          playerId: p.id,
          playerName: p.masterName,
          resource: 'VP',
          delta: p.vp - old.vp,
        });
      }
      if (p.commandSpells < old.commandSpells) {
        const usedIdx = Math.max(0, Math.min(2, p.commandSpells)) as 0 | 1 | 2;
        phaserVfxRef.current?.play({
          type: 'COMMAND_SPELL_IGNITE',
          selector: `[data-vfx-anchor="player:${p.id}"]`,
        });
        events.push({
          id: `rev:${revision}:${p.id}:seal:${p.commandSpells}`,
          type: 'COMMAND_SPELL_USED',
          playerId: p.id,
          playerName: p.masterName,
          sealIndex: usedIdx,
          effectLabel: '令咒消耗',
        });
      }
      if (revealed && !old.revealed) {
        phaserVfxRef.current?.play({ type: 'TRUE_NAME_RELEASE' });
        events.push({
          id: `rev:${revision}:${p.id}:true-name`,
          type: 'TRUE_NAME_REVEAL',
          playerId: p.id,
          playerName: p.masterName,
          servantId: p.id,
          servantName: p.servantName ?? '从者',
          servantClass: 'Servant',
        });
      }
    }

    prevSnapshotRef.current = nextMap;

    const recentVisualEvents = projection.match?.recentVisualEvents ?? [];
    if (lastVisualSeqRef.current === null) {
      lastVisualSeqRef.current = recentVisualEvents.reduce((maxSeq, ev) => Math.max(maxSeq, ev.seq), 0);
    } else {
      for (const visualEv of recentVisualEvents) {
        if (visualEv.seq <= lastVisualSeqRef.current) continue;
        lastVisualSeqRef.current = Math.max(lastVisualSeqRef.current, visualEv.seq);
        if (visualEv.kind === 'skill_effect_feedback') {
          const actor = visualEv.actorPlayerId
            ? fixture.players.find((p) => p.id === visualEv.actorPlayerId)
            : undefined;
          events.push({
            id: `visual:${visualEv.eventId}`,
            type: 'SKILL_EFFECT_FEEDBACK',
            playerId: visualEv.actorPlayerId,
            playerName: actor?.masterName,
            cardName: visualEv.cardName,
            revealedDiscardCards: visualEv.revealedDiscardCards,
            costDelta: visualEv.costDelta,
            newCost: visualEv.newCost,
            powerDelta: visualEv.powerDelta,
            matched: visualEv.matched,
            summaryZh: visualEv.summaryZh,
          });
        }
      }
    }

    if (events.length > 0) {
      animationManager.dispatchVisualEvents(events);
    }
  }, [fixture, projection.match?.recentVisualEvents, revision]);

  // Clear per-card mode popover on authoritative state/client change or Escape
  useEffect(() => {
    setModePopoverCardId(null);
  }, [activeClientId, revision]);

  useEffect(() => {
    if (!modePopoverCardId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setModePopoverCardId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modePopoverCardId]);

  const blockingWindowInfo = useMemo(() => {
    const rt = room.session?.state.abilityRuntime;
    if (!rt) return null;
    if (rt.pendingDecision) {
      const cid = rt.pendingDecision.controllerId;
      const seat = projection.seats.find((s) => s.playerId === cid);
      return {
        kind: '待选目标/决策窗口',
        controllerId: cid,
        clientId: seat?.clientId,
        seatNum: seat?.seat,
      };
    }
    const rw = rt.responseWindows?.[0];
    if (rw) {
      const cid = rw.controllerId;
      const seat = projection.seats.find((s) => s.playerId === cid);
      return {
        kind: `待处理响应窗口 (${rw.opens})`,
        controllerId: cid,
        clientId: seat?.clientId,
        seatNum: seat?.seat,
      };
    }
    return null;
  }, [projection.seats, revision, room.session]);

  if (!fixture || !vm) return null;

  const selfPlayer = fixture.players.find((p) => p.isSelf) ?? fixture.players[0]!;
  const stagedIds = fixture.self.stagedAttackArea ?? [];
  const stagedCards = stagedIds.map(id => vm.cardsById.get(id)).filter((card): card is InspectableCard => !!card);
  const slotKindById = new Map((fixture.self.stagedAttackEntries ?? []).map((e) => [e.cardInstanceId, e.slotKind]));
  const additionalCount = stagedCards.filter((card) => {
    const kind = slotKindById.get(card.instanceId);
    return kind === 'additional' ? true : kind === 'ordinary' ? false : Boolean(card.requiredAdditionalPlay);
  }).length;
  const masterAttackCards = (fixture.self.masterSkills ?? [])
    .filter(id => !stagedIds.includes(id))
    .map(id => vm.cardsById.get(id))
    .filter((card): card is InspectableCard => card?.playKind === 'attack');
  const handIds = fixture.self.hand.filter((id) => !stagedIds.includes(id));
  const skillIds = fixture.self.skills;

  const cardZoneLabelById = new Map<string, string>();
  for (const id of fixture.self.hand) cardZoneLabelById.set(id, '手牌·未激活');
  for (const id of fixture.self.skills) cardZoneLabelById.set(id, '技能区·未激活');
  for (const id of fixture.self.attackArea ?? []) cardZoneLabelById.set(id, '攻击区·已激活');
  for (const id of fixture.self.masterSkills ?? []) cardZoneLabelById.set(id, '御主·常驻');
  for (const id of fixture.self.commandSpells ?? []) cardZoneLabelById.set(id, '令咒·常驻');

  const abilityCount = vm.availableActions.filter((a) => {
    const t = a.backendCommand?.type;
    return t === 'activate_ability' || t === 'resolve_response' || t === 'decline_this_window';
  }).length;

  const confirmStagedAction = vm.availableActions.find(
    (a) => a.backendCommand?.type === 'confirm_staged_attack',
  );
  const cancelStagedAction = vm.availableActions.find(
    (a) => a.backendCommand?.type === 'cancel_staged_attack',
  );
  const skipMoveAction = vm.availableActions.find(
    (a) => a.backendCommand?.type === 'skip_normal_move',
  );
  const emptyRegularPlayAction = vm.availableActions.find(
    (a) => a.backendCommand?.type === 'complete_empty_regular_play',
  );

  const handleCardSingleClick = (card: InspectableCard) => {
    setModePopoverCardId((prev) => (prev === card.instanceId ? null : card.instanceId));
  };

  const handleCardDoubleClick = (card: InspectableCard) => {
    setModePopoverCardId(null);
    const { faceUp, faceDown } = resolveCardStageActions(
      vm.availableActions,
      card.instanceId,
    );
    if (faceUp) {
      dispatchCommand(faceUp);
    } else if (faceDown) {
      dispatchCommand(faceDown);
    } else {
      setInspectedCard(card);
    }
  };

  const locationActionsForId = (locId: string) =>
    vm.availableActions.filter(
      (a) =>
        (a.backendCommand?.type === 'deploy_player' || a.backendCommand?.type === 'normal_move') &&
        a.backendCommand.locationId === locId,
    );

  // Authoritative passive/automatic logs from Runtime (zero frontend trigger inference)
  const passiveLogs = vm.logs.filter(
    (entry) =>
      entry.type.includes('passive') ||
      entry.type.includes('trigger') ||
      entry.message.includes('被动') ||
      entry.message.includes('自动'),
  );

  // Authoritative F05-B derived maps (zero local rule inference)
  const residualCards = fixture.cards.filter((c) => c.residual?.isResidual);
  const passiveStateByCardId = new Map(
    (fixture.abilityStates ?? [])
      .filter((a) => a.category === 'passive_continuous' && a.passiveStatus)
      .map((a) => [a.cardInstanceId, a.passiveStatus!]),
  );
  const breakdownsByPlayer = fixture.battlePowerBreakdownsByPlayer ?? {};

  // Authoritative VP / battle settlement / shield / defeat broadcast logs (non-blocking)
  const outcomeLogs = vm.logs.filter(
    (entry) =>
      entry.type === 'battle_resolved' ||
      entry.type === 'standard_round_end_resolved' ||
      entry.type === 'recon_vp' ||
      entry.type === 'location_vp' ||
      entry.type === 'effect_vp' ||
      entry.message.includes('胜出') ||
      entry.message.includes('战果'),
  );
  const showOutcomeBar = outcomeLogs.length > 0 && dismissedOutcomeRound !== vm.round;

  return (
    <div
      className="v3-table-root"
      aria-label="FD Arcane Table 真实对局牌桌"
      data-prototype-version="f04-live-runtime"
      data-round={vm.round}
      data-phase={vm.phase}
      onClick={() => {
        if (modePopoverCardId) setModePopoverCardId(null);
      }}
    >
      {/* Top micro control strip: Live Runtime Client/Spectator Switcher */}
      <div className="v3-proto-switcher" role="toolbar" aria-label="F04 真实 Runtime 对局控制栏">
        <span className="v3-proto-switcher__tag">LIVE A-TRACK RUNTIME</span>
        <select
          aria-label="切换视角客户端"
          className="v3-proto-switcher__select"
          value={activeClientId}
          onChange={(e) => {
            setAutoFollowPriority(false);
            setActiveClientId(e.currentTarget.value);
          }}
        >
          {PLAYER_CLIENT_IDS.map((cid, i) => (
            <option key={cid} value={cid}>
              P{i + 1}（{fixture.players[i]?.masterName ?? cid}）
            </option>
          ))}
          <option value={WATCHER_CLIENT_ID}>观战视角</option>
        </select>
        <button
          type="button"
          className={`v3-proto-switcher__btn ${autoFollowPriority ? 'is-active' : ''}`}
          onClick={() => setAutoFollowPriority((v) => !v)}
        >
          {autoFollowPriority ? '自动跟随优先权' : '手动视角'}
        </button>
        <select
          aria-label="特效倍速设置"
          className="v3-proto-switcher__select"
          value={String(vfxSpeed)}
          onChange={(e) => {
            const next = Number(e.currentTarget.value) as AnimationSpeed;
            setVfxSpeed(next);
            animationManager.updateSettings({ speed: next });
          }}
        >
          <option value="1">特效 1×</option>
          <option value="1.5">特效 1.5×</option>
          <option value="0.5">特效 0.5×</option>
          <option value="0">特效关闭</option>
        </select>
        <button
          type="button"
          className={`v3-proto-switcher__btn ${reduceMotion ? 'is-active' : ''}`}
          onClick={() => {
            const next = !reduceMotion;
            setReduceMotion(next);
            animationManager.updateSettings({ reduceMotion: next });
          }}
        >
          {reduceMotion ? '已减少动态' : '减少动态'}
        </button>
        {sandboxMode && (
          <>
            {onBackToRosterSetup && (
              <button
                type="button"
                className="v3-proto-switcher__btn"
                onClick={onBackToRosterSetup}
              >
                ← 重配 7 席主从
              </button>
            )}
            <button
              type="button"
              className="v3-proto-switcher__btn"
              onClick={() => handleSandboxSetMana(8)}
            >
              QA: 设为 8 蓝
            </button>
            <button
              type="button"
              className="v3-proto-switcher__btn"
              onClick={() => handleSandboxSetMana(12)}
            >
              QA: 设为 12 蓝
            </button>
            <button
              type="button"
              className="v3-proto-switcher__btn"
              onClick={handleSandboxSaveSnapshot}
            >
              保存快照
            </button>
            <button
              type="button"
              className="v3-proto-switcher__btn"
              onClick={handleSandboxRestoreSnapshot}
            >
              回档快照
            </button>
            {sandboxNotice && (
              <span style={{ fontSize: 11, color: '#fde68a', padding: '0 4px' }}>
                {sandboxNotice}
              </span>
            )}
          </>
        )}
        <select
          aria-label="Phaser特效实机演示"
          className="v3-proto-switcher__select"
          value=""
          onChange={(e) => {
            const val = e.currentTarget.value;
            e.currentTarget.value = '';
            if (val === 'comet') {
              phaserVfxRef.current?.play({
                type: 'CARD_PLAY',
                fromSelector: '.v3-hand-fan',
                toSelector: '[data-location-id="shinto"]',
              });
            } else if (val === 'ability') {
              phaserVfxRef.current?.play({
                type: 'ABILITY_ACTIVATE',
                selector: '.v3-wb-skills',
              });
            } else if (val === 'truename') {
              phaserVfxRef.current?.play({ type: 'TRUE_NAME_RELEASE' });
            } else if (val === 'seal') {
              phaserVfxRef.current?.play({
                type: 'COMMAND_SPELL_IGNITE',
                selector: '.v3-seals-row',
              });
            }
          }}
        >
          <option value="">✦ Phaser特效演示...</option>
          <option value="comet">1. 金色彗星出牌轨迹</option>
          <option value="ability">2. 魔术法阵技能发动</option>
          <option value="truename">3. 真名解放横斩+火星</option>
          <option value="seal">4. 令咒绯红爆发</option>
        </select>
        <button
          type="button"
          className="v3-proto-switcher__btn"
          disabled={undoCount === 0}
          onClick={handleUndoStep}
          title="回退到上一次操作前的权威状态（最多保留最近 30 步）"
        >
          ↶ 回退上一步{undoCount > 0 ? ` (${undoCount})` : ''}
        </button>
        <button
          type="button"
          className="v3-proto-switcher__btn"
          onClick={handleResetLiveMatch}
        >
          ↺ 重开真机对局
        </button>
      </div>

      {/* 1. Top Ritual Bar (All 7 Real Seats) */}
      <header className="v3-top-bar" aria-label="顶部真实对局状态栏与七人席位">
        <div className="v3-top-left">
          <div className="v3-round-pennant">
            <span className="v3-round-pennant__label">R{vm.round}</span>
            <span className="v3-round-pennant__phase">{vm.phase.slice(0, 4)}</span>
          </div>
          {vm.situation && (
            <button
              type="button"
              className="v3-situation-card-btn"
              onClick={() => setInspectedCard(vm.situation!.card)}
            >
              {vm.situation.card.imageUrl && (
                <img
                  src={vm.situation.card.imageUrl}
                  alt={vm.situation.card.name}
                  className="v3-situation-card-btn__art"
                />
              )}
              <div className="v3-situation-card-btn__scrim" />
              <span className="v3-situation-card-btn__title">{vm.situation.card.name}</span>
              <span className="v3-situation-card-btn__tag">+{vm.situation.manaRecovery} 魔力</span>
            </button>
          )}
        </div>

        <div className="v3-opponent-strip is-seven-seats" role="list" aria-label="七人御主席位">
          {vm.seats.map((seatVm) => {
            const p = seatVm.player;
            const power = seatVm.totalPower.kind === 'known' ? seatVm.totalPower.value : null;
            const bd = breakdownsByPlayer[p.id];
            const zone1Residuals = !p.isSelf
              ? residualCards.filter(
                  (rc) => rc.residual?.bindingTarget.kind === 'player' && rc.residual.bindingTarget.playerId === p.id,
                )
              : [];
            return (
              <div
                key={p.id}
                role="listitem"
                data-vfx-anchor={`player:${p.id}`}
                className={[
                  'v3-opp-capsule',
                  p.isSelf ? 'is-self-seat' : '',
                  seatVm.isPriority ? 'is-priority' : '',
                  p.effectDefeated ? 'is-defeated' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="v3-opp-capsule__avatar-wrap">
                  {p.masterImageUrl && (
                    <img src={p.masterImageUrl} alt={p.masterName} className="v3-opp-capsule__avatar" />
                  )}
                  <span className="v3-opp-capsule__seat">{p.seat}</span>
                </div>
                <div className="v3-opp-capsule__stats">
                  <div className="v3-opp-capsule__row-top">
                    <span className="v3-opp-capsule__name">{p.isSelf ? '你' : p.masterName}</span>
                    {power !== null ? (
                      <span
                        className="v3-opp-capsule__power"
                        title={bd ? `行动基础 ${bd.basePower} / 战斗修正 ${bd.totalModifier >= 0 ? `+${bd.totalModifier}` : bd.totalModifier} / 最终 ${bd.effectivePower}` : undefined}
                      >
                        威{power}
                        {bd && bd.totalModifier !== 0 && (
                          <small className={`v3-power-delta ${bd.totalModifier > 0 ? 'is-pos' : 'is-neg'}`}>
                            {bd.totalModifier > 0 ? `+${bd.totalModifier}` : bd.totalModifier}
                          </small>
                        )}
                      </span>
                    ) : (
                      <span className="v3-opp-capsule__vp">🏆{p.vp}</span>
                    )}
                  </div>
                  <div className="v3-opp-capsule__mana-row">
                    <span className="v3-opp-capsule__vp-inline">🏆{p.vp}</span>
                    <span className="v3-opp-capsule__mana-num">✦{p.mana}</span>
                  </div>
                  <div className="v3-opp-capsule__seals">
                    {Array.from({ length: 3 }, (_, idx) => (
                      <CommandSealCrest key={idx} index={idx} active={idx < p.commandSpells} size={12} />
                    ))}
                    {p.effectDefeated && (
                      <span className="v3-opp-capsule__defeat-pill" title="效果导致本回合败北">
                        败北
                      </span>
                    )}
                    {seatVm.isPriority && !p.effectDefeated && <span className="v3-opp-capsule__self-pill">行动中</span>}
                  </div>
                  {((p.tokens && p.tokens.length > 0) || zone1Residuals.length > 0) && (
                    <div className="v3-opp-capsule__extras">
                      {(p.tokens ?? []).map((tk) => (
                        <span
                          key={tk.id}
                          className={`v3-token-chip is-${tk.tone}`}
                          title={tk.summaryZh ?? tk.labelZh}
                        >
                          {tk.labelZh}{tk.stacks > 1 ? `×${tk.stacks}` : ''}
                        </span>
                      ))}
                      {zone1Residuals.map((rc) => (
                        <button
                          key={rc.instanceId}
                          type="button"
                          className="v3-residual-chip"
                          onClick={() => setInspectedCard(rc)}
                          title={`Zone 1 对手残留：${rc.name}`}
                        >
                          ⏳{rc.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className={`v3-opp-capsule__tarot ${p.servantRevealed ? 'is-revealed' : 'is-hidden'}`}
                  onClick={() => setIntelSeatPlayerId(p.id)}
                  aria-label={`查看 ${p.isSelf ? '你' : p.masterName} 的当期公开情报`}
                  title={
                    p.servantRevealed
                      ? `已真名解放：${p.servantName} · 点击查看当期公开情报`
                      : '点击查看该席位当期公开情报'
                  }
                >
                  {p.servantRevealed && p.servantImageUrl ? (
                    <img
                      src={p.servantImageUrl}
                      alt={p.servantName}
                      className="v3-opp-capsule__servant-art"
                    />
                  ) : (
                    <TarotCardBackSvg compact />
                  )}
                  {(p.publicRevealedCardIds?.length ?? 0) > 0 && (
                    <span className="v3-opp-capsule__tarot-badge" aria-label={`已公开牌 ${p.publicRevealedCardIds!.length} 张`}>
                      {p.publicRevealedCardIds!.length}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </header>

      {/* 2. Center 4-Location Real Board (Deploy / Move Directly on Map!) */}
      <main className="v3-battlefield-stage" aria-label="真实对局中央战场">
        {(vpNoticeBanner || shieldNoticeBanner || defeatNoticeBanner || showOutcomeBar) && (
          <div className="v3-broadcast-strip" aria-label="战果、护盾与结算播报条">
            {shieldNoticeBanner && (
              <div className="v3-broadcast-pill is-shield">
                <span>{shieldNoticeBanner}</span>
                <button
                  type="button"
                  className="v3-broadcast-close"
                  onClick={() => setShieldNoticeBanner(null)}
                  aria-label="关闭护盾提示"
                >
                  ✕
                </button>
              </div>
            )}
            {defeatNoticeBanner && (
              <div className="v3-broadcast-pill is-defeat">
                <span>{defeatNoticeBanner}</span>
                <button
                  type="button"
                  className="v3-broadcast-close"
                  onClick={() => setDefeatNoticeBanner(null)}
                  aria-label="关闭败北提示"
                >
                  ✕
                </button>
              </div>
            )}
            {vpNoticeBanner && (
              <div className="v3-broadcast-pill is-vp">
                <span>🏆 {vpNoticeBanner}</span>
                <button
                  type="button"
                  className="v3-broadcast-close"
                  onClick={() => setVpNoticeBanner(null)}
                  aria-label="关闭战果提示"
                >
                  ✕
                </button>
              </div>
            )}
            {showOutcomeBar && (
              <div className="v3-broadcast-pill is-settlement">
                <span>⚔ {outcomeLogs.slice(-2).map((l) => l.message).join(' ｜ ')}</span>
                <button
                  type="button"
                  className="v3-broadcast-close"
                  onClick={() => setDismissedOutcomeRound(vm.round)}
                  aria-label="收起本回合战果播报"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
        )}
        <div className="v3-ground-row">
          {(() => {
            const canonicalOrder = ['magic_workshop', 'miyama_town', 'shinto', 'recon'];
            const orderedLocations = [...vm.locations].sort((a, b) => {
              const ia = canonicalOrder.indexOf(a.location.id);
              const ib = canonicalOrder.indexOf(b.location.id);
              return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
            });
            const connectorCosts = [1, 2, 2];
            return orderedLocations.map((locVm, idx) => {
            const loc = locVm.location;
            const locActions = locationActionsForId(loc.id);
            const residents = loc.occupants
              .map((pid) => fixture.players.find((p) => p.id === pid))
              .filter((p): p is NonNullable<typeof p> => Boolean(p));
            const isRecon = loc.id === 'recon';

            return (
              <React.Fragment key={loc.id}>
                <section
                  className={[
                    'v3-loc-card',
                    locActions.length > 0 ? 'is-legal-target' : '',
                    isRecon ? 'is-recon-safe' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  data-location-id={loc.id}
                  aria-label={`真实地点 ${loc.name}`}
                >
                  {loc.imageUrl && (
                    <img src={loc.imageUrl} alt={loc.name} className="v3-loc-card__bg" />
                  )}
                  <div className="v3-loc-card__vignette" />
                  <div className="v3-loc-card__ornate-frame" aria-hidden="true" />

                  {locActions.length === 1 && (
                    <button
                      type="button"
                      className="v3-target-banner"
                      onClick={() => dispatchCommand(locActions[0]!)}
                    >
                      ✦ {locActions[0]!.label}
                    </button>
                  )}
                  {locActions.length > 1 && (
                    <div
                      className="v3-target-banner"
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'center',
                        gap: 4,
                        padding: '6px 8px',
                      }}
                    >
                      {locActions.map((act) => (
                        <button
                          key={act.actionId}
                          type="button"
                          className="v3-wb-btn is-primary"
                          style={{ padding: '3px 7px', fontSize: 11 }}
                          onClick={() => dispatchCommand(act)}
                        >
                          ✦ {act.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className={`v3-loc-card__header ${isRecon ? 'is-recon-left' : ''}`}>
                    <div className="v3-loc-card__title-block">
                      <span className="v3-loc-card__en">{loc.mapArea ?? loc.id}</span>
                      <h2 className="v3-loc-card__zh">{loc.name}</h2>
                    </div>
                    <div className="v3-loc-card__meta">
                      {loc.contestVp !== undefined && (
                        <span className="v3-loc-badge is-vp">竞争 +{loc.contestVp} VP</span>
                      )}
                      {loc.reconVp !== undefined && (
                        <span className="v3-loc-badge is-vp">侦查 +{loc.reconVp} VP</span>
                      )}
                    </div>
                  </div>

                  {locVm.events.length > 0 && (
                    <div className={`v3-event-strip ${locVm.events.length >= 2 ? 'is-dual' : 'is-single'}`}>
                      {locVm.events.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          className="v3-event-banner"
                          onClick={() => setInspectedCard(ev.card)}
                        >
                          <div className="v3-event-banner__thumb">
                            {ev.card.imageUrl && <img src={ev.card.imageUrl} alt={ev.card.name} />}
                          </div>
                          <div className="v3-event-banner__info">
                            <span className="v3-event-banner__name">{ev.card.name}</span>
                            <span className="v3-event-banner__vp">{ev.label}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Authoritative Battlefield Terrain Slots (2) & Workshop Mana Slots (4) */}
                  {loc.id === 'magic_workshop' && (
                    <div
                      aria-label="魔术工房四个回蓝位"
                      style={{
                        position: 'relative',
                        zIndex: 4,
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                        gap: 4,
                        margin: '4px 8px 0',
                      }}
                    >
                      {[2, 1, 1, 1].map((manaBonus, slotIdx) => {
                        const occupant = residents[slotIdx];
                        return (
                          <div
                            key={slotIdx}
                            style={{
                              padding: '4px 5px',
                              borderRadius: 6,
                              background: occupant
                                ? 'rgba(14, 116, 144, 0.45)'
                                : 'rgba(9, 13, 24, 0.72)',
                              border: occupant
                                ? '1px solid rgba(56, 189, 248, 0.75)'
                                : '1px dashed rgba(56, 189, 248, 0.38)',
                              textAlign: 'center',
                              fontSize: 10,
                              lineHeight: 1.25,
                            }}
                          >
                            <div style={{ color: '#7dd3fc', fontWeight: 800 }}>+{manaBonus} 蓝</div>
                            <div
                              style={{
                                color: occupant ? '#f8fafc' : '#64748b',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {occupant ? `P${occupant.seat}` : '空置'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(loc.id === 'miyama_town' || loc.id === 'shinto') && (() => {
                    const terrain = projection.match?.view.terrainSlots?.[loc.id];
                    const bonuses = terrain?.bonuses?.length ? terrain.bonuses : [2, 1];
                    const occupants = terrain?.occupants ?? [];
                    return (
                      <div
                        aria-label={`${loc.name}两个地利位`}
                        style={{
                          position: 'relative',
                          zIndex: 4,
                          display: 'grid',
                          gridTemplateColumns: `repeat(${bonuses.length}, minmax(0, 1fr))`,
                          gap: 6,
                          margin: '4px 8px 0',
                        }}
                      >
                        {bonuses.map((bonus, slotIdx) => {
                          const occId = occupants[slotIdx];
                          const occupant = occId
                            ? fixture.players.find((p) => p.id === occId)
                            : undefined;
                          return (
                            <div
                              key={slotIdx}
                              style={{
                                padding: '4px 6px',
                                borderRadius: 6,
                                background: occupant
                                  ? 'rgba(146, 64, 14, 0.45)'
                                  : 'rgba(9, 13, 24, 0.72)',
                                border: occupant
                                  ? '1px solid rgba(251, 191, 36, 0.8)'
                                  : '1px dashed rgba(212, 175, 55, 0.42)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 11,
                              }}
                            >
                              <span style={{ color: '#fde68a', fontWeight: 800 }}>
                                地利 +{bonus}
                              </span>
                              <span
                                style={{
                                  color: occupant ? '#fffbeb' : '#64748b',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {occupant ? `P${occupant.seat} ${occupant.isSelf ? '你' : occupant.masterName.slice(0, 3)}` : '空置'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* Placed Location Skill / Field Cards + Zone 3 Location Residuals */}
                  {(() => {
                    const fieldCards = fixture.cards.filter(
                      (c) => c.zone === 'field' && c.boardLocationId === loc.id,
                    );
                    const zone3Residuals = residualCards.filter(
                      (rc) =>
                        rc.residual?.bindingTarget.kind === 'location' &&
                        rc.residual.bindingTarget.locationId === loc.id,
                    );
                    if (fieldCards.length === 0 && zone3Residuals.length === 0) return null;
                    return (
                      <div className="v3-location-field-strip" aria-label={`${loc.name} 驻场地点技能与残留牌`}>
                        {fieldCards.map((fc) => {
                          const isFaceDown = fc.visibility === '暗置' || fc.name === '暗置卡';
                          return (
                            <div key={fc.instanceId} className="v3-location-field-chip">
                              <button
                                type="button"
                                className="v3-location-field-chip__inspect"
                                onClick={() => setInspectedCard(fc)}
                                title={`${fc.ownerLabel} · ${fc.name}（常驻生效 · 点击检视）`}
                              >
                                {!isFaceDown && fc.imageUrl ? (
                                  <img src={fc.imageUrl} alt={fc.name} className="v3-location-field-chip__art" />
                                ) : (
                                  <span className="v3-location-field-chip__back">◈</span>
                                )}
                                <span className="v3-location-field-chip__name">{fc.name}</span>
                              </button>
                            </div>
                          );
                        })}
                        {zone3Residuals.map((rc) => (
                          <button
                            key={rc.instanceId}
                            type="button"
                            className="v3-residual-chip"
                            onClick={() => setInspectedCard(rc)}
                            title={`Zone 3 地点残留 · 控制者 ${rc.residual?.controllerPlayerId}`}
                          >
                            ⏳{rc.name}
                          </button>
                        ))}
                      </div>
                    );
                  })()}

                  <div className={`v3-residents-stage ${isRecon ? 'is-recon-left-stage' : ''}`}>
                    {residents.length === 0 ? (
                      <div className="v3-loc-empty">{isRecon ? '0/1 空置' : '暂无御主驻留'}</div>
                    ) : (
                      residents.map((p) => {
                        const attackCardIds = p.attackAreaCardIds ?? [];
                        return (
                          <div key={p.id} className={`v3-medallion-unit ${p.isSelf ? 'is-self' : ''}`}>
                            <div className="v3-medallion-core">
                              <div className="v3-medallion-ring">
                                {p.masterImageUrl && (
                                  <img src={p.masterImageUrl} alt={p.masterName} className="v3-medallion-avatar" />
                                )}
                              </div>
                              <div className="v3-medallion-readout">
                                <span className="v3-medallion-name">{p.isSelf ? '你' : p.masterName}</span>
                                {p.totalPower !== undefined && (
                                  <span className="v3-medallion-power">威 {p.totalPower}</span>
                                )}
                              </div>
                            </div>
                            {attackCardIds.length > 0 && (
                              <div
                                className="v3-public-cards"
                                aria-label={`${p.isSelf ? '你' : p.masterName} 本轮战场出牌`}
                              >
                                {attackCardIds.slice(0, 3).map((cid) => {
                                  const card = vm.cardsById.get(cid);
                                  if (!card) return null;
                                  const isFaceDown = card.visibility === '暗置' || card.name === '暗置卡';
                                  return (
                                    <button
                                      key={cid}
                                      type="button"
                                      className={`v3-mini-pub-card ${isFaceDown ? 'is-face-down' : ''}`}
                                      onClick={() => setInspectedCard(card)}
                                      title={`本轮战场出牌：${card.name}`}
                                    >
                                      {!isFaceDown && card.imageUrl ? (
                                        <img src={card.imageUrl} alt={card.name} className="v3-mini-pub-card__art" />
                                      ) : (
                                        <TarotCardBackSvg compact />
                                      )}
                                      {isFaceDown && (
                                        <span className="v3-mini-pub-card__tag">暗</span>
                                      )}
                                      {!isFaceDown && card.currentPower !== undefined && (
                                        <span style={{ position: 'absolute', bottom: 2, left: 2 }}>
                                          <V3CardPower card={card} />
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
                {idx < orderedLocations.length - 1 && (
                  <div className="v3-move-connector">
                    <MovementCostDiamond cost={loc.moveCostToNext ?? connectorCosts[idx] ?? 1} />
                  </div>
                )}
              </React.Fragment>
            );
          });
          })()}
        </div>
      </main>

      {/* 3. Right Tabbed Overlay: PhaseAbilityPanel + Authoritative Log & PassiveEffectPresentation */}
      <aside className={`v3-right-log ${rightCollapsed ? 'is-collapsed' : ''}`} aria-label="阶段能力与行动日志右侧面板">
        {rightCollapsed ? (
          <button
            type="button"
            className="v3-right-log__expand-btn"
            onClick={() => setRightCollapsed(false)}
          >
            ◂ 能力({abilityCount}) / 日志
          </button>
        ) : (
          <>
            <div className="v3-right-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'abilities'}
                className={`v3-right-tab ${rightTab === 'abilities' ? 'is-active' : ''}`}
                onClick={() => setRightTab('abilities')}
              >
                阶段能力 ({abilityCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'log'}
                className={`v3-right-tab ${rightTab === 'log' ? 'is-active' : ''}`}
                onClick={() => setRightTab('log')}
              >
                行动与被动日志 ({vm.logs.length})
              </button>
              <button
                type="button"
                className="v3-right-log__toggle"
                onClick={() => setRightCollapsed(true)}
                aria-label="收起右侧面板"
              >
                ▸
              </button>
            </div>

            <div className="v3-right-tab-body">
              {rightTab === 'abilities' ? (
                <>
                  {blockingWindowInfo &&
                    blockingWindowInfo.clientId &&
                    blockingWindowInfo.clientId !== activeClientId && (
                      <div
                        aria-label="其他席位待处理窗口提示"
                        style={{
                          padding: '8px 10px',
                          marginBottom: 8,
                          borderRadius: 8,
                          background: 'rgba(30, 58, 138, 0.42)',
                          border: '1px solid rgba(96, 165, 250, 0.72)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <span style={{ fontSize: 12, color: '#dbeafe' }}>
                          等待 <strong>P{blockingWindowInfo.seatNum}</strong> 处理：
                          {blockingWindowInfo.kind}
                        </span>
                        <button
                          type="button"
                          className="v3-wb-btn is-primary"
                          style={{ padding: '4px 10px', fontSize: 11, flexShrink: 0 }}
                          onClick={() => {
                            setAutoFollowPriority(false);
                            setActiveClientId(blockingWindowInfo.clientId!);
                          }}
                        >
                          切至 P{blockingWindowInfo.seatNum} 处理
                        </button>
                      </div>
                    )}
                  {(fixture.directives ?? []).filter((d) => d.status === 'pending').length > 0 && (
                    <div
                      aria-label="待确认主持人指令"
                      style={{
                        padding: '8px 10px',
                        marginBottom: 8,
                        borderRadius: 8,
                        background: 'rgba(146, 64, 14, 0.35)',
                        border: '1px solid rgba(251, 191, 36, 0.65)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <span style={{ fontSize: 11, color: '#fde68a', fontWeight: 700 }}>
                        ✦ 待确认指令（处理后方可推进）
                      </span>
                      {(fixture.directives ?? [])
                        .filter((d) => d.status === 'pending')
                        .map((d) => (
                          <div
                            key={d.id}
                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                          >
                            <span style={{ fontSize: 12, color: '#fffbeb' }}>{d.label}</span>
                            <button
                              type="button"
                              className="v3-wb-btn is-primary"
                              style={{ padding: '4px 10px', fontSize: 11, flexShrink: 0 }}
                              onClick={() => handleConsumeDirective(d.id)}
                            >
                              确认指令
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                  <V3PhaseAbilityPanel
                    phaseLabel={vm.phase}
                    availableActions={vm.availableActions}
                    interactionWindows={vm.interactionWindows}
                    cardsById={vm.cardsById}
                    cardZoneLabelById={cardZoneLabelById}
                    pendingReveal={vm.pendingReveal}
                    swapBottom={vm.swapBottom}
                    backendRejection={sandboxNotice ?? vm.backendRejection}
                    onDispatchAction={dispatchCommand}
                    onInspectCard={(card) => setInspectedCard(card)}
                  />
                </>
              ) : (
                <div className="v3-passive-and-log" aria-label="实时对局行动与被动日志">
                  {passiveLogs.length > 0 && (
                    <div className="v3-passive-strip" aria-label="权威被动触发记录">
                      <span className="v3-passive-strip__title">⚡ Runtime 自动被动触发</span>
                      {passiveLogs.slice(-3).map((entry) => (
                        <div key={entry.id} className="v3-passive-strip__item">
                          {entry.message}
                        </div>
                      ))}
                    </div>
                  )}
                  <ol className="v3-right-log__list">
                    {[...vm.logs].reverse().map((entry) => (
                      <li key={entry.id} className="v3-log-item">
                        <div className="v3-log-item__body">
                          <span className="v3-log-item__actor">{entry.type}</span>
                          <p className="v3-log-item__summary">{entry.message}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </>
        )}
      </aside>

      {/* 4. Bottom Real Runtime PlayCommitWorkspace */}
      <footer className="v3-bottom-dock" aria-label="底部真实对局双牌工作台">
        <div className="v3-workbench-shell is-f03-grid">
          <section className="v3-wb-section v3-wb-master">
            <div className="v3-master-hud__summary">
            <button
              type="button"
              className="v3-master-hud__portrait-wrap"
              onClick={() => setMasterSkillsModalOpen(true)}
              title="点击查看御主能力、技能与令咒"
              style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer' }}
            >
              {selfPlayer.masterImageUrl && (
                <img src={selfPlayer.masterImageUrl} alt={selfPlayer.masterName} className="v3-master-hud__avatar" />
              )}
              <span className="v3-master-hud__nameplate">{selfPlayer.masterName}</span>
            </button>
            <div className="v3-master-hud__resources">
              <div className="v3-mana-header">
                <span className="v3-mana-header__label">魔力</span>
                <span className="v3-mana-header__value">{selfPlayer.mana} / 12</span>
              </div>
              <div className="v3-mana-bar">
                <div
                  className="v3-mana-bar__trail"
                  style={{ width: `${Math.min(100, (selfPlayer.mana / 12) * 100)}%` }}
                />
                <div
                  className="v3-mana-bar__fill is-liquid"
                  style={{ width: `${Math.min(100, (selfPlayer.mana / 12) * 100)}%` }}
                />
              </div>
              <div className="v3-seals-row">
                {Array.from({ length: 3 }, (_, idx) => (
                  <CommandSealCrest key={idx} index={idx} active={idx < selfPlayer.commandSpells} size={20} />
                ))}
              </div>
              <div className="v3-master-hud__meta-pills">
                <span>🏆 {selfPlayer.vp} VP</span>
                <span>手牌 {fixture.self.hand.length}</span>
                <V3OwnDiscard cardIds={fixture.self.discard ?? []} cardsById={vm.cardsById} onInspect={setInspectedCard} />
                {fixture.self.deck && (
                  <button
                    type="button"
                    className="v3-proto-switcher__btn"
                    style={{ padding: '1px 6px', fontSize: 11 }}
                    onClick={() => setDeckModalOpen(true)}
                  >
                    牌库 {fixture.self.deck.remaining ?? fixture.self.deck.size}/{fixture.self.deck.size}
                  </button>
                )}
                <button
                  type="button"
                  className="v3-proto-switcher__btn"
                  style={{ padding: '1px 6px', fontSize: 11 }}
                  onClick={() => setMasterSkillsModalOpen(true)}
                >
                  御主能力 ({(fixture.self.masterSkills?.length ?? 0) + (fixture.self.commandSpells?.length ?? 0)})
                </button>
              </div>
            </div>
            </div>
            {(() => {
              const zone2Residuals = residualCards.filter(
                (rc) =>
                  rc.residual?.bindingTarget.kind === 'player' &&
                  rc.residual.bindingTarget.playerId === selfPlayer.id,
              );
              const ownTokens = selfPlayer.tokens ?? [];
              if (ownTokens.length === 0 && zone2Residuals.length === 0) return null;
              return (
                <div className="v3-u02-status-bar" aria-label="本家 U-02 状态标记与残留区">
                  {ownTokens.map((tk) => (
                    <span
                      key={tk.id}
                      className={`v3-token-chip is-${tk.tone}`}
                      title={tk.summaryZh ?? tk.labelZh}
                    >
                      {tk.labelZh}{tk.stacks > 1 ? `×${tk.stacks}` : ''}
                    </span>
                  ))}
                  {zone2Residuals.map((rc) => (
                    <button
                      key={rc.instanceId}
                      type="button"
                      className="v3-residual-chip"
                      onClick={() => setInspectedCard(rc)}
                      title={`Zone 2 本家残留：${rc.name}`}
                    >
                      ⏳{rc.name}
                    </button>
                  ))}
                </div>
              );
            })()}
            <V3MasterAttackCards cards={masterAttackCards} actions={vm.availableActions}
              onDispatch={dispatchCommand} onInspect={setInspectedCard} />
          </section>

          <div className="v3-wb-divider" />

          <div className="v3-commit-workspace-core">
            {/* Real Server-Staged Dual-Card Tray */}
            <section className="v3-commit-tray" aria-label="服务端权威攻击暂存区">
              <div className="v3-commit-tray__head">
                <span className="v3-commit-tray__title">待确认攻击区</span>
                <span className="v3-commit-tray__count">普通 {stagedCards.length - additionalCount} · 追加 {additionalCount}</span>
              </div>
              <V3StagedAttackCards
                cards={stagedCards}
                stagedEntries={fixture.self.stagedAttackEntries}
              />
            </section>

            {/* Real Hand */}
            <section className="v3-hand-selection-area" aria-label="真实手牌区">
              <div className="v3-hand-fan">
                {handIds.map((cid, index) => {
                  const card = vm.cardsById.get(cid);
                  if (!card) return null;
                  const { faceUp, faceDown, hasDualMode } = resolveCardStageActions(
                    vm.availableActions,
                    cid,
                  );
                  const canStage = Boolean(faceUp || faceDown);
                  const popoverOpen = modePopoverCardId === cid;
                  return (
                    <div
                      key={cid}
                      className={`v3-hand-card-wrap ${popoverOpen ? 'has-popover-open' : ''}`}
                      style={{ zIndex: popoverOpen ? 60 : 5 + index }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {popoverOpen && (
                        <div
                          className="v3-card-mode-popover"
                          role="menu"
                          aria-label={`操作 ${card.name}`}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            className="v3-card-mode-popover__btn is-inspect"
                            onClick={() => {
                              setModePopoverCardId(null);
                              setInspectedCard(card);
                            }}
                          >
                            检视卡牌
                          </button>
                          {faceUp && (
                            <button
                              type="button"
                              role="menuitem"
                              className="v3-card-mode-popover__btn is-face-up"
                              onClick={() => {
                                setModePopoverCardId(null);
                                dispatchCommand(faceUp);
                              }}
                            >
                              {hasDualMode ? '明置打出' : '加入攻击区'}
                            </button>
                          )}
                          {faceDown && (
                            <button
                              type="button"
                              role="menuitem"
                              className="v3-card-mode-popover__btn is-face-down"
                              onClick={() => {
                                setModePopoverCardId(null);
                                dispatchCommand(faceDown);
                              }}
                            >
                              暗置盖放
                            </button>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        className={`v3-hand-card ${canStage ? '' : 'is-unplayable'} ${hasDualMode ? 'is-dual-mode' : ''}`}
                        onClick={() => handleCardSingleClick(card)}
                        onDoubleClick={() => handleCardDoubleClick(card)}
                        aria-label={`真实手牌 ${card.name}`}
                        aria-haspopup="menu"
                        aria-expanded={popoverOpen}
                      >
                        {card.imageUrl && (
                          <img src={card.imageUrl} alt={card.name} className="v3-hand-card__art" />
                        )}
                        <div className="v3-hand-card__scrim" />
                        <div className="v3-hand-card__top">
                          {card.cost !== undefined && <span className="v3-card-pip is-cost">费 {card.cost}</span>}
                          <V3CardPower card={card} />
                          {hasDualMode && <span className="v3-card-pip is-dual">明/暗</span>}
                          {card.requiredAdditionalPlay && <span className="v3-card-pip is-additional">＋追加</span>}
                          {card.ownerKnownExposure === 'public_revealed' && (
                            <span className="v3-card-pip is-exposed" title="全场已公开">已公开</span>
                          )}
                          {card.ownerKnownExposure === 'rule_authorized_peek_notice' && (
                            <span className="v3-card-pip is-peeked" title="规则授权提示：曾被窥视">曾窥视</span>
                          )}
                        </div>
                        {card.tokens && card.tokens.length > 0 && (
                          <div className="v3-card-token-row">
                            {card.tokens.map((tk) => (
                              <span key={tk.id} className={`v3-token-chip is-${tk.tone}`} title={tk.summaryZh ?? tk.labelZh}>
                                {tk.labelZh}{tk.stacks > 1 ? `×${tk.stacks}` : ''}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="v3-hand-card__bottom">
                          <span className="v3-hand-card__name">{card.name}</span>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Real Authoritative Action & Phase Controls */}
            <section className="v3-action-summary" aria-label="真实对局阶段与确认控制">
              <div className="v3-summary-head">
                <span className="v3-summary-head__title">{vm.decisionTitle}</span>
                <span className="v3-summary-phase">{vm.phase}</span>
              </div>
              <div className="v3-summary-body">
                {vm.decisionTitle === '选择部署地点' && (
                  <span style={{ fontSize: 11, color: '#fde68a' }}>
                    ✦ 请先点击上方地图地点完成部署
                  </span>
                )}
                {skipMoveAction && (
                  <button
                    type="button"
                    className="v3-wb-btn is-secondary"
                    onClick={() => dispatchCommand(skipMoveAction)}
                  >
                    {skipMoveAction.label}
                  </button>
                )}
                {emptyRegularPlayAction && (
                  <button
                    type="button"
                    className="v3-wb-btn is-secondary"
                    onClick={() => dispatchCommand(emptyRegularPlayAction)}
                  >
                    {emptyRegularPlayAction.label}
                  </button>
                )}
              </div>
              <div className="v3-commit-bar">
                {cancelStagedAction && (
                  <button
                    type="button"
                    className="v3-wb-btn is-secondary"
                    onClick={() => dispatchCommand(cancelStagedAction)}
                  >
                    取消暂存
                  </button>
                )}
                {confirmStagedAction ? (
                  <button
                    type="button"
                    className="v3-wb-btn is-primary"
                    onClick={() => dispatchCommand(confirmStagedAction)}
                  >
                    确认出牌：普通 {stagedCards.length - additionalCount}＋追加 {additionalCount}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="v3-wb-btn is-primary"
                    disabled={vm.endTurnDisabled}
                    onClick={handleEndTurn}
                  >
                    {vm.endDecisionLabel}
                  </button>
                )}
              </div>
            </section>
          </div>

          <div className="v3-wb-divider" />

          {/* Far Right: Real Servant Skills (with F05-B1 Sealed Row & F05-B5 Passive Lamp) */}
          {(() => {
            const isCardExhaustedForMatch = (card: InspectableCard) =>
              card.playLifecycle === 'exhausted_for_match' &&
              (!card.abilityUsageStates?.length ||
                card.abilityUsageStates.every((u) => u.state === 'exhausted_for_match'));
            const resolvedSkillCards = skillIds
              .map((cid) => vm.cardsById.get(cid))
              .filter((c): c is InspectableCard => c !== undefined);
            const derivedSkillCards = resolvedSkillCards.filter((c) => c.cardType === '衍生说明');
            const physicalSkillCards = resolvedSkillCards.filter((c) => c.cardType !== '衍生说明');
            const activeSkillCards = physicalSkillCards.filter((c) => !isCardExhaustedForMatch(c));
            const sealedSkillCards = physicalSkillCards.filter((c) => isCardExhaustedForMatch(c));
            return (
          <section className="v3-wb-section v3-wb-skills" aria-label="真实从者技能区">
            <div className="v3-skill-altar__label">
              <span>从者技能 · 宝具</span>
              <span className="v3-skill-altar__hint">权威投影</span>
            </div>
            <div className="v3-skill-altar__cards">
              {activeSkillCards.map((card) => {
                const cid = card.instanceId;
                const { faceUp, faceDown, hasDualMode } = resolveCardStageActions(
                  vm.availableActions,
                  cid,
                );
                const popoverOpen = modePopoverCardId === cid;
                const passiveStatus = passiveStateByCardId.get(cid);
                const usedThisRound =
                  card.playLifecycle === 'exhausted_for_round' ||
                  card.abilityUsageStates?.some((u) => u.state === 'used_this_round');
                return (
                  <div
                    key={cid}
                    className={`v3-skill-card-shell ${popoverOpen ? 'has-popover-open' : ''}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {popoverOpen && (
                      <div
                        className="v3-card-mode-popover"
                        role="menu"
                        aria-label={`操作 ${card.name}`}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          className="v3-card-mode-popover__btn is-inspect"
                          onClick={() => {
                            setModePopoverCardId(null);
                            setInspectedCard(card);
                          }}
                        >
                          检视卡牌
                        </button>
                        {faceUp && (
                          <button
                            type="button"
                            role="menuitem"
                            className="v3-card-mode-popover__btn is-face-up"
                            onClick={() => {
                              setModePopoverCardId(null);
                              dispatchCommand(faceUp);
                            }}
                          >
                            {hasDualMode ? '明置打出' : '加入攻击区'}
                          </button>
                        )}
                        {faceDown && (
                          <button
                            type="button"
                            role="menuitem"
                            className="v3-card-mode-popover__btn is-face-down"
                            onClick={() => {
                              setModePopoverCardId(null);
                              dispatchCommand(faceDown);
                            }}
                          >
                            暗置盖放
                          </button>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      className={`v3-skill-card ${hasDualMode ? 'is-dual-mode' : ''} ${usedThisRound ? 'is-round-used' : ''}`}
                      onClick={() => handleCardSingleClick(card)}
                      onDoubleClick={() => handleCardDoubleClick(card)}
                      aria-label={`真实技能 ${card.name}`}
                      aria-haspopup="menu"
                      aria-expanded={popoverOpen}
                    >
                      {card.imageUrl && (
                        <img src={card.imageUrl} alt={card.name} className="v3-skill-card__art" />
                      )}
                      <div className="v3-skill-card__scrim" />
                      <div className="v3-skill-card__top">
                        {card.cost !== undefined && <span className="v3-card-pip is-cost">费 {card.cost}</span>}
                        <V3CardPower card={card} />
                        {hasDualMode && <span className="v3-card-pip is-dual">明/暗</span>}
                        {card.requiredAdditionalPlay && <span className="v3-card-pip is-additional">＋追加</span>}
                        {passiveStatus && (
                          <span
                            className={`v3-passive-lamp is-${passiveStatus}`}
                            title={
                              passiveStatus === 'active'
                                ? '被动持续生效中'
                                : passiveStatus === 'suppressed'
                                  ? '被动已被压制'
                                  : '被动未激活'
                            }
                          >
                            {passiveStatus === 'active' ? '●生效' : passiveStatus === 'suppressed' ? '●压制' : '○未启'}
                          </span>
                        )}
                      </div>
                      {card.tokens && card.tokens.length > 0 && (
                        <div className="v3-card-token-row">
                          {card.tokens.map((tk) => (
                            <span key={tk.id} className={`v3-token-chip is-${tk.tone}`} title={tk.summaryZh ?? tk.labelZh}>
                              {tk.labelZh}{tk.stacks > 1 ? `×${tk.stacks}` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="v3-skill-card__bottom">
                        <span className="v3-skill-card__name">{card.name}</span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
            {derivedSkillCards.length > 0 && (
              <div className="v3-skill-derived-row" aria-label="衍生参考卡（只读检视）">
                <span className="v3-skill-derived-row__label">衍生说明</span>
                <div className="v3-skill-derived-row__list">
                  {derivedSkillCards.map((dc) => (
                    <button
                      key={dc.instanceId}
                      type="button"
                      className="v3-skill-derived-chip"
                      onClick={() => setInspectedCard(dc)}
                      title={`${dc.name}（衍生参考卡 · 点击检视详情）`}
                    >
                      {dc.imageUrl && (
                        <img className="v3-skill-derived-chip__thumb" src={dc.imageUrl} alt="" />
                      )}
                      <span className="v3-skill-derived-chip__name">{dc.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {sealedSkillCards.length > 0 && (
              <div className="v3-skill-sealed-row" aria-label="本局已耗尽技能封印横排">
                <span className="v3-skill-sealed-row__label">已耗尽（仅检视）</span>
                <div className="v3-skill-sealed-row__list">
                  {sealedSkillCards.map((sc) => (
                    <button
                      key={sc.instanceId}
                      type="button"
                      className="v3-skill-sealed-chip"
                      onClick={() => setInspectedCard(sc)}
                      title={sc.exhaustedReasonZh ?? '本局已耗尽 · 仅可检视'}
                    >
                      {sc.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
            );
          })()}
        </div>
      </footer>

      {/* Card Inspector Portal */}
      <V3CardInspector cardId={inspectedCard?.instanceId} cardsById={vm.cardsById} onClose={()=>setInspectedCard(null)} />

      {/* Deck Composition Modal */}
      {deckModalOpen && fixture.self.deck && (
        <div
          className="v3-inspector-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="牌库构成详情"
          onClick={() => setDeckModalOpen(false)}
        >
          <div
            className="v3-inspector-card"
            style={{ maxWidth: 560, gridTemplateColumns: '1fr', padding: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="v3-inspector-card__close"
              onClick={() => setDeckModalOpen(false)}
            >
              ✕
            </button>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, letterSpacing: '0.14em', color: '#d4af37' }}>
                  牌组构成 · 含手牌、弃牌和已打出牌，不含移出游戏
                </div>
                <h3 style={{ margin: '4px 0 0', color: '#fff8e7' }}>
                  {selfPlayer.masterName} / {selfPlayer.servantName}
                </h3>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 12, color: '#cbd5e1' }}>
                <span>总计 {fixture.self.deck.size} 张</span>
                {fixture.self.deck.remaining !== undefined && (
                  <span>牌库余量 {fixture.self.deck.remaining}</span>
                )}
                <span>力量 {fixture.self.deck.attributeCounts.strength}</span>
                <span>敏捷 {fixture.self.deck.attributeCounts.agility}</span>
                <span>魔术 {fixture.self.deck.attributeCounts.magecraft}</span>
                <span>特殊 {fixture.self.deck.attributeCounts.special}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                {(fixture.self.deck.currentEntries ?? fixture.self.deck.entries).map(
                  (entry, idx) => {
                    const label = deckEntryLabel(entry);
                    return (
                      <div
                        key={`${entry.cardId ?? entry.attribute}-${entry.printedValue ?? idx}`}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          padding: '6px 10px',
                          borderRadius: 6,
                          background: 'rgba(255, 255, 255, 0.05)',
                          border: '1px solid rgba(201, 164, 92, 0.22)',
                          fontSize: 12,
                          color: '#f1f5f9',
                        }}
                      >
                        <span>{label}</span>
                        <strong style={{ color: '#f5d07a' }}>× {entry.copies}</strong>
                      </div>
                    );
                  },
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Master Skills & Command Spells Modal */}
      {masterSkillsModalOpen && (
        <div
          className="v3-inspector-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="御主能力与令咒详情"
          onClick={() => setMasterSkillsModalOpen(false)}
        >
          <div
            className="v3-inspector-card"
            style={{ maxWidth: 620, gridTemplateColumns: '1fr', padding: 20, maxHeight: '82vh', overflow: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="v3-inspector-card__close"
              onClick={() => setMasterSkillsModalOpen(false)}
            >
              ✕
            </button>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, letterSpacing: '0.14em', color: '#d4af37' }}>
                  MASTER ABILITIES · 御主能力与令咒
                </div>
                <h3 style={{ margin: '4px 0 0', color: '#fff8e7' }}>
                  {selfPlayer.masterName}
                </h3>
              </div>
              {[...(fixture.self.masterSkills ?? []), ...(fixture.self.commandSpells ?? [])].length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>当前视角下暂无可显示的御主能力卡。</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[...(fixture.self.masterSkills ?? []), ...(fixture.self.commandSpells ?? [])].map((cid) => {
                    const card = vm.cardsById.get(cid);
                    if (!card) return null;
                    return (
                      <div
                        key={cid}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 8,
                          background: 'rgba(255, 255, 255, 0.04)',
                          border: '1px solid rgba(201, 164, 92, 0.28)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ color: '#fde68a', fontSize: 13 }}>{card.name}</strong>
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>{card.cardType}</span>
                        </div>
                        <p style={{ margin: 0, fontSize: 12, color: '#e2e8f0', whiteSpace: 'pre-line', lineHeight: 1.5 }}>
                          {card.rulesSummaryZh}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top Tarot Seat Public Intelligence Modal (F05-A1: current public info only) */}
      {intelSeatPlayerId && (() => {
        const intelPlayer = fixture.players.find((p) => p.id === intelSeatPlayerId);
        if (!intelPlayer) return null;
        const attackSet = new Set(intelPlayer.attackAreaCardIds ?? []);
        const attackCards = (intelPlayer.attackAreaCardIds ?? [])
          .map((id) => vm.cardsById.get(id))
          .filter((card): card is InspectableCard => Boolean(card));
        const otherPublicCards = (intelPlayer.publicRevealedCardIds ?? [])
          .filter((id) => !attackSet.has(id))
          .map((id) => vm.cardsById.get(id))
          .filter((card): card is InspectableCard => Boolean(card));
        const publicMasterSkills = (intelPlayer.publicMasterSkillIds ?? [])
          .map((id) => vm.cardsById.get(id))
          .filter((card): card is InspectableCard => Boolean(card));
        const canSeeServantName = Boolean(intelPlayer.servantRevealed || intelPlayer.isSelf);
        return (
          <div
            className="v3-inspector-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="当期公开情报档案"
            onClick={() => setIntelSeatPlayerId(null)}
          >
            <div
              className="v3-inspector-card"
              style={{ maxWidth: 620, gridTemplateColumns: '1fr', padding: 20, maxHeight: '82vh', overflow: 'auto' }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="v3-inspector-card__close"
                onClick={() => setIntelSeatPlayerId(null)}
                aria-label="关闭情报档案"
              >
                ✕
              </button>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <div style={{ fontSize: 11, letterSpacing: '0.14em', color: '#d4af37' }}>
                    SEAT {intelPlayer.seat} PUBLIC INTELLIGENCE · 当期已公开信息（与本轮战场出牌隔离）
                  </div>
                  <h3 style={{ margin: '4px 0 0', color: '#fff8e7' }}>
                    {intelPlayer.masterName} · {canSeeServantName ? intelPlayer.servantName : '从者真名未公开'}
                  </h3>
                </div>

                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#93c5fd', marginBottom: 6 }}>
                    本轮战场出牌（{attackCards.length} 张）
                  </div>
                  {attackCards.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>本轮尚未在攻击区打出卡牌。</p>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {attackCards.map((card) => (
                        <button
                          key={card.instanceId}
                          type="button"
                          className="v3-wb-btn is-secondary"
                          onClick={() => {
                            setIntelSeatPlayerId(null);
                            setInspectedCard(card);
                          }}
                        >
                          {card.name}（{card.visibility}）
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#fde68a', marginBottom: 6 }}>
                    当期其他已公开卡牌（{otherPublicCards.length} 张）
                  </div>
                  {otherPublicCards.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>当前无其他公开状态卡牌。</p>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {otherPublicCards.map((card) => (
                        <button
                          key={card.instanceId}
                          type="button"
                          className="v3-wb-btn is-secondary"
                          onClick={() => {
                            setIntelSeatPlayerId(null);
                            setInspectedCard(card);
                          }}
                        >
                          {card.name}（{card.cardType}）
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {publicMasterSkills.length > 0 && (
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
                      公开御主技能与令咒（{publicMasterSkills.length}）
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {publicMasterSkills.map((card) => (
                        <button
                          key={card.instanceId}
                          type="button"
                          className="v3-wb-btn is-secondary"
                          onClick={() => {
                            setIntelSeatPlayerId(null);
                            setInspectedCard(card);
                          }}
                        >
                          {card.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(() => {
                  const exposed = fixture.exposedIntelByPlayer?.[intelPlayer.id] ?? [];
                  if (exposed.length === 0) return null;
                  return (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#c4b5fd', marginBottom: 6 }}>
                        历史已曝光情报（与本轮战场出牌隔离 · {exposed.length}）
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {exposed.map((ex) => {
                          const card = vm.cardsById.get(ex.instanceId);
                          return (
                            <button
                              key={`${ex.instanceId}-${ex.firstExposedRound}`}
                              type="button"
                              className="v3-wb-btn is-secondary"
                              onClick={() => {
                                if (card) {
                                  setIntelSeatPlayerId(null);
                                  setInspectedCard(card);
                                }
                              }}
                            >
                              {card?.name ?? ex.definitionId} · {ex.scope === 'public' ? '全场公开' : '私密已知'} (R{ex.firstExposedRound})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {(() => {
                  const bd = breakdownsByPlayer[intelPlayer.id];
                  if (!bd) return null;
                  return (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#86efac', marginBottom: 6 }}>
                        战斗阶段威力拆解（行动基础 {bd.basePower} → 最终 {bd.effectivePower}）
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 12, color: '#e2e8f0' }}>
                        {bd.modifiers.length === 0 ? (
                          <span>无阶段修正</span>
                        ) : (
                          bd.modifiers.map((m, idx) => (
                            <span key={idx} className="v3-token-chip is-neutral">
                              {m.label} {m.value >= 0 ? `+${m.value}` : m.value}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })()}

                {(() => {
                  const derived = (fixture.derivedReferenceCards ?? []).filter(
                    (d) => d.ownerPlayerId === intelPlayer.id,
                  );
                  if (derived.length === 0) return null;
                  return (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#fde68a', marginBottom: 6 }}>
                        派生参考卡（未入场 · {derived.length}）
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {derived.map((d) => {
                          const refCard = vm.cardsById.get(`derived-ref-${d.ownerPlayerId}-${d.definitionId}`);
                          return (
                            <button
                              key={d.definitionId}
                              type="button"
                              className="v3-wb-btn is-secondary"
                              onClick={() => {
                                if (refCard) {
                                  setIntelSeatPlayerId(null);
                                  setInspectedCard(refCard);
                                }
                              }}
                              title={d.printedText ?? d.name}
                            >
                              {d.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Non-blocking VFX Layer (pointer-events: none) */}
      <V3VfxOverlay />
      <V3PhaserVfxLayer ref={phaserVfxRef} />
    </div>
  );
}
