import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';

const MASTER='master.amakusa', S3=MASTER+'.skill.s3';
const ENTRY_PAY='amakusa-entry-pay', ENTRY_DECLINE='amakusa-entry-decline';
const auth={persistenceSecret:'only-test-amakusa-entry',persistenceScope:'amakusa-entry-test'};
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});

async function fixture(fouRear=false,options=auth,withAmor=false){
  if(fouRear) vi.resetModules();
  const l=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  l.rules.archives=l.rules.archives.filter(x=>x.id!==MASTER);
  l.rules.archives.push(JSON.parse(readFileSync('data/authoring/masters/master.amakusa.playtest.json','utf8')));
  const pack=compileExecutableCardPack(l);
  vi.resetModules();vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...l,rules:pack}}));
  const rt=await import('../../src/match-session');
  const chars=Object.values(pack.characters);
  const mids=fouRear ? [MASTER,'master.fou',...chars.filter(x=>x.kind==='master'&&![MASTER,'master.fou'].includes(x.id)).slice(0,5).map(x=>x.id)] :
    [MASTER,...chars.filter(x=>x.kind==='master'&&x.id!==MASTER).slice(0,6).map(x=>x.id)];
  const sids=chars.filter(x=>x.kind==='servant'&&pack.decks[x.id]?.length===12).slice(0,7).map(x=>x.id);
  if (fouRear && !sids.includes('servant.saber')) sids[0]='servant.saber';
  const create=(ids:string[], servants=sids)=>rt.createMatchSession({...options,seed:72,startingMasterIds:ids,startingServantIds:servants,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  let session=create(mids), pairedMasterIds=mids;
  if (fouRear) for (let i=1; i<7; i++) {
    const leader=session.state.players.find(p=>p.masterCardId===MASTER)!;
    const rear=session.state.players.find(p=>p.seat===leader.seat%7+1);
    if (rear?.masterCardId==='master.fou') break;
    const attempt=[...mids]; [attempt[1],attempt[i]]=[attempt[i]!,attempt[1]!];
    session=create(attempt);pairedMasterIds=attempt;
  }
  if(fouRear) for (let i=0; i<7; i++) {
    if (session.state.players.find(p=>p.masterCardId==='master.fou')?.servantCardId==='servant.saber') break;
    const ids=[...sids]; const index=ids.indexOf('servant.saber'); [ids[index],ids[i]]=[ids[i]!,ids[index]!];
    session=create(pairedMasterIds,ids);
  }
  if(withAmor){
    const candidate=[...sids];
    const existing=candidate.indexOf('servant.amor');
    if(existing<0)candidate[0]='servant.amor';
    for(let i=0;i<7;i++){
      session=create(pairedMasterIds,candidate);
      const leader=session.state.players.find(p=>p.masterCardId===MASTER)!;
      const member=session.state.players.find(p=>p.seat===leader.seat%7+1)!;
      if(leader.servantCardId!=='servant.amor'&&member.servantCardId!=='servant.amor')break;
      candidate.unshift(candidate.pop()!);
    }
  }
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
  leader.locationId='shinto';leader.mana=0;member.locationId='miyama_town';member.mana=10;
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

it('normal movement is atomic, ignores same location, exposes its source, and consumes exactly the last ordinary seal once',async()=>{
  const {session,rt,s,leader,member,get,seals,setSeals,events}=await fixture(true);
  const ability=await import('../../src/ability/permanent-skill-tuning-capability');
  const accounting=await import('../../src/ability/actual-seal-use');
  expect(member.masterCardId).toBe('master.fou');
  expect(s.players).toHaveLength(7);
  const move=(locationId:string)=>session.dispatchPlayerAction(member.id,{type:'normal_move',locationId});
  setSeals(0);
  expect(move('shinto').ok).toBe(false);
  expect(get(member.id)).toMatchObject({locationId:'miyama_town',mana:10,commandSpells:0});
  expect(s.modeState.terrainAssignments?.miyama_town).toContain(member.id);
  setSeals(1);
  expect(move('miyama_town').ok).toBe(false);
  expect(seals()).toBe(1);
  expect(ability.controllerSpentCommandSealThisRound(s,member.id)).toBe(false);
  const offered=move('shinto');expect(offered.ok,JSON.stringify(offered.rejection)).toBe(true);
  expect(get(member.id)).toMatchObject({locationId:'miyama_town',mana:10,commandSpells:1});
  expect(events()).toHaveLength(0);
  const initial=s.abilityRuntime!.pendingDecision!;
  expect(initial).toMatchObject({controllerId:member.id,candidates:[ENTRY_PAY,ENTRY_DECLINE]});
  expect(session.getPlayerView(leader.id).pendingDecision).toBeUndefined();
  expect(session.getPlayerView('spectator:entry').pendingDecision).toBeUndefined();
  const choose=(p:string,id:string,choice:string)=>session.dispatchPlayerAction(p,{type:'choose_target',decisionId:id,selectedIds:[choice]});
  expect(choose(leader.id,initial.id,ENTRY_PAY).ok).toBe(false);
  expect(choose(member.id,initial.id,ENTRY_DECLINE).ok).toBe(true);
  expect(get(member.id)).toMatchObject({locationId:'miyama_town',mana:10,commandSpells:1});
  expect(move('shinto').ok).toBe(true);
  const pending=s.abilityRuntime!.pendingDecision!;
  const pendingRestored=rt.restoreMatchSession(session.serializeSession(),auth);
  expect(pendingRestored.getPlayerView(member.id).pendingDecision?.candidates).toEqual([ENTRY_PAY,ENTRY_DECLINE]);
  expect(pendingRestored.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:pending.id,selectedIds:[ENTRY_PAY]}).ok).toBe(true);
  expect(pendingRestored.state.players.find(p=>p.id===member.id)).toMatchObject({locationId:'shinto',mana:8,commandSpells:0});
  const won=choose(member.id,pending.id,ENTRY_PAY);expect(won.ok,JSON.stringify(won.rejection)).toBe(true);
  expect(choose(member.id,pending.id,ENTRY_PAY).ok).toBe(false);
  expect(get(member.id)).toMatchObject({locationId:'shinto',mana:8,commandSpells:0});
  expect(events()).toHaveLength(1);
  expect(events()[0]).toMatchObject({playerId:member.id,controllerId:leader.id,before:1,after:0,details:{round:String(s.round.roundNumber)}});
  expect(ability.controllerSpentCommandSealThisRound(s,member.id)).toBe(true);
  expect(ability.controllerSpentCommandSealThisRound(s,leader.id)).toBe(false);
  expect(accounting.actualSealUsedThisRound(s,member.id)).toBe(false);
  const source=s.cards.find(c=>c.definitionId===S3&&c.ownerPlayerId===leader.id)!;
  expect(source.visibility.scope).toBe('public');
  expect(s.abilityRuntime!.processedEvents.some(x=>x.includes('empty-seals-entry'))).toBe(true);
  const saved=session.serializeSession();expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
  const restored=rt.restoreMatchSession(saved,auth);
  expect(restored.dispatchPlayerAction(member.id,{type:'normal_move',locationId:'shinto'}).ok).toBe(false);
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_voluntary_entry_seal_paid')).toHaveLength(1);
  expect(ability.controllerSpentCommandSealThisRound(restored.state,member.id)).toBe(true);
  // Old signed receipts without round must never guess the round.
  const legacy=structuredClone(restored.state);
  delete legacy.abilityRuntime!.events.find(e=>e.type==='amakusa_voluntary_entry_seal_paid')!.details;
  expect(ability.controllerSpentCommandSealThisRound(legacy,member.id)).toBe(false);
  const {advanceAbilityPhase, getLegalActions}=await import('../../src/ability/interpreter');
  advanceAbilityPhase(restored.state,'preparation',s.round.roundNumber+1);
  expect(ability.controllerSpentCommandSealThisRound(restored.state,member.id)).toBe(false);
  // A separate two-seal case can then play a real Saber attack and return it before round end;
  // Amakusa entry remains the only actual seal payment feeding the real Beast Mark option.
  const playAuth={...auth,persistenceScope:'amakusa-entry-fou-mark-test'};
  const play=await fixture(true,playAuth);
  play.setSeals(2);
  expect(play.session.dispatchPlayerAction(play.member.id,{type:'normal_move',locationId:'shinto'}).ok).toBe(true);
  const entryForBeast=play.s.abilityRuntime!.pendingDecision!;
  expect(play.session.dispatchPlayerAction(play.member.id,{type:'choose_target',decisionId:entryForBeast.id,selectedIds:[ENTRY_PAY]}).ok).toBe(true);
  const game=play.session, state=game.state;
  const actor=state.players.find(p=>p.id===play.member.id)!;
  expect(actor.servantCardId).toBe('servant.saber');
  actor.mana=20;
  state.round.prioritySeat=actor.seat;
  state.modeState.actionTurns!.byPlayer[actor.id]={movement:'skipped',regularPlay:'pending'};
  const legal=getLegalActions(state,actor.id);
  const attack=legal.find(c=>c.type==='stage_attack_card'&&!c.faceDown&&state.cards.some(card=>card.instanceId===c.cardInstanceId&&state.abilityRuntime!.pack.cards[card.definitionId]?.cardType==='servant_skill'));
  expect(attack?.type).toBe('stage_attack_card');
  if (!attack||attack.type!=='stage_attack_card') throw Error('No legitimate Saber skill attack');
  const returned=attack.cardInstanceId;
  expect(game.dispatchPlayerAction(actor.id,{type:'stage_attack_card',cardInstanceId:returned,
    ...(attack.declaredAttribute?{declaredAttribute:attack.declaredAttribute}:{})}).ok).toBe(true);
  const second=getLegalActions(game.state,actor.id).find(c=>c.type==='stage_attack_card'&&c.cardInstanceId!==returned&&!c.faceDown&&game.state.cards.some(card=>card.instanceId===c.cardInstanceId&&game.state.abilityRuntime!.pack.cards[card.definitionId]?.cardType==='basic_attack'));
  if (!second||second.type!=='stage_attack_card') throw Error('No legitimate accompanying basic attack');
  expect(game.dispatchPlayerAction(actor.id,{type:'stage_attack_card',cardInstanceId:second.cardInstanceId,
    ...(second.declaredAttribute?{declaredAttribute:second.declaredAttribute}:{})}).ok).toBe(true);
  const ready=game.dispatchPlayerAction(actor.id,{type:'confirm_staged_attack'});
  expect(ready.ok,JSON.stringify(ready.rejection)).toBe(true);
  expect(game.state.cards.find(c=>c.instanceId===returned)?.zone).toBe('attack_area');
  (game as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
  advanceAbilityPhase(game.state,'round_end',game.state.round.roundNumber);
  const mark=game.state.abilityRuntime!.pendingDecision!;
  expect(mark).toMatchObject({controllerId:actor.id,candidates:[returned],context:{abilityId:'fou.mark-of-beast'}});
  const final=play.rt.restoreMatchSession(game.serializeSession(),playAuth);
  expect(final.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:mark.id,selectedIds:[returned!]}).ok).toBe(true);
  expect(ability.fouTuningCount(final.state,returned!)).toBe(1);
});

