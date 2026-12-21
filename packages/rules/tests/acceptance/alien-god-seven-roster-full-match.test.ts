import { finishOpening, isInteraction, routeSevenSeatDecision, referenceSevenMasters, referenceSevenServants } from './seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import { createMatchRoomHub } from '../../src/match-room-hub';
import { chooseFullMatchDecision } from '../../../../e2e/support/full-seven-player-driver';
import type { MatchRoomProjection } from '../../src/match-room';
import type { AbilityCommand } from '../../src/ability/types';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';

// Controlled start at R8. All subsequent player commands, draws, settlements and restores use the real room.
describe('Alien God seven-player integration', () => {
  it('continues a controlled real seven-seat R8 match through all three Alien climax rounds and restores it', async () => {
    const hub = createMatchRoomHub();
    const roomId = 'alien-god-seven-active-policy';
    hub.createRoom({ startingMasterIds: ['master.olga-marie','master.peperoncino',...referenceSevenMasters.slice(0,5)], startingServantIds: ['servant.shakespeare',...referenceSevenServants.slice(1)], roomId, seed: 20260907, preserveRosterOrder: true, hostClientId: 'seat-1' });
    for (let seat = 1; seat <= 7; seat++) {
      const id = `seat-${seat}`;
      if (seat > 1) hub.joinRoom(roomId, { clientId: id, displayName: id, role: 'player' });
      hub.selectSeat(roomId, id, seat);
    }
    hub.startMatch(roomId, 'seat-1');
    expect(hub.project(roomId,'seat-1').match!.view.players.find(p=>p.id==='p1')?.masterCardId).toBe('master.olga-marie');
    const opening=hub.getRoom(roomId).session!;
    finishOpening(opening);
    expect(opening.state.players).toHaveLength(7);
    const vps=[25,23,19,15,9,7,3];
    opening.state.players.forEach((player,i)=>{player.vp=vps[i]!;});
    opening.state.round={...opening.state.round,roundNumber:8,activePhase:'round_start'};
    expect(opening.stepAiOnce()).toMatchObject({acted:true,actionType:'start_round'});
    const issued: Array<{ round: number; phase: string; playerId: string; command?: AbilityCommand }> = [];
    const abilityIds = new Set<string>();
    let restores = 0;
    let arrangedOcean = false;
    const oceanId='event.alien_god.divine_ocean';
    const restoredSituations = new Set<string>();
    let previous: MatchRoomProjection | undefined;
    for (let step = 0; step < 1600; step++) {
      // Yield between commands so Vitest can acknowledge worker RPC updates.
      await setImmediate();
      const project = (clientId: string) => previous?.viewer.clientId === clientId
        ? previous : hub.project(roomId, clientId);
      const firstProjection = project('seat-1');
      const first = firstProjection.match!;
      const live=hub.getRoom(roomId).session!.state;
      // This is a controlled R8 fixture: guarantee the previously failing Ocean path is exercised.
      if (!arrangedOcean && first.round===9 && live.lostbeltEventPile) {
        const pile=live.lostbeltEventPile;
        expect(pile.drawn).toHaveLength(0);
        expect(pile.remaining).toContain(oceanId);
        pile.remaining=[oceanId,...pile.remaining.filter(id=>id!==oceanId)];
        arrangedOcean=true;
      }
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
      const olive = actions.find(a => a.type === 'activate_ability' && a.abilityId === 'sc-shakespeare-2.role-reversal' && actor.masterCardId==='master.olga-marie');
      const ocean = actions.find(a=>a.type==='activate_ability' && a.abilityId===oceanId+'.exchange-legacy');
      const activeAction = olive ?? ocean ?? actions.find(a => a.type === 'activate_ability' &&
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
      else if (first.phase === 'advance') {
        const site=actor.id === 'p1' ? 'miyama_town' : (first.round <= 8 && !isShinji ? 'shinto' : 'magic_workshop');
        command=actions.find(a => a.type==='deploy_player' && a.locationId===site) as AbilityCommand | undefined ?? command;
      }
      else if (first.phase === 'action') {
        const movement = actions.find(a => a.type === 'skip_normal_move');
        const skill = actions.find(a => a.type === 'stage_attack_card' && !a.faceDown && a.cardInstanceId.includes('skill'));
        command = movement as AbilityCommand | undefined ?? skill as AbilityCommand | undefined ?? command;
      }
      const entry = { round: first.round, phase: first.phase, playerId: projection.viewer.playerId!, command };
      issued.push(entry);
      if(step%40===0 && process.env.FD_ACCEPT_EVIDENCE) writeFileSync(join(process.env.FD_ACCEPT_EVIDENCE,'uolga-r8-r11-progress.json'),JSON.stringify(entry));
      const revision = projection.match!.view.revision;
      const result = command ? hub.dispatchCommand(roomId, projection.viewer.clientId, command, revision) : hub.endTurn(roomId, projection.viewer.clientId, revision);
      if (!result.result.ok && process.env.FD_ACCEPT_EVIDENCE) writeFileSync(join(process.env.FD_ACCEPT_EVIDENCE, `active-seven-game-blocked-r${first.round}-${issued.length}.json`), JSON.stringify({
        seed: 20260907, stateInjected: true, steps: issued.length, abilityIds: [...abilityIds], restores,
        round: first.round, phase: first.phase, rejection: result.result.rejection,
        commandWasProjected: command ? actions.some(a => a.type === command!.type && (!('abilityId' in a) || ('abilityId' in command! && a.abilityId === command!.abilityId))) : true,
        commands: issued,
      }, null, 2));
      expect(result.result.ok, JSON.stringify({ ...entry, rejection: result.result.rejection, previous: issued.slice(-4) })).toBe(true);
      previous = result.projection;
      if (command && 'abilityId' in command) abilityIds.add(command.abilityId);
      const situationId=hub.getRoom(roomId).session!.state.currentSituationCardId;
      if ((command?.type === 'choose_target' && restores === 0) || situationId?.startsWith('situation.alien_god.') && !restoredSituations.has(situationId)) {
        const room = hub.getRoom(roomId);
        const snapshot = room.serializeRoom();
        hub.restoreRoom(roomId, snapshot);
        previous = undefined;
        restores++;
        if(situationId?.startsWith('situation.alien_god.'))restoredSituations.add(situationId);
      }
    }
    const final = hub.project(roomId, 'seat-1').match!;
    if (process.env.FD_ACCEPT_EVIDENCE) writeFileSync(join(process.env.FD_ACCEPT_EVIDENCE, 'active-seven-game.json'), JSON.stringify({
      seed: 20260907, stateInjected: true, steps: issued.length, abilityIds: [...abilityIds], restores,
      round: final.round, stopReason: final.stopReason, outcome: final.outcome, commands: issued,
      status:hub.getRoom(roomId).session!.state.players.map(p=>({id:p.id,vp:p.vp,status:p.status,master:p.masterCardId})),
      keyLog:hub.getRoom(roomId).session!.logs.filter(l=>l.type==='olive_branch_identity_replaced'||l.type==='standard_round_end_resolved'||l.type==='round_cards_discarded').map(l=>({type:l.type,round:l.round,payload:l.payload})),
    }, null, 2));
    expect(final.stopReason, JSON.stringify({ last: issued.slice(-5), abilityIds: [...abilityIds] })).toBe('match_complete');
    expect(final.round).toBe(11);
    expect(abilityIds.size, JSON.stringify([...abilityIds])).toBeGreaterThan(3);
    expect(restores).toBeGreaterThanOrEqual(3);
    expect(restoredSituations.size).toBe(3);
    expect(arrangedOcean).toBe(true);
    expect(issued.some(step=>step.round===10 && step.command?.type==='activate_ability' && step.command.abilityId===oceanId+'.exchange-legacy')).toBe(true);
    const session = hub.getRoom(roomId).session!;
    expect(session.logs.filter(entry=>entry.type==='olive_branch_identity_replaced')).toHaveLength(1);
    expect(session.state.situationDiscardPile?.slice(-3)).toEqual(['situation.alien_god.blank_earth','situation.alien_god.lostbelt_expansion','situation.alien_god.fantasy_tree']);
    expect(session.state.lostbeltEventPile?.drawn).toHaveLength(5);
    expect(session.logs.filter(entry=>entry.type==='final_scoring')).toHaveLength(1);
    hub.restoreRoom(roomId,hub.getRoom(roomId).serializeRoom());
    expect(hub.project(roomId,'seat-1').match!.outcome).toEqual(final.outcome);
    expect(hub.getRoom(roomId).session!.state.players.find(p => p.masterCardId === 'master.shinji')).toBeDefined();
  }, 180_000);
});
