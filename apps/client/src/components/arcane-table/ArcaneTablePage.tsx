import { PublicRulerSealGuide } from '../PublicRulerSealGuide';
import { useEffect, useMemo, useState } from 'react';

import {
  deriveArcaneTableViewModel,
} from '../../state/arcane-table-adapter';
import {
  loadPlaytestClientFixture,
  type ClientAvailableAction,
  type ClientInteractionWindow,
  type InspectableCard,
  type PlaytestClientFixture,
} from '../../state/playtest-fixture-loader';
import { CardInspectionOverlay } from '../CardInspectionOverlay';
import { PlayerPublicDrawer } from '../PlayerPublicDrawer';
import { PlayerWorkbench } from '../PlayerWorkbench';
import { ArcaneTableLayout } from './ArcaneTableLayout';
import { BattlefieldBoard } from './BattlefieldBoard';
import { DecisionDock } from './DecisionDock';
import { OverlayShell } from './OverlayShell';
import { RoundPhaseTrack, type HudFilterTab } from './RoundPhaseTrack';
import { SeatRing } from './SeatRing';

export interface ArcaneTablePageProps {
  fixture?: PlaytestClientFixture;
  onAction?: (action: ClientAvailableAction) => void;
  onConsumeDirective?: (directiveId: string) => void;
  onPauseForFix?: (directiveId: string) => void;
  onRestoreReplay?: (checkpointId: string) => void;
  onEndTurn?: () => void;
  canAdjudicate?: boolean;
}

