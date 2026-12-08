import { useMemo, useState } from 'react';
import { FdImage } from '../../../components/FdImage';
import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';
import { resolveAuthoritativeCardManaCost } from '../f05b/f05b-types';
import { resolveCardStageActions } from '../live-attack-workspace';

export type SkillFilterTab = 'all' | 'servant' | 'master';

interface UnifiedSkillEntry {
  card: InspectableCard;
  group: 'servant' | 'master';
}

export function isCardExhaustedForMatch(card: InspectableCard): boolean {
  return (
    card.playLifecycle === 'exhausted_for_match' &&
    (!card.abilityUsageStates?.length ||
      card.abilityUsageStates.every((u) => u.state === 'exhausted_for_match'))
  );
}

/**
 * F05-D Column ④: Unified Skill & Noble Phantasm Adaptive Grid (248px–350px).
 * - Unifies Servant Skills, Master Skills, Noble Phantasms, and Master Attack Cards
 *   into one compact horizontal card component.
 * - Adaptive 1–2 column CSS Grid (`repeat(auto-fit, minmax(156px, 1fr))`).
 * - Filter tabs: `全部 (N)` / `从者` / `御主`.
 * - Thumbnail/name click ALWAYS opens full card inspection; action button directly executes
 *   Runtime-authorized actions without conflicting with inspection.
 * - Exhausted/sealed skills stay in place, desaturated, marked `已封印`, inspectable, with no action button.
 */
export function V3UnifiedSkillGrid({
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

  const entries = useMemo<UnifiedSkillEntry[]>(() => {
    const seen = new Set<string>();
    const list: UnifiedSkillEntry[] = [];
    for (const card of servantSkills) {
      if (seen.has(card.instanceId)) continue;
      seen.add(card.instanceId);
      list.push({ card, group: 'servant' });
    }
    for (const card of masterAttackCards) {
      if (seen.has(card.instanceId)) continue;
      seen.add(card.instanceId);
      list.push({ card, group: 'master' });
    }
    for (const card of masterSkills) {
      if (seen.has(card.instanceId)) continue;
      seen.add(card.instanceId);
      list.push({ card, group: 'master' });
    }
    return list;
  }, [servantSkills, masterAttackCards, masterSkills]);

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
            全部 ({entries.length})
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

      <div className="v3-f05d-skills-grid" data-f05d-skill-grid="true">
        {visibleEntries.length === 0 ? (
          <div className="v3-f05d-skills-empty">当前分类无可用技能</div>
        ) : (
          visibleEntries.map(({ card, group }) => {
            const cid = card.instanceId;
            const exhausted = isCardExhaustedForMatch(card);
            const { faceUp, faceDown, hasDualMode } = resolveCardStageActions(availableActions, cid);
            const activateAction = availableActions.find(
              (a) =>
                a.backendCommand?.type === 'activate_ability' &&
                a.sourceCardInstanceId === cid,
            );
            const manaCost = resolveAuthoritativeCardManaCost(card);
            const hasPower = card.power !== undefined && card.power !== '';
            const isNoblePhantasm = Boolean(card.keywords?.includes('宝具'));
            const isLegalTarget = Boolean(legalDecisionTargetSet?.has(cid));
            const isTargetSelected = Boolean(selectedTargetIds?.includes(cid));
            const isPlayableServantSkill =
              group === 'servant' && card.playKind !== 'ability_only' && !exhausted;
            const showBelowEightManaDisabled =
              !isSpectator &&
              isPlayableServantSkill &&
              !faceUp &&
              !faceDown &&
              !activateAction &&
              inActionPhase &&
              selfMana < 8;

            const hoverSummary = [
              card.name,
              manaCost !== undefined ? `费 ${manaCost}` : null,
              hasPower ? `威 ${card.power}` : null,
              card.rulesSummaryZh ? card.rulesSummaryZh.slice(0, 72) : null,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <article
                key={cid}
                data-card-id={cid}
                data-skill-group={group}
                data-skill-sealed={exhausted ? 'true' : 'false'}
                className={[
                  'v3-f05d-skill-card',
                  `is-${group}`,
                  exhausted ? 'is-sealed' : '',
                  isNoblePhantasm ? 'is-np' : '',
                  isLegalTarget ? 'is-legal-decision-target' : '',
                  isTargetSelected ? 'is-decision-target-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <button
                  type="button"
                  className="v3-f05d-skill-card__inspect"
                  aria-label={`真实技能 ${card.name}`}
                  title={hoverSummary}
                  onClick={() => {
                    if (isLegalTarget && onToggleTarget) {
                      onToggleTarget(cid);
                      return;
                    }
                    onInspectCard(card);
                  }}
                >
                  <span className="v3-f05d-skill-card__thumb">
                    {card.imageUrl ? (
                      <FdImage src={card.imageUrl} alt={card.name} />
                    ) : (
                      <span className="v3-f05d-skill-card__thumb-fallback" aria-hidden="true">
                        {group === 'master' ? '御' : '技'}
                      </span>
                    )}
                  </span>

                  <span className="v3-f05d-skill-card__info">
                    <span className="v3-f05d-skill-card__name">{card.name}</span>
                    <span className="v3-f05d-skill-card__meta">
                      {manaCost !== undefined && (
                        <span className="v3-f05d-skill-pip is-cost">费{manaCost}</span>
                      )}
                      {hasPower && (
                        <span className="v3-f05d-skill-pip is-power">威{card.power}</span>
                      )}
                      {isNoblePhantasm && <span className="v3-f05d-skill-pip is-np">宝具</span>}
                      {card.requiredAdditionalPlay && (
                        <span className="v3-f05d-skill-pip is-add">追加</span>
                      )}
                    </span>
                  </span>
                </button>

                <div className="v3-f05d-skill-card__actions">
                  {exhausted ? (
                    <span className="v3-f05d-sealed-badge" data-testid={`sealed-badge-${cid}`}>
                      已封印
                    </span>
                  ) : isSpectator ? null : hasDualMode ? (
                    <>
                      <button
                        type="button"
                        className="v3-f05d-skill-act-btn is-primary"
                        onClick={() => faceUp && onDispatch(faceUp)}
                      >
                        明置
                      </button>
                      <button
                        type="button"
                        className="v3-f05d-skill-act-btn"
                        onClick={() => faceDown && onDispatch(faceDown)}
                      >
                        暗置
                      </button>
                    </>
                  ) : faceUp ? (
                    <button
                      type="button"
                      className="v3-f05d-skill-act-btn is-primary"
                      onClick={() => onDispatch(faceUp)}
                    >
                      {card.requiredAdditionalPlay ? '追加' : '加入攻击区'}
                    </button>
                  ) : faceDown ? (
                    <button
                      type="button"
                      className="v3-f05d-skill-act-btn"
                      onClick={() => onDispatch(faceDown)}
                    >
                      暗置
                    </button>
                  ) : activateAction ? (
                    <button
                      type="button"
                      className="v3-f05d-skill-act-btn is-activate"
                      onClick={() => onDispatch(activateAction)}
                    >
                      发动
                    </button>
                  ) : showBelowEightManaDisabled ? (
                    <button
                      type="button"
                      aria-disabled="true"
                      className="v3-f05d-skill-act-btn is-disabled"
                      title={`发动从者技能需至少 8 魔力（当前 ${selfMana}）`}
                    >
                      需8蓝
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
