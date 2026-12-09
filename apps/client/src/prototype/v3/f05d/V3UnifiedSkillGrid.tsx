import { useEffect, useMemo, useRef, useState } from 'react';
import { FdImage } from '../../../components/FdImage';
import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';
import { resolveCardStageActions } from '../live-attack-workspace';
import {
  isCardExhaustedForMatch,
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
}

const HOVER_ENTER_DELAY_MS = 200;

/**
 * Pure width-driven single-row vertical card fan layout for Column ④.
 * - Spacious (e.g. 3–4 cards): 8px gap, 0 overlap.
 * - Crowded (e.g. 6+ cards): dynamic negative margin-left overlap, zero scrollbar.
 */
export function computeSkillFanLayout(
  containerWidth: number,
  cardCount: number,
  compactViewport = false,
): SkillFanLayoutMetrics {
  const cardWidth = compactViewport ? 92 : 108;
  const cardHeight = compactViewport ? 120 : 158;
  if (cardCount <= 1 || containerWidth <= 0) {
    return { cardWidth, cardHeight, gapPx: 8, overlapPx: 0 };
  }
  const usable = Math.max(160, containerWidth - 4);
  const spaciousNeed = cardCount * cardWidth + (cardCount - 1) * 8;
  if (spaciousNeed <= usable) {
    return { cardWidth, cardHeight, gapPx: 8, overlapPx: 0 };
  }
  const neededStep = (usable - cardWidth) / (cardCount - 1);
  const clampedStep = Math.max(24, Math.min(cardWidth, neededStep));
  const overlapPx = Math.ceil(cardWidth - clampedStep);
  return { cardWidth, cardHeight, gapPx: 0, overlapPx };
}

function shortIdentityName(name: string): string {
  const head = name.split(/[·・]/)[0] ?? name;
  return head.length > 5 ? `${head.slice(0, 5)}` : head;
}