export function ArcaneTablePage({
  fixture = loadPlaytestClientFixture(),
  onAction = () => undefined,
  onConsumeDirective = () => undefined,
  onPauseForFix = () => undefined,
  onRestoreReplay = () => undefined,
  onEndTurn = () => undefined,
  canAdjudicate = false,
}: ArcaneTablePageProps) {
  const [inspectedCardId, setInspectedCardId] = useState<string | null>(null);
  const setInspectedCard = (card: InspectableCard | null) => setInspectedCardId(card?.instanceId ?? null);
  const [workbenchCollapsed, setWorkbenchCollapsed] = useState(false);
  const [manualWorkbenchFocus, setManualWorkbenchFocus] = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const [usingNonPriorityView, setUsingNonPriorityView] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedTargetsByWindow, setSelectedTargetsByWindow] = useState<Record<string, string[]>>({});
  const [paymentByWindow, setPaymentByWindow] = useState<Record<string, Record<string, number>>>({});
  const [dismissedAbilityPrompts, setDismissedAbilityPrompts] = useState<Record<string, true>>({});
  const [abilityPaymentsByAction, setAbilityPaymentsByAction] = useState<Record<string, Record<string, number>>>({});
  const [activeHudTab, setActiveHudTab] = useState<HudFilterTab>('overview');

  const selectedTargetIdSet = new Set<string>();
  for (const list of Object.values(selectedTargetsByWindow)) {
    for (const id of list) selectedTargetIdSet.add(id);
  }

  const model = deriveArcaneTableViewModel({
    fixture,
    usingNonPriorityView,
    dismissedAbilityPrompts,
    selectedTargetIds: selectedTargetIdSet,
    canAdjudicate,
  });

  const inspectedCard = inspectedCardId ? model.cardsById.get(inspectedCardId) ?? null : null;
  useEffect(() => {
    if (inspectedCardId && !inspectedCard) setInspectedCardId(null);
  }, [inspectedCardId, inspectedCard]);

  const playersById = useMemo(
    () => new Map(fixture.players.map((player) => [player.id, player])),
    [fixture.players],
  );

  const activeInspectedCard = inspectedCard
    ? model.cardsById.get(inspectedCard.instanceId) ?? null
    : null;

  const selectedActions = activeInspectedCard
    ? model.availableActions.filter(
        (action) =>
          action.sourceCardInstanceId === activeInspectedCard.instanceId ||
          action.targetId === activeInspectedCard.instanceId,
      )
    : [];

  const isWorkbenchFocusWanted =
    !usingNonPriorityView &&
    (model.availableActions.length > 0 ||
      model.interactionWindows.length > 0 ||
      manualWorkbenchFocus ||
      inspectedCard !== null);

  const selectedPlayer = playersById.get(selectedPlayerId ?? '');
  const selectedPlayerMasterCard = selectedPlayer?.publicMasterCardId
    ? model.cardsById.get(selectedPlayer.publicMasterCardId)
    : undefined;
  const selectedPlayerMasterSkills = (selectedPlayer?.publicMasterSkillIds ?? [])
    .map((id) => model.cardsById.get(id))
    .filter((card): card is InspectableCard => Boolean(card));
  const selectedPlayerAscensionSkills = (selectedPlayer?.publicAscensionSkillIds ?? [])
    .map((id) => model.cardsById.get(id))
    .filter((card): card is InspectableCard => Boolean(card));
  const selectedPlayerRevealedCards = (selectedPlayer?.publicRevealedCardIds ?? [])
    .map((id) => model.cardsById.get(id))
    .filter((card): card is InspectableCard => Boolean(card));

  const toggleTarget = (windowId: string, candidateId: string, max = 1) => {
    setSelectedTargetsByWindow((current) => {
      const selected = current[windowId] ?? [];
      const next = selected.includes(candidateId)
        ? selected.filter((id) => id !== candidateId)
        : max <= 1
          ? [candidateId]
          : [...selected, candidateId].slice(0, max);
      return { ...current, [windowId]: next };
    });
  };

  const dispatchPayment = (action: ClientAvailableAction, window: ClientInteractionWindow) => {
    if (
      !action.backendCommand ||
      action.backendCommand.type !== 'activate_ability' ||
      !window.variableCosts?.length
    ) {
      onAction(action);
      return;
    }
    const windowPayments = paymentByWindow[window.id] ?? {};
    onAction({
      ...action,
      backendCommand: {
        ...action.backendCommand,
        variables: Object.fromEntries(
          window.variableCosts.map((cost) => {
            const raw = windowPayments[cost.name] ?? cost.min;
            return [cost.name, Math.min(cost.max, Math.max(cost.min, raw))];
          }),
        ),
      },
    });
  };

  const dispatchTargetChoice = (action: ClientAvailableAction, window: ClientInteractionWindow) => {
    if (!action.backendCommand || action.backendCommand.type !== 'choose_target') {
      onAction(action);
      return;
    }
    onAction({
      ...action,
      backendCommand: {
        ...action.backendCommand,
        selectedIds: selectedTargetsByWindow[window.id] ?? [],
      },
    });
  };

  const dispatchAbilityPromptAction = (action: ClientAvailableAction) => {
    if (!action.backendCommand || action.backendCommand.type !== 'activate_ability') {
      onAction(action);
      return;
    }
    const variableCosts = action.backendCommand.variableCosts ?? [];
    if (!variableCosts.length) {
      onAction(action);
      return;
    }
    const selectedPayments = abilityPaymentsByAction[action.actionId] ?? {};
    onAction({
      ...action,
      backendCommand: {
        ...action.backendCommand,
        variables: Object.fromEntries(
          variableCosts.map((cost) => [
            cost.name,
            Math.min(cost.max, Math.max(cost.min, selectedPayments[cost.name] ?? cost.min)),
          ]),
        ),
      },
    });
  };

  const handleEndTurn = () => {
    if (model.endTurnDisabled) return;
    if (model.optionalAbilityReminder) {
      setShowReminder(true);
      return;
    }
    setManualWorkbenchFocus(false);
    setWorkbenchCollapsed(true);
    onEndTurn();
  };

  useEffect(() => {
    setDismissedAbilityPrompts({});
    setAbilityPaymentsByAction({});
    setManualWorkbenchFocus(false);
  }, [fixture.match.round, fixture.match.phase, fixture.match.priorityPlayerId]);

  useEffect(() => {
    setWorkbenchCollapsed(!isWorkbenchFocusWanted);
  }, [fixture.match.phase, fixture.match.priorityPlayerId, fixture.match.round, isWorkbenchFocusWanted]);

  const isWorkbenchFocused = isWorkbenchFocusWanted && !workbenchCollapsed;

  return (
    <ArcaneTableLayout
      workbenchFocused={isWorkbenchFocused}
      workbenchCollapsed={workbenchCollapsed}
      hud={
        <><RoundPhaseTrack
          round={model.round}
          phase={model.phase}
          phaseTrack={model.phaseTrack}
          currentPlayer={model.currentPlayer}
          usingNonPriorityView={usingNonPriorityView}
          hasNonPriorityView={model.hasNonPriorityView}
          activeTab={activeHudTab}
          onSelectTab={setActiveHudTab}
          onToggleNonPriorityView={() => setUsingNonPriorityView((value) => !value)}
        />
          <PublicRulerSealGuide players={fixture.players} /></>
      }
      seats={
        <SeatRing
          seats={model.seats}
          onSelectPlayer={setSelectedPlayerId}
        />
      }
      battlefield={
        <BattlefieldBoard
          locations={model.locations}
          playersById={playersById}
          cardStates={model.cardStates}
          situationDeck={model.situationDeck}
          eventDeck={model.eventDeck}
          situation={model.situation}
          activeTab={activeHudTab}
          onSelectPlayer={setSelectedPlayerId}
          onInspect={setInspectedCard}
        />
      }
      decisionDock={
        <DecisionDock
          model={model}
          playersById={playersById}
          selectedZoneId={selectedZoneId}
          selectedTargetsByWindow={selectedTargetsByWindow}
          paymentByWindow={paymentByWindow}
          abilityPaymentsByAction={abilityPaymentsByAction}
          canAdjudicate={canAdjudicate}
          activeTab={activeHudTab}
          onSelectZone={(zoneId) =>
            setSelectedZoneId((current) => (current === zoneId ? null : zoneId))
          }
          onInspectCard={setInspectedCard}
          onAction={onAction}
          onToggleTarget={toggleTarget}
          onDispatchTargetChoice={dispatchTargetChoice}
          onChangeWindowPayment={(windowId, costName, nextValue) =>
            setPaymentByWindow((current) => ({
              ...current,
              [windowId]: {
                ...(current[windowId] ?? {}),
                [costName]: nextValue,
              },
            }))
          }
          onDispatchPayment={dispatchPayment}
          onChangeAbilityPayment={(actionId, costName, nextValue) =>
            setAbilityPaymentsByAction((current) => ({
              ...current,
              [actionId]: {
                ...(current[actionId] ?? {}),
                [costName]: nextValue,
              },
            }))
          }
          onDispatchAbilityPrompt={dispatchAbilityPromptAction}
          onDismissAbilityPrompt={(actionId) =>
            setDismissedAbilityPrompts((current) => ({ ...current, [actionId]: true }))
          }
          onConsumeDirective={onConsumeDirective}
          onPauseForFix={onPauseForFix}
          onRestoreReplay={onRestoreReplay}
          onEndTurn={handleEndTurn}
        />
      }
      workbench={
        <PlayerWorkbench
          self={fixture.self}
          cards={fixture.cards}
          cardStates={model.cardStates}
          collapsed={workbenchCollapsed}
          focused={isWorkbenchFocused}
          onRequestFocus={() => {
            if (!usingNonPriorityView) {
              setManualWorkbenchFocus(true);
              setWorkbenchCollapsed(false);
            }
          }}
          onToggle={() => {
            setWorkbenchCollapsed((value) => {
              const next = !value;
              setManualWorkbenchFocus(!next);
              return next;
            });
          }}
          onInspect={setInspectedCard}
        />
      }
      confirmDock={
        isWorkbenchFocused && !usingNonPriorityView ? (
          <button
            className='workbench-confirm seal-confirm-button'
            type='button'
            onClick={handleEndTurn}
            disabled={model.endTurnDisabled}
          >
            <span>CONFIRM</span>
            <strong>{model.endDecisionLabel}</strong>
          </button>
        ) : undefined
      }
      overlays={
        <>
          {activeInspectedCard ? (
            <CardInspectionOverlay
              card={activeInspectedCard}
              actions={selectedActions}
              onClose={() => setInspectedCard(null)}
              onAction={onAction}
            />
          ) : null}

          {selectedPlayer ? (
            <PlayerPublicDrawer
              player={selectedPlayer}
              masterCard={selectedPlayerMasterCard}
              masterSkills={selectedPlayerMasterSkills}
              ascensionSkills={selectedPlayerAscensionSkills}
              publicCards={selectedPlayerRevealedCards}
              onClose={() => setSelectedPlayerId(null)}
              onInspect={(card) => {
                setSelectedPlayerId(null);
                setInspectedCard(card);
              }}
            />
          ) : null}

          {showReminder ? (
            <OverlayShell
              ariaLabel='可选能力提醒'
              role='alertdialog'
              backdropClassName='reminder-backdrop'
              panelClassName='reminder-dialog'
              onClose={() => setShowReminder(false)}
            >
              <span>OPTIONAL WINDOW</span>
              <h2>可选能力提醒</h2>
              <p>{model.optionalAbilityReminder}</p>
              <div>
                <button type='button' onClick={() => setShowReminder(false)}>
                  返回检查
                </button>
                <button
                  type='button'
                  disabled={model.endTurnDisabled}
                  onClick={() => {
                    setShowReminder(false);
                    if (!model.endTurnDisabled) onEndTurn();
                  }}
                >
                  仍然结束
                </button>
              </div>
            </OverlayShell>
          ) : null}
        </>
      }
    />
  );
}
