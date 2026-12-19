import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';

const MASTER='master.amakusa', S3=MASTER+'.skill.s3';
const ENTRY_PAY='amakusa-entry-pay', ENTRY_DECLINE='amakusa-entry-decline';
const auth={persistenceSecret:'only-test-amakusa-entry',persistenceScope:'amakusa-entry-test'};
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});

async function fixture(fouRear=false,options=auth){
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