/**
 * F05-D Column ④: Single-Row Topbar + Single-Row Vertical Portrait Skill Card Fan.
 * - Topbar (28–30px): left compact segmented tabs `全部(N) / 从者(N) / 御主(N)`;
 *   right two minimal identity pills (`从者·XXX`, `御主·XXX`) with hover preview & click inspector.
 * - Single-row standard portrait cards (108×158px desktop, 92×142px at 1280×720):
 *   full-bleed top-aligned artwork, top-left authoritative cost/power pips, top-right type badge,
 *   bottom dark gradient scrim with name + compact action button ONLY when actionable in Runtime.
 * - Dynamic spacing/overlap via ResizeObserver (zero vertical/horizontal scrollbars).
 * - Preserves read-only 200ms hover preview (`pointer-events: none`) & click-to-modal separation.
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
  selfMana,
  inActionPhase,
  isSpectator,
  onInspectCard,
  onDispatch,
  legalDecisionTargetSet,
  selectedTargetIds,
  onToggleTarget,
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
  selfMana: number;
  inActionPhase: boolean;
  isSpectator: boolean;
  onInspectCard: (card: InspectableCard) => void;
  onDispatch: (action: ClientAvailableAction) => void;
  legalDecisionTargetSet?: ReadonlySet<string>;
  selectedTargetIds?: readonly string[];
  onToggleTarget?: (cardId: string) => void;
}) {
  const [filter, setFilter] = useState<SkillFilterTab>('all');
  const [hoverPreview, setHoverPreview] = useState<HoverCardPreviewState | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const isHoverOpenRef = useRef(false);
  const fanHostRef = useRef<HTMLDivElement | null>(null);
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
  ) => {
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
    if (isHoverOpenRef.current) {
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
      rulesSummaryZh: `${servantName ?? '从者'} 的从者主卡与固有职阶信息。`,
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
      rulesSummaryZh: `${masterName ?? '御主'} 的御主主卡与卡面固有能力。`,
      imageUrl: masterImageUrl,
    };
  }, [masterCard, masterImageUrl, masterName]);

  const entries = useMemo<UnifiedSkillEntry[]>(() => {
    const seen = new Set<string>();
    const list: UnifiedSkillEntry[] = [];
    const pushEntry = (card: InspectableCard, group: 'servant' | 'master') => {
      if (seen.has(card.instanceId)) return;
      seen.add(card.instanceId);
      const meta = resolveF05DSkillDisplayMeta(card, availableActions, {
        group,
        selfMana,
        inActionPhase,
        isSpectator,
      });
      list.push({ card, group, meta });
    };
    for (const card of servantSkills) pushEntry(card, 'servant');
    for (const card of masterAttackCards) pushEntry(card, 'master');
    for (const card of masterSkills) pushEntry(card, 'master');
    return list;
  }, [availableActions, inActionPhase, isSpectator, masterAttackCards, masterSkills, selfMana, servantSkills]);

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
                onMouseLeave={clearHoverPreview}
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
                className="v3-f05d-id-pill is-master"
                data-f05d-role-card="master"
                data-vfx-anchor="master-card"
                title={`御主·${resolvedMasterRoleCard.name}`}
                aria-label={`检视御主主卡 ${resolvedMasterRoleCard.name}`}
                onMouseEnter={(e) =>
                  scheduleHoverOpen(e.currentTarget, resolvedMasterRoleCard, undefined, '御主主卡')
                }
                onMouseLeave={clearHoverPreview}
                onClick={() => {
                  clearHoverPreview();
                  onInspectCard(resolvedMasterRoleCard);
                }}
              >
                御主·{shortIdentityName(resolvedMasterRoleCard.name)}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Single-Row Vertical Portrait Standard Card Fan (Zero Scrollbars) */}
      <div
        ref={fanHostRef}
        className={`v3-f05d-skill-fan ${isOverlapping ? 'is-overlapping' : 'is-spacious'}`}
        data-f05d-skill-grid="true"
        data-f05d-skill-overlap={fanMetrics.overlapPx}
      >
        {visibleEntries.length === 0 ? (
          <div className="v3-f05d-skills-empty">当前分类无可用技能</div>
        ) : (
          <div
            className="v3-f05d-skill-fan__track"
            style={{ gap: `${fanMetrics.gapPx}px` }}
          >
            {visibleEntries.map(({ card, group, meta }, index) => {
              const cid = card.instanceId;
              const { faceUp, faceDown, hasDualMode } = resolveCardStageActions(availableActions, cid);
              const activateAction = availableActions.find(
                (a) =>
                  (a.backendCommand?.type === 'activate_ability' || a.kind === 'respond') &&
                  a.sourceCardInstanceId === cid,
              );
              const isLegalTarget = Boolean(legalDecisionTargetSet?.has(cid));
              const isTargetSelected = Boolean(selectedTargetIds?.includes(cid));
              const hasActiveAction =
                !meta.isExhausted && !isSpectator && Boolean(faceUp || faceDown || activateAction);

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
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    width: `${fanMetrics.cardWidth}px`,
                    height: `${fanMetrics.cardHeight}px`,
                    marginLeft: index === 0 ? '0px' : `${-fanMetrics.overlapPx}px`,
                    zIndex: 5 + index,
                  }}
                  data-f05d-skill-card={cid}
                  data-f05d-skill-group={group}
                  data-f05d-skill-passive={meta.isPassive ? 'true' : 'false'}
                  data-f05d-skill-sealed={meta.isExhausted ? 'true' : 'false'}
                  data-vfx-anchor={`card:${cid}`}
                  onMouseEnter={(e) => scheduleHoverOpen(e.currentTarget, card, meta)}
                  onMouseLeave={clearHoverPreview}
                  onClick={() => {
                    clearHoverPreview();
                    if (isLegalTarget && onToggleTarget) {
                      onToggleTarget(cid);
                      return;
                    }
                    onInspectCard(card);
                  }}
                >
                  {/* Full-bleed vertical portrait card artwork */}
                  {card.imageUrl ? (
                    <FdImage src={card.imageUrl} alt={card.name} className="v3-f05d-vcard__art" />
                  ) : (
                    <div className="v3-f05d-vcard__fallback">
                      <span>{group === 'master' ? '御主' : '技能'}</span>
                    </div>
                  )}

                  {/* Top-left authoritative cost/power pips ONLY when applicable */}
                  {(meta.manaCostLabel || meta.powerLabel) && (
                    <div className="v3-f05d-skill-card__pips" data-f05d-card-pips={cid}>
                      {meta.manaCostLabel && (
                        <span className="v3-f05d-skill-pip is-cost">{meta.manaCostLabel}</span>
                      )}
                      {meta.powerLabel && (
                        <span className="v3-f05d-skill-pip is-power">{meta.powerLabel}</span>
                      )}
                    </div>
                  )}

                  {/* Top-right semantic type badge (宝具 / 阶段 / 响应 / 御主 / 被动) */}
                  {meta.roleBadge && (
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

                  {/* Bottom dark gradient scrim: card name + compact quick action button ONLY when actionable */}
                  <div className="v3-f05d-vcard__scrim">
                    <button
                      type="button"
                      className="v3-f05d-vcard__name-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        clearHoverPreview();
                        onInspectCard(card);
                      }}
                      title={`点击检视 ${card.name}`}
                      aria-label={`真实技能 ${card.name}`}
                    >
                      {card.name}
                    </button>

                    {hasActiveAction && (
                      <div className="v3-f05d-vcard__actions">
                        {hasDualMode && faceUp && faceDown ? (
                          <>
                            <button
                              type="button"
                              className="v3-f05d-skill-act-btn is-primary"
                              onClick={(e) => {
                                e.stopPropagation();
                                clearHoverPreview();
                                onDispatch(faceUp);
                              }}
                            >
                              明置
                            </button>
                            <button
                              type="button"
                              className="v3-f05d-skill-act-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                clearHoverPreview();
                                onDispatch(faceDown);
                              }}
                            >
                              暗置
                            </button>
                          </>
                        ) : (faceUp ?? faceDown) ? (
                          <button
                            type="button"
                            className="v3-f05d-skill-act-btn is-primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              clearHoverPreview();
                              onDispatch((faceUp ?? faceDown)!);
                            }}
                          >
                            {card.requiredAdditionalPlay ? '+追加' : '发动'}
                          </button>
                        ) : activateAction ? (
                          <button
                            type="button"
                            className="v3-f05d-skill-act-btn is-activate"
                            onClick={(e) => {
                              e.stopPropagation();
                              clearHoverPreview();
                              onDispatch(activateAction);
                            }}
                          >
                            {meta.abilityKind === 'response' ? '响应' : '发动'}
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <V3HoverCardPreview preview={hoverPreview} />
    </section>
  );
}
