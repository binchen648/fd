import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {countActualSealUsingOpponents,lastRulerUseAgainst,recordActualSealUse} from '../packages/rules/src/ability/actual-seal-use';

it('counts distinct seal users in the current combat, not recipients or repeated uses; preserves round and target history',()=>{
  const s=createSeededGameState({activeSeats:[1,2,3,4]});
  rules.initializeAbilityRuntime(s,rules.loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'seal-use-test',cards:[]}));
  const round=s.round.roundNumber;
  recordActualSealUse(s,'p2');
  recordActualSealUse(s,'p2','p3');
  recordActualSealUse(s,'p4','p3');
  recordActualSealUse(s,'p1');
  expect(countActualSealUsingOpponents(s,'p1',['p1','p2','p2','p3'])).toBe(1);
  expect(countActualSealUsingOpponents(s,'p1',['p2','p3'])).toBe(0);
  expect(lastRulerUseAgainst(s,'p2','p3')).toBe(round);
  expect(lastRulerUseAgainst(s,'p3','p2')).toBeUndefined();
  const restored=structuredClone(s);
  restored.round.roundNumber++;
  expect(countActualSealUsingOpponents(restored,'p1',['p1','p2','p4'])).toBe(0);
  expect(lastRulerUseAgainst(restored,'p2','p3')).toBe(round);
});
