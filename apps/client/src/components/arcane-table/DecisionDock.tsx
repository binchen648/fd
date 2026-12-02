import type { ArcaneTableViewModel } from '../../state/arcane-table-adapter';
import type {
  ClientAvailableAction,
  ClientInteractionWindow,
  InspectableCard,
} from '../../state/playtest-fixture-loader';
import { ActionRibbon } from './ActionRibbon';
import { ArcaneBattleLog } from './ArcaneBattleLog';
import { ArcaneCard } from './ArcaneCard';
import type { HudFilterTab } from './RoundPhaseTrack';

export interface DecisionDockProps {
  model: ArcaneTableViewModel;
  playersById: ReadonlyMap<string, ArcaneTableViewModel['seats'][number]['player']>;
  selectedZoneId: string | null;
  selectedTargetsByWindow: Readonly<Record<string, string[]>>;
  paymentByWindow: Readonly<Record<string, Record<string, number>>>;
  abilityPaymentsByAction: Readonly<Record<string, Record<string, number>>>;
  canAdjudicate: boolean;
  activeTab: HudFilterTab;
  onSelectZone: (zoneId: string) => void;
  onInspectCard: (card: InspectableCard) => void;
  onAction: (action: ClientAvailableAction) => void;
  onToggleTarget: (windowId: string, candidateId: string, max?: number) => void;
  onDispatchTargetChoice: (
    action: ClientAvailableAction,
    window: ClientInteractionWindow,
  ) => void;
  onChangeWindowPayment: (windowId: string, costName: string, value: number) => void;
  onDispatchPayment: (
    action: ClientAvailableAction,
    window: ClientInteractionWindow,
  ) => void;
  onChangeAbilityPayment: (
    actionId: string,
    costName: string,
    value: number,
  ) => void;
  onDispatchAbilityPrompt: (action: ClientAvailableAction) => void;
  onDismissAbilityPrompt: (actionId: string) => void;
  onConsumeDirective: (directiveId: string) => void;
  onPauseForFix: (directiveId: string) => void;
  onRestoreReplay: (checkpointId: string) => void;
  onEndTurn: () => void;
}