it('sets deployment legality and price only after a valid own deployment',async()=>{
  const {session,rt,s,member,get,setSeals,seals,events}=await fixture();
  s.round.activePhase='advance';delete get(member.id).locationId;
  const deploy=(bid:number)=>session.dispatchPlayerAction(member.id,{type:'deploy_player',locationId:'shinto',terrainBid:bid});
  setSeals(0);
  expect(deploy(0).ok).toBe(false);expect(get(member.id).locationId).toBeUndefined();expect(events()).toHaveLength(0);
  setSeals(2);
  expect(deploy(999).ok).toBe(false);expect(seals()).toBe(2);expect(get(member.id).locationId).toBeUndefined();
  const offered=deploy(0);expect(offered.ok,JSON.stringify(offered.rejection)).toBe(true);
  expect(get(member.id).locationId).toBeUndefined();expect(seals()).toBe(2);expect(events()).toHaveLength(0);
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending).toMatchObject({controllerId:member.id,candidates:[ENTRY_PAY,ENTRY_DECLINE]});
  const input={type:'choose_target' as const,decisionId:pending.id,selectedIds:[ENTRY_PAY]};
  const restored=rt.restoreMatchSession(session.serializeSession(),auth);
  expect(restored.getPlayerView(member.id).pendingDecision?.candidates).toEqual([ENTRY_PAY,ENTRY_DECLINE]);
  expect(restored.dispatchPlayerAction(member.id,input).ok).toBe(true);
  expect(restored.state.players.find(p=>p.id===member.id)).toMatchObject({locationId:'shinto',commandSpells:1});
  expect(restored.dispatchPlayerAction(member.id,input).ok).toBe(false);
  const ok=session.dispatchPlayerAction(member.id,input);
  expect(ok.ok,JSON.stringify(ok.rejection)).toBe(true);
  expect(seals()).toBe(1);expect(get(member.id).locationId).toBe('shinto');expect(events()).toHaveLength(1);
});

