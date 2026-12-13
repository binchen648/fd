import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';

const MASTER='master.amakusa', S3=MASTER+'.skill.s3';
const CARMILLA_S1='servant.carmilla.skill.sc-carmilla-1';
const CARMILLA_VAMPIRISM=CARMILLA_S1+'.vampirism';
const CARMILLA_DEPLOYMENT_SOURCE='servant.carmilla.skill.sc-carmilla-2';
const CARMILLA_DEPLOYMENT_ABILITY=CARMILLA_DEPLOYMENT_SOURCE+'.torture-deployment';
const CARMILLA_DEPLOYMENT_OPTION='carmilla-deployment:';
const auth={persistenceSecret:'only-test-amakusa-mana',persistenceScope:'amakusa-mana-test'};
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});

async function fixture(){
  const l=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  l.rules.archives=l.rules.archives.filter(x=>x.id!==MASTER);
  l.rules.archives.push(JSON.parse(readFileSync('data/authoring/masters/master.amakusa.playtest.json','utf8')));
  const {rawCarmillaVampirism}=await import('../../src/ability/carmilla-vampirism');
  const {rawCarmillaDeploymentMarker}=await import('../../src/ability/carmilla-deployment-choice');
  const carmilla=l.rules.archives.find(x=>x.id==='servant.carmilla')!;
  for(const [id,ability] of [[CARMILLA_S1,rawCarmillaVampirism()],[CARMILLA_DEPLOYMENT_SOURCE,rawCarmillaDeploymentMarker()]] as const){
    const c=carmilla.cards.find(x=>x.id===id)!;
    const rows=c.abilities as Array<Record<string,unknown>>;
    if(!rows.some(a=>a.id===ability.id))rows.push(ability);
  }
  const pack=compileExecutableCardPack(l);
  vi.resetModules();vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...l,rules:pack}}));
  const rt=await import('../../src/match-session');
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
  const s=session.state, leader=s.players.find(p=>p.masterCardId===MASTER)!;
  const seats=[...s.players].sort((a,b)=>a.seat-b.seat);
  const member=seats[(seats.findIndex(p=>p.id===leader.id)+1)%7]!;
  const get=(id:string)=>s.players.find(p=>p.id===id)!;
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[member.id]?.['amakusa.memberSeat']).toBe(leader.seat);
  for(const p of s.players) delete p.locationId;
  leader.locationId='shinto';member.locationId='miyama_town';member.mana=10;
  s.round.activePhase='action';s.round.prioritySeat=member.seat;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,currentSituationIsClimax:false,closedLocations:[],actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[member.id]:{movement:'pending',regularPlay:'pending'}}},
    terrainStateVersion:1,terrainAssignments:{miyama_town:[member.id,null]}};
  const seals=(id=member.id)=>(get(id) as {commandSpells?:number}).commandSpells??3;
  const setSeals=(n:number)=>Object.assign(get(member.id),{commandSpells:n});
  const events=()=>s.abilityRuntime!.events.filter(e=>e.type==='amakusa_voluntary_entry_seal_paid');
  const addSkill=(owner:string,servant:string,definitionId:string)=>{
    expect(pack.cards[definitionId]).toBeDefined();
    get(owner).servantCardId=servant;
    const instanceId='entry-active:'+owner+':'+definitionId;
    s.cards.push({instanceId,definitionId,ownerPlayerId:owner,controllerPlayerId:owner,zone:'attack_area',visibility:{scope:'public'}});
    s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
    return instanceId;
  };
  return {session,rt,s,leader,member,get,seals,setSeals,events,addSkill};
}


