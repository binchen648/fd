import { FdImage } from '../../components/FdImage';
import React, { useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  resolveProjectedCardVisibility,
  V3_RUNTIME_CAPABILITY_MAP,
  type V3ProjectedCard,
  type V3ScenarioId,
  type V3TimelineEntry,
} from './v3-contracts';
import { buildV3PrototypeViewModel } from './v3-fixture-provider';
import {
  derivePlayCommitSummary,
  INITIAL_PLAY_COMMIT_STATE,
  playCommitReducer,
} from './play-commit-state';
import { V3TopRitualBar } from './V3TopRitualBar';
import { V3MoonCellSatellite } from './V3MoonCellSatellite';
import { V3LocationPortraitCard } from './V3LocationPortraitCard';
import { V3RightActionTimeline } from './V3RightActionTimeline';
import { PlayCommitWorkspace } from './PlayCommitWorkspace';
import { AbilityTargetPicker } from './AbilityTargetPicker';
import { V3CardInspectorPortal } from './V3CardInspectorPortal';
import { V3CombatSpotlight } from './V3CombatSpotlight';
import { MovementCostDiamond, TarotCardBackSvg } from './V3SvgOrnaments';
import './v3-tokens.css';
import './v3-table.css';

const SCENARIOS: Array<{ id: V3ScenarioId; label: string }> = [
  { id: 'standard-4', label: '常规四地' },
  { id: 'moon-cell-5', label: '月杯激活 (4+1)' },
  { id: 'seven-melee-shinto', label: '七人同地·新都' },
];