it('the actual climax situation bypasses entry cost even with zero seals',async()=>{
  const {session,s,member,get,setSeals,events}=await fixture();
  s.modeState.currentSituationIsClimax=true;setSeals(0);
  const result=session.dispatchPlayerAction(member.id,{type:'normal_move',locationId:'shinto'});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(get(member.id)).toMatchObject({locationId:'shinto',commandSpells:0});expect(events()).toHaveLength(0);
});

it.each([false,true])('previews and settles an actual skill movement at the correct chooser boundary (forced=%s)',async(forced)=>{
  const {session,s,leader,member,get,setSeals,seals,events,addSkill}=await fixture();
  const actor=forced?leader:member;
  const id=forced?addSkill(actor.id,'servant.jaguarman','servant.jaguarman.skill.sc-jaguarman-3'):
    addSkill(actor.id,'servant.cu','servant.cu.skill.sc-cu-2');
  const abilityId=forced?'sc-jaguarman-3.pull':'sc-cu-2.battle-continuation';
  s.round.prioritySeat=actor.seat;
  setSeals(forced?0:2);
  const opened=session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:id,abilityId});
  expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
  expect(events()).toHaveLength(0);
  const d=s.abilityRuntime!.pendingDecision!;
  const target=forced?member.id:'shinto';
  expect(d.candidates).toContain(target);
  if(!forced){
    setSeals(0);
    expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:d.id,selectedIds:[target]}).ok).toBe(false);
    expect(get(member.id).locationId).toBe('miyama_town');
    expect(s.modeState.terrainAssignments?.miyama_town).toContain(member.id);
    expect(events()).toHaveLength(0);
    setSeals(2);
  }
  const choice=session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:d.id,selectedIds:[target]});
  expect(choice.ok,JSON.stringify(choice.rejection)).toBe(true);
  expect(get(member.id).locationId).toBe('miyama_town');
  expect(events()).toHaveLength(0);
  if (forced) {
    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
    return;
  }
  const consent=s.abilityRuntime!.pendingDecision!;
  expect(consent).toMatchObject({controllerId:member.id,candidates:[ENTRY_PAY,ENTRY_DECLINE]});
  const answer=session.dispatchPlayerAction(member.id,{type:'choose_target',decisionId:consent.id,selectedIds:[ENTRY_PAY]});
  expect(answer.ok,JSON.stringify(answer.rejection)).toBe(true);
  expect(get(member.id).locationId).toBe('shinto');
  expect(seals()).toBe(1);
  expect(events()).toHaveLength(1);
  expect(events()[0]?.details?.round).toBe(String(s.round.roundNumber));
});

