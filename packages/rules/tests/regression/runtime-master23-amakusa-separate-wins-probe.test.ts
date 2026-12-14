import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { loadAuthoringJson } from '../../src/ability/loader';

const MASTER='master.amakusa';
const S2=MASTER+'.skill.s2', S3=MASTER+'.skill.s3';
const load=()=>JSON.parse(readFileSync('data/authoring/masters/master.amakusa.playtest.json','utf8'));
const auth={persistenceSecret:'only-test-amakusa-separate-wins',persistenceScope:'amakusa-separate-wins-test'};
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});

it('admits only the authorized exact S3 reward shape',()=>{
  const a=load(), c=a.cards.find((x:{id:string})=>x.id===S3);
  expect(loadAuthoringJson(a).report).toEqual([]);
  c.abilities[0].effects[0].vpEach=2;
  expect(loadAuthoringJson(a).report.some(i=>i.abilityId==='amakusa.s3.reward')).toBe(true);
});

it.each(['two-winners','same-field','one-loss'] as const)('settles actual battle results after scoring (%s)',async(mode)=>{
  const l=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  l.rules.archives=l.rules.archives.filter(x=>x.id!==MASTER);
  l.rules.archives.push(load());
  const pack=compileExecutableCardPack(l);
  vi.resetModules();vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...l,rules:pack}}));
  const rt=await import('../../src/match-session');
  const {advanceAbilityPhase,processAbilityEvent}=await import('../../src/ability/interpreter');
  const chars=Object.values(pack.characters);
  const mids=[MASTER,...chars.filter(x=>x.kind==='master'&&x.id!==MASTER).slice(0,6).map(x=>x.id)];
  const sids=chars.filter(x=>x.kind==='servant'&&pack.decks[x.id]?.length===12).slice(0,7).map(x=>x.id);
  const session=rt.createMatchSession({...auth,seed:72,startingMasterIds:mids,startingServantIds:sids,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  for(let i=0;i<24;i++){
    const s=session.state,d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
    if(!d&&!w)break;
    const result=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  const s=session.state,m=s.players.find(p=>p.masterCardId===MASTER)!;
  const seats=[...s.players].sort((a,b)=>a.seat-b.seat),i=seats.findIndex(x=>x.id===m.id);
  const first=seats[(i+1)%7]!,second=seats[(i+2)%7]!,other=seats[(i+3)%7]!,bystander=seats[(i+4)%7]!;
  const flags=(id:string)=>s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[id]??{};
  expect(flags(first.id)['amakusa.memberSeat']).toBe(m.seat);
  s.round.activePhase='action';s.round.prioritySeat=m.seat;
  m.locationId='miyama_town';s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(m,{commandSpells:3});Object.assign(second,{commandSpells:2});
  const cardS2=s.cards.find(c=>c.ownerPlayerId===m.id&&c.definitionId===S2)!;
  const open=session.dispatchPlayerAction(m.id,{type:'activate_ability',cardInstanceId:cardS2.instanceId,abilityId:'amakusa.s2.vassalize'});
  expect(open.ok,JSON.stringify(open.rejection)).toBe(true);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(session.dispatchPlayerAction(m.id,{type:'choose_target',decisionId:d.id,selectedIds:[second.id]}).ok).toBe(true);
  advanceAbilityPhase(s,'round_end');
  advanceAbilityPhase(s,'round_start',s.round.roundNumber+1);
  expect(flags(second.id)['amakusa.memberSeat']).toBe(m.seat);

  // Controlled battle fixture: membership was acquired by actual commands; the
  // placement and rows below feed the native scored-battle resolver.
  s.round.activePhase='battle';s.eventPlacements=[];s.currentSituationModifiers=[];s.battleResults=[];
  const r=s.abilityRuntime!;
  r.hostRequests=[];r.responseWindows=[];r.pendingPostBattleEvents=[];delete r.pendingDecision;
  const active=new Set([m.id,first.id,second.id,other.id,bystander.id]);
  for(const p of s.players){
    p.status=active.has(p.id)?'active':'eliminated'; p.vp=0; p.militaryResult=0;
    if([m.id,other.id].includes(p.id)||mode==='same-field'&&p.id===first.id)p.locationId='shinto';
    else if([first.id,second.id].includes(p.id)&&mode!=='same-field')p.locationId='miyama_town';
    else if(p.id===second.id||p.id===bystander.id)p.locationId='recon';
    else delete p.locationId;
  }
  for(const c of s.cards){
    if(c.zone==='field'||c.zone==='attack_area'){
      c.zone='discard';c.visibility={scope:'owner_only',ownerPlayerId:c.ownerPlayerId};
      if(r.cardState[c.instanceId])r.cardState[c.instanceId]!.active=false;
    }
  }
  for(const id of [m.id,first.id,second.id,other.id]){
    const c='amakusa-reward-attack-'+id;
    s.cards.push({instanceId:c,definitionId:mode==='one-loss'&&id===second.id?'basic.strength.2':'basic.strength.5',
      ownerPlayerId:id,controllerPlayerId:id,zone:'attack_area',visibility:{scope:'public'}});
    r.cardState[c]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  }
  const scoreRound=s.round.roundNumber;
  const phaseId='battle-phase:'+scoreRound;
  const source=s.cards.find(c=>c.ownerPlayerId===m.id&&c.definitionId===S3)!;
  const beforeSpoof=s.players.map(p=>p.vp);
  expect(()=>processAbilityEvent(s,{type:'after_battle_ended',id:'fixture-spoofed-terminal',battlePhaseResolutionId:phaseId,battleParticipantIds:[m.id,first.id,second.id]})).toThrow(/frozen terminal/);
  expect(s.players.map(p=>p.vp)).toEqual(beforeSpoof);
  expect(s.cards.find(c=>c.instanceId===source.instanceId)?.visibility.scope).not.toBe('public');
  const runner=session as unknown as {resolveBattlePhase:()=>void;record:(type:string,message:string,payload?:Record<string,unknown>)=>void};
  const originalRecord=runner.record.bind(session);
  const leadDeltas=new Map<string,number>();
  const atBarrier=new Map<string,number>();
  runner.record=(type,msg,payload)=>{
    if(type==='battle_post_scoring_barrier_open') for(const p of session.state.players)atBarrier.set(p.id,p.vp);
    originalRecord(type,msg,payload);
  };
  runner.resolveBattlePhase();
  expect(atBarrier.size).toBe(7);
  const state=session.state;
  for(const p of state.players)leadDeltas.set(p.id,p.vp-atBarrier.get(p.id)!);
  const proofs=Object.values(state.abilityRuntime!.trustedBattleResultSnapshots??{}).filter(p=>p.battlePhaseResolutionId===phaseId);
  expect(proofs.find(x=>x.battlefieldId==='shinto')?.winners).toContain(other.id);
  if(mode==='two-winners'){
    for(const id of [first.id,second.id])expect(proofs.find(x=>x.battlefieldId==='miyama_town')?.winners).toContain(id);
  }
  expect(leadDeltas.get(m.id)).toBe(mode==='two-winners'?2:mode==='one-loss'?1:0);
  expect(leadDeltas.get(first.id)).toBe(mode==='same-field'?0:1);
  expect(leadDeltas.get(second.id)).toBe(mode==='two-winners'?1:0);
  expect(atBarrier.get(other.id)).toBeGreaterThan(0);
  expect(leadDeltas.get(other.id)).toBe(0);
  expect(leadDeltas.get(bystander.id)).toBe(0);
  expect(state.cards.find(c=>c.instanceId===source.instanceId)?.visibility.scope=== 'public').toBe(mode!=='same-field');

  const expected=state.players.map(p=>p.vp);
  const saved=session.serializeSession();
  expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
  const restored=rt.restoreMatchSession(saved,auth);
  expect(restored.state.players.map(p=>p.vp)).toEqual(expected);
  expect(restored.state.round.roundNumber).toBe(scoreRound);
  restored.state.round.activePhase='battle';
  (restored as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  expect(restored.state.players.map(p=>p.vp)).toEqual(expected);
});
