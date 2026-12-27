import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {historicalFixtureRoster} from '../../e2e/support/fixed-roster-fixture';
import {rosterChanged,rosterRiskFiles} from '../testing/roster-fixture-admission.mjs';
import { scanFixtureSource, scanFixtureTree, baselineEntries, verifyFixtureInventory, compareFixtureBaseline } from '../testing/roster-fixture-guard.mjs';

const file = 'packages/rules/tests/regression/fixture-example.test.ts';
const scan = (code: string) => scanFixtureSource(file, code);
describe('fixed-roster fixture contract', () => {
  it('rejects direct and renamed unpinned constructors including late overrides', () => {
    const hits=scan(`import {createMatchSession as make} from '../src/match-session';
      it('role-specific',()=>{ make({seed:1}); createMatchSession({startingMasterIds: masters});
      createMatchSession({startingMasterIds: masters, startingServantIds: servants,...overrides});
      server.hub.createRoom({seed:2}); })`);
    expect(hits.map(h=>h.category)).toEqual(Array(4).fill('unfixed-roster'));
    const error=verifyFixtureInventory(hits,[])[0]!;
    expect(error.split('\n')).toHaveLength(3);
    expect(error).toContain('位置：'+file);
    expect(error).toContain('原因：');
    expect(error).toContain('createPostOpeningSession');
  });
  it('allows definite fixed arrays, centralized fixed setup and explicitly random exploration', () => {
    expect(scan(`createMatchSession({...opts, startingMasterIds: masters, startingServantIds: servants});
      createHistoricalFixtureSession({seed:1}); createPostOpeningSession();
      createRandomRosterSession({seed:9}); finishOpening(session);`)).toEqual([]);
    expect(scan(`createMatchSession({startingMasterIds: undefined, startingServantIds: servants})`)).toHaveLength(1);
  });
  it('allows bounded real draft construction only in the exact shared helper, not a same-named local wrapper', () => {
    const code = "function draftOfferingMaster() { return createMatchRoom({seed:1,emptySeats:true}); }";
    expect(scanFixtureSource('packages/rules/tests/acceptance/seven-roster-test-helpers.ts',code)).toEqual([]);
    expect(scan(code)).toHaveLength(1);
    expect(scanFixtureSource('packages/rules/tests/acceptance/seven-roster-test-helpers.ts',"function arbitrary() { return createMatchRoom({seed:1}); }")).toHaveLength(1);
  });
  it('rejects incomplete legacy opening helpers', () => {
    expect(scan(`afterKiritsuguSetup(session); afterRoomKiritsuguSetup(room);`).map(h=>h.category))
      .toEqual(['partial-opening','partial-opening']);
  });
  it('allows only exact decreases; rejects duplicates, stale entries, changed scope and replacement debt', () => {
    const hits=scan('const s=createMatchSession({seed:1});'), old=baselineEntries(hits);
    expect(verifyFixtureInventory(hits,old)).toEqual([]);
    expect(verifyFixtureInventory([],old)).toHaveLength(1);
    expect(verifyFixtureInventory([...hits,...hits],old)).toHaveLength(1);
    expect(compareFixtureBaseline(old,[])).toEqual([]);
    expect(compareFixtureBaseline(old,[{...old[0],count:2}])).toHaveLength(1);
    expect(compareFixtureBaseline(old,baselineEntries(scan('const t=createMatchSession({seed:1});')))).toHaveLength(1);
    expect(()=>compareFixtureBaseline(old,[...old,...old])).toThrow('duplicate');
  });
  it('catches namespace methods, renamed constructors and alternate opening access', () => {
    const hits=scan(`import { MatchSession as Session } from '../src/match-session';
      rules.createMatchSession({seed:1}); actual.createMatchRoom({seed:2}); new Session({seed:3});
      rules.afterKiritsuguSetup(session); rules.afterRoomKiritsuguSetup(room);`);
    expect(hits.map(h=>h.category)).toEqual(['unfixed-roster','unfixed-roster','unfixed-roster','partial-opening','partial-opening']);
    expect(scan(`new MatchSession({startingMasterIds: masters, startingServantIds: servants})`)).toEqual([]);
  });
  it('keeps historical roster stable and fails closed for unknown or partial historical seeds', () => {
    const fixed=historicalFixtureRoster({seed:20260904});
    expect(fixed.startingMasterIds).toEqual(['master.waver','master.shirou-emiya','master.sieg','master.celenike','master.amakusa','master.maiya','master.peperoncino']);
    expect(fixed.startingServantIds).toEqual(['servant.sitonai','servant.saber','servant.drake','servant.diarmuid','servant.amakusa','servant.shuten','servant.kagetora']);
    expect(fixed.preserveRosterOrder).toBe(true);
    expect(()=>historicalFixtureRoster({seed:999999})).toThrow('historical fixture');
    const explicit=historicalFixtureRoster({seed:999999,startingMasterIds:fixed.startingMasterIds,startingServantIds:fixed.startingServantIds,preserveRosterOrder:true});
    expect(explicit.startingMasterIds).toEqual(fixed.startingMasterIds);
    expect(explicit.startingServantIds).toEqual(fixed.startingServantIds);
    expect(()=>historicalFixtureRoster({seed:999999,startingMasterIds:fixed.startingMasterIds})).toThrow();
  });
  it('runs only historical root candidate suites on catalog membership changes and partitions without duplicate tests', () => {
    const a={masters:[{id:'m1'},{id:'m2'}],servants:[{id:'s1'}],rules:{characters:{m1:{id:'m1',kind:'master'},s1:{id:'s1',kind:'servant'}},decks:{s1:Array(12).fill('card')}}};
    expect(rosterChanged(a,{...a,masters:[{id:'m2'},{id:'m1'}]})).toBe(false);
    expect(rosterChanged(a,{...a,masters:[...a.masters,{id:'m3'}]})).toBe(true);
    expect(rosterChanged(a,{...a,servants:[{id:'s2'}]})).toBe(true);
    expect(rosterChanged(a,{...a,rules:{...a.rules,decks:{s1:[]}}})).toBe(true);
    const files=['packages/rules/tests/a.test.ts','packages/rules/tests/b.test.ts','packages/rules/tests/c.test.ts','apps/client/src/a.test.ts'];
    const rows=[...files,files[0]].map(file=>({file}));
    const shards=[1,2,3].flatMap(i=>rosterRiskFiles(rows,files,[files[2]],i,3));
    expect(shards.sort()).toEqual(files.slice(0,2));
  });
  it('freezes exact remaining historical candidates across rules, apps and e2e', () => {
    const baseline=JSON.parse(readFileSync(new URL('./roster-fixture-guard-baseline.json',import.meta.url),'utf8'));
    expect(verifyFixtureInventory(scanFixtureTree(),baseline)).toEqual([]);
  });
});