it.each([ENTRY_DECLINE,ENTRY_PAY])('only the pulled vassal can %s in a signed real Jaguarman pull',async(choice)=>{
  const {session,rt,s,leader,member,get,setSeals,seals,events,addSkill}=await fixture();
  s.round.prioritySeat=leader.seat;
  setSeals(2);
  const id=addSkill(leader.id,'servant.jaguarman','servant.jaguarman.skill.sc-jaguarman-3');
  const abilityId='sc-jaguarman-3.pull';
  expect(session.dispatchPlayerAction(leader.id,{type:'activate_ability',cardInstanceId:id,abilityId}).ok).toBe(true);
  const original=s.abilityRuntime!.pendingDecision!;
  expect(session.dispatchPlayerAction(leader.id,{type:'choose_target',decisionId:original.id,selectedIds:[member.id]}).ok).toBe(true);
  const offer=s.abilityRuntime!.pendingDecision!;
  expect(offer).toMatchObject({controllerId:member.id,candidates:[ENTRY_PAY,ENTRY_DECLINE]});
  expect(get(member.id).locationId).toBe('miyama_town');expect(seals()).toBe(2);expect(events()).toHaveLength(0);
  const window=session.getClientProjection(member.id).interactionWindows.find(w=>w.id===offer.id);
  expect(window?.candidates).toEqual([
    {id:ENTRY_PAY,kind:'option',label:'支付 1 枚普通令咒进入'},
    {id:ENTRY_DECLINE,kind:'option',label:'不进入，留在原地'},
  ]);
  for(const unauthorized of [leader.id,'spectator:pull']) {
    const raw=JSON.stringify(session.getClientProjection(unauthorized));
    expect(raw).not.toContain(offer.id);
    expect(raw).not.toContain(ENTRY_PAY);
  }
  const restored=rt.restoreMatchSession(session.serializeSession(),auth);
  const input={type:'choose_target' as const,decisionId:offer.id,selectedIds:[choice]};
  expect(restored.dispatchPlayerAction(leader.id,input).ok).toBe(false);
  const result=restored.dispatchPlayerAction(member.id,input);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(restored.state.players.find(p=>p.id===member.id)).toMatchObject({
    commandSpells:choice===ENTRY_PAY?1:2,locationId:choice===ENTRY_PAY?'shinto':'miyama_town'});
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_voluntary_entry_seal_paid')).toHaveLength(choice===ENTRY_PAY?1:0);
  for(const viewer of [member.id,leader.id,'spectator:pull']) {
    const facts=restored.getClientProjection(viewer).logs.flatMap(log=>(
      log.payload?.tableJournal ?? []) as Array<Record<string,unknown>>).filter(fact=>fact.kind==='move'&&fact.actor===member.id);
    expect(facts).toEqual(choice===ENTRY_PAY?[{kind:'move',actor:member.id,locations:['shinto']}]:[]);
  }
  expect(restored.dispatchPlayerAction(member.id,input).ok).toBe(false);
});

