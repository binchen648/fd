import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/ability/types';
import { dispatchAbilityCommand, getLegalActions, initializeActionTurns } from '../../src/ability/interpreter';
import { situationById, type MatchSituationDefinition } from '../../src/core/match-situations';
import { movePlayer } from '../../src/core/movement';
import { alicePhantom } from '../../src/ability/alice-play-and-loss';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, humans, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'workshop-capacity-test',persistenceScope:'workshop-capacity-test'};
const cases = [
  [8, 'situation.furious', 3, true], [8, 'situation.furious', 4, false],
  [9, 'situation.fate_night', 1, true], [9, 'situation.fate_night', 3, true], [9, 'situation.fate_night', 4, false],
  [10, 'situation.gate_of_hell', 0, true], [10, 'situation.gate_of_hell', 1, false],
  [11, 'situation.heavens_cup', 0, true], [11, 'situation.heavens_cup', 1, false],
] as const;
function setup(round: number, situationId: string, count: number) {
  const room = createPostOpeningSession({ ...auth, seed: 394, humanPlayerIds: humans, preserveRosterOrder: true });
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
    const {room,s,actorId,sealId} = setup(10,'situation.gate_of_hell',0);
    expect(dispatchAbilityCommand(s,actorId,{type:'activate_ability',cardInstanceId:sealId,abilityId:'command-spell.free-move'}).ok).toBe(true);
    const pending=s.abilityRuntime!.pendingDecision!;
    expect(pending.candidates).toContain(workshop);
    // A valid signed pending window keeps its offered target and payment state.
    const restored=restoreMatchSession(room.serializeSession(),auth);
    expect(restored.state.abilityRuntime!.pendingDecision).toEqual(pending);
    for(const current of [s,restored.state]){
      current.players.find(p=>p.id!==actorId)!.locationId=workshop;
      const before=JSON.stringify(current);
      expect(dispatchAbilityCommand(current,actorId,{type:'choose_target',decisionId:pending.id,selectedIds:[workshop]}).ok).toBe(false);
      expect(JSON.stringify(current)).toBe(before);
    }
  });
  it('same physical player staying in its workshop does not add another resident',()=>{
    const {s,actorId}=setup(10,'situation.gate_of_hell',1);
    s.players.find(p=>p.id===actorId)!.locationId=workshop;
    expect(movePlayer(s,{playerId:actorId,to:workshop,movementKind:'effect'}).moved).toBe(true);
  });
  it('Alice placement uses the old occupancy check even at her main pawn location',()=>{
    const room=createPostOpeningSession({seed:394,humanPlayerIds:humans,preserveRosterOrder:true,
      startingMasterIds:['master.alice',...referenceSevenMasters.slice(1)]});
    const s=room.state,actor=s.players.find(p=>p.masterCardId==='master.alice')!;
    s.round.activePhase='advance';s.round.prioritySeat=actor.seat;
    for(const p of s.players)p.locationId='magic_workshop';
    actor.locationId='miyama_town';
    s.players.find(p=>p.id!==actor.id)!.locationId='miyama_town';
    s.ruleOverrides={...s.ruleOverrides,occupancyLimitByLocation:{miyama_town:1}};
    const source=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='master.alice.skill.s1')!;
    const reply=room.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'alice.s1.deploy'});
    expect(reply.ok,JSON.stringify(reply.rejection)).toBe(true);
    const decision=s.abilityRuntime!.pendingDecision!;
    expect(decision.candidates).not.toContain('miyama_town');
    expect(decision.candidates).toContain('shinto');
    const before=JSON.stringify(s);
    expect(room.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:decision.id,selectedIds:['miyama_town']}).ok).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
    expect(room.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:decision.id,selectedIds:['shinto']}).ok).toBe(true);
  });
  it('an actual Alice phantom mirrors into the only workshop place and blocks another player',()=>{
    const room=createPostOpeningSession({...auth,seed:394,humanPlayerIds:humans,preserveRosterOrder:true,
      startingMasterIds:['master.alice',...referenceSevenMasters.slice(0,6)]});
    const s=room.state,alice=s.players.find(p=>p.masterCardId==='master.alice')!,
      actor=s.players.find(p=>p.masterCardId==='master.kayneth')!;
    Object.assign(s.round,{roundNumber:10,activePhase:'advance',prioritySeat:alice.seat});
    s.eventPlacements=[];s.currentSituationModifiers=[];
    const situation=situationById.get('situation.gate_of_hell')!;
    s.currentSituationCardId=situation.id;
    (room as unknown as {applySituationModeState(state:GameState,situation:MatchSituationDefinition):void}).applySituationModeState(s,situation);
    // Bounded prior-position fixture: shinto is now closed; the existing primary pawn may leave.
    for(const p of s.players){p.locationId='recon';p.mana=12;}
    alice.locationId='shinto';actor.locationId='shinto';
    const source=s.cards.find(c=>c.ownerPlayerId===alice.id&&c.definitionId==='master.alice.skill.s1')!;
    const send=(pid:string,cmd:Parameters<typeof dispatchAbilityCommand>[2])=>{
      const out=dispatchAbilityCommand(s,pid,cmd);expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
    };
    send(alice.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'alice.s1.deploy'});
    send(alice.id,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['miyama_town']});
    expect(alicePhantom(s,alice.id)?.location).toBe('miyama_town');
    Object.assign(s.round,{activePhase:'action',prioritySeat:alice.seat});initializeActionTurns(s);
    send(alice.id,{type:'skip_normal_move'});
    const aliceSeal=s.cards.find(c=>c.ownerPlayerId===alice.id&&c.definitionId==='master.alice.command-spell')!;
    send(alice.id,{type:'activate_ability',cardInstanceId:aliceSeal.instanceId,abilityId:'command-spell.free-move'});
    send(alice.id,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['miyama_town']});
    expect(s.players.find(p=>p.id===alice.id)!.locationId).toBe('miyama_town');
    expect(alicePhantom(s,alice.id)?.location).toBe(workshop);
    expect(s.players.some(p=>p.locationId===workshop)).toBe(false);
    s.round.prioritySeat=actor.seat;
    send(actor.id,{type:'skip_normal_move'});
    const seal=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='master.kayneth.command-spell')!;
    send(actor.id,{type:'activate_ability',cardInstanceId:seal.instanceId,abilityId:'command-spell.free-move'});
    const pending=s.abilityRuntime!.pendingDecision!;
    expect(pending.candidates).not.toContain(workshop);
    const before=JSON.stringify(s);
    expect(dispatchAbilityCommand(s,actor.id,{type:'choose_target',decisionId:pending.id,selectedIds:[workshop]}).ok).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
    // Make the actual route accessible for a core effect entry probe (printed links are forward-only).
    s.map=structuredClone(s.map);
    s.map.locations.find(l=>l.id==='shinto')!.movementLinks.push(workshop);
    expect(movePlayer(s,{playerId:actor.id,to:workshop,movementKind:'effect'}).reason).toBe('destination_blocked');
    // Alice's own primary joining the existing phantom still counts as the same player.
    s.map.locations.find(l=>l.id==='miyama_town')!.movementLinks.push(workshop);
    expect(movePlayer(s,{playerId:alice.id,to:workshop,movementKind:'effect'}).moved).toBe(true);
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
