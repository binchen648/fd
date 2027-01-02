import {resolveCardImageUrl} from '../../state/fd-asset-registry';
import {originText,powerReason} from './battle-explanation';
import { PseudoVp, pseudoVpHint, VpCrestSvg } from './PseudoVp';
import { V3RyuunosukeSealArt } from './V3RyuunosukeSealArt';
import { sionExperienceCues, type SionExperienceCue } from '../../state/sion-training-display';
import { resolveGrailCeremony } from './grail/grail-victory';
import { V3GrailReplayButton, V3GrailVictoryOverlay } from './grail/V3GrailVictoryOverlay';
import { formatSixCategoryPowerBreakdown } from './effect-labels';
import { BroadcastStrip, settlementText } from './BroadcastStrip';
import { useJournalHistory } from './f06a/useJournalHistory';
import { JournalTicker } from './f06a/JournalTicker';
import {presentedResourceCues, type PresentationEffect, type PresentationFrame} from './presentation-queue';
import { journalAwards, journalTurn } from './f06a/journal-receipts';
import {BoardSlots,linkSeat,BoardTravel,rewardFlight,locationAwards,describeDeployment,type BoardPlaces} from './BoardSlots';
import { menuKey, tabKey, TableDialog, useSystemReducedMotion } from './TableAccess';
import { describeOrdinaryPlayRestrictions } from './f05d/f05d-card-actions';
import { commandKey, playChoiceLabel, routeTableActions, submitAttrs } from './table-action-owners';
import { buildTactics, type TacticEntry, type TacticGroup } from './TableTactics';
import { TableAscensionSlot, TableAscensionVfx } from './TableAscension';
import {SituationEffectBar} from '../../components/SituationEffectBar';
import { PublicRulerSealGuide } from '../../components/PublicRulerSealGuide';
import { MobileOverlayPortal, useMobileViewport } from '../../components/MobileLandscapeShell';
import { useMobileLongPressInspect } from '../../components/useMobileLongPressInspect';
import { FdImage } from '../../components/FdImage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MatchRoom, MatchRoomProjection, MatchRoomSnapshot } from '@fd/rules/match-room';
import { decodeLocalRoomSnapshot, encodeLocalRoomSnapshot } from '../../state/local-room-snapshot';
import { projectRemoteRoomFixture, projectOwnServantOverviewInspection, OWN_SERVANT_OVERVIEW_PREFIX, deckEntryLabel } from '../../state/remote-room-fixture';
import type { RemoteMatchRoomClient } from '../../state/match-room-client';
import type { LocalAiSpeed, RoomAiCue, RoomSession } from '../../session/room-session';
import { deriveArcaneTableViewModel } from '../../state/arcane-table-adapter';
import type {
  ClientAvailableAction,
  InspectableCard,
  PlaytestClientFixture,
} from '../../state/playtest-fixture-loader';
import { V3PhaseAbilityPanel } from './V3PhaseAbilityPanel';
import { AmakusaPublicAllies } from './AmakusaPublicAllies';
import { PepePublicIndia } from './PepePublicIndia';
import { PEPE_NIRVANA,pepePrintedFace } from '../../state/pepe-printed-faces';
import {
  isFaceDownAction, resolveCardStageActions, resolveDropChoices,
} from './live-attack-workspace';
import { MovementCostDiamond, CommandSealCrest, TarotCardBackSvg } from './V3SvgOrnaments';
import type { AnimationSpeed, CardFlightRect } from './vfx/vfx-types';
import { V3VfxOverlay } from './vfx/V3VfxOverlay';
import { microVfxController } from './vfx/MicroVfxController';
import { V3MicroVfxOverlay } from './vfx/V3MicroVfxOverlay';
import { F06CRuleVfxTracker, type F06CRuleVfxPulse } from './f06c/f06c-rule-vfx';
import { V3RuleVfxOverlay } from './f06c/V3RuleVfxOverlay';
import { isCardExhaustedForMatch } from './f05d/f05d-card-meta';
import { vfxDispatcher, type UnifiedVfxEvent } from './vfx/VfxDispatcher';
import {
  classifyActivateAbilityOutcome,
  ResidualTransitionTracker,
  routeProjectedVisualEvents,
} from './vfx/authoritative-vfx-router';
import { ActionGuide, effectHistory } from './ActionGuide';
import { V3OpponentDiscard } from './opponent-discard';
import { V3PrivateDeckBottom } from './private-deck-bottom';
import { FEEDBACK_MS, isConsoleFeedback, useOperationPanel } from './useOperationPanel';
import { interactionFace, interactionTitle, isLocationCandidateFor, resolveWindowActionDisplay, targetChoiceLabel } from './target-choice-display';
import { TableVisualStream, visibleTerminals, isTerminal, type TerminalReceipt } from './table-visual-stream';
import { TableEffectCues, confirmedEffect } from './TableEffectCues';
import { TableOutcomes, TableChain, tableWaitLabel } from './TableChain';
import { TablePower, TableSound } from './TableFeedback';
import { V3PresentedResourceNumber } from './vfx/V3RollingNumber';
import './v3-tokens.css';
import './v3-table.css';
import './f05b/v3-f05b.css';
import './f05d/v3-f05d.css';
import './f06a/v3-f06a.css';
import {
  adaptBattleHistoryRecords,
  adaptTraceableLogs,
  buildPendingDecisionModel,
  buildRoundSummaries,
  type F06ACombatParticipant,
  type F06ACombatSpotlightModel,
} from './f06a/f06a-types';
import { V3PendingDecisionBar } from './f06a/V3PendingDecisionBar';
import { V3InlineBattlefieldDetail } from './f06a/V3InlineBattlefieldDetail';
import { recentJournalEffects } from './f06a/battle-journal';
import { V3ActionLogTrace } from './f06a/V3ActionLogTrace';
import './f06b/v3-f06b-flip.css';
import './table-stage.css';
import {
  classifyAttackCardVisibility,
  buildAttackVisibilitySnapshot,
  detectCardRevealFlips,
  type AttackVisibilitySnapshot,
} from './f06b/f06b-card-fx-bridge';
import { V3FlippableAttackCard } from './f06b/V3FlippableAttackCard';
import { V3EventDiscard } from './event-discard';
import { hasPublicUnlimitedMana, PublicUnlimitedMana } from './PublicUnlimitedMana';
import { V3MasterCoreColumn } from './f05d/V3MasterCoreColumn';
import { MobileDockIcon, MobileTableDock } from './MobileTableDock';
import { V3StagingActionColumn } from './f05d/V3StagingActionColumn';
import { V3PlayerStatusRail } from './f05d/V3PlayerStatusRail';
import { V3Zone2CollapsiblePanel } from './f05d/V3Zone2CollapsiblePanel';
import { V3UnifiedSkillGrid } from './f05d/V3UnifiedSkillGrid';
import { V3DynamicHandFan } from './f05d/V3DynamicHandFan';
import {
  isHiddenSecretCard,
  isPortraitOnlyAsset,
  resolveF05DSkillDisplayMeta,
} from './f05d/f05d-card-meta';
import {
  isCardTokenTargetWindow,
  isPriorityCounter,
  normalizeProjectedTokens,
  tokenValue,
  partitionResidualCards,
  resolveAuthoritativeCardManaCost,
} from './f05b/f05b-types';
import {
  V3CardTokenCornerBadge,
  V3SeatPublicTokenStrip,
} from './f05b/V3TokenSystem';
import {
  V3GlobalResidualStrip,
  V3ResidualFourTuplePanel,
  V3Zone1OpponentResiduals,
  V3Zone3LocationResiduals,
} from './f05b/V3ResidualZones';
import {
  computeBoardFlowDiff,
  type BoardFlowSnapshot,
} from './vfx/board-flow-vfx';
import {
  clampDragPreviewPosition,
  clampMenuPosition,
  measureStageRect,
  viewportRectToStageRect,
} from './vfx/stage-coords';

// Host directives may be consumed without incrementing the ability revision.
// A same-revision broadcast by another client is not an acknowledgement.
function projectedInteractionScope({ roomId, viewer, status, match }: MatchRoomProjection, generation?: number) {
  return JSON.stringify([generation, roomId, viewer.clientId, viewer.playerId, viewer.role, viewer.isHost,
    status, match?.matchId, match?.view.revision, match?.view.pendingDecision?.id,
    match?.view.responseWindow?.id, match?.directives.filter(d => d.status === 'pending').map(d => [d.id, d.label])]);
}

function formatServantTraitsZh(servantClass?: string, servantGender?: string): string {
  const parts: string[] = [];
  if (servantClass) {
    parts.push(servantClass === 'Foreigner' ? '降临者 (Foreigner)' : servantClass);
  }
  if (servantGender) {
    const genderZh =
      servantGender === 'female' ? '女性' : servantGender === 'male' ? '男性' : servantGender;
    parts.push(genderZh);
  }
  return parts.join(' · ');
}

const HOST_CLIENT_ID = 'host';
const PLAYER_CLIENT_IDS = ['host', 'client-2', 'client-3', 'client-4', 'client-5', 'client-6', 'client-7'];
const WATCHER_CLIENT_ID = 'watcher';

export function V3CardPower({card}: {card: InspectableCard}) {
  const value = card.currentPower ?? card.power;
  if (value === undefined) return null;
  return <span className="v3-card-pip is-power" aria-label={`${card.currentPower !== undefined ? '当前' : '印刷'}威力 ${value}`}
    title={card.currentPower !== undefined && card.power !== undefined ? `印刷威力：${card.power}` : undefined}>威 {value}</span>;
}

export function V3CardInspector({
  cardId,
  previewCard,
  fromIntel = false,
  cardsById,
  onClose,
  playerLabelById,
  locationLabelById,
}: {
  cardId?: string;
  previewCard?: InspectableCard;
  fromIntel?: boolean;
  cardsById: ReadonlyMap<string, InspectableCard>;
  onClose: () => void;
  playerLabelById?: ReadonlyMap<string, string>;
  locationLabelById?: ReadonlyMap<string, string>;
}) {
  const card = previewCard ?? (cardId ? cardsById.get(cardId) : undefined);
  useEffect(() => { if ((cardId || previewCard) && !card) onClose(); }, [cardId, previewCard, card, onClose]);
  if (!card) return null;
  const hidden = isHiddenSecretCard(card);
  const powerBreakdown = !hidden ? card.powerBreakdown : undefined;
  const portraitOnly = !hidden && isPortraitOnlyAsset(card);
  const meta = hidden
    ? null
    : resolveF05DSkillDisplayMeta(card, [], {
        group: card.cardType.includes('御主') ? 'master' : 'servant',
        isSpectator: true,
      });
  const safeName = hidden ? '暗置卡牌' : card.name;
  const printedPepeRules = fromIntel && card.visibility==='公开' ? pepePrintedFace(card.definitionId) : undefined;
  const safeRules = hidden ? '此牌当前为暗置未公开状态，公开前不展示卡面与规则内容。' : printedPepeRules?.printedText || card.rulesSummaryZh;
  return (
    <TableDialog label={`检视卡牌：${safeName}`} close={onClose}>
      <div className="v3-inspector-card" onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          className="v3-inspector-card__close"
          aria-label={fromIntel ? '返回公开情报' : '关闭卡牌检视'}
          onClick={onClose}
        >
          {fromIntel ? '←' : '✕'}
        </button>
        <div className="v3-inspector-card__media">
          {!hidden && card.imageUrl ? (
            <FdImage src={card.imageUrl} alt={safeName} className="v3-inspector-card__art v3-f05d-contain-art" />
          ) : (
            <TarotCardBackSvg />
          )}
        </div>
        <div className="v3-inspector-card__details v3-f05d-inspector-scroll" role="region" aria-label="卡牌说明" tabIndex={0}>
          <div className="v3-inspector-card__kicker">
            <span>{hidden ? '未公开' : fromIntel && card.definitionId===PEPE_NIRVANA ? '升华技' : card.cardType}</span>
            <span>{card.visibility}</span>
            {portraitOnly && <span>角色立绘</span>}
            {!hidden && meta?.manaCostLabel && <span>{meta.manaCostLabel}</span>}
            {!hidden && (meta?.powerLabel || !!powerBreakdown?.length) && <V3CardPower card={card} />}
            {!hidden && card.printedAttributes ? (
              <span>原属性 {card.printedAttributes.join(' / ') || '无'} → 当前属性 {card.keywords?.join(' / ') || '无'}</span>
            ) : !hidden && card.keywords && card.keywords.length > 0 && (
              <span>{card.keywords.join(' / ')}</span>
            )}
          </div>
          <h3 className="v3-inspector-card__title">{safeName}</h3>
          <p className="v3-inspector-card__rules">{safeRules}</p>
          {!!powerBreakdown?.length && (
            <ul aria-label="威力拆解">
              {powerBreakdown.map((step, index) => (
                <li key={`${step.stage}-${index}`}>
                  {step.labelZh}：{step.stage === 'base' ? step.after : `${step.before} → ${step.after}`}
                </li>
              ))}
            </ul>
          )}
          {!hidden && card.residual?.isResidual && (
            <V3ResidualFourTuplePanel
              residual={card.residual}
              playerLabelById={playerLabelById ?? new Map()}
              locationLabelById={locationLabelById ?? new Map()}
            />
          )}
        </div>
      </div>
    </TableDialog>
  );
}

// Sandbox room creation lives in V3LiveRuntimeTable.tsx so V3SessionTable
// keeps zero runtime imports from @fd/rules in production bundles.

// The overflow-x hand track is a clipping ancestor even for a fixed menu in
// the transformed table. Portal only the scroll-degraded variant.
function HandCardMenu({ anchor, floating, label, close, dismiss, children }: {
  anchor: React.RefObject<HTMLDivElement>;
  floating: boolean;
  label: string;
  close: () => void;
  dismiss: React.Dispatch<React.SetStateAction<string | null>>;
  children: React.ReactNode;
}) {
  const menu = useRef<HTMLDivElement>(null);
  // The wrapper ref is attached after its children's layout effects.
  // Keep the portal hidden until both nodes can be measured and focused.
  useEffect(() => {
    const popup = menu.current;
    if (!popup) return;
    const focusFirst = () => popup.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    if (!floating) {
      focusFirst();
      return;
    }
    const card = anchor.current;
    const track = card?.parentElement;
    if (!card || !track) return;
    const place = () => {
      const cardRect = card.getBoundingClientRect();
      const trackRect = track.getBoundingClientRect();
      const left = Math.max(cardRect.left, trackRect.left);
      const right = Math.min(cardRect.right, trackRect.right);
      if (trackRect.width > 0 && right <= left) {
        dismiss(null);
        return;
      }
      const placed = clampMenuPosition(
        {
          left,
          right,
          top: cardRect.top,
          bottom: cardRect.bottom,
        },
        {
          width: popup.offsetWidth || 120,
          height: popup.offsetHeight || 96,
        },
        {
          width: window.innerWidth,
          height: window.innerHeight,
        },
        8,
        6,
      );
      popup.style.left = `${placed.left}px`;
      popup.style.top = `${placed.top}px`;
    };
    place();
    popup.style.visibility = 'visible';
    focusFirst();
    track.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : undefined;
    resize?.observe(track);
    resize?.observe(popup);
    return () => {
      track.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
      resize?.disconnect();
    };
  }, [anchor, dismiss, floating]);

  const content = <div ref={menu} onKeyDown={event => menuKey(event, close)}
    className={`v3-card-mode-popover${floating ? ' v3-card-mode-popover--floating' : ''}`}
    role="menu" aria-label={label}>
    {children}
  </div>;
  return floating ? createPortal(content, document.body) : content;
}

export interface V3SandboxRuntimeAdapter {
  createRoom: (eventPoolId?: string) => MatchRoom;
  restoreRoom: (snapshot: MatchRoomSnapshot) => MatchRoom;
  projectSessionFixture?: (
    session: NonNullable<MatchRoom['session']>,
    viewerId: string,
  ) => PlaytestClientFixture;
}

export interface V3LiveRuntimeTableProps {
  initialStartingServantIds?: readonly string[];
  initialStartingMasterIds?: readonly string[];
  /** Optional sandbox pool. Solo reuses its locked room; remote matches use their live projection. */
  initialEventPoolId?: string;
  /** Optional local human seat numbers (e.g. [1] means P2..P7 are AI-driven automatically). */
  humanSeatNumbers?: readonly number[];
  /** Unified room session driver (LocalRoomSession or RemoteRoomSession). */
  roomSession?: RoomSession | null;
  /** Latest authoritative projection from roomSession. */
  sessionProjection?: MatchRoomProjection | null;
  /** Live WebSocket room client & projection for legacy multiplayer callers/tests. */
  remoteClient?: RemoteMatchRoomClient | null;
  remoteProjection?: MatchRoomProjection | null;
  sandboxMode?: boolean;
  soloRoom?: MatchRoom | null;
  /** Dev/test-only sandbox hooks injected by V3LiveRuntimeTable wrapper. */
  sandboxAdapter?: V3SandboxRuntimeAdapter | null;
  externalSoloCue?: RoomAiCue | null;
  onSoloSpeedChange?: (speed: LocalAiSpeed) => void;
  onLegacyRoomRevision?: () => void;
  freshDeal?: boolean;
  onBackToRosterSetup?: () => void;
  onBackToLobby?: () => void;
  onDissolveRoom?: () => void;
}

const SANDBOX_SNAPSHOT_KEY = 'fd.roster-sandbox.match-snapshot.v1';

/**
 * Pure session-driven V3 Live Tabletop.
 * Consumes `RoomSession` (LocalRoomSession or RemoteRoomSession) with ZERO static
 * `@fd/rules` runtime imports so online bundles never ship local engine or AI code.
 */
export function V3SessionTable(props: V3LiveRuntimeTableProps = {}) {
  const {
    roomSession = null,
    sessionProjection = null,
    remoteClient = null,
    remoteProjection = null,
    soloRoom = null,
    sandboxAdapter = null,
  } = props;
  const hasSessionProjection = Boolean(roomSession && (sessionProjection ?? roomSession.projection));
  const hasRemoteProjection = Boolean(remoteClient && remoteProjection);
  const hasLocalRoom = Boolean(soloRoom || sandboxAdapter);
  if (!hasSessionProjection && !hasRemoteProjection && !hasLocalRoom) {
    return null;
  }
  return <V3SessionTableInner {...props} />;
}

