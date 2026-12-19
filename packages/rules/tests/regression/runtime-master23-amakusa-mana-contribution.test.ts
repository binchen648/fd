import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';

const MASTER='master.amakusa', S3=MASTER+'.skill.s3';
const auth={persistenceSecret:'only-test-amakusa-mana',persistenceScope:'amakusa-mana-test'};
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});

async function fixture(responseFixture=false){
  const l=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  l.rules.archives=l.rules.archives.filter(x=>x.id!==MASTER);
  l.rules.archives.push(JSON.parse(readFileSync('data/authoring/masters/master.amakusa.playtest.json','utf8')));
  if(responseFixture){
    const identity=l.rules.archives.find(x=>x.id==='servant.cu')!;
    const card=identity.cards.find(x=>x.id==='servant.cu.skill.sc-cu-2')!;
    const abilities=card.abilities as Array<Record<string,unknown>>;
    abilities.push({id:'probe.paid-response',kind:'optional_trigger',printedClause:'Test-only optional paid response',
      activation:{trigger:'on_card_played'},conditions:[],targets:[],cost:[{type:'pay_mana',amount:1}],creates:[],
      effects:[{type:'adjust_mana',amount:0}],ruleModifiers:[],lifecycle:{},responseWindow:{opens:'on_card_played',order:'turn_order',passBehavior:'decline_this_window'},
      limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}});
    const common={kind:'phase_action',printedClause:'Test-only phase cost boundary',activation:{phase:'action',opens:'controller_action_window'},
      conditions:[],targets:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}};
    abilities.push({...common,id:'probe.zero-payment',cost:[{type:'pay_mana',amount:0}],effects:[{type:'adjust_mana',amount:0}]});
    abilities.push({...common,id:'probe.mana-loss',cost:[],effects:[{type:'adjust_mana',amount:-2}]});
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

const payId='amakusa-borrow-mana-payment';
function acceptEntry(session:Awaited<ReturnType<typeof fixture>>['session'],memberId:string){
  const offer=session.state.abilityRuntime!.pendingDecision!;
  expect(offer.target.id).toBe('amakusa-entry-confirm');
  expect(session.dispatchPlayerAction(memberId,{type:'choose_target',decisionId:offer.id,selectedIds:['amakusa-entry-pay']}).ok).toBe(true);
}
const paid=(s:Awaited<ReturnType<typeof fixture>>['s'])=>s.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed');
function balance(s:Awaited<ReturnType<typeof fixture>>['s'],id:string){return s.players.find(p=>p.id===id)!.mana;}

it('offers a private movement payment, restores it signed, and debits the leader and member only after choosing',async()=>{
  const {session,rt,s,member,leader,get,setSeals}=await fixture();
  get(member.id).mana=1;get(leader.id).mana=3;setSeals(2);
  const offered=session.dispatchPlayerAction(member.id,{type:'normal_move',locationId:'shinto'});
  expect(offered.ok,JSON.stringify(offered.rejection)).toBe(true);
  acceptEntry(session,member.id);
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending.target.id).toBe(payId);
  expect(get(member.id)).toMatchObject({locationId:'miyama_town',commandSpells:2});
  expect(balance(s,member.id)).toBe(1);expect(balance(s,leader.id)).toBe(3);expect(paid(s)).toHaveLength(0);
  const saved=session.serializeSession();expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
  const restored=rt.restoreMatchSession(saved,auth);
  const select={type:'choose_target' as const,decisionId:pending.id,selectedIds:[leader.id]};
  expect(restored.dispatchPlayerAction(leader.id,select).ok).toBe(false);
  const ok=restored.dispatchPlayerAction(member.id,select);
  expect(ok.ok,JSON.stringify(ok.rejection)).toBe(true);
  const finished=restored.state;
  expect(finished.players.find(p=>p.id===member.id)).toMatchObject({mana:0,locationId:'shinto',commandSpells:1});
  expect(balance(finished,leader.id)).toBe(2);
  expect(paid(finished)).toHaveLength(1);
  expect(restored.dispatchPlayerAction(member.id,select).ok).toBe(false);
  expect(balance(finished,leader.id)).toBe(2);
  const again=rt.restoreMatchSession(restored.serializeSession(),auth);
  expect(paid(again.state)).toHaveLength(1);
});

