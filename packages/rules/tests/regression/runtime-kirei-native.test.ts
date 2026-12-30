import {execFileSync} from 'node:child_process';
import {expect,it} from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns, calculateCardPower } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { concealServantForRound } from '../../src/ability/owner-self-mechanics';
import { finishOpening, humans, type Session, player, dispatch, playPair } from '../acceptance/seven-roster-test-helpers';
import { hasEffectDefeat, immuneToEffectDefeat } from '../../src/ability/effect-defeat';
import { kireiRole, KIREI_INTEL_RECEIPT, recordKireiClassIntel, validKireiIntel } from '../../src/ability/kirei-role';
const master='master.kirei',SUPERVISOR=master+'.skill.supervisor',SOURCE=master+'.skill.executor',ABILITY='kirei.executor-power',RELEASE='servant.artoriac.skill.sc-artoriac-1';
const auth={persistenceSecret:'kirei-executor-contract',persistenceScope:'kirei-executor-contract'};
function start(shakespeare=false,sion=false){
  const config={...auth,seed:73,eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans};
  const room=sion?createMatchSession({...config,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kirei','master.kayneth','master.kiritsugu','master.sion','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']}):shakespeare?createMatchSession({...config,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kirei','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']}):createMatchSession({...config,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kirei','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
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
  expect(immuneToEffectDefeat(room.state,'p1','miyama_town')).toBe(false); // not unlocked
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
  const src=room.state.cards.find(c=>c.definitionId==='master.kirei.skill.s1'&&c.ownerPlayerId==='p1')!;
  expect(src.zone).toBe('skill');
  expect(room.getPlayerView('p1').legalActions.some(a=>a.type==='play_card'&&a.cardInstanceId===src.instanceId)).toBe(false);
  expect(room.dispatchPlayerAction('p1',{type:'play_card',cardInstanceId:src.instanceId}).ok).toBe(false);
  expect(room.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:src.instanceId}).ok).toBe(false);
  const initialState=room.state.abilityRuntime!.cardState[src.instanceId];
  room.state.abilityRuntime!.cardState[src.instanceId]={active:false,faceDown:true,playedRound:0};
  expect(kireiRole(room.state,'p1')).toBeUndefined();
  if(initialState)room.state.abilityRuntime!.cardState[src.instanceId]=initialState;else delete room.state.abilityRuntime!.cardState[src.instanceId];
  const original=src.generatedBy;
  src.generatedBy='forged-identity';
  expect(kireiRole(room.state,'p1')).toBeUndefined();
  src.generatedBy=original;
  p.servantCardId='';
  expect(kireiRole(room.state,'p1')).toBe('executor');
  p.servantCardId='invalid_nonempty_character';
  expect(kireiRole(room.state,'p1')).toBeUndefined();
});