export function V3ArcaneTablePrototype() {
  const [scenarioId, setScenarioId] = useState<V3ScenarioId>('moon-cell-5');
  const [simulatedMana, setSimulatedMana] = useState<number>(8);
  const [commitState, dispatchCommit] = useReducer(playCommitReducer, INITIAL_PLAY_COMMIT_STATE);

  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null);
  const [spotlightLocId, setSpotlightLocId] = useState<string | null>(null);
  const [logCollapsed, setLogCollapsed] = useState(false);
  const [commitFlashLocId, setCommitFlashLocId] = useState<string | null>(null);
  const [inspected, setInspected] = useState<{
    card: V3ProjectedCard;
    contextLabel?: string;
  } | null>(null);

  // Prototype visual simulation overlays (explicitly PROTOTYPE_FIXTURE, never production Runtime)
  const [playedCardIds, setPlayedCardIds] = useState<string[]>([]);
  const [extraPublicCards, setExtraPublicCards] = useState<Record<string, V3ProjectedCard[]>>({});
  const [extraTimeline, setExtraTimeline] = useState<V3TimelineEntry[]>([]);
  const submitTimerRef = useRef<number | null>(null);

  const baseModel = useMemo(() => buildV3PrototypeViewModel(scenarioId), [scenarioId]);

  const model = useMemo(() => {
    const seatsWithMana = baseModel.seats.map((seat) =>
      seat.isSelf ? { ...seat, mana: simulatedMana } : seat,
    );
    const remainingHand = baseModel.selfHand.filter(
      (card) => !playedCardIds.includes(card.instanceId),
    );
    const mergedPublicCards: Record<string, V3ProjectedCard[]> = {
      ...baseModel.publicCardsByPlayer,
    };
    for (const [playerId, cards] of Object.entries(extraPublicCards)) {
      mergedPublicCards[playerId] = [...(mergedPublicCards[playerId] ?? []), ...cards];
    }
    return {
      ...baseModel,
      seats: seatsWithMana,
      selfHand: remainingHand,
      publicCardsByPlayer: mergedPublicCards,
      timeline: [...extraTimeline, ...baseModel.timeline],
    };
  }, [baseModel, extraPublicCards, extraTimeline, playedCardIds, simulatedMana]);

  const seatsById = useMemo(
    () => new Map(model.seats.map((seat) => [seat.id, seat])),
    [model.seats],
  );
  const selfSeat = useMemo(
    () => model.seats.find((seat) => seat.isSelf) ?? model.seats[0]!,
    [model.seats],
  );

  const allLocations = useMemo(
    () => [
      ...model.groundLocations,
      ...(model.satelliteLocation ? [model.satelliteLocation] : []),
    ],
    [model.groundLocations, model.satelliteLocation],
  );

  const activeLocationIds = useMemo(
    () => new Set(allLocations.map((loc) => loc.id)),
    [allLocations],
  );
  const locationNamesById = useMemo(
    () => new Map(allLocations.map((loc) => [loc.id, loc.name])),
    [allLocations],
  );

  const commitSummary = useMemo(
    () => derivePlayCommitSummary(commitState, selfSeat.mana, activeLocationIds),
    [activeLocationIds, commitState, selfSeat.mana],
  );

  const activeTargetEntry =
    commitState.activeTargetSlotIndex !== null
      ? commitState.slots[commitState.activeTargetSlotIndex]
      : null;

  const legalTargetLocationIds = useMemo(() => {
    if (!activeTargetEntry) return new Set<string>();
    const raw = activeTargetEntry.card.abilityMeta?.legalTargetLocationIds ?? [];
    return new Set(raw.filter((id) => activeLocationIds.has(id)));
  }, [activeLocationIds, activeTargetEntry]);

  const legalTargetLocationNames = useMemo(
    () =>
      [...legalTargetLocationIds].map(
        (id) => locationNamesById.get(id) ?? id,
      ),
    [legalTargetLocationIds, locationNamesById],
  );

  const isSelectingTarget = commitState.activeTargetSlotIndex !== null;

  const spotlightLocation = useMemo(
    () => allLocations.find((loc) => loc.id === spotlightLocId) ?? null,
    [allLocations, spotlightLocId],
  );
  const expandedSeat = expandedPlayerId ? seatsById.get(expandedPlayerId) ?? null : null;
  const hasGroundEngagedBattle = model.groundLocations.some((loc) => loc.isEngagedBattle);

  const handleResetDemo = (nextScenario?: V3ScenarioId) => {
    if (submitTimerRef.current !== null) {
      window.clearTimeout(submitTimerRef.current);
      submitTimerRef.current = null;
    }
    if (nextScenario) setScenarioId(nextScenario);
    dispatchCommit({ type: 'CLEAR_ALL' });
    setExpandedPlayerId(null);
    setSpotlightLocId(null);
    setPlayedCardIds([]);
    setExtraPublicCards({});
    setExtraTimeline([]);
    setCommitFlashLocId(null);
  };

  const handleCommitDualPlay = () => {
    if (!commitSummary.canCommit) return;
    const [slotA, slotB] = commitState.slots;
    if (!slotA || !slotB) return;

    dispatchCommit({ type: 'START_SUBMIT' });

    const commitLocId =
      slotA.targetLocationId ?? slotB.targetLocationId ?? selfSeat.locationId ?? 'shinto';
    const commitLocName = locationNamesById.get(commitLocId) ?? '新都';
    const now = Date.now();

    const deployedCards: V3ProjectedCard[] = [slotA, slotB].map((entry, i) => ({
      ...entry.card,
      instanceId: `sim-commit-${now}-${i}`,
      zone: 'attack_area',
      boardLocationId: commitLocId,
      publiclyVisible: true,
      faceDown: false,
      dataSource: 'PROTOTYPE_FIXTURE',
    }));

    const activatedAbilities = [slotA, slotB]
      .filter((entry) => entry.abilityActivation === 'on')
      .map((entry) => {
        const targetText = entry.targetLocationId
          ? `（目标：${locationNamesById.get(entry.targetLocationId) ?? entry.targetLocationId}）`
          : '';
        return `${entry.card.abilityMeta?.label ?? '阶段能力'}${targetText}`;
      });

    const summaryLine =
      `[原型模拟] 一次性打出「${slotA.card.name}」+「${slotB.card.name}」` +
      (activatedAbilities.length > 0
        ? ` · 发动能力：${activatedAbilities.join('、')}`
        : ' · 未发动可选能力') +
      `（预估威力 ${commitSummary.powerPreview.estimatedTotal}）`;

    const finalize = () => {
      setPlayedCardIds((prev) => [
        ...prev,
        ...(slotA.source === 'hand' ? [slotA.card.instanceId] : []),
        ...(slotB.source === 'hand' ? [slotB.card.instanceId] : []),
      ]);
      setExtraPublicCards((prev) => ({
        ...prev,
        [selfSeat.id]: [...(prev[selfSeat.id] ?? []), ...deployedCards],
      }));
      setExtraTimeline((prev) => [
        {
          stableEventId: `sim-dual-commit-${now}`,
          round: model.round,
          phaseLabel: model.phaseLabel,
          actorPlayerId: selfSeat.id,
          actorName: `你（${selfSeat.masterName}）`,
          actorAvatarUrl: selfSeat.masterImageUrl,
          locationName: commitLocName,
          summary: summaryLine,
          kind: activatedAbilities.length > 0 ? 'skill' : 'play_public',
          card: deployedCards[0],
          dataSource: 'PROTOTYPE_FIXTURE',
        },
        ...prev,
      ]);
      setCommitFlashLocId(commitLocId);
      setLogCollapsed(false);
      dispatchCommit({ type: 'FINISH_SUBMIT' });
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || typeof window === 'undefined') {
      finalize();
    } else {
      submitTimerRef.current = window.setTimeout(() => {
        submitTimerRef.current = null;
        finalize();
      }, 240);
    }
  };

  const handleInspectCard = (card: V3ProjectedCard, contextLabel?: string) => {
    setInspected({ card, contextLabel });
  };

  return (
    <div
      className="v3-table-root"
      data-prototype-version="v3.1.1-f03"
      data-scenario={scenarioId}
      data-commit-phase={commitSummary.phase}
      data-capability-count={V3_RUNTIME_CAPABILITY_MAP.length}
    >
      {/* Unobtrusive floating prototype scenario & mana switcher */}
      <div className="v3-proto-switcher" role="toolbar" aria-label="F03 原型场景与魔力门槛测试切换">
        <span className="v3-proto-switcher__tag">PROTOTYPE_FIXTURE · F03</span>
        {SCENARIOS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`v3-proto-switcher__btn ${scenarioId === item.id ? 'is-active' : ''}`}
            onClick={() => handleResetDemo(item.id)}
            aria-pressed={scenarioId === item.id}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          className={`v3-proto-switcher__btn ${simulatedMana === 6 ? 'is-warning-active' : ''}`}
          onClick={() => setSimulatedMana((prev) => (prev >= 8 ? 6 : 8))}
          aria-label={`切换模拟魔力（当前 ${simulatedMana}/12）`}
          title="切换 8/12（满足技能门槛）与 6/12（魔力不足测试）"
        >
          魔力 {simulatedMana}/12
        </button>
        <button
          type="button"
          className="v3-proto-switcher__btn"
          onClick={() => handleResetDemo()}
          title="重置本轮原型交互演示"
        >
          ↺ 重置
        </button>
      </div>

      {/* 1. Top Ritual Bar (All 7 Seats Simultaneously Visible) */}
      <V3TopRitualBar
        model={model}
        onInspectCard={handleInspectCard}
        onSelectSeat={(seatId) => setExpandedPlayerId((prev) => (prev === seatId ? null : seatId))}
      />

      {/* 2. Center Dual-Tier Dynamic Battlefield + Non-modal AbilityTargetPicker */}
      <main
        className={`v3-battlefield-stage ${model.satelliteLocation ? 'has-moon-satellite' : ''}`}
        aria-label="中央动态战场区域"
      >
        <AbilityTargetPicker
          activeSlotIndex={commitState.activeTargetSlotIndex}
          entry={activeTargetEntry}
          legalLocationNames={legalTargetLocationNames}
          onCancel={() => dispatchCommit({ type: 'CANCEL_TARGET_PICK' })}
        />

        {model.satelliteLocation && (
          <V3MoonCellSatellite
            location={model.satelliteLocation}
            seatsById={seatsById}
            publicCardsByPlayer={model.publicCardsByPlayer}
            viewerId={model.viewerId}
            hasGroundEngagedBattle={hasGroundEngagedBattle}
            isLegalTarget={legalTargetLocationIds.has(model.satelliteLocation.id)}
            isSelectedTarget={
              activeTargetEntry?.targetLocationId === model.satelliteLocation.id
            }
            onSelectTargetLocation={(locId) =>
              dispatchCommit({ type: 'PICK_TARGET_LOCATION', locationId: locId })
            }
            onToggleExpandPlayer={(pid) =>
              setExpandedPlayerId((prev) => (prev === pid ? null : pid))
            }
            onInspectCard={handleInspectCard}
          />
        )}

        <div className="v3-ground-row" aria-label="冬木四地点单向路线">
          {model.groundLocations.map((location, index) => {
            const isLegal = legalTargetLocationIds.has(location.id);
            const isSelected = activeTargetEntry?.targetLocationId === location.id;
            return (
              <React.Fragment key={location.id}>
                <V3LocationPortraitCard
                  location={location}
                  seatsById={seatsById}
                  publicCardsByPlayer={model.publicCardsByPlayer}
                  viewerId={model.viewerId}
                  isMoonActive={Boolean(model.satelliteLocation)}
                  isLegalTarget={isLegal}
                  isSelectedTarget={isSelected}
                  isDimmedForTargetPick={isSelectingTarget && !isLegal}
                  isCommitFlash={commitFlashLocId === location.id}
                  expandedPlayerId={expandedPlayerId}
                  onSelectTargetLocation={(locId) =>
                    dispatchCommit({ type: 'PICK_TARGET_LOCATION', locationId: locId })
                  }
                  onToggleExpandPlayer={(pid) =>
                    setExpandedPlayerId((prev) => (prev === pid ? null : pid))
                  }
                  onOpenCombatSpotlight={(locId) => setSpotlightLocId(locId)}
                  onInspectCard={handleInspectCard}
                />
                {index < model.groundLocations.length - 1 &&
                  location.moveCostToNext !== undefined && (
                    <div className="v3-move-connector" aria-hidden="false">
                      <MovementCostDiamond cost={location.moveCostToNext} />
                    </div>
                  )}
              </React.Fragment>
            );
          })}
        </div>
      </main>

      {/* 3. Right Translucent Floating Action & Effect Log */}
      <V3RightActionTimeline
        entries={model.timeline}
        viewerId={model.viewerId}
        collapsed={logCollapsed}
        onToggleCollapse={() => setLogCollapsed((prev) => !prev)}
        onInspectCard={handleInspectCard}
      />

      {/* 4. F03 Dual-Card PlayCommitWorkspace */}
      <PlayCommitWorkspace
        selfSeat={selfSeat}
        hand={model.selfHand}
        skills={model.selfSkills}
        commitState={commitState}
        summary={commitSummary}
        locationNamesById={locationNamesById}
        onSelectCard={(card, source) => dispatchCommit({ type: 'SELECT_CARD', card, source })}
        onRemoveSlot={(slotIndex) => dispatchCommit({ type: 'REMOVE_SLOT', slotIndex })}
        onSwapSlots={() => dispatchCommit({ type: 'SWAP_SLOTS' })}
        onToggleOptionalAbility={(slotIndex) =>
          dispatchCommit({ type: 'TOGGLE_OPTIONAL_ABILITY', slotIndex })
        }
        onBeginTargetPick={(slotIndex) =>
          dispatchCommit({ type: 'BEGIN_TARGET_PICK', slotIndex })
        }
        onClearAll={() => dispatchCommit({ type: 'CLEAR_ALL' })}
        onCancelTargetOrSelection={() => {
          if (commitState.activeTargetSlotIndex !== null) {
            dispatchCommit({ type: 'CANCEL_TARGET_PICK' });
          } else {
            dispatchCommit({ type: 'CLEAR_ALL' });
          }
        }}
        onCommit={handleCommitDualPlay}
        onInspectCard={handleInspectCard}
      />

      {/* Expanded Player Public Cards Popover */}
      {expandedSeat &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="v3-portal-layer v3-player-expand-popover"
            role="dialog"
            aria-label={`${expandedSeat.displayName} 的公开与攻击区卡牌`}
          >
            <div className="v3-player-expand-head">
              <FdImage
                src={expandedSeat.masterImageUrl}
                alt={expandedSeat.masterName}
                className="v3-player-expand-avatar"
              />
              <div>
                <strong>
                  P{expandedSeat.seat} {expandedSeat.displayName}
                </strong>
                <span className="v3-player-expand-sub">
                  {expandedSeat.battleState?.totalPower !== null &&
                  expandedSeat.battleState?.totalPower !== undefined
                    ? `合计威力 ${expandedSeat.battleState.totalPower}`
                    : `战果 ${expandedSeat.vp}${expandedSeat.pseudoVp && expandedSeat.pseudoVp > 0 ? `（+${expandedSeat.pseudoVp}）` : ''}`}
                  {expandedSeat.battleState?.battleDefeated
                    ? ' · ✕ 本回合败北（无胜者资格）'
                    : ''}
                </span>
              </div>
              <button
                type="button"
                className="v3-player-expand-close"
                onClick={() => setExpandedPlayerId(null)}
                aria-label="关闭玩家卡牌展开面板"
              >
                ✕
              </button>
            </div>

            <div className="v3-player-expand-cards">
              {(model.publicCardsByPlayer[expandedSeat.id] ?? []).map((card) => {
                const resolved = resolveProjectedCardVisibility(card, model.viewerId);
                const isHidden = resolved.visibilityKind === 'opponent_face_down';
                return (
                  <button
                    key={card.instanceId}
                    type="button"
                    className={`v3-expand-card ${isHidden ? 'is-hidden' : ''}`}
                    onClick={() =>
                      handleInspectCard(card, `${expandedSeat.displayName} 攻击区卡牌`)
                    }
                  >
                    {isHidden ? (
                      <TarotCardBackSvg compact />
                    ) : resolved.displayImageUrl ? (
                      <FdImage src={resolved.displayImageUrl} alt={resolved.displayName} />
                    ) : null}
                    <div className="v3-expand-card__label">
                      <span>{resolved.displayName}</span>
                      {!isHidden && resolved.displayPower !== undefined && (
                        <strong>威 {resolved.displayPower}</strong>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}

      {/* CombatSpotlight (7-Player Battle Focus Layer) */}
      <V3CombatSpotlight
        location={spotlightLocation}
        seatsById={seatsById}
        publicCardsByPlayer={model.publicCardsByPlayer}
        viewerId={model.viewerId}
        onInspectCard={handleInspectCard}
        onClose={() => setSpotlightLocId(null)}
      />

      {/* Unified Card Inspector Portal */}
      <V3CardInspectorPortal
        card={inspected?.card ?? null}
        contextLabel={inspected?.contextLabel}
        viewerId={model.viewerId}
        onClose={() => setInspected(null)}
      />
    </div>
  );
}
