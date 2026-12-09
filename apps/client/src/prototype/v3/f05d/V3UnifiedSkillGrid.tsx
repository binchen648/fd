import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FdImage } from '../../../components/FdImage';
import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';
import {
  resolveCardLegalActions,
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

export type SkillFilterTab = 'all' | 'servant' | 'master';

interface UnifiedSkillEntry {
  card: InspectableCard;
  group: 'servant' | 'master';
  meta: F05DSkillDisplayMeta;
}

export interface SkillFanLayoutMetrics {
  cardWidth: number;
  cardHeight: number;
  gapPx: number;
  overlapPx: number;
  /** True only when extreme card counts exceed >= 36px clickable strip and degrade to local scroll + step arrows. */
  isScrollDegraded: boolean;
}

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
  anchorRect: { left: number; top: number; right: number; bottom: number };
}

/**
 * F05-D.1 Column ④: Merged Single-Row Topbar + Single-Row Vertical Portrait Card Fan
 * + Unified Multi-Ability Anchored Action Menu (portal-rendered, live-revalidated).
 */
export function V3UnifiedSkillGrid({
  servantCard,
  masterCard,
  servantName,
  servantImageUrl,
  masterName,
  masterImageUrl,
  servantSkills,
  masterSkills,
  masterAttackCards,
  availableActions,
  isSpectator,
  onInspectCard,
  onDispatch,
  legalDecisionTargetSet,
  selectedTargetIds,
  onToggleTarget,
  playDiagnosticsByCardId,
}: {
  servantCard?: InspectableCard;
  masterCard?: InspectableCard;
  servantName?: string;
  servantImageUrl?: string;
  masterName?: string;
  masterImageUrl?: string;
  servantSkills: readonly InspectableCard[];
  masterSkills: readonly InspectableCard[];
  masterAttackCards: readonly InspectableCard[];
  availableActions: readonly ClientAvailableAction[];
  /** Kept optional for backward compatibility with callers; NOT used for frontend rule inference. */
  selfMana?: number;
  inActionPhase?: boolean;
  isSpectator: boolean;
  onInspectCard: (card: InspectableCard) => void;
  onDispatch: (action: ClientAvailableAction) => void;
  legalDecisionTargetSet?: ReadonlySet<string>;
  selectedTargetIds?: readonly string[];
  onToggleTarget?: (cardId: string) => void;
  /** Optional authoritative diagnostics from Runtime (PR #725 compatible when present). */
  playDiagnosticsByCardId?: ReadonlyMap<string, F05DPlayDiagnostic>;
}) {
  const [filter, setFilter] = useState<SkillFilterTab>('all');
  const [hoverPreview, setHoverPreview] = useState<HoverCardPreviewState | null>(null);
  const [openMenu, setOpenMenu] = useState<OpenActionMenuAnchor | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const isHoverOpenRef = useRef(false);
  const fanHostRef = useRef<HTMLDivElement | null>(null);
  const fanScrollRef = useRef<HTMLDivElement | null>(null);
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

  // Close anchored action menu or preview on Escape / outside pointerdown
  useEffect(() => {
    if (!openMenu) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-f05d-action-menu="true"]')) return;
      if (target?.closest('[data-f05d-menu-trigger="true"]')) return;
      setOpenMenu(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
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
    if (openMenu) return;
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
  }, [servantCard, servantImageUrl, servantName]);

  const resolvedMasterRoleCard = useMemo<InspectableCard | null>(() => {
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
  }, [masterCard, masterImageUrl, masterName]);

  const entries = useMemo<UnifiedSkillEntry[]>(() => {
    const seen = new Set<string>();
    const list: UnifiedSkillEntry[] = [];
    const pushEntry = (card: InspectableCard, group: 'servant' | 'master') => {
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
      list.push({ card, group, meta });
    };
    for (const card of servantSkills) pushEntry(card, 'servant');
    for (const card of masterAttackCards) pushEntry(card, 'master');
    for (const card of masterSkills) pushEntry(card, 'master');
    return list;
  }, [
    availableActions,
    isSpectator,
    legalDecisionTargetSet,
    masterAttackCards,
    masterSkills,
    playDiagnosticsByCardId,
    selectedTargetIds,
    servantSkills,
  ]);

  // Master pill native legal actions (associated without fabricating fake standalone cards)
  const masterPillNativeActions = useMemo<F05DResolvedCardAction[]>(() => {
    const list: F05DResolvedCardAction[] = [];
    if (resolvedMasterRoleCard) {
      const mainRes = resolveCardLegalActions(resolvedMasterRoleCard, availableActions, {
        isSpectator,
        isExhausted: false,
      });
      list.push(...mainRes.actions);
    }
    for (const entry of entries) {
      if (entry.card.masterSkillKind === 'native' && entry.meta.actionSet.executableCount > 0) {
        list.push(...entry.meta.actionSet.actions);
      }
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

  const visibleEntries = useMemo(() => {
    if (filter === 'all') return entries;
    return entries.filter((e) => e.group === filter);
  }, [entries, filter]);

  const fanMetrics = computeSkillFanLayout(fanWidth, visibleEntries.length, compactViewport);
  const isOverlapping = fanMetrics.overlapPx > 0;

  const executeResolvedAction = (card: InspectableCard, resolved: F05DResolvedCardAction) => {
    setOpenMenu(null);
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
      el.scrollBy({ left: delta, behavior: 'smooth' });
    } else {
      el.scrollLeft += delta;
    }
  };

  // Live-revalidated menu content derived directly from current entries / availableActions
  const activeMenuData = useMemo(() => {
    if (!openMenu) return null;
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
    return {
      card: found.card,
      title: found.card.name,
      actions: found.meta.actionSet.actions,
      unavailableReasonZh: found.meta.actionSet.unavailableReasonZh,
    };
  }, [entries, masterPillNativeActions, openMenu, resolvedMasterRoleCard]);

  // Auto-close menu if its target card disappeared after Runtime state update
  useEffect(() => {
    if (openMenu && !activeMenuData) {
      setOpenMenu(null);
    }
  }, [activeMenuData, openMenu]);

  return (
    <section
      className="v3-f05d-col v3-f05d-skills-col v3-wb-skills"
      aria-label="统一技能与宝具区"
      data-f05d-col="skill-grid"
    >
      {/* Merged Single-Row 28-30px Topbar: Left Segmented Tabs + Right Minimal Identity Pills */}
      <div className="v3-f05d-skills-topbar" data-f05d-skills-topbar="true">
        <div className="v3-f05d-skills-tabs" role="tablist" aria-label="技能分类过滤">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`v3-f05d-skill-tab ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            全部({entries.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'servant'}
            className={`v3-f05d-skill-tab ${filter === 'servant' ? 'is-active' : ''}`}
            onClick={() => setFilter('servant')}
          >
            从者({servantCount})
          </button>
          <button
            type="button"
            role="tab"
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
                data-f05d-role-card="master"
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

        {visibleEntries.length === 0 ? (
          <div className="v3-f05d-skills-empty">当前分类无可用技能</div>
        ) : (
          <div
            ref={fanScrollRef}
            className={`v3-f05d-skill-fan__track ${fanMetrics.isScrollDegraded ? 'is-scrollable' : ''}`}
            style={{ gap: `${fanMetrics.gapPx}px` }}
          >
            {visibleEntries.map(({ card, group, meta }, index) => {
              const cid = card.instanceId;
              const hidden = isHiddenSecretCard(card);
              const { actionSet } = meta;
              const hasActiveAction = actionSet.executableCount > 0;
              const isMenuOpen = openMenu?.targetKey === cid;
              const isLegalTarget = Boolean(legalDecisionTargetSet?.has(cid));
              const isTargetSelected = Boolean(selectedTargetIds?.includes(cid));

              return (
                <article
                  key={cid}
                  className={[
                    'v3-f05d-skill-card',
                    'is-vertical-card',
                    `is-${group}`,
                    meta.isNoblePhantasm ? 'is-np' : '',
                    hasActiveAction ? 'is-actionable' : 'is-quiet',
                    meta.isPassive ? 'is-passive' : '',
                    meta.isExhausted ? 'is-sealed' : '',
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
                  data-f05d-skill-card={cid}
                  data-f05d-skill-group={group}
                  data-f05d-skill-passive={meta.isPassive ? 'true' : 'false'}
                  data-f05d-skill-sealed={meta.isExhausted ? 'true' : 'false'}
                  data-f05d-action-count={actionSet.executableCount}
                  data-vfx-anchor={`card:${cid}`}
                  onMouseEnter={(e) => scheduleHoverOpen(e.currentTarget, card, meta)}
                  onMouseLeave={clearHoverPreview}
                  onClick={() => {
                    clearHoverPreview();
                    setOpenMenu(null);
                    onInspectCard(card);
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

                  {/* Exhausted/sealed stamp overlay in place */}
                  {meta.isExhausted && (
                    <div
                      className="v3-f05d-sealed-stamp"
                      aria-label="已封印"
                      data-testid={`sealed-badge-${cid}`}
                    >
                      已封印
                    </div>
                  )}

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
                        clearHoverPreview();
                        setOpenMenu(null);
                        onInspectCard(card);
                      }}
                      title={hidden ? '暗置卡牌' : `点击检视 ${card.name}`}
                      aria-label={hidden ? '暗置卡牌' : `真实技能 ${card.name}`}
                    >
                      {hidden ? '暗置卡牌' : card.name}
                    </button>

                    {hasActiveAction && (
                      <div className="v3-f05d-vcard__actions">
                        {actionSet.isSingleAction ? (
                          <button
                            type="button"
                            className={`v3-f05d-skill-act-btn ${actionSet.actions[0]!.isPrimaryTone ? 'is-primary' : 'is-activate'}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              executeResolvedAction(card, actionSet.actions[0]!);
                            }}
                          >
                            {actionSet.actions[0]!.shortLabel}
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
                              clearHoverPreview();
                              const rect = e.currentTarget.getBoundingClientRect();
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

      {/* Portal-Rendered Card-Anchored Multi-Action Menu (z-index 96, never clipped by siblings) */}
      {openMenu && activeMenuData && typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const vw = typeof window !== 'undefined' ? window.innerWidth : 1920;
            const menuW = 224;
            const margin = 10;
            const left = Math.max(
              margin,
              Math.min(vw - menuW - margin, openMenu.anchorRect.left + (openMenu.anchorRect.right - openMenu.anchorRect.left) / 2 - menuW / 2),
            );
            const bottom = Math.max(
              margin,
              (typeof window !== 'undefined' ? window.innerHeight : 1080) - openMenu.anchorRect.top + 8,
            );
            return (
              <div
                className="v3-f05d-action-menu"
                role="menu"
                aria-label={`${activeMenuData.title} 可用操作`}
                data-f05d-action-menu="true"
                style={{ left: `${Math.round(left)}px`, bottom: `${Math.round(bottom)}px`, width: `${menuW}px` }}
              >
                <div className="v3-f05d-action-menu__head">
                  <span className="v3-f05d-action-menu__title">{activeMenuData.title}</span>
                  <button
                    type="button"
                    className="v3-f05d-action-menu__close"
                    aria-label="关闭操作菜单"
                    onClick={() => setOpenMenu(null)}
                  >
                    ✕
                  </button>
                </div>
                <div className="v3-f05d-action-menu__list">
                  {activeMenuData.actions.map((resolved) => (
                    <button
                      key={resolved.key}
                      type="button"
                      role="menuitem"
                      className={`v3-f05d-action-menu__item ${resolved.isPrimaryTone ? 'is-primary' : 'is-ability'}`}
                      data-f05d-action-category={resolved.category}
                      data-f05d-ability-id={resolved.abilityId ?? ''}
                      onClick={() => executeResolvedAction(activeMenuData.card, resolved)}
                    >
                      <span className="v3-f05d-action-menu__item-label">{resolved.label}</span>
                      <span className="v3-f05d-action-menu__item-tag">{resolved.shortLabel}</span>
                    </button>
                  ))}
                  {activeMenuData.unavailableReasonZh && (
                    <div className="v3-f05d-action-menu__diag">
                      不可用原因：{activeMenuData.unavailableReasonZh}
                    </div>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="v3-f05d-action-menu__item is-inspect"
                    onClick={() => {
                      const targetCard = activeMenuData.card;
                      setOpenMenu(null);
                      onInspectCard(targetCard);
                    }}
                  >
                    <span className="v3-f05d-action-menu__item-label">检视完整卡面</span>
                    <span className="v3-f05d-action-menu__item-tag">检视</span>
                  </button>
                </div>
              </div>
            );
          })(),
          document.body,
        )}

      <V3HoverCardPreview preview={hoverPreview} />
    </section>
  );
}