it('Supervisor ascension: real Shakespeare grant, signed target, true-name release and native defeat; executor +2 and own immunity follow current identity',()=>{
  let {room}=start(true);
  const s=room.state;
  const provider=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  const power=()=>calculateCardPower(room.state,basic.instanceId,0).value;
  const prior=power();
  const firstKnown=room.projectToClientState('p1').view.knownServantClassByPlayer;
  expect(firstKnown).toBeDefined();
  dispatch(room,'p1',{type:'skip_normal_move'});
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  const granted=room.state.cards.find(c=>c.definitionId==='master.kirei.skill.ascension'&&c.ownerPlayerId==='p1')!;
  expect(granted.generatedBy).toBe(provider.instanceId);
  expect(kireiRole(room.state,'p1')).toBe('supervisor');
  expect(power()).toBe(prior);
  expect(immuneToEffectDefeat(room.state,'p1','miyama_town')).toBe(false);
  enterBattle(room);
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:granted.instanceId,abilityId:'kirei.ascension.supervisor-defeat'});
  const pending=room.state.abilityRuntime!.pendingDecision!;
  expect(pending.candidates).toEqual(['p2']);
  expect(kireiRole(room.state,'p1')).toBe('supervisor');
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:['p3']}).ok).toBe(false);
  dispatch(room,'p1',{type:'choose_target',decisionId:pending.id,selectedIds:['p2']});
  expect(kireiRole(room.state,'p1')).toBe('executor');
  expect(room.projectToClientState('p1').view.knownServantClassByPlayer).toEqual(firstKnown);
  expect(hasEffectDefeat(room.state,'p2')).toBe(true);
  expect(hasEffectDefeat(room.state,'p1')).toBe(false);
  expect(immuneToEffectDefeat(room.state,'p1','miyama_town')).toBe(true);
  expect(immuneToEffectDefeat(room.state,'p2','miyama_town')).toBe(false);
  expect(power()).toBe(prior+2);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(power()).toBe(prior+2);
  expect(hasEffectDefeat(room.state,'p2')).toBe(true);
  expect(immuneToEffectDefeat(room.state,'p1','miyama_town')).toBe(true);
  // Bounded source-gate negative controls on a signed genuine grant, not
  // fictional producer/role facts. These intentionally do not persist mutations.
  const grantState=room.state.abilityRuntime!.cardState[granted.instanceId]!;
  grantState.faceDown=true;
  expect(immuneToEffectDefeat(room.state,'p1','miyama_town')).toBe(false);
  expect(power()).toBe(prior);
  grantState.faceDown=false;
  const liveGrant=room.state.cards.find(c=>c.instanceId===granted.instanceId)!;
  const actualProvider=liveGrant.generatedBy;
  liveGrant.generatedBy='not-the-original-provider';
  expect(immuneToEffectDefeat(room.state,'p1','miyama_town')).toBe(false);
  liveGrant.generatedBy=actualProvider;
  // Same genuine executor, real battlefield resolver: normal low-power loss
  // is still recorded even though the separate effect-defeat status is ignored.
  const normal=restoreMatchSession(room.serializeSession(),auth);
  const challenge=normal.state.cards.find(c=>c.ownerPlayerId==='p3'&&normal.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&Number(normal.state.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.basePower)>=3)!;
  expect(challenge).toBeDefined();
  player(normal,'p3').locationId='miyama_town';
  challenge.zone='attack_area';challenge.visibility={scope:'public'};
  normal.state.abilityRuntime!.cardState[challenge.instanceId]={active:true,faceDown:false,playedRound:normal.state.round.roundNumber};
  expect(immuneToEffectDefeat(normal.state,'p1','miyama_town')).toBe(true);
  (normal as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  expect(normal.battleHistory.some(result=>result.participantBreakdowns.some(p=>p.playerId==='p1')&&result.winnerPlayerIds.includes('p3')&&!result.winnerPlayerIds.includes('p1')&&!result.excludedPlayerIds?.includes('p1')&&!result.lossEffectSuppressedPlayerIds?.includes('p1'))).toBe(true);
  concealServantForRound(room.state,'p1','allow');
  expect(kireiRole(room.state,'p1')).toBe('supervisor');
  expect(power()).toBe(prior);
  expect(immuneToEffectDefeat(room.state,'p1','miyama_town')).toBe(false);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(power()).toBe(prior);
  expect(hasEffectDefeat(room.state,'p2')).toBe(true);
});
it('Supervisor private historical class grant: actual opening, exact owner projection, no re-grant/change, signed restore',()=>{
  let {room}=start();
  const p1=room.projectToClientState('p1').view.knownServantClassByPlayer!;
  expect(Object.keys(p1).sort()).toEqual(['p2','p3','p4','p5','p6','p7']);
  for(const [id,known] of Object.entries(p1)){
    const target=player(room,id),def=room.state.abilityRuntime!.pack.characters?.[target.servantCardId];
    expect(known).toEqual({className:def?.class,firstKnownRound:1});
  }
  for(const viewer of ['p2','p3','spectator:kirei']){
    const view=room.projectToClientState(viewer);
    expect(view.view.knownServantClassByPlayer).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain(KIREI_INTEL_RECEIPT);
  }
  const witness=room.state.abilityRuntime!.events.find(e=>e.type===KIREI_INTEL_RECEIPT)!;
  // Bounded idempotence probe using a genuinely processed trigger; a later class
  // read returning a different valid value cannot overwrite the opening receipt.
  recordKireiClassIntel(room.state,witness.triggerEventId!,()=> 'Berserker',()=>true);
  expect(room.projectToClientState('p1').view.knownServantClassByPlayer).toEqual(p1);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type===KIREI_INTEL_RECEIPT)).toHaveLength(6);
  expect(validKireiIntel(room.state)).toBe(true);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(room.projectToClientState('p1').view.knownServantClassByPlayer).toEqual(p1);
});
it.each(['duplicate','visibility','future','class','target'] as const)('Supervisor private history signed malformed %s rejected',kind=>{
  const {room}=start();
  const events=room.state.abilityRuntime!.events;
  const e=events.find(e=>e.type===KIREI_INTEL_RECEIPT)!;
  expect(e).toBeDefined();
  if(kind==='duplicate')events.push(structuredClone(e));
  if(kind==='visibility')e.visibility='p2';
  if(kind==='future')e.details!.round='12';
  if(kind==='class')e.details!.className=e.details!.className==='Berserker'?'Saber':'Berserker';
  if(kind==='target')e.playerId='p1';
  expect(validKireiIntel(room.state)).toBe(false);
  expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
});
it('actual Sion library cover observes Kirei first true-name release exactly once without intercepting the committed defeat',()=>{
  let {room}=start(true,true);
  const s=room.state, owner=player(room,'p4');
  expect(owner.masterCardId).toBe('master.sion');
  const library=s.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='master.sion.skill.s2'&&s.abilityRuntime!.cardState[c.instanceId]?.trainingCover)!;
  expect(library).toBeDefined();
  owner.locationId='miyama_town';
  const provider=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  dispatch(room,'p1',{type:'skip_normal_move'});
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  const granted=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.kirei.skill.ascension')!;
  enterBattle(room);
  const vp=player(room,'p4').vp;
  const xp=()=>room.state.abilityRuntime!.cardState[library.instanceId]!.sionLibraryExperience??0;
  const baseXp=xp();
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:granted.instanceId,abilityId:'kirei.ascension.supervisor-defeat'});
  const pending=room.state.abilityRuntime!.pendingDecision!;
  expect(pending.candidates).toContain('p2');
  room=restoreMatchSession(room.serializeSession(),auth);
  dispatch(room,'p1',{type:'choose_target',decisionId:pending.id,selectedIds:['p2']});
  expect(hasEffectDefeat(room.state,'p2')).toBe(true);
  expect(player(room,'p4').vp).toBe(vp+1);
  expect(xp()).toBe(baseXp+1);
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:['p2']}).ok).toBe(false);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(player(room,'p4').vp).toBe(vp+1);
  expect(xp()).toBe(baseXp+1);
});
it('restores actual private class grants in a separate process using the official generated content, without recipient leakage',()=>{
  const {room}=start();
  const known=room.projectToClientState('p1').view.knownServantClassByPlayer!;
  const result=JSON.parse(execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',`
    import {readFileSync} from 'node:fs';
    import {restoreMatchSession} from './packages/rules/src/match-session.ts';
    const input=JSON.parse(readFileSync(0,'utf8'));
    const session=restoreMatchSession(input.snapshot,input.auth);
    const a=session.projectToClientState('p1'),b=session.projectToClientState('p2'),c=session.projectToClientState('spectator:kirei-process');
    process.stdout.write(JSON.stringify({known:a.view.knownServantClassByPlayer,peer:b.view.knownServantClassByPlayer,
      spectator:c.view.knownServantClassByPlayer,peerLeak:JSON.stringify(b).includes('kirei_private_class_granted'),
      spectatorLeak:JSON.stringify(c).includes('kirei_private_class_granted')}));
  `],{cwd:process.cwd(),input:JSON.stringify({snapshot:room.serializeSession(),auth}),encoding:'utf8',maxBuffer:8*1024*1024}));
  expect(result).toEqual({known,peerLeak:false,spectatorLeak:false});
},20_000);