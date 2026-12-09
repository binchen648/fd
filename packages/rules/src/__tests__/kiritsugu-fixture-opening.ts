import type { MatchSession } from '../match-session';
import type { MatchRoom } from '../match-room';

function openingDeckChoice(session: MatchSession) {
  const decision = session.state.abilityRuntime?.pendingDecision;
  if (session.state.round.roundNumber !== 1 || session.state.round.activePhase !== 'round_start' ||
    decision?.context.abilityId !== 'magus-killer.setup' || decision.context.event?.type !== 'game_start') return;
  const actor = decision.controllerId;
  const legal = session.getPlayerView(actor).legalActions.find(a => a.type === 'choose_target' && a.decisionId === decision.id);
  if (legal?.type !== 'choose_target' || legal.min !== 1 || legal.max !== 1) throw new Error('Expected the real opening replacement decision');
  // These scenarios test later turns. Choose the bottom eligible card so their opening-hand fixture stays stable.
  // Only fixture code reads the shuffled deck; no production projection discloses its order.
  const selected = [...session.state.cards].reverse().find(card => card.ownerPlayerId === actor && card.zone === 'deck' &&
    legal.candidates.includes(card.instanceId));
  if (!selected) throw new Error('No legal opening deck card');
  return { actor, command: { type:'choose_target' as const, decisionId:legal.decisionId, selectedIds:[selected.instanceId] } };
}

/** Pay only the new mandatory opening choice; leave draws and all other opening responses to the scenario. */
export function afterKiritsuguSetup(session: MatchSession): MatchSession {
  const step = openingDeckChoice(session);
  if (step && !session.dispatchPlayerAction(step.actor, step.command).ok) throw new Error('Opening replacement rejected');
  return session;
}

/** Same choice for authenticated room fixtures, through its normal room entry point. */
export function afterRoomKiritsuguSetup(room: MatchRoom): MatchRoom {
  const step = room.session && openingDeckChoice(room.session);
  if (step) {
    const projection = room.getProjection(room.hostClientId);
    const client = projection.seats.find(seat => seat.playerId === step.actor)?.clientId;
    if (!client || !room.dispatchClientCommand(client, step.command).ok) throw new Error('Opening replacement rejected by room');
  }
  return room;
}
