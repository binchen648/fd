import {expect,it} from 'vitest';
import {createPostOpeningSession,finishOpening,humans,referenceSevenServants} from '../acceptance/seven-roster-test-helpers';
import {restoreMatchSession} from '../../src/match-session';

it.each([
  [9,'situation.fate_night',['miyama_town','shinto','miyama_town','shinto']],
  [10,'situation.gate_of_hell',['miyama_town','miyama_town']],
  [11,'situation.heavens_cup',['miyama_town','miyama_town','miyama_town']],
] as const)('P10-02 round %s uses its fixed situation and only consumes scheduled event cards', (round,situation,locations)=>{
  const auth={persistenceSecret:'p10-closed-shinto',persistenceScope:'p10:closed-shinto'};
  const m=createPostOpeningSession({...auth,seed:20260904,startingServantIds:referenceSevenServants,humanPlayerIds:humans,eventPoolId:'event-set.moon_holy_grail'});
  const draw=m.state.eventDeck.slice();
  expect(draw.length).toBeGreaterThanOrEqual(5);
  (m as unknown as {startRound:(round:number)=>void}).startRound(round);
  finishOpening(m);
  expect(m.state.currentSituationCardId).toBe(situation);
  const placed=m.state.eventPlacements;
  expect(placed.map(row=>row.locationId)).toEqual(locations);
  expect(placed.map(row=>row.eventCardId)).toEqual(draw.slice(0,locations.length));
  expect(m.state.eventDeck).toEqual(draw.slice(locations.length));
  expect(placed.filter(row=>row.locationId==='shinto'&&row.visibility.scope==='hidden_until_trigger')).toHaveLength(round===9?1:0);
  expect(placed.filter(row=>row.locationId==='miyama_town'&&row.visibility.scope==='public')).toHaveLength(round===11?3:2);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect(restored.state.eventPlacements).toEqual(placed);
  expect(restored.state.eventDeck).toEqual(m.state.eventDeck);
});