it.each(['standard','arrow pay','arrow decline','arrow no seals','arrow climax'] as const)('asks the Amakusa vassal before an Angel Heart move (%s)',async(mode)=>{
 const arrow=mode!=='standard';
 const {session,rt,s,leader,member,get,setSeals,events}=await fixture(false,auth,arrow);
 const {rulerSealMovementLocked}=await import('../../src/core/rule-overrides');
 const {advanceAbilityPhase}=await import('../../src/ability/interpreter');
 const {listEventRuleCandidates,moveEventRuleCandidates}=await import('../../src/ability/event-rule');
 const {ANGEL_HEART,ANGEL_GRANT}=await import('../../src/ability/event-reward-routing');
 const runtime=()=>s.abilityRuntime!;
 const issuer=s.players.find(p=>p.id!==leader.id&&p.id!==member.id&&(!arrow||p.servantCardId==='servant.amor'))!;
 issuer.locationId='miyama_town';
 const attack=s.cards.find(c=>c.ownerPlayerId===issuer.id&&runtime().pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 attack.zone='attack_area'; attack.visibility={scope:'public'};
 runtime().cardState[attack.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,playedAtSequence:89,boardLocationId:'miyama_town',permanentPowerBonus:15};
 s.eventDeck.unshift(ANGEL_HEART);
 const source=listEventRuleCandidates(s,runtime().pack,['event_deck']).find(c=>c.eventCardId===ANGEL_HEART)!;
 moveEventRuleCandidates(s,runtime().pack,[source.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'});
 advanceAbilityPhase(s,'battle');
 for(let i=0;i<22&&runtime().responseWindows[0]?.opens!==ANGEL_GRANT;i++){
   const d=runtime().pendingDecision,w=runtime().responseWindows[0];
   const result=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
     w?session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):
     session.passPriority(session.projectToClientState(issuer.id).priorityPlayerId);
   expect(result.rejection).toBeUndefined();
 }
 const w=runtime().responseWindows[0]!;
 expect(w?.opens).toBe(ANGEL_GRANT);
 expect(session.dispatchPlayerAction(issuer.id,{type:'resolve_response',windowId:w.id,cardInstanceId:member.id,abilityId:ANGEL_GRANT}).rejection).toBeUndefined();
 if(s.round.activePhase==='battle')expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 advanceAbilityPhase(s,'action',s.round.roundNumber+1);
 get(leader.id).locationId='shinto';get(member.id).locationId='miyama_town';
 get(issuer.id).mana=5;setSeals(mode==='arrow no seals'||mode==='arrow climax'?0:1);
 if(arrow)get(issuer.id).locationId='shinto';
 if(mode==='arrow climax')Object.assign(s.modeState!,{currentSituationIsClimax:true});
 s.round.prioritySeat=issuer.seat;
 const b=runtime().rulerSealBindings.find(b=>b.abilityId===ANGEL_GRANT)!;
 expect(session.dispatchPlayerAction(issuer.id,{type:'use_ruler_seal_binding',bindingId:b.id}).rejection).toBeUndefined();

 const choose=(actor:string,...opts:string[])=>session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:runtime().pendingDecision!.id,selectedIds:opts});
 expect(choose(issuer.id,...(arrow?['move','lock_movement']:['move'])).rejection).toBeUndefined();
 if(!arrow)expect(choose(issuer.id,'shinto').rejection).toBeUndefined();
 if(mode!=='arrow no seals'&&mode!=='arrow climax'){
   expect(get(member.id).locationId).toBe('miyama_town');
   expect(runtime().pendingDecision).toMatchObject({controllerId:member.id,candidates:[ENTRY_PAY,ENTRY_DECLINE]});
   expect(session.getPlayerView(issuer.id).pendingDecision).toBeUndefined();
   expect(choose(issuer.id,ENTRY_PAY).ok).toBe(false);
   expect(events()).toHaveLength(0);
   const loaded=rt.restoreMatchSession(session.serializeSession(),auth);
   const decision=loaded.state.abilityRuntime!.pendingDecision!;
   const reply={type:'choose_target' as const,decisionId:decision.id,selectedIds:[mode==='arrow decline'?ENTRY_DECLINE:ENTRY_PAY]};
   expect(loaded.dispatchPlayerAction(member.id,reply).rejection).toBeUndefined();
   expect(loaded.dispatchPlayerAction(member.id,reply).ok).toBe(false);
   const paid=mode!=='arrow decline';
   expect(loaded.state.players.find(p=>p.id===member.id)).toMatchObject({locationId:paid?'shinto':'miyama_town',commandSpells:paid?0:1});
   expect(loaded.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_voluntary_entry_seal_paid')).toHaveLength(paid?1:0);
   expect(loaded.state.abilityRuntime!.rulerSealBindings.find(x=>x.id===b.id)?.spent).toBe(true);
   expect(rulerSealMovementLocked(loaded.state,member.id)).toBe(arrow);
 }else{
   expect(runtime().pendingDecision).toBeUndefined();
   expect(get(member.id)).toMatchObject({locationId:mode==='arrow climax'?'shinto':'miyama_town',commandSpells:0});
   expect(events()).toHaveLength(0);
   expect(rulerSealMovementLocked(s,member.id)).toBe(true);
   expect(runtime().rulerSealBindings.find(x=>x.id===b.id)?.spent).toBe(true);
 }
});
it('counts the two linked map positions as one battlefield for Amakusa entry', async()=>{
 const {s,leader,member}=await fixture();
 const {quoteAmakusaVoluntaryEntry}=await import('../../src/ability/amakusa-voluntary-entry');
 const moon={...s.map.locations.find(l=>l.id==='shinto')!,id:'moon_holy_grail' as const};
 s.map={...s.map,locations:[...s.map.locations.filter(l=>l.id!==moon.id),moon]};
 s.locationConfig={...s.locationConfig, ...(s.locationConfig?.enabledLocationIds ? {enabledLocationIds:[...s.locationConfig.enabledLocationIds,moon.id]} : {})};
 Object.assign(s.modeState!,{moonMerge:{round:s.round.roundNumber,other:'shinto',source:'test-linked-field'}});
 leader.locationId='shinto'; member.locationId='miyama_town';
 expect(quoteAmakusaVoluntaryEntry(s,member.id,'moon_holy_grail',member.id)?.leaderId).toBe(leader.id);
 member.locationId='moon_holy_grail';
 expect(quoteAmakusaVoluntaryEntry(s,member.id,'shinto',member.id)).toBeUndefined();
});
