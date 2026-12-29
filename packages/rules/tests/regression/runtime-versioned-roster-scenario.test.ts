import {expect,it} from 'vitest';
import {scenarioRoster} from '../../../../e2e/support/fixed-roster-fixture';
import {createScenarioSession,createScenarioRoom,createIntentionalRandomSession,humans} from '../acceptance/seven-roster-test-helpers';
import type {MatchSession} from '../../src/match-session';

const id='legacy-7006baa9-20260905';
function ordered(session:MatchSession){
  return session.pairings.map(p=>[p.playerId,p.master.id,p.servant.id]);
}
const expected=()=>{
  const r=scenarioRoster(id,1);
  return r.masterIds.map((master,index)=>[`p${index+1}`,master,r.servantIds[index]]);
};
it('uses the recorded ordered native roster while explicitly leaving or completing real opening choices',()=>{
  const waiting=createScenarioSession('legacy-7006baa9-20260905',1,'pending',{humanPlayerIds:humans});
  expect(ordered(waiting)).toEqual(expected());
  expect(waiting.state.round.activePhase).toBe('round_start');
  expect(Boolean(waiting.state.abilityRuntime!.pendingDecision||waiting.state.abilityRuntime!.responseWindows.length)).toBe(true);
  const complete=createScenarioSession('legacy-7006baa9-20260905',1,'complete',{humanPlayerIds:humans});
  expect(ordered(complete)).toEqual(expected());
  expect(complete.state.round.activePhase).not.toBe('round_start');
  const r=complete.state.abilityRuntime!;
  expect(r.pack.characters['master.kiritsugu']).toBeDefined();
  expect(r.pack.characters['servant.achilles']).toBeDefined();
});
it('preserves a fixed scenario in a real lobby and native room launch rather than constructing a fake session',()=>{
  const room=createScenarioRoom('legacy-7006baa9-20260905',1,'lobby',{hostClientId:'host',manualAiSteps:true});
  expect(room.session).toBeUndefined();
  room.startMatch(room.hostClientId);
  expect(ordered(room.session!)).toEqual(expected());
});
it('intentional full-catalog random roster route rejects fixed role overrides rather than masquerading as random',()=>{
  expect(()=>createIntentionalRandomSession('catalog-admission',{startingMasterIds:['master.kayneth']})).toThrow(/must not fix a roster/);
});
