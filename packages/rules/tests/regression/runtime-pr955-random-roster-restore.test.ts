import {expect,it} from 'vitest';
import {createRandomRosterSession,finishOpening,humans} from '../acceptance/seven-roster-test-helpers';
import {restoreMatchSession} from '../../src/match-session';
import {validBeastCustodyForRestore} from '../../src/ability/chaos-beast-deck';

it('preserves native Chaos custody and Ryougi in a randomly dealt production match through real opening and signed replay', ()=>{
  const auth={persistenceSecret:'pr955-native-random-roster',persistenceScope:'pr955-native-random-roster'};
  let session: ReturnType<typeof createRandomRosterSession>|undefined;
  for(let i=0;i<256;i++){
    const candidate=createRandomRosterSession({...auth,seed:20260907+i,humanPlayerIds:humans});
    const masters=candidate.state.players.map(p=>p.masterCardId);
    if(masters.includes('master.chaos')&&masters.includes('master.shiki-ryougi')) {session=candidate;break;}
  }
  expect(session).toBeDefined();
  const room=session!;
  expect(room.state.players).toHaveLength(7);
  expect(validBeastCustodyForRestore(room.state)).toBe(true);
  const original=restoreMatchSession(room.serializeSession(),auth);
  expect(original.state.players.map(p=>p.masterCardId)).toEqual(room.state.players.map(p=>p.masterCardId));
  expect(original.replaySnapshots).toEqual(room.replaySnapshots);
  finishOpening(room);
  expect(room.state.round.activePhase).toBe('preparation');
  const restored=restoreMatchSession(room.serializeSession(),auth);
  expect(restored.state.cards).toEqual(room.state.cards);
  expect(restored.replaySnapshots).toEqual(room.replaySnapshots);
  expect(validBeastCustodyForRestore(restored.state)).toBe(true);
  const beast=restored.state.cards.find(c=>c.instanceId.startsWith('chaos-beast:')&&c.zone==='definition_side_deck');
  expect(beast).toBeDefined();
  restored.state.abilityRuntime!.cardState[beast!.instanceId]!.faceDown=false;
  expect(validBeastCustodyForRestore(restored.state)).toBe(false);
  expect(()=>restoreMatchSession(restored.serializeSession(),auth)).toThrow('Invalid MatchSession state container');
});
