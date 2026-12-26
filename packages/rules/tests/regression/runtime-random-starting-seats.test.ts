import { describe, expect, it } from 'vitest';
import { createMatchSession, type MatchSession } from '../../src/match-session';
import { createMatchRoom, restoreMatchRoom } from '../../src/match-room';
import { createAiPublicMemory, HeuristicPolicy } from '../../src/ai';

const roster = {
  preserveRosterOrder: true,
  startingMasterIds: ['master.kayneth','master.waver','master.irisviel','master.kiritsugu','master.olga-marie','master.maiya','master.gatou'],
  startingServantIds: ['servant.artoriac','servant.drake','servant.artoria-alt','servant.achilles','servant.tomoe','servant.kintoki','servant.ereshkigal'],
  manualAiSteps: true,
  offlineReplaySnapshots: 'none' as const,
};
const seats = (s: MatchSession) => Object.fromEntries(s.state.players.map(p => [p.id, p.seat]));
const roles = (s: MatchSession) => Object.fromEntries(s.pairings.map(p => [p.playerId, [p.master.id,p.servant.id]]));
const deck = (s: MatchSession, playerId: string) => s.state.cards.filter(c => c.ownerPlayerId===playerId && ['deck','hand'].includes(c.zone))
  .map(c=>[c.instanceId,c.definitionId,c.zone]);

