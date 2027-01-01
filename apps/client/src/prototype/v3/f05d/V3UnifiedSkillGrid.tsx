import { V3CardTokenCornerBadge } from '../f05b/V3TokenSystem';
import { clampMenuPosition } from '../vfx/stage-coords';
import { menuKey, tabKey, scrollBehaviorFor } from '../TableAccess';
import { interactionFace } from '../target-choice-display';
import { submitAttrs } from '../table-action-owners';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FdImage } from '../../../components/FdImage';
import { useMobileViewport } from '../../../components/MobileLandscapeShell';
import { useMobileLongPressInspect } from '../../../components/useMobileLongPressInspect';
import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';
import {
  describeOrdinaryPlayRestrictions,
  resolveCardLegalActions,
  type ProjectedPlayDiagnostic,
  type F05DPlayDiagnostic,
  type F05DResolvedCardAction,
} from './f05d-card-actions';
import {
  isCardExhaustedForMatch,
  isHiddenSecretCard,
  resolveF05DSkillDisplayMeta,
  type F05DSkillDisplayMeta,
} from './f05d-card-meta';
import { V3HoverCardPreview, type HoverCardPreviewState } from './V3HoverCardPreview';

export { isCardExhaustedForMatch };

function protectedFace(card: InspectableCard, spectator: boolean) {
  return isHiddenSecretCard(card) || (spectator && !interactionFace(card));
}

function authorizedTrainingCover(card: InspectableCard, isSpectator: boolean) {
  if (isSpectator || protectedFace(card, false)) return;
  const info = card.trainingCover;
  return info && Number.isSafeInteger(info.experience) && info.experience >= 0 && info.coveredInstanceId ? info : undefined;
}

// Hidden cards may still be authorized targets. Preserve the action, but
// never echo a projected label, declared attribute or source identifier.
function privateActionLabel(resolved: F05DResolvedCardAction): string {
  if (resolved.category === 'select_target') return resolved.shortLabel;
  const cmd = resolved.action?.backendCommand;
  if (cmd?.type === 'play_card' || cmd?.type === 'stage_attack_card') {
    return (cmd.faceDown ? '暗置' : '明置') + (cmd.type === 'play_card' ? '打出' : '暂存');
  }
  return '执行操作';
}

export type SkillFilterTab = 'all' | 'servant' | 'master';

interface UnifiedSkillEntry {
  card: InspectableCard;
  group: 'servant' | 'master' | 'unclassified';
  meta: F05DSkillDisplayMeta;
  actionNotes: string[];
}

export interface SkillFanLayoutMetrics {
  cardWidth: number;
  cardHeight: number;
  gapPx: number;
  overlapPx: number;
  /** True only when extreme card counts exceed >= 36px clickable strip and degrade to local scroll + step arrows. */
  isScrollDegraded: boolean;
}

const EMPTY_PLAY_DIAGNOSTICS: readonly ProjectedPlayDiagnostic[] = [];
const HOVER_ENTER_DELAY_MS = 200;
const MIN_SKILL_CLICK_STEP_PX = 36;

/**
 * D1-04: Four-tier width-driven single-row vertical card fan layout for Column ④:
 *   1. Spacious: 8px gap, 0 overlap.
 *   2. Tight: shrinks gap down to 2px.
 *   3. Dynamic overlap: negative margin-left down to >= 36px reliable clickable strip per card.
 *   4. Extreme crowding degradation: locks step at 36px and enables local horizontal scroll + step arrows.
 */
export function computeSkillFanLayout(
  containerWidth: number,
  cardCount: number,
  compactViewport = false,
): SkillFanLayoutMetrics {
  const cardWidth = compactViewport ? 92 : 108;
  const cardHeight = compactViewport ? 120 : 158;
  if (cardCount <= 1 || containerWidth <= 0) {
    return { cardWidth, cardHeight, gapPx: 8, overlapPx: 0, isScrollDegraded: false };
  }
  const usable = Math.max(160, containerWidth - 4);
  const spaciousNeed = cardCount * cardWidth + (cardCount - 1) * 8;
  if (spaciousNeed <= usable) {
    return { cardWidth, cardHeight, gapPx: 8, overlapPx: 0, isScrollDegraded: false };
  }
  const tightNeed = cardCount * cardWidth + (cardCount - 1) * 2;
  if (tightNeed <= usable) {
    const gap = Math.max(2, Math.floor((usable - cardCount * cardWidth) / (cardCount - 1)));
    return { cardWidth, cardHeight, gapPx: gap, overlapPx: 0, isScrollDegraded: false };
  }
  const neededStep = (usable - cardWidth) / (cardCount - 1);
  if (neededStep >= MIN_SKILL_CLICK_STEP_PX) {
    const overlapPx = Math.ceil(cardWidth - neededStep);
    return { cardWidth, cardHeight, gapPx: 0, overlapPx, isScrollDegraded: false };
  }
  const overlapPx = Math.max(0, cardWidth - MIN_SKILL_CLICK_STEP_PX);
  return { cardWidth, cardHeight, gapPx: 0, overlapPx, isScrollDegraded: true };
}

function shortIdentityName(name: string): string {
  const head = name.split(/[·・]/)[0] ?? name;
  return head.length > 5 ? `${head.slice(0, 5)}` : head;
}

interface OpenActionMenuAnchor {
  /** Card instanceId or 'master-pill' for the Master identity pill menu. */
  targetKey: string;
  focusKey?: string;
  anchorRect: { left: number; top: number; right: number; bottom: number };
}

/**
 * F05-D.1 Column ④: Merged Single-Row Topbar + Single-Row Vertical Portrait Card Fan
 * + Unified Multi-Ability Anchored Action Menu (portal-rendered, live-revalidated).
 */
