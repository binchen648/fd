import { describe, expect, it } from 'vitest';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import {historicalFixtureRoster, historicalScenarioIds, scenarioRoster, scenarioFixtureOptions} from '../../e2e/support/fixed-roster-fixture';
import {rosterChanged,rosterRiskFiles} from '../testing/roster-fixture-admission.mjs';
import { scanFixtureSource, scanFixtureTree, baselineEntries, verifyFixtureInventory, compareFixtureBaseline, scanProspectiveFixtureSource, compareProspectiveFixtureSources, compareProspectiveFixtureGit } from '../testing/roster-fixture-guard.mjs';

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

describe('versioned fixture scenario contract and prospective debt boundary',()=>{
  const prospective=(code:string)=>scanProspectiveFixtureSource(file,code).map((hit:{category:string})=>hit.category);
  it('exposes only the recorded ordered snapshots and immutable evidence, never current catalog selection',()=>{
    expect(historicalScenarioIds).toHaveLength(9);
    for(const id of historicalScenarioIds){
      const row=scenarioRoster(id,1),legacy=historicalFixtureRoster({seed:row.seed});
      expect(row.masterIds).toEqual(legacy.startingMasterIds);
      expect(row.servantIds).toEqual(legacy.startingServantIds);
      expect(row.source).toEqual({commit:'7006baa9d14a626c5368f8bfd38a934ffcbd3ef6',contentLibraryGitBlob:'622dcd78e1bb9df43e7b7a1663f458c2f26c5f3c',evidence:'existing-recorded-seven-seat-arrays'});
      expect(Object.isFrozen(row.masterIds)).toBe(true);expect(Object.isFrozen(row.servantIds)).toBe(true);
    }
    expect(()=>scenarioRoster('legacy-7006baa9-999999',1)).toThrow();
    expect(()=>scenarioRoster(historicalScenarioIds[0]!,2)).toThrow();
    const id='legacy-7006baa9-20260904';
    const first=scenarioFixtureOptions(id,1,{humanPlayerId:'p1'});
    expect(first).toMatchObject({seed:20260904,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerId:'p1'});
    first.startingMasterIds.pop();expect(scenarioRoster(id,1).masterIds).toHaveLength(7);
    const legacy=historicalFixtureRoster({seed:20260904});
    (legacy.startingMasterIds as string[]).pop();(legacy.startingServantIds as string[]).pop();
    expect(scenarioRoster(id,1).masterIds).toHaveLength(7);
    expect(scenarioRoster(id,1).servantIds).toHaveLength(7);
    expect(historicalFixtureRoster({seed:20260904}).startingMasterIds).toHaveLength(7);
    for(const key of ['seed','startingMasterIds','startingServantIds','preserveRosterOrder','randomizeInitialSeats'])
      expect(()=>scenarioFixtureOptions(id,1,{[key]:undefined})).toThrow(/cannot override/);
  });
  it('accepts exact shared imports and fixed explicit ordered arrays, rejects dynamic catalog and late writes',()=>{
    const fixed=`const masters=['master.a','master.b']; const servants=['servant.a','servant.b'];`;
    expect(prospective(fixed+`createMatchSession({startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true});`)).toEqual([]);
    expect(prospective(fixed+`createMatchSession({startingMasterIds:masters,startingServantIds:servants});`)).toEqual(['new-unfixed-order']);
    expect(prospective(fixed+`createMatchSession({startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true,randomizeInitialSeats:true});`)).toEqual(['new-unfixed-order']);
    expect(prospective(fixed+`createMatchSession({startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true,randomizeInitialSeats:flag});`)).toEqual(['new-unfixed-order']);
    expect(prospective(fixed+`createMatchSession({...opts,startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true});`)).toEqual(['new-unfixed-order']);
    expect(prospective(fixed+`createMatchSession({...opts,startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true,randomizeInitialSeats:false});`)).toEqual([]);
    const helper=`import {createPostOpeningSession} from '../acceptance/seven-roster-test-helpers';`+fixed;
    expect(prospective(helper+`createPostOpeningSession({...opts,startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true})`)).toEqual(['new-unfixed-helper-order']);
    expect(prospective(helper+`createPostOpeningSession({startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true,randomizeInitialSeats:flag})`)).toEqual(['new-unfixed-helper-order']);
    expect(prospective(helper+`createPostOpeningSession({...opts,startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true,randomizeInitialSeats:false})`)).toEqual([]);
    const refs=`import {referenceSevenMasters,referenceSevenServants} from '../acceptance/seven-roster-test-helpers';`;
    expect(prospective(refs+`function f(referenceSevenMasters:string[]){createMatchSession({startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants,preserveRosterOrder:true})}`)).toEqual(['new-dynamic-roster']);
    expect(prospective(refs+`referenceSevenMasters.push(...pack.masters.map(x=>x.id));createMatchSession({startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants,preserveRosterOrder:true})`)).toEqual(['new-dynamic-roster']);
    expect(prospective(fixed+`masters.push(...pack.masters.map(x=>x.id));createMatchSession({startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true});`)).toEqual(['new-dynamic-roster']);
    expect(prospective(fixed+`function f(masters:string[]){createMatchSession({startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true})}`)).toEqual(['new-dynamic-roster']);
    expect(prospective(`const masters=pack.masters.map(x=>x.id);createMatchSession({startingMasterIds:masters,startingServantIds:['servant.a'],preserveRosterOrder:true})`)).toEqual(['new-dynamic-roster']);
    expect(prospective(fixed+`createMatchSession({startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true,...options});`)).toEqual(['new-ambiguous-roster']);
    expect(prospective(`import {createScenarioSession as fixed} from '../acceptance/seven-roster-test-helpers'; fixed('legacy-7006baa9-20260904',1,'complete',{humanPlayerId:'p1'})`)).toEqual([]);
    expect(prospective(`function createScenarioSession(){};createScenarioSession('fake',1,'complete')`)).toEqual(['new-untrusted-fixture-helper']);
    expect(prospective(`const spawn=createMatchSession;spawn({seed:1})`)).toEqual(['new-ambiguous-roster']);
    expect(prospective(`const {createMatchSession:spawn}=rules;spawn({seed:1})`)).toEqual(['new-ambiguous-roster']);
    expect(prospective(`import {createScenarioSession} from '../acceptance/seven-roster-test-helpers';const spawn=createScenarioSession;spawn('legacy-7006baa9-20260904',1,'complete')`)).toEqual(['new-untrusted-fixture-helper']);
    expect(prospective(`import {createScenarioSession} from './fake';createScenarioSession('fake',1,'complete')`)).toEqual(['new-untrusted-fixture-helper']);
    expect(prospective(`import {createScenarioSession} from '../acceptance/seven-roster-test-helpers';createScenarioSession('legacy-7006baa9-20260904',1,'complete',{...options,seed:1})`)).toEqual(['new-scenario-roster-override']);
    expect(prospective(`import {createPostOpeningSession} from '../acceptance/seven-roster-test-helpers';createPostOpeningSession({startingServantIds:pack.servants.map(x=>x.id),preserveRosterOrder:true})`)).toEqual(['new-dynamic-helper-roster']);
  });
  it('accepts the canonical versioned roster-options import in both guards but not fake or shadowed aliases',()=>{
    const actual=`import {scenarioFixtureOptions as roster} from '../../../../e2e/support/fixed-roster-fixture';`;
    const call=`createMatchSession(roster('legacy-7006baa9-20260904',1,{}))`;
    expect(scan(actual+call)).toEqual([]);expect(prospective(actual+call)).toEqual([]);
    const fake=actual.replace('../../../../e2e/support/fixed-roster-fixture','./support/fixed-roster-fixture');
    expect(scan(fake+call).map(h=>h.category)).toEqual(['unfixed-roster']);
    expect(prospective(fake+call)).toEqual(['new-ambiguous-roster']);
    const shadow=actual+`function wrapper(roster:any){${call}}`;
    expect(scan(shadow).map(h=>h.category)).toEqual(['unfixed-roster']);
    expect(prospective(shadow)).toEqual(['new-ambiguous-roster']);
    const reassigned=actual+`roster=arbitrary;${call}`;
    expect(scan(reassigned).map(h=>h.category)).toEqual(['unfixed-roster']);
    expect(prospective(reassigned)).toEqual(['new-ambiguous-roster']);
  });
  it('requires an explicit intentional random purpose and does not grandfather new or grown risky sites',()=>{
    const imports=`import {createIntentionalRandomRoom,createRandomRosterSession} from '../acceptance/seven-roster-test-helpers';`;
    expect(prospective(imports+`it('real draft',()=>createIntentionalRandomRoom('draft',{seed:1}))`)).toEqual([]);
    expect(prospective(imports+`it('ordinary loss',()=>createIntentionalRandomRoom('draft',{seed:1}))`)).toEqual(['new-unproven-random-purpose']);
    expect(prospective(imports+`it('ordinary loss',()=>createRandomRosterSession({seed:1}))`)).toEqual(['new-legacy-random-route']);
    const old=`it('ordinary',()=>{createMatchSession({seed:1})})`;
    expect(compareProspectiveFixtureSources(file,old,old)).toEqual([]);
    expect(compareProspectiveFixtureSources(file,old,`it('ordinary',()=>{createMatchSession({seed:1});createMatchSession({seed:1})})`)).toHaveLength(1);
    expect(compareProspectiveFixtureSources(file,old,`it('ordinary',()=>{createMatchSession({seed:2})})`)).toHaveLength(1);
    expect(compareProspectiveFixtureSources(file,old,``)).toEqual([]);
  });
  it('admits only the exact zero-argument production servant art catalog coverage route',()=>{
    const catalogFile='apps/client/src/state/fd-production-servant-art.test.ts';
    const canonical="import {createProductionServantArtCatalogSessions} from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';";
    const scope=(expr:string)=>"describe('production servant art identity',()=>it('carries exact mapped images through actual Session projections for all selectable servants',()=>{for(const session of "+expr+") {}}));";
    const scanCatalog=(source:string)=>scanProspectiveFixtureSource(catalogFile,source).map((h:{category:string})=>h.category);
    expect(scanCatalog(canonical+scope('createProductionServantArtCatalogSessions()'))).toEqual([]);
    expect(scanCatalog(canonical+scope('createProductionServantArtCatalogSessions([])'))).toEqual(['new-unproven-catalog-coverage']);
    expect(scanCatalog(canonical.replace('Sessions}', 'Sessions as fake}')+scope('fake()'))).toEqual(['new-unproven-catalog-coverage']);
    expect(scanCatalog(canonical.replace('../../../../packages/rules/tests/acceptance/seven-roster-test-helpers','./fake')+scope('createProductionServantArtCatalogSessions()'))).toEqual(['new-untrusted-fixture-helper']);
    expect(scanCatalog(canonical+"it('ordinary loss',()=>createProductionServantArtCatalogSessions())")).toEqual(['new-unproven-catalog-coverage']);
    expect(scanCatalog(canonical+scope('createProductionServantArtCatalogSessions()').replace('for(const session','const createProductionServantArtCatalogSessions=()=>[];for(const session'))).toEqual(['new-untrusted-fixture-helper']);
    const implementation='packages/rules/tests/acceptance/seven-roster-test-helpers.ts';
    const raw="export function* createProductionServantArtCatalogSessions(){yield createMatchSession({ humanPlayerId: 'p1', startingMasterIds: ['master.sieg','master.gatou','master.dan','master.olga-marie','master.alice','master.amakusa','master.fiore'], startingServantIds: group, preserveRosterOrder: true, seed: 20261130 });}";
    expect(scanProspectiveFixtureSource(implementation,raw)).toEqual([]);
    expect(scanProspectiveFixtureSource(implementation,raw.replace('20261130','1')).map((h:{category:string})=>h.category)).toEqual(['new-dynamic-roster']);
    expect(scanProspectiveFixtureSource(implementation,raw.replace('Sessions()','Sessions(group:any)')).map((h:{category:string})=>h.category)).toEqual(['new-dynamic-roster']);
    expect(prospective("import {createProductionServantArtCatalogSessions} from '../acceptance/seven-roster-test-helpers';"+scope('createProductionServantArtCatalogSessions()'))).toEqual(['new-unproven-catalog-coverage']);
  });
  it('compares committed source changes through real local Git history, not the mutable legacy baseline',()=>{
    const root=mkdtempSync(join(tmpdir(),'fd-fixture-git-'));
    const git=(...args:string[])=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
    try {
      git('init','-q');git('config','user.name','Fixture Test');git('config','user.email','fixture@example.invalid');
      const source=join(root,file);mkdirSync(dirname(source),{recursive:true});
      const legacy=`it('old loss',()=>createMatchSession({seed:1}));`;
      writeFileSync(source,legacy);git('add','--',file);git('commit','-qm','old exact fixture');
      const base=git('rev-parse','HEAD');
      writeFileSync(source,legacy+`\nimport {createScenarioSession} from '../acceptance/seven-roster-test-helpers';\nit('fixed',()=>createScenarioSession('legacy-7006baa9-20260904',1,'complete'));`);
      git('add','--',file);git('commit','-qm','safe versioned fixture');
      const safe=git('rev-parse','HEAD');expect(compareProspectiveFixtureGit(base,safe,root)).toEqual([]);
      writeFileSync(source,legacy+`\nit('new dynamic',()=>createMatchSession({startingMasterIds:pack.masters.map(m=>m.id),startingServantIds:['servant.a'],preserveRosterOrder:true}));`);
      git('add','--',file);git('commit','-qm','new dynamic fixture');
      const bad=git('rev-parse','HEAD');const findings=compareProspectiveFixtureGit(base,bad,root);
      expect(findings).toHaveLength(1);expect(findings[0]).toContain('new-dynamic-roster');
      expect(compareProspectiveFixtureGit(bad,bad,root)).toEqual([]);
      expect(()=>compareProspectiveFixtureGit(bad,base,root)).toThrow();
    } finally { rmSync(root,{recursive:true,force:true}); }
  });
  it('compares new fixture risks against the actual verified PR merge base, not a new frozen exception',()=>{
    // The existing Fast workflow fetches full history and verifies these two
    // parents before invoking Vitest. Local offline self-tests require no Git.
    if(process.env.GITHUB_EVENT_NAME!=='pull_request')return;
    const eventPath=process.env.GITHUB_EVENT_PATH;
    if(!eventPath)throw new Error('Missing PR event evidence for fixture comparison');
    const pr=JSON.parse(readFileSync(eventPath,'utf8')).pull_request;
    const base=pr?.base?.sha,head=pr?.head?.sha;
    if(!/^[a-f0-9]{40}$/.test(base??'')||!/^[a-f0-9]{40}$/.test(head??''))throw new Error('Missing exact PR base/head');
    const merge=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
    expect(execFileSync('git',['show','--no-patch','--format=%P',merge],{encoding:'utf8'}).trim()).toBe(`${base} ${head}`);
    expect(compareProspectiveFixtureGit(base,merge)).toEqual([]);
  });
});


it('keeps trusted imports and late shadow invalidation distinct from scans with no trusted import',()=>{
  const trusted=`import {historicalFixtureRoster as roster} from '../../../../e2e/support/fixed-roster-fixture';`;
  const use=`createMatchSession(roster({seed:1}));`;
  expect(scan(trusted+use)).toEqual([]);
  expect(scan(use).map((h:{category:string})=>h.category)).toEqual(['unfixed-roster']);
  expect(scan(trusted+use+`function shadow(roster:any){return roster}`).map((h:{category:string})=>h.category)).toEqual(['unfixed-roster']);
  expect(scan(trusted+use+`roster = other`).map((h:{category:string})=>h.category)).toEqual(['unfixed-roster']);
  expect(scan(trusted+use)).toEqual([]);
});
