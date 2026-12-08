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

const HOVER_ENTER_DELAY_MS = 200;

/**
 * F05-D Rev2 Column ④: Role Card Showcase & Full-Face Skill Grid (27%–31% width).
 * - Pinned top row: Full Servant Card + Master Card (with attached native `卡面能力` chips & legal actions,
 *   never duplicating native abilities as fake standalone entity cards).
 * - Scrollable lower 2-column portrait card grid: Full-face Servant Skills, Noble Phantasms, and
 *   independent Master exclusive skill cards preserving original card art proportions.
 * - Read-only hover high-res preview (`pointer-events: none`, 200ms enter delay, instant swap, leave-to-close).
 * - Click separation: action buttons execute directly (`stopPropagation`); clicking card face opens full modal.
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
      // Instant swap when already open between sibling cards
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
      rulesSummaryZh: `${servantName ?? '从者'} 的从者主卡与固有职阶信息。下方展示全部从者技能牌与宝具。`,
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
      rulesSummaryZh: `${masterName ?? '御主'} 的御主主卡与卡面固有能力。独立御主专属技能牌在下方网格单独展示。`,
      imageUrl: masterImageUrl,
    };
  }, [masterCard, masterImageUrl, masterName]);

  const { standaloneEntries, masterNativeEntries } = useMemo(() => {
    const seen = new Set<string>();
    const standalone: UnifiedSkillEntry[] = [];
    const nativeList: UnifiedSkillEntry[] = [];

    const pushEntry = (card: InspectableCard, group: 'servant' | 'master') => {
      if (seen.has(card.instanceId)) return;
      seen.add(card.instanceId);
      const meta = resolveF05DSkillDisplayMeta(card, availableActions, {
        group,
        selfMana,
        inActionPhase,
        isSpectator,
      });
      if (group === 'master' && meta.isMasterNative) {
        nativeList.push({ card, group, meta });
      } else {
        standalone.push({ card, group, meta });
      }
    };

    for (const card of servantSkills) pushEntry(card, 'servant');
    for (const card of masterAttackCards) pushEntry(card, 'master');
    for (const card of masterSkills) pushEntry(card, 'master');

    return { standaloneEntries: standalone, masterNativeEntries: nativeList };
  }, [availableActions, inActionPhase, isSpectator, masterAttackCards, masterSkills, selfMana, servantSkills]);

  const servantCount = useMemo(
    () => standaloneEntries.filter((e) => e.group === 'servant').length,
    [standaloneEntries],
  );
  const masterCount = useMemo(
    () => standaloneEntries.filter((e) => e.group === 'master').length + masterNativeEntries.length,
    [masterNativeEntries.length, standaloneEntries],
  );
  const totalCount = standaloneEntries.length + masterNativeEntries.length;

  const visibleEntries = useMemo(() => {
    if (filter === 'all') return standaloneEntries;
    return standaloneEntries.filter((e) => e.group === filter);
  }, [filter, standaloneEntries]);

  const showServantRole = resolvedServantRoleCard !== null && (filter === 'all' || filter === 'servant');
  const showMasterRole = resolvedMasterRoleCard !== null && (filter === 'all' || filter === 'master');

  const renderRoleCard = (
    roleKind: 'servant' | 'master',
    card: InspectableCard,
    nativeAbilities: readonly UnifiedSkillEntry[],
  ) => {
    const hasActionableNative = nativeAbilities.some((n) => n.meta.hasLegalAction);
    return (
      <article
        key={roleKind}
        className={`v3-f05d-role-card is-${roleKind} ${hasActionableNative ? 'is-actionable' : ''}`}
        data-f05d-role-card={roleKind}
        data-vfx-anchor={roleKind === 'master' ? 'master-card' : 'servant-card'}
        onMouseEnter={(e) =>
          scheduleHoverOpen(
            e.currentTarget,
            card,
            undefined,
            roleKind === 'servant' ? '从者主卡' : '御主主卡',
          )
        }
        onMouseLeave={clearHoverPreview}
        onClick={() => {
          clearHoverPreview();
          onInspectCard(card);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            clearHoverPreview();
            onInspectCard(card);
          }
        }}
        aria-label={`检视${roleKind === 'servant' ? '从者' : '御主'}主卡 ${card.name}`}
      >
        <div className="v3-f05d-role-card__art">
          {card.imageUrl ? (
            <FdImage src={card.imageUrl} alt={card.name} className="v3-f05d-role-card__img" />
          ) : (
            <span className="v3-f05d-role-card__fallback" aria-hidden="true">
              {roleKind === 'servant' ? '从者' : '御主'}
            </span>
          )}
        </div>
        <div className="v3-f05d-role-card__info">
          <div className="v3-f05d-role-card__top">
            <span className={`v3-f05d-role-tag is-${roleKind}`}>
              {roleKind === 'servant' ? '从者卡' : '御主卡'}
            </span>
            <span className="v3-f05d-role-card__name" title={card.name}>
              {card.name}
            </span>
          </div>
          {roleKind === 'master' && nativeAbilities.length > 0 ? (
            <div className="v3-f05d-native-list" data-f05d-master-native-list="true">
              {nativeAbilities.map(({ card: nCard, meta: nMeta }) => {
                const nActivate = availableActions.find(
                  (a) =>
                    (a.backendCommand?.type === 'activate_ability' || a.kind === 'respond') &&
                    a.sourceCardInstanceId === nCard.instanceId,
                );
                return (
                  <div
                    key={nCard.instanceId}
                    className={`v3-f05d-native-chip ${nMeta.isPassive ? 'is-passive' : ''} ${nActivate ? 'is-ready' : ''}`}
                    data-f05d-native-ability={nCard.instanceId}
                    data-vfx-anchor={`card:${nCard.instanceId}`}
                    onMouseEnter={(e) => {
                      e.stopPropagation();
                      scheduleHoverOpen(e.currentTarget, nCard, nMeta, '御主卡面固有能力');
                    }}
                    onMouseLeave={clearHoverPreview}
                    onClick={(e) => {
                      e.stopPropagation();
                      clearHoverPreview();
                      onInspectCard(nCard);
                    }}
                  >
                    <span className="v3-f05d-native-chip__badge">
                      {nMeta.isPassive ? '卡面·被动' : nMeta.abilityKind === 'phase' ? '卡面·阶段' : '卡面能力'}
                    </span>
                    <span className="v3-f05d-native-chip__name" title={nCard.name}>
                      {nCard.name}
                    </span>
                    {!isSpectator && !nMeta.isExhausted && nActivate && (
                      <button
                        type="button"
                        className="v3-f05d-native-act-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearHoverPreview();
                          onDispatch(nActivate);
                        }}
                      >
                        发动
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="v3-f05d-role-card__sub">
              {roleKind === 'servant'
                ? `技能 / 宝具 ${servantCount} 张 · 悬停预览`
                : '悬停预览完整卡面 · 点击详阅'}
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <section
      className="v3-f05d-col v3-f05d-skills-col v3-wb-skills"
      aria-label="统一技能与宝具区"
      data-f05d-col="skill-grid"
    >
      <div className="v3-f05d-skills-head">
        <div className="v3-f05d-skills-tabs" role="tablist" aria-label="技能分类过滤">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`v3-f05d-skill-tab ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            全部 ({totalCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'servant'}
            className={`v3-f05d-skill-tab ${filter === 'servant' ? 'is-active' : ''}`}
            onClick={() => setFilter('servant')}
          >
            从者 ({servantCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'master'}
            className={`v3-f05d-skill-tab ${filter === 'master' ? 'is-active' : ''}`}
            onClick={() => setFilter('master')}
          >
            御主 ({masterCount})
          </button>
        </div>
      </div>

      {/* Pinned Top Role Cards Row (Servant Card + Master Card) */}
      {(showServantRole || showMasterRole) && (
        <div
          className={`v3-f05d-role-header ${showServantRole && showMasterRole ? 'is-dual' : 'is-single'}`}
          data-f05d-role-header="true"
        >
          {showServantRole && resolvedServantRoleCard && renderRoleCard('servant', resolvedServantRoleCard, [])}
          {showMasterRole && resolvedMasterRoleCard && renderRoleCard('master', resolvedMasterRoleCard, masterNativeEntries)}
        </div>
      )}

      {/* Scrollable 2-Column Full-Face Portrait Skill & NP Grid */}
      <div className="v3-f05d-skills-grid" data-f05d-skill-grid="true">
        {visibleEntries.length === 0 ? (
          <div className="v3-f05d-skills-empty">
            {filter === 'master' && masterNativeEntries.length > 0
              ? '当前御主能力均印于上方御主卡面'
              : '当前分类无独立技能牌'}
          </div>
        ) : (
          visibleEntries.map(({ card, group, meta }) => {
            const cid = card.instanceId;
            const { faceUp, faceDown, hasDualMode } = resolveCardStageActions(availableActions, cid);
            const activateAction = availableActions.find(
              (a) =>
                (a.backendCommand?.type === 'activate_ability' || a.kind === 'respond') &&
                a.sourceCardInstanceId === cid,
            );
            const isLegalTarget = Boolean(legalDecisionTargetSet?.has(cid));
            const isTargetSelected = Boolean(selectedTargetIds?.includes(cid));
            const isPlayableServantSkill =
              group === 'servant' && card.playKind !== 'ability_only' && !meta.isExhausted && !meta.isPassive;
            const showBelowEightManaDisabled =
              !isSpectator &&
              isPlayableServantSkill &&
              !faceUp &&
              !faceDown &&
              !activateAction &&
              inActionPhase &&
              selfMana < 8;

            return (
              <article
                key={cid}
                className={[
                  'v3-f05d-skill-card',
                  'is-portrait',
                  `is-${group}`,
                  meta.isNoblePhantasm ? 'is-np' : '',
                  meta.hasLegalAction ? 'is-actionable' : '',
                  meta.isPassive ? 'is-passive' : '',
                  meta.isExhausted ? 'is-sealed' : '',
                  isLegalTarget ? 'is-legal-target' : '',
                  isTargetSelected ? 'is-target-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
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
                <div className="v3-f05d-skill-card__face">
                  {card.imageUrl ? (
                    <FdImage src={card.imageUrl} alt={card.name} className="v3-f05d-skill-card__img" />
                  ) : (
                    <div className="v3-f05d-skill-card__art-fallback">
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

                  {/* Top-right semantic role badge (宝具 / 被动 / 阶段 / 响应 / 升华技) */}
                  {meta.roleBadge && (
                    <span
                      className={`v3-f05d-skill-role-badge is-${meta.isNoblePhantasm ? 'np' : meta.abilityKind}`}
                    >
                      {meta.roleBadge}
                    </span>
                  )}

                  {/* Exhausted/sealed stamp overlay */}
                  {meta.isExhausted && (
                    <div
                      className="v3-f05d-sealed-stamp"
                      aria-label="已封印"
                      data-testid={`sealed-badge-${cid}`}
                    >
                      已封印
                    </div>
                  )}
                </div>

                {/* Footer bar: card name + direct Runtime-authorized action buttons */}
                <div className="v3-f05d-skill-card__footer">
                  <button
                    type="button"
                    className="v3-f05d-skill-card__title-btn"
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

                  <div className="v3-f05d-skill-card__actions">
                    {!meta.isExhausted && !isSpectator && (
                      <>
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
                            {card.requiredAdditionalPlay ? '追加' : '加入攻击区'}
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
                        ) : showBelowEightManaDisabled ? (
                          <button
                            type="button"
                            className="v3-f05d-skill-act-btn is-disabled"
                            disabled
                            onClick={(e) => e.stopPropagation()}
                            title={`当前魔力 ${selfMana}，从者技能牌需要魔力达到 8 蓝才可打出`}
                          >
                            需8蓝
                          </button>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      <V3HoverCardPreview preview={hoverPreview} />
    </section>
  );
}