it('refusing or cancelling a move does not spend or consume the round allowance',async()=>{
  const {session,s,member,leader,get,setSeals}=await fixture();
  get(member.id).mana=4;get(leader.id).mana=3;setSeals(2);
  const move={type:'normal_move' as const,locationId:'shinto'};
  expect(session.dispatchPlayerAction(member.id,move).ok).toBe(true);
  acceptEntry(session,member.id);
  const p=s.abilityRuntime!.pendingDecision!;
  const cmd={type:'choose_target' as const,decisionId:p.id,selectedIds:['amakusa-cancel-payment']};
  expect(session.dispatchPlayerAction(member.id,cmd).ok).toBe(true);
  expect(get(member.id).locationId).toBe('miyama_town');expect(paid(s)).toHaveLength(0);
  expect(get(member.id)).toMatchObject({commandSpells:2});
  expect(session.dispatchPlayerAction(member.id,move).ok).toBe(true);
  acceptEntry(session,member.id);
  const next=s.abilityRuntime!.pendingDecision!;
  expect(session.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:next.id,selectedIds:['amakusa-pay-own-mana']}).ok).toBe(true);
  expect(balance(s,leader.id)).toBe(3);
  expect(balance(s,member.id)).toBe(2);expect(paid(s)).toHaveLength(0);
  expect(get(member.id)).toMatchObject({locationId:'shinto',commandSpells:1});
});

it('charges exactly one point across a real attack batch and does not offer a second loan in that round',async()=>{
  const {session,s,member,leader,get}=await fixture();
  get(member.id).mana=20;get(leader.id).mana=8;
  s.modeState.actionTurns={version:1,round:s.round.roundNumber,byPlayer:{[member.id]:{movement:'skipped',regularPlay:'pending'}}};
  const r=s.abilityRuntime!;
  const attacks=s.cards.filter(c=>c.ownerPlayerId===member.id&&r.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
  expect(attacks).toHaveLength(2);
  for(const c of attacks){
    c.zone='hand';
    expect(session.dispatchPlayerAction(member.id,{type:'stage_attack_card',cardInstanceId:c.instanceId}).ok).toBe(true);
  }
  const confirm=session.dispatchPlayerAction(member.id,{type:'confirm_staged_attack'});
  expect(confirm.ok,JSON.stringify(confirm.rejection)).toBe(true);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe(payId);
  expect(balance(s,leader.id)).toBe(8);
  expect(session.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:d.id,selectedIds:[leader.id]}).ok).toBe(true);
  expect(balance(s,leader.id)).toBe(7);
  expect(balance(s,member.id)).toBe(20-Number(d.target.cost)+1);
  expect(paid(s)).toHaveLength(1);
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[member.id]?.['amakusa.lastBorrowRound']).toBe(s.round.roundNumber);
  const {quoteAmakusaMana}=await import('../../src/ability/amakusa-mana-payment');
  expect(quoteAmakusaMana(s,member.id)).toBeUndefined();
});

