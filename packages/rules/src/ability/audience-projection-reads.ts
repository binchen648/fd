import type { GameState } from '../schema/game';
import type {
  AbilityRuntime, AbilityPlayerView, InternalResolutionChainState, PlayerId,
  ProjectedExposedCardEntry, ProjectedResolutionChain, ProjectedResolutionNode,
} from './types';

// These read-side projections consume the existing exposure ledger or already
// audience-filtered card DTOs. They grant no current card/face authorization.

export function projectExposedIntelForViewer(
  s: GameState,
  viewerId: string,
  runtime: (s: GameState) => AbilityRuntime,
): Record<PlayerId, ProjectedExposedCardEntry[]> | undefined {
  const ledger = runtime(s).cardExposureLedger ?? [];
  if (!ledger.length) return undefined;
  const isSpectator = viewerId.startsWith('spectator:') || !s.players.some(p => p.id === viewerId);
  const grouped: Record<PlayerId, ProjectedExposedCardEntry[]> = {};
  for (const entry of ledger) {
    const visible = entry.scope === 'public'
      ? true
      : (!isSpectator && (viewerId === entry.ownerPlayerId ? entry.ownerNotified === true : entry.viewerIds.includes(viewerId)));
    if (!visible) continue;
    (grouped[entry.ownerPlayerId] ??= []).push({
      instanceId: entry.instanceId,
      definitionId: entry.definitionId,
      ownerPlayerId: entry.ownerPlayerId,
      scope: entry.scope,
      firstExposedRound: entry.firstExposedRound,
    });
  }
  return Object.keys(grouped).length ? grouped : undefined;
}

export function isCardVisibleInProjectedCards(
  viewCards: readonly AbilityPlayerView['cards'][number][],
  cardInstanceId?: string,
): boolean {
  return Boolean(
    cardInstanceId &&
      viewCards.some((card) => card.instanceId === cardInstanceId && card.definitionId !== undefined),
  );
}

export function projectResolutionChainForViewer(
  viewCards: readonly AbilityPlayerView['cards'][number][],
  chain: InternalResolutionChainState | undefined,
  viewerId: string,
): ProjectedResolutionChain | undefined {
  if (!chain || chain.closed || !chain.nodes.length) return undefined;
  const projectedNodes: ProjectedResolutionNode[] = chain.nodes.map((node) => {
    const isPrivateOther = Boolean(
      node.privateToActor &&
        node.actorPlayerId &&
        node.actorPlayerId !== viewerId,
    );
    const sourceVisible = !isPrivateOther && isCardVisibleInProjectedCards(viewCards, node.sourceCardInstanceId);
    const responseVisible = !isPrivateOther && isCardVisibleInProjectedCards(viewCards, node.responseCardInstanceId);
    // B3: On a response node, abilityId/abilityCategory belong to the responding card (responseCardInstanceId),
    // so a public triggering source card must NEVER authorize revealing an invisible responding card's abilityId/abilityCategory.
    const abilityAuthorized =
      !isPrivateOther &&
      (node.actorPlayerId === viewerId ||
        (node.kind === 'response' ? responseVisible : sourceVisible));
    const canSeeAbility = abilityAuthorized && node.abilityId !== undefined;
    const canSeeCategory = abilityAuthorized && node.abilityCategory !== undefined;
    // B3: windowId embeds ability identifiers and is only needed by the window's controller while waiting.
    const canSeeWindowId = Boolean(node.windowId && node.actorPlayerId === viewerId && node.status === 'waiting');
    const visibleTargetCards = !isPrivateOther ? node.targetCardInstanceIds?.filter((id) =>
      isCardVisibleInProjectedCards(viewCards, id),
    ) : undefined;
    return {
      nodeId: node.nodeId,
      ...(node.parentNodeId ? { parentNodeId: node.parentNodeId } : {}),
      kind: node.kind,
      status: isPrivateOther ? 'waiting' : node.status,
      ...(!isPrivateOther && node.effectOutcome ? { effectOutcome: node.effectOutcome } : {}),
      ...(!isPrivateOther && node.actorPlayerId ? { actorPlayerId: node.actorPlayerId } : {}),
      ...(sourceVisible && node.sourceCardInstanceId ? { sourceCardInstanceId: node.sourceCardInstanceId } : {}),
      ...(responseVisible && node.responseCardInstanceId ? { responseCardInstanceId: node.responseCardInstanceId } : {}),
      ...(canSeeAbility && node.abilityId ? { abilityId: node.abilityId } : {}),
      ...(canSeeCategory && node.abilityCategory ? { abilityCategory: node.abilityCategory } : {}),
      ...(visibleTargetCards?.length ? { targetCardInstanceIds: visibleTargetCards } : {}),
      ...(!isPrivateOther && node.affectedLocationIds?.length ? { affectedLocationIds: [...node.affectedLocationIds] } : {}),
      ...(canSeeWindowId && node.windowId ? { windowId: node.windowId } : {}),
      ...(!isPrivateOther && node.negatedByNodeId ? { negatedByNodeId: node.negatedByNodeId } : {}),
    };
  });
  const resolvingNode = chain.resolvingNodeId
    ? projectedNodes.find((node) => node.nodeId === chain.resolvingNodeId)
    : undefined;
  const currentResolvingCardId = resolvingNode?.responseCardInstanceId ?? resolvingNode?.sourceCardInstanceId;
  return {
    chainId: chain.chainId,
    ...(chain.resolvingNodeId ? { resolvingNodeId: chain.resolvingNodeId } : {}),
    ...(currentResolvingCardId ? { currentResolvingCardId } : {}),
    nodes: projectedNodes,
  };
}
