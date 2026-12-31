import { isDeepStrictEqual } from 'node:util';
import { expect, it } from 'vitest';
import {
  readPendingRefundedTerminalReceipt, readProcessedTerminalResults, readRefundedTerminalReceipt,
} from '../../src/ability/battle-terminal-evidence';
import type { AbilityEvent, TrustedBattleResultSnapshot } from '../../src/ability/types';

const round = 4;
const phaseId = 'battle-phase:4';
const terminalId = phaseId + ':after_battle_ended';
type Runtime = Parameters<typeof readRefundedTerminalReceipt>[0];

function event(resultIds: string[] = ['b', 'a']): AbilityEvent {
  return {id:terminalId,type:'after_battle_ended',battlePhaseResolutionId:phaseId,resultIds};
}
function result(id: string, overrides: Partial<TrustedBattleResultSnapshot> = {}): TrustedBattleResultSnapshot {
  return {
    battlePhaseResolutionId:phaseId,battleId:'battle-'+id,resultId:id,battlefieldId:'miyama_town',
    battleParticipantIds:['p1','p2'], battleParticipantPowers:{p1:3,p2:2},
    winners:['p1'],loserIds:['p2'],...overrides,
  };
}
function runtime(overrides: Partial<Runtime> = {}): Runtime {
  return {processedEvents:[terminalId,'a','b'],battleTerminalRefundEventId:terminalId,
    pendingBattleTerminalEvent:event(),trustedBattleResultSnapshots:{a:result('a'),b:result('b')},...overrides};
}
it('reads only the canonical current phase terminal after its refund and processed receipts', () => {
  const ev = event(), r = runtime();
  const before = structuredClone(r);
  expect(readRefundedTerminalReceipt(r,round,ev)).toEqual({phaseId,eventId:terminalId,resultIds:ev.resultIds});
  expect(readPendingRefundedTerminalReceipt(r,round,ev,isDeepStrictEqual)).toEqual({phaseId,eventId:terminalId,resultIds:ev.resultIds});
  for (const invalid of [
    undefined,
    {...ev,type:'after_battle_result_determined' as const},
    {...ev,id:'forged'},
    {...ev,battlePhaseResolutionId:'battle-phase:3'},
  ]) {
    expect(readRefundedTerminalReceipt(r,round,invalid)).toBeUndefined();
    expect(readPendingRefundedTerminalReceipt(r,round,invalid,isDeepStrictEqual)).toBeUndefined();
  }
  expect(readRefundedTerminalReceipt(r,round+1,ev)).toBeUndefined();
  for (const invalid of [runtime({battleTerminalRefundEventId:'other'}),runtime({processedEvents:['a','b']})]) {
    expect(readRefundedTerminalReceipt(invalid,round,ev)).toBeUndefined();
    expect(readPendingRefundedTerminalReceipt(invalid,round,ev,isDeepStrictEqual)).toBeUndefined();
  }
  expect(r).toEqual(before);
});
it('requires the still-pending exact payload only for the strong receipt', () => {
  const ev = event();
  const absent = runtime();
  const { pendingBattleTerminalEvent: _discarded, ...cleared } = absent;
  expect(readRefundedTerminalReceipt(cleared,round,ev)).toBeDefined();
  expect(readPendingRefundedTerminalReceipt(cleared,round,ev,isDeepStrictEqual)).toBeUndefined();
  const different = event(['a','b']);
  expect(readRefundedTerminalReceipt(runtime(),round,different)).toBeDefined();
  expect(readPendingRefundedTerminalReceipt(runtime(),round,different,isDeepStrictEqual)).toBeUndefined();
  expect(readPendingRefundedTerminalReceipt(runtime({pendingBattleTerminalEvent:{...ev,battleOutcomes:[]}}),round,ev,isDeepStrictEqual)).toBeUndefined();
});
it('reads only processed trusted snapshots for this phase, preserving recorded order and duplicates', () => {
  const ev = event(['b','missing','wrong-id','old','unprocessed','a','b']);
  const r = runtime({
    pendingBattleTerminalEvent:ev,
    processedEvents:[terminalId,'a','b','missing','wrong-id','old'],
    trustedBattleResultSnapshots:{
      a:result('a'),b:result('b'),
      'wrong-id':result('different'),
      old:result('old',{battlePhaseResolutionId:'battle-phase:3'}),
      unprocessed:result('unprocessed'),
      extra:result('extra'),
    },
  });
  const before = structuredClone(r);
  const receipt = readRefundedTerminalReceipt(r,round,ev)!;
  expect([...readProcessedTerminalResults(r,receipt)].map(row=>row.resultId)).toEqual(['b','a','b']);
  expect(r).toEqual(before);
  const empty = {...ev}; delete empty.resultIds;
  const noResults = readRefundedTerminalReceipt(r,round,empty)!;
  expect([...readProcessedTerminalResults(r,noResults)]).toEqual([]);
});