it('pays a real positive phase skill fee, not merely possession of mana',async()=>{
  const {session,s,member,leader,get,addSkill}=await fixture();
  get(member.id).mana=3;get(leader.id).mana=4;
  const id=addSkill(member.id,'servant.hijikata','servant.hijikata.skill.sc-hijikata-1');
  s.cards.find(c=>c.instanceId===id)!.zone='skill';
  s.round.activePhase='advance';
  const abilityId='sc-hijikata-1.outpost-power';
  const open=session.dispatchPlayerAction(member.id,{type:'activate_ability',cardInstanceId:id,abilityId});
  expect(open.ok,JSON.stringify(open.rejection)).toBe(true);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe(payId);expect(d.target.cost).toBe(1);
  expect(balance(s,leader.id)).toBe(4);expect(balance(s,member.id)).toBe(3);
  const used=session.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:d.id,selectedIds:[leader.id]});
  expect(used.ok,JSON.stringify(used.rejection)).toBe(true);
  expect(balance(s,leader.id)).toBe(3);expect(balance(s,member.id)).toBe(3);expect(paid(s)).toHaveLength(1);
});
it('a real paid response uses the same one-point split after the member pays their own attack',async()=>{
  const {session,rt,s,member,leader,get,addSkill}=await fixture(true);
  get(member.id).mana=20;get(leader.id).mana=8;
  const skill=addSkill(member.id,'servant.cu','servant.cu.skill.sc-cu-2');
  s.cards.find(c=>c.instanceId===skill)!.zone='skill';
  s.modeState.actionTurns={version:1,round:s.round.roundNumber,byPlayer:{[member.id]:{movement:'skipped',regularPlay:'pending'}}};
  const basic=s.cards.find(c=>c.ownerPlayerId===member.id&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  basic.zone='hand';
  for(const cardInstanceId of [skill,basic.instanceId]){
    const stage=session.dispatchPlayerAction(member.id,{type:'stage_attack_card',cardInstanceId});
    expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
  }
  expect(session.dispatchPlayerAction(member.id,{type:'confirm_staged_attack'}).ok).toBe(true);
  const attack=s.abilityRuntime!.pendingDecision!;
  expect(session.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:attack.id,selectedIds:['amakusa-pay-own-mana']}).ok).toBe(true);
  const window=s.abilityRuntime!.responseWindows.find(w=>w.controllerId===member.id&&w.choices.some(c=>c.abilityId==='probe.paid-response'))!;
  expect(window).toBeDefined();
  const opened=session.dispatchPlayerAction(member.id,{type:'resolve_response',windowId:window.id,cardInstanceId:skill,abilityId:'probe.paid-response'});
  expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
  const payment=s.abilityRuntime!.pendingDecision!;
  expect(payment.target.id).toBe(payId);
  expect(payment.target.cost).toBe(1);
  const ownBefore=balance(s,member.id);
  const after=rt.restoreMatchSession(session.serializeSession(),auth);
  const used=after.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:payment.id,selectedIds:[leader.id]});
  expect(used.ok,JSON.stringify(used.rejection)).toBe(true);
  expect(balance(after.state,leader.id)).toBe(7);
  expect(balance(after.state,member.id)).toBe(ownBefore);
  expect(paid(after.state)).toHaveLength(1);
});
it('revalidates a saved payment when the leader no longer has the point',async()=>{
  const {session,s,member,leader,get}=await fixture();
  get(member.id).mana=4;get(leader.id).mana=1;
  expect(session.dispatchPlayerAction(member.id,{type:'normal_move',locationId:'shinto'}).ok).toBe(true);
  const d=s.abilityRuntime!.pendingDecision!;
  get(leader.id).mana=0;
  expect(session.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:d.id,selectedIds:[leader.id]}).ok).toBe(false);
  expect(get(member.id)).toMatchObject({locationId:'miyama_town',mana:4});
  expect(paid(s)).toHaveLength(0);
});

it.each(['probe.zero-payment','probe.mana-loss'] as const)('does not fund zero fee or direct loss (%s)',async(abilityId)=>{
  const {session,s,member,leader,addSkill,get}=await fixture(true);
  get(member.id).mana=4;get(leader.id).mana=3;
  const id=addSkill(member.id,'servant.cu','servant.cu.skill.sc-cu-2');
  const result=session.dispatchPlayerAction(member.id,{type:'activate_ability',cardInstanceId:id,abilityId});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(balance(s,member.id)).toBe(abilityId==='probe.mana-loss'?2:4);
  expect(balance(s,leader.id)).toBe(3);expect(paid(s)).toHaveLength(0);
});