describe('random starting game seats', () => {
  it('can put the human into every game seat, with seven distinct seats and no changed player ids', () => {
    const seen = new Set<number>();
    for (const seed of [1,2,4,6,9,130,290]) {
      const session=createMatchSession({...roster,seed,randomizeInitialSeats:true,humanPlayerId:'p1'});
      const map=seats(session);
      expect(Object.keys(map).sort()).toEqual(['p1','p2','p3','p4','p5','p6','p7']);
      expect(session.state.players.map(p=>p.seat)).toEqual([1,2,3,4,5,6,7]);
      expect(session.pairings.map(p=>p.seat)).toEqual([1,2,3,4,5,6,7]);
      expect(session.pairings.every(p=>map[p.playerId]===p.seat)).toBe(true);
      expect(session.state.round.prioritySeat).toBe(1);
      seen.add(map.p1!);
    }
    expect([...seen].sort()).toEqual([1,2,3,4,5,6,7]);
  });
  it('preserves fixed fixtures, the original roster and deck shuffle, and seeded reproducibility', () => {
    const fixed=createMatchSession({...roster,seed:4});
    const shuffled=createMatchSession({...roster,seed:4,randomizeInitialSeats:true});
    const again=createMatchSession({...roster,seed:4,randomizeInitialSeats:true});
    expect(seats(fixed)).toEqual({p1:1,p2:2,p3:3,p4:4,p5:5,p6:6,p7:7});
    expect(seats(shuffled)).not.toEqual(seats(fixed));
    expect(seats(again)).toEqual(seats(shuffled));
    expect(roles(shuffled)).toEqual(roles(fixed));
    for (const id of Object.keys(seats(fixed))) expect(deck(shuffled,id)).toEqual(deck(fixed,id));
    expect(shuffled.state.abilityRuntime!.randomState).toBe(fixed.state.abilityRuntime!.randomState);
  });
  it('retains credentials, ownership, bot config and the actual game seating through lobby and signed running restores', () => {
    let room=createMatchRoom({...roster,seed:4,roomId:'random-game-seats',hostClientId:'host',emptySeats:true,
      randomizeInitialSeats:true,soloDefaultAiConfig:{difficulty:'standard'}});
    const guest=room.joinRoom({clientId:'guest',displayName:'Guest'});
    const watcher=room.joinRoom({clientId:'watcher',displayName:'Observer',role:'spectator'});
    room.selectSeat(guest.id,2);
    room.manageBotSeat('host','fill_all');
    room.setAiSeatConfig('host',3,{difficulty:'advanced',archetype:'control'});
    const hostToken=room.getIssuedCredential('host');
    const context=room.getPersistenceContext();
    const lobby=JSON.parse(JSON.stringify(room.serializeRoom()));
    expect(lobby.randomizeInitialSeats).toBe(true);
    room=restoreMatchRoom(lobby,context);
    expect(room.getProjection('host').seats.find(s=>s.playerId==='p1')?.seat).toBe(1);
    expect(()=>room.startMatch('guest')).toThrow();
    room.startMatch('host');
    const expected=seats(room.session!);
    expect(expected.p1).not.toBe(1);
    expect(room.session!.humanPlayerIds).toEqual(['p1','p2']);
    expect(room.session!.getAiSeatConfig('p3')).toEqual({difficulty:'advanced',archetype:'control'});
    for(const [client,id] of [['host','p1'],['guest','p2']]) {
      const p=room.getProjection(client!);
      expect(p.viewer.playerId).toBe(id);
      expect(p.viewer.isHost).toBe(id==='p1');
      expect(p.seats.map(s=>s.seat)).toEqual([1,2,3,4,5,6,7]);
      expect(Object.fromEntries(p.seats.map(s=>[s.playerId,s.seat]))).toEqual(expected);
      expect(Object.fromEntries(p.match!.view.players.map(p=>[p.id,p.seat]))).toEqual(expected);
    }
    const hostView=room.getProjection('host').match!.view;
    const guestView=room.getProjection('guest').match!.view;
    const observer=room.getProjection(watcher.id);
    expect(observer.viewer.playerId).toBeUndefined();
    expect(Object.fromEntries(observer.seats.map(s=>[s.playerId,s.seat]))).toEqual(expected);
    for (const [owner,other,id] of [[hostView,guestView,'p1'],[guestView,hostView,'p2']] as const) {
      const privateIds=new Set(owner.cards.filter(c=>c.ownerPlayerId===id&&c.publiclyVisible!==true).map(c=>c.instanceId));
      expect(privateIds.size).toBeGreaterThan(0);
      expect(other.cards.filter(c=>privateIds.has(c.instanceId))).toEqual([]);
      expect(observer.match!.view.cards.filter(c=>privateIds.has(c.instanceId))).toEqual([]);
    }
    // Internal lobby tokens still refer to stable participant IDs, not the newly shuffled game seat.
    expect(room.seats.find(s=>s.clientId==='host')).toMatchObject({playerId:'p1',seat:1});
    expect(room.seats.find(s=>s.clientId==='guest')).toMatchObject({playerId:'p2',seat:2});
    const snapshot=JSON.parse(JSON.stringify(room.serializeRoom()));
    const restored=restoreMatchRoom(snapshot,context);
    expect(seats(restored.session!)).toEqual(expected);
    expect(restored.reconnect(hostToken).id).toBe('host');
    expect(restored.reconnect(guest.reconnectToken).id).toBe('guest');
    expect(restored.reconnect(watcher.reconnectToken).id).toBe('watcher');
    expect(restored.getProjection('guest').viewer.playerId).toBe('p2');
    expect(restored.session!.getAiSeatConfig('p3')).toEqual({difficulty:'advanced',archetype:'control'});
    expect(()=>restored.startMatch('host')).toThrow();
    expect(seats(restored.session!)).toEqual(expected);
  });
  it('keeps the permutation across the real first-round transition while AI cannot control the human identity', () => {
    const room=createMatchRoom({...roster,seed:4,roomId:'random-seat-next-round',hostClientId:'host',emptySeats:true,
      randomizeInitialSeats:true,soloDefaultAiConfig:{difficulty:'standard'},autoSkipAiHostDirectives:true});
    room.manageBotSeat('host','fill_all');
    room.startMatch('host');
    const expected=seats(room.session!);
    const policy=new HeuristicPolicy();
    let humans=0;
    for(let i=0;i<220 && room.session!.state.round.roundNumber===1;i++){
      const step=room.stepSoloAi('host');
      if(!step.acted){
        expect(step.pauseReason).toBe('human_input');
        const view=room.getProjection('host').match!;
        const decision=policy.decide({playerId:'p1',seat:expected.p1!,seed:4,config:{difficulty:'standard'},
          matchView:view,view:view.view,memory:createAiPublicMemory(view)});
        const result=decision.command.type==='pass_turn'?room.endClientTurn('host'):room.dispatchClientCommand('host',decision.command);
        expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
        humans++;
      }
      expect(seats(room.session!)).toEqual(expected);
    }
    expect(humans).toBeGreaterThan(0);
    expect(room.session!.state.round.roundNumber).toBe(2);
    expect(room.session!.state.round.startingSeat).toBe(2);
    expect(room.session!.logs.filter(l=>l.type==='ai_decision').every(l=>l.payload?.playerId!=='p1')).toBe(true);
  });
});
