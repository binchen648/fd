import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';
import { V3StagedAttackCards } from '../live-attack-workspace';

/**
 * F05-D Column ②: Staging & Primary Action Control (184px–220px).
 * - Removes the legacy standalone "完成本次行动" large box while keeping 100% of its actions.
 * - Inline header summary `普通 X/2 · 追加 Y`.
 * - Bottom state-driven primary action button strictly driven by Runtime legalActions.
 */
export function V3StagingActionColumn({
  stagedCards,
  stagedEntries,
  ordinaryCount,
  additionalCount,
  dropTargetState,
  onSlotDropClick,
  onInspectCard,
  isSpectator,
  decisionTitle,
  hasPendingDecisionOrResponse,
  skipMoveAction,
  emptyRegularPlayAction,
  cancelStagedAction,
  confirmStagedAction,
  endTurnDisabled,
  endDecisionLabel,
  onDispatch,
  onEndTurn,
  onFocusPhasePanel,
}: {
  stagedCards: InspectableCard[];
  stagedEntries?: ReadonlyArray<{ cardInstanceId: string; faceDown: boolean; slotKind?: 'ordinary' | 'additional' }>;
  ordinaryCount: number;
  additionalCount: number;
  dropTargetState: {
    canFaceUp: boolean;
    canFaceDown: boolean;
    isAdditional?: boolean;
    hoveredMode?: 'face_up' | 'face_down' | null;
  } | null;
  onSlotDropClick: (mode: 'face_up' | 'face_down') => void;
  onInspectCard: (card: InspectableCard) => void;
  isSpectator: boolean;
  decisionTitle: string;
  hasPendingDecisionOrResponse: boolean;
  skipMoveAction?: ClientAvailableAction;
  emptyRegularPlayAction?: ClientAvailableAction;
  cancelStagedAction?: ClientAvailableAction;
  confirmStagedAction?: ClientAvailableAction;
  endTurnDisabled: boolean;
  endDecisionLabel: string;
  onDispatch: (action: ClientAvailableAction) => void;
  onEndTurn: () => void;
  onFocusPhasePanel?: () => void;
}) {
  return (
    <section
      className="v3-f05d-col v3-f05d-staging-col v3-commit-tray"
      aria-label="暂存与行动控制区"
      data-f05d-col="staging-action"
    >
      <div className="v3-f05d-staging-head">
        <span className="v3-f05d-staging-title">暂存行动</span>
        <span className="v3-f05d-staging-summary" data-testid="f05d-staging-summary">
          普通 {ordinaryCount}/2 · 追加 {additionalCount}
        </span>
      </div>

      <div className="v3-f05d-staging-body">
        <V3StagedAttackCards
          cards={stagedCards}
          stagedEntries={stagedEntries}
          dropTargetState={dropTargetState}
          onSlotDropClick={onSlotDropClick}
          compactSummary
          onInspectCard={onInspectCard}
        />
      </div>

      {(skipMoveAction || emptyRegularPlayAction || (!isSpectator && cancelStagedAction)) && (
        <div className="v3-f05d-staging-secondary">
          {!isSpectator && cancelStagedAction && (
            <button
              type="button"
              className="v3-f05d-sec-btn"
              onClick={() => onDispatch(cancelStagedAction)}
            >
              撤回暂存
            </button>
          )}
          {skipMoveAction && (
            <button
              type="button"
              className="v3-f05d-sec-btn"
              onClick={() => onDispatch(skipMoveAction)}
            >
              {skipMoveAction.label}
            </button>
          )}
          {emptyRegularPlayAction && (
            <button
              type="button"
              className="v3-f05d-sec-btn"
              onClick={() => onDispatch(emptyRegularPlayAction)}
            >
              {emptyRegularPlayAction.label}
            </button>
          )}
        </div>
      )}

      <div className="v3-f05d-staging-cta">
        {isSpectator ? (
          <span className="v3-f05d-cta-status">观战模式</span>
        ) : confirmStagedAction ? (
          <button
            type="button"
            className="v3-f05d-primary-btn is-confirm"
            onClick={() => onDispatch(confirmStagedAction)}
          >
            确认出牌
          </button>
        ) : hasPendingDecisionOrResponse ? (
          <button
            type="button"
            className="v3-f05d-primary-btn is-pending"
            onClick={() => onFocusPhasePanel?.()}
            title="当前存在待处理选择或响应窗口，点击聚焦右侧阶段能力面板"
          >
            处理待决选择
          </button>
        ) : decisionTitle === '选择部署地点' ? (
          <button
            type="button"
            className="v3-f05d-primary-btn is-deploy"
            disabled
            title="请点击上方战场地图地点完成部署"
          >
            点击地图部署
          </button>
        ) : (
          <button
            type="button"
            className="v3-f05d-primary-btn is-end"
            disabled={endTurnDisabled}
            onClick={onEndTurn}
          >
            {endDecisionLabel}
          </button>
        )}
      </div>
    </section>
  );
}