it.each(['miyama_town','magic_workshop'] as const)('never funds an actual fee from a same battlefield or a support location (%s)',async(leaderLocation)=>{
  const {session,s,member,leader,get,addSkill}=await fixture();
  get(member.id).mana=3;get(leader.id).mana=4;get(leader.id).locationId=leaderLocation;
  const id=addSkill(member.id,'servant.hijikata','servant.hijikata.skill.sc-hijikata-1');
  s.cards.find(c=>c.instanceId===id)!.zone='skill';
  s.round.activePhase='advance';
  const result=session.dispatchPlayerAction(member.id,{type:'activate_ability',cardInstanceId:id,abilityId:'sc-hijikata-1.outpost-power'});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(balance(s,leader.id)).toBe(4);expect(balance(s,member.id)).toBe(2);expect(paid(s)).toHaveLength(0);
});
it('Astolfo signed final payment is solely the ability user, paying remaining cost partly from Amakusa',async()=>{
  const {session,rt,s,member,leader,get,addSkill}=await fixture();
  const ast='servant.astolfo.skill.sc-astolfo-3';
  for(const p of s.players) { p.mana=0; p.vp=0; }
  get(member.id).mana=1;get(leader.id).mana=2;
  const helper=s.players.find(p=>p.id!==member.id&&p.id!==leader.id)!;
  helper.mana=1;helper.locationId='miyama_town';
  const source=addSkill(member.id,'servant.astolfo',ast);
  const target=addSkill(helper.id,'servant.astolfo',ast);
  s.round.activePhase='battle';
  const use=session.dispatchPlayerAction(member.id,{type:'activate_ability',cardInstanceId:source,abilityId:ast+'.casseur-de-logistille'});
  expect(use.ok,JSON.stringify(use.rejection)).toBe(true);
  const choose=(id:string,option:string)=>{const d=s.abilityRuntime!.pendingDecision!;expect(d.controllerId).toBe(id); const r=session.dispatchPlayerAction(id,{type:'choose_target',decisionId:d.id,selectedIds:[option]});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
  choose(member.id,target);
  for(let i=0;i<2;i++){const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toEqual(['decline','pay_1']);choose(d.controllerId,d.controllerId===helper.id?'pay_1':'decline');}
  const funding=s.abilityRuntime!.pendingDecision!;
  expect(funding?.controllerId).toBe(member.id);
  expect(s.players.map(p=>p.vp)).toEqual([0,0,0,0,0,0,0]);
  expect(balance(s,leader.id)).toBe(2);
  const restored=rt.restoreMatchSession(session.serializeSession(),auth);
  const borrow={type:'choose_target' as const,decisionId:funding.id,selectedIds:[leader.id]};
  expect(restored.dispatchPlayerAction(helper.id,borrow).ok).toBe(false);
  const stale=rt.restoreMatchSession(session.serializeSession(),auth);
  stale.state.players.find(p=>p.id===leader.id)!.mana=0;
  expect(stale.dispatchPlayerAction(member.id,borrow).ok).toBe(false);
  expect(balance(stale.state,member.id)).toBe(1);
  expect(balance(stale.state,helper.id)).toBe(1);
  const ok=restored.dispatchPlayerAction(member.id,borrow);
  expect(ok.ok,JSON.stringify(ok.rejection)).toBe(true);
  const done=restored.state;
  expect(balance(done,member.id)).toBe(0);
  expect(balance(done,leader.id)).toBe(1);
  expect(balance(done,helper.id)).toBe(0);
  expect(done.players.find(p=>p.id===helper.id)!.vp).toBe(1);
  expect(done.players.find(p=>p.id===leader.id)!.vp).toBe(0);
  expect(done.cards.find(c=>c.instanceId===target)!.zone).toBe('skill');
  expect(paid(done)).toHaveLength(1);
  expect(restored.dispatchPlayerAction(member.id,borrow).ok).toBe(false);
  expect(paid(rt.restoreMatchSession(restored.serializeSession(),auth).state)).toHaveLength(1);
});

it.each(['none','borrow','cancel','used'] as const)('Astolfo zero-own-wallet boundary: %s',async(mode)=>{
  const {session,s,member,leader,get,addSkill}=await fixture();
  const ast='servant.astolfo.skill.sc-astolfo-3';
  for(const p of s.players) { p.mana=0;p.vp=0; }
  get(leader.id).mana=mode==='none'?0:1;
  const helpers=s.players.filter(p=>p.id!==member.id&&p.id!==leader.id).slice(0,2);
  for(const helper of helpers){helper.mana=1;helper.locationId='miyama_town';}
  if(mode==='used')s.abilityRuntime!.structuredPlayerFlagsByPlayer![member.id]!['amakusa.lastBorrowRound']=s.round.roundNumber;
  const source=addSkill(member.id,'servant.astolfo',ast);
  const target=addSkill(helpers[0]!.id,'servant.astolfo',ast);
  s.round.activePhase='battle';
  const use=session.dispatchPlayerAction(member.id,{type:'activate_ability',cardInstanceId:source,abilityId:ast+'.casseur-de-logistille'});
  if(mode==='none'){expect(use.ok).toBe(false);return;}
  expect(use.ok,JSON.stringify(use.rejection)).toBe(true);
  function choose(option:string){const d=s.abilityRuntime!.pendingDecision!;const r=session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:[option]});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);}
  choose(target);
  for(let i=0;i<3;i++){const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toEqual(['decline','pay_1']);choose(d.controllerId===leader.id?'decline':'pay_1');}
  if(mode==='used')expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  else {expect(s.abilityRuntime!.pendingDecision!.controllerId).toBe(member.id);expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual([leader.id,'amakusa-cancel-payment']);choose(mode==='borrow'?leader.id:'amakusa-cancel-payment');}
  const paidTogether=mode==='borrow';
  expect(balance(s,member.id)).toBe(0);expect(balance(s,leader.id)).toBe(paidTogether?0:1);
  for(const helper of helpers){expect(balance(s,helper.id)).toBe(paidTogether?0:1);expect(get(helper.id).vp).toBe(paidTogether?1:0);}
  expect(get(leader.id).vp).toBe(0);
  expect(paid(s)).toHaveLength(paidTogether?1:0);
  expect(s.cards.find(c=>c.instanceId===target)!.zone).toBe(paidTogether?'skill':'attack_area');
});
