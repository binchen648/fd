import { isInteraction, routeSevenSeatDecision, referenceSevenMasters, referenceSevenServants } from './seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import { createMatchRoomHub } from '../../src/match-room-hub';
import { chooseFullMatchDecision } from '../../../../e2e/support/full-seven-player-driver';
import type { MatchRoomProjection } from '../../src/match-room';
import type { AbilityCommand } from '../../src/ability/types';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';

// L3: retain the long-match gates and original timeout.
describe('A-ACCEPT-06 complete seven-player integration baseline', () => {
  it('runs seven human seats with a resource-aware active policy and accepted responses through round eleven', async () => {
    const hub = createMatchRoomHub();
    const roomId = 'a-accept-06-active-policy';
    hub.createRoom({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, roomId, seed: 20260907, hostClientId: 'seat-1' });
    for (let seat = 1; seat <= 7; seat++) {
      const id = `seat-${seat}`;
      if (seat > 1) hub.joinRoom(roomId, { clientId: id, displayName: id, role: 'player' });
      hub.selectSeat(roomId, id, seat);
    }
    hub.startMatch(roomId, 'seat-1');
    const startingShinji = hub.getRoom(roomId).session!.state.players.find(p => p.masterCardId === 'master.shinji');
    expect(startingShinji).toBeDefined();
    const { id: shinjiId, servantCardId: shinjiServant } = startingShinji!;
    const replacements: Array<{ from: string; to: string; roundEnded: boolean }> = [];
    const issued: Array<{ round: number; phase: string; playerId: string; command?: AbilityCommand }> = [];
    const abilityIds = new Set<string>();
    let restores = 0;
    let previous: MatchRoomProjection | undefined;
    for (let step = 0; step < 1600; step++) {
      // Yield between commands so Vitest can acknowledge worker RPC updates.
      await setImmediate();
      const project = (clientId: string) => previous?.viewer.clientId === clientId
        ? previous : hub.project(roomId, clientId);
      const firstProjection = project('seat-1');
      const first = firstProjection.match!;
      if (first.outcome) break;
      expect(first.directives.filter(d => d.status === 'pending'), JSON.stringify(issued.slice(-5))).toEqual([]);
      let { projection, command } = routeSevenSeatDecision(hub.getRoom(roomId).session!, firstProjection, project, previous);
      if (step === 0 || (restores === 0 && projection.match!.view.legalActions.some(isInteraction))) {
        const seats = [...firstProjection.seats].sort((a, b) => a.seat - b.seat);
        const reference = chooseFullMatchDecision(seats.map(seat => project(seat.clientId!)));
        expect(projection.viewer.clientId).toBe(reference.projection.viewer.clientId);
        expect(command).toEqual(reference.command);
      }
      const actions = projection.match!.view.legalActions;
      const decision = actions.find(a => a.type === 'choose_target');
      const response = actions.find(a => a.type === 'resolve_response');
      const actor = projection.match!.view.players.find(p => p.id === projection.viewer.playerId)!;
      // This player policy reads only its public/owner projection and printed
      // costs. The separate mandatory-cost test above retains the faulty offer.
      // Completing this game does NOT certify that every offered action works.
      const activeAction = actions.find(a => a.type === 'activate_ability' &&
        !a.abilityId.startsWith('command-spell.') && a.abilityId !== 'false-attendant-book.first-empty-seals' &&
        !(a.abilityId === 'military.attach-support-shot' && actor.mana < 2) &&
        !(a.abilityId === 'support-shot.suppress' && actor.masterCardId !== 'master.maiya' && actor.vp < 2) &&
        // A player may choose to use deck replacement only once; this is not
        // evidence accepting/rejecting the historical timing clarification.
        !(a.abilityId === 'magus-killer.setup' && issued.some(e => e.command && 'abilityId' in e.command && e.command.abilityId === a.abilityId)));
      // Keep Shinji out of battle so the excluded master-change trigger is not
      // deliberately driven by this policy. His other effects have bounded tests.
      const isShinji = actor.masterCardId === 'master.shinji';
      if (decision?.type === 'choose_target') {
        command = { type: 'choose_target', decisionId: decision.decisionId,
          selectedIds: decision.candidates.includes('discard_hand') ? ['discard_hand'] : decision.candidates.slice(0, decision.min) };
      } else if (response) command = response as AbilityCommand;
      else if (activeAction?.type === 'activate_ability') command = {
        type: 'activate_ability', cardInstanceId: activeAction.cardInstanceId, abilityId: activeAction.abilityId,
        ...(activeAction.eventSource ? { eventSource: activeAction.eventSource } : {}),
        ...(activeAction.variableCosts?.length ? { variables: Object.fromEntries(activeAction.variableCosts.map(v => [v.name, Math.min(v.max, Math.max(v.min, 1))])) } : {}),
      };
      else if (first.phase === 'advance' && isShinji) command = actions.find(a => a.type === 'deploy_player' && a.locationId === 'miyama_town') as AbilityCommand | undefined ?? command;
      else if (first.phase === 'action') {
        const movement = actions.find(a => a.type === 'skip_normal_move');
        const skill = !isShinji ? actions.find(a => a.type === 'stage_attack_card' && !a.faceDown && a.cardInstanceId.includes('skill')) : undefined;
        command = movement as AbilityCommand | undefined ?? skill as AbilityCommand | undefined ?? command;
      }
      const entry = { round: first.round, phase: first.phase, playerId: projection.viewer.playerId!, command };
      issued.push(entry);
      const revision = projection.match!.view.revision;
      const beforeSession = hub.getRoom(roomId).session!;
      const beforeMaster = beforeSession.state.players.find(p => p.id === shinjiId)!.masterCardId;
      const logCount = beforeSession.logs.length;
      const result = command ? hub.dispatchCommand(roomId, projection.viewer.clientId, command, revision) : hub.endTurn(roomId, projection.viewer.clientId, revision);
      if (!result.result.ok && process.env.FD_ACCEPT_EVIDENCE) writeFileSync(join(process.env.FD_ACCEPT_EVIDENCE, `active-seven-game-blocked-r${first.round}-${issued.length}.json`), JSON.stringify({
        seed: 20260907, stateInjected: false, steps: issued.length, abilityIds: [...abilityIds], restores,
        round: first.round, phase: first.phase, rejection: result.result.rejection,
        commandWasProjected: command ? actions.some(a => a.type === command!.type && (!('abilityId' in a) || ('abilityId' in command! && a.abilityId === command!.abilityId))) : true,
        commands: issued,
      }, null, 2));
      expect(result.result.ok, JSON.stringify({ ...entry, rejection: result.result.rejection, previous: issued.slice(-4) })).toBe(true);
      const afterSession = hub.getRoom(roomId).session!;
      const afterMaster = afterSession.state.players.find(p => p.id === shinjiId)!.masterCardId;
      if (beforeMaster !== afterMaster) {
        replacements.push({ from: beforeMaster, to: afterMaster,
          roundEnded: afterSession.logs.slice(logCount).some(log => log.type === 'round_end' && log.round === entry.round) });
      }
      previous = result.projection;
      if (command && 'abilityId' in command) abilityIds.add(command.abilityId);
      if (command?.type === 'choose_target' && restores === 0) {
        const room = hub.getRoom(roomId);
        const snapshot = room.serializeRoom();
        hub.restoreRoom(roomId, snapshot);
        previous = undefined;
        restores++;
      }
    }
    const final = hub.project(roomId, 'seat-1').match!;
    if (process.env.FD_ACCEPT_EVIDENCE) writeFileSync(join(process.env.FD_ACCEPT_EVIDENCE, 'active-seven-game.json'), JSON.stringify({
      seed: 20260907, stateInjected: false, steps: issued.length, abilityIds: [...abilityIds], restores,
      round: final.round, stopReason: final.stopReason, outcome: final.outcome, commands: issued,
    }, null, 2));
    expect(final.stopReason, JSON.stringify({ last: issued.slice(-5), abilityIds: [...abilityIds] })).toBe('match_complete');
    expect(final.round).toBe(11);
    expect(abilityIds.size, JSON.stringify([...abilityIds])).toBeGreaterThan(3);
    expect(restores).toBe(1);
    const state = hub.getRoom(roomId).session!.state;
    expect(state.players.find(p => p.id === shinjiId)).toMatchObject({ masterCardId: 'master.sakura', servantCardId: shinjiServant });
    expect(replacements).toEqual([{ from: 'master.shinji', to: 'master.sakura', roundEnded: true }]);
    const book = state.cards.find(c => c.ownerPlayerId === shinjiId && c.definitionId === 'master.shinji.skill.false-attendant-book');
    expect(book).toBeDefined();
    const changes = state.abilityRuntime!.events.filter(e => e.playerId === shinjiId && e.type === 'command_seals_adjusted');
    expect(changes.filter(e => e.abilityId === 'clown.lose-command-seal').map(e => [e.before,e.after])).toEqual([[3,2],[2,1],[1,0]]);
    expect(changes.filter(e => e.abilityId === 'false-attendant-book.first-empty-seals')).toEqual([
      expect.objectContaining({ sourceCardId: book!.instanceId, before: 0, after: 2, delta: 2 }),
    ]);
  }, 90_000);
});