it('funds the actual separate-field Carmilla deployment payment only after her private signed choice',async()=>{
  const {session,rt,s,member,leader,get,addSkill}=await fixture();
  const {quoteAmakusaMana}=await import('../../src/ability/amakusa-mana-payment');
  const {hasCarmillaVampirismReceipt}=await import('../../src/ability/carmilla-deployment-choice');
  const victim=s.players.find(p=>p.id!==member.id&&p.id!==leader.id)!;
  addSkill(member.id,'servant.carmilla',CARMILLA_S1);
  const deployment=addSkill(member.id,'servant.carmilla',CARMILLA_DEPLOYMENT_SOURCE);
  s.cards.find(c=>c.instanceId===deployment)!.zone='skill';
  s.cards.find(c=>c.instanceId===deployment)!.visibility={scope:'owner_only',ownerPlayerId:member.id};
  s.servantOwnership={...s.servantOwnership,'servant.carmilla':member.id};
  get(member.id).locationId='shinto';get(victim.id).locationId='shinto';get(victim.id).mana=2;
  get(leader.id).locationId='recon';
  s.round.activePhase='battle';s.battleResults=[];
  for(let i=0;i<2;i++){
    const id='carmilla-vampirism-winner-'+i;
    s.cards.push({instanceId:id,definitionId:'basic.strength.5',ownerPlayerId:victim.id,controllerPlayerId:victim.id,zone:'attack_area',visibility:{scope:'public'}});
    s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  }
  (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  const window=s.abilityRuntime!.responseWindows.find(w=>w.controllerId===member.id&&w.choices.some(c=>c.abilityId===CARMILLA_VAMPIRISM))!;
  expect(window).toBeDefined();
  const action=session.dispatchPlayerAction(member.id,{type:'resolve_response',windowId:window.id,
    cardInstanceId:window.choices.find(c=>c.abilityId===CARMILLA_VAMPIRISM)!.cardInstanceId,abilityId:CARMILLA_VAMPIRISM});
  expect(action.ok,JSON.stringify(action.rejection)).toBe(true);
  const select=s.abilityRuntime!.pendingDecision!;
  const transfer=session.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:select.id,selectedIds:[victim.id]});
  expect(transfer.ok,JSON.stringify(transfer.rejection)).toBe(true);
  (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  expect(s.abilityRuntime!.pendingBattleTerminalEvent).toBeUndefined();
  const {advanceAbilityPhase}=await import('../../src/ability/interpreter');
  const next=s.round.roundNumber+1;
  advanceAbilityPhase(s,'round_start',next);
  s.round={roundNumber:next,activePhase:'advance',prioritySeat:victim.seat,startingSeat:victim.seat};
  delete get(victim.id).locationId;
  get(member.id).locationId='miyama_town';get(member.id).mana=2;
  get(leader.id).locationId='shinto';get(leader.id).mana=3;
  s.abilityRuntime!.responseWindows=[];s.abilityRuntime!.hostRequests=[];delete s.abilityRuntime!.pendingDecision;
  s.eventPlacements=[];s.ruleOverrides={};s.modeState.closedLocations=[];
  expect(hasCarmillaVampirismReceipt(s,member.id,victim.id)).toBe(true);
  expect(quoteAmakusaMana(s,member.id)?.leaderId).toBe(leader.id);

  const deploy=session.dispatchPlayerAction(victim.id,{type:'deploy_player',locationId:'shinto'});
  expect(deploy.ok,JSON.stringify(deploy.rejection)).toBe(true);
  const issuer=(session as unknown as {projectAbilityView:(id:string)=>{pendingDecision?:{id:string;abilityId?:string;candidates:string[]}}}).projectAbilityView(member.id).pendingDecision!;
  expect(issuer.abilityId).toBe(CARMILLA_DEPLOYMENT_ABILITY);
  const pick=(id:string,option:string)=>session.dispatchPlayerAction(id,{type:'choose_target',decisionId:issuer.id,selectedIds:[option]});
  expect(pick(member.id,CARMILLA_DEPLOYMENT_OPTION+'recon').ok).toBe(false);
  expect(pick(leader.id,CARMILLA_DEPLOYMENT_OPTION+'miyama_town').ok).toBe(false);
  expect(get(member.id).mana).toBe(2);expect(get(leader.id).mana).toBe(3);
  expect(get(victim.id).locationId).toBeUndefined();
  get(member.id).mana=0;
  expect(pick(member.id,CARMILLA_DEPLOYMENT_OPTION+'miyama_town').ok).toBe(false);
  expect(get(member.id).mana).toBe(0);expect(get(leader.id).mana).toBe(3);
  expect(get(victim.id).locationId).toBeUndefined();
  get(member.id).mana=1;
  expect(pick(member.id,CARMILLA_DEPLOYMENT_OPTION+'miyama_town').ok).toBe(true);
  expect(get(member.id).mana).toBe(1);expect(get(leader.id).mana).toBe(3);
  expect(get(victim.id).locationId).toBeUndefined();
  const privileged=(who:string)=>(session as unknown as {projectAbilityView:(id:string)=>{pendingDecision?:{id:string;abilityId?:string;candidates:string[]}}}).projectAbilityView(who).pendingDecision;
  const payment=privileged(member.id)!;
  expect(payment.abilityId).toBe('amakusa.s3.borrow-mana');
  expect(payment.candidates).toContain(leader.id);
  expect(privileged(leader.id)).toBeUndefined();
  expect(privileged(victim.id)).toBeUndefined();
  const saved=session.serializeSession();
  expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
  const stale=rt.restoreMatchSession(saved,auth);
  stale.state.players.find(p=>p.id===leader.id)!.mana=0;
  expect(stale.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:payment.id,selectedIds:[leader.id]}).ok).toBe(false);
  expect(stale.state.players.find(p=>p.id===member.id)!.mana).toBe(1);
  expect(stale.state.abilityRuntime!.events.some(e=>e.type==='amakusa_mana_contributed')).toBe(false);
  const restored=rt.restoreMatchSession(saved,auth);
  const submit=(id:string)=>restored.dispatchPlayerAction(id,{type:'choose_target',decisionId:payment.id,selectedIds:[leader.id]});
  expect(submit(leader.id).ok).toBe(false);
  const ok=submit(member.id);expect(ok.ok,JSON.stringify(ok.rejection)).toBe(true);
  const mana=(id:string)=>restored.state.players.find(p=>p.id===id)!.mana;
  expect(mana(member.id)).toBe(0);expect(mana(leader.id)).toBe(2);
  expect(restored.state.players.find(p=>p.id===victim.id)!.locationId).toBeUndefined();
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
  expect(submit(member.id).ok).toBe(false);
  expect(mana(leader.id)).toBe(2);
});