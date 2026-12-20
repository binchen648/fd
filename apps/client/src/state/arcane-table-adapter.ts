import type {
  ClientAvailableAction,
  ClientDirectiveView,
  ClientInteractionWindow,
  ClientPhaseStep,
  ClientReplayCheckpoint,
  ClientZoneGroup,
  InspectableCard,
  PlaytestClientFixture,
} from './playtest-fixture-loader';

// Map only the three authorized Moonback pair commands. The label is not
// parsed from card text and does not alter the command sent back to Runtime.
const moonbackPairLabels = new Map<string, string>([
  ['command-spell.moonback-pair:command-spell.gain-mana+command-spell.power-victory', '加战和回魔'],
  ['command-spell.moonback-pair:command-spell.power-victory+command-spell.free-move', '加战和移动'],
  ['command-spell.moonback-pair:command-spell.gain-mana+command-spell.free-move', '回魔和移动'],
]);

export type ViewField<T> =
  | { kind: 'known'; value: T }
  | { kind: 'hidden'; reason: string }
  | { kind: 'unprovided' };

export function knownField<T>(value: T): ViewField<T> {
  return { kind: 'known', value };
}

export function hiddenField(reason: string): ViewField<never> {
  return { kind: 'hidden', reason };
}

export function unprovidedField(): ViewField<never> {
  return { kind: 'unprovided' };
}

export interface ArcaneCardState {
  playable: boolean;
  selected: boolean;
  staged: boolean;
  faceDown: boolean;
  chainLegal: boolean;
  locked: boolean;
  actionCount: number;
}

export interface ArcaneSeatViewModel {
  player: PlaytestClientFixture['players'][number];
  isPriority: boolean;
  totalPower: ViewField<number>;
}

export interface ArcaneLocationViewModel {
  location: PlaytestClientFixture['locations'][number];
  overflowOccupants: string[];
  events: Array<{
    id: string;
    label: string;
    card: InspectableCard;
  }>;
  isReachableAction: boolean;
}

export interface ArcaneDeckDockViewModel {
  id: 'situation_deck' | 'event_deck';
  areaCode: 'A1' | 'B1';
  title: string;
  subtitle?: string;
  count: number;
  bottomCard: ViewField<NonNullable<ClientZoneGroup['bottomCard']>>;
}

export interface PrAReadyBoundary {
  viewerRole: 'player' | 'spectator';
  localPlayerId?: string;
  priorityPlayerId: string;
  isPriorityOwner: boolean;
  canAdjudicate: boolean;
  protocolBaseline: 'origin-main-a6dc94de';
}

export interface ArcaneTableViewModel {
  round: number;
  phase: string;
  phaseTrack: ClientPhaseStep[];
  priorityPlayerId: string;
  currentPlayer?: PlaytestClientFixture['players'][number];
  usingNonPriorityView: boolean;
  hasNonPriorityView: boolean;
  seats: ArcaneSeatViewModel[];
  locations: ArcaneLocationViewModel[];
  situationDeck?: ArcaneDeckDockViewModel;
  eventDeck?: ArcaneDeckDockViewModel;
  situation?: {
    card: InspectableCard;
    effectText: string;
    manaRecovery: number;
    effects?: NonNullable<PlaytestClientFixture['situation']>['effects'];
  };
  availableActions: ClientAvailableAction[];
  playDiagnostics?: PlaytestClientFixture['playDiagnostics'];
  dockActions: ClientAvailableAction[];
  abilityPromptActions: ClientAvailableAction[];
  interactionWindows: ClientInteractionWindow[];
  directives: ClientDirectiveView[];
  zones: ClientZoneGroup[];
  logs: NonNullable<PlaytestClientFixture['logs']>;
  replay: ClientReplayCheckpoint[];
  finalRanking: NonNullable<PlaytestClientFixture['finalRanking']>;
  pendingReveal?: PlaytestClientFixture['pendingReveal'];
  swapBottom?: NonNullable<ClientZoneGroup['bottomCard']>;
  lastHandReveal?: PlaytestClientFixture['lastHandReveal'];
  actionTurn?: PlaytestClientFixture['actionTurn'];
  powerPreview?: PlaytestClientFixture['powerPreview'];
  outcome?: PlaytestClientFixture['outcome'];
  backendRejection?: string;
  optionalAbilityReminder?: string;
  decisionPhaseLabel: string;
  decisionTitle: string;
  endDecisionLabel: string;
  endTurnDisabled: boolean;
  cardStates: Map<string, ArcaneCardState>;
  cardsById: Map<string, InspectableCard>;
  prAReady: PrAReadyBoundary;
}