export function V3UnifiedSkillGrid({
  servantOverviewCard,
  servantCard,
  masterCard,
  servantName,
  servantImageUrl,
  masterName,
  masterImageUrl,
  servantSkills,
  masterSkills,
  unclassifiedSkills,
  masterAttackCards,
  availableActions,
  isSpectator,
  onInspectCard,
  onDispatch,
  tacticFocus,
  tacticLabels,
  legalDecisionTargetSet,
  selectedTargetIds,
  onToggleTarget,
  playDiagnosticsByCardId,
  projectedPlayDiagnostics = EMPTY_PLAY_DIAGNOSTICS,
  tacticalActivationCardIds,
  interactionScope,
  sionExperience,
}: {
  interactionScope?: string;
  sionExperience?: ReadonlyMap<string, import('../../../state/sion-training-display').SionExperienceCue>;
  /** Authenticated presentation-only initial card; excluded from all action/skill data. */
  servantOverviewCard?: InspectableCard;
  servantCard?: InspectableCard;
  masterCard?: InspectableCard;
  servantName?: string;
  servantImageUrl?: string;
  masterName?: string;
  masterImageUrl?: string;
  servantSkills: readonly InspectableCard[];
  masterSkills: readonly InspectableCard[];
  unclassifiedSkills?: readonly InspectableCard[];
  masterAttackCards: readonly InspectableCard[];
  availableActions: readonly ClientAvailableAction[];
  /** Kept optional for backward compatibility with callers; NOT used for frontend rule inference. */
  selfMana?: number;
  inActionPhase?: boolean;
  isSpectator: boolean;
  onInspectCard: (card: InspectableCard) => void;
  onDispatch: (action: ClientAvailableAction) => void;
  tacticLabels?: ReadonlyMap<string, string>;
  tacticFocus?: { cardId: string; key: string };
  legalDecisionTargetSet?: ReadonlySet<string>;
  selectedTargetIds?: readonly string[];
  onToggleTarget?: (cardId: string) => void;
  /** Optional authoritative diagnostics from Runtime (PR #725 compatible when present). */
  playDiagnosticsByCardId?: ReadonlyMap<string, F05DPlayDiagnostic>;
  projectedPlayDiagnostics?: readonly ProjectedPlayDiagnostic[];
  tacticalActivationCardIds?: ReadonlySet<string>;
}) {
  const [filter, setFilter] = useState<SkillFilterTab>('all');
  const visibleOverview = !isSpectator && filter !== 'master' && servantOverviewCard?.imageUrl &&
    !protectedFace(servantOverviewCard, isSpectator) ? servantOverviewCard : undefined;
  const [hoverPreview, setHoverPreview] = useState<HoverCardPreviewState | null>(null);
  const [openMenu, setOpenMenu] = useState<OpenActionMenuAnchor | null>(null);
  const { isMobileViewport, overlayRoot } = useMobileViewport();
  const skillLongPress = useMobileLongPressInspect<InspectableCard>({
    enabled: isMobileViewport,
    onInspect: (card) => {
      if (protectedFace(card, isSpectator)) return;
      clearHoverPreview();
      setOpenMenu(null);
      onInspectCard(card);
    },
  });
  useLayoutEffect(() => { skillLongPress.cancel(); }, [visibleOverview?.instanceId, filter, skillLongPress.cancel]);
  const hoverTimerRef = useRef<number | null>(null);
  const isHoverOpenRef = useRef(false);
  const masterButton = useRef<HTMLButtonElement>(null);
  const menuRoot = useRef<HTMLDivElement>(null);
  const menuReturn = useRef<HTMLElement | null>(null);
  const restoreMenu = () => {
    setOpenMenu(null);
    menuReturn.current?.focus({ preventScroll: true });
  };
  const menuButton = useRef<HTMLButtonElement | null>(null);
  const latestRequest = useRef<typeof tacticFocus>(undefined);
  const fanHostRef = useRef<HTMLDivElement | null>(null);
  const fanScrollRef = useRef<HTMLDivElement | null>(null);
  // When the reference becomes the first card after a tab/identity change,
  // do not inherit the previous track's horizontal offset or scroll anchoring.
  useLayoutEffect(() => {
    if (visibleOverview && fanScrollRef.current) fanScrollRef.current.scrollLeft = 0;
  }, [filter, visibleOverview?.instanceId]);
  const [fanWidth, setFanWidth] = useState<number>(480);
  const [compactViewport, setCompactViewport] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 1300,
  );

  useEffect(() => {
    isHoverOpenRef.current = hoverPreview !== null;
  }, [hoverPreview]);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  // A new projection invalidates commands/previews, not the measured card fan.
  useLayoutEffect(() => {
    setOpenMenu(null);
    setHoverPreview(null);
    isHoverOpenRef.current = false;
    menuReturn.current = null;
    latestRequest.current = undefined;
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, [interactionScope]);

  // Close anchored action menu or preview on Escape / outside pointerdown
  useEffect(() => {
    if (!openMenu) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        menuReturn.current?.focus({ preventScroll: true });
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-f05d-action-menu="true"]')) return;
      if (target?.closest('[data-f05d-menu-trigger="true"]')) return;
      setOpenMenu(null);
    };
    const syncMenuAnchor = () => {
      const anchor = menuReturn.current;
      if (!anchor || !anchor.isConnected) {
        setOpenMenu(null);
        return;
      }
      const rect = anchor.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      setOpenMenu((prev) =>
        prev
          ? {
              ...prev,
              anchorRect: {
                left: rect.left,
                top: rect.top,
                right: rect.right,
                bottom: rect.bottom,
              },
            }
          : null,
      );
    };
    const scrollEl = fanScrollRef.current;
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', syncMenuAnchor);
    scrollEl?.addEventListener('scroll', syncMenuAnchor, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', syncMenuAnchor);
      scrollEl?.removeEventListener('scroll', syncMenuAnchor);
    };
  }, [openMenu]);

  useEffect(() => {
    const el = fanHostRef.current;
    if (!el) return undefined;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setFanWidth(w);
      if (typeof window !== 'undefined') {
        setCompactViewport(window.innerWidth <= 1300);
      }
    };
    update();
    if (typeof ResizeObserver === 'function') {
      const obs = new ResizeObserver(update);
      obs.observe(el);
      window.addEventListener('resize', update);
      return () => {
        obs.disconnect();
        window.removeEventListener('resize', update);
      };
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const scheduleHoverOpen = (
    el: HTMLElement,
    card: InspectableCard,
    meta?: F05DSkillDisplayMeta,
    roleTitle?: string,
    immediate = false,
  ) => {
    if (isMobileViewport || openMenu) return;
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    const rect = el.getBoundingClientRect();
    const nextState: HoverCardPreviewState = {
      card,
      meta,
      roleTitle,
      anchorRect: {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
      },
    };
    if (immediate || isHoverOpenRef.current) {
      setHoverPreview(nextState);
    } else {
      hoverTimerRef.current = window.setTimeout(() => {
        hoverTimerRef.current = null;
        setHoverPreview(nextState);
      }, HOVER_ENTER_DELAY_MS);
    }
  };

  const clearHoverPreview = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoverPreview(null);
  };

  const resolvedServantRoleCard = useMemo<InspectableCard | null>(() => {
    if (servantCard && protectedFace(servantCard, isSpectator)) return null;
    if (servantCard) {
      return {
        ...servantCard,
        name: servantName ?? servantCard.name,
        imageUrl: servantImageUrl ?? servantCard.imageUrl,
      };
    }
    if (!servantName && !servantImageUrl) return null;
    return {
      instanceId: 'role-card-servant',
      definitionId: 'role.servant',
      name: servantName ?? '从者',
      cardType: '从者主卡',
      cardRole: 'public_state',
      ownerLabel: '你',
      visibility: '仅本人',
      rulesSummaryZh: `${servantName ?? '从者'} 的从者主卡公开信息。`,
      imageUrl: servantImageUrl,
    };
  }, [isSpectator, servantCard, servantImageUrl, servantName]);

  const resolvedMasterRoleCard = useMemo<InspectableCard | null>(() => {
    if (masterCard && protectedFace(masterCard, isSpectator)) return null;
    if (masterCard) {
      return {
        ...masterCard,
        name: masterName ?? masterCard.name,
        imageUrl: masterImageUrl ?? masterCard.imageUrl,
      };
    }
    if (!masterName && !masterImageUrl) return null;
    return {
      instanceId: 'role-card-master',
      definitionId: 'role.master',
      name: masterName ?? '御主',
      cardType: '御主主卡',
      cardRole: 'public_state',
      ownerLabel: '你',
      visibility: '公开',
      rulesSummaryZh: `${masterName ?? '御主'} 的御主主卡公开信息。`,
      imageUrl: masterImageUrl,
    };
  }, [isSpectator, masterCard, masterImageUrl, masterName]);

  const entries = useMemo<UnifiedSkillEntry[]>(() => {
    const seen = new Set<string>();
    const list: UnifiedSkillEntry[] = [];
    const masterIds = new Set([...masterSkills, ...masterAttackCards].map(card => card.instanceId));
    const pushEntry = (card: InspectableCard, group: UnifiedSkillEntry['group']) => {
      if (seen.has(card.instanceId)) return;
      seen.add(card.instanceId);
      const cid = card.instanceId;
      const meta = resolveF05DSkillDisplayMeta(card, availableActions, {
        group,
        isSpectator,
        isLegalTarget: Boolean(legalDecisionTargetSet?.has(cid)),
        isTargetSelected: Boolean(selectedTargetIds?.includes(cid)),
        diagnostic: playDiagnosticsByCardId?.get(cid) ?? null,
      });
      const visible = !isSpectator && !isHiddenSecretCard(card);
      const playRestrictions = visible && !meta.isExhausted
        ? describeOrdinaryPlayRestrictions(cid, projectedPlayDiagnostics, availableActions) : [];
      const tacticHint = visible && tacticalActivationCardIds?.has(cid) ? '可在操作栏发动' : undefined;
      const actionNotes = [...(tacticHint ? [tacticHint] : []), ...playRestrictions];
      // A phase-owned action is only described here, never added to the grid's
      // action set or to its action count.
      const status = tacticHint && !meta.hasLegalAction ? tacticHint
        : [meta.availabilityStatusZh, tacticHint].filter(Boolean).join('；');
      list.push({ card, group, actionNotes, meta: actionNotes.length
        ? { ...meta, availabilityStatusZh: [status, ...playRestrictions].join('；') }
        : meta });
    };
    for (const card of servantSkills) if (!masterIds.has(card.instanceId)) pushEntry(card, 'servant');
    for (const card of masterAttackCards) pushEntry(card, 'master');
    for (const card of masterSkills) pushEntry(card, 'master');
    for (const card of unclassifiedSkills ?? []) pushEntry(card, 'unclassified');
    return list;
  }, [
    availableActions,
    isSpectator,
    legalDecisionTargetSet,
    masterAttackCards,
    masterSkills,
    playDiagnosticsByCardId,
    projectedPlayDiagnostics,
    tacticalActivationCardIds,
    selectedTargetIds,
    servantSkills,
    unclassifiedSkills,
  ]);

  // Master pill native legal actions (associated without fabricating fake standalone cards)
  const masterPillNativeActions = useMemo<F05DResolvedCardAction[]>(() => {
    const list: F05DResolvedCardAction[] = [];
    if (resolvedMasterRoleCard && !entries.some(entry => entry.card.instanceId === resolvedMasterRoleCard.instanceId)) {
      const mainRes = resolveCardLegalActions(resolvedMasterRoleCard, availableActions, {
        isSpectator,
        isExhausted: false,
      });
      list.push(...mainRes.actions);
    }
    return list;
  }, [availableActions, entries, isSpectator, resolvedMasterRoleCard]);

  const servantCount = useMemo(
    () => entries.filter((e) => e.group === 'servant').length,
    [entries],
  );
  const masterCount = useMemo(
    () => entries.filter((e) => e.group === 'master').length,
    [entries],
  );

  // A training cover moves into an existing servant slot only when both faces
  // were authorized. Keep an independent row when its original is filtered out
  // or the school is itself a legal target/action.
  const { visibleEntries, coverByOriginal } = useMemo(() => {
    const visible = filter === 'all' ? entries : entries.filter(e => e.group === filter);
    const coverByOriginal = new Map<string, { card: InspectableCard; training: NonNullable<InspectableCard['trainingCover']> }>();
    const embedded = new Set<string>();
    for (const cover of visible) {
      const info = authorizedTrainingCover(cover.card, isSpectator);
      if (!info || cover.meta.actionSet.executableCount || legalDecisionTargetSet?.has(cover.card.instanceId)) continue;
      const original = visible.find(row => row.card.instanceId === info.coveredInstanceId);
      if (!original || original.group !== 'servant' || protectedFace(original.card, isSpectator) ||
          original.card.instanceId === cover.card.instanceId || coverByOriginal.has(original.card.instanceId)) continue;
      coverByOriginal.set(original.card.instanceId, { card: cover.card, training: info });
      embedded.add(cover.card.instanceId);
    }
    return { visibleEntries: visible.filter(e => !embedded.has(e.card.instanceId)), coverByOriginal };
  }, [entries, filter, isSpectator, legalDecisionTargetSet]);

  // Never reuse previously hovered permission text after a fresh projection.
  const currentHoverEntry = visibleEntries.find(entry => entry.card.instanceId === hoverPreview?.card.instanceId);
  const liveHoverPreview = hoverPreview && currentHoverEntry && protectedFace(currentHoverEntry.card, isSpectator) ? null
    : hoverPreview && (currentHoverEntry
    ? { ...hoverPreview, card: currentHoverEntry.card, meta: currentHoverEntry.meta }
    : hoverPreview.roleTitle && visibleOverview?.instanceId === hoverPreview.card.instanceId
      ? { ...hoverPreview, card: visibleOverview }
      : hoverPreview.roleTitle && (hoverPreview.card === resolvedServantRoleCard || hoverPreview.card === resolvedMasterRoleCard)
        ? hoverPreview : null);

  const fanMetrics = isMobileViewport
    ? {
        cardWidth: 108,
        cardHeight: 132,
        gapPx: 8,
        overlapPx: 0,
        isScrollDegraded: false,
      }
    : computeSkillFanLayout(fanWidth, visibleEntries.length + Number(Boolean(visibleOverview)), compactViewport);
  const isOverlapping = fanMetrics.overlapPx > 0;

  const executeResolvedAction = (card: InspectableCard, resolved: F05DResolvedCardAction) => {
    if (openMenu) restoreMenu();
    clearHoverPreview();
    if (resolved.category === 'select_target' && onToggleTarget) {
      onToggleTarget(card.instanceId);
      return;
    }
    if (resolved.action) {
      onDispatch(resolved.action);
    }
  };

  const stepFanScroll = (delta: number) => {
    const el = fanScrollRef.current;
    if (!el) return;
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: delta, behavior: scrollBehaviorFor(el) });
    } else {
      el.scrollLeft += delta;
    }
  };

  // Live-revalidated menu content derived directly from current entries / availableActions
  const activeMenuData = useMemo(() => {
    if (!openMenu || isSpectator) return null;
    if (openMenu.targetKey === 'master-pill' && resolvedMasterRoleCard) {
      return {
        card: resolvedMasterRoleCard,
        title: `御主·${resolvedMasterRoleCard.name}`,
        actions: masterPillNativeActions,
        unavailableReasonZh: null as string | null,
      };
    }
    const found = entries.find((e) => e.card.instanceId === openMenu.targetKey);
    if (!found) return null;
    const explanation = isMobileViewport && !isHiddenSecretCard(found.card) && !found.meta.actionSet.actions.length
      ? found.actionNotes.join('；') || found.meta.actionSet.unavailableReasonZh : null;
    if (!found.meta.actionSet.actions.length && !explanation) return null;
    return {
      card: found.card,
      title: isHiddenSecretCard(found.card) ? '暗置卡牌' : found.card.name,
      actions: found.meta.actionSet.actions,
      unavailableReasonZh: explanation ?? found.meta.actionSet.unavailableReasonZh,
    };
  }, [entries, isMobileViewport, isSpectator, masterPillNativeActions, openMenu, resolvedMasterRoleCard]);

  // Auto-close menu if its target card disappeared after Runtime state update
  useEffect(() => {
    if (openMenu && !activeMenuData) {
      setOpenMenu(null);
    }
  }, [activeMenuData, openMenu]);

  useLayoutEffect(() => {
    if (!tacticFocus || latestRequest.current === tacticFocus) return;
    const { cardId } = tacticFocus;
    const source = Array.from(fanHostRef.current?.querySelectorAll<HTMLElement>('[data-f05d-skill-card]') ?? [])
      .find(card => card.dataset.f05dSkillCard === cardId);
    const master = !source && masterPillNativeActions.length && resolvedMasterRoleCard?.instanceId === cardId
      ? masterButton.current : null;
    if (!source && !master && filter !== 'all') {
      setFilter('all');
      return;
    }
    latestRequest.current = tacticFocus;
    clearHoverPreview();
    const trigger = master ?? source?.querySelector<HTMLButtonElement>('.v3-f05d-skill-act-btn');
    if (!trigger) return;
    trigger.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'instant' });
    trigger.focus({ preventScroll: true });
    if (trigger.dataset.f05dMenuTrigger) {
      menuReturn.current = trigger;
      const {left, right, top, bottom} = trigger.getBoundingClientRect();
      setOpenMenu({ targetKey: master ? 'master-pill' : cardId, focusKey: tacticFocus.key, anchorRect: {left, right, top, bottom} });
    }
  }, [tacticFocus, filter, masterPillNativeActions.length, resolvedMasterRoleCard]);

  useLayoutEffect(() => {
    if (!openMenu) return;
    (menuButton.current ?? menuRoot.current?.querySelector<HTMLButtonElement>('button[role^="menuitem"]:enabled'))?.focus();
  }, [openMenu]);

  return (
    <section
      className="v3-f05d-col v3-f05d-skills-col v3-wb-skills"
      aria-label="统一技能与宝具区"
      data-f05d-col="skill-grid"
    >
      {/* Merged Single-Row 28-30px Topbar: Left Segmented Tabs + Right Minimal Identity Pills */}
      <div className="v3-f05d-skills-topbar" data-f05d-skills-topbar="true">
        <div className="v3-f05d-skills-tabs" role="tablist" aria-label="技能分类过滤" onKeyDown={tabKey}>
          <button
            type="button"
            role="tab"
            tabIndex={filter === 'all' ? 0 : -1}
            aria-selected={filter === 'all'}
            className={`v3-f05d-skill-tab ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            全部({entries.length})
          </button>
          <button
            type="button"
            role="tab"
            tabIndex={filter === 'servant' ? 0 : -1}
            aria-selected={filter === 'servant'}
            className={`v3-f05d-skill-tab ${filter === 'servant' ? 'is-active' : ''}`}
            onClick={() => setFilter('servant')}
          >
            从者({servantCount})
          </button>
          <button
            type="button"
            role="tab"
            tabIndex={filter === 'master' ? 0 : -1}
            aria-selected={filter === 'master'}
            className={`v3-f05d-skill-tab ${filter === 'master' ? 'is-active' : ''}`}
            onClick={() => setFilter('master')}
          >
            御主({masterCount})
          </button>
        </div>

        {(resolvedServantRoleCard || resolvedMasterRoleCard) && (
          <div className="v3-f05d-identity-pills" data-f05d-identity-pills="true">
            {resolvedServantRoleCard && (
              <button
                type="button"
                className="v3-f05d-id-pill is-servant"
                data-f05d-role-card="servant"
                data-vfx-anchor="servant-card"
                title={`从者·${resolvedServantRoleCard.name}`}
                aria-label={`检视从者主卡 ${resolvedServantRoleCard.name}`}
                onMouseEnter={(e) =>
                  scheduleHoverOpen(e.currentTarget, resolvedServantRoleCard, undefined, '从者主卡')
                }
                onFocus={(e) =>
                  scheduleHoverOpen(e.currentTarget, resolvedServantRoleCard, undefined, '从者主卡', true)
                }
                onMouseLeave={clearHoverPreview}
                onBlur={clearHoverPreview}
                onClick={() => {
                  clearHoverPreview();
                  onInspectCard(resolvedServantRoleCard);
                }}
              >
                从者·{shortIdentityName(resolvedServantRoleCard.name)}
              </button>
            )}
            {resolvedMasterRoleCard && (
              <button
                type="button"
                className={`v3-f05d-id-pill is-master ${masterPillNativeActions.length > 0 ? 'is-actionable' : ''}`}
                ref={masterButton}
                data-f05d-role-card="master"
                aria-haspopup={masterPillNativeActions.length ? 'menu' : undefined}
                aria-expanded={masterPillNativeActions.length ? openMenu?.targetKey === 'master-pill' : undefined}
                data-f05d-menu-trigger={masterPillNativeActions.length > 0 ? 'true' : undefined}
                data-vfx-anchor="master-card"
                title={`御主·${resolvedMasterRoleCard.name}`}
                aria-label={`检视御主主卡 ${resolvedMasterRoleCard.name}`}
                onMouseEnter={(e) =>
                  scheduleHoverOpen(e.currentTarget, resolvedMasterRoleCard, undefined, '御主主卡')
                }
                onFocus={(e) =>
                  scheduleHoverOpen(e.currentTarget, resolvedMasterRoleCard, undefined, '御主主卡', true)
                }
                onMouseLeave={clearHoverPreview}
                onBlur={clearHoverPreview}
                onClick={(e) => {
                  clearHoverPreview();
                  if (masterPillNativeActions.length > 0) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    menuReturn.current = e.currentTarget;
                    setOpenMenu((prev) =>
                      prev?.targetKey === 'master-pill'
                        ? null
                        : {
                            targetKey: 'master-pill',
                            anchorRect: {
                              left: rect.left,
                              top: rect.top,
                              right: rect.right,
                              bottom: rect.bottom,
                            },
                          },
                    );
                    return;
                  }
                  onInspectCard(resolvedMasterRoleCard);
                }}
              >
                御主·{shortIdentityName(resolvedMasterRoleCard.name)}
                {masterPillNativeActions.length > 0 ? `(${masterPillNativeActions.length})` : ''}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Single-Row Vertical Portrait Standard Card Fan (4-Tier Degradation) */}
      <div
        ref={fanHostRef}
        className={[
          'v3-f05d-skill-fan',
          isOverlapping ? 'is-overlapping' : 'is-spacious',
          fanMetrics.isScrollDegraded ? 'is-scroll-degraded' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        data-f05d-skill-grid="true"
        data-f05d-skill-overlap={fanMetrics.overlapPx}
        data-f05d-scroll-degraded={fanMetrics.isScrollDegraded ? 'true' : 'false'}
      >
        {fanMetrics.isScrollDegraded && (
          <button
            type="button"
            className="v3-f05d-step-arrow is-left"
            aria-label="向左滚动技能牌"
            onClick={() => stepFanScroll(-140)}
          >
            ‹
          </button>
        )}

        {visibleEntries.length === 0 && !visibleOverview ? (
          <div className="v3-f05d-skills-empty">当前分类无可用技能</div>
        ) : (
          <div
            ref={fanScrollRef}
            className={`v3-f05d-skill-fan__track ${fanMetrics.isScrollDegraded ? 'is-scrollable' : ''}`}
            data-f05d-overview-visible={visibleOverview ? 'true' : undefined}
            style={{ gap: `${fanMetrics.gapPx}px` }}
          >
            {visibleOverview && (
              <button type="button"
                key={visibleOverview.instanceId}
                className="v3-f05d-skill-card is-vertical-card v3-f05d-servant-overview-card"
                style={{ width: `${fanMetrics.cardWidth}px`, height: `${fanMetrics.cardHeight}px`, zIndex: 5 }}
                data-f05d-servant-overview="true"
                draggable={false}
                aria-label={`检视从者初始卡 ${visibleOverview.name}`}
                onMouseEnter={(e) => scheduleHoverOpen(e.currentTarget, visibleOverview, undefined, '从者初始卡')}
                onFocus={(e) => scheduleHoverOpen(e.currentTarget, visibleOverview, undefined, '从者初始卡', true)}
                onMouseLeave={clearHoverPreview}
                onBlur={clearHoverPreview}
                onPointerDown={(e) => skillLongPress.handlePointerDown(e, visibleOverview)}
                onPointerMove={skillLongPress.handlePointerMove}
                onPointerUp={skillLongPress.handlePointerUp}
                onPointerCancel={skillLongPress.handlePointerCancel}
                onClick={() => {
                  if (skillLongPress.consumeSuppressedClick()) return;
                  clearHoverPreview();
                  setOpenMenu(null);
                  onInspectCard(visibleOverview);
                }}>
                <FdImage src={visibleOverview.imageUrl} alt={visibleOverview.name} draggable={false} className="v3-f05d-vcard__art" />
              </button>
            )}
            {visibleEntries.map(({ card, group, meta, actionNotes }, entryIndex) => {
              const index = entryIndex + Number(Boolean(visibleOverview));
              const cid = card.instanceId;
              const cover = coverByOriginal.get(cid);
              const ownTraining = authorizedTrainingCover(card, isSpectator);
              const coverCue = cover && sionExperience?.get(cover.card.instanceId);
              const ownCue = ownTraining && sionExperience?.get(card.instanceId);
              const hidden = protectedFace(card, isSpectator);
              const { actionSet } = meta;
              const isDerivedRef = card.cardType === '衍生说明' || cid.startsWith('derived-ref-');
              const hasActiveAction = !isDerivedRef && actionSet.executableCount > 0;
              const spentImpact = !hidden && !isSpectator && card.zone === 'removed_from_game' && (card.definitionId === 'servant.kintoki.skill.sc-kintoki-1' || card.definitionId === 'servant.kintoki.skill.sc-kintoki-2');
              const isMenuOpen = openMenu?.targetKey === cid;
              const isLegalTarget = !hidden && !isDerivedRef && Boolean(legalDecisionTargetSet?.has(cid));
              const isTargetSelected = !hidden && !isDerivedRef && Boolean(selectedTargetIds?.includes(cid));

              return (
                <article
                  key={cid}
                  className={[
                    'v3-f05d-skill-card',
                    'is-vertical-card',
                    `is-${group}`,
                    !hidden && meta.isNoblePhantasm ? 'is-np' : '',
                    hasActiveAction ? 'is-actionable' : 'is-quiet',
                    !hidden && meta.isPassive ? 'is-passive' : '',
                    !hidden && (meta.isExhausted || spentImpact) ? 'is-sealed' : '',
                    isDerivedRef ? 'is-derived-reference' : '',
                    isOverlapping && index > 0 ? 'has-depth-shadow' : '',
                    isLegalTarget ? 'is-legal-target' : '',
                    isTargetSelected ? 'is-target-selected' : '',
                    isMenuOpen ? 'has-menu-open' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    width: `${fanMetrics.cardWidth}px`,
                    height: `${fanMetrics.cardHeight}px`,
                    marginLeft: index === 0 ? '0px' : `${-fanMetrics.overlapPx}px`,
                    zIndex: isMenuOpen ? 45 : 5 + index,
                  }}
                  data-derived-reference={isDerivedRef ? 'true' : undefined}
                  data-f05d-skill-card={hidden ? undefined : cid}
                  data-choice={hidden ? undefined : isTargetSelected ? 'selected' : isLegalTarget ? 'legal' : undefined}
                  data-f05d-skill-group={group}
                  data-f05d-skill-passive={hidden ? undefined : meta.isPassive ? 'true' : 'false'}
                  data-f05d-skill-sealed={hidden ? undefined : meta.isExhausted ? 'true' : 'false'}
                  data-f05d-action-count={isDerivedRef ? 0 : actionSet.executableCount}
                  data-vfx-anchor={hidden ? undefined : `card:${cid}`}
                  onMouseEnter={(e) => scheduleHoverOpen(e.currentTarget, card, meta)}
                  onMouseLeave={clearHoverPreview}
                  onPointerDown={(e) => {
                    if (!hidden) skillLongPress.handlePointerDown(e, card);
                  }}
                  onPointerMove={skillLongPress.handlePointerMove}
                  onPointerUp={skillLongPress.handlePointerUp}
                  onPointerCancel={skillLongPress.handlePointerCancel}
                  onClick={(e) => {
                    if (skillLongPress.consumeSuppressedClick()) return;
                    clearHoverPreview();
                    if (isDerivedRef) {
                      setOpenMenu(null);
                      if (!hidden) onInspectCard(card);
                      return;
                    }
                    clearHoverPreview();
                    if (isMobileViewport && (hasActiveAction || (!hidden && !isSpectator && (actionNotes.length || actionSet.unavailableReasonZh)))) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      menuReturn.current = e.currentTarget;
                      setOpenMenu((prev) =>
                        prev?.targetKey === cid
                          ? null
                          : {
                              targetKey: cid,
                              anchorRect: {
                                left: rect.left,
                                top: rect.top,
                                right: rect.right,
                                bottom: rect.bottom,
                              },
                            },
                      );
                      return;
                    }
                    setOpenMenu(null);
                    if (!hidden) onInspectCard(card);
                  }}
                >
                  {/* Full-bleed vertical portrait card artwork */}
                  {!hidden && card.imageUrl ? (
                    <FdImage src={card.imageUrl} alt={card.name} className="v3-f05d-vcard__art" />
                  ) : (
                    <div className="v3-f05d-vcard__fallback">
                      <span>{hidden ? '暗置' : group === 'master' ? '御主' : '技能'}</span>
                    </div>
                  )}

                  {/* Top-left authoritative cost/power pips ONLY when applicable */}
                  {!hidden && (meta.manaCostLabel || meta.powerLabel) && (
                    <div className="v3-f05d-skill-card__pips" data-f05d-card-pips={cid}>
                      {meta.manaCostLabel && (
                        <span className="v3-f05d-skill-pip is-cost">{meta.manaCostLabel}</span>
                      )}
                      {meta.powerLabel && (
                        <span className="v3-f05d-skill-pip is-power">{meta.powerLabel}</span>
                      )}
                    </div>
                  )}

                  {/* Top-right semantic type badge */}
                  {!hidden && meta.roleBadge && (
                    <span
                      className={`v3-f05d-skill-role-badge is-${meta.isNoblePhantasm ? 'np' : meta.abilityKind}`}
                    >
                      {meta.roleBadge}
                    </span>
                  )}

                  {spentImpact && <div className="v3-f05d-sealed-stamp" aria-label="不可用">不可用</div>}
                  {/* Exhausted/sealed stamp overlay in place */}
                  {!hidden && meta.isExhausted && (
                    <div
                      className="v3-f05d-sealed-stamp"
                      aria-label="已封印"
                      data-testid={`sealed-badge-${cid}`}
                    >
                      已封印
                    </div>
                  )}

                  {!hidden && card.tokens && <V3CardTokenCornerBadge card={card} isOwnerOrSelf={!isSpectator} />}
                  {cover && (
                    <button type="button" className={`v3-f05d-training-cover ${cover.training.trainingRewardCount ? 'is-training-ready' : ''}`}
                      aria-label={`检视覆盖牌 ${cover.card.name}`}
                      onClick={e => {
                        e.stopPropagation();
                        clearHoverPreview();
                        setOpenMenu(null);
                        onInspectCard(cover.card);
                      }}>
                      {coverCue && <span key={coverCue.key} className="v3-f05d-training-gain">经验 +{coverCue.delta}</span>}{cover.card.imageUrl && <FdImage src={cover.card.imageUrl} alt="" className="v3-f05d-training-cover__art" />}
                      <span className="v3-f05d-training-cover__label">{cover.card.name}<small>经验 ×{cover.training.experience}</small>{cover.training.preparationAbilityId && <small>可训练</small>}</span>
                    </button>
                  )}
                  {ownCue && <span key={ownCue.key} className="v3-f05d-training-gain">经验 +{ownCue.delta}</span>}{ownTraining && <span className={`v3-f05d-training-experience ${ownTraining.trainingRewardCount ? 'is-training-ready' : ''}`}>经验 ×{ownTraining.experience}{ownTraining.preparationAbilityId && <small>可训练</small>}</span>}
                  {/* Bottom dark gradient scrim: card name + single quick button OR multi-action menu trigger */}
                  <div className="v3-f05d-vcard__scrim">
                    <button
                      type="button"
                      className="v3-f05d-vcard__name-btn"
                      onFocus={(e) => {
                        const article = e.currentTarget.closest('article');
                        if (article) scheduleHoverOpen(article, card, meta, undefined, true);
                      }}
                      onBlur={clearHoverPreview}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (skillLongPress.consumeSuppressedClick()) return;
                        clearHoverPreview();
                        setOpenMenu(null);
                        if (!hidden) onInspectCard(card);
                      }}
                      aria-disabled={hidden || undefined}
                      title={
                        hidden
                          ? '暗置卡牌'
                          : isDerivedRef
                            ? `点击检视（未入场参考卡）${card.name}`
                            : actionNotes.length
                              ? actionNotes.join('\n')
                              : '点击检视 ' + card.name
                      }
                      aria-description={isDerivedRef ? '未入场派生参考卡，仅可检视，不可被响应或操作' : actionNotes.join('；') || undefined}
                      aria-label={hidden ? '暗置卡牌' : isDerivedRef ? `检视派生参考卡 ${card.name}` : `真实技能 ${card.name}`}
                    >
                      {hidden ? '暗置卡牌' : card.name}
                    </button>

                    {!hidden && !card.ownFaceDownSkill && card.colorTokenAttribute && (
                      <span
                        className="v3-color-token-badge"
                        data-attribute={card.colorTokenAttribute}
                        title={`【颜色】标记：${card.colorTokenAttribute}`}
                      >
                        颜色·{card.colorTokenAttribute}
                      </span>
                    )}
                    {!hidden && card.ownFaceDownSkill && <small className="v3-f05d-vcard__private-face">暗置·仅自己可见</small>}
                    {isMobileViewport && !hasActiveAction && !hidden && !isSpectator && (actionNotes.length > 0 || actionSet.unavailableReasonZh) && (
                      <span className="mt-reason">{actionNotes.includes('可在操作栏发动') ? '操作栏发动' : '不可用 · 详情'}</span>
                    )}
                    {hasActiveAction && (
                      <div className="v3-f05d-vcard__actions">
                        {actionSet.isSingleAction ? (
                          <button
                            type="button"
                            aria-pressed={actionSet.actions[0]!.category === 'select_target' ? isTargetSelected : undefined}
                            {...submitAttrs(actionSet.actions[0]!.action, hidden)}
                            className={`v3-f05d-skill-act-btn ${actionSet.actions[0]!.isPrimaryTone ? 'is-primary' : 'is-activate'}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (skillLongPress.consumeSuppressedClick()) return;
                              executeResolvedAction(card, actionSet.actions[0]!);
                            }}
                          >
                            {hidden ? privateActionLabel(actionSet.actions[0]!) : actionSet.actions[0]!.shortLabel}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="v3-f05d-skill-act-btn is-multi"
                            data-f05d-menu-trigger="true"
                            aria-haspopup="menu"
                            aria-expanded={isMenuOpen}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (skillLongPress.consumeSuppressedClick()) return;
                              clearHoverPreview();
                              const rect = e.currentTarget.getBoundingClientRect();
                              menuReturn.current = e.currentTarget;
                              setOpenMenu((prev) =>
                                prev?.targetKey === cid
                                  ? null
                                  : {
                                      targetKey: cid,
                                      anchorRect: {
                                        left: rect.left,
                                        top: rect.top,
                                        right: rect.right,
                                        bottom: rect.bottom,
                                      },
                                    },
                              );
                            }}
                          >
                            操作({actionSet.executableCount}) ▾
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {fanMetrics.isScrollDegraded && (
          <button
            type="button"
            className="v3-f05d-step-arrow is-right"
            aria-label="向右滚动技能牌"
            onClick={() => stepFanScroll(140)}
          >
            ›
          </button>
        )}
      </div>

      {/* Portal-Rendered Card-Anchored Multi-Action Menu (unified --v3-z-menu token, never clipped by siblings) */}
      {openMenu && activeMenuData && typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const hidden = isHiddenSecretCard(activeMenuData.card);
            const vw = typeof window !== 'undefined' ? window.innerWidth : 1920;
            const vh = typeof window !== 'undefined' ? window.innerHeight : 1080;
            const menuW = 224;
            const estimatedH = Math.min(320, 48 + activeMenuData.actions.length * 38);
            const placed = clampMenuPosition(
              openMenu.anchorRect,
              { width: menuW, height: estimatedH },
              { width: vw, height: vh },
              10,
              8,
            );
            return (
              <div
                ref={menuRoot}
                onKeyDown={event => menuKey(event, restoreMenu)}
                className="v3-f05d-action-menu"
                role="menu"
                aria-label={`${activeMenuData.title} 可用操作`}
                data-f05d-action-menu="true"
                style={{ left: `${placed.left}px`, top: `${placed.top}px`, width: `${menuW}px`, maxHeight: `${placed.maxHeight}px` }}
              >
                <div className="v3-f05d-action-menu__head">
                  <span className="v3-f05d-action-menu__title">{activeMenuData.title}</span>
                  <button
                    type="button"
                    className="v3-f05d-action-menu__close"
                    aria-label="关闭操作菜单"
                    onClick={restoreMenu}
                  >
                    ✕
                  </button>
                </div>
                <div className="v3-f05d-action-menu__list">
                  {activeMenuData.actions.map((resolved, index) => (
                    <button
                      key={resolved.key}
                      ref={resolved.key === openMenu.focusKey ? menuButton : undefined}
                      type="button"
                      role={resolved.category === 'select_target' ? 'menuitemcheckbox' : 'menuitem'}
                      aria-checked={resolved.category === 'select_target' ? Boolean(selectedTargetIds?.includes(activeMenuData.card.instanceId)) : undefined}
                      className={`v3-f05d-action-menu__item ${resolved.isPrimaryTone ? 'is-primary' : 'is-ability'}`}
                      {...submitAttrs(resolved.action, hidden)}
                      data-f05d-action-category={hidden ? undefined : resolved.category}
                      data-f05d-ability-id={hidden ? undefined : resolved.abilityId}
                      onClick={() => executeResolvedAction(activeMenuData.card, resolved)}
                    >
                      <span className="v3-f05d-action-menu__item-label">
                        {hidden ? privateActionLabel(resolved) + ' · 选项 ' + (index + 1) : tacticLabels?.get(resolved.key) ?? resolved.label}
                      </span>
                      {!hidden && <span className="v3-f05d-action-menu__item-tag">{resolved.shortLabel}</span>}
                    </button>
                  ))}
                  {!hidden && activeMenuData.unavailableReasonZh && (
                    <div className="v3-f05d-action-menu__diag">
                      {isMobileViewport ? '操作说明：' : '不可用原因：'}{activeMenuData.unavailableReasonZh}
                    </div>
                  )}
                  {!hidden && <button
                    type="button"
                    role="menuitem"
                    className="v3-f05d-action-menu__item is-inspect"
                    onClick={() => {
                      const targetCard = activeMenuData.card;
                      restoreMenu();
                      onInspectCard(targetCard);
                    }}
                  >
                    <span className="v3-f05d-action-menu__item-label">检视完整卡面</span>
                    <span className="v3-f05d-action-menu__item-tag">检视</span>
                  </button>}
                </div>
              </div>
            );
          })(),
          isMobileViewport && overlayRoot ? overlayRoot : document.body,
        )}

      <V3HoverCardPreview preview={liveHoverPreview} />
    </section>
  );
}
