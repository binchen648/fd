import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';
import type { F06APendingDecisionModel } from './f06a-types';

/**
 * F06-A A1: Unified Pending Decision & Multi-Player Response Status Bar.
 * - Non-blocking ribbon above the battlefield strip.
 * - Explicitly distinguishes mandatory vs optional decisions (NEVER shows decline unless Runtime permits it).
 * - Clearly shows active responder vs waiting state in multi-player response windows.
 */
export function V3PendingDecisionBar({
  model,
  onInspectCard,
  onFocusPanel,
  onDecline,
}: {
  model: F06APendingDecisionModel | null;
  onInspectCard: (card: InspectableCard) => void;
  onFocusPanel: () => void;
  onDecline: (action: ClientAvailableAction) => void;
}) {
  if (!model) return null;

  const targetHint =
    model.maxSelections !== undefined && model.maxSelections > 0
      ? model.minSelections !== undefined && model.minSelections !== model.maxSelections
        ? `目标 ${model.selectedCount} / ${model.minSelections}–${model.maxSelections}`
        : `目标 ${model.selectedCount} / ${model.maxSelections}`
      : null;

  return (
    <div
      className={`v3-f06a-decision-bar ${model.isSelfController ? 'is-self' : 'is-waiting'} ${model.isMandatory ? 'is-mandatory' : 'is-optional'}`}
      role="status"
      aria-live="polite"
      data-f06a-decision-bar="true"
      data-f06a-mandatory={model.isMandatory ? 'true' : 'false'}
      data-f06a-self-controller={model.isSelfController ? 'true' : 'false'}
    >
      <div className="v3-f06a-decision-bar__left">
        <span className={`v3-f06a-pill ${model.isMandatory ? 'is-mandatory' : 'is-optional'}`}>
          {model.isMandatory ? '必须选择' : '可选响应'}
        </span>
        <span className="v3-f06a-decision-bar__actor">
          {model.isSelfController ? '轮到你了' : `等待 ${model.actorLabel} 处理中…`}
        </span>
        {model.sourceCard && (
          <button
            type="button"
            className="v3-f06a-source-link"
            onClick={() => onInspectCard(model.sourceCard!)}
          >
            来源：{model.sourceCard.name}
          </button>
        )}
        <span className="v3-f06a-decision-bar__purpose">{model.title === '响应窗口' ? '是否响应？' : model.title}</span>
        {targetHint && <span className="v3-f06a-pill is-target">{targetHint}</span>}
        {model.unavailableReasonZh && (
          <span className="v3-f06a-decision-bar__err">{model.unavailableReasonZh}</span>
        )}
      </div>

      <div className="v3-f06a-decision-bar__actions">
        {model.isSelfController && model.declineAction && (
          <button
            type="button"
            className="v3-f06a-btn is-ghost"
            onClick={() => onDecline(model.declineAction!)}
          >
            放弃本次能力
          </button>
        )}
        {model.isSelfController && (
          <button
            type="button"
            className="v3-f06a-btn is-primary"
            onClick={onFocusPanel}
          >
            查看可选项
          </button>
        )}
      </div>
    </div>
  );
}
