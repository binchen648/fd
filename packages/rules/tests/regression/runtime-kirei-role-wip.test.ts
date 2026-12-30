import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect,it,vi } from 'vitest';

// NOT ADMITTED: only a test-only distribution built by the true loader and
// compiler. No runtime, role rule, signature, or authored ability is mocked.
vi.mock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>{
  const source=execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',`
    import {readFileSync,writeFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
    import {tmpdir} from 'node:os'; import {join} from 'node:path';
    import {loadPlaytestContentPack,validateLoadedPlaytestPack,compileLoadedPlaytestPack} from './packages/content/src/playtest-pack-loader.ts';
    import {compileExecutableCardPack} from './packages/rules/src/ability/executable-card-pack.ts';
    const base=JSON.parse(readFileSync('data/packs/fd-playtest-v1/pack.json','utf8'));
    base.authoringMasterFiles.push('data/authoring-candidates/master-intake-1226/master.kirei/executor-working-candidate.json');
    const dir=mkdtempSync(join(tmpdir(),'fd-kirei-wip-'));const path=join(dir,'manifest.json');
    try{
      writeFileSync(path,JSON.stringify(base));
      const loaded=loadPlaytestContentPack(path,{workspaceRoot:process.cwd()});
      const issues=validateLoadedPlaytestPack(loaded,{workspaceRoot:process.cwd(),sourceAssetValidation:'metadata_only'});
      if(issues.some(i=>i.blocking))throw Error(JSON.stringify(issues.filter(i=>i.blocking)));
      const {library}=compileLoadedPlaytestPack(loaded,issues);
      process.stdout.write(JSON.stringify({...library,rules:compileExecutableCardPack(library)}));
    }finally{unlinkSync(path);rmdirSync(dir);}
  `],{cwd:process.cwd(),encoding:'utf8',maxBuffer:50*1024*1024});
  return {default:JSON.parse(source)};
});


import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns, calculateCardPower } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { concealServantForRound } from '../../src/ability/owner-self-mechanics';
import { finishOpening, humans, referenceSevenServants, type Session, player, dispatch, playPair } from '../acceptance/seven-roster-test-helpers';
import { kireiRole } from '../../src/ability/kirei-role';
const master='master.kirei',SUPERVISOR=master+'.skill.supervisor',SOURCE=master+'.skill.executor',ABILITY='kirei.executor-power',RELEASE='servant.artoriac.skill.sc-artoriac-1';
const auth={persistenceSecret:'kirei-executor-contract',persistenceScope:'kirei-executor-contract'};
function start(shakespeare=false){
  const servantIds=[...referenceSevenServants] as string[];if(shakespeare)servantIds[0]='servant.shakespeare';
  const room=createMatchSession({...auth,seed:73,eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:[master,'master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:servantIds});
  finishOpening(room);
  const s=room.state;
  expect(player(room,'p1').masterCardId).toBe(master);expect(player(room,'p1').servantCardId).toBe(shakespeare?'servant.shakespeare':'servant.artoriac');
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SOURCE&&c.zone==='skill')!;
  expect(source).toBeDefined();
  const placements=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_battlefield']);
  if(placements.length)moveEventRuleCandidates(s,s.abilityRuntime!.pack,placements.map(c=>c.token),'event_discard');
  s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  advanceAbilityPhase(s,'action',2);
  for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'magic_workshop';p.mana=12;}
  s.round.prioritySeat=1;s.round.startingSeat=1;
  initializeActionTurns(s);
  return {room,sourceId:source.instanceId,supervisorId:s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SUPERVISOR&&c.zone==='skill')!.instanceId};
}
const command=(sourceId:string)=>({type:'activate_ability' as const,cardInstanceId:sourceId,abilityId:ABILITY});
function enterBattle(room:Session){
  advanceAbilityPhase(room.state,'battle');
  room.state.round.prioritySeat=1;room.state.round.startingSeat=1;
}
const offered=(room:Session,sourceId:string)=>room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===sourceId&&a.abilityId===ABILITY);
const trueName=(room:Session,audience:string)=>room.projectToClientState(audience).view.players.find(p=>p.id==='p1')?.servantPackage?.id;
const total=(room:Session)=>room.getPlayerView('p1').players.find(p=>p.id==='p1')!.totalPower;
it('Executor: an actual hidden servant does not offer or permit the combat activation, and no private identity appears in other views',()=>{
  const {room,sourceId}=start();
  enterBattle(room);
  expect(room.state.abilityRuntime!.revealedServants).not.toContain('p1');
  expect(offered(room,sourceId)).toBe(false);expect(room.dispatchPlayerAction('p1',command(sourceId)).ok).toBe(false);
  expect(trueName(room,'p2')).toBeUndefined();expect(trueName(room,'spectator:kirei')).toBeUndefined();
});
it('Executor: actual native true-name release enables one +2 total-power declaration; later hiding does not retract it after signed restore',()=>{
  let {room,sourceId}=start();
  const release=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===RELEASE)!;
  dispatch(room,'p1',{type:'skip_normal_move'});
  playPair(room,'p1',release.instanceId);
  expect(room.state.abilityRuntime!.revealedServants).toContain('p1');
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='servant_package_revealed'&&e.playerId==='p1')).toBe(true);
  enterBattle(room);
  expect(offered(room,sourceId)).toBe(true);
  const prior=total(room);
  expect(room.dispatchPlayerAction('p2',command(sourceId)).ok).toBe(false);
  dispatch(room,'p1',command(sourceId));
  expect(total(room)).toBe(prior+2);
  expect(room.dispatchPlayerAction('p1',command(sourceId)).ok).toBe(false);
  // Invoke the same canonical hiding writer used by the actual temporary
  // concealment effects, in a bounded post-declaration state.
  concealServantForRound(room.state,'p1','allow');
  expect(room.state.abilityRuntime!.revealedServants).not.toContain('p1');
  expect(offered(room,sourceId)).toBe(false);expect(total(room)).toBe(prior+2);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(total(room)).toBe(prior+2);
  for(const viewer of ['p2','spectator:kirei'])expect(trueName(room,viewer)).toBeUndefined();
  expect(room.dispatchPlayerAction('p1',command(sourceId)).ok).toBe(false);
});

const reconCommand=(sourceId:string)=>({type:'activate_ability' as const,cardInstanceId:sourceId,abilityId:'kirei.supervisor-recon'});
const reconOffered=(room:Session,id:string)=>room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===id&&a.abilityId==='kirei.supervisor-recon');
it('Supervisor: real action window offers the exact paid move from an engaged battlefield; opponent cannot use it; signed recovery persists the move',()=>{
  let {room,supervisorId}=start();
  const s=room.state;
  expect(kireiRole(s,'p1')).toBe('supervisor');
  dispatch(room,'p1',{type:'skip_normal_move'});
  expect(reconOffered(room,supervisorId)).toBe(true);
  const prior=player(room,'p1').mana;
  expect(room.dispatchPlayerAction('p2',reconCommand(supervisorId)).ok).toBe(false);
  dispatch(room,'p1',reconCommand(supervisorId));
  expect(player(room,'p1').mana).toBe(prior-2);
  expect(player(room,'p1').locationId).toBe('recon');
  expect(room.dispatchPlayerAction('p1',reconCommand(supervisorId)).ok).toBe(false);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(player(room,'p1').mana).toBe(prior-2);
  expect(player(room,'p1').locationId).toBe('recon');
});
it('Supervisor: missing funds and a current recon lock do not charge or move',()=>{
  const {room,supervisorId}=start();
  dispatch(room,'p1',{type:'skip_normal_move'});
  player(room,'p1').mana=1;
  expect(reconOffered(room,supervisorId)).toBe(false);
  expect(room.dispatchPlayerAction('p1',reconCommand(supervisorId)).ok).toBe(false);
  expect(player(room,'p1').mana).toBe(1);
  expect(player(room,'p1').locationId).toBe('miyama_town');
  player(room,'p1').mana=12;
  room.state.modeState!.closedLocations=['recon'];
  expect(reconOffered(room,supervisorId)).toBe(false);
  expect(room.dispatchPlayerAction('p1',reconCommand(supervisorId)).ok).toBe(false);
  expect(player(room,'p1').mana).toBe(12);
  expect(player(room,'p1').locationId).toBe('miyama_town');
});
it('Identity: absence of a servant uses executor state; unknown nonempty identity is not treated as absent (bounded role reader)',()=>{
  const {room}=start();
  const p=player(room,'p1');
  expect(kireiRole(room.state,'p1')).toBe('supervisor');
  p.servantCardId='';
  expect(kireiRole(room.state,'p1')).toBe('executor');
  p.servantCardId='invalid_nonempty_character';
  expect(kireiRole(room.state,'p1')).toBeUndefined();
});

it('Executor ascension: real Shakespeare unlock does not grant +2 before true-name release; later legal reveal grants basic attack +2, hiding removes current bonus, signed restore is consistent',()=>{
  let {room}=start(true);
  const s=room.state;
  const provider=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  const release=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-3')!;
  const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  const power=()=>calculateCardPower(room.state,basic.instanceId,0).value;
  const prior=power();
  dispatch(room,'p1',{type:'skip_normal_move'});
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  expect(s.cards.find(c=>c.definitionId==='master.kirei.skill.ascension'&&c.ownerPlayerId==='p1')?.generatedBy).toBe(provider.instanceId);
  expect(kireiRole(s,'p1')).toBe('supervisor');
  expect(power()).toBe(prior);
  dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:basic.instanceId});
  const legal=room.getPlayerView('p1').legalActions;
  expect(legal.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===release.instanceId)).toBe(true);
  dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:release.instanceId});
  const supplement=room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown);
  if(supplement)dispatch(room,'p1',supplement);
  if(room.getPlayerView('p1').legalActions.some(a=>a.type==='confirm_staged_attack'))dispatch(room,'p1',{type:'confirm_staged_attack'});
  expect(room.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===release.instanceId)).toBe(true);
  expect(kireiRole(room.state,'p1')).toBe('executor');
  expect(power()).toBe(prior+2);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(power()).toBe(prior+2);
  concealServantForRound(room.state,'p1','allow');
  expect(kireiRole(room.state,'p1')).toBe('supervisor');
  expect(power()).toBe(prior);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(power()).toBe(prior);
});