function V3SessionTableInner({
  initialEventPoolId,
  roomSession = null,
  sessionProjection = null,
  remoteClient = null,
  remoteProjection = null,
  sandboxMode = false,
  soloRoom = null,
  sandboxAdapter = null,
  externalSoloCue = null,
  onSoloSpeedChange,
  onLegacyRoomRevision,
  freshDeal = false,
  onBackToRosterSetup,
  onBackToLobby,
  onDissolveRoom,
}: V3LiveRuntimeTableProps = {}) {
  const isSessionMode = Boolean(roomSession);
  const isLocalSessionMode = Boolean(roomSession && roomSession.mode === 'local');
  const isRemoteMode = isSessionMode
    ? roomSession!.mode === 'remote'
    : Boolean(remoteClient && remoteProjection);
  const isTransportDriven = isSessionMode || Boolean(remoteClient && remoteProjection);
  const isSoloMode = isLocalSessionMode || Boolean(soloRoom);
  const [room, setRoom] = useState<MatchRoom | null>(() =>
    soloRoom ?? (!isTransportDriven && sandboxAdapter ? sandboxAdapter.createRoom(initialEventPoolId) : null),
  );
  const [activeClientId, setActiveClientId] = useState<string>(
    () => roomSession?.clientId ?? soloRoom?.hostClientId ?? HOST_CLIENT_ID,
  );
  const [soloAiSpeed, setSoloAiSpeed] = useState<LocalAiSpeed>(1);
  const [sessionAiCue, setSessionAiCue] = useState<RoomAiCue | null>(null);
  const [autoFollowPriority, setAutoFollowPriority] = useState<boolean>(
    !sandboxMode && !isSoloMode && !isTransportDriven,
  );
  const [tableNotice, setTableNotice] = useState<{ kind: 'local'; message: string } | null>(null);
  const [commandRejectionNotice, setCommandRejectionNotice] = useState<{ id: number; message: string } | null>(null);
  const rejectionSeqRef = useRef(0);
  const commandRejection = commandRejectionNotice?.message;
  const setCommandRejection = (message: string | null) =>
    setCommandRejectionNotice(message === null ? null : { id: ++rejectionSeqRef.current, message });
  useEffect(() => {
    if (!commandRejectionNotice) return;
    const timer = window.setTimeout(() => {
      setCommandRejectionNotice((current) => (current?.id === commandRejectionNotice.id ? null : current));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [commandRejectionNotice]);
  const [revision, setRevision] = useState<number>(0);
  const tabPanelId = React.useId();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [tacticFocus, setTacticFocus] = useState<{ scope: string; cardId: string; key: string }>();
  const tacticControls = useRef(new Map<string, HTMLButtonElement>());
  const registerTacticControl = (action: ClientAvailableAction, control: HTMLButtonElement | null) => {
    const key = commandKey(action);
    if (control) tacticControls.current.set(key, control);
    else tacticControls.current.delete(key);
  };
  const rightPanel = useRef<HTMLElement>(null);
  // The activating button can disappear when the layout changes. Focus the new
  // control after React has committed, never a stale control from the previous tab.
  const focusPanelControl = (selector: string) => {
    requestAnimationFrame(() => {
      const panel = rightPanel.current;
      const body = panel?.querySelector('.v3-right-tab-body');
      if (body) body.scrollTop = 0;
      panel?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    });
  };
  const openDecision = () => {
    setRightTab('abilities');
    setRightCollapsed(false);
    if (mobileViewport.isMobileViewport) setMobileDrawerOpen(true);
    focusPanelControl('.v3-right-tab-body');
  };
  const handMenuAnchor = useRef<HTMLDivElement>(null);
  const closeHandMenu = () => {
    handMenuAnchor.current?.querySelector<HTMLButtonElement>('.v3-hand-card')?.focus({preventScroll: true});
    setModePopoverCardId(null);
  };
  const [modePopoverCardId, setModePopoverCardId] = useState<string | null>(null);
  const [pickedCard, setPickedCard] = useState<{
    cardId: string;
    cardName: string;
    canFaceUp: boolean;
    canFaceDown: boolean;
    isAdditional: boolean;
    originRect: CardFlightRect;
    pointerX: number;
    pointerY: number;
    isDragging: boolean;
    hoveredDropMode: 'face_up' | 'face_down' | null;
  } | null>(null);
  const [cardFeedback, setCardFeedback] = useState<{
    cardId: string;
    message: string;
  } | null>(null);
  const [settlementBadge, setSettlementBadge] = useState<{
    id: string;
    label: '已提交' | '已放弃' | '不可用';
    reason?: string;
    cardId?: string;
    seatPlayerId?: string;
  } | null>(null);
  const [selectedTargetsByWindow, setSelectedTargetsByWindow] = useState<
    Record<string, string[]>
  >({});
  const [sweepingIntelSeats, setSweepingIntelSeats] = useState<Record<string, boolean>>({});
  const seenIntelBySeatRef = useRef<Map<string, Set<string>> | null>(null);
  const [hoveredIntelSeatId, setHoveredIntelSeatId] = useState<string | null>(null);
  const pointerDownRef = useRef<{
    cardId: string;
    cardName: string;
    canFaceUp: boolean;
    canFaceDown: boolean;
    isAdditional: boolean;
    startX: number;
    startY: number;
    originRect: CardFlightRect;
  } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const [intelSeatPlayerId, setIntelSeatPlayerId] = useState<string | null>(null);
  const [pendingEndTurnConfirm, setPendingEndTurnConfirm] = useState<{
    phaseLabel: string;
    abilityLabels: string[];
  } | null>(null);
  const [pendingCommandSpellConfirm, setPendingCommandSpellConfirm] = useState<{
    action: ClientAvailableAction;
    flightOverride?: { fromRect?: CardFlightRect | null; toRect?: CardFlightRect | null };
  } | null>(null);
  const [vpNoticeBanner, setVpNoticeBanner] = useState<string | null>(null);
  const [shieldNoticeBanner, setShieldNoticeBanner] = useState<string | null>(null);
  const [defeatNoticeBanner, setDefeatNoticeBanner] = useState<string | null>(null);
  const [settlement, setSettlement] = useState<string | null>(null);
  const [selectedBattlefieldId, setSelectedBattlefieldId] = useState<string | null>(null);
  const [traceHighlight, setTraceHighlight] = useState<{
    locationId?: string;
    playerId?: string;
  } | null>(null);
  const traceTimerRef = useRef<number | null>(null);
  const handleTraceLocate = useCallback((target: { locationId?: string; playerId?: string }) => {
    setTraceHighlight(target);
    if (target.locationId) {
      setSelectedBattlefieldId(target.locationId);
      setRightCollapsed(false);
    }
    if (traceTimerRef.current !== null) {
      window.clearTimeout(traceTimerRef.current);
    }
    traceTimerRef.current = window.setTimeout(() => {
      setTraceHighlight(null);
      traceTimerRef.current = null;
    }, 1450);
  }, []);
  const [inspectedCard, setInspectedCard] = useState<InspectableCard | null>(null);
  const [deckModalOpen, setDeckModalOpen] = useState<boolean>(false);
  const [specialDeckModalOpen, setSpecialDeckModalOpen] = useState<boolean>(false);
  const [masterSkillsModalOpen, setMasterSkillsModalOpen] = useState<boolean>(false);
  const [undoCount, setUndoCount] = useState<number>(0);
  const undoStackRef = useRef<Array<{ serialized: string; clientId: string }>>([]);
  const [vfxSpeed, setVfxSpeed] = useState<AnimationSpeed>(() => vfxDispatcher.getSettings().speed);
  const [manualReduceMotion, setReduceMotion] = useState<boolean>(
    () => vfxDispatcher.getSettings().reduceMotion,
  );
  const mobileViewport = useMobileViewport();
  const phoneTable = mobileViewport.isMobileViewport && !mobileViewport.isPortrait;
  const [mobileDockTab, setMobileDockTab] = useState<'hand' | 'skills' | 'master'>('hand');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const systemReduceMotion = useSystemReducedMotion();
  const reduceMotion = systemReduceMotion || manualReduceMotion;

  useEffect(() => {
    if (!mobileViewport.isMobileViewport) {
      mobileViewport.registerNativeMobileTable(false);
      return undefined;
    }
    mobileViewport.registerNativeMobileTable(true);
    return () => mobileViewport.registerNativeMobileTable(false);
  }, [mobileViewport.isMobileViewport, mobileViewport.registerNativeMobileTable]);

  useEffect(() => {
    if (!mobileViewport.isMobileViewport) return;
    mobileViewport.registerTableMenuActions({
      reduceMotion,
      systemReduceMotion,
      onToggleReduceMotion: () => {
        const next = !manualReduceMotion;
        setReduceMotion(next);
        vfxDispatcher.setReducedMotion(next);
      },
      rulesHref: '?rules=flow',
      onBackToLobby,
      onDissolveRoom,
    });
    return () => mobileViewport.registerTableMenuActions(null);
  }, [
    mobileViewport.isMobileViewport,
    mobileViewport.registerTableMenuActions,
    reduceMotion,
    systemReduceMotion,
    manualReduceMotion,
    onBackToLobby,
    onDissolveRoom,
  ]);
  const [freshLogIds, setFreshLogIds] = useState<ReadonlySet<string>>(() => new Set());
  const f06cTrackerRef = useRef<F06CRuleVfxTracker>(new F06CRuleVfxTracker());
  const [f06cPulses, setF06cPulses] = useState<readonly F06CRuleVfxPulse[]>([]);
  const [f06cResetNonce, setF06cResetNonce] = useState<number>(0);
  const prevSnapshotRef = useRef<
    Map<string, { mana: number; vp: number; revealed: boolean }> | null
  >(null);
  const residualTrackerRef = useRef<ResidualTransitionTracker>(new ResidualTransitionTracker());
  const localUiEventSeqRef = useRef<number>(0);
  const prevAttackVisRef = useRef<AttackVisibilitySnapshot | null>(null);
  const prevBoardFlowRef = useRef<BoardFlowSnapshot | null>(null);
  const [revealingCardIds, setRevealingCardIds] = useState<ReadonlySet<string>>(() => new Set());
  const revealClearTimersRef = useRef<number[]>([]);
  const visualStream = useRef(new TableVisualStream());
  const frameRef = useRef<ReturnType<TableVisualStream['ingest']>>();
  const queuedPresentation = useRef<PresentationEffect[]>([]);
  const [presentationFrame,setPresentationFrame]=useState<PresentationFrame|null>(null);
  const [turnStatusTarget,setTurnStatusTarget]=useState<HTMLSpanElement|null>(null);
  const [presentedPriority,setPresentedPriority]=useState<{scope:string; id?:string|null}>();
  const [receipt, setReceipt] = useState<(TerminalReceipt & { feedback: boolean }) | null>(null);

  useEffect(() => {
    vfxDispatcher.setSpeed(vfxSpeed);
  }, [vfxSpeed]);

  useEffect(() => {
    vfxDispatcher.setReducedMotion(manualReduceMotion);
  }, [manualReduceMotion]);

  useEffect(() => {
    const unsub = microVfxController.subscribe((snap) => setFreshLogIds(snap.freshLogIds));
    return () => {
      unsub();
      vfxDispatcher.flushAll();
      for (const tid of revealClearTimersRef.current) window.clearTimeout(tid);
      revealClearTimersRef.current = [];
      if (traceTimerRef.current !== null) {
        window.clearTimeout(traceTimerRef.current);
        traceTimerRef.current = null;
      }
    };
  }, []);

  const projection = useMemo(() => {
    if (roomSession) return (sessionProjection ?? roomSession.projection)!;
    if (remoteClient && remoteProjection) return remoteProjection;
    return room!.getProjection(activeClientId);
  }, [activeClientId, remoteClient, remoteProjection, revision, room, roomSession, sessionProjection]);
  const ownServantOverview = useMemo(() => projectOwnServantOverviewInspection(projection), [projection]);

  useEffect(() => {
    if (roomSession?.mode === 'local') {
      roomSession.setAiSpeed?.(soloAiSpeed);
    } else {
      onSoloSpeedChange?.(soloAiSpeed);
    }
  }, [onSoloSpeedChange, roomSession, soloAiSpeed]);

  const soloCue = isLocalSessionMode ? sessionAiCue : externalSoloCue;

  // Follow authoritative priority player when enabled (local multi-seat sandbox only)
  useEffect(() => {
    if (isTransportDriven || !autoFollowPriority || activeClientId === WATCHER_CLIENT_ID) return;
    const priorityPlayerId = projection.match?.priorityPlayerId;
    if (!priorityPlayerId) return;
    const nextClient = projection.seats.find(
      (seat) => seat.playerId === priorityPlayerId && seat.controller === 'human',
    )?.clientId;
    if (nextClient && nextClient !== activeClientId) {
      setActiveClientId(nextClient);
    }
  }, [activeClientId, autoFollowPriority, isTransportDriven, projection]);

  const fixture = useMemo(() => {
    if (roomSession) {
      return projectRemoteRoomFixture(
        projection,
        roomSession.mode === 'local' ? '本地离线' : '远程同步',
      );
    }
    if (remoteClient && remoteProjection) {
      return projectRemoteRoomFixture(remoteProjection);
    }
    if (!room?.session) return null;
    const viewerId = projection.viewer.playerId ?? `spectator:${activeClientId}`;
    if (sandboxAdapter?.projectSessionFixture) {
      return sandboxAdapter.projectSessionFixture(room.session, viewerId);
    }
    return projectRemoteRoomFixture(projection, '本地对局');
  }, [activeClientId, projection, remoteClient, remoteProjection, revision, room, roomSession, sandboxAdapter]);

  const vm = useMemo(() => {
    if (!fixture) return null;
    return deriveArcaneTableViewModel({
      fixture,
      usingNonPriorityView: false,
      dismissedAbilityPrompts: {},
      canAdjudicate: projection.viewer.isHost,
    });
  }, [fixture, projection.viewer.isHost]);

  const pushUndoSnapshot = () => {
    if (isSoloMode || isTransportDriven || !room) return;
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

  const measureElementRect = (selector: string): CardFlightRect | null => measureStageRect(selector);

  const clearTransientInteractionState = () => {
    // Undo/restore may retain the same room, viewer, revision and visual cursor.
    // Discard the old result in the same commit as the restored snapshot.
    setReceipt(null);
    setPickedCard(null);
    setModePopoverCardId(null);
    setCardFeedback(null);
    setSettlementBadge(null);
    setSelectedTargetsByWindow({});
    setSweepingIntelSeats({});
    setHoveredIntelSeatId(null);
    seenIntelBySeatRef.current = null;
    pointerDownRef.current = null;
  };

  const emitSettlementBadge = (
    label: '已提交' | '已放弃' | '不可用',
    opts: { reason?: string; cardId?: string; seatPlayerId?: string } = {},
  ) => {
    const id = `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setSettlementBadge({ id, label, ...opts });
  };

  useEffect(() => {
    if (!cardFeedback) return;
    const timer = window.setTimeout(() => setCardFeedback(null), 2400);
    return () => window.clearTimeout(timer);
  }, [cardFeedback]);

  useEffect(() => {
    if (!settlementBadge) return;
    const timer = window.setTimeout(() => setSettlementBadge(null), 2600);
    return () => window.clearTimeout(timer);
  }, [settlementBadge]);

  const activeConnectionGeneration = roomSession
    ? roomSession.connectionGeneration
    : remoteClient?.connectionGeneration;

  // One projection boundary for all effect consumers. Reset before computing any visual diffs.
  const visualScope = JSON.stringify([projection.roomId, projection.match?.matchId, projection.viewer.playerId,
    projection.viewer.role, projection.viewer.clientId, activeClientId, activeConnectionGeneration]);
  const isSpectator = isTransportDriven
    ? projection.viewer.role === 'spectator'
    : activeClientId === WATCHER_CLIENT_ID;
  const viewer = !isSpectator && projection.status === 'running' ? projection.viewer.playerId : undefined;
  const routed = useMemo(() => {
    if (!fixture || !vm) return;
    const selfPlayer = fixture.players.find((p) => p.isSelf) ?? fixture.players[0]!;
    const partitionedResiduals = partitionResidualCards(fixture.cards, selfPlayer.id);
    const skillCards = new Set([
      ...fixture.self.skills,
      ...(fixture.self.masterSkills ?? []),
      ...(fixture.self.unclassifiedSkills ?? []),
      ...(fixture.self.ascensionSkills ?? []).filter(id => vm.cardsById.get(id)?.zone === 'skill'),
    ].filter(id => {
      const card = vm.cardsById.get(id);
      return card && card.cardType !== '衍生说明' && !isCardExhaustedForMatch(card);
    }));
    if (selfPlayer.publicMasterCardId && vm.cardsById.has(selfPlayer.publicMasterCardId))
      skillCards.add(selfPlayer.publicMasterCardId);
    const hiddenSources = new Set<string>();
    for (const action of vm.availableActions) {
      const cmd = action.backendCommand;
      if (cmd?.type === 'activate_ability' && !interactionFace(vm.cardsById.get(cmd.cardInstanceId), viewer)) {
        hiddenSources.add(cmd.cardInstanceId);
      }
    }
    const owners = routeTableActions({
      viewer, actions: vm.availableActions, windows: vm.interactionWindows,
      hiddenSources,
      decisionId: projection.match?.view.pendingDecision?.id, responseId: projection.match?.view.responseWindow?.id,
      skillCards,
      residualCards: new Set([...partitionedResiduals.zone2Self, ...partitionedResiduals.globalResiduals,
        ...fixture.locations.flatMap(loc => (partitionedResiduals.zone3ByLocationId.get(loc.id)?.slice(0, 2) ?? []).filter(card => card.zone !== 'field'))
      ].map(card => card.instanceId)),
      specialCards: new Set(fixture.self.masterSpecialDeck?.handCardIds.filter(id => vm.cardsById.has(id))),
    });
    return { selfPlayer, partitionedResiduals, owners };
  }, [fixture, vm, viewer, projection.match]);
  // routeTableActions has already checked the controller, live decision and
  // command identity. Optional X-cost editors are not execution windows.
  const currentWindow = routed?.owners.windows[0];
  const myPriority = !!projection.viewer.playerId && projection.viewer.playerId === projection.match?.priorityPlayerId;
  const [dockFolded, setDockFolded] = useState(false);
  const initialScope=useRef(visualScope);
  const panelScope = JSON.stringify([visualScope, f06cResetNonce]);
  const focusKey = currentWindow && JSON.stringify([panelScope, currentWindow.kind, currentWindow.id]);
  // A fresh decision needs its own controls even during another seat's turn.
  React.useLayoutEffect(() => {
    if (phoneTable) setDockFolded(!myPriority && !focusKey);
  }, [phoneTable, myPriority, focusKey, panelScope]);
  const { state: consoleState, executing, rightCollapsed, docked, rightTab, setRightTab, setRightCollapsed } =
    useOperationPanel(panelScope, focusKey, receipt?.scope === visualScope && receipt.feedback, rightPanel);

  React.useLayoutEffect(() => {
    setTableNotice(null);
  }, [visualScope]);
  // The operation panel can collapse itself when the last decision resolves.
  React.useLayoutEffect(() => {
    if (phoneTable && rightCollapsed) setMobileDrawerOpen(false);
  }, [phoneTable, rightCollapsed]);

  const prevFocusKeyRef = useRef(focusKey);
  const autoOpenedMobileDrawerRef = useRef(false);
  const lastAutoOpenedFocusKeyRef = useRef<string | undefined>(undefined);
  const panelActionsRef = useRef({ setRightTab, setRightCollapsed });
  panelActionsRef.current = { setRightTab, setRightCollapsed };
  React.useLayoutEffect(() => {
    setCardFeedback(null);
    setSettlementBadge(null);
    setCommandRejection(null);
    setInspectedCard(null);
    setIntelSeatPlayerId(null);
    setSpecialDeckModalOpen(false);
    setDeckModalOpen(false);
    setMasterSkillsModalOpen(false);
    setTacticFocus(undefined);
    setSelectedBattlefieldId(null);
    setTraceHighlight(null);
    setPendingEndTurnConfirm(null);
    setPendingCommandSpellConfirm(null);
    setMobileDrawerOpen(false);
    autoOpenedMobileDrawerRef.current = false;
    lastAutoOpenedFocusKeyRef.current = undefined;
  }, [panelScope]);
  React.useLayoutEffect(() => {
    const prev = prevFocusKeyRef.current;
    prevFocusKeyRef.current = focusKey;
    if (focusKey && focusKey !== prev) {
      setCommandRejection(null);
    }
    if (!mobileViewport.isMobileViewport) return;
    const isPureOptionWindow = Boolean(
      currentWindow &&
        currentWindow.candidates?.length &&
        currentWindow.candidates.every((c) => c.kind === 'option'),
    );
    if (
      focusKey &&
      isPureOptionWindow &&
      !mobileViewport.isPortrait &&
      lastAutoOpenedFocusKeyRef.current !== focusKey
    ) {
      lastAutoOpenedFocusKeyRef.current = focusKey;
      panelActionsRef.current.setRightTab('abilities');
      panelActionsRef.current.setRightCollapsed(false);
      setMobileDrawerOpen(true);
      autoOpenedMobileDrawerRef.current = true;
    } else if ((!focusKey || !isPureOptionWindow) && autoOpenedMobileDrawerRef.current) {
      autoOpenedMobileDrawerRef.current = false;
      if (!focusKey) lastAutoOpenedFocusKeyRef.current = undefined;
      setMobileDrawerOpen(false);
    }
  }, [focusKey, currentWindow, mobileViewport.isMobileViewport, mobileViewport.isPortrait]);
  const [playedCues,setPlayedCues]=useState<{scope:string; effects:readonly PresentationEffect[]}>();
  const playedEffects=playedCues?.scope===visualScope ? playedCues.effects : [];
  const playedSources=playedCues?.scope===visualScope ? playedCues.effects.flatMap(e=>e.source?[e.source]:[]) : [];
  const outcomes = visibleTerminals(receipt, visualScope, fixture?.latestVisualEventSeq);
  useEffect(() => {
    const batch = visualStream.current.ingest(visualScope, fixture?.recentVisualEvents ?? [],
      fixture?.latestVisualEventSeq, projection.match?.view.revision);
    frameRef.current = batch;
    queuedPresentation.current=[];
    if (batch.reset) {
      vfxDispatcher.resetForRestore();
      f06cTrackerRef.current.reset();
      setF06cPulses([]);
      setF06cResetNonce(n => n + 1);
      prevSnapshotRef.current = null;
      residualTrackerRef.current.reset();
      prevAttackVisRef.current = null;
      prevBoardFlowRef.current = null;
      setRevealingCardIds(new Set());
      setShieldNoticeBanner(null);
      setDefeatNoticeBanner(null);
      setVpNoticeBanner(null);
      clearTransientInteractionState();
    } else {
      // Public peer effects still reach the board and journal, never our panel.
      const feedback = !executing && !!viewer && batch.fresh.some(
        event => event.actorPlayerId === viewer && isConsoleFeedback(event),
      );
      if (feedback || batch.terminals.length) {
        setReceipt({ scope: visualScope, events: batch.terminals, feedback });
      } else if (executing) {
        // Do not resume a preempted result when the new decision closes.
        setReceipt(null);
      }
    }
  }, [fixture, visualScope, revision, projection.match?.view.revision, executing, viewer]);
  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => setReceipt(null), FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [receipt]);

  // VFX-08 (Action Log new entry sweep) & VFX-07 (Residual card enter ripple — single unified trigger across Zones 1/2/3)
  useEffect(() => {
    if (!vm || !fixture) return;
    vfxDispatcher.ingestActionLogs(vm.logs);

    const activeResiduals = fixture.cards.filter((c) => c.residual?.isResidual);
    const activeResidualKeys = activeResiduals.map(
      (c) => `${c.instanceId}:${c.residual?.controllerPlayerId ?? ''}`,
    );
    const matchScope = projection.match?.matchId ?? 'local-match';
    const newlyEntered = residualTrackerRef.current.sync(activeResidualKeys);
    const residualByKey = new Map(
      activeResiduals.map((rc) => [`${rc.instanceId}:${rc.residual?.controllerPlayerId ?? ''}`, rc]),
    );
    for (const { key: residualKey, epoch } of newlyEntered) {
      const rc = residualByKey.get(residualKey);
      if (!rc) continue;
      const rect =
        measureElementRect(`[data-residual-card-id="${rc.instanceId}"]`) ??
        (rc.residual?.bindingTarget.kind === 'location'
          ? measureElementRect(`[data-location-residual-zone="${rc.residual.bindingTarget.locationId}"]`)
          : rc.residual?.bindingTarget.kind === 'player'
            ? measureElementRect(`[data-vfx-anchor="player:${rc.residual.bindingTarget.playerId}"]`)
            : null);
      if (rect) {
        vfxDispatcher.dispatch({
          kind: 'residual_enter',
          eventId: `${matchScope}:residual:${residualKey}:e${epoch}`,
          cardInstanceId: residualKey,
          isResidual: true,
          targetRect: rect,
        });
      }
    }
    vfxDispatcher.syncActiveResiduals(activeResidualKeys);
  }, [fixture, vm, projection.match?.matchId]);

  // F06-B: Detect authoritative face-down -> public reveal transitions without replaying on restore/switch
  useEffect(() => {
    if (!fixture || !vm) return;
    const nextVis = buildAttackVisibilitySnapshot(fixture.players, vm.cardsById);
    const revealed = detectCardRevealFlips(prevAttackVisRef.current, nextVis);
    prevAttackVisRef.current = nextVis;
    if (revealed.length === 0) return;

    setRevealingCardIds((prev) => {
      const next = new Set(prev);
      for (const id of revealed) next.add(id);
      return next;
    });
    const tid = window.setTimeout(() => {
      setRevealingCardIds((prev) => {
        const next = new Set(prev);
        for (const id of revealed) next.delete(id);
        return next;
      });
    }, 1050);
    revealClearTimersRef.current.push(tid);
  }, [fixture, vm, revision]);

  // F06-C: Authoritative rule-event micro-VFX ingestion (VFX-05 temp remove, VFX-07 first seal,
  // VFX-11 immunity shield, VFX-15 effect defeat, VFX-16 phase transition banner).
  useEffect(() => {
    if (!fixture || !vm) return;
    const exhaustedCardIds = fixture.cards
      .filter((c) => isCardExhaustedForMatch(c))
      .map((c) => c.instanceId);
    const pulses = f06cTrackerRef.current.ingest({
      matchScope: projection.match?.matchId ?? 'local-match',
      round: vm.round,
      phaseLabel: vm.phase,
      recentVisualEvents: frameRef.current?.fresh ?? [],
      exhaustedCardIds,
    });
    if (pulses.length > 0) {
      setF06cPulses((prev) => [...prev.slice(-16), ...pulses]);
    }
  }, [fixture, vm, projection.match?.matchId, projection.match?.recentVisualEvents, revision]);

  const handleUndoStep = () => {
    const entry = undoStackRef.current.pop();
    setUndoCount(undoStackRef.current.length);
    if (!entry) return;
    try {
      vfxDispatcher.resetForRestore();
      prevSnapshotRef.current = null;
      residualTrackerRef.current.reset();
      prevAttackVisRef.current = null;
      prevBoardFlowRef.current = null;
      setRevealingCardIds(new Set());
      visualStream.current = new TableVisualStream();
      setShieldNoticeBanner(null);
      setDefeatNoticeBanner(null);
      clearTransientInteractionState();
      if (!sandboxAdapter) return;
      setRoom(sandboxAdapter.restoreRoom(JSON.parse(entry.serialized)));
      setActiveClientId(entry.clientId);
      setTableNotice({ kind: 'local', message: '已回退至上一步' });
      setRevision((v) => v + 1);
    } catch {
      setTableNotice({ kind: 'local', message: '回退失败' });
    }
  };

  const interactionScope = projectedInteractionScope(projection, activeConnectionGeneration);
  React.useLayoutEffect(() => {
    setPendingEndTurnConfirm(null);
    setPendingCommandSpellConfirm(null);
  }, [interactionScope]);
  const liveScope = useRef(interactionScope);
  const lastRemoteAction = useRef<{requestId:string; scope:string; cardId?:string} | null>(null);
  const submitTimeoutRef = useRef<number | null>(null);
  const isResyncingRef = useRef(false);
  const resyncTimeoutRef = useRef<number | null>(null);
  const clearSubmitLock = (expectedRequestId?: string) => {
    if (expectedRequestId && lastRemoteAction.current?.requestId !== expectedRequestId) return;
    if (submitTimeoutRef.current !== null) {
      window.clearTimeout(submitTimeoutRef.current);
      submitTimeoutRef.current = null;
    }
    lastRemoteAction.current = null;
    setIsSubmitting(false);
  };
  const clearResyncLock = () => {
    if (resyncTimeoutRef.current !== null) {
      window.clearTimeout(resyncTimeoutRef.current);
      resyncTimeoutRef.current = null;
    }
    isResyncingRef.current = false;
  };
  const triggerRevisionResync = () => {
    if (isResyncingRef.current) return;
    isResyncingRef.current = true;
    const syncRequestId = 'resync-' + Date.now() + '-' + ++localUiEventSeqRef.current;
    if (roomSession) {
      roomSession.dispatch({ type: 'client:request_projection', requestId: syncRequestId });
    } else if (remoteClient) {
      remoteClient.send({ type: 'client:request_projection', requestId: syncRequestId });
    }
    resyncTimeoutRef.current = window.setTimeout(() => {
      isResyncingRef.current = false;
      resyncTimeoutRef.current = null;
    }, 5000);
  };
  React.useLayoutEffect(() => {
    liveScope.current = interactionScope;
    clearSubmitLock();
    clearResyncLock();
    setSelectedTargetsByWindow({});
    setModePopoverCardId(null);
    setPickedCard(null);
    pointerDownRef.current = null;
  }, [interactionScope, remoteClient, roomSession, panelScope]);
  useEffect(() => () => {
    clearSubmitLock();
    clearResyncLock();
  }, []);

  const canSubmit = () => projection.status === 'running' && projection.viewer.role !== 'spectator' &&
    liveScope.current === interactionScope && Boolean(projection.match);

  const beginRemoteSubmission = (cardId?: string) => {
    const isConnected = roomSession
      ? roomSession.connectionState === 'connected'
      : Boolean(remoteClient?.connected);
    if (!isConnected) {
      setCommandRejection(roomSession?.mode === 'local' ? '本地引擎准备中，请稍候' : '连接恢复后请重新操作');
      return;
    }
    if (isResyncingRef.current) {
      setCommandRejection('正在同步最新对局状态，请稍候');
      return;
    }
    const latestProjection = roomSession ? roomSession.projection : remoteClient?.projection;
    if (!canSubmit() || lastRemoteAction.current ||
        (latestProjection && projectedInteractionScope(latestProjection, activeConnectionGeneration) !== interactionScope)) return;
    const requestId = 'table-' + Date.now() + '-' + ++localUiEventSeqRef.current;
    lastRemoteAction.current = { requestId, scope: interactionScope, cardId };
    setIsSubmitting(true);
    setCommandRejection(null);
    submitTimeoutRef.current = window.setTimeout(() => {
      if (lastRemoteAction.current?.requestId !== requestId) return;
      clearSubmitLock(requestId);
      setCommandRejection('请求超时，请确认网络状态后重试');
    }, 8000);
    return requestId;
  };

  const commitDispatchCommand = (
    action: ClientAvailableAction,
    flightOverride?: { fromRect?: CardFlightRect | null; toRect?: CardFlightRect | null },
  ) => {
    if (!action.backendCommand || !projection.viewer.playerId) return;
    if (!canSubmit() || projection.viewer.playerId !== action.ownerPlayerId) return;
    const cmd = action.backendCommand;
    const cmdType = cmd.type;

    const stagedRectsBeforeCancel: Array<{ cardId: string; rect: CardFlightRect; isFaceDown: boolean }> =
      cmdType === 'cancel_staged_attack'
        ? (fixture?.self.stagedAttackArea ?? [])
            .map((cid) => {
              const rect = measureElementRect(`[data-staged-card-id="${cid}"]`);
              const entry = fixture?.self.stagedAttackEntries?.find((e) => e.cardInstanceId === cid);
              return rect ? { cardId: cid, rect, isFaceDown: Boolean(entry?.faceDown) } : null;
            })
            .filter((x): x is { cardId: string; rect: CardFlightRect; isFaceDown: boolean } => x !== null)
        : [];
    const stageCardId =
      cmdType === 'stage_attack_card' || cmdType === 'play_card' ? cmd.cardInstanceId : undefined;
    const stageFromRect =
      flightOverride?.fromRect ??
      (stageCardId ? measureElementRect(`[data-card-id="${stageCardId}"]`) : null);
    const stageToRect =
      flightOverride?.toRect ??
      measureElementRect('.v3-commit-slot.is-empty') ??
      measureElementRect('.v3-commit-tray');
    const confirmFromRect =
      cmdType === 'confirm_staged_attack' ? measureElementRect('.v3-commit-tray') : null;
    const activeDecisionSourceId = projection.match?.view.pendingDecision?.sourceCardInstanceId;

    if (roomSession) {
      const requestId = beginRemoteSubmission(stageCardId ?? action.sourceCardInstanceId ?? activeDecisionSourceId);
      if (!requestId) return;
      const expectedRevision = projection.match?.view.revision ?? 0;
      roomSession.dispatch({ type: 'client:dispatch_command', requestId, command: cmd, expectedRevision });
      return;
    }

    if (isRemoteMode && remoteClient) {
      const requestId = beginRemoteSubmission(stageCardId ?? action.sourceCardInstanceId ?? activeDecisionSourceId);
      if (!requestId) return;
      const expectedRevision = projection.match?.view.revision ?? 0;
      remoteClient.send({ type: 'client:dispatch_command', requestId, command: cmd, expectedRevision });
      return;
    }

    if (!room) return;
    pushUndoSnapshot();
    const res = room.dispatchClientCommand(activeClientId, cmd);
    setRevision((v) => v + 1);
    onLegacyRoomRevision?.();

    if (!res.ok) {
      const reason = res.rejection?.message ?? '当前状态不可执行该操作';
      setCommandRejection(reason);
      if (stageCardId) {
        setCardFeedback({ cardId: stageCardId, message: reason });
      }
      emitSettlementBadge('不可用', {
        reason,
        cardId: stageCardId ?? action.sourceCardInstanceId ?? activeDecisionSourceId,
        seatPlayerId: projection.viewer.playerId,
      });
      return;
    }

    setCommandRejection(null);
    setCardFeedback(null);

    if (cmdType === 'stage_attack_card' && stageFromRect && stageToRect) {
      const isFd = Boolean(cmd.faceDown);
      const cardLabel = !isFd ? vm?.cardsById.get(cmd.cardInstanceId)?.name : undefined;
      vfxDispatcher.dispatch({
        kind: 'card_stage',
        eventId: `stage-${cmd.cardInstanceId}-${Date.now()}`,
        isFaceDown: isFd,
        label: cardLabel,
        fromRect: stageFromRect,
        toRect: stageToRect,
      });
    } else if (cmdType === 'cancel_staged_attack') {
      const handRect = measureElementRect('.v3-hand-fan') ?? measureElementRect('.v3-hand-selection-area');
      if (handRect) {
        stagedRectsBeforeCancel.forEach((item, idx) => {
          const cardLabel = !item.isFaceDown ? vm?.cardsById.get(item.cardId)?.name : undefined;
          vfxDispatcher.dispatch({
            kind: 'card_return',
            eventId: `return-${item.cardId}-${Date.now()}-${idx}`,
            isFaceDown: item.isFaceDown,
            label: cardLabel,
            fromRect: item.rect,
            toRect: {
              left: handRect.left + Math.min(idx * 24, 96),
              top: handRect.top + 8,
              width: item.rect.width,
              height: item.rect.height,
            },
          });
        });
      }
    } else if (cmdType === 'confirm_staged_attack' && confirmFromRect && projection.match?.latestVisualEventSeq === undefined) {
      const selfLoc = fixture?.players.find((p) => p.isSelf)?.location;
      const locRect =
        (selfLoc ? measureElementRect(`[data-location-id="${selfLoc}"]`) : null) ??
        measureElementRect('.v3-battlefield-strip');
      if (locRect) {
        const anyFaceDown = Boolean(fixture?.self.stagedAttackEntries?.some((e) => e.faceDown));
        const targetBox = {
          left: locRect.left + locRect.width / 2 - 44,
          top: locRect.top + locRect.height / 2 - 28,
          width: 88,
          height: 56,
        };
        // Unified single play feedback: face-up -> golden comet + impact frame; face-down -> single dark card move
        localUiEventSeqRef.current += 1;
        vfxDispatcher.dispatch({
          kind: 'card_play_confirm',
          eventId: `${projection.match?.matchId ?? 'local'}:confirm:${projection.viewer.playerId}:r${revision}:n${localUiEventSeqRef.current}`,
          isFaceDown: anyFaceDown,
          label: anyFaceDown ? undefined : '已确认出牌',
          fromRect: confirmFromRect,
          toRect: targetBox,
        });
      }
    } else if (cmdType === 'normal_move') {
      // B5: Do NOT fabricate `movementCostLinked: true` from net mana diff;
      // authoritative resource_delta / net mana diff displays regular mana change.
    } else if (cmdType === 'choose_target') {
      setSelectedTargetsByWindow({});
      if (projection.match?.latestVisualEventSeq !== undefined) return;
      emitSettlementBadge('已提交', {
        cardId: activeDecisionSourceId ?? action.sourceCardInstanceId,
        seatPlayerId: projection.viewer.playerId,
      });
    } else if (cmdType === 'decline_this_window' && projection.match?.latestVisualEventSeq === undefined) {
      emitSettlementBadge('已放弃', {
        cardId: action.sourceCardInstanceId,
        seatPlayerId: projection.viewer.playerId,
      });
    } else if (cmdType === 'resolve_response' && projection.match?.latestVisualEventSeq === undefined) {
      emitSettlementBadge('已提交', {
        cardId: action.sourceCardInstanceId,
        seatPlayerId: projection.viewer.playerId,
      });
    } else if (cmdType === 'activate_ability') {
      // B1: Strictly separate "accepted & waiting for target/payment selection" from "formally activated".
      const nextView = room.getProjection(activeClientId).match?.view;
      const lifecycle = classifyActivateAbilityOutcome({
        hasPendingDecision: Boolean(nextView?.pendingDecision),
        hasResponseWindow: Boolean(nextView?.responseWindow),
      });
      if (lifecycle === 'activated' && projection.match?.latestVisualEventSeq === undefined) {
        const skillRect =
          measureElementRect(`[data-vfx-anchor="card:${cmd.cardInstanceId}"]`) ??
          measureElementRect(`[data-card-id="${cmd.cardInstanceId}"]`) ??
          measureElementRect('.v3-wb-skills');
        const targetId = action.targetId;
        const destRect = targetId
          ? (measureElementRect(`[data-vfx-anchor="player:${targetId}"]`) ??
            measureElementRect(`[data-vfx-anchor="card:${targetId}"]`) ??
            measureElementRect(`[data-location-id="${targetId}"]`))
          : null;
        if (skillRect) {
          localUiEventSeqRef.current += 1;
          vfxDispatcher.dispatch({
            kind: 'skill_activate',
            eventId: `${projection.match?.matchId ?? 'local'}:skill:${cmd.cardInstanceId}:${cmd.abilityId}:r${revision}:n${localUiEventSeqRef.current}`,
            targetRect: skillRect,
            destinationRect: destRect ?? undefined,
            cardId: cmd.cardInstanceId,
            tone: 'cyan_gold',
          });
        }
        emitSettlementBadge('已提交', {
          cardId: cmd.cardInstanceId,
          seatPlayerId: projection.viewer.playerId,
        });
      }
    }
  };

  const isInteractiveMatchPhase = ['preparation', 'advance', 'action', 'battle'].includes(projection.match?.phase ?? '');
  const dispatchCommand = (
    action: ClientAvailableAction,
    flightOverride?: { fromRect?: CardFlightRect | null; toRect?: CardFlightRect | null },
  ) => {
    if (!action.backendCommand || !projection.viewer.playerId) return;
    if (!canSubmit() || projection.viewer.playerId !== action.ownerPlayerId) return;
    const cmd = action.backendCommand;
    const isStandardCommandSpell =
      !isSpectator &&
      cmd.type === 'activate_ability' &&
      'cardInstanceId' in cmd &&
      Boolean(fixture?.self.commandSpells?.includes(cmd.cardInstanceId));
    if (isStandardCommandSpell) {
      setPendingCommandSpellConfirm({ action, flightOverride });
      return;
    }
    commitDispatchCommand(action, flightOverride);
  };

  const commitEndTurn = () => {
    if (!canSubmit() || !isInteractiveMatchPhase || !projection.viewer.playerId || projection.viewer.playerId !== projection.match?.priorityPlayerId ||
      projection.match.view.pendingDecision || projection.match.view.responseWindow || projection.match.view.waitingLabel ||
      vm?.endTurnDisabled) return;
    if (roomSession) {
      const requestId = beginRemoteSubmission();
      if (!requestId) return;
      const expectedRevision = projection.match?.view.revision ?? 0;
      roomSession.dispatch({ type: 'client:end_turn', requestId, expectedRevision });
      return;
    }
    if (isRemoteMode && remoteClient) {
      const requestId = beginRemoteSubmission();
      if (!requestId) return;
      const expectedRevision = projection.match?.view.revision ?? 0;
      remoteClient.send({ type: 'client:end_turn', requestId, expectedRevision });
      return;
    }
    if (!room) return;
    pushUndoSnapshot();
    const res = room.endClientTurn(activeClientId);
    if (!res.ok && res.rejection) {
      setCommandRejection(`无法结束：${res.rejection.message}`);
    } else {
      setCommandRejection(null);
    }
    setRevision((v) => v + 1);
    onLegacyRoomRevision?.();
  };

  const handleEndTurn = (availableAbilityLabels: readonly string[] = []) => {
    if (!canSubmit() || !isInteractiveMatchPhase || !projection.viewer.playerId || projection.viewer.playerId !== projection.match?.priorityPlayerId ||
      projection.match.view.pendingDecision || projection.match.view.responseWindow || projection.match.view.waitingLabel ||
      vm?.endTurnDisabled) return;
    const phase = projection.match?.phase;
    if (
      !isSpectator &&
      (phase === 'advance' || phase === 'action' || phase === 'battle') &&
      availableAbilityLabels.length > 0
    ) {
      const phaseLabel =
        phase === 'advance' ? '前哨阶段' : phase === 'battle' ? '战斗阶段' : '行动阶段';
      setPendingEndTurnConfirm({
        phaseLabel,
        abilityLabels: [...availableAbilityLabels],
      });
      return;
    }
    commitEndTurn();
  };

  const handleConsumeDirective = (directiveId: string) => {
    if (!canSubmit() || !projection.viewer.isHost ||
      !projection.match?.directives.some(d => d.id === directiveId && d.status === 'pending')) return;
    if (roomSession) {
      const requestId = beginRemoteSubmission();
      if (!requestId) return;
      roomSession.dispatch({ type: 'client:consume_directive', requestId, directiveId });
      return;
    }
    if (isRemoteMode && remoteClient) {
      const requestId = beginRemoteSubmission();
      if (!requestId) return;
      remoteClient.send({ type: 'client:consume_directive', requestId, directiveId });
      return;
    }
    if (!room) return;
    pushUndoSnapshot();
    room.consumeDirective(room.hostClientId, directiveId);
    setCommandRejection(null);
    setRevision((v) => v + 1);
    onLegacyRoomRevision?.();
  };

  const handleResetLiveMatch = () => {
    if (isTransportDriven || !sandboxAdapter) return;
    vfxDispatcher.resetForRestore();
    prevSnapshotRef.current = null;
    residualTrackerRef.current.reset();
    prevAttackVisRef.current = null;
    prevBoardFlowRef.current = null;
    setRevealingCardIds(new Set());
    visualStream.current = new TableVisualStream();
    setShieldNoticeBanner(null);
    setDefeatNoticeBanner(null);
    clearTransientInteractionState();
    undoStackRef.current = [];
    setUndoCount(0);
    setRoom(sandboxAdapter.createRoom(room?.session?.eventPoolId ?? initialEventPoolId));
    setActiveClientId(HOST_CLIENT_ID);
    setCommandRejection(null);
    setRevision((v) => v + 1);
  };

  const handleSandboxSetMana = (targetMana: number) => {
    const pid = projection.viewer.playerId;
    if (!room?.session || !pid) return;
    const p = room.session.state.players.find((entry) => entry.id === pid);
    if (!p) return;
    pushUndoSnapshot();
    const cap = room.session.state.abilityRuntime?.manaCaps?.[pid] ?? 12;
    p.mana = Math.max(0, Math.min(cap, targetMana));
    setTableNotice({ kind: 'local', message: '已将当前席位魔力调整为 ' + p.mana });
    setRevision((v) => v + 1);
  };

  const handleSandboxSaveSnapshot = () => {
    if (typeof window === 'undefined' || !room) return;
    try {
      window.localStorage.setItem(SANDBOX_SNAPSHOT_KEY, encodeLocalRoomSnapshot(room.serializeRoom()));
      setTableNotice({ kind: 'local', message: '已保存本地对局快照' });
    } catch {
      setTableNotice({ kind: 'local', message: '本地快照保存失败，存储空间不足或不可用' });
    }
  };

  const handleSandboxRestoreSnapshot = () => {
    if (typeof window === 'undefined' || !sandboxAdapter) return;
    try {
      const raw = window.localStorage.getItem(SANDBOX_SNAPSHOT_KEY);
      if (!raw) {
        setTableNotice({ kind: 'local', message: '当前浏览器尚无已保存的快照' });
        return;
      }
      const restoredRoom = sandboxAdapter.restoreRoom(decodeLocalRoomSnapshot(raw));
      vfxDispatcher.resetForRestore();
      prevSnapshotRef.current = null;
      residualTrackerRef.current.reset();
      prevAttackVisRef.current = null;
      prevBoardFlowRef.current = null;
      setRevealingCardIds(new Set());
      visualStream.current = new TableVisualStream();
      setShieldNoticeBanner(null);
      setDefeatNoticeBanner(null);
      clearTransientInteractionState();
      setRoom(restoredRoom);
      setTableNotice({ kind: 'local', message: '已回档至本地快照' });
      setRevision((v) => v + 1);
    } catch {
      setTableNotice({ kind: 'local', message: '快照回档失败，请重新保存' });
    }
  };

  useEffect(() => {
    if (!roomSession) return undefined;
    return roomSession.subscribe((event) => {
      if (event.type === 'ai_cue') {
        setSessionAiCue(event.cue);
        return;
      }
      if (event.type === 'projection') {
        clearResyncLock();
      }
      const pending = lastRemoteAction.current;
      if (
        !pending ||
        pending.scope !== liveScope.current ||
        event.type === 'room_event' ||
        event.type === 'connection' ||
        event.requestId !== pending.requestId
      ) {
        return;
      }
      clearSubmitLock(pending.requestId);
      if (event.type !== 'error') return;
      if (event.code === 'REVISION_MISMATCH') {
        triggerRevisionResync();
      }
      setCommandRejection(event.message);
      if (pending.cardId) setCardFeedback({ cardId: pending.cardId, message: event.message });
      emitSettlementBadge('不可用', { cardId: pending.cardId, reason: event.message });
    });
  }, [roomSession]);

  useEffect(() => remoteClient?.subscribe(message => {
    if (message.type === 'server:projection') {
      clearResyncLock();
    }
    const pending = lastRemoteAction.current;
    if (!pending || pending.scope !== liveScope.current || message.type === 'server:room_event' ||
        message.requestId !== pending.requestId) return;
    clearSubmitLock(pending.requestId);
    if (message.type !== 'server:error') return;
    if (message.code === 'REVISION_MISMATCH') {
      triggerRevisionResync();
    }
    setCommandRejection(message.message);
    if (pending.cardId) setCardFeedback({cardId: pending.cardId, message:message.message});
    emitSettlementBadge('不可用', {cardId:pending.cardId, reason:message.message});
  }), [remoteClient]);

  // Only render public or viewer-owned skill art from an acknowledged command.
  const logCursor = useRef<{scope:string; id?:string; revision:number}>();
  const [sionExperience, setSionExperience] = useState<ReadonlyMap<string, SionExperienceCue>>();
  useEffect(() => {
    if (!sionExperience?.size) return;
    const timer = window.setTimeout(() => setSionExperience(undefined), 1450);
    return () => window.clearTimeout(timer);
  }, [sionExperience]);
  const awardFlights = useRef(new Set<Animation>());
  useEffect(() => () => { for (const fx of awardFlights.current) fx.cancel(); awardFlights.current.clear(); }, [visualScope]);
  useEffect(() => {
    const match = projection.match;
    if (!match || !vm) return;
    const scope = visualScope;
    const before = logCursor.current;
    const last = match.logs[match.logs.length - 1];
    const revision = match.view.revision;
    logCursor.current = {scope, revision, ...(last ? {id:last.id} : {})};
    if (frameRef.current?.reset || before?.scope !== scope || !before.id || revision < before.revision || last?.type==='replay_restored') {
      for (const fx of awardFlights.current) fx.cancel();
      awardFlights.current.clear();
      setSettlement(null);
      setSionExperience(undefined);
      return;
    }
    const index = match.logs.findIndex(log => log.id === before.id);
    if (index < 0) return;
    const freshLogs = match.logs.slice(index + 1);
    const schoolChanges = sionExperienceCues(freshLogs, projection.viewer.playerId);
    if (schoolChanges.size) setSionExperience(schoolChanges);
    const notice = settlementText(freshLogs, new Map(vm.locations.map(({location}) => [location.id, location.name])), projection.viewer.playerId);
    if (notice) setSettlement(notice);
    for (const log of freshLogs) {
      for(const award of locationAwards(log))queuedPresentation.current.push({receiptId:log.id,reward:award});
      const cmd = log.payload?.command as {type?:string; cardInstanceId?:string} | undefined;
      if (log.type !== 'dispatch_ok' || cmd?.type !== 'activate_ability' || !cmd.cardInstanceId) continue;
      const card = vm.cardsById.get(cmd.cardInstanceId);
      if (!card || isHiddenSecretCard(card) || classifyAttackCardVisibility(card) === 'hidden') continue;
      const source = Array.from(document.querySelectorAll<HTMLElement>('[data-vfx-anchor]'))
        .find(node => node.dataset.vfxAnchor === 'card:' + cmd.cardInstanceId);
      if (isRemoteMode && source && match.latestVisualEventSeq === undefined && !match.view.pendingDecision && !match.view.responseWindow) {
        const rect = measureElementRect(`[data-vfx-anchor="card:${CSS.escape(cmd.cardInstanceId)}"]`);
        if (rect) queuedPresentation.current.push({receiptId:log.id,event:{kind:'skill_activate',
          eventId:scope+log.id,targetRect:rect,cardId:cmd.cardInstanceId}});
      }
    }
  }, [projection,vm,isRemoteMode,reduceMotion,vfxSpeed,visualScope]);

  // Authoritative snapshot + RFC-F05-VFX-EVENT monotonic cursor bridge (zero replay on load/reconnect)
  useEffect(() => {
    if (!fixture) return;
    const events: UnifiedVfxEvent[] = [];
    const nameById = new Map(fixture.players.map((p) => [p.id, p.isSelf ? '你' : p.masterName]));

    const stream = frameRef.current?.fresh ?? [];
    const vpHandledPlayers = new Set<string>();
    for (const ev of stream) {
        const actorName = ev.actorPlayerId ? nameById.get(ev.actorPlayerId) ?? '玩家' : '玩家';
        const targetIds = ev.targetPlayerIds ?? (ev.actorPlayerId ? [ev.actorPlayerId] : []);
        const targetNames = targetIds.map((id) => nameById.get(id) ?? '玩家').join(' / ');

        if (ev.kind === 'card_played' && ev.actorPlayerId) {
          const fromRect = ev.actorPlayerId === projection.viewer.playerId
            ? measureElementRect('.v3-hand-fan') : measureElementRect(`[data-vfx-anchor="player:${ev.actorPlayerId}"]`);
          const toRect = measureElementRect(`[data-attack-route-zone="${ev.actorPlayerId}"]`) ??
            (ev.locationId ? measureElementRect(`[data-location-id="${ev.locationId}"]`) : null);
          if (fromRect && toRect) queuedPresentation.current.push({source:ev,event:{
            kind: 'card_play_confirm', eventId: 'play:'+ev.eventId, fromRect, toRect,
            isFaceDown: !ev.cardName || ev.visibility==='owner_only',
            label: ev.visibility==='owner_only' ? undefined : ev.cardName,
          }});
        }

        if (isTerminal(ev) && confirmedEffect(ev) && confirmedEffect(ev) !== 'no_change' ||
            ev.kind === 'master_ascension_used') {
          queuedPresentation.current.push({source:ev});
        }

        if (ev.kind === 'vp_source_label' && ev.actorPlayerId && ev.delta) {
          vpHandledPlayers.add(ev.actorPlayerId);
          queuedPresentation.current.push({source:ev,notice:{slot:'vp',
            text:`${actorName} 战果 ${ev.delta > 0 ? '+' : ''}${ev.delta}（${ev.vpSourceLabelZh ?? '获得战果'}）`},
          });
          const anchorRect = measureElementRect(`[data-vfx-anchor="player:${ev.actorPlayerId}"]`);
          const currentVp = fixture.players.find((p) => p.id === ev.actorPlayerId)?.vp ?? ev.delta;
          if (anchorRect) {
            events.push({
              kind: 'resource_delta',
              eventId: ev.eventId,
              playerId: ev.actorPlayerId,
              resource: 'VP',
              prevValue: currentVp - ev.delta,
              nextValue: currentVp,
              targetRect: anchorRect,
              movementCostLinked: false,
            });
          }
        } else if (ev.kind === 'immunity_shield') {
          const shieldLabel =
            ev.immunityKind === 'luck_ignore_defeat'
              ? '幸运 · 免疫败北'
              : '不受其他玩家能力影响';
          queuedPresentation.current.push({source:ev,notice:{slot:'shield',text:[targetNames || actorName, shieldLabel].join(' · ')}});
          // The authoritative router emits the single causal link.
        } else if (ev.kind === 'effect_defeat_timing') {
          const prefix =
            ev.defeatTiming === 'immediate_in_phase'
              ? '⚡ 阶段中即时败北（已锁定出牌）'
              : '⚔ 战斗结算后效果败北';
          queuedPresentation.current.push({source:ev,notice:{slot:'defeat',text:`${prefix}：${targetNames || actorName}`}});
        } else if (ev.kind === 'temporary_remove_started') {
          queuedPresentation.current.push({source:ev,notice:{slot:'vp',text:`⏳ ${actorName} 临时移出【${ev.cardName ?? '卡牌'}】`}});
        } else if (ev.kind === 'temporary_remove_returned') {
          const dest = ev.returnZone === 'discard' ? '弃牌堆' : '技能区';
          queuedPresentation.current.push({source:ev,notice:{slot:'vp',text:`↩ ${actorName} 临时移出返回${dest}：【${ev.cardName ?? '卡牌'}】`}});
        }
    }

    // 2. Authoritative ProjectedVisualEvents (B2 / B3 / B4 / B6):
    //    Strictly drives command_spell_used (-N), ability_activated, true_name_revealed,
    //    immunity_shield, skill_effect_feedback, and resource_delta with scoped seq IDs.
    const matchScope = projection.match?.matchId ?? 'local-match';
    const recentVisualEvents = stream;
    const routed = routeProjectedVisualEvents({
      matchScope,
      recentVisualEvents,
      lastSeq: 0,
      players: fixture.players,
      cardsById: vm?.cardsById ?? new Map(),
      viewerPlayerId: projection.viewer.playerId,
      anchors: {
        measureCard: (cid) =>
          measureElementRect(`[data-vfx-anchor="card:${cid}"]`) ??
          measureElementRect(`[data-card-id="${cid}"]`),
        measurePlayer: (pid) => measureElementRect(`[data-vfx-anchor="player:${pid}"]`),
        measureLocation: (lid) => measureElementRect(`[data-location-id="${lid}"]`),
        measureAttackRouteZone: (pid, zone) => {
          const player = fixture.players.find(p => p.id === pid);
          if (!player) return null;
          if (zone === 'attack_area') {
            return measureElementRect(`[data-attack-route-zone="${pid}"]`);
          }
          // Other seats do not render a deck or discard tray in this view.
          return player.isSelf ? measureElementRect(`[data-self-attack-route-zone="${zone}"]`) : null;
        },
        measureCommandSeals: (pid, isSelf, sealIdx) =>
          isSelf
            ? (measureElementRect(`[data-vfx-anchor="command-spell:${sealIdx}"]`) ??
              measureElementRect('[data-vfx-anchor="command-seals"]'))
            : measureElementRect(`[data-vfx-anchor="player:${pid}"]`),
      },
    });
    events.push(...routed.events);

    // 3. Snapshot delta fallback ONLY for net MANA/VP changes and authoritative servantRevealed
    //    when not already emitted by recentVisualEvents. Command Spells are NEVER guessed from diff (B3).
    const prev = prevSnapshotRef.current;
    const nextMap = new Map<
      string,
      { mana: number; vp: number; revealed: boolean }
    >();

    for (const p of fixture.players) {
      // B6: Authoritative boolean only — NEVER string-match `!servantName.includes('未知')`
      const revealed = Boolean(p.servantRevealed && p.servantName);
      nextMap.set(p.id, {
        mana: p.mana,
        vp: p.vp,
        revealed,
      });
      if (!prev) continue;
      const old = prev.get(p.id);
      if (!old) continue;

      if (p.mana !== old.mana && !routed.coveredResourceKeys.has(`${p.id}:MANA`)) {
        const anchorRect = measureElementRect(`[data-vfx-anchor="player:${p.id}"]`);
        if (anchorRect) {
          events.push({
            kind: 'resource_delta',
            eventId: `${matchScope}:mana-diff:${p.id}:${old.mana}->${p.mana}:r${fixture.match.round}:rev${revision}`,
            playerId: p.id,
            targetRect: anchorRect,
            resource: 'MANA',
            prevValue: old.mana,
            nextValue: p.mana,
            movementCostLinked: false,
          });
        }
      }
      if (p.vp !== old.vp && !vpHandledPlayers.has(p.id) && !routed.coveredResourceKeys.has(`${p.id}:VP`)) {
        const anchorRect = measureElementRect(`[data-vfx-anchor="player:${p.id}"]`);
        if (anchorRect) {
          events.push({
            kind: 'resource_delta',
            eventId: `${matchScope}:vp-diff:${p.id}:${old.vp}->${p.vp}:r${fixture.match.round}:rev${revision}`,
            playerId: p.id,
            targetRect: anchorRect,
            resource: 'VP',
            prevValue: old.vp,
            nextValue: p.vp,
            movementCostLinked: false,
          });
        }

      }
      if (revealed && !old.revealed && !routed.coveredTrueNamePlayerIds.has(p.id) && p.servantName) {
        events.push({
          kind: 'true_name_reveal',
          eventId: `${matchScope}:true-name:${p.id}:rev${revision}`,
          playerId: p.id,
          playerName: p.masterName,
          servantId: p.id,
          servantName: p.servantName,
          servantClass: 'Servant',
        });
      }
    }

    prevSnapshotRef.current = nextMap;

    const prefix=matchScope+':seq:';
    const bySeq=new Map(stream.map(ev=>[ev.seq,ev] as const));
    for(const event of events){
      const id=event.eventId;
      const source=id.startsWith(prefix) ? bySeq.get(Number(id.slice(prefix.length).split(':',1)[0])) :
        stream.find(candidate=>candidate.eventId===id);
      queuedPresentation.current.push({event,source});
    }
  }, [fixture, projection.match?.matchId, projection.match?.recentVisualEvents, projection.viewer.playerId, revision, vm]);

  // First-time golden sweep on Tarot Intel when a live update adds a brand-new authoritative intel entry
  useEffect(() => {
    if (!fixture || !vm) return;
    const prevMap = seenIntelBySeatRef.current;
    const nextMap = new Map<string, Set<string>>();
    const newlyRevealedSeats: string[] = [];

    for (const p of fixture.players) {
      const visibleIds = new Set<string>();
      for (const id of p.publicRevealedCardIds ?? []) {
        if (vm.cardsById.has(id)) visibleIds.add(id);
      }
      for (const ex of fixture.exposedIntelByPlayer?.[p.id] ?? []) {
        if (vm.cardsById.has(ex.instanceId)) visibleIds.add(ex.instanceId);
      }
      nextMap.set(p.id, visibleIds);
      if (prevMap && vfxDispatcher.isEnabled()) {
        const prevSet = prevMap.get(p.id) ?? new Set<string>();
        for (const id of visibleIds) {
          if (!prevSet.has(id)) {
            newlyRevealedSeats.push(p.id);
            break;
          }
        }
      }
    }

    seenIntelBySeatRef.current = nextMap;
    if (newlyRevealedSeats.length > 0) {
      setSweepingIntelSeats((curr) => {
        const next = { ...curr };
        for (const pid of newlyRevealedSeats) next[pid] = true;
        return next;
      });
      const timer = window.setTimeout(() => {
        setSweepingIntelSeats((curr) => {
          const next = { ...curr };
          for (const pid of newlyRevealedSeats) delete next[pid];
          return next;
        });
      }, 720);
      return () => window.clearTimeout(timer);
    }
  }, [fixture, vm]);

  // Clear per-card mode popover on authoritative state/client change or Escape
  useEffect(() => {
    setModePopoverCardId(null);
    setPickedCard(null);
  }, [activeClientId, revision]);

  useEffect(() => {
    if (intelSeatPlayerId || (!modePopoverCardId && !pickedCard)) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setModePopoverCardId(null);
      if (pickedCard) {
        vfxDispatcher.dispatch({
          kind: 'card_return',
          eventId: `cancel-esc-${pickedCard.cardId}-${Date.now()}`,
          cancelPreview: true,
          isFaceDown: !pickedCard.canFaceUp && pickedCard.canFaceDown,
          label: pickedCard.canFaceUp ? pickedCard.cardName : undefined,
          fromRect: viewportRectToStageRect({
            left: pickedCard.pointerX - pickedCard.originRect.width / 2,
            top: pickedCard.pointerY - pickedCard.originRect.height / 2,
            width: pickedCard.originRect.width,
            height: pickedCard.originRect.height,
          }),
          toRect: viewportRectToStageRect(pickedCard.originRect),
        });
        setPickedCard(null);
        pointerDownRef.current = null;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modePopoverCardId, pickedCard, intelSeatPlayerId]);

  // Unified pointer drag lifecycle (shared legality with click; illegal drop snaps back with 0 Runtime commands)
  useEffect(() => {
    const findDropTarget = (x: number, y: number): { mode: 'face_up' | 'face_down'; rect: CardFlightRect } | null => {
      if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') return null;
      const els = document.elementsFromPoint(x, y);
      for (const el of els) {
        const zone = el.closest?.('[data-drop-zone="stage-slot"]') as HTMLElement | null;
        if (zone) {
          const modeAttr = zone.getAttribute('data-drop-mode');
          const mode: 'face_up' | 'face_down' = modeAttr === 'face_down' ? 'face_down' : 'face_up';
          const r = zone.getBoundingClientRect();
          return { mode, rect: viewportRectToStageRect(r) };
        }
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const start = pointerDownRef.current;
      if (!start) return;
      const dist = Math.hypot(e.clientX - start.startX, e.clientY - start.startY);
      if (dist < 6 && !pickedCard?.isDragging) return;
      suppressNextClickRef.current = true;
      setModePopoverCardId(null);
      const hit = findDropTarget(e.clientX, e.clientY);
      setPickedCard({
        cardId: start.cardId,
        cardName: start.cardName,
        canFaceUp: start.canFaceUp,
        canFaceDown: start.canFaceDown,
        isAdditional: start.isAdditional,
        originRect: start.originRect,
        pointerX: e.clientX,
        pointerY: e.clientY,
        isDragging: true,
        hoveredDropMode: hit?.mode ?? null,
      });
    };

    const onPointerUp = (e: PointerEvent) => {
      const start = pointerDownRef.current;
      pointerDownRef.current = null;
      if (suppressNextClickRef.current) {
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
      if (!start) return;
      if (!pickedCard?.isDragging) return;

      const hit = findDropTarget(e.clientX, e.clientY);
      const currentRect: CardFlightRect = viewportRectToStageRect({
        left: e.clientX - start.originRect.width / 2,
        top: e.clientY - start.originRect.height / 2,
        width: start.originRect.width,
        height: start.originRect.height,
      });
      setPickedCard(null);

      if (hit && vm) {
        const choices = resolveDropChoices(owners.standard, start.cardId, hit.mode);
        if (choices.length > 1) {
          setModePopoverCardId(start.cardId);
          return;
        }
        const chosenAction = choices[0];
        if (chosenAction) {
          dispatchCommand(chosenAction, { fromRect: currentRect, toRect: hit.rect });
          return;
        }
      }

      vfxDispatcher.dispatch({
        kind: 'card_return',
        eventId: `cancel-drop-${start.cardId}-${Date.now()}`,
        cancelPreview: true,
        isFaceDown: !start.canFaceUp && start.canFaceDown,
        label: start.canFaceUp ? start.cardName : undefined,
        fromRect: currentRect,
        toRect: viewportRectToStageRect(start.originRect),
      });
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  });

  // Observational silent-baseline diff tracker for Draw / Special Deck Draw / Shuffle / Move / Situation Flip / Battle Victory / Cleanup VFX
  useEffect(() => {
    if (!fixture) return;
    const viewerId = projection.viewer.playerId ?? `spectator:${activeClientId}`;
    const selfHandIds = new Set(fixture.self.hand);
    const selfHandDefinitionById = new Map<string, string>();
    for (const cid of fixture.self.hand) {
      const defId = vm?.cardsById.get(cid)?.definitionId;
      if (defId) selfHandDefinitionById.set(cid, defId);
    }
    const oppHandCounts = new Map<string, number>();
    const oppDeckCounts = new Map<string, number>();
    const playerLocations = new Map<string, string>();
    const playerNames = new Map<string, string>();
    let selfLocation: string | undefined;
    for (const p of fixture.players) {
      const mp = projection.match?.view.players.find((entry) => entry.id === p.id);
      const canonicalLocation = mp?.locationId ?? p.location;
      playerLocations.set(p.id, canonicalLocation);
      playerNames.set(p.id, p.isSelf ? '你' : p.masterName);
      if (p.isSelf) {
        selfLocation = canonicalLocation;
      } else if (mp) {
        oppHandCounts.set(p.id, mp.handCount);
        oppDeckCounts.set(p.id, mp.deckCount);
      }
    }
    const situationCardId = fixture.situation?.cardId;
    const battleBreakdowns = projection.match?.battleBreakdowns ?? [];
    const nextSnapshot: BoardFlowSnapshot = {
      viewerId,
      matchId: projection.match?.matchId,
      latestVisualEventSeq: fixture.latestVisualEventSeq,
      round: projection.match?.round ?? 0,
      selfHandIds,
      selfHandDefinitionById,
      selfStagedIds: new Set(fixture.self.stagedAttackArea ?? []),
      selfAttackIds: new Set(fixture.self.attackArea ?? []),
      selfDiscardIds: new Set(fixture.self.discard ?? []),
      selfDeckRemaining: fixture.self.deck?.remaining,
      specialHandIds: new Set(fixture.self.masterSpecialDeck?.handCardIds ?? []),
      specialDeckRemaining: fixture.self.masterSpecialDeck?.deckRemaining,
      specialDeckLabelZh: fixture.self.masterSpecialDeck?.labelZh ?? '专属牌堆',
      specialDeckDefinitionIds: new Set(
        (fixture.self.masterSpecialDeck?.staticEntries ?? []).map((entry) => entry.cardId),
      ),
      oppHandCounts,
      oppDeckCounts,
      playerLocations,
      playerNames,
      selfLocation,
      situationCardId,
      situationName: situationCardId ? vm?.cardsById.get(situationCardId)?.name : undefined,
      battleBreakdownsCount: battleBreakdowns.length,
    };

    const prev = prevBoardFlowRef.current;
    prevBoardFlowRef.current = nextSnapshot;

    // Silent baseline on initial mount or viewer perspective switch — zero replay!
    if (!prev || prev.viewerId !== viewerId) {
      if(projection.match)setPresentationFrame({match:projection.match,effects:queuedPresentation.current});
      return;
    }

    const { events, pulses } = computeBoardFlowDiff({
      prev,
      next: nextSnapshot,
      battleBreakdowns,
      visualEvents: frameRef.current?.fresh,
      rects: {
        deckRect: measureElementRect('[data-self-attack-route-zone="deck"]'),
        discardRect: measureElementRect('[data-self-attack-route-zone="discard"]'),
        handAreaRect:
          measureElementRect('[data-f05d-col="central"] .v3-f05d-hand-fan') ??
          measureElementRect('[data-f05d-col="central"]'),
        specialDeckRect: measureElementRect('[data-vfx-anchor="self:special-deck"]'),
        measureCardRect: (cardId) => measureElementRect(`[data-card-id="${cardId}"]`),
        measurePlayerSeatRect: (playerId) => measureElementRect(`[data-vfx-anchor="player:${playerId}"]`),
        measureLocationRect: (locationId) => measureElementRect(`[data-vfx-anchor="location:${locationId}"]`),
      },
      nextSeq: () => {
        localUiEventSeqRef.current += 1;
        return localUiEventSeqRef.current;
      },
    });

    if(projection.match)setPresentationFrame({match:projection.match,effects:[
      ...queuedPresentation.current,...events.map(event=>({event})),...pulses.map(pulse=>({pulse})),
    ]});
    frameRef.current = undefined;
  }, [activeClientId, fixture, projection.match, projection.viewer.playerId, vm]);

  const blockingWindowInfo = useMemo(() => {
    if (isTransportDriven || isSoloMode || !room) return null;
    const rt = room.session?.state.abilityRuntime;
    if (!rt) return null;
    if (rt.pendingDecision) {
      const cid = rt.pendingDecision.controllerId;
      const seat = projection.seats.find((s) => s.playerId === cid);
      return {
        kind: '选目标',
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
        kind: '响应',
        controllerId: cid,
        clientId: seat?.clientId,
        seatNum: seat?.seat,
      };
    }
    return null;
  }, [isTransportDriven, isSoloMode, projection.seats, revision, room]);

  const locationLabelById = useMemo(() => new Map(fixture?.locations.map((loc) => [loc.id, loc.name])), [fixture]);
  const playerLabelById = useMemo(() => new Map(
    fixture?.players.map((pl) => [pl.id, pl.isSelf ? `${pl.masterName}（你）` : `P${pl.seat} ${pl.masterName}`]),
  ), [fixture]);
  const journalContext = useMemo(() => vm && fixture
    ? { cardsById: vm.cardsById, playerLabelById, locationLabelById } : undefined,
  [vm, fixture, playerLabelById, locationLabelById]);
  const journalHistory = useJournalHistory(visualScope, projection.match ?? undefined, journalContext);
  const f06aTraceableLogs = useMemo(() => journalHistory?.rows ?? (vm && journalContext
    ? adaptTraceableLogs({ rawLogs: vm.logs, ...journalContext }) : []), [journalHistory, vm, journalContext]);
  const f06aPassiveLogs = useMemo(() => f06aTraceableLogs.filter(entry => entry.type === 'passive_triggered'), [f06aTraceableLogs]);
  const recentEffects = useMemo(() => journalContext
    ? recentJournalEffects(fixture?.recentVisualEvents ?? [], journalContext,
      new Set(f06aTraceableLogs.flatMap(row => row.settledNodes ?? [])))
    : [], [fixture, journalContext, f06aTraceableLogs]);
  const ceremony = useMemo(() => fixture?.outcome ? resolveGrailCeremony({
    outcome: fixture.outcome,
    finalRanking: fixture.finalRanking,
    viewerId: projection.viewer.playerId,
    seats: fixture.players,
  }) : null, [fixture, projection.viewer.playerId]);
  const [grailStage, setGrailStage] = useState<'waiting' | 'open' | 'closed'>();
  const ended = !!ceremony;
  useEffect(() => {
    if (!ended) setGrailStage(undefined);
  }, [ended]);
  useEffect(() => {
    if (!ended || grailStage !== 'waiting') return;
    const flights = [...awardFlights.current];
    if (!flights.length || reduceMotion || !vfxSpeed) {
      setGrailStage('open');
      return;
    }
    // A cancelled flight settles too. Do not reopen after a reset or perspective change.
    let active = true;
    const open = () => { if (active) setGrailStage('open'); };
    const timeout = window.setTimeout(open, 1200 / vfxSpeed);
    void Promise.allSettled(flights.map(flight => flight.finished)).then(open);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [ended, grailStage, panelScope, reduceMotion, vfxSpeed]);

  if (!fixture || !vm || !routed) return null;
  const { selfPlayer, partitionedResiduals, owners } = routed;
  const responseWindow = owners.windows.find(w => w.kind === 'response');
  const primaryTargetWindow = owners.windows.find(w => w.actions.some(a => a.backendCommand?.type === 'choose_target'));
  const activePendingDecision = primaryTargetWindow ? projection.match?.view.pendingDecision : undefined;
  const sourceId = activePendingDecision?.sourceCardInstanceId ?? primaryTargetWindow?.sourceCardInstanceId ?? responseWindow?.sourceCardInstanceId;
  const responseSourceCardId = sourceId ? interactionFace(vm.cardsById.get(sourceId), viewer)?.instanceId : undefined;
  const legalDecisionTargetSet = new Set<string>(activePendingDecision?.candidates ?? []);
  const [activeTargetGroupKey, setActiveTargetGroupKey] = React.useState<string | null>(null);
  const targetGroupKeys = React.useMemo(() => {
    const cands = primaryTargetWindow?.candidates ?? [];
    if (!cands.some(c => Boolean(c.groupKey))) return new Set<string>();
    const keys = new Set(cands.map(c => c.groupKey ?? 'other'));
    return keys.size >= 2 ? keys : new Set<string>();
  }, [primaryTargetWindow]);
  React.useEffect(() => {
    setActiveTargetGroupKey(null);
  }, [primaryTargetWindow?.id, visualScope]);

  const toggleDecisionCandidate = (windowId: string, candidateId: string, max = 1) => {
    if (lastRemoteAction.current || isResyncingRef.current) return;
    setSelectedTargetsByWindow((prev) => {
      const current = prev[windowId] ?? [];
      if (current.includes(candidateId)) {
        return { ...prev, [windowId]: current.filter((id) => id !== candidateId) };
      }
      if (max <= 0) return prev;
      const sep = candidateId.indexOf('::');
      const prefix = sep > 0 ? candidateId.slice(0, sep + 2) : undefined;
      const base = prefix ? current.filter((id) => !id.startsWith(prefix)) : current;
      const next = max === 1
        ? [candidateId]
        : [...base, candidateId].slice(0, max);
      return { ...prev, [windowId]: next };
    });
  };

  const clearDecisionCandidates = (windowId: string) => {
    if (lastRemoteAction.current || isResyncingRef.current) return;
    setSelectedTargetsByWindow((prev) => {
      if (!(prev[windowId]?.length)) return prev;
      return { ...prev, [windowId]: [] };
    });
  };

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


  const tactics = buildTactics(owners, vm.cardsById, new Set(fixture.self.commandSpells), new Set([
    ...(fixture.self.masterSkills ?? []), ...(fixture.self.ascensionSkills ?? []),
    ...(selfPlayer.publicMasterCardId ? [selfPlayer.publicMasterCardId] : []),
  ]), locationLabelById);
  const abilityCount = tactics.length;
  const showTacticGroup = (group: TacticGroup) => {
    setRightTab('abilities');
    setRightCollapsed(false);
    if (mobileViewport.isMobileViewport) setMobileDrawerOpen(true);
    const scope = interactionScope;
    requestAnimationFrame(() => {
      if (liveScope.current !== scope) return;
      const panel = rightPanel.current;
      if (executing) panel?.querySelectorAll<HTMLDetailsElement>('details').forEach(el => {
        if (el.querySelector('[data-tactic-group="' + group + '"]')) el.open = true;
      });
      const target = panel?.querySelector<HTMLElement>('[data-tactic-group="' + group + '"]') ??
        panel?.querySelector<HTMLElement>('.v3-right-tab-body');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    });
  };
  const locateTactic = (entry: TacticEntry) => {
    const cardId = entry.cardId;
    if (!cardId || liveScope.current !== interactionScope || !tactics.some(t => t.key === entry.key)) return;
    if (entry.source === 'skills') {
      if (mobileViewport.isMobileViewport) {
        setMobileDockTab('skills');
        setMobileDrawerOpen(false);
        setRightCollapsed(true);
      }
      setTacticFocus({ scope: interactionScope, cardId, key: entry.key });
      return;
    }
    if (entry.source === 'special') setSpecialDeckModalOpen(true);
    requestAnimationFrame(() => {
      if (liveScope.current !== interactionScope) return;
      const button = tacticControls.current.get(entry.key);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    });
  };

  const confirmStagedAction = owners.standard.find(
    (a) => a.backendCommand?.type === 'confirm_staged_attack',
  );
  const cancelStagedAction = owners.standard.find(
    (a) => a.backendCommand?.type === 'cancel_staged_attack',
  );
  const undoLastAction = owners.standard.find(
    (a) => a.backendCommand?.type === 'undo_last_action',
  );
  const skipMoveAction = owners.standard.find(
    (a) => a.backendCommand?.type === 'skip_normal_move',
  );
  const emptyRegularPlayAction = owners.standard.find(
    (a) => a.backendCommand?.type === 'complete_empty_regular_play',
  );

  const beginCardPointerDown = (
    e: React.PointerEvent<HTMLElement>,
    card: InspectableCard,
    canFaceUp: boolean,
    canFaceDown: boolean,
  ) => {
    if (mobileViewport.isMobileViewport || isSpectator || (!canFaceUp && !canFaceDown) || e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    pointerDownRef.current = {
      cardId: card.instanceId,
      cardName: isHiddenSecretCard(card) ? '暗置卡牌' : card.name,
      canFaceUp,
      canFaceDown,
      isAdditional: Boolean(card.requiredAdditionalPlay),
      startX: e.clientX,
      startY: e.clientY,
      originRect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
    };
  };

  const handLongPress = useMobileLongPressInspect<InspectableCard>({
    enabled: mobileViewport.isMobileViewport,
    onInspect: (card) => {
      pointerDownRef.current = null;
      setModePopoverCardId(null);
      setPickedCard(null);
      setInspectedCard(card);
    },
  });

  const handleCardSingleClick = (card: InspectableCard) => {
    if (handLongPress.consumeSuppressedClick()) {
      return;
    }
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (isSpectator) {
      setInspectedCard(card);
      return;
    }
    if (primaryTargetWindow && legalDecisionTargetSet.has(card.instanceId)) {
      toggleDecisionCandidate(
        primaryTargetWindow.id,
        card.instanceId,
        primaryTargetWindow.max ?? 1,
      );
      return;
    }
    if (mobileViewport.isMobileViewport) {
      setPickedCard(null);
      setModePopoverCardId((prev) => (prev === card.instanceId ? null : card.instanceId));
      return;
    }
    const { choices, faceUp, faceDown } = resolveCardStageActions(owners.standard, card.instanceId);
    if (choices.length > 1) {
      setPickedCard(null);
      setModePopoverCardId(prev => prev === card.instanceId ? null : card.instanceId);
      return;
    }
    setModePopoverCardId(null);
    setPickedCard(null);
    if (faceUp) {
      dispatchCommand(faceUp);
    } else if (faceDown) {
      dispatchCommand(faceDown);
    } else {
      setModePopoverCardId((prev) => (prev === card.instanceId ? null : card.instanceId));
    }
  };

  const handleCardDoubleClick = (card: InspectableCard) => {
    if (mobileViewport.isMobileViewport) return;
    setModePopoverCardId(null);
    setPickedCard(null);
    setInspectedCard(card);
  };

  const locationActionsForId = (locId: string) =>
    owners.standard.filter(
      (a) =>
        (a.backendCommand?.type === 'deploy_player' || a.backendCommand?.type === 'normal_move') &&
        a.backendCommand.locationId === locId,
    );

  // Authoritative F05-B derived maps (zero local rule inference)

  const isCardTokenTargetMode = isCardTokenTargetWindow(primaryTargetWindow);
  const breakdownsByPlayer = fixture.battlePowerBreakdownsByPlayer ?? {};

  // F06-A: Strictly viewer-projected pending decision, battlefield detail, settlement & trace logs
  const playersById = new Map(fixture.players.map((pl) => [pl.id, pl]));
  const f06aPendingModel = buildPendingDecisionModel({
    interactionWindows: owners.windows,
    availableActions: owners.phase,
    cardsById: vm.cardsById,
    playerLabelById,
    viewerPlayerId: projection.viewer.playerId,
    isSpectator,
    selectedTargetsByWindow,
    pendingRevealName: viewer ? vm.pendingReveal?.name : undefined,
    // The panel or the compact toolbar owns the rejection announcement.
  });

  // Pair from the newest end: the server sends only a bounded tail of scoring logs.
  const scores = (projection.match?.logs ?? []).filter(log => log.type === 'battle_scored');
  const rawProjectedBattleHistory = [...(projection.match?.battleBreakdowns ?? [])].reverse()
    .flatMap(battle => {
      const index = scores.map(log => log.payload?.battlefieldId).lastIndexOf(battle.battlefieldId);
      if (index < 0) return [];
      const [score] = scores.splice(index, 1);
      return [{ ...battle, round: score!.round, publicAwards:journalAwards(score!) }];
    }).reverse();
  const f06aBattleRecords = adaptBattleHistoryRecords({
    rawBattleHistory: rawProjectedBattleHistory,
    playerLabelById,
    locationLabelById,
    cardsById: vm.cardsById,
    playersById,
  });
  const f06aRoundSummaries = buildRoundSummaries({
    currentRound: vm.round,
    battles: f06aBattleRecords,
    logs: f06aTraceableLogs,
  });

  const settledSummaryByLocId = new Map<string, string>();
  for (const rec of f06aBattleRecords) {
    if (rec.round !== vm.round) continue;
    const winners = rec.participants
      .filter((pt) => pt.outcomeKind === 'winner')
      .map((pt) => pt.displayName);
    settledSummaryByLocId.set(
      rec.battlefieldId,
      winners.length > 0 ? `R${rec.round} · 胜：${winners.join('、')}` : `R${rec.round} · 已结算`,
    );
  }

  const selectedBattlefieldModel: F06ACombatSpotlightModel | null = (() => {
    if (!selectedBattlefieldId) return null;
    const locVm = vm.locations.find((lv) => lv.location.id === selectedBattlefieldId);
    if (!locVm) return null;
    const loc = locVm.location;
    const participants: F06ACombatParticipant[] = loc.occupants
      .map((pid) => playersById.get(pid))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map((p) => {
        const bd = breakdownsByPlayer[p.id];
        const allAttackCards = (p.attackAreaCardIds ?? [])
          .map((cid) => vm.cardsById.get(cid))
          .filter((c): c is InspectableCard => Boolean(c));
        const publicAttackCards = allAttackCards.filter(c => !isHiddenSecretCard(c));
        const hiddenCardCount = allAttackCards.length - publicAttackCards.length;
        const pResiduals = [
          ...(p.isSelf
            ? partitionedResiduals.zone2Self
            : (partitionedResiduals.zone1ByPlayerId.get(p.id) ?? [])),
        ];
        return {
          playerId: p.id,
          displayName: playerLabelById.get(p.id) ?? p.masterName,
          seat: p.seat,
          isSelf: p.isSelf,
          avatarUrl: p.masterImageUrl,
          publicAttackCards,
          hiddenCardCount,
          terrainBonus: bd?.terrainBonus,
          abilityModifier: bd?.abilityModifier,
          otherModifier: bd?.otherModifier,
          basePower: bd?.basePower,
          totalModifier: bd?.totalModifier,
          effectivePower: bd?.effectivePower,
          modifiers: bd?.modifiers?.map((m) => ({
            label: powerReason(m),
            value: m.value,
          })),
          effectDefeated: Boolean(p.effectDefeated),
          rawTokens: p.tokens,
          residualCards: pResiduals,
        };
      });

    return {
      locationId: loc.id,
      locationName: loc.name,
      round: vm.round,
      phaseLabel: vm.phase,
      contestVp: loc.contestVp,
      reconVp: loc.reconVp,
      events: locVm.events.filter(ev => !isHiddenSecretCard(ev.card)).map((ev) => ({
        id: ev.card.instanceId,
        label: ev.card.name,
        card: ev.card,
      })),
      participants,
    };
  })();

  const situation = vm.situation && !isHiddenSecretCard(vm.situation.card) && vm.situation.effects?.length
    ? vm.situation : null;
  const broadcast = (vpNoticeBanner || shieldNoticeBanner || defeatNoticeBanner || settlement) && <BroadcastStrip
    vp={vpNoticeBanner} clearVp={setVpNoticeBanner}
    shield={shieldNoticeBanner} clearShield={setShieldNoticeBanner}
    defeat={defeatNoticeBanner} clearDefeat={setDefeatNoticeBanner}
    settlement={settlement} clearSettlement={setSettlement}
  />;

  const effects = effectHistory(projection.match?.recentVisualEvents ?? [], playerLabelById, vm.cardsById, viewer);
  const priority = projection.match?.priorityPlayerId;
  const shownPriority = presentedPriority?.scope===visualScope ? presentedPriority.id : priority;
  const turnHint = projection.status !== 'ended' && projection.match
    ? journalTurn(projection.match,{cardsById:vm.cardsById,playerLabelById,locationLabelById}) : undefined;
  const statusHint = projection.status === 'ended' || fixture.outcome ? '对局结束' :
    isSpectator ? turnHint ?? '观战中' : tableWaitLabel(projection.match?.view.waitingLabel);
  const guide = statusHint ?? (
      primaryTargetWindow ? interactionTitle(primaryTargetWindow, vm.cardsById, viewer) + ((primaryTargetWindow.min ?? 0) > (selectedTargetsByWindow[primaryTargetWindow.id]?.length ?? 0)
        ? ' · 请按提示完成选择' : ' · 请核对后确认') :
      responseWindow ? '轮到你响应，请查看可选项' :
      confirmStagedAction ? '检查待出牌，确认后打出' :
      skipMoveAction ? '选择移动地点，或跳过移动' :
      priority && priority !== projection.viewer.playerId ? turnHint ?? '等待 ' + (playerLabelById.get(priority) ?? '其他玩家') + ' 操作' :
      emptyRegularPlayAction ? '如果不出牌，可直接完成常规出牌' :
      vm.availableActions.some(a=>a.backendCommand?.type === 'stage_attack_card') ? '选择攻击牌加入待出牌区' :
      abilityCount ? '可查看本阶段能力' : '查看当前阶段与行动日志');

  const vfxSpeedScale = reduceMotion || vfxSpeed === 0 ? 0 : 1 / vfxSpeed;
  // A local choice leads the reading and Tab order. History and location
  // inspection remain available below it without remounting the choice editor.
  const decisionFirst = rightTab === 'abilities' && executing;
  const rejection = commandRejection ?? vm.backendRejection;
  const panelContext = (
    <>
      <ActionGuide hint={guide} records={[]} effects={rightTab === 'abilities' ? effects : []} />
      {selectedBattlefieldModel && (
        <V3InlineBattlefieldDetail
          spotlight={selectedBattlefieldModel}
          onClearSelection={() => setSelectedBattlefieldId(null)}
          onInspectCard={(card) => setInspectedCard(card)}
        />
      )}
    </>
  );

  const mobileWindowState = (() => {
    const activeWin = owners.windows[0];
    const isShroudWindow = Boolean(
      activeWin?.candidates?.length && activeWin.candidates.every((c) => /^.+::penalty:[1-5]$/.test(c.id)),
    );
    const effectiveSourceId = activeWin?.sourceCardInstanceId ?? responseSourceCardId;
    const chooseAction = isShroudWindow
      ? undefined
      : activeWin?.actions.find((a) => a.backendCommand?.type === 'choose_target');
    const resolveActions = activeWin?.actions.filter((a) => a.backendCommand?.type === 'resolve_response') ?? [];
    const declineAction = activeWin?.actions.find((a) => a.backendCommand?.type === 'decline_this_window');
    const selectedIds = activeWin ? (selectedTargetsByWindow[activeWin.id] ?? []) : [];
    const minTargets = activeWin?.min ?? chooseAction?.minTargets ?? 1;
    const maxTargets = activeWin?.max ?? chooseAction?.maxTargets ?? Infinity;
    const playBudget = activeWin?.playBudget;
    const compositePrefixes = selectedIds
      .map((id) => {
        const sep = id.indexOf('::');
        return sep > 0 ? id.slice(0, sep) : null;
      })
      .filter((p): p is string => p !== null);
    const hasDuplicateCompositePrefix =
      compositePrefixes.length > 1 && new Set(compositePrefixes).size !== compositePrefixes.length;
    const budgetInvalid = Boolean(
      playBudget &&
        (selectedIds.some((id) => typeof playBudget.costs[id] !== 'number' || !Number.isFinite(playBudget.costs[id])) ||
          selectedIds.reduce((sum, id) => sum + (playBudget.costs[id] ?? 0), 0) > playBudget.mana),
    );
    const chooseDisabled = Boolean(
      isSubmitting ||
        !chooseAction ||
        selectedIds.length < minTargets ||
        selectedIds.length > maxTargets ||
        selectedIds.some((id) => !activeWin?.candidates?.some((c) => c.id === id)) ||
        budgetInvalid ||
        hasDuplicateCompositePrefix,
    );
    const showWindowBar = Boolean(activeWin && (chooseAction || resolveActions.length > 0 || declineAction));
    return {
      activeWin,
      effectiveSourceId,
      chooseAction,
      resolveActions,
      declineAction,
      selectedIds,
      minTargets,
      maxTargets,
      chooseDisabled,
      showWindowBar,
    };
  })();

  const hasPortraitActionableWindow = Boolean(
    mobileViewport.isMobileViewport &&
      mobileViewport.isPortrait &&
      !isSpectator &&
      mobileWindowState.showWindowBar,
  );

  useEffect(() => {
    mobileViewport.registerPortraitActionable(hasPortraitActionableWindow);
    return () => mobileViewport.registerPortraitActionable(false);
  }, [hasPortraitActionableWindow, mobileViewport.registerPortraitActionable]);

  const ownsProfile = !isSpectator && selfPlayer.id === projection.viewer.playerId;
  const contestSeals = ownsProfile ? projection.match?.view.contestSeals : undefined;
  const phoneCounters: string[] = [];
  if (phoneTable && ownsProfile) {
    if (contestSeals) phoneCounters.push('争夺令咒 ' + contestSeals.remaining + '/' + contestSeals.max);
    for (const token of normalizeProjectedTokens(selfPlayer.tokens) ?? []) {
      // Burn is a stacked penalty. Keep it in the summary without promoting it above desktop effects.
      if (isPriorityCounter(token) || token.id === 'tokiomi.burn') {
        phoneCounters.push([token.labelZh, tokenValue(token)].filter(Boolean).join(' '));
      }
    }
  }
  const dockDecision = phoneTable && !mobileDrawerOpen && !isSpectator && owners.windows.length > 0;
  const decisionView = f06aPendingModel && (
              <V3PendingDecisionBar
                model={f06aPendingModel}
                showSource={!fixture.activeChain?.nodes.length}
                onInspectCard={(card) => setInspectedCard(card)}
                onFocusPanel={openDecision}
              />
            );
  const chainView = <TableChain viewerPlayerId={viewer} key={'resolution-chain:' + panelScope}
              chain={fixture.activeChain} cards={vm.cardsById}
              records={[]}
              windowInfo={primaryTargetWindow ?? responseWindow}
              source={responseSourceCardId ? vm.cardsById.get(responseSourceCardId) : f06aPendingModel?.sourceCard}
              waiting={projection.status === 'ended' ? undefined : projection.match?.view.waitingLabel}
              response={Boolean(responseWindow)}
              decisionRibbon={Boolean(f06aPendingModel)}
              selected={primaryTargetWindow ? selectedTargetsByWindow[primaryTargetWindow.id] ?? [] : []}
              speed={reduceMotion ? 0 : vfxSpeed} inspect={setInspectedCard} />;

  return (
    <div
      className="v3-table-root"
      style={{ '--fd-vfx-speed-scale': String(vfxSpeedScale) } as React.CSSProperties}
      aria-label="FD Arcane Table 真实对局牌桌"
      data-log={rightCollapsed ? 'closed' : 'open'}
      data-log-docked={docked}
      data-motion={vfxSpeedScale ? 'on' : 'off'}
      data-prototype-version="f04-live-runtime"
      data-round={vm.round}
      data-phase={vm.phase}
      data-phone-table={phoneTable || undefined}
      data-phone-dock={phoneTable && !mobileDrawerOpen
        ? dockFolded && !dockDecision && !stagedCards.length ? 'folded'
          : mobileDockTab === 'skills' && !dockDecision ? 'large' : 'normal'
        : undefined}
      data-mobile-native-layout={mobileViewport.isMobileViewport ? 'true' : undefined}
      data-mobile-dock-tab={mobileViewport.isMobileViewport ? mobileDockTab : undefined}
      data-mobile-drawer={mobileViewport.isMobileViewport ? (mobileDrawerOpen ? 'open' : 'closed') : undefined}
      onClick={() => {
        if (modePopoverCardId) setModePopoverCardId(null);
      }}
    >
      <BoardTravel key={panelScope+fixture.match.round} scale={vfxSpeedScale} revision={projection.match?.view.revision}/>
      {/* Top micro control strip: Live Runtime Client/Spectator Switcher */}
      <div className="v3-proto-switcher" role="toolbar" aria-label="F04 真实 Runtime 对局控制栏">
        {rejection && (rightCollapsed || rightTab !== 'abilities') && (
          <span className="table-rejection" role="alert" title={rejection}>无法行动：{rejection}</span>
        )}
        <span
          className="v3-proto-switcher__tag"
          data-room-mode={isSessionMode ? roomSession!.mode : isRemoteMode ? 'remote' : 'local'}
        >
          {isSessionMode
            ? roomSession!.mode === 'local'
              ? `本地离线 · ${projection.roomId}`
              : `云端联机 · ${projection.roomId}`
            : isRemoteMode
              ? `云端联机 · ${projection.roomId}`
              : '本地对局'}
        </span>
        {!isTransportDriven && !isSoloMode && (
          <>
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
              aria-pressed={autoFollowPriority}
              onClick={() => setAutoFollowPriority((v) => !v)}
            >
              {autoFollowPriority ? '自动跟随优先权' : '手动视角'}
            </button>
          </>
        )}
        <span ref={setTurnStatusTarget} />
        <TableSound phase={vm.phase} />
        {isSoloMode && (
          <>
            <select aria-label="AI 行动速度" className="v3-proto-switcher__select" value={soloAiSpeed}
              onChange={e=>setSoloAiSpeed(Number(e.target.value) as 1|2|0)}>
              <option value={1}>1x</option><option value={2}>2x</option><option value={0}>极速 · 保留出牌</option>
            </select>
            {!isLocalSessionMode && room && (
              <label><input type="checkbox" checked={room.session?.getAutoSkipAiHostDirectives()??false}
                onChange={e=>{room.setSoloAiHostSkip(room.hostClientId,e.target.checked);setRevision(v=>v+1);}} /> 自动跳过 AI 裁定</label>
            )}
            {soloCue && <span role="status" data-solo-cue={soloCue.confirmed ? 'confirmed' : 'step'}
              aria-live={soloAiSpeed === 0 || soloCue.confirmed ? 'off' : 'polite'}>{soloCue.label}</span>}
          </>
        )}
        <select
          aria-label="特效倍速设置"
          className="v3-proto-switcher__select"
          value={String(vfxSpeed)}
          onChange={(e) => {
            const next = Number(e.currentTarget.value) as AnimationSpeed;
            setVfxSpeed(next);
            vfxDispatcher.setSpeed(next);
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
          aria-pressed={reduceMotion}
          disabled={systemReduceMotion}
          title={systemReduceMotion ? '系统已开启减少动态' : undefined}
          onClick={() => {
            const next = !manualReduceMotion;
            setReduceMotion(next);
            vfxDispatcher.setReducedMotion(next);
          }}
        >
          {reduceMotion ? '已减少动态' : '减少动态'}
        </button>
        <a className="v3-proto-switcher__btn" href="?rules=flow" target="_blank" rel="noopener noreferrer" title="在新标签页查看规则">规则 ↗</a>
        {onBackToLobby && <button type="button" className="v3-proto-switcher__btn" onClick={onBackToLobby}>返回大厅</button>}
        {onDissolveRoom && <button type="button" className="v3-proto-switcher__btn" onClick={onDissolveRoom}>解散房间</button>}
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
          </>
        )}
        {!isTransportDriven && !isSoloMode && (
          <>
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
          </>
        )}
        {tableNotice?.kind === 'local' && (
          <span role="status" style={{ fontSize: 11, color: '#fde68a', padding: '0 4px' }}>
            {tableNotice.message}
          </span>
        )}
      </div>

      {/* 1. Top Ritual Bar (All 7 Real Seats) */}
      <header className="v3-top-bar" aria-label="顶部真实对局状态栏与七人席位">
        <div className="v3-top-left">
          <div className="v3-round-pennant">
            <span className="v3-round-pennant__label">R{vm.round}</span>
            <span key={vm.phase} className="v3-round-pennant__phase">{vm.phase.slice(0, 4)}</span>
          </div>
          <PublicRulerSealGuide players={fixture.players} />
          {vm.situation && !isHiddenSecretCard(vm.situation.card) && (() => {
            const sitCand = primaryTargetWindow?.candidates?.find(
              c => (c.id === 'situation:current' || c.groupKey === 'situation') && legalDecisionTargetSet.has(c.id),
            );
            const isSitSelectable = Boolean(primaryTargetWindow && sitCand);
            const isSitSelected = Boolean(isSitSelectable && selectedTargetsByWindow[primaryTargetWindow!.id]?.includes(sitCand!.id));
            const isSitActive = isSitSelected || Boolean(isSitSelectable && activeTargetGroupKey === 'situation');
            return (
              <button
                type="button"
                className={[
                  'v3-situation-card-btn',
                  isSitSelectable ? 'is-target-group-selectable' : '',
                  isSitActive ? 'is-target-group-active' : '',
                ].filter(Boolean).join(' ')}
                data-choice={isSitSelected ? 'selected' : isSitSelectable ? 'legal' : undefined}
                aria-pressed={isSitSelectable ? isSitSelected : undefined}
                aria-label={isSitSelectable
                  ? `${isSitSelected ? '取消选择' : '选择'}当前局势：${vm.situation.card.name}`
                  : `查看当前局势：${vm.situation.card.name}`}
                title={isSitSelectable
                  ? `点击${isSitSelected ? '取消选择' : '选择'}当前局势：${vm.situation.card.name}`
                  : `${vm.situation.card.name}（+${vm.situation.manaRecovery} 魔力）`}
                onClick={() => {
                  if (isSitSelectable && primaryTargetWindow && sitCand) {
                    toggleDecisionCandidate(primaryTargetWindow.id, sitCand.id, primaryTargetWindow.max ?? 1);
                    return;
                  }
                  setInspectedCard(vm.situation!.card);
                }}
              >
                {vm.situation.card.imageUrl && (
                  <FdImage
                    src={vm.situation.card.imageUrl}
                    alt={vm.situation.card.name}
                    className="v3-situation-card-btn__art"
                  />
                )}
                <div className="v3-situation-card-btn__scrim" />
                <span className="v3-situation-card-btn__title">{vm.situation.card.name}</span>
                <span className="v3-situation-card-btn__tag">+{vm.situation.manaRecovery} 魔力</span>
                {vm.situation.card.colorTokenAttribute && (
                  <span
                    className="v3-color-token-badge"
                    data-attribute={vm.situation.card.colorTokenAttribute}
                    title={`【颜色】标记：${vm.situation.card.colorTokenAttribute}`}
                  >
                    颜色·{vm.situation.card.colorTokenAttribute}
                  </span>
                )}
              </button>
            );
          })()}
          {projection.match?.view.lastKadocExpansion && <section aria-label="俄罗斯扩张公开展示" style={{display:'flex',alignItems:'center',gap:4}}>
            <small>俄罗斯扩张</small>
            {projection.match.view.lastKadocExpansion.eventIds.map((id,index)=><FdImage key={id+':'+index} src={resolveCardImageUrl({definitionId:id,cardType:'event'})} alt={id} style={{width:40,objectFit:'contain'}}/>)}
          </section>}
          <V3EventDiscard
            cardIds={projection.match?.zones?.find(z => z.id === 'event_discard')?.cardIds ?? []}
            cardsById={vm.cardsById}
            onInspect={setInspectedCard}
          />
        </div>

        <div className="v3-opponent-strip is-seven-seats" role="list" aria-label="七人御主席位">
          {vm.seats.map((seatVm) => {
            const p = seatVm.player;
            const seatChoice = primaryTargetWindow?.candidates?.findIndex(c => c.kind === 'player' && c.id === p.id) ?? -1;
            const candidateMaster = p.publicMasterCardId ? vm.cardsById.get(p.publicMasterCardId) : undefined;
            const publicMaster = candidateMaster?.cardRole === 'public_state' &&
              candidateMaster.cardType === '御主主卡' && candidateMaster.visibility === '公开' &&
              !isHiddenSecretCard(candidateMaster) ? candidateMaster : undefined;
            const power = seatVm.totalPower.kind === 'known' ? seatVm.totalPower.value : null;
            const bd = breakdownsByPlayer[p.id];
            const zone1Residuals = !p.isSelf
              ? (partitionedResiduals.zone1ByPlayerId.get(p.id) ?? [])
              : [];
            const seatGroupKey = `player:${p.id}`;
            const hasSeatTargetGroup = Boolean(primaryTargetWindow && targetGroupKeys.has(seatGroupKey));
            const isSeatTargetGroupActive = hasSeatTargetGroup && activeTargetGroupKey === seatGroupKey;
            return (
              <div
                key={p.id}
                role="listitem"
                data-vfx-anchor={`player:${p.id}`}
                data-intel-trigger={p.id}
                data-target-group-key={hasSeatTargetGroup ? seatGroupKey : undefined}
                title={hasSeatTargetGroup
                  ? `点击筛选 ${p.isSelf ? '你' : p.masterName} 的可选目标`
                  : `点击查看 ${p.isSelf ? '你' : p.masterName} 的公开情报与技能区明置牌`}
                onClick={(event) => {
                  const target = event.target as HTMLElement | null;
                  if (target?.closest('button, a, input, select, textarea, [role="dialog"]')) return;
                  if (hasSeatTargetGroup) {
                    setActiveTargetGroupKey(prev => (prev === seatGroupKey ? null : seatGroupKey));
                    return;
                  }
                  setIntelSeatPlayerId(p.id);
                }}
                className={[
                  'v3-opp-capsule',
                  p.isSelf ? 'is-self-seat' : '',
                  shownPriority===p.id && !p.eliminated ? 'is-priority' : '',
                  p.effectDefeated ? 'is-defeated' : '',
                  p.eliminated ? 'is-eliminated' : '',
                  traceHighlight?.playerId === p.id ? 'is-f06a-trace-highlight' : '',
                  hasSeatTargetGroup ? 'is-target-group-selectable' : '',
                  isSeatTargetGroupActive ? 'is-target-group-active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="v3-opp-capsule__avatar-wrap">
                  {p.masterImageUrl && (publicMaster ?
                    <button type="button" className="v3-opp-capsule__avatar-inspect" tabIndex={phoneTable ? 0 : -1}
                      aria-label={!phoneTable ? `查看御主头像：${p.masterName}` : hasSeatTargetGroup
                        ? `筛选第${p.seat}席${p.masterName}的可选目标`
                        : `查看第${p.seat}席${p.masterName}的公开信息`}
                      aria-pressed={phoneTable && hasSeatTargetGroup ? isSeatTargetGroupActive : undefined}
                      onClick={() => {
                        if (!phoneTable) setInspectedCard(publicMaster);
                        else if (hasSeatTargetGroup) setActiveTargetGroupKey(prev => prev === seatGroupKey ? null : seatGroupKey);
                        else setIntelSeatPlayerId(p.id);
                      }}>
                      <FdImage src={p.masterImageUrl} alt="" className="v3-opp-capsule__avatar" />
                    </button> :
                    <FdImage src={p.masterImageUrl} alt={p.masterName} className="v3-opp-capsule__avatar" />
                  )}
                  <span className="v3-opp-capsule__seat">{p.seat}</span>
                  {seatChoice >= 0 && primaryTargetWindow && legalDecisionTargetSet.has(p.id) && (
                    <button type="button" className="table-choice-number is-seat"
                      aria-label={`选择席位 ${p.seat}，选项 ${seatChoice + 1}`}
                      aria-pressed={selectedTargetsByWindow[primaryTargetWindow.id]?.includes(p.id) ?? false}
                      disabled={isSubmitting}
                      onClick={() => toggleDecisionCandidate(primaryTargetWindow.id, p.id, primaryTargetWindow.max)}>
                      {seatChoice + 1}
                    </button>
                  )}
                </div>
                <div className="v3-opp-capsule__stats">
                  <div className="v3-opp-capsule__row-top">
                    {publicMaster ? <button type="button" className="v3-opp-capsule__name is-inspectable"
                      aria-label={`查看 ${p.masterName} 的公开御主资料`} title={`查看御主 · ${p.masterName}`}
                      onClick={() => setInspectedCard(publicMaster)}>
                      {p.isSelf ? '你 · ' : ''}{p.masterName}
                    </button> : <span className="v3-opp-capsule__name" title={p.masterName}>{p.isSelf ? '你 · ' : ''}{p.masterName}</span>}
                    {power !== null && (
                      <TablePower
                        key={`${projection.match?.matchId ?? 'm'}-seat-${p.id}`}
                        value={power}
                        modifier={bd?.totalModifier}
                        detail={bd ? formatSixCategoryPowerBreakdown(bd).detailLines.join(' · ') : undefined}
                      />
                    )}
                  </div>
                  <div className="v3-opp-capsule__mana-row">
                    <span
                      className="v3-opp-capsule__vp-inline"
                      title={p.pseudoVp && p.pseudoVp > 0 ? pseudoVpHint : '战果'}
                    >
                      <span className="sq-score-label">战果 </span>
                      {phoneTable || p.pseudoVp ? <VpCrestSvg/> : null}
                      <V3PresentedResourceNumber value={p.vp} cue={presentedResourceCues(playedEffects,p.id).VP} />
                      <PseudoVp value={p.pseudoVp}/>
                    </span>
                    <span className="v3-opp-capsule__mana-num" title="魔力">✦ {hasPublicUnlimitedMana(p.tokens) ? <PublicUnlimitedMana /> : <V3PresentedResourceNumber value={p.mana} cue={presentedResourceCues(playedEffects,p.id).MANA} />}</span>
                  </div>
                  <div className="v3-opp-capsule__seals" title={`令咒 ${p.commandSpells}`}>
                    {Array.from({ length: 3 }, (_, idx) => (
                      <CommandSealCrest key={idx} index={idx} active={idx < p.commandSpells} size={12} />
                    ))}
                    {p.eliminated ? (
                      <span className="v3-opp-capsule__elim-pill" title="已从圣杯战争淘汰">
                        已淘汰
                      </span>
                    ) : (
                      <>
                        {p.effectDefeated && (
                          <span className="v3-opp-capsule__defeat-pill" title="效果导致本回合败北">
                            败北
                          </span>
                        )}
                        {soloCue?.confirmed === p.id
                          ? <span className="v3-opp-capsule__self-pill">已出牌</span>
                          : shownPriority===p.id && !p.effectDefeated && <span className="v3-opp-capsule__self-pill">行动中</span>}
                      </>
                    )}
                  </div>
                  <div
                    className="v3-opp-capsule__pile-slot"
                    data-seat-pile-slot={p.id}
                    title={`手牌 ${p.handCount ?? (p.isSelf ? handIds.length : '—')} · 牌库 ${p.deckCount ?? (p.isSelf ? (fixture.self.deck?.remaining ?? '—') : '—')}`}
                  >
                    手牌 {p.handCount ?? (p.isSelf ? handIds.length : '—')} · 牌库 {p.deckCount ?? (p.isSelf ? (fixture.self.deck?.remaining ?? '—') : '—')}
                  </div>
                  <div className="v3-f05b-seat-extras">
                    <V3SeatPublicTokenStrip
                      rawTokens={p.tokens}
                      playerLabel={p.masterName}
                      ownerPlayerId={p.id}
                      maxVisible={2}
                    />
                    <V3Zone1OpponentResiduals
                      cards={zone1Residuals}
                      playerLabel={p.masterName}
                      onInspect={(rc) => setInspectedCard(rc)}
                      maxVisible={2}
                    />
                  </div>
                </div>
                {(() => {
                  const seenIds = new Set<string>();
                  const uniqueIntelCards: InspectableCard[] = [];
                  for (const id of p.publicRevealedCardIds ?? []) {
                    if (seenIds.has(id)) continue;
                    const card = vm.cardsById.get(id);
                    if (card) {
                      seenIds.add(id);
                      uniqueIntelCards.push(card);
                    }
                  }
                  for (const ex of fixture.exposedIntelByPlayer?.[p.id] ?? []) {
                    if (seenIds.has(ex.instanceId)) continue;
                    const card = vm.cardsById.get(ex.instanceId);
                    if (card) {
                      seenIds.add(ex.instanceId);
                      uniqueIntelCards.push(card);
                    }
                  }
                  const intelCount = uniqueIntelCards.length;
                  const isSweeping = Boolean(sweepingIntelSeats[p.id]);
                  const showPreview = hoveredIntelSeatId === p.id && intelCount > 0;
                  return (
                    <div
                      className="v3-opp-capsule__tarot-wrap"
                      onMouseEnter={() => setHoveredIntelSeatId(p.id)}
                      onMouseLeave={() => setHoveredIntelSeatId((curr) => (curr === p.id ? null : curr))}
                    >
                      <button
                        type="button"
                        className={`v3-opp-capsule__tarot ${p.servantRevealed ? 'is-revealed' : 'is-hidden'} ${isSweeping ? 'is-intel-sweep' : ''} ${hasSeatTargetGroup ? 'is-target-group-selectable' : ''} ${isSeatTargetGroupActive ? 'is-target-group-active' : ''}`}
                        onClick={() => {
                          if (hasSeatTargetGroup) {
                            setActiveTargetGroupKey(prev => (prev === seatGroupKey ? null : seatGroupKey));
                            return;
                          }
                          setIntelSeatPlayerId(p.id);
                        }}
                        onFocus={() => setHoveredIntelSeatId(p.id)}
                        onBlur={() => setHoveredIntelSeatId((curr) => (curr === p.id ? null : curr))}
                        aria-label={hasSeatTargetGroup
                          ? `筛选 ${p.isSelf ? '你' : p.masterName} 的候选目标`
                          : `查看 ${p.isSelf ? '你' : p.masterName} 的情报档案，公开情报 ${intelCount} 条`}
                        title={hasSeatTargetGroup
                          ? `筛选 ${p.isSelf ? '你' : p.masterName} 的候选目标`
                          : (p.servantDead
                              ? `从者已退场 · 情报 ${intelCount}`
                              : (p.servantRevealed
                                  ? `已真名解放：${p.servantName}${formatServantTraitsZh(p.servantClass, p.servantGender) ? `（${formatServantTraitsZh(p.servantClass, p.servantGender)}）` : ''} · 情报 ${intelCount}`
                                  : `从者真名未公开 · 情报 ${intelCount}`))}
                      >
                        {p.servantRevealed && p.servantImageUrl ? (
                          <FdImage
                            src={p.servantImageUrl}
                            alt={p.servantName}
                            className="v3-opp-capsule__servant-art"
                          />
                        ) : (
                          <TarotCardBackSvg compact />
                        )}
                        {intelCount > 0 && (
                          <span className="v3-opp-capsule__tarot-badge" aria-label={`情报 ${intelCount}`}>
                            {intelCount}
                          </span>
                        )}
                      </button>
                      {showPreview && (
                        <div className="v3-tarot-hover-preview" role="tooltip">
                          <div className="v3-tarot-hover-preview__head">曾公开档案 · {intelCount} 条</div>
                          {uniqueIntelCards.slice(0, 3).map((ic) => (
                            <div key={ic.instanceId} className="v3-tarot-hover-preview__item">
                              {ic.name}
                            </div>
                          ))}
                          {intelCount > 3 && (
                            <div className="v3-tarot-hover-preview__more">另有 {intelCount - 3} 条 · 点击查看</div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </header>

      {/* 2. Center 4-Location Real Board (Deploy / Move Directly on Map!) */}
      <main className="v3-battlefield-stage" aria-label="真实对局中央战场">
        {projection.match && <div className="v3-stage-presentation">
          <JournalTicker key={visualScope} viewerPlayerId={isSpectator ? undefined : projection.viewer.playerId} match={projection.match} frame={presentationFrame}
            rows={f06aTraceableLogs} recentEffects={recentEffects} turn={turnHint || '当前对局进度'} players={playerLabelById} locations={locationLabelById}
            aiPlayers={projection.seats.filter(seat=>seat.controller==='ai').flatMap(seat=>seat.playerId?[seat.playerId]:[])}
            opening={freshDeal && initialScope.current===visualScope && !isSpectator && f06cResetNonce===0}
            speed={vfxSpeed} reduceMotion={reduceMotion} inline statusTarget={turnStatusTarget}
            onFinalPresentation={mode => setGrailStage(mode === 'play' ? 'waiting' : 'closed')}
            onPriorityPresented={id=>setPresentedPriority(prev=>prev?.scope===visualScope && prev.id===id ? prev : {scope:visualScope,id})}
            onPlay={(events,effects,beat)=>{
              vfxDispatcher.dispatchBatch(events, 1.3);
              setPlayedCues({scope:visualScope,effects});
              const notice=(slot:'vp'|'shield'|'defeat')=>effects.flatMap(e=>e.notice?.slot===slot?[e.notice.text]:[]).join(' · ') || null;
              setVpNoticeBanner(notice('vp'));
              setShieldNoticeBanner(notice('shield'));
              setDefeatNoticeBanner(notice('defeat'));
              const pulses=effects.flatMap(e=>e.pulse?[e.pulse]:[]);
              if(pulses.length)setF06cPulses(prev=>[...prev.slice(-16),...pulses]);
              for(const {reward} of effects){
                if(!reward||beat.flows?.length)continue;
                const place=Array.from(document.querySelectorAll<HTMLElement>('.v3-loc-card')).find(el=>el.dataset.locationId===reward.place);
                const target=Array.from(document.querySelectorAll<HTMLElement>('.v3-opp-capsule')).find(el=>el.dataset.vfxAnchor==='player:'+reward.id);
                const fx=place&&target?rewardFlight(place,target,reward.amount,1/vfxSpeed):undefined;
                if(!fx)continue;
                awardFlights.current.add(fx);
                fx.addEventListener('finish',()=>awardFlights.current.delete(fx),{once:true});
                fx.addEventListener('cancel',()=>awardFlights.current.delete(fx),{once:true});
              }
            }}
            onStop={()=>{
              vfxDispatcher.flushAll();
              setPlayedCues(undefined);
              setVpNoticeBanner(null); setShieldNoticeBanner(null); setDefeatNoticeBanner(null);
              setF06cPulses([]);
              for(const fx of awardFlights.current)fx.cancel();
              awardFlights.current.clear();
            }}/>
        </div>}
        <div className="v3-stage-status">
          <div>
            {situation && <SituationEffectBar card={situation.card} effects={situation.effects} onInspect={setInspectedCard} />}
          </div>
          {broadcast && (
            <div className="v3-stage-top-overlay" data-stage-top-overlay="true">
              {broadcast}
            </div>
          )}
          <div className="v3-stage-messages">
            {!dockDecision && decisionView}
            <V3GlobalResidualStrip
              cards={partitionedResiduals.globalResiduals}
              availableActions={owners.residual}
              registerTacticControl={registerTacticControl}
              onInspect={(rc) => setInspectedCard(rc)}
              onExecuteAction={(action) => dispatchCommand(action)}
            />
            <TableOutcomes viewerPlayerId={viewer} outcomes={outcomes} cards={vm.cardsById} players={playerLabelById} locations={locationLabelById} />
            {!dockDecision && chainView}
          </div>
        </div>
        <TableEffectCues viewerPlayerId={viewer} key={'effect-cues:' + panelScope} outcomes={playedSources.filter(isTerminal)} cards={vm.cardsById} speed={reduceMotion ? 0 : vfxSpeed} />
        {(() => {
            const canonicalOrder = ['magic_workshop', 'miyama_town', 'shinto', 'recon'];
            const orderedLocations = [...vm.locations].sort((a, b) => {
              const ia = canonicalOrder.indexOf(a.location.id);
              const ib = canonicalOrder.indexOf(b.location.id);
              return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
            });
            const connectorCosts = [1, 2, 2];
            const sources = new Map<string,string>();
            const currentSituation = projection.match?.currentSituation;
            if (currentSituation) sources.set(currentSituation.id,currentSituation.name);
            for (const place of vm.locations) for (const event of place.events)
              if (!isHiddenSecretCard(event.card) && event.card.definitionId) sources.set(event.card.definitionId,event.card.name);
            const groundLocations = orderedLocations.filter((l) => l.location.id !== 'moon_holy_grail');
            const rows = orderedLocations.map((locVm, idx) => {
            const loc = locVm.location;
            const board = projection.match?.view.boardLocations?.[loc.id as keyof BoardPlaces];
            const canSeeQuote = !isSpectator && !!viewer && viewer===projection.viewer.playerId;
            const locActions = isSpectator ? [] : locationActionsForId(loc.id);
            const groundIdx = groundLocations.findIndex((l) => l.location.id === loc.id);
            const next =
              groundIdx >= 0 && groundIdx < groundLocations.length - 1
                ? groundLocations[groundIdx + 1]?.location
                : undefined;
            const deployQuote = board?.deploy?.options.length===1 ? board.deploy.options[0] : undefined;
            const routeDestination = next && (loc.occupants.includes(selfPlayer.id) ? next : next.occupants.includes(selfPlayer.id) ? loc : undefined);
            const route = routeDestination && locationActionsForId(routeDestination.id).find(a=>a.backendCommand?.type==='normal_move')?.backendCommand;
            const baseFee = loc.moveCostToNext ?? connectorCosts[idx] ?? 1;
            const fee = route?.type==='normal_move' ? route.manaCost : undefined;
            const blocked = routeDestination && !route && owners.standard.some(a=>a.backendCommand?.type==='skip_normal_move'||a.backendCommand?.type==='normal_move');
            const offer = locActions[0]?.backendCommand;
            const movementOpen = owners.standard.some(a=>a.backendCommand?.type==='skip_normal_move'||a.backendCommand?.type==='normal_move');
            const quote = offer?.type==='normal_move' && offer.manaCost!==undefined
              ? '费用 '+offer.manaCost+' 魔力'
              : offer?.type==='deploy_player' && deployQuote ? describeDeployment(deployQuote,loc.id==='magic_workshop')
              : offer?.type==='deploy_player' && offer.entryManaCost ? '入场消耗 '+offer.entryManaCost+' 魔力'
              : !board&&movementOpen&&!loc.occupants.includes(selfPlayer.id)&&!offer?'当前不可常规移动至此':undefined;
            const residents = loc.occupants
              .map((pid) => fixture.players.find((p) => p.id === pid))
              .filter((p): p is NonNullable<typeof p> => Boolean(p));
            const lead = residents.length > 1 && residents.every(p => typeof p.totalPower === 'number')
              ? Math.max(...residents.map(p => p.totalPower!)) : undefined;
            const isRecon = loc.id === 'recon';
            const isBfSelected = selectedBattlefieldId === loc.id;
            const isBfTraced = traceHighlight?.locationId === loc.id;
            const settledSummary = settledSummaryByLocId.get(loc.id);
            const optionIndex =
              primaryTargetWindow?.candidates?.findIndex(
                (c) => isLocationCandidateFor(c, loc.id),
              ) ?? -1;
            const locationCandidateId =
              optionIndex >= 0 ? primaryTargetWindow?.candidates?.[optionIndex]?.id : undefined;
            const selectable = optionIndex >= 0 && Boolean(locationCandidateId);
            const selected = Boolean(
              primaryTargetWindow &&
              locationCandidateId &&
              selectedTargetsByWindow[primaryTargetWindow.id]?.includes(locationCandidateId),
            );
            const activateLocation = () => {
              if (selectable && primaryTargetWindow && locationCandidateId) {
                toggleDecisionCandidate(primaryTargetWindow.id, locationCandidateId, primaryTargetWindow.max);
                return;
              }
              setSelectedBattlefieldId(isBfSelected ? null : loc.id);
              if (!isBfSelected) {
                setRightCollapsed(false);
                if (mobileViewport.isMobileViewport) setMobileDrawerOpen(true);
              }
            };

            return (
              <React.Fragment key={loc.id}>
                <section
                  className={[
                    'v3-loc-card',
                    locActions.length > 0 ? 'is-legal-target' : '',
                    isRecon ? 'is-recon-safe' : '',
                    isBfSelected ? 'is-f06a-selected' : '',
                    isBfTraced ? 'is-f06a-trace-highlight' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  data-vfx-anchor={`location:${loc.id}`}
                  data-choice={selectable ? selected ? 'selected' : 'legal' : undefined}
                  data-location-id={loc.id}
                  data-board-closed={board?.closed||undefined}
                  data-f06a-selected={isBfSelected ? 'true' : 'false'}
                  aria-label={`真实地点 ${loc.name}`}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('button, a, input')) return;
                    activateLocation();
                  }}
                >
                  {loc.imageUrl && (
                    <FdImage src={loc.imageUrl} alt={loc.name} className="v3-loc-card__bg" />
                  )}
                  <div className="v3-loc-card__vignette" />
                  <div className="v3-loc-card__ornate-frame" aria-hidden="true" />

                  {locActions.length === 1 && (
                    <button
                      type="button"
                      className="v3-target-banner"
                      onClick={() => dispatchCommand(locActions[0]!)}
                    >
                      ✦ {locActions[0]!.label}{quote && <small style={{display:'block'}}>{quote}</small>}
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
                          ✦{' '}
                          {act.backendCommand?.type === 'deploy_player' &&
                          act.backendCommand.terrainBid !== undefined
                            ? (()=>{const bid=act.backendCommand.terrainBid;
                              const option=board?.deploy?.options.find(row=>row.terrainBid===bid);
                              return option?describeDeployment(option,false):`无间业火 · 消耗 ${bid} 战果`;})()
                            : act.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className={`v3-loc-card__header ${isRecon ? 'is-recon-left' : ''}`}>
                    <div className="v3-loc-card__title-block">
                      <span className="v3-loc-card__en">{loc.mapArea ?? loc.id}</span>
                      <h2 className="v3-loc-card__zh">
                        <button type="button" className="v3-loc-title-button" onClick={activateLocation}
                          aria-label={selectable ? `选择目标地点：${loc.name}` : `查看地点详情：${loc.name}`}
                          aria-pressed={selectable ? Boolean(selected) : isBfSelected}>
                          {selectable && <span className="table-choice-number" aria-hidden="true">{optionIndex + 1}</span>}
                          {loc.name}
                        </button>
                      </h2>
                    </div>
                    <div className="v3-loc-card__meta">
                      {settledSummary && (
                        <span className="v3-f06a-settled-badge" title="点击日志标签查看完整权威结算明细">
                          {settledSummary}
                        </span>
                      )}
                      {loc.contestVp !== undefined && (
                        <span className="v3-loc-badge is-vp">竞争 +{loc.contestVp} 战果</span>
                      )}
                      {loc.reconVp !== undefined && (
                        <span className="v3-loc-badge is-vp">侦查 +{loc.reconVp} 战果</span>
                      )}
                    </div>
                  </div>

                  {locVm.events.length > 0 && (
                    <div className={`v3-event-strip ${locVm.events.length >= 2 ? 'is-dual' : 'is-single'}`}>
                      {locVm.events.map((ev) => {
                        const peeked = isHiddenSecretCard(ev.card)
                          ? fixture.peekedHiddenEvents?.find((row) => row.key === ev.id)
                          : undefined;
                        const displayCard: InspectableCard = peeked
                          ? {
                              instanceId: ev.card.instanceId,
                              definitionId: peeked.definitionId,
                              name: peeked.name,
                              cardType: '事件牌',
                              cardRole: 'public_state',
                              ownerLabel: '牌桌（鉴识眼）',
                              visibility: '仅本人',
                              rulesSummaryZh: `${peeked.rulesText ?? '此版本未提供事件说明。'}\n\n【暗置事件 · 仅你可见】`,
                              ...(peeked.imageUrl ? { imageUrl: peeked.imageUrl } : {}),
                            }
                          : ev.card;
                        const hiddenBanner = !peeked && isHiddenSecretCard(ev.card);
                        const displayName = peeked ? `${peeked.name}（暗置·仅你可见）` : hiddenBanner ? '暗置事件' : ev.card.name;
                        const displayVp = peeked
                          ? (peeked.poolVp === undefined ? '暗置事件' : `事件奖池 +${peeked.poolVp} 战果`)
                          : (!hiddenBanner ? ev.label : undefined);
                        const evCand = !isHiddenSecretCard(ev.card) && primaryTargetWindow?.candidates
                          ? (primaryTargetWindow.candidates.find(c =>
                              legalDecisionTargetSet.has(c.id) &&
                              (c.id === ev.id || c.id === ev.card.instanceId)) ??
                            primaryTargetWindow.candidates.find(c =>
                              legalDecisionTargetSet.has(c.id) &&
                              c.id.startsWith('event_placement:') &&
                              c.id.endsWith(':' + ev.card.definitionId) &&
                              c.label.includes(loc.name)))
                          : undefined;
                        const isEvSelectable = Boolean(primaryTargetWindow && evCand);
                        const isEvSelected = Boolean(isEvSelectable && selectedTargetsByWindow[primaryTargetWindow!.id]?.includes(evCand!.id));
                        const isEvActive = isEvSelected || Boolean(isEvSelectable && activeTargetGroupKey === 'events');
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            className={[
                              'v3-event-banner',
                              isEvSelectable ? 'is-target-group-selectable' : '',
                              isEvActive ? 'is-target-group-active' : '',
                            ].filter(Boolean).join(' ')}
                            data-choice={isEvSelected ? 'selected' : isEvSelectable ? 'legal' : undefined}
                            aria-pressed={isEvSelectable ? isEvSelected : undefined}
                            aria-label={isEvSelectable
                              ? `${isEvSelected ? '取消选择' : '选择'}公开事件：${displayName}`
                              : `查看事件：${displayName}`}
                            onClick={() => {
                              if (isEvSelectable && primaryTargetWindow && evCand) {
                                toggleDecisionCandidate(primaryTargetWindow.id, evCand.id, primaryTargetWindow.max ?? 1);
                                return;
                              }
                              setInspectedCard(displayCard);
                            }}
                          >
                            <div className="v3-event-banner__thumb">
                              {hiddenBanner ? <TarotCardBackSvg compact /> :
                                displayCard.imageUrl && <FdImage src={displayCard.imageUrl} alt={displayCard.name} />}
                            </div>
                            <div className="v3-event-banner__info">
                              <span className="v3-event-banner__name">{displayName}</span>
                              <span className="v3-event-banner__vp">{phoneTable ? displayVp?.replace(/^事件奖池 /, '') : displayVp}</span>
                              {!hiddenBanner && ev.card.colorTokenAttribute && (
                                <span
                                  className="v3-color-token-badge"
                                  data-attribute={ev.card.colorTokenAttribute}
                                  title={`【颜色】标记：${ev.card.colorTokenAttribute}`}
                                >
                                  颜色·{ev.card.colorTokenAttribute}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <BoardSlots key={panelScope+loc.id} id={loc.id} name={loc.name} residents={
                    (board?.terrain?.some(row=>row.phantom) ? fixture.players.filter(p=>residents.includes(p)||board.terrain?.some(row=>row.phantom&&row.occupantId===p.id)) : residents)
                  } terrain={projection.match?.view.terrainSlots?.[loc.id]} {...(board?{board}:{})}
                    {...(canSeeQuote&&board?.deploy?{deployments:board.deploy}:{})}
                    {...(canSeeQuote&&board?.move?{move:board.move}:{})}
                    {...(loc.contestVp===undefined?{}:{contestVp:loc.contestVp})}
                    {...(loc.reconVp===undefined?{}:{reconVp:loc.reconVp})}
                    deploy={offer?.type==='deploy_player'} {...(quote?{quote}:{})} sourceNames={sources}/>
                  {projection.match?.view.extraPlayerPresences?.filter(p => p.locationId === loc.id).map(p => {
                    const owner = playersById.get(p.playerId);
                    const power = board?.phantomPowerByPlayerId?.[p.playerId];
                    return <span className="v3-alice-phantom-badge" key={p.playerId}
                      aria-label={[(owner ? 'P' + owner.seat + ' ' : '') + '幻影爱丽丝', power === undefined ? undefined : '合计威力 ' + power].filter(Boolean).join(' · ')}>
                      {owner ? 'P' + owner.seat + ' ' : ''}{'\u5e7b\u5f71\u7231\u4e3d\u4e1d'}
                      {power !== undefined && <strong> · 合计威力 {power}</strong>}
                    </span>;
                  })}

                  {/* Placed Location Skill / Field Cards + Zone 3 Location Residuals */}
                  {(() => {
                    const fieldCards = fixture.cards.filter((c) => {
                      if (c.zone !== 'field' || c.boardLocationId !== loc.id) return false;
                      const ownerId = projection.match?.view.cards.find(card => card.instanceId === c.instanceId)?.ownerPlayerId;
                      const owner = ownerId === undefined ? undefined : playersById.get(ownerId);
                      return !owner?.eliminated;
                    });
                    const zone3Residuals = (partitionedResiduals.zone3ByLocationId.get(loc.id) ?? []).filter((rc) => {
                      const ownerId = rc.residual?.controllerPlayerId ?? (rc.ownerLabel === '你' ? selfPlayer.id : rc.ownerLabel);
                      return !playersById.get(ownerId)?.eliminated;
                    });
                    if (fieldCards.length === 0 && zone3Residuals.length === 0) return null;
                    return (
                      <>
                        {fieldCards.length > 0 && (
                          <div className="v3-location-field-strip" aria-label={`${loc.name} 驻场地点技能`}>
                            {fieldCards.map((fc) => {
                              const isFaceDown = isHiddenSecretCard(fc) || fc.name === '暗置卡';
                              const fieldAction = [...owners.phase, ...owners.residual].find(
                                (a) => a.sourceCardInstanceId === fc.instanceId &&
                                  a.backendCommand?.type === 'activate_ability' &&
                                  !a.backendCommand.variableCosts?.length,
                              );
                              return (
                                <div key={fc.instanceId} className="v3-location-field-chip">
                                  <button
                                    type="button"
                                    className="v3-location-field-chip__inspect"
                                    onClick={() => setInspectedCard(fc)}
                                    title={`${fc.ownerLabel} · ${fc.name}（常驻生效 · 点击检视）`}
                                  >
                                    {!isFaceDown && fc.imageUrl ? (
                                      <FdImage src={fc.imageUrl} alt={fc.name} className="v3-location-field-chip__art" />
                                    ) : (
                                      <span className="v3-location-field-chip__back">◈</span>
                                    )}
                                    <span className="v3-location-field-chip__name">{fc.name}{!isFaceDown && fc.printedAttributes && (' · ' + (fc.keywords?.join('/') || '无属性'))}</span>
                                  </button>
                                  {fieldAction && (
                                    <button
                                      type="button"
                                      className="v3-location-field-chip__exec"
                                      onClick={() => dispatchCommand(fieldAction)}
                                      title={fieldAction.label}
                                      aria-label={`发动 ${fc.name}`}
                                    >
                                      ✦
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <V3Zone3LocationResiduals
                          locationId={loc.id}
                          locationName={loc.name}
                          cards={zone3Residuals}
                          availableActions={[...owners.residual, ...owners.phase]}
                          registerTacticControl={registerTacticControl}
                          onInspect={(rc) => setInspectedCard(rc)}
                          onExecuteAction={(action) => dispatchCommand(action)}
                          maxVisible={2}
                        />
                      </>
                    );
                  })()}

                  <div data-density={residents.length <= 2 ? 'open' : residents.length <= 4 && !residents.some(p => (p.attackAreaCardIds?.length ?? 0) > 6) ? 'normal' : 'dense'} className={`v3-residents-stage ${isRecon ? 'is-recon-left-stage' : ''}`}>
                    {residents.length === 0 ? (
                      <div className="v3-loc-empty">{isRecon ? '0/1 空置' : '暂无御主驻留'}</div>
                    ) : (
                      residents.map((p) => {
                        const attackCardIds = p.attackAreaCardIds ?? [];
                        const count = attackCardIds.length;
                        const columns = count > 6 ? Math.ceil(count / 2) : count;
                        return (
                          <div key={p.id}
                            data-seat={p.seat}
                            data-many={count > 6}
                            data-lead={lead !== undefined && p.totalPower === lead && !settledSummary}
                            data-priority={shownPriority === p.id}
                            data-seat-link={p.id}
                            onMouseEnter={e=>linkSeat(e.currentTarget,p.id,true)}
                            onMouseLeave={e=>linkSeat(e.currentTarget,p.id,false)}
                            className={`v3-medallion-unit ${p.isSelf ? 'is-self' : ''}`}>
                            <div className="v3-medallion-core">
                            <button
                              type="button"
                              className="v3-medallion-core-btn v3-medallion-ring"
                              aria-label={`查看${p.isSelf ? '你' : p.masterName}的战场出牌（${count} 张）`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setIntelSeatPlayerId(p.id);
                              }}
                            >

                                {p.masterImageUrl && (
                                  <FdImage src={p.masterImageUrl} alt={p.masterName} className="v3-medallion-avatar" />
                                )}
                              </button>
                              <div className="v3-medallion-readout">
                                <button type="button" onClick={()=>setIntelSeatPlayerId(p.id)} className="v3-medallion-name" title={p.masterName}>{p.isSelf ? '你' : p.masterName}</button>
                                {p.totalPower !== undefined && (
                                  <TablePower key={projection.match?.matchId} value={p.totalPower}
                                    modifier={breakdownsByPlayer[p.id]?.totalModifier}
                                    detail={breakdownsByPlayer[p.id] ? formatSixCategoryPowerBreakdown(breakdownsByPlayer[p.id]!, {
                                      terrainExcluded: Boolean(board?.terrain?.some(slot => slot.occupantId === p.id && slot.contribution === 0)),
                                      effectivePowerOverride: p.totalPower,
                                    }).detailLines.join(' · ') : undefined} />
                                )}
                              </div>
                              {p.totalPower === undefined && count > 0 && <span className="v3-power-unknown" title="等待威力结算">威 —</span>}
                              {count > 0 && <button type="button" className="v3-public-cards__more" onClick={e=>{e.stopPropagation();setIntelSeatPlayerId(p.id)}}>{count} 张</button>}
                            </div>
                            {count > 0 && (
                              <div
                                className="v3-public-cards"
                                data-spread={count <= 3}
                                style={{ width: `calc(${columns - 1} * var(--attack-step) + var(--attack-width))` }}
                                data-attack-route-zone={p.id}
                                aria-label={`${p.isSelf ? '你' : p.masterName} 本轮战场出牌`}
                              >
                                {attackCardIds.map((cid) => {
                                  const card = vm.cardsById.get(cid);
                                  const isResponseSource = responseSourceCardId === cid;
                                  const cardBadge = settlementBadge?.cardId === cid ? settlementBadge : null;
                                  return (
                                    <V3FlippableAttackCard
                                      key={cid}
                                      cardId={cid}
                                      card={card}
                                      isResponseSource={isResponseSource}
                                      choiceIndex={primaryTargetWindow?.candidates?.findIndex(c => c.kind === 'card' && c.id === cid)}
                                      choiceSelected={primaryTargetWindow && selectedTargetsByWindow[primaryTargetWindow.id]?.includes(cid)}
                                      justRevealed={revealingCardIds.has(cid)}
                                      motion={vfxSpeedScale > 0}
                                      settlementLabel={cardBadge?.label}
                                      onInspect={(inspected) => setInspectedCard(inspected)}
                                      onToggleTarget={
                                        primaryTargetWindow && legalDecisionTargetSet.has(cid)
                                          ? (id) => toggleDecisionCandidate(primaryTargetWindow.id, id, primaryTargetWindow.max ?? 1)
                                          : undefined
                                      }
                                    />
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
                {next && (
                  <div className="v3-move-connector" data-rate={blocked?'blocked':fee===undefined||fee===baseFee?'base':fee>baseFee?'higher':'lower'}
                    title={blocked?'当前无可用常规移动':fee===undefined?'基础魔力费用 '+baseFee:'本次费用 '+fee}>
                    <MovementCostDiamond cost={fee??baseFee} highlighted={fee!==undefined}/>
                  </div>
                )}
              </React.Fragment>
            );
          });
          const moon = orderedLocations.findIndex(l => l.location.id==='moon_holy_grail');
          return <>
            {moon>=0 && <div className="v3-live-moon-row">{rows[moon]}</div>}
            <div className={`v3-ground-row ${rightCollapsed?'':'has-open-log'}`}>{rows.filter((_,i)=>i!==moon)}</div>
          </>;
          })()}
      </main>

      {/* 3. Right Tabbed Overlay: PhaseAbilityPanel + Authoritative Log & PassiveEffectPresentation */}
      <aside ref={rightPanel} data-console-state={consoleState} className={`v3-right-log ${rightCollapsed ? 'is-collapsed' : ''}`} aria-label="阶段能力与行动日志右侧面板">
        {rightCollapsed ? (
          <button
            type="button"
            className="v3-right-log__expand-btn"
            onClick={() => {
              setRightTab('abilities');
              focusPanelControl('.v3-right-tab.is-active');
            }}
          >
            <span aria-hidden="true">◂</span>
            <span aria-live="polite">{abilityCount ? `操作 · ${abilityCount} 项可用` : '暂无可用能力'}</span>
          </button>
        ) : (
          <>
            <div className="v3-right-tabs" role="tablist" aria-label="牌桌侧栏"
              onKeyDown={tabKey}>
              <button
                type="button"
                role="tab"
                id={tabPanelId + '-abilities'} aria-controls={tabPanelId}
                tabIndex={rightTab === 'abilities' ? 0 : -1}
                aria-selected={rightTab === 'abilities'}
                aria-label="操作（阶段能力）"
                className={`v3-right-tab ${rightTab === 'abilities' ? 'is-active' : ''}`}
                onClick={() => setRightTab('abilities')}
              >
                操作{!isSpectator && abilityCount > 0 ? ` · ${abilityCount}` : ''}
              </button>
              <button
                type="button"
                role="tab"
                id={tabPanelId + '-log'} aria-controls={tabPanelId}
                tabIndex={rightTab === 'log' ? 0 : -1}
                aria-selected={rightTab === 'log'}
                className={`v3-right-tab ${rightTab === 'log' ? 'is-active' : ''}`}
                onClick={() => setRightTab('log')}
              >
                行动与被动日志 ({f06aTraceableLogs.length})
              </button>
              <button
                type="button"
                className="v3-right-log__toggle"
                disabled={!mobileViewport.isMobileViewport && executing}
                onClick={() => {
                  autoOpenedMobileDrawerRef.current = false;
                  setMobileDrawerOpen(false);
                  if (!executing) setRightCollapsed(true);
                  focusPanelControl('.v3-right-log__expand-btn');
                }}
                aria-label="收起右侧面板"
              >
                ▸
              </button>
            </div>

            <div className="v3-right-tab-body" role="tabpanel" id={tabPanelId} tabIndex={-1}
              aria-label={rightTab === 'abilities' ? '操作' : '行动与被动日志'}
              key={decisionFirst ? focusKey : rightTab}>
              {!decisionFirst && panelContext}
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
                          等待 <strong>P{blockingWindowInfo.seatNum}</strong> {blockingWindowInfo.kind}
                        </span>
                        {!isSpectator && (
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
                        )}
                      </div>
                    )}
                  {settlementBadge && settlementBadge.label !== '不可用' && (
                    <div
                      className={`v3-settlement-banner is-${settlementBadge.label === '已提交' ? 'ok' : settlementBadge.label === '已放弃' ? 'muted' : 'err'}`}
                      role="status"
                      aria-live="polite"
                    >
                      <strong>{settlementBadge.label}</strong>
                      {settlementBadge.reason ? <span> · {settlementBadge.reason}</span> : null}
                    </div>
                  )}
                  {projection.viewer.isHost && !isSpectator && (fixture.directives ?? []).filter((d) => d.status === 'pending').length > 0 && (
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
                    choiceResetKey={JSON.stringify([interactionScope,panelScope])}
                    viewerPlayerId={viewer}
                    executionFocus={executing}
                    isSubmitting={isSubmitting}
                    phaseLabel={vm.phase}
                    key={panelScope + interactionScope}
                    availableActions={owners.phase}
                    tactics={isSpectator ? [] : tactics}
                    onLocateTactic={locateTactic}
                    interactionWindows={owners.windows}
                    cardsById={vm.cardsById}
                    cardZoneLabelById={cardZoneLabelById}
                    pendingReveal={vm.pendingReveal}
                    swapBottom={vm.swapBottom}
                    backendRejection={rejection}
                    isSpectator={isSpectator}
                    responseSourceCardId={responseSourceCardId}
                    selectedTargetsByWindow={selectedTargetsByWindow}
                    activeTargetGroupKey={activeTargetGroupKey}
                    onSelectTargetGroup={setActiveTargetGroupKey}
                    onToggleCandidate={toggleDecisionCandidate}
                    onClearCandidates={clearDecisionCandidates}
                    cancelDecisionAction={owners.windows.length > 0 ? undoLastAction : undefined}
                    onDispatchAction={dispatchCommand}
                    onInspectCard={(card) => setInspectedCard(card)}
                  />
                  {decisionFirst && panelContext}
                </>
              ) : (
                <V3ActionLogTrace
                  key={JSON.stringify([visualScope, journalHistory?.generation])}
                  viewerPlayerId={isSpectator ? undefined : projection.viewer.playerId}
                  residualCards={fixture.cards}
                  impactPlayers={fixture.players.map(p=>({id:p.id,label:playerLabelById.get(p.id)!,tokens:p.tokens}))}
                  logs={f06aTraceableLogs}
                  passiveLogs={f06aPassiveLogs}
                  recentEffects={recentEffects}
                  battleRecords={f06aBattleRecords}
                  roundSummaries={f06aRoundSummaries}
                  freshLogIds={freshLogIds}
                  onInspectCard={setInspectedCard}
                  onTraceLocate={handleTraceLocate}
                />
              )}
            </div>
          </>
        )}
      </aside>

      {/* 4. Bottom Real Runtime PlayCommitWorkspace (F05-D Four-Column Architecture) */}
      <footer className="v3-bottom-dock" aria-label="底部真实对局双牌工作台">
        {(() => {
          const resolvedSkillCards = skillIds
            .map((cid) => vm.cardsById.get(cid))
            .filter((c): c is InspectableCard => c !== undefined);
          const physicalSkillCards = resolvedSkillCards.filter((c) => c.cardType !== '衍生说明');
          const resolvedMasterSkills = [
            ...(fixture.self.masterSkills ?? []),
            ...(fixture.self.ascensionSkills ?? []).filter(id => {
              const card = vm.cardsById.get(id);
              return card?.masterSkillKind === 'ascension' && card.zone === 'skill' && !isHiddenSecretCard(card);
            }),
          ].map(cid => vm.cardsById.get(cid)).filter((c): c is InspectableCard => c !== undefined);
          const hasPendingDecisionOrResponse = owners.windows.length > 0;
          const ordinaryStagedCount = Math.max(0, stagedCards.length - additionalCount);
          const endTurnDisabled =
            vm.endTurnDisabled ||
            !isInteractiveMatchPhase ||
            !viewer ||
            priority !== viewer ||
            Boolean(projection.match?.view.waitingLabel);
          const triggerEndTurnWithGuard = () => {
            const sealIds = new Set(fixture.self.commandSpells ?? []);
            const phaseAbilityLabels = [
              ...owners.phase,
              ...owners.skills,
              ...owners.residual,
              ...owners.special,
            ]
              .filter((act) => {
                const cmd = act.backendCommand;
                if (!cmd || cmd.type !== 'activate_ability') return false;
                if ('cardInstanceId' in cmd && sealIds.has(cmd.cardInstanceId)) return false;
                return true;
              })
              .map((act) => act.label);
            handleEndTurn(phaseAbilityLabels);
          };
          const mobileQuickPhaseAction =
            !hasPendingDecisionOrResponse && !isSpectator
              ? confirmStagedAction ?? skipMoveAction
              : undefined;
          const showMobileQuickEndTurn =
            !hasPendingDecisionOrResponse && !isSpectator && !mobileQuickPhaseAction && !endTurnDisabled;

          return (
            <>
              {phoneTable && !mobileDrawerOpen && !dockDecision && !stagedCards.length && (
                <button type="button" className="mt-handle" aria-expanded={!dockFolded}
                  onClick={() => setDockFolded(!dockFolded)}>
                  {dockFolded ? '⌃ 展开' : '⌄ 收起'}
                </button>
              )}
              {phoneTable && !mobileDrawerOpen && <MobileTableDock
                avatar={selfPlayer.masterImageUrl} name={selfPlayer.masterName}
                onProfile={() => setIntelSeatPlayerId(selfPlayer.id)}
                score={<>{selfPlayer.vp}<PseudoVp value={selfPlayer.pseudoVp}/></>}
                mana={hasPublicUnlimitedMana(selfPlayer.tokens) ? <PublicUnlimitedMana /> : <>魔力 {selfPlayer.mana}/{selfPlayer.manaCap ?? 12}</>}
                manaValue={selfPlayer.mana}
                manaCap={hasPublicUnlimitedMana(selfPlayer.tokens) ? undefined : selfPlayer.manaCap ?? 12}
                counters={phoneCounters}
                seals={selfPlayer.commandSpells}
                cards={stagedCards} entries={fixture.self.stagedAttackEntries} additional={additionalCount}
                inspect={setInspectedCard} dispatch={dispatchCommand}
                cancel={cancelStagedAction} undo={undoLastAction} confirm={confirmStagedAction}
                skip={skipMoveAction} pass={emptyRegularPlayAction}
                endTurn={triggerEndTurnWithGuard} endLabel={showMobileQuickEndTurn ? statusHint ?? vm.endDecisionLabel : undefined}
                busy={isSubmitting} pending={hasPendingDecisionOrResponse} spectator={isSpectator}
                decision={<>{chainView}{decisionView}</>}
              />}
              {mobileViewport.isMobileViewport && (
                <div
                  className="fd-mobile-dock-tabs"
                  role="tablist"
                  aria-label="移动端牌桌工作区切换"
                  data-testid="mobile-dock-tabs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileDockTab === 'hand' && !mobileDrawerOpen}
                    className={`fd-mobile-dock-tab ${mobileDockTab === 'hand' && !mobileDrawerOpen ? 'is-active' : ''}`}
                    data-testid="mobile-tab-hand"
                    onClick={() => {
                      setMobileDockTab('hand');
                      setDockFolded(false);
                      setMobileDrawerOpen(false);
                      if (!executing) setRightCollapsed(true);
                    }}
                  >
                    {phoneTable && <MobileDockIcon tab="hand" />}
                    手牌 ({handIds.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileDockTab === 'skills' && !mobileDrawerOpen}
                    className={`fd-mobile-dock-tab ${mobileDockTab === 'skills' && !mobileDrawerOpen ? 'is-active' : ''}`}
                    data-testid="mobile-tab-skills"
                    onClick={() => {
                      setMobileDockTab('skills');
                      setDockFolded(false);
                      setMobileDrawerOpen(false);
                      if (!executing) setRightCollapsed(true);
                    }}
                  >
                    {phoneTable && <MobileDockIcon tab="skills" art={isSpectator ? undefined : physicalSkillCards.find(card => !isHiddenSecretCard(card) && card.imageUrl)?.imageUrl} />}
                    技能 ({physicalSkillCards.length + resolvedMasterSkills.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileDockTab === 'master' && !mobileDrawerOpen}
                    className={`fd-mobile-dock-tab ${mobileDockTab === 'master' && !mobileDrawerOpen ? 'is-active' : ''}`}
                    data-testid="mobile-tab-master"
                    onClick={() => {
                      setMobileDockTab('master');
                      setDockFolded(false);
                      setMobileDrawerOpen(false);
                      if (!executing) setRightCollapsed(true);
                    }}
                  >
                    {phoneTable && <MobileDockIcon tab="master" />}
                    御主{!phoneTable && stagedCards.length > 0 ? ` · 暂存${stagedCards.length}` : ''}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileDrawerOpen}
                    className={`fd-mobile-dock-tab ${mobileDrawerOpen ? 'is-active' : ''}`}
                    data-testid="mobile-tab-log"
                    onClick={() => {
                      if (mobileDrawerOpen) {
                        autoOpenedMobileDrawerRef.current = false;
                        setMobileDrawerOpen(false);
                        if (!executing) setRightCollapsed(true);
                      } else {
                        if (owners.windows.length > 0) setRightTab('abilities');
                        setRightCollapsed(false);
                        setMobileDrawerOpen(true);
                      }
                    }}
                  >
                    {phoneTable && <MobileDockIcon tab="log" />}
                    操作/战报{owners.windows.length > 0 ? ` (${owners.windows.length})` : ''}
                  </button>
                  {!phoneTable && mobileQuickPhaseAction && (
                    <button
                      type="button"
                      className="fd-mobile-dock-tab is-quick-action"
                      data-testid="mobile-dock-quick-action"
                      disabled={isSubmitting}
                      onClick={() => dispatchCommand(mobileQuickPhaseAction)}
                    >
                      {mobileQuickPhaseAction.label}
                    </button>
                  )}
                  {!phoneTable && showMobileQuickEndTurn && (
                    <button
                      type="button"
                      className="fd-mobile-dock-tab is-quick-action"
                      data-testid="mobile-dock-quick-action"
                      disabled={isSubmitting}
                      onClick={triggerEndTurnWithGuard}
                    >
                      {statusHint ?? vm.endDecisionLabel}
                    </button>
                  )}
                </div>
              )}
              <div className="v3-f05d-bottom-shell" data-f05d-layout="four-column">
              <V3MasterCoreColumn
                masterName={selfPlayer.masterName}
                masterImageUrl={selfPlayer.masterImageUrl}
                mana={selfPlayer.mana}
                maxMana={selfPlayer.manaCap ?? 12}
                manaUnlimited={hasPublicUnlimitedMana(selfPlayer.tokens)}
                presentedResources={presentedResourceCues(playedEffects,selfPlayer.id)}
                commandSpells={selfPlayer.commandSpells}
                {...(contestSeals ? { contestSeals } : {})}
                vp={selfPlayer.vp}
                pseudoVp={selfPlayer.pseudoVp}
                discardCardIds={fixture.self.discard ?? []}
                opponentDiscard={<V3OpponentDiscard projection={projection} scope={panelScope} />}
                privateDeckBottom={!isSpectator && <V3PrivateDeckBottom projection={projection} scope={panelScope}
                  renderInspector={(card,close)=><V3CardInspector previewCard={card} cardsById={vm.cardsById} onClose={close}
                    playerLabelById={playerLabelById} locationLabelById={locationLabelById}/>} />}
                cardsById={vm.cardsById}
                deckRemaining={fixture.self.deck?.remaining}
                deckSize={fixture.self.deck?.size}
                masterSpecialDeck={fixture.self.masterSpecialDeck}
                ascensionSlot={!isSpectator && <TableAscensionSlot
                  cards={(fixture.self.ascensionSkills ?? []).flatMap(id => {
                    const card = vm.cardsById.get(id);
                    return card?.masterSkillKind === 'ascension' && !isHiddenSecretCard(card) ? [card] : [];
                  })}
                  actions={vm.availableActions} inspect={setInspectedCard} />}
                onOpenMasterModal={() => setMasterSkillsModalOpen(true)}
                sealTactics={tactics.filter(t => t.group === 'seal').length}
                masterTactics={tactics.filter(t => t.group === 'master').length}
                onOpenTacticGroup={showTacticGroup}
                onOpenDeckModal={() => setDeckModalOpen(true)}
                onOpenSpecialDeckModal={() => setSpecialDeckModalOpen(true)}
                onInspectCard={setInspectedCard}
              />

              {!phoneTable && <V3StagingActionColumn
                stagedCards={stagedCards}
                stagedEntries={fixture.self.stagedAttackEntries}
                ordinaryCount={ordinaryStagedCount}
                additionalCount={additionalCount}
                dropTargetState={
                  pickedCard?.isDragging && !modePopoverCardId
                    ? {
                        canFaceUp: pickedCard.canFaceUp,
                        canFaceDown: pickedCard.canFaceDown,
                        isAdditional: pickedCard.isAdditional,
                        hoveredMode: pickedCard.hoveredDropMode,
                      }
                    : null
                }
                onSlotDropClick={(mode) => {
                  if (!pickedCard) return;
                  const choices = resolveDropChoices(owners.standard, pickedCard.cardId, mode);
                  const chosen = choices.length === 1 ? choices[0] : undefined;
                  const fromRect = viewportRectToStageRect(pickedCard.originRect);
                  setPickedCard(null);
                  setModePopoverCardId(null);
                  if (chosen) dispatchCommand(chosen, { fromRect });
                }}
                onInspectCard={setInspectedCard}
                isSpectator={isSpectator}
                decisionTitle={vm.decisionTitle}
                hasPendingDecisionOrResponse={hasPendingDecisionOrResponse}
                pendingSelectedCount={
                  primaryTargetWindow
                    ? (selectedTargetsByWindow[primaryTargetWindow.id]?.length ?? 0)
                    : 0
                }
                onClearPendingSelection={
                  primaryTargetWindow
                    ? () => clearDecisionCandidates(primaryTargetWindow.id)
                    : undefined
                }
                skipMoveAction={skipMoveAction}
                emptyRegularPlayAction={emptyRegularPlayAction}
                cancelStagedAction={cancelStagedAction}
                undoLastAction={undoLastAction}
                confirmStagedAction={confirmStagedAction}
                endTurnDisabled={endTurnDisabled}
                endDecisionLabel={statusHint ?? vm.endDecisionLabel}
                onDispatch={dispatchCommand}
                onEndTurn={triggerEndTurnWithGuard}
                onFocusPhasePanel={openDecision}
              />}

              <div className="v3-f05d-col v3-f05d-central-col" data-f05d-col="central">
                <V3PlayerStatusRail
                  eventView={projection.match?.view} locationLabels={locationLabelById}
                  publicOnly={isSpectator || projection.viewer.playerId !== selfPlayer.id}
                  rawTokens={selfPlayer.tokens}
                  ownerPlayerId={selfPlayer.id}
                  maxVisible={6}
                />

                <div className="v3-f05d-central-lower">
                  <V3DynamicHandFan cardCount={handIds.length}>
                    {(metrics) =>
                      handIds.map((cid, index) => {
                        const card = vm.cardsById.get(cid);
                        if (!card) return null;
                        const { choices, faceUp, faceDown, hasDualMode } = resolveCardStageActions(
                          owners.standard,
                          cid,
                        );
                        const hidden = isHiddenSecretCard(card);
                        const safeName = hidden ? '暗置卡牌' : card.name;
                        const canStage = !isSpectator && Boolean(faceUp || faceDown);
                        const playRestrictions = viewer && !isHiddenSecretCard(card)
                          ? describeOrdinaryPlayRestrictions(cid, vm.playDiagnostics ?? [], choices)
                          : [];
                        const popoverOpen = !isSpectator && modePopoverCardId === cid;
                        const isPickedGhost = pickedCard?.cardId === cid;
                        const isLegalTarget = legalDecisionTargetSet.has(cid);
                        const optionIndex = primaryTargetWindow?.candidates?.findIndex(c => c.kind === 'card' && c.id === cid) ?? -1;
                        const isTargetSelected =
                          primaryTargetWindow !== undefined &&
                          (selectedTargetsByWindow[primaryTargetWindow.id] ?? []).includes(cid);
                        const hasError = cardFeedback?.cardId === cid;
                        const isSelfExposed =
                          (selfPlayer.publicRevealedCardIds ?? []).includes(cid) ||
                          (fixture.exposedIntelByPlayer?.[selfPlayer.id] ?? []).some(
                            (e) => e.instanceId === cid && e.scope === 'public',
                          ) ||
                          card.ownerKnownExposure === 'public_revealed';
                        return (
                          <div
                            key={cid}
                            ref={popoverOpen ? handMenuAnchor : undefined}
                            className={`v3-hand-card-wrap ${popoverOpen ? 'has-popover-open' : ''}`}
                            style={{
                              width: `${metrics.cardWidth}px`,
                              marginLeft: index === 0 ? '0px' : `${-metrics.overlapPx}px`,
                              zIndex: popoverOpen ? 60 : 5 + index,
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {hasError && (
                              <div className="v3-card-inline-reason">
                                {cardFeedback.message}
                              </div>
                            )}
                            {popoverOpen && !mobileViewport.isMobileViewport && (
                              <HandCardMenu anchor={handMenuAnchor} floating={metrics.isScrollDegraded}
                                close={closeHandMenu} dismiss={setModePopoverCardId} label={`操作 ${safeName}`}
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="v3-card-mode-popover__btn is-inspect"
                                  onClick={() => {
                                    closeHandMenu();
                                    setPickedCard(null);
                                    setInspectedCard(card);
                                  }}
                                >
                                  检视卡牌
                                </button>
                                {playRestrictions.map(reason => <small key={reason}>{reason}</small>)}
                                {choices.map(choice => (
                                  <button
                                    key={commandKey(choice)}
                                    type="button"
                                    role="menuitem"
                                    {...submitAttrs(choice, hidden)}
                                    className={'v3-card-mode-popover__btn ' + (isFaceDownAction(choice) ? 'is-face-down' : 'is-face-up')}
                                    onClick={() => {
                                      closeHandMenu();
                                      setPickedCard(null);
                                      dispatchCommand(choice);
                                    }}
                                  >
                                    {playChoiceLabel(choice)}
                                  </button>
                                ))}
                              </HandCardMenu>
                            )}
                            {popoverOpen && mobileViewport.isMobileViewport && (
                              <MobileOverlayPortal>
                                <div
                                  className="fd-mobile-hand-sheet-backdrop"
                                  data-testid="mobile-hand-action-sheet-backdrop"
                                  onClick={closeHandMenu}
                                >
                                  <div
                                    className="fd-mobile-hand-sheet"
                                    role="dialog"
                                    aria-modal="true"
                                    aria-label={`操作 ${safeName}`}
                                    data-testid="mobile-hand-action-sheet"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="fd-mobile-hand-sheet__head">
                                      <strong className="fd-mobile-hand-sheet__title">{safeName}</strong>
                                      {!hidden && (
                                        <span className="fd-mobile-hand-sheet__meta">
                                          {resolveAuthoritativeCardManaCost(card) !== undefined
                                            ? `费 ${resolveAuthoritativeCardManaCost(card)}`
                                            : ''}
                                          {card.currentPower !== undefined || card.power !== undefined
                                            ? ` · 威 ${card.currentPower ?? card.power}`
                                            : ''}
                                        </span>
                                      )}
                                    </div>
                                    {playRestrictions.length > 0 && (
                                      <div className="fd-mobile-hand-sheet__notes">
                                        {playRestrictions.map((reason) => (
                                          <small key={reason}>{reason}</small>
                                        ))}
                                      </div>
                                    )}
                                    <div className="fd-mobile-hand-sheet__actions">
                                      <button
                                        type="button"
                                        className="fd-mobile-hand-sheet__btn is-inspect"
                                        data-testid="mobile-hand-action-inspect"
                                        onClick={() => {
                                          closeHandMenu();
                                          setPickedCard(null);
                                          setInspectedCard(card);
                                        }}
                                      >
                                        检视卡牌
                                      </button>
                                      {choices.map((choice) => (
                                        <button
                                          key={commandKey(choice)}
                                          type="button"
                                          {...submitAttrs(choice, hidden)}
                                          data-testid="mobile-hand-action-play"
                                          className={
                                            'fd-mobile-hand-sheet__btn ' +
                                            (isFaceDownAction(choice) ? 'is-face-down' : 'is-face-up')
                                          }
                                          onClick={() => {
                                            closeHandMenu();
                                            setPickedCard(null);
                                            dispatchCommand(choice);
                                          }}
                                        >
                                          {phoneTable && choice.backendCommand?.type === 'stage_attack_card'
                                            ? playChoiceLabel(choice).replace('暂存', '加入攻击') : playChoiceLabel(choice)}
                                        </button>
                                      ))}
                                      <button
                                        type="button"
                                        className="fd-mobile-hand-sheet__btn is-cancel"
                                        data-testid="mobile-hand-action-cancel"
                                        onClick={closeHandMenu}
                                      >
                                        取消
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </MobileOverlayPortal>
                            )}
                            <button
                              type="button"
                              data-card-id={hidden ? undefined : cid}
                              title={playRestrictions.join('\n') || undefined}
                              aria-description={playRestrictions.join('；') || undefined}
                              className={[
                                'v3-hand-card fd-vfx-card-hover',
                                canStage || isLegalTarget ? '' : 'is-unplayable',
                                hasDualMode ? 'is-dual-mode' : '',
                                isPickedGhost ? 'is-picked-ghost' : '',
                                isLegalTarget ? 'is-legal-decision-target' : '',
                                isCardTokenTargetMode && isLegalTarget ? 'v3-card-token-target-candidate' : '',
                                isCardTokenTargetMode && !isLegalTarget ? 'v3-card-token-target-dimmed' : '',
                                isTargetSelected ? 'is-decision-target-selected' : '',
                                isSelfExposed ? 'is-exposed-self-card' : '',
                                hasError ? 'is-error-shake' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                              onPointerDown={(e) => {
                                handLongPress.handlePointerDown(e, card);
                                beginCardPointerDown(e, card, Boolean(faceUp), Boolean(faceDown));
                              }}
                              onPointerMove={handLongPress.handlePointerMove}
                              onPointerUp={handLongPress.handlePointerUp}
                              onPointerCancel={handLongPress.handlePointerCancel}
                              {...submitAttrs(!mobileViewport.isMobileViewport && !isLegalTarget && !pickedCard && choices.length === 1 ? choices[0] : undefined, hidden)}
                              onClick={() => handleCardSingleClick(card)}
                              onDoubleClick={() => handleCardDoubleClick(card)}
                              aria-label={`真实手牌 ${safeName}${isSelfExposed ? '（已曝光）' : ''}`}
                              aria-haspopup={!isSpectator && !isLegalTarget && (choices.length > 1 || !canStage) ? 'menu' : undefined}
                              aria-expanded={!isSpectator && !isLegalTarget && (choices.length > 1 || !canStage) ? popoverOpen : undefined}
                              aria-pressed={isLegalTarget ? isTargetSelected : undefined}
                            >
                              {!hidden && card.imageUrl && (
                                <FdImage src={card.imageUrl} alt={safeName} className="v3-hand-card__art" />
                              )}
                                <div className="v3-hand-card__scrim" />
                                {isLegalTarget && optionIndex >= 0 && (
                                  <span className="table-choice-number is-hand" aria-hidden="true">{optionIndex + 1}</span>
                                )}
                              {!hidden && <div className="v3-hand-card__top">
                                {resolveAuthoritativeCardManaCost(card) !== undefined && (
                                  <span className="v3-card-pip is-cost">费 {resolveAuthoritativeCardManaCost(card)}</span>
                                )}
                                <V3CardPower card={card} />
                                {hasDualMode && <span className="v3-card-pip is-dual">明/暗</span>}
                                {card.requiredAdditionalPlay && <span className="v3-card-pip is-additional">＋追加</span>}
                                {isSelfExposed && (
                                  <span className="v3-exposed-badge" title="全场已公开">已曝光</span>
                                )}
                                {!isSelfExposed && card.ownerKnownExposure === 'rule_authorized_peek_notice' && (
                                  <span className="v3-card-pip is-peeked" title="规则授权提示：曾被窥视">曾窥视</span>
                                )}
                              </div>}
                              {!hidden && <V3CardTokenCornerBadge card={card} isOwnerOrSelf={!isSpectator} />}
                              <div className="v3-hand-card__bottom">
                                <span className="v3-hand-card__name">{safeName}</span>
                              </div>
                            </button>
                          </div>
                        );
                      })
                    }
                  </V3DynamicHandFan>

                  <V3Zone2CollapsiblePanel
                    cards={partitionedResiduals.zone2Self}
                    availableActions={owners.residual}
                    registerTacticControl={registerTacticControl}
                    onInspect={(rc) => setInspectedCard(rc)}
                    onExecuteAction={(action) => dispatchCommand(action)}
                  />
                </div>
              </div>

              <V3UnifiedSkillGrid
                key={panelScope}
                interactionScope={interactionScope}
                sionExperience={sionExperience}
                servantOverviewCard={ownServantOverview}
                servantCard={Array.from(vm.cardsById.values()).find(
                  (c) => c.cardType === '从者牌库说明' && c.instanceId.startsWith(`self-${selfPlayer.id}-`),
                )}
                masterCard={
                  selfPlayer.publicMasterCardId
                    ? vm.cardsById.get(selfPlayer.publicMasterCardId)
                    : undefined
                }
                servantName={selfPlayer.servantName}
                servantImageUrl={selfPlayer.servantImageUrl}
                masterName={selfPlayer.masterName}
                masterImageUrl={selfPlayer.masterImageUrl}
                servantSkills={physicalSkillCards}
                masterSkills={resolvedMasterSkills}
                unclassifiedSkills={(fixture.self.unclassifiedSkills ?? []).flatMap(id=>{
                  const card = vm.cardsById.get(id);
                  return card ? [card] : [];
                })}
                masterAttackCards={masterAttackCards}
                availableActions={owners.skills}
                projectedPlayDiagnostics={viewer ? vm.playDiagnostics : undefined}
                tacticalActivationCardIds={new Set(tactics.flatMap(t =>
                  t.source === 'phase' && t.card && t.action.backendCommand?.type === 'activate_ability'
                    ? [t.card.instanceId] : []))}
                tacticLabels={new Map(tactics.flatMap(t => t.action.backendCommand?.type === 'activate_ability' && t.action.backendCommand.eventSource ? [[t.key, t.label]] : []))}
                tacticFocus={tacticFocus?.scope === interactionScope ? tacticFocus : undefined}
                selfMana={selfPlayer.mana}
                inActionPhase={projection.match?.phase === 'action'}
                isSpectator={isSpectator}
                onInspectCard={setInspectedCard}
                onDispatch={dispatchCommand}
                legalDecisionTargetSet={legalDecisionTargetSet}
                selectedTargetIds={
                  primaryTargetWindow ? (selectedTargetsByWindow[primaryTargetWindow.id] ?? []) : []
                }
                onToggleTarget={
                  primaryTargetWindow
                    ? (cid) =>
                        toggleDecisionCandidate(
                          primaryTargetWindow.id,
                          cid,
                          primaryTargetWindow.max ?? 1,
                        )
                    : undefined
                }
              />
            </div>
            </>
          );
        })()}
      </footer>

      {/* Master Special Deck Modal (e.g. Nrvnqsr Chaos Beast Side Deck, Kiritsugu/Kayneth Independent Deck) */}
      {specialDeckModalOpen && fixture.self.masterSpecialDeck && (
        <TableDialog label={`${fixture.self.masterSpecialDeck.labelZh}详情`} close={() => setSpecialDeckModalOpen(false)}>
          <div
            className="v3-inspector-card"
            style={{ maxWidth: 680, gridTemplateColumns: '1fr' }}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="v3-inspector-card__close"
              aria-label="关闭御主专属牌堆"
              onClick={() => setSpecialDeckModalOpen(false)}
            >
              ✕
            </button>
            <div className="v3-inspector-card__details" style={{ gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <h3 style={{ margin: 0, color: '#f4d892' }}>
                  ✦ {fixture.self.masterName} · {fixture.self.masterSpecialDeck.labelZh}
                </h3>
                <div style={{ display: 'flex', gap: 8, fontSize: 12, color: '#cbd5e1' }}>
                  {fixture.self.masterSpecialDeck.deckRemaining !== undefined && (
                    <span>
                      牌库余量 {fixture.self.masterSpecialDeck.deckRemaining}
                      {fixture.self.masterSpecialDeck.deckTotal !== undefined
                        ? `/${fixture.self.masterSpecialDeck.deckTotal}`
                        : ''}
                    </span>
                  )}
                  <span>手牌 {fixture.self.masterSpecialDeck.handCardIds.length}</span>
                  <span>弃牌 {fixture.self.masterSpecialDeck.discardCardIds.length}</span>
                </div>
              </div>

              {fixture.self.masterSpecialDeck.handCardIds.length > 0 && (
                <div>
                  <div style={{ fontSize: 12, color: '#7dd3fc', marginBottom: 6, fontWeight: 700 }}>
                    当前专属手牌（{fixture.self.masterSpecialDeck.handCardIds.length}）
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 8 }}>
                    {fixture.self.masterSpecialDeck.handCardIds.map((cid) => {
                      const card = vm.cardsById.get(cid);
                      if (!card) return null;
                      const hidden = !interactionFace(card, viewer);
                      const cardActions = !isSpectator
                        ? owners.special.filter((a) => a.sourceCardInstanceId === cid)
                        : [];
                      return (
                        <div
                          key={cid}
                          style={{
                            padding: 8,
                            borderRadius: 6,
                            background: 'rgba(10, 16, 30, 0.88)',
                            border: '1px solid rgba(212, 175, 55, 0.35)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setInspectedCard(card)}
                            style={{
                              display: 'flex',
                              gap: 8,
                              alignItems: 'center',
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                              color: '#fef3c7',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            {!hidden && card.imageUrl && (
                              <FdImage
                                src={card.imageUrl}
                                alt={card.name}
                                style={{ width: 38, height: 52, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }}
                              />
                            )}
                            <div style={{ minWidth: 0 }}>
                              <strong style={{ fontSize: 12.5, display: 'block' }}>{hidden ? '暗置卡牌' : card.name}</strong>
                              <span style={{ fontSize: 11, color: '#94a3b8' }}>点击检视卡面</span>
                            </div>
                          </button>
                          {cardActions.length > 0 && (
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                              {cardActions.map((act) => (
                                <button
                                  key={act.actionId}
                                  {...submitAttrs(act, card.visibility === '仅本人' || isHiddenSecretCard(card))}
                                  ref={node => registerTacticControl(act, node)}
                                  type="button"
                                  className="v3-f05d-pile-btn is-special-deck"
                                  onClick={() => {
                                    dispatchCommand(act);
                                    setSpecialDeckModalOpen(false);
                                  }}
                                >
                                  {hidden ? '操作' : act.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {fixture.self.masterSpecialDeck.discardCardIds.length > 0 && (
                <div>
                  <div style={{ fontSize: 12, color: '#fca5a5', marginBottom: 6, fontWeight: 700 }}>
                    专属弃牌堆（{fixture.self.masterSpecialDeck.discardCardIds.length}）
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {fixture.self.masterSpecialDeck.discardCardIds.map((cid) => {
                      const card = vm.cardsById.get(cid);
                      if (!card) return null;
                      return (
                        <button
                          key={cid}
                          type="button"
                          className="v3-f05d-pile-btn"
                          onClick={() => setInspectedCard(card)}
                        >
                          {interactionFace(card, viewer)?.name ?? '暗置卡牌'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {fixture.self.masterSpecialDeck.staticEntries && fixture.self.masterSpecialDeck.staticEntries.length > 0 && (
                <div>
                  <div style={{ fontSize: 12, color: '#f4d892', marginBottom: 6, fontWeight: 700 }}>
                    独立牌堆构成
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {fixture.self.masterSpecialDeck.staticEntries.map((entry) => (
                      <div
                        key={entry.cardId}
                        style={{
                          display: 'flex',
                          gap: 10,
                          alignItems: 'flex-start',
                          padding: 8,
                          borderRadius: 6,
                          background: 'rgba(10, 16, 30, 0.85)',
                          border: '1px solid rgba(212, 175, 55, 0.3)',
                        }}
                      >
                        <FdImage
                          src={entry.imageUrl}
                          alt={entry.name}
                          style={{ width: 46, height: 64, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ color: '#fef3c7', fontSize: 13 }}>
                            {entry.name} ×{entry.copies}
                          </strong>
                          <p style={{ margin: '4px 0 0', fontSize: 12, color: '#cbd5e1', lineHeight: 1.45 }}>
                            {entry.printedText}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {fixture.self.masterSpecialDeck.handCardIds.length === 0 &&
                fixture.self.masterSpecialDeck.discardCardIds.length === 0 &&
                !fixture.self.masterSpecialDeck.staticEntries?.length && (
                  <div style={{ fontSize: 12.5, color: '#94a3b8' }}>
                    当前专属手牌与弃牌堆均为空；触发御主能力抽牌后，实体卡牌将自动展示在此处并支持直接操作。
                  </div>
                )}
            </div>
          </div>
        </TableDialog>
      )}

      {/* Deck Composition Modal */}
      {deckModalOpen && fixture.self.deck && (
        <TableDialog label="牌库构成详情" close={() => setDeckModalOpen(false)}>
          <div
            className="v3-inspector-card"
            style={{ maxWidth: 560, gridTemplateColumns: '1fr', padding: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="关闭牌库构成"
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
                {fixture.self.deck.size !== undefined && <span>初始总计 {fixture.self.deck.size} 张</span>}
                {fixture.self.deck.remaining !== undefined && (
                  <span>牌库余量 {fixture.self.deck.remaining}</span>
                )}
                {fixture.self.deck.currentSize !== undefined && <span>当前构成 {fixture.self.deck.currentSize} 张</span>}
                {(fixture.self.deck.currentEntries !== undefined || fixture.self.deck.entries.length > 0) && <>
                  <span>力量 {fixture.self.deck.attributeCounts.strength}</span>
                  <span>敏捷 {fixture.self.deck.attributeCounts.agility}</span>
                  <span>魔术 {fixture.self.deck.attributeCounts.magecraft}</span>
                  <span>特殊 {fixture.self.deck.attributeCounts.special}</span>
                </>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                {fixture.self.deck.currentEntries === undefined && fixture.self.deck.entries.length === 0 &&
                  <span>当前牌组构成未提供。</span>}
                {(fixture.self.deck.currentEntries ?? fixture.self.deck.entries).map(
                  (entry, idx) => {
                    const label = deckEntryLabel(entry);
                    return (
                      <div
                        key={`${entry.cardId ?? entry.label ?? entry.attribute}-${entry.printedValue ?? idx}`}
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
        </TableDialog>
      )}

      {/* Master Skills & Command Spells Modal */}
      {masterSkillsModalOpen && (
        <TableDialog label="御主能力与令咒详情" close={() => setMasterSkillsModalOpen(false)}>
          <div
            className="v3-inspector-card"
            style={{ maxWidth: 620, gridTemplateColumns: '1fr', padding: 20, maxHeight: '82vh', overflow: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="关闭御主能力与令咒"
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
              {!isSpectator && fixture.self.ownAscensionPreview && (
                <section aria-label="升华技预览">
                  <strong>{fixture.self.ownAscensionPreview.name}（未解锁 · 仅检视）</strong>
                  {fixture.self.ownAscensionPreview.imageUrl && (
                    <img src={fixture.self.ownAscensionPreview.imageUrl} alt={fixture.self.ownAscensionPreview.name + '原图'}
                      style={{ display: 'block', maxWidth: '180px', width: '100%' }} />
                  )}
                  <p style={{ whiteSpace: 'pre-line' }}>{fixture.self.ownAscensionPreview.rulesText}</p>
                </section>
              )}
              {[...(fixture.self.masterSkills ?? []), ...(fixture.self.commandSpells ?? [])].length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>当前视角下暂无可显示的御主能力卡。</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[...(fixture.self.masterSkills ?? []), ...(fixture.self.commandSpells ?? [])].map((cid) => {
                    const card = vm.cardsById.get(cid);
                    if (!card || !interactionFace(card, viewer)) return null;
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
                        <V3RyuunosukeSealArt card={card} viewerId={viewer} ownSeal={!isSpectator && (fixture.self.commandSpells ?? []).includes(cid)} />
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
        </TableDialog>
      )}

      {/* Top Tarot Seat Public Intelligence Modal (F05-A1: current public info only) */}
      {intelSeatPlayerId && (() => {
        const intelPlayer = fixture.players.find((p) => p.id === intelSeatPlayerId);
        if (!intelPlayer) return null;
        const master = intelPlayer.publicMasterCardId ? vm.cardsById.get(intelPlayer.publicMasterCardId) : undefined;
        const attackSet = new Set(intelPlayer.attackAreaCardIds ?? []);
        const attackCards = intelPlayer.attackAreaCardIds ?? [];
        const otherPublicCards = (intelPlayer.publicRevealedCardIds ?? [])
          .filter((id) => !attackSet.has(id))
          .map((id) => vm.cardsById.get(id))
          .filter((card): card is InspectableCard => !!card && !isHiddenSecretCard(card) && card.visibility === '公开');
        const availableMasterSkills = (intelPlayer.publicMasterSkillIds ?? [])
          .map((id) => vm.cardsById.get(id))
          .filter((card): card is InspectableCard => !!card && !isHiddenSecretCard(card) && card.visibility === '公开');
        const publicMasterSkills = availableMasterSkills.filter(card=>card.definitionId!==PEPE_NIRVANA);
        const publicAscensions = (intelPlayer.publicAscensionSkillIds ?? []).flatMap(id => {
          const card = vm.cardsById.get(id);
          return (card?.masterSkillKind === 'ascension' || card?.definitionId===PEPE_NIRVANA) && card.visibility === '公开' && !isHiddenSecretCard(card) ? [card] : [];
        });
        const nirvana = availableMasterSkills.find(card=>card.definitionId===PEPE_NIRVANA);
        if(nirvana&&!publicAscensions.some(card=>card.definitionId===PEPE_NIRVANA))publicAscensions.push(nirvana);
        const publicSkillEntries: Array<{ card: InspectableCard; kindLabel: string }> = [];
        const seenPublicSkillIds = new Set<string>();
        const pushPublicSkill = (card: InspectableCard, kindLabel: string) => {
          if (seenPublicSkillIds.has(card.instanceId)) return;
          if (isHiddenSecretCard(card) || card.visibility !== '公开') return;
          seenPublicSkillIds.add(card.instanceId);
          publicSkillEntries.push({ card, kindLabel });
        };
        for (const card of publicMasterSkills) {
          pushPublicSkill(card, card.cardType === '令咒' ? '令咒' : '御主技能');
        }
        for (const card of publicAscensions) {
          pushPublicSkill(card, '升华技');
        }
        for (const card of otherPublicCards) {
          if (card.zone === 'skill') {
            pushPublicSkill(card, card.cardType === '御主技能' || card.cardType === '御主礼装' ? '御主技能' : '从者技能');
          }
        }
        const nonSkillPublicCards = otherPublicCards.filter((card) => !seenPublicSkillIds.has(card.instanceId));
        const canSeeServantName = Boolean(intelPlayer.servantRevealed || intelPlayer.isSelf);
        return (
          <TableDialog label="当期公开情报档案" close={() => setIntelSeatPlayerId(null)}>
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
                    第 {intelPlayer.seat} 席 · 本轮出牌与公开情报
                  </div>
                  <h3 style={{ margin: '4px 0 0', color: '#fff8e7' }}>
                    {intelPlayer.masterName} · {intelPlayer.servantDead ? '从者已退场' : (canSeeServantName ? intelPlayer.servantName : '从者真名未公开')}
                  </h3>
                  {phoneTable && <div className="mt-intel">
                    <span>令咒 {intelPlayer.commandSpells}</span>
                    <span>手牌 {intelPlayer.handCount ?? (intelPlayer.isSelf ? handIds.length : '—')}</span>
                    <span>牌库 {intelPlayer.deckCount ?? (intelPlayer.isSelf ? fixture.self.deck?.remaining ?? '—' : '—')}</span>
                    {intelPlayer.eliminated && <span>已淘汰</span>}
                    {intelPlayer.effectDefeated && <span>本回合败北</span>}
                    {master?.cardRole === 'public_state' && master.cardType === '御主主卡' && master.visibility === '公开'
                      && !isHiddenSecretCard(master) && <button type="button" onClick={()=>setInspectedCard(master)}>检视御主</button>}
                    <V3SeatPublicTokenStrip rawTokens={intelPlayer.tokens} playerLabel={intelPlayer.masterName}
                      ownerPlayerId={intelPlayer.id} maxVisible={6} />
                    {!intelPlayer.isSelf && <V3Zone1OpponentResiduals
                      cards={partitionedResiduals.zone1ByPlayerId.get(intelPlayer.id) ?? []}
                      playerLabel={intelPlayer.masterName} onInspect={setInspectedCard} maxVisible={6}/>}
                  </div>}
                  {canSeeServantName && formatServantTraitsZh(intelPlayer.servantClass, intelPlayer.servantGender) && (
                    <div style={{ marginTop: 4, fontSize: 12, color: '#fbbf24' }}>
                      职阶/形态：{formatServantTraitsZh(intelPlayer.servantClass, intelPlayer.servantGender)}
                    </div>
                  )}
                </div>

                {fixture.knownServantClassByPlayer?.[intelPlayer.id] && (
                  <div style={{ fontSize: 12, color: '#c4b5fd' }}>
                    管理者私有情报：{formatServantTraitsZh(fixture.knownServantClassByPlayer[intelPlayer.id]!.className)}（首次获知于第{fixture.knownServantClassByPlayer[intelPlayer.id]!.firstKnownRound}回合，非当前职阶）
                  </div>
                )}
                {canSeeServantName && intelPlayer.servantStartingDeck && intelPlayer.servantStartingDeck.length > 0 && (
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#86efac', marginBottom: 6 }}>
                      初始牌库构成（{intelPlayer.servantStartingDeck.reduce((sum, entry) => sum + entry.count, 0)} 张 · 仅公开初始配置）
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {intelPlayer.servantStartingDeck.map((entry) => (
                        <span
                          key={entry.definitionId}
                          style={{
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontSize: 12,
                            background: 'rgba(15, 23, 42, 0.75)',
                            border: '1px solid rgba(134, 239, 172, 0.35)',
                            color: '#e2e8f0',
                          }}
                        >
                          {entry.labelZh} ×{entry.count}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <AmakusaPublicAllies leader={intelPlayer} players={fixture.players} />
                <PepePublicIndia playerId={intelPlayer.id} match={projection.match} />

                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#93c5fd', marginBottom: 6 }}>
                    本轮战场出牌（{attackCards.length} 张）
                  </div>
                  {attackCards.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>本轮尚未在攻击区打出卡牌。</p>
                  ) : (
                    <div className="table-inspect-fan">
                      {attackCards.map((id) => {
                        const card = vm.cardsById.get(id);
                        if (!card || isHiddenSecretCard(card) || classifyAttackCardVisibility(card) === 'hidden') {
                          return <span key={id} className="table-inspect-back">{card || id.startsWith('hidden-field-') ? '暗置卡' : '牌面未提供'}</span>;
                        }
                        return (
                          <button
                            key={card.instanceId}
                            type="button"
                            className="table-inspect-card"
                            onClick={() => {
                              setInspectedCard(card);
                            }}
                          >
                            {card.imageUrl && <FdImage src={card.imageUrl} alt="" />}
                            <strong>{card.name}{card.visibility === '公开' && card.printedAttributes && (' · ' + (card.keywords?.join('/') || '无属性'))}</strong>
                            {card.visibility === '公开' ? <V3CardPower card={card} /> : '仅本人'}
                            {responseSourceCardId === id && <small>响应来源</small>}
                            {settlementBadge?.cardId === id && <small>{settlementBadge.label}</small>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div data-intel-section="public-skills">
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#fde68a', marginBottom: 6 }}>
                    技能区已明置技能牌（{publicSkillEntries.length} 张 · 含御主红背技能与从者技能）
                  </div>
                  {publicSkillEntries.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>当前技能区尚无已明置的公开技能牌。</p>
                  ) : (
                    <div className="table-inspect-fan">
                      {publicSkillEntries.map(({ card, kindLabel }) => (
                        <button
                          key={card.instanceId}
                          type="button"
                          className="table-inspect-card"
                          onClick={() => {
                            setInspectedCard(card);
                          }}
                        >
                          {card.imageUrl && <FdImage src={card.imageUrl} alt="" />}
                          <strong>{card.name}</strong>
                          <small>{kindLabel}</small>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {nonSkillPublicCards.length > 0 && (
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
                      当期其他已公开卡牌（{nonSkillPublicCards.length} 张）
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {nonSkillPublicCards.map((card) => (
                        <button
                          key={card.instanceId}
                          type="button"
                          className="v3-wb-btn is-secondary"
                          onClick={() => {
                            setInspectedCard(card);
                          }}
                        >
                          {card.name}（{card.cardType}）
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
                  const terrainExcluded = Object.values(projection.match?.view.boardLocations ?? {}).some(
                    (b) => b?.terrain?.some((slot) => slot.occupantId === intelPlayer.id && slot.contribution === 0),
                  );
                  const sixCat = formatSixCategoryPowerBreakdown(bd, { terrainExcluded });
                  return (
                    <div data-intel-section="power-breakdown">
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#86efac', marginBottom: 6 }}>
                        合计威力六分类明细（基础 {sixCat.basePower} · 修正 {sixCat.totalModifier >= 0 ? '+' : ''}{sixCat.totalModifier} → 合计 {sixCat.effectivePower}）
                      </div>
                      <div className="v3-intel-power-grid">
                        {sixCat.categories.map((cat) => (
                          <div key={cat.key} className="v3-intel-power-cell" data-power-category={cat.key}>
                            <span className="v3-intel-power-cell__label">
                              {cat.label}{cat.key === 'terrain' && terrainExcluded ? '（未计入）' : ''}
                            </span>
                            <strong className="v3-intel-power-cell__value">
                              {cat.key === 'base'
                                ? cat.total
                                : cat.items.length === 0
                                  ? '0'
                                  : cat.key === 'terrain' && terrainExcluded && cat.total === 0
                                    ? '0'
                                    : cat.total >= 0
                                      ? `+${cat.total}`
                                      : `${cat.total}`}
                            </strong>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 12, color: '#e2e8f0', marginTop: 8 }}>
                        {bd.terrainOmittedBy && <span className="v3-token-chip is-neutral">{originText(bd.terrainOmittedBy)} · 地利不计入合计威力</span>}
                        {bd.modifiers.length === 0 ? (
                          <span>{bd.totalModifier === 0 ? '无阶段修正' : '暂无修正明细'}</span>
                        ) : (
                          bd.modifiers.map((m, idx) => (
                            <span key={idx} className="v3-token-chip is-neutral">
                              {powerReason(m)} {m.value >= 0 ? `+${m.value}` : m.value}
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
                              data-derived-reference={d.definitionId}
                              className="v3-wb-btn is-secondary"
                              onClick={() => {
                                if (refCard) {
                                  setInspectedCard(refCard);
                                }
                              }}
                              title={`点击检视（未入场参考卡，不可被响应）${d.printedText ? `\n${d.printedText}` : ''}`}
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
          </TableDialog>
        );
      })()}

      {pendingEndTurnConfirm && (
        <TableDialog label="确认结束当前阶段" close={() => setPendingEndTurnConfirm(null)}>
          <div
            className="v3-inspector-card"
            style={{ maxWidth: 440, gridTemplateColumns: '1fr', padding: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="v3-inspector-card__close"
              onClick={() => setPendingEndTurnConfirm(null)}
              aria-label="返回继续操作"
            >
              ✕
            </button>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ margin: 0, color: '#fff8e7' }}>
                确认直接结束{pendingEndTurnConfirm.phaseLabel}？
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                当前仍有 <strong>{pendingEndTurnConfirm.abilityLabels.length}</strong> 项可发动的阶段能力尚未触发：
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {pendingEndTurnConfirm.abilityLabels.slice(0, 3).map((label, idx) => (
                  <span key={idx} className="v3-token-chip is-neutral">
                    {label}
                  </span>
                ))}
                {pendingEndTurnConfirm.abilityLabels.length > 3 && (
                  <span className="v3-token-chip is-neutral">
                    等共 {pendingEndTurnConfirm.abilityLabels.length} 项
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button
                  type="button"
                  className="v3-wb-btn is-undo"
                  onClick={() => {
                    setPendingEndTurnConfirm(null);
                    setRightTab('abilities');
                    setRightCollapsed(false);
                    if (mobileViewport.isMobileViewport) setMobileDrawerOpen(true);
                  }}
                >
                  ↩ 返回继续操作
                </button>
                <button
                  type="button"
                  className="v3-wb-btn is-primary"
                  onClick={() => {
                    setPendingEndTurnConfirm(null);
                    commitEndTurn();
                  }}
                >
                  仍然结束
                </button>
              </div>
            </div>
          </div>
        </TableDialog>
      )}

      {pendingCommandSpellConfirm && (
        <TableDialog label="确认使用令咒" close={() => setPendingCommandSpellConfirm(null)}>
          <div
            className="v3-inspector-card"
            style={{ maxWidth: 440, gridTemplateColumns: '1fr', padding: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="v3-inspector-card__close"
              onClick={() => setPendingCommandSpellConfirm(null)}
              aria-label="撤回取消使用令咒"
            >
              ✕
            </button>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ margin: 0, color: '#fff8e7' }}>确认发动令咒？</h3>
              <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                即将发动：<strong>{pendingCommandSpellConfirm.action.label}</strong>
              </p>
              <p style={{ margin: 0, fontSize: 12, color: '#fbbf24' }}>
                此操作将消耗 1 划令咒（不可逆），确认要立即发动吗？
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button
                  type="button"
                  className="v3-wb-btn is-undo"
                  onClick={() => setPendingCommandSpellConfirm(null)}
                >
                  ↩ 撤回取消
                </button>
                <button
                  type="button"
                  className="v3-wb-btn is-primary"
                  onClick={() => {
                    const pending = pendingCommandSpellConfirm;
                    setPendingCommandSpellConfirm(null);
                    commitDispatchCommand(pending.action, pending.flightOverride);
                  }}
                >
                  确认发动令咒
                </button>
              </div>
            </div>
          </div>
        </TableDialog>
      )}

      {ceremony && grailStage === 'open' && (
        <V3GrailVictoryOverlay ceremony={ceremony} reduceMotion={reduceMotion} speed={vfxSpeed}
          onClose={() => setGrailStage('closed')} />
      )}
      {ceremony && grailStage === 'closed' && (
        <V3GrailReplayButton ceremony={ceremony} onOpen={() => setGrailStage('open')} />
      )}

      {/* Card Inspector Portal */}
      <V3CardInspector
        fromIntel={!!intelSeatPlayerId}
        cardId={inspectedCard?.instanceId}
        previewCard={
          inspectedCard?.instanceId.startsWith(OWN_SERVANT_OVERVIEW_PREFIX)
            ? (ownServantOverview?.instanceId === inspectedCard.instanceId ? ownServantOverview : undefined)
            : inspectedCard &&
          !isHiddenSecretCard(inspectedCard) &&
          ((vm.cardsById.get(inspectedCard.instanceId)?.definitionId === 'hidden-event' &&
            fixture.peekedHiddenEvents?.some(
              (row) =>
                `board-placement:${row.key}` === inspectedCard.instanceId ||
                row.key === inspectedCard.instanceId,
            )) ||
            ((inspectedCard.instanceId === 'role-card-servant' ||
              inspectedCard.instanceId === 'role-card-master') &&
              !vm.cardsById.has(inspectedCard.instanceId) &&
              !(isSpectator && inspectedCard.visibility === '仅本人')))
            ? inspectedCard
            : undefined
        }
        cardsById={vm.cardsById}
        onClose={() => setInspectedCard(null)}
        playerLabelById={playerLabelById}
        locationLabelById={locationLabelById}
      />

      {/* F05-01: Non-blocking Drag Preview in top-level Portal (never double-scaled under .fd-mobile-stage) */}
      {pickedCard?.isDragging && typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const vw = typeof window !== 'undefined' ? window.innerWidth : 1920;
            const vh = typeof window !== 'undefined' ? window.innerHeight : 1080;
            const clamped = clampDragPreviewPosition(
              pickedCard.pointerX,
              pickedCard.pointerY,
              { width: pickedCard.originRect.width, height: pickedCard.originRect.height },
              { width: vw, height: vh },
              6,
            );
            return (
              <div
                className={`v3-drag-card-preview ${pickedCard.hoveredDropMode === 'face_down' ? 'is-face-down' : ''}`}
                aria-hidden="true"
                data-drag-preview-portal="true"
                style={{
                  left: `${clamped.left}px`,
                  top: `${clamped.top}px`,
                  width: `${pickedCard.originRect.width}px`,
                  height: `${pickedCard.originRect.height}px`,
                }}
              >
                <span className="v3-drag-card-preview__name">
                  {pickedCard.hoveredDropMode === 'face_down' ? '暗置入槽' : pickedCard.cardName}
                </span>
              </div>
            );
          })(),
          document.body,
        )}

      {/* P2-A Mobile Full-Text Command Rejection Banner (never truncated, never hidden by toolbar) */}
      {mobileViewport.isMobileViewport && rejection && (
        <MobileOverlayPortal>
          <div
            className="fd-mobile-rejection-banner"
            role="alert"
            data-testid="mobile-rejection-banner"
          >
            <span className="fd-mobile-rejection-banner__text">无法行动：{rejection}</span>
            <button
              type="button"
              className="fd-mobile-rejection-banner__close"
              aria-label="关闭无法行动提示"
              onClick={() => setCommandRejectionNotice(null)}
            >
              ✕
            </button>
          </div>
        </MobileOverlayPortal>
      )}

      {/* P2-A Portrait Actionable Response Sheet (prevents soft-lock on mandatory/timed decisions in portrait) */}
      {hasPortraitActionableWindow &&
        !mobileViewport.menuOpen &&
        !inspectedCard &&
        (() => {
          const {
            activeWin,
            effectiveSourceId,
            chooseAction,
            resolveActions,
            declineAction,
            selectedIds,
            maxTargets,
            chooseDisabled,
          } = mobileWindowState;
          if (!activeWin) return null;
          const safeWindowTitle = interactionTitle(
            { ...activeWin, sourceCardInstanceId: effectiveSourceId },
            vm.cardsById,
            projection.viewer.playerId,
          );
          const candidates = activeWin.candidates ?? [];

          return (
            <MobileOverlayPortal>
              <div
                className="fd-mobile-portrait-response-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label={`竖屏待选响应：${safeWindowTitle}`}
                data-testid="mobile-portrait-response-sheet"
              >
                <div className="fd-mobile-portrait-response-card">
                  <div className="fd-mobile-portrait-response-banner">
                    当前有待选响应，可直接操作；横置手机可查看完整牌桌
                  </div>
                  <h3 className="fd-mobile-portrait-response-title">{safeWindowTitle}</h3>
                  {activeWin.playBudget && (
                    <div className="fd-mobile-portrait-response-budget" data-testid="portrait-play-budget">
                      魔力预算 {selectedIds.reduce((sum, id) => sum + (activeWin.playBudget?.costs[id] ?? 0), 0)} / {activeWin.playBudget.mana}
                    </div>
                  )}
                  {chooseAction && candidates.length > 0 && (
                    <div className="fd-mobile-portrait-response-list" role="group" aria-label="可选项列表">
                      {candidates.map((cand, index) => {
                        const selected = selectedIds.includes(cand.id);
                        const label = targetChoiceLabel(cand, index, vm.cardsById, projection.viewer.playerId, activeWin);
                        const candCost = activeWin.playBudget ? activeWin.playBudget.costs[cand.id] : undefined;
                        const costSuffix = activeWin.playBudget
                          ? typeof candCost === 'number' && Number.isFinite(candCost)
                            ? ` · ${candCost} 魔`
                            : ' · 无报价'
                          : '';
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            aria-pressed={selected}
                            className={`fd-mobile-portrait-choice-btn ${selected ? 'is-selected' : ''}`}
                            data-testid={`portrait-choice-${index}`}
                            onClick={() => toggleDecisionCandidate(activeWin.id, cand.id, maxTargets)}
                          >
                            {label}
                            {costSuffix}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="fd-mobile-portrait-response-actions">
                    {undoLastAction && (
                      <button
                        type="button"
                        className="fd-mobile-action-btn is-undo"
                        data-testid="portrait-action-undo"
                        disabled={isSubmitting}
                        onClick={() => dispatchCommand(undoLastAction)}
                      >
                        ↩ {undoLastAction.label}
                      </button>
                    )}
                    {chooseAction && selectedIds.length > 0 && (
                      <button
                        type="button"
                        className="fd-mobile-action-btn is-undo"
                        data-testid="portrait-action-clear"
                        disabled={isSubmitting}
                        onClick={() => clearDecisionCandidates(activeWin.id)}
                      >
                        ↩ 撤回已选（{selectedIds.length}）
                      </button>
                    )}
                    {chooseAction && (
                      <button
                        type="button"
                        className="fd-mobile-action-btn is-primary"
                        data-testid="portrait-action-confirm"
                        disabled={chooseDisabled}
                        onClick={() => {
                          if (chooseAction.backendCommand?.type !== 'choose_target') return;
                          dispatchCommand({
                            ...chooseAction,
                            backendCommand: {
                              ...chooseAction.backendCommand,
                              selectedIds,
                            },
                          });
                        }}
                      >
                        确认选择
                      </button>
                    )}
                    {!chooseAction && declineAction && (
                      <button
                        type="button"
                        className="fd-mobile-action-btn is-secondary"
                        data-testid="portrait-action-decline"
                        disabled={isSubmitting}
                        onClick={() => dispatchCommand(declineAction)}
                      >
                        {resolveWindowActionDisplay({
                          win: activeWin,
                          action: declineAction,
                          allActions: activeWin.actions,
                          cardsById: vm.cardsById,
                          sourceId: effectiveSourceId,
                        }).label}
                      </button>
                    )}
                    {!chooseAction &&
                      resolveActions.map((act, idx) => (
                        <button
                          key={act.actionId}
                          type="button"
                          className="fd-mobile-action-btn is-primary"
                          data-testid={idx === 0 ? 'portrait-action-resolve' : `portrait-action-resolve-${idx}`}
                          disabled={isSubmitting}
                          onClick={() => dispatchCommand(act)}
                        >
                          {resolveWindowActionDisplay({
                            win: activeWin,
                            action: act,
                            allActions: activeWin.actions,
                            cardsById: vm.cardsById,
                            sourceId: effectiveSourceId,
                          }).label}
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            </MobileOverlayPortal>
          );
        })()}

      {/* P0 True-Viewport Mobile Action Bar (rendered in sibling MobileOverlayRoot, never scaled; hidden while right drawer is open to prevent overlap) */}
      {mobileViewport.isMobileViewport &&
        !mobileViewport.isPortrait &&
        !isSpectator &&
        !mobileDrawerOpen &&
        !mobileViewport.menuOpen &&
        !modePopoverCardId &&
        !inspectedCard &&
        !pendingEndTurnConfirm &&
        !pendingCommandSpellConfirm &&
        !intelSeatPlayerId &&
        !deckModalOpen &&
        !specialDeckModalOpen &&
        !masterSkillsModalOpen &&
        (() => {
          const {
            activeWin,
            effectiveSourceId,
            chooseAction,
            resolveActions,
            declineAction,
            selectedIds,
            minTargets,
            maxTargets,
            chooseDisabled,
            showWindowBar,
          } = mobileWindowState;
          if (!showWindowBar) return null;

          const safeWindowTitle = activeWin
            ? interactionTitle(
                { ...activeWin, sourceCardInstanceId: activeWin.sourceCardInstanceId ?? responseSourceCardId },
                vm.cardsById,
                projection.viewer.playerId,
              )
            : '';

          return (
            <MobileOverlayPortal>
              <div
                className="fd-mobile-action-bar mt-window"
                data-testid="mobile-overlay-action-bar"
                role="region"
                aria-label="移动端快捷操作栏"
              >
                <span className="fd-mobile-action-bar__summary">
                  {chooseAction
                      ? `${safeWindowTitle} · 已选 ${selectedIds.length}/${maxTargets === Infinity ? minTargets : maxTargets}`
                      : safeWindowTitle}
                </span>
                <div className="fd-mobile-action-bar__buttons">
                  {showWindowBar && undoLastAction && (
                    <button
                      type="button"
                      className="fd-mobile-action-btn is-undo"
                      data-testid="mobile-action-cancel-decision"
                      disabled={isSubmitting}
                      onClick={() => dispatchCommand(undoLastAction)}
                    >
                      ↩ {undoLastAction.label}
                    </button>
                  )}
                  {showWindowBar && chooseAction && selectedIds.length > 0 && (
                    <button
                      type="button"
                      className="fd-mobile-action-btn is-undo"
                      data-testid="mobile-action-clear-selection"
                      disabled={isSubmitting}
                      onClick={() => clearDecisionCandidates(activeWin!.id)}
                    >
                      ↩ 撤回已选（{selectedIds.length}）
                    </button>
                  )}
                  {showWindowBar && chooseAction && (activeWin?.candidates?.length ?? 0) > 0 && (
                    <button
                      type="button"
                      className="fd-mobile-action-btn is-secondary"
                      data-testid="mobile-action-open-options"
                      disabled={isSubmitting}
                      onClick={openDecision}
                    >
                      查看选项
                    </button>
                  )}
                  {showWindowBar && chooseAction && (
                    <button
                      type="button"
                      className="fd-mobile-action-btn is-primary"
                      data-testid="mobile-action-confirm-choice"
                      disabled={chooseDisabled}
                      onClick={() => {
                        if (chooseAction.backendCommand?.type !== 'choose_target') return;
                        dispatchCommand({
                          ...chooseAction,
                          backendCommand: {
                            ...chooseAction.backendCommand,
                            selectedIds,
                          },
                        });
                      }}
                    >
                      确认选择
                    </button>
                  )}
                  {showWindowBar && !chooseAction && declineAction && (
                    <button
                      type="button"
                      className="fd-mobile-action-btn is-secondary"
                      data-testid="mobile-action-decline-response"
                      disabled={isSubmitting}
                      onClick={() => dispatchCommand(declineAction)}
                    >
                      {resolveWindowActionDisplay({
                        win: activeWin!,
                        action: declineAction,
                        allActions: activeWin!.actions,
                        cardsById: vm.cardsById,
                        sourceId: effectiveSourceId,
                      }).label}
                    </button>
                  )}
                  {showWindowBar &&
                    !chooseAction &&
                    resolveActions.map((act, idx) => (
                      <button
                        key={act.actionId}
                        type="button"
                        className="fd-mobile-action-btn is-primary"
                        data-testid={idx === 0 ? 'mobile-action-resolve-response' : `mobile-action-resolve-response-${idx}`}
                        disabled={isSubmitting}
                        onClick={() => dispatchCommand(act)}
                      >
                        {resolveWindowActionDisplay({
                          win: activeWin!,
                          action: act,
                          allActions: activeWin!.actions,
                          cardsById: vm.cardsById,
                          sourceId: effectiveSourceId,
                        }).label}
                      </button>
                    ))}
                </div>
              </div>
            </MobileOverlayPortal>
          );
        })()}

      {/* Non-blocking VFX Layer (pointer-events: none; Phaser disabled for F05-C) */}
      <V3VfxOverlay />
      <V3MicroVfxOverlay />
      <TableAscensionVfx
        key={JSON.stringify([projection.match?.matchId, projection.viewer.playerId, activeClientId, f06cResetNonce])}
        cardsById={vm.cardsById} playedEvent={playedSources.find(e=>e.kind==='master_ascension_used')} speed={reduceMotion ? 0 : vfxSpeed}
      />
      <V3RuleVfxOverlay
        incomingPulses={f06cPulses}
        speedScale={reduceMotion || vfxSpeed === 0 ? 0 : 1 / vfxSpeed}
        reduceMotion={reduceMotion}
        resetNonce={f06cResetNonce}
      />
    </div>
  );
}
