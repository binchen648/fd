import { expect, it } from 'vitest';
import * as rt from '../../src/match-session';
import { AMAKUSA_MANA_ABILITY, AMAKUSA_MANA_CANCEL, AMAKUSA_MANA_SELF } from '../../src/ability/amakusa-mana-payment';

const MASTER='master.amakusa', S3=MASTER+'.skill.s3';
const CARMILLA_S1='servant.carmilla.skill.sc-carmilla-1';
const CARMILLA_VAMPIRISM=CARMILLA_S1+'.vampirism';
const CARMILLA_DEPLOYMENT_SOURCE='servant.carmilla.skill.sc-carmilla-2';
const CARMILLA_DEPLOYMENT_ABILITY=CARMILLA_DEPLOYMENT_SOURCE+'.torture-deployment';
const CARMILLA_DEPLOYMENT_OPTION='carmilla-deployment:';
const auth={persistenceSecret:'only-test-amakusa-mana',persistenceScope:'amakusa-mana-test'};

async function fixture(){
  const mids=[MASTER,...rt.listPlayableStartingMasterIds().filter(id=>id!==MASTER).slice(0,6)];
  const sids=rt.listPlayableStartingServantIds().filter(id=>id!=='servant.carmilla').slice(0,7);
  const session=rt.createMatchSession({...auth,seed:72,startingMasterIds:mids,startingServantIds:sids,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  const pack=session.state.abilityRuntime!.pack;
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


it('projects actual Carmilla deployment funding as private, currently payable choices and preserves signed settlement',async()=>{
  const {session,rt,s,member,leader,get,addSkill}=await fixture();
  const {quoteAmakusaMana}=await import('../../src/ability/amakusa-mana-payment');
  const {hasCarmillaVampirismReceipt}=await import('../../src/ability/carmilla-deployment-choice');
  const victim=s.players.find(p=>p.id!==member.id&&p.id!==leader.id)!;
  const vampirismSource=addSkill(member.id,'servant.carmilla',CARMILLA_S1);
  const deployment=addSkill(member.id,'servant.carmilla',CARMILLA_DEPLOYMENT_SOURCE);
  s.cards.find(c=>c.instanceId===deployment)!.zone='skill';
  s.cards.find(c=>c.instanceId===deployment)!.visibility={scope:'owner_only',ownerPlayerId:member.id};
  s.servantOwnership={...s.servantOwnership,'servant.carmilla':member.id};
  get(member.id).locationId='shinto';get(victim.id).locationId='shinto';get(victim.id).mana=2;
  get(leader.id).locationId='recon';
  s.round.activePhase='battle';
  s.round.prioritySeat=get(member.id).seat;
  expect(session.dispatchPlayerAction(member.id,{type:'activate_ability',cardInstanceId:vampirismSource,abilityId:CARMILLA_VAMPIRISM}).ok).toBe(true);
  s.battleResults=[];
  for(let i=0;i<2;i++){
    const id='carmilla-vampirism-winner-'+i;
    s.cards.push({instanceId:id,definitionId:'basic.strength.5',ownerPlayerId:victim.id,controllerPlayerId:victim.id,zone:'attack_area',visibility:{scope:'public'}});
    s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  }
  (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  expect(s.abilityRuntime!.responseWindows.some(w=>w.choices.some(c=>c.abilityId===CARMILLA_VAMPIRISM))).toBe(false);
  const select=s.abilityRuntime!.pendingDecision!;
  const transfer=session.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:select.id,selectedIds:[victim.id]});
  expect(transfer.ok,JSON.stringify(transfer.rejection)).toBe(true);
  if(s.abilityRuntime!.pendingBattleTerminalEvent)(session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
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
  expect(payment.candidates).toEqual([leader.id, AMAKUSA_MANA_CANCEL]);
  const checkWindow=(current:typeof session,person:string,allowSelf=false)=>{
    const state=current.projectToClientState(person);
    const window=state.interactionWindows.find(w=>w.id===payment.id);
    expect(window).toMatchObject({abilityId:AMAKUSA_MANA_ABILITY,title:'借用魔力：选择支付方式',kind:'target'});
    expect(window!.candidates).toEqual([
      {id:leader.id,kind:'option',label:'借天草 1 点魔力'},
      ...(allowSelf?[{id:AMAKUSA_MANA_SELF,kind:'option',label:'自己支付'}]:[]),
      {id:AMAKUSA_MANA_CANCEL,kind:'option',label:'取消支付'},
    ]);
    expect(window!.candidates.every(c=>c.locationId===undefined)).toBe(true);
    expect(window!.legalActions).toEqual([{type:'choose_target',decisionId:payment.id,candidates:window!.candidates.map(c=>c.id),min:1,max:1}]);
  };
  checkWindow(session,member.id);
  for(const who of [leader.id,victim.id]) expect(session.projectToClientState(who).interactionWindows.some(w=>w.id===payment.id)).toBe(false);
  expect(session.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:payment.id,selectedIds:[AMAKUSA_MANA_SELF]}).ok).toBe(false);
  expect(get(member.id).mana).toBe(1);expect(get(leader.id).mana).toBe(3);

  expect(privileged(leader.id)).toBeUndefined();
  expect(privileged(victim.id)).toBeUndefined();
  const saved=session.serializeSession();
  expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
  const self=rt.restoreMatchSession(saved,auth);
  self.state.players.find(p=>p.id===member.id)!.mana=2;
  checkWindow(self,member.id,true);
  expect(self.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:payment.id,selectedIds:[AMAKUSA_MANA_SELF]}).ok).toBe(true);
  expect(self.state.players.find(p=>p.id===member.id)!.mana).toBe(0);
  expect(self.state.players.find(p=>p.id===leader.id)!.mana).toBe(3);
  const cancel=rt.restoreMatchSession(saved,auth);
  checkWindow(cancel,member.id);
  expect(cancel.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:payment.id,selectedIds:[AMAKUSA_MANA_CANCEL]}).ok).toBe(true);
  const afterCancel=cancel.projectToClientState(member.id).interactionWindows[0]!;
  expect(afterCancel.abilityId).toBe(CARMILLA_DEPLOYMENT_ABILITY);
  expect(afterCancel.candidates.some(c=>c.id===CARMILLA_DEPLOYMENT_OPTION+'miyama_town'&&c.kind==='location')).toBe(true);
  expect(afterCancel.candidates.find(c=>c.id===CARMILLA_DEPLOYMENT_OPTION+'miyama_town')).toHaveProperty('locationId','miyama_town');
  expect(cancel.state.players.find(p=>p.id===member.id)!.mana).toBe(1);
  expect(cancel.state.players.find(p=>p.id===leader.id)!.mana).toBe(3);
  const stale=rt.restoreMatchSession(saved,auth);
  stale.state.players.find(p=>p.id===leader.id)!.mana=0;
  expect(stale.projectToClientState(member.id).interactionWindows[0]!.candidates).toEqual([
    {id:AMAKUSA_MANA_CANCEL,kind:'option',label:'取消支付'},
  ]);
  expect(stale.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:payment.id,selectedIds:[leader.id]}).ok).toBe(false);
  expect(stale.state.players.find(p=>p.id===member.id)!.mana).toBe(1);
  expect(stale.state.abilityRuntime!.events.some(e=>e.type==='amakusa_mana_contributed')).toBe(false);
  const restored=rt.restoreMatchSession(saved,auth);
  checkWindow(restored,member.id);
  const submit=(id:string)=>restored.dispatchPlayerAction(id,{type:'choose_target',decisionId:payment.id,selectedIds:[leader.id]});
  expect(submit(leader.id).ok).toBe(false);
  const ok=submit(member.id);expect(ok.ok,JSON.stringify(ok.rejection)).toBe(true);
  const mana=(id:string)=>restored.state.players.find(p=>p.id===id)!.mana;
  expect(mana(member.id)).toBe(0);expect(mana(leader.id)).toBe(2);
  expect(restored.state.players.find(p=>p.id===victim.id)!.locationId).toBeUndefined();
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
  expect(submit(member.id).ok).toBe(false);
  expect(mana(leader.id)).toBe(2);
},20_000);
