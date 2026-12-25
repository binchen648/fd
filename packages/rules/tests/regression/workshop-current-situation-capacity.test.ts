import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/ability/types';
import { dispatchAbilityCommand, getLegalActions, initializeActionTurns } from '../../src/ability/interpreter';
import { situationById, type MatchSituationDefinition } from '../../src/core/match-situations';
import { movePlayer } from '../../src/core/movement';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';

const cases = [
  [8, 'situation.furious', 3, true], [8, 'situation.furious', 4, false],
  [9, 'situation.fate_night', 1, true], [9, 'situation.fate_night', 3, true], [9, 'situation.fate_night', 4, false],
  [10, 'situation.gate_of_hell', 0, true], [10, 'situation.gate_of_hell', 1, false],
  [11, 'situation.heavens_cup', 0, true], [11, 'situation.heavens_cup', 1, false],
] as const;
function setup(round: number, situationId: string, count: number) {
  const room = createPostOpeningSession({ seed: 394, humanPlayerIds: humans, preserveRosterOrder: true });
  const s = room.state, actor = s.players.find(p => p.masterCardId === 'master.kayneth')!;
  const seal = s.cards.find(c => c.ownerPlayerId === actor.id && c.definitionId === 'master.kayneth.command-spell')!;
  actor.mana = 12; actor.locationId = 'miyama_town';
  for (const [index,p] of s.players.filter(p=>p.id!==actor.id).entries()) p.locationId = index < count ? 'magic_workshop' : 'recon';
  Object.assign(s.round, { roundNumber: round, activePhase: 'action', prioritySeat: actor.seat, startingSeat: actor.seat });
  s.eventPlacements = []; s.currentSituationModifiers = [];
  const situation = situationById.get(situationId)!;
  expect(situation).toBeDefined();
  s.currentSituationCardId = situation.id;
  (room as unknown as { applySituationModeState(state:GameState,situation:MatchSituationDefinition):void }).applySituationModeState(s,situation);
  initializeActionTurns(s);
  expect(dispatchAbilityCommand(s, actor.id, {type:'skip_normal_move'}).ok).toBe(true);
  return { room, s, actorId: actor.id, sealId: seal.instanceId };
}
const workshop = 'magic_workshop';
describe('native situation occupancy applies to actual free movement', () => {
  it.each(cases)('R%s %s with %s existing workshop occupants allows entry=%s', (round, situation, count, allowed) => {
    const {s,actorId,sealId} = setup(round,situation,count);
    const used=dispatchAbilityCommand(s,actorId,{type:'activate_ability',cardInstanceId:sealId,abilityId:'command-spell.free-move'});
    const pending=s.abilityRuntime!.pendingDecision;
    expect(!!pending?.candidates.includes(workshop)).toBe(allowed);
    if (!pending) { expect(allowed).toBe(false); expect(used.ok).toBe(false); return; }
    const before=s.players.find(p=>p.id===actorId)!.locationId;
    const move=dispatchAbilityCommand(s,actorId,{type:'choose_target',decisionId:pending.id,selectedIds:[workshop]});
    expect(move.ok).toBe(allowed);
    expect(s.players.find(p=>p.id===actorId)!.locationId).toBe(allowed?workshop:before);
  });
  it('rejects a stale workshop choice when another player enters after offer',()=>{
    const {s,actorId,sealId} = setup(10,'situation.gate_of_hell',0);
    expect(dispatchAbilityCommand(s,actorId,{type:'activate_ability',cardInstanceId:sealId,abilityId:'command-spell.free-move'}).ok).toBe(true);
    const pending=s.abilityRuntime!.pendingDecision!;
    expect(pending.candidates).toContain(workshop);
    s.players.find(p=>p.id!==actorId)!.locationId=workshop;
    const before=JSON.stringify(s.players);
    expect(dispatchAbilityCommand(s,actorId,{type:'choose_target',decisionId:pending.id,selectedIds:[workshop]}).ok).toBe(false);
    expect(JSON.stringify(s.players)).toBe(before);
  });
  it.each(['normal','effect'] as const)('ordinary/effect core move (%s) enforces current situation before committing',movementKind=>{
    const {s,actorId}=setup(10,'situation.gate_of_hell',1);
    // Bounded legal route fixture: the printed map has no ordinary reverse arrow into the workshop.
    s.map=structuredClone(s.map);
    s.map.locations.find(l=>l.id==='miyama_town')!.movementLinks.push(workshop);
    const blocked=movePlayer(s,{playerId:actorId,to:workshop,movementKind});
    expect(blocked.moved).toBe(false);expect(blocked.reason).toBe('destination_blocked');
    s.players.find(p=>p.locationId===workshop)!.locationId='recon';
    const allowed=movePlayer(s,{playerId:actorId,to:workshop,movementKind});
    expect(allowed.moved).toBe(true);expect(allowed.nextState.players.find(p=>p.id===actorId)?.locationId).toBe(workshop);
  });
});
