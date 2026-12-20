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
    manifest.authoringMasterFiles.push('data/authoring-candidates/master-rin/master.rin.json');
    const root=mkdtempSync(join(tmpdir(),'fd-rin-test-'));
    const file=join(root,'manifest.json');
    try {
      writeFileSync(file,JSON.stringify(manifest));
      const library=compileLoadedPlaytestPack(loadPlaytestContentPack(file,{workspaceRoot:process.cwd()})).library;
      process.stdout.write(JSON.stringify({...library,rules:compileExecutableCardPack(library)}));
    } finally { rmSync(file,{force:true}); }
  `],{encoding:'utf8',maxBuffer:32*1024*1024});
  return { default:JSON.parse(text) };
});

import {createMatchSession, restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase, processAbilityEvent} from '../../src/ability/interpreter';
import {RIN_GEM_MANA, RIN_GEM_EXCHANGE} from '../../src/ability/rin-gem';
import {actualSealUsedThisRound} from '../../src/ability/actual-seal-use';
import {loadAuthoringJson} from '../../src/ability/loader';
import archive from '../../../../data/authoring-candidates/master-rin/master.rin.json';
import {RIN, RIN_GEM, RIN_GEM_RULE, RIN_SETUP, RIN_PENALTY} from '../../src/ability/rin-opening';
import {finishOpening, referenceSevenMasters, referenceSevenServants, type Session} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'rin-seven-seat-candidate',persistenceScope:'rin-seven-seat'};
const owner='p1';
const seals=(s:Session)=>s.state.players.find(p=>p.id===owner)!.commandSpells;
const gems=(s:Session)=>s.state.cards.filter(c=>c.definitionId===RIN_GEM);
function start(withAmakusa=false) {
  const s=createMatchSession({...auth, seed:73, eventPoolId:'event-set.midsummer', humanPlayerId:owner, humanPlayerIds:[owner],
    preserveRosterOrder:true, manualAiSteps:true, autoSkipAiHostDirectives:true, startingMasterIds:[RIN,...referenceSevenMasters.slice(1).map((m,i)=>withAmakusa&&i===0?'master.amakusa':m)],
    startingServantIds:referenceSevenServants.map((v,i)=>withAmakusa&&i===1?'servant.shakespeare':v)});
  expect(s.pairings).toHaveLength(7);
  expect(s.pairings[0]?.master.id).toBe(RIN);
  return s;
}
function actionBoard(s:Session){
  finishOpening(s);
  for(let i=0;i<26 && s.state.round.activePhase==='preparation';i++){
    const step=s.stepAiOnce();
    if(!step.acted){
      expect(step).toMatchObject({pauseReason:'human_input',playerId:owner});
      expect(s.passPriority(owner).ok).toBe(true);
    }
  }
  const deploy=s.legalDeploymentActions(owner).find(a=>a.type==='deploy_player'&&a.locationId==='shinto');
  expect(deploy).toBeDefined();
  expect(s.dispatchPlayerAction(owner,deploy!).ok).toBe(true);
  s.state.eventPlacements=[];s.state.currentSituationModifiers=[];
  advanceAbilityPhase(s.state,'action');
  s.state.round.prioritySeat=1;
}
function finish(s:Session){
  advanceAbilityPhase(s.state,'round_end');
}

describe('Rin printed opening and first-round non-use',()=>{
  it('creates exactly ten distinct owner-only gems once, and native signed reopening retains identities',()=>{
    const s=start();
    expect(gems(s)).toHaveLength(10);
    const ids=gems(s).map(c=>c.instanceId);
    expect(new Set(ids).size).toBe(10);
    expect(gems(s).every(c=>c.zone==='skill' && c.ownerPlayerId===owner && c.controllerPlayerId===owner &&
      c.generatedBy===owner+'-'+RIN_GEM_RULE && c.visibility.scope==='owner_only')).toBe(true);
    expect(s.projectToClientState(owner).view.cards.filter(c=>ids.includes(c.instanceId))).toHaveLength(10);
    expect(s.projectToClientState('p2').view.cards.some(c=>ids.includes(c.instanceId))).toBe(false);
    const saved=s.serializeSession();
    expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
    const restored=restoreMatchSession(saved,auth);
    processAbilityEvent(restored.state,{type:'game_start',id:'match-session-game-start'});
    processAbilityEvent(restored.state,{type:'game_start',id:'forged-duplicate-game-start'});
    expect(gems(restored).map(c=>c.instanceId)).toEqual(ids);
  });

  it('ignores forged stock and out-of-order phase input',()=>{
    const invalid=structuredClone(archive);
    invalid.cards[0]!.abilities[0]!.activation.trigger='round_end';
    expect(loadAuthoringJson(invalid).report).toContainEqual(expect.objectContaining({abilityId:RIN_SETUP,status:'unsupported'}));
    const s=start(), before=seals(s);
    processAbilityEvent(s.state,{type:'round_end',id:'phase-123456'});
    expect(seals(s)).toBe(before);
    expect(gems(s)).toHaveLength(10);
  });

  it('loses one seal on actual round-end if not used and cannot charge twice on restore',()=>{
    const s=start();actionBoard(s);
    expect(seals(s)).toBe(3);
    expect(actualSealUsedThisRound(s.state,owner)).toBe(false);
    finish(s);
    expect(seals(s)).toBe(2);
    expect(actualSealUsedThisRound(s.state,owner)).toBe(false);
    const restored=restoreMatchSession(s.serializeSession(),auth);
    processAbilityEvent(restored.state,{type:'round_end',id:'phase-65535'});
    expect(seals(restored)).toBe(2);
    expect(restored.state.abilityRuntime!.usedAbilities['rin-first-round-missed:p1']).toBe(1);
  });

  it('actual native use prevents the penalty; it is not conflated with the use of a particular effect',()=>{
    const s=start();actionBoard(s);
    const active=s.getPlayerView(owner).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='command-spell.power-victory');
    expect(active).toBeDefined();
    expect(s.dispatchPlayerAction(owner,active!).ok).toBe(true);
    const restored=restoreMatchSession(s.serializeSession(),auth);
    expect(actualSealUsedThisRound(restored.state,owner)).toBe(true);
    expect(seals(restored)).toBe(2);
    finish(restored);
    expect(seals(restored)).toBe(2);
    expect(restored.state.abilityRuntime!.usedAbilities['rin-first-round-missed:p1']).toBeUndefined();
  });

  it('losing a seal without using it does not prevent the penalty; round two does not charge again',()=>{
    const s=start();actionBoard(s);
    // Bounded fixture representing another effect taking a seal. No spend
    // receipt is recorded, as opposed to the native command in the prior case.
    s.state.players[0]!.commandSpells=2;
    expect(actualSealUsedThisRound(s.state,owner)).toBe(false);
    finish(s);
    expect(seals(s)).toBe(1);
    advanceAbilityPhase(s.state,'advance',2);
    finish(s);
    expect(seals(s)).toBe(1);
  });

  it('another master really spending away Rin’s seals does not count as Rin using one',()=>{
    const s=start(true);
    actionBoard(s);
    s.state.round.prioritySeat=2;
    s.state.players[1]!.locationId='shinto';
    const oath=s.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2');
    expect(oath).toBeDefined();
    const act=s.getPlayerView('p2').legalActions.find(a=>a.type==='activate_ability'&&a.cardInstanceId===oath!.instanceId);
    expect(act).toBeDefined();
    expect(s.dispatchPlayerAction('p2',act!).ok).toBe(true);
    expect(seals(s)).toBe(1);
    expect(actualSealUsedThisRound(s.state,owner)).toBe(false);
    const restored=restoreMatchSession(s.serializeSession(),auth);
    finish(restored);
    expect(seals(restored)).toBe(0);
    expect(actualSealUsedThisRound(restored.state,owner)).toBe(false);
  });
});

function gemAction(s:Session,id:string,abilityId:string) {
  return s.getPlayerView(owner).legalActions.find(a=>a.type==='activate_ability' && a.cardInstanceId===id && a.abilityId===abilityId);
}
function mayUseGem(s:Session,id:string,abilityId:string) {
  const act=gemAction(s,id,abilityId);
  expect(act,[id,abilityId].join(' ')).toBeDefined();
  const out=s.dispatchPlayerAction(owner,act!);
  expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
}
function jewelChoice(s:Session,ids:string[]){
  const d=s.getPlayerView(owner).pendingDecision!;
  expect(d).toBeDefined();
  return s.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:ids});
}

describe('Rin gem per-physical and per-option quotas',()=>{
  it('uses one physical gem across either option; normal round allows one per option and resets only the round quota',()=>{
    const s=start();
    actionBoard(s);
    s.state.players[0]!.mana=2;
    const ids=gems(s).map(c=>c.instanceId);
    mayUseGem(s,ids[0]!,RIN_GEM_MANA);
    expect(s.state.players[0]!.mana).toBe(3);
    expect(gemAction(s,ids[0]!,RIN_GEM_EXCHANGE)).toBeUndefined();
    expect(gemAction(s,ids[1]!,RIN_GEM_MANA)).toBeUndefined();
    mayUseGem(s,ids[1]!,RIN_GEM_EXCHANGE);
    const own=s.getPlayerView(owner).pendingDecision!.candidates[0]!;
    const out=jewelChoice(s,[own]);
    expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
    expect(gemAction(s,ids[2]!,RIN_GEM_EXCHANGE)).toBeUndefined();

    finish(s);
    expect(new Set(gems(s).filter(c=>c.zone==='removed_from_game').map(c=>c.instanceId))).toEqual(new Set(ids.slice(0,2)));
    const restored=restoreMatchSession(s.serializeSession(),auth);
    advanceAbilityPhase(restored.state,'action',2);
    restored.state.round.prioritySeat=1;
    expect(gemAction(restored,ids[0]!,RIN_GEM_EXCHANGE)).toBeUndefined();
    mayUseGem(restored,ids[2]!,RIN_GEM_MANA);
  });

  it('forged and duplicate picks and cancellation do not spend the jewel or the round quota',()=>{
    const s=start();
    actionBoard(s);
    const [first, second]=gems(s).map(c=>c.instanceId);
    mayUseGem(s,first!,RIN_GEM_EXCHANGE);
    const visible=s.getPlayerView(owner).pendingDecision!;
    const hidden=s.state.cards.find(c=>c.zone==='hand'&&c.ownerPlayerId==='p2')!.instanceId;
    expect(s.getPlayerView('p2').pendingDecision).toBeUndefined();
    expect(visible.candidates.includes(hidden)).toBe(false);
    const before=s.state.abilityRuntime!.usedAbilities;
    const pristine=structuredClone(before);
    expect(jewelChoice(s,[hidden]).ok).toBe(false);
    expect(jewelChoice(s,[visible.candidates[0]!,visible.candidates[0]!]).ok).toBe(false);
    expect(s.state.abilityRuntime!.usedAbilities).toEqual(pristine);
    const restored=restoreMatchSession(s.serializeSession(),auth);
    const cancelled=jewelChoice(restored,[]);
    expect(cancelled.ok,JSON.stringify(cancelled.rejection)).toBe(true);
    expect(restored.state.abilityRuntime!.usedAbilities).toEqual(pristine);
    expect(gemAction(restored,first!,RIN_GEM_MANA)).toBeDefined();
    expect(gemAction(restored,second!,RIN_GEM_EXCHANGE)).toBeDefined();
  });

  it('climax permits exactly three of each available option, not a collective three or six of a kind',()=>{
    const s=start();
    actionBoard(s);
    // Native climax predicate uses the authoritative situation flag, not round number.
    (s.state as typeof s.state & {modeState:Record<string,unknown>}).modeState.currentSituationIsClimax=true;
    s.state.players[0]!.mana=2;
    const ids=gems(s).map(c=>c.instanceId);
    for(const id of ids.slice(0,3)) mayUseGem(s,id,RIN_GEM_MANA);
    expect(s.state.players[0]!.mana).toBe(5);
    expect(gemAction(s,ids[3]!,RIN_GEM_MANA)).toBeUndefined();
    for(const id of ids.slice(3,6)){
      mayUseGem(s,id,RIN_GEM_EXCHANGE);
      const decision=s.getPlayerView(owner).pendingDecision!;
      const handBefore=s.projectToClientState(owner).view.players.find(p=>p.id===owner)!.handCount;
      const picked=decision.candidates.slice(0,id===ids[5]?3:1);
      expect(picked).toHaveLength(id===ids[5]?3:1);
      expect(jewelChoice(s,picked).ok).toBe(true);
      expect(s.projectToClientState(owner).view.players.find(p=>p.id===owner)!.handCount).toBe(handBefore);
    }
    expect(gemAction(s,ids[6]!,RIN_GEM_EXCHANGE)).toBeUndefined();
    expect(gems(s).filter(c=>s.state.abilityRuntime!.usedAbilities['rin-gem-used:'+c.instanceId]!==undefined)).toHaveLength(6);
  });
});