export function DecisionDock({
  model,
  playersById,
  selectedZoneId,
  selectedTargetsByWindow,
  paymentByWindow,
  abilityPaymentsByAction,
  canAdjudicate,
  activeTab,
  onSelectZone,
  onInspectCard,
  onAction,
  onToggleTarget,
  onDispatchTargetChoice,
  onChangeWindowPayment,
  onDispatchPayment,
  onChangeAbilityPayment,
  onDispatchAbilityPrompt,
  onDismissAbilityPrompt,
  onConsumeDirective,
  onPauseForFix,
  onRestoreReplay,
  onEndTurn,
}: DecisionDockProps) {
  const {
    currentPlayer,
    usingNonPriorityView,
    availableActions,
    dockActions,
    abilityPromptActions,
    interactionWindows,
    directives,
    zones,
    logs,
    replay,
    finalRanking,
    pendingReveal,
    swapBottom,
    lastHandReveal,
    actionTurn,
    powerPreview,
    outcome,
    backendRejection,
    decisionPhaseLabel,
    decisionTitle,
    endDecisionLabel,
    endTurnDisabled,
    cardsById,
    cardStates,
  } = model;

  const selectedZone = zones.find((zone) => zone.id === selectedZoneId);
  const selectedZoneCards = (selectedZone?.cardIds ?? [])
    .map((id) => cardsById.get(id))
    .filter((card): card is InspectableCard => Boolean(card));
  const selectedZoneUnknownIds = (selectedZone?.cardIds ?? []).filter(
    (id) => !cardsById.has(id),
  );

  return (
    <aside className={`decision-panel decision-dock at-dock--tab-${activeTab}`}>
      <div className='decision-panel__head'>
        <span className='decision-panel__eyebrow'>RITUAL DECISION DOCK</span>
        <h2>{pendingReveal ? '处理揭示牌' : decisionTitle}</h2>
      </div>

      <div className='decision-panel__body at-scroll'>
        {lastHandReveal ? (
          <section className='decision-subcard' aria-label='最近手牌展示'>
            <h3>最近手牌展示 · 回合 {lastHandReveal.round}</h3>
            {lastHandReveal.cards.length ? (
              <ul>
                {lastHandReveal.cards.map((card) => (
                  <li key={card.cardId}>
                    {card.ownerPlayerId}：{card.name}
                  </li>
                ))}
              </ul>
            ) : (
              <p>没有展示的手牌。</p>
            )}
          </section>
        ) : null}

        {pendingReveal ? (
          <div className='decision-subcard decision-subcard--reveal' aria-label='换牌比较'>
            <p aria-label='待结算的揭示牌'>
              {pendingReveal.kind === 'situation' ? '局势' : '事件'}：
              {pendingReveal.name}
            </p>
            {pendingReveal.rulesText ? (
              <p aria-label='揭示牌规则'>{pendingReveal.rulesText}</p>
            ) : null}
            {swapBottom ? (
              <p aria-label='可交换堆底牌规则'>
                可交换堆底 · {swapBottom.name}：{swapBottom.rulesText}
              </p>
            ) : null}
          </div>
        ) : null}

        {actionTurn ? (
          <p className='decision-panel__progress' aria-label='行动回合进度'>
            {actionTurn.movement === 'pending'
              ? '先常规移动或选择不移动'
              : actionTurn.regularPlay === 'pending'
                ? '移动已完成 · 请选择完整常规出牌批次'
                : '常规出牌已完成 · 可使用阶段能力或结束行动'}
          </p>
        ) : null}

        {currentPlayer?.totalPower !== undefined ? (
          <p className='decision-panel__power' aria-label='当前公开合计威力'>
            合计威力 {currentPlayer.totalPower}
          </p>
        ) : null}

        <div className='decision-panel__metrics'>
          <div className='decision-panel__metric'>
            <span>可用操作</span>
            <strong>{availableActions.length}</strong>
          </div>
          <div className='decision-panel__metric'>
            <span>优先席位</span>
            <strong>SEAT {currentPlayer?.seat ?? '—'}</strong>
          </div>
        </div>

        <ActionRibbon actions={dockActions} onAction={onAction} />

        {abilityPromptActions.length ? (
          <section className='ability-prompt-stack' aria-label='技能发动窗口'>
            <header>
              <span>ABILITY WINDOWS</span>
              <strong>可选择发动 / 不发动</strong>
            </header>
            {abilityPromptActions.map((action) => {
              const sourceCard = action.sourceCardInstanceId
                ? cardsById.get(action.sourceCardInstanceId)
                : undefined;
              const variableCosts =
                action.backendCommand?.type === 'activate_ability'
                  ? action.backendCommand.variableCosts ?? []
                  : [];
              return (
                <article key={action.actionId} className='ability-prompt'>
                  <button
                    type='button'
                    className='ability-prompt__source'
                    onClick={() => sourceCard && onInspectCard(sourceCard)}
                    disabled={!sourceCard}
                  >
                    <b>{action.sourceCardName ?? sourceCard?.name ?? '技能能力'}</b>
                    <span>
                      {action.sourceCardType ?? sourceCard?.cardType ?? '技能'}
                      {action.effectTiming ? ` · ${action.effectTiming}` : ''}
                    </span>
                  </button>
                  <p>{action.abilityLabel ?? action.abilityId ?? action.label}</p>
                  {variableCosts.length ? (
                    <div className='ability-prompt__costs'>
                      {variableCosts.map((cost) => {
                        const value =
                          abilityPaymentsByAction[action.actionId]?.[cost.name] ??
                          cost.min;
                        return (
                          <label key={cost.name}>
                            <span>{cost.name}</span>
                            <input
                              type='number'
                              min={cost.min}
                              max={cost.max}
                              value={value}
                              onChange={(event) =>
                                onChangeAbilityPayment(
                                  action.actionId,
                                  cost.name,
                                  Number(event.currentTarget.value),
                                )
                              }
                            />
                          </label>
                        );
                      })}
                    </div>
                  ) : null}
                  <div className='ability-prompt__actions'>
                    <button
                      type='button'
                      onClick={() => onDispatchAbilityPrompt(action)}
                    >
                      发动
                    </button>
                    <button
                      type='button'
                      onClick={() => onDismissAbilityPrompt(action.actionId)}
                    >
                      不发动
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        ) : null}

        {powerPreview ? (
          <section className='power-preview' aria-label='威力计算预览'>
            <header>
              <span>{powerPreview.title}</span>
              <strong>最终 {powerPreview.total}</strong>
            </header>
            <dl>
              {powerPreview.terms.map((term) => (
                <div key={`${term.label}-${term.value}`}>
                  <dt>{term.label}</dt>
                  <dd>{term.value >= 0 ? `+${term.value}` : term.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {backendRejection ? (
          <div role='alert' className='decision-panel__rejection'>
            {backendRejection}
          </div>
        ) : null}

        {interactionWindows.length ? (
          <section className='interaction-stack' aria-label='交互窗口'>
            {interactionWindows.map((window) => {
              const firstCost = window.variableCosts?.[0];
              const firstPayment = firstCost
                ? paymentByWindow[window.id]?.[firstCost.name] ?? firstCost.min
                : window.min ?? 0;

              return (
                <article
                  key={window.id}
                  className={`interaction-window interaction-window--${window.kind}`}
                >
                  <header>
                    <span>{window.kind.toUpperCase()}</span>
                    <strong>{window.title}</strong>
                  </header>
                  <dl>
                    <div>
                      <dt>等待玩家</dt>
                      <dd>
                        {playersById.get(window.controllerId)?.name ??
                          window.controllerId}
                      </dd>
                    </div>
                    {window.sourceLabel ? (
                      <div>
                        <dt>来源</dt>
                        <dd>{window.sourceLabel}</dd>
                      </div>
                    ) : null}
                    {window.sourceCardInstanceId ? (
                      <div>
                        <dt>来源牌</dt>
                        <dd>
                          {cardsById.get(window.sourceCardInstanceId)?.name ??
                            window.sourceCardInstanceId}
                        </dd>
                      </div>
                    ) : null}
                    {window.min !== undefined ? (
                      <div>
                        <dt>最小</dt>
                        <dd>{window.min}</dd>
                      </div>
                    ) : null}
                    {window.max !== undefined ? (
                      <div>
                        <dt>最大</dt>
                        <dd>{window.max}</dd>
                      </div>
                    ) : null}
                    {window.currentMana !== undefined ? (
                      <div>
                        <dt>当前魔力</dt>
                        <dd>{window.currentMana}</dd>
                      </div>
                    ) : null}
                    {window.currentMana !== undefined && window.min !== undefined ? (
                      <div>
                        <dt>支付后</dt>
                        <dd>{Math.max(0, window.currentMana - firstPayment)}</dd>
                      </div>
                    ) : null}
                  </dl>

                  {window.kind === 'payment' && window.variableCosts?.length ? (
                    <div className='interaction-window__payment'>
                      {window.variableCosts.map((cost) => {
                        const value =
                          paymentByWindow[window.id]?.[cost.name] ?? cost.min;
                        return (
                          <label key={cost.name}>
                            <span>{cost.name}</span>
                            <input
                              type='number'
                              min={cost.min}
                              max={cost.max}
                              value={value}
                              onChange={(event) =>
                                onChangeWindowPayment(
                                  window.id,
                                  cost.name,
                                  Number(event.currentTarget.value),
                                )
                              }
                            />
                          </label>
                        );
                      })}
                    </div>
                  ) : null}

                  {(window.kind === 'mode' || window.kind === 'variable') &&
                  window.candidates?.length ? (
                    <div
                      className='interaction-window__mode-options'
                      aria-label={`${window.title}选项`}
                    >
                      {window.candidates.map((candidate) => (
                        <span key={candidate.id}>
                          <b>{candidate.label}</b>
                          <small>
                            {candidate.kind}
                            {candidate.zone ? ` · ${candidate.zone}` : ''}
                          </small>
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {window.candidates?.length ? (
                    <div className='interaction-window__candidates'>
                      {window.candidates.map((candidate) => (
                        <button
                          type='button'
                          key={candidate.id}
                          className={
                            (selectedTargetsByWindow[window.id] ?? []).includes(
                              candidate.id,
                            )
                              ? 'is-selected'
                              : ''
                          }
                          onClick={() =>
                            onToggleTarget(window.id, candidate.id, window.max)
                          }
                          onDoubleClick={() => {
                            const candidateCard = cardsById.get(candidate.id);
                            if (candidateCard) onInspectCard(candidateCard);
                          }}
                        >
                          <b>{candidate.label}</b>
                          <span>
                            {candidate.kind}
                            {candidate.zone ? ` · ${candidate.zone}` : ''}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className='interaction-window__actions'>
                    {window.actions.map((action) => {
                      const selectedIds = selectedTargetsByWindow[window.id] ?? [];
                      const selectedCount = selectedIds.length;
                      const budget = window.playBudget;
                      const exceedsBudget =
                        Boolean(budget) &&
                        selectedIds.reduce(
                          (total, id) =>
                            total +
                            (budget!.costs[id] ?? Number.POSITIVE_INFINITY),
                          0,
                        ) > budget!.mana;
                      const targetTooSmall =
                        window.kind === 'target' &&
                        selectedCount < (window.min ?? 0);
                      const targetTooLarge =
                        window.kind === 'target' &&
                        selectedCount > (window.max ?? Number.POSITIVE_INFINITY);
                      return (
                        <button
                          type='button'
                          key={action.actionId}
                          disabled={
                            targetTooSmall || targetTooLarge || exceedsBudget
                          }
                          onClick={() => {
                            if (window.kind === 'target') {
                              onDispatchTargetChoice(action, window);
                            } else if (window.kind === 'payment') {
                              onDispatchPayment(action, window);
                            } else {
                              onAction(action);
                            }
                          }}
                        >
                          {action.label}
                        </button>
                      );
                    })}
                    {window.kind === 'payment' ? (
                      <button
                        type='button'
                        onClick={() => {
                          const first = window.variableCosts?.[0];
                          if (first) {
                            onChangeWindowPayment(window.id, first.name, first.min);
                          }
                        }}
                      >
                        取消
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </section>
        ) : null}

        <div className='decision-panel__notice'>
          <b>合法性由规则端验证</b>
          <span>公共牌与非本人牌始终只可检视。</span>
        </div>

        {directives.length ? (
          <section className='directive-panel' aria-label='directive 面板'>
            <header>
              <span>DIRECTIVES</span>
              <strong>待处理 / 已记录</strong>
            </header>
            {directives.map((directive) => (
              <article
                key={directive.id}
                className={`directive-panel__item is-${directive.status}`}
              >
                <b>{directive.label}</b>
                <span>
                  {directive.kind} · {directive.status}
                </span>
                {directive.payload ? (
                  <small>{JSON.stringify(directive.payload)}</small>
                ) : null}
                {canAdjudicate && directive.status === 'pending' ? (
                  <div className='directive-panel__actions'>
                    <button
                      type='button'
                      onClick={() => onConsumeDirective(directive.id)}
                    >
                      人工确认继续
                    </button>
                    <button
                      type='button'
                      onClick={() => onPauseForFix(directive.id)}
                    >
                      暂停并保存现场
                    </button>
                  </div>
                ) : null}
              </article>
            ))}
          </section>
        ) : null}

        {zones.length ? (
          <section className='zone-ledger' aria-label='游戏区域投影'>
            <header>
              <span>ZONES</span>
              <strong>完整区域</strong>
            </header>
            <div className='zone-ledger__buttons'>
              {zones.map((zone) => (
                <button
                  type='button'
                  key={zone.id}
                  className={selectedZone?.id === zone.id ? 'is-selected' : ''}
                  onClick={() => onSelectZone(zone.id)}
                >
                  <b>{zone.label}</b>
                  <small>
                    {zone.status ?? 'enabled'} · {zone.count}
                  </small>
                </button>
              ))}
            </div>
            {selectedZone ? (
              <section
                className='zone-detail'
                aria-label={`${selectedZone.label}区域详情`}
              >
                <header>
                  <span>{selectedZone.label}</span>
                  <strong>{selectedZone.count} 张</strong>
                </header>
                {selectedZoneCards.length ? (
                  <div className='card-row card-row--zone'>
                    {selectedZoneCards.map((card) => (
                      <ArcaneCard
                        key={card.instanceId}
                        card={card}
                        state={cardStates.get(card.instanceId)}
                        onInspect={onInspectCard}
                        size='micro'
                        compact
                      />
                    ))}
                  </div>
                ) : selectedZoneUnknownIds.length ? (
                  <ul>
                    {selectedZoneUnknownIds.slice(0, 12).map((id) => (
                      <li key={id}>{id}</li>
                    ))}
                  </ul>
                ) : (
                  <p>当前没有可检视卡牌</p>
                )}
              </section>
            ) : null}
          </section>
        ) : null}

        <ArcaneBattleLog
          logs={logs}
          replay={replay}
          outcome={outcome}
          finalRanking={finalRanking}
          playersById={playersById}
          onRestoreReplay={onRestoreReplay}
        />
      </div>

      <div className='decision-panel__footer'>
        {usingNonPriorityView ? (
          <p className='decision-panel__waiting'>
            等待当前玩家完成{decisionPhaseLabel}
          </p>
        ) : (
          <button
            className='decision-panel__confirm'
            type='button'
            onClick={onEndTurn}
            disabled={endTurnDisabled}
          >
            {endDecisionLabel}
          </button>
        )}
      </div>
    </aside>
  );
}
