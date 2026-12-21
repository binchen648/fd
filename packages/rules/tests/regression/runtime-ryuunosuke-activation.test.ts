import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../../data/generated/fd-playtest-v1.content-library.json', async () => {
  const { execFileSync }=await import('node:child_process');
  // Preserve both the formal manifest and generated library. The fixture promotes
  // only the candidate definition in its in-memory compiler input.
  const text=execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',`
    import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
    import { tmpdir } from 'node:os';
    import { join } from 'node:path';
    import { compileLoadedPlaytestPack,loadPlaytestContentPack } from './packages/content/src/playtest-pack-loader.ts';
    import { compileExecutableCardPack } from './packages/rules/src/ability/executable-card-pack.ts';
    const manifest=JSON.parse(readFileSync('data/packs/fd-playtest-v1/pack.json','utf8'));
    manifest.authoringMasterFiles.push('data/authoring-candidates/master-ryuunosuke/master.ryuunosuke.json');
    const root=mkdtempSync(join(tmpdir(),'fd-ryuunosuke-test-'));
    const file=join(root,'manifest.json');
    try {
      writeFileSync(file,JSON.stringify(manifest));
      const library=compileLoadedPlaytestPack(loadPlaytestContentPack(file,{workspaceRoot:process.cwd()})).library;
      process.stdout.write(JSON.stringify({...library,rules:compileExecutableCardPack(library)}));
    } finally { rmSync(file,{force:true}); }
  `],{encoding:'utf8',maxBuffer:32*1024*1024});
  return { default:JSON.parse(text) };
});
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { initializeActionTurns, processAbilityEvent } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import sourceArchive from '../../../../data/authoring-candidates/master-ryuunosuke/master.ryuunosuke.json';
import { finishOpening, referenceSevenMasters, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

const RYUUNOSUKE='master.ryuunosuke', RYUUNOSUKE_ART=RYUUNOSUKE+'.skill.s2', RYUUNOSUKE_SERIAL=RYUUNOSUKE+'.skill.s1';
const auth={ persistenceSecret:'ryuunosuke-candidate-test',persistenceScope:'ryuunosuke-test' };
const owner='p1';
const pool='event-set.midsummer';
const art=(s:Session)=>s.state.cards.filter(c=>c.definitionId===RYUUNOSUKE_ART && c.ownerPlayerId===owner);
const serial=(s:Session)=>s.state.cards.find(c=>c.definitionId===RYUUNOSUKE_SERIAL&&c.ownerPlayerId===owner)!;
const runtime=(s:Session)=>s.state.abilityRuntime!;
const active=(s:Session)=>runtime(s).cardState[art(s)[0]!.instanceId]?.active;
const mana=(s:Session,id=owner)=>s.state.players.find(p=>p.id===id)!.mana;

function setup() {
  const session=createMatchSession({ ...auth, seed:73, eventPoolId:pool, humanPlayerId:'p7', humanPlayerIds:['p7'], maxActionsPerPlayer:1,
    aiSeatConfigs:{},manualAiSteps:true,autoSkipAiHostDirectives:true, preserveRosterOrder:true,
    startingMasterIds:[RYUUNOSUKE,...referenceSevenMasters.slice(1)], startingServantIds:referenceSevenServants });
  expect(session.pairings).toHaveLength(7);
  expect(session.pairings[0]?.master.id).toBe(RYUUNOSUKE);
  expect(art(session)).toHaveLength(1);
  return session;
}

function step(s:Session) {
  const result=s.stepAiOnce();
  if(result.acted) return;
  expect(result).toMatchObject({pauseReason:'human_input',playerId:'p7'});
  const view=s.getPlayerView('p7');
  const action=view.legalActions.find(a=>a.type==='decline_this_window');
  const target=view.legalActions.find(a=>a.type==='choose_target');
  const emitted= target ? s.dispatchPlayerAction('p7',{type:'choose_target',decisionId:target.decisionId,selectedIds:target.candidates.slice(0,target.min)})
    : action ? s.dispatchPlayerAction('p7',action) : s.passPriority('p7');
  expect(emitted.ok,JSON.stringify(emitted.rejection)).toBe(true);
}

function prep(s:Session) {
  finishOpening(s);
  for(let i=0;i<30 && s.state.round.activePhase==='preparation';i++) step(s);
  expect(s.state.round.activePhase).toBe('advance');
}

function deploy(s:Session, id:string, locationId:string) {
  const action=s.legalDeploymentActions(id).find(a=>a.type==='deploy_player' && a.locationId===locationId);
  expect(action,`${id} deployment at ${locationId}`).toBeDefined();
  if(action?.type!=='deploy_player')throw new Error('Missing deployment');
  const result=s.dispatchPlayerAction(id,action);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}


it('uses the native deployment to activate one provisioned original and resumes without a duplicate', () => {
  const s = setup();
  prep(s);
  expect(active(s)).toBe(false);
  const original = art(s)[0]!.instanceId;
  deploy(s, owner, 'magic_workshop');
  expect(art(s)).toHaveLength(1);
  expect(art(s)[0]).toMatchObject({ instanceId: original, zone: 'field' });
  const restored = restoreMatchSession(s.serializeSession(), auth);
  expect(active(restored)).toBe(true);
  expect(art(restored)).toEqual(art(s));
});
  it('ignores a forged win and ordinary entry; the native battle win later activates the same physical card',()=>{
    const s=setup();
    prep(s);
    deploy(s,owner,'miyama_town');
    const id=art(s)[0]!.instanceId;
    expect(active(s)).toBe(false);
    processAbilityEvent(s.state,{id:'fixture-fake-win',type:'after_controller_wins_battle',playerId:owner,battlefieldId:'miyama_town',battleResult:{winners:[owner],loserIds:[]}});
    processAbilityEvent(s.state,{id:'fixture-normal-move',type:'after_controller_enters_location',playerId:owner,locationId:'magic_workshop',locationChanged:true});
    expect(active(s)).toBe(false);
    // Bounded gate B board: restore back to a battle with an uncontested Shinto
    // win. Neither a forced outcome nor a synthetic win event is provided.
    s.state.eventPlacements=[];s.state.currentSituationModifiers=[];
    s.state.players.forEach(p=>{p.locationId=p.id===owner?'shinto':p.seat<5?'miyama_town':'recon'});
    s.state.round.activePhase='battle';s.state.round.prioritySeat=1;
    const restored=restoreMatchSession(s.serializeSession(),auth);
    for(let i=0;i<85 && !restored.logs.some(e=>e.type==='standard_round_end_resolved');i++){
      step(restored);
    }
    expect(restored.battleHistory.some(b=>b.battlefieldId==='shinto' && b.winnerPlayerIds.includes(owner))).toBe(true);
    expect(art(restored)[0]).toMatchObject({instanceId:id,zone:'field'});
    expect(active(restored)).toBe(true);
    expect(art(restored)).toHaveLength(1);
  });
