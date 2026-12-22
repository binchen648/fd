import type { GameState } from '../schema/game';

export const GOREDOLF_RESOLVE='goredolf.resolve';
export const GOREDOLF_ASCENSION='goredolf.ascension';

/** An actual accepted declaration, not possession of the card or an arbitrary advance-phase use. */
export function committedGoredolfResolve(state: GameState, ownerId:string) {
  const r=state.abilityRuntime;
  if (!r || !state.players.some(p=>p.id===ownerId && p.masterCardId==='master.goredolf' && p.status==='active')) return;
  const source=state.cards.find(c=>c.definitionId==='master.goredolf.skill.s2' && c.ownerPlayerId===ownerId &&
    c.controllerPlayerId===ownerId && r.pack.cards[c.definitionId]?.abilities.some(a=>a.id===GOREDOLF_RESOLVE &&
      a.effects.length===1 && a.effects[0]?.type==='goredolf_commit_resolve'));
  return source && r.events.some(e=>e.type==='goredolf_resolve_committed' && e.abilityId===GOREDOLF_RESOLVE &&
    e.roundNumber===state.round.roundNumber && e.sourceCardId===source.instanceId && e.playerId===ownerId) ? source : undefined;
}

/** Read only at voluntary movement entries. Opponents' forced moves do not call this gate. */
export function goredolfOwnTurnMovementLocked(state: GameState, playerId:string):boolean {
  return ['action','battle'].includes(state.round.activePhase) &&
    state.players.some(p=>p.id===playerId && p.seat===state.round.prioritySeat) && !!committedGoredolfResolve(state,playerId);
}