export function isFaceDownInspectableCard(card: InspectableCard): boolean {
  return (
    card.visibility === '暗置' ||
    card.name === '暗置卡' ||
    card.rulesSummaryZh.includes('暗置信息') ||
    card.rulesSummaryZh.includes('暗置事件')
  );
}

export interface DeriveArcaneTableOptions {
  fixture: PlaytestClientFixture;
  usingNonPriorityView: boolean;
  dismissedAbilityPrompts: Readonly<Record<string, true>>;
  selectedTargetIds?: ReadonlySet<string>;
  canAdjudicate: boolean;
}

/**
 * Pure adapter mapping a real Runtime `PlaytestClientFixture` (from `MatchRoomProjection`
 * or local `MatchSession`) into typed Arcane Table ViewModels without inventing missing
 * server fields.
 */
export function deriveArcaneTableViewModel({
  fixture,
  usingNonPriorityView,
  dismissedAbilityPrompts,
  selectedTargetIds,
  canAdjudicate,
}: DeriveArcaneTableOptions): ArcaneTableViewModel {
  const cardsById = new Map(fixture.cards.map((card) => [card.instanceId, card]));
  const hasNonPriorityView = Boolean(fixture.nonPriorityView);
  const activeServerProjection =
    usingNonPriorityView && fixture.nonPriorityView
      ? fixture.nonPriorityView
      : { priorityPlayerId: fixture.match.priorityPlayerId, availableActions: fixture.availableActions };
  const activeServerView = {
    ...activeServerProjection,
    availableActions: activeServerProjection.availableActions.map((action) => {
      const command = action.backendCommand;
      const label = command?.type === 'activate_ability' ? moonbackPairLabels.get(command.abilityId) : undefined;
      return label ? { ...action, label, abilityLabel: label } : action;
    }),
  };

  const currentPlayer = fixture.players.find((player) => player.id === activeServerView.priorityPlayerId);
  const localPlayer = fixture.players.find((player) => player.isSelf);
  const zones = fixture.zones ?? [];
  const eventZone = zones.find((zone) => zone.id === 'event_deck');
  const situationZone = zones.find((zone) => zone.id === 'situation_deck');
  const pendingReveal = fixture.pendingReveal;

  const canSwapReveal = activeServerView.availableActions.some(
    (action) =>
      action.backendCommand?.type === 'resolve_response' &&
      action.backendCommand.abilityId === 'chaldeas.swap-before-resolve',
  );
  const swapBottom =
    pendingReveal && canSwapReveal
      ? (pendingReveal.kind === 'situation' ? situationZone : eventZone)?.bottomCard
      : undefined;

  // Preserve synthesized target window ONLY if backend did not already emit one.
  const projectedWindows = fixture.interactionWindows ?? [];
  let interactionWindows = projectedWindows;
  if (!projectedWindows.some((window) => window.kind === 'target')) {
    const targetActions = activeServerView.availableActions.filter(
      (action) => action.backendCommand?.type === 'choose_target',
    );
    const firstAction = targetActions[0];
    if (firstAction?.backendCommand?.type === 'choose_target') {
      const firstCmd = firstAction.backendCommand;
      const labelCandidate = (id: string) => {
        const card = cardsById.get(id);
        if (card) return { id, label: card.name, kind: 'card' as const, zone: card.cardType };
        const player = fixture.players.find((candidate) => candidate.id === id);
        if (player) return { id, label: `席位 ${player.seat} · ${player.name}`, kind: 'player' as const };
        const location = fixture.locations.find((candidate) => candidate.id === id);
        if (location) return { id, label: location.name, kind: 'location' as const };
        return { id, label: id, kind: 'option' as const };
      };
      interactionWindows = [
        ...projectedWindows,
        {
          id: firstCmd.decisionId,
          kind: 'target',
          title: '选择目标',
          controllerId: firstAction.ownerPlayerId,
          min: firstAction.minTargets ?? 1,
          max: firstAction.maxTargets ?? 1,
          candidates: (firstAction.targetCandidates ?? []).map(labelCandidate),
          actions: targetActions,
        },
      ];
    }
  }

  // Filter raw choose_target actions out of unprompted dock buttons so user always picks targets manually.
  const dockActions = activeServerView.availableActions.filter(
    (action) =>
      action.backendCommand?.type !== 'choose_target' &&
      (action.kind === 'deploy' || !action.sourceCardInstanceId),
  );

  const abilityPromptActions = activeServerView.availableActions.filter(
    (action) =>
      action.backendCommand?.type === 'activate_ability' &&
      !dismissedAbilityPrompts[action.actionId],
  );

  const reachableLocationIds = new Set<string>();
  for (const action of activeServerView.availableActions) {
    if (
      action.backendCommand?.type === 'deploy_player' ||
      action.backendCommand?.type === 'normal_move'
    ) {
      reachableLocationIds.add(action.backendCommand.locationId);
    }
  }

  const stagedSet = new Set(fixture.self.stagedAttackArea ?? []);
  const cardActionsMap = new Map<string, ClientAvailableAction[]>();
  for (const action of activeServerView.availableActions) {
    if (action.sourceCardInstanceId) {
      const existing = cardActionsMap.get(action.sourceCardInstanceId) ?? [];
      existing.push(action);
      cardActionsMap.set(action.sourceCardInstanceId, existing);
    }
    if (action.targetId && action.targetId !== action.sourceCardInstanceId) {
      const existing = cardActionsMap.get(action.targetId) ?? [];
      existing.push(action);
      cardActionsMap.set(action.targetId, existing);
    }
  }

  const cardStates = new Map<string, ArcaneCardState>();
  for (const card of fixture.cards) {
    const actionsForCard = cardActionsMap.get(card.instanceId) ?? [];
    cardStates.set(card.instanceId, {
      playable: actionsForCard.length > 0,
      selected: Boolean(selectedTargetIds?.has(card.instanceId)),
      staged: stagedSet.has(card.instanceId),
      faceDown: isFaceDownInspectableCard(card),
      chainLegal: actionsForCard.some(
        (action) =>
          action.kind === 'respond' ||
          action.backendCommand?.type === 'resolve_response',
      ),
      locked: false,
      actionCount: actionsForCard.length,
    });
  }

  const seats: ArcaneSeatViewModel[] = fixture.players.map((player) => ({
    player,
    isPriority: player.id === activeServerView.priorityPlayerId,
    totalPower:
      player.totalPower !== undefined
        ? knownField(player.totalPower)
        : unprovidedField(),
  }));

  const locations: ArcaneLocationViewModel[] = fixture.locations.map((location) => {
    const slotCapacity = location.terrainSlots?.length ?? location.workshopManaSlots?.length ?? 0;
    const overflowOccupants = location.terrainOccupants
      ? location.occupants.filter((id) => !location.terrainOccupants!.includes(id))
      : location.occupants.slice(slotCapacity);
    const events = (fixture.battleEvents ?? [])
      .filter((event) => event.locationId === location.id)
      .map((event) => {
        const card = cardsById.get(event.cardId);
        return card ? { id: event.id, label: event.label, card } : null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    return {
      location,
      overflowOccupants,
      events,
      isReachableAction: reachableLocationIds.has(location.id),
    };
  });

  const situationCard = fixture.situation ? cardsById.get(fixture.situation.cardId) : undefined;
  const situation =
    fixture.situation && situationCard
      ? {
          card: situationCard,
          effectText: fixture.situation.effectText,
          manaRecovery: fixture.situation.manaRecovery,
          effects: fixture.situation.effects,
        }
      : undefined;

  const actionTurnIncomplete =
    Boolean(fixture.actionTurn) &&
    (fixture.actionTurn!.movement === 'pending' ||
      fixture.actionTurn!.regularPlay !== 'complete');

  const hasDeploymentActions =
    (fixture.phaseTrack ?? []).some(
      (phase) => phase.id === 'advance' && phase.status === 'current',
    ) &&
    activeServerView.availableActions.some(
      (action) => action.backendCommand?.type === 'deploy_player',
    );

  const decisionPhaseLabel = fixture.match.phase.includes('准备')
    ? '准备'
    : fixture.match.phase.includes('前哨')
      ? '前哨'
      : fixture.match.phase.includes('战斗')
        ? '战斗'
        : '行动';
  const decisionTitle = hasDeploymentActions
    ? '选择部署地点'
    : `完成本次${decisionPhaseLabel}`;
  const endDecisionLabel =
    decisionPhaseLabel === '行动' ? '结束行动' : `完成${decisionPhaseLabel}`;
  const endTurnDisabled =
    hasDeploymentActions ||
    actionTurnIncomplete ||
    Boolean(fixture.outcome) ||
    Boolean(pendingReveal);

  return {
    round: fixture.match.round,
    phase: fixture.match.phase,
    phaseTrack: fixture.phaseTrack ?? [],
    priorityPlayerId: activeServerView.priorityPlayerId,
    currentPlayer,
    usingNonPriorityView,
    hasNonPriorityView,
    seats,
    locations,
    situationDeck: {
      id: 'situation_deck',
      areaCode: 'A1',
      title: '局势牌库',
      count: situationZone?.count ?? 0,
      bottomCard: situationZone?.bottomCard
        ? knownField(situationZone.bottomCard)
        : unprovidedField(),
    },
    eventDeck: {
      id: 'event_deck',
      areaCode: 'B1',
      title: '事件牌库',
      subtitle: '盈月之仪',
      count: eventZone?.count ?? 0,
      bottomCard: eventZone?.bottomCard
        ? knownField(eventZone.bottomCard)
        : unprovidedField(),
    },
    situation,
    availableActions: activeServerView.availableActions,
    playDiagnostics: usingNonPriorityView ? undefined : fixture.playDiagnostics,
    dockActions,
    abilityPromptActions,
    interactionWindows,
    directives: fixture.directives ?? [],
    zones,
    logs: fixture.logs ?? [],
    replay: fixture.replay ?? [],
    finalRanking: fixture.finalRanking ?? [],
    pendingReveal,
    swapBottom,
    lastHandReveal: fixture.lastHandReveal,
    actionTurn: fixture.actionTurn,
    powerPreview: fixture.powerPreview,
    outcome: fixture.outcome,
    backendRejection: fixture.backendRejection,
    optionalAbilityReminder: fixture.optionalAbilityReminder,
    decisionPhaseLabel,
    decisionTitle,
    endDecisionLabel,
    endTurnDisabled,
    cardStates,
    cardsById,
    prAReady: {
      viewerRole: localPlayer ? 'player' : 'spectator',
      localPlayerId: localPlayer?.id,
      priorityPlayerId: activeServerView.priorityPlayerId,
      isPriorityOwner: Boolean(
        localPlayer && localPlayer.id === activeServerView.priorityPlayerId,
      ),
      canAdjudicate,
      protocolBaseline: 'origin-main-a6dc94de',
    },
  };
}
