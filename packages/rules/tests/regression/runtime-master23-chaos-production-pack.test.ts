import { addPhaseSeal } from './phase-gate-fixture';
import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, completePlayerActionTurn, executeAbility } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { grantMana, spendMana } from '../../src/core/rule-overrides';

const master='master.chaos';
const auth={persistenceSecret:'master-chaos-admission',persistenceScope:'master-chaos-admission'};
const masters=[master,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const servants=Object.entries(pack.rules.decks).filter(([,deck])=>deck.length===12).slice(0,7).map(([id])=>id);

it('opens the default seven-seat pool and replaces Scramble only with a genuine Beast Emperor',()=>{
 let m=new MatchSession({...auth,seed:220,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
 for(let n=0;n<30;n++){
  const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(!d&&!w)break;
  const res=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
   m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id});
  expect(res.ok).toBe(true);
 }
 expect(pack.masters.map(m=>m.id)).toContain(master);
 const p=m.state.players.find(q=>q.masterCardId===master)!,id=p.id;
 const own=(definitionId:string)=>m.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===definitionId);
 expect(own(master+'.command-spell')).toBeUndefined();
 expect(m.state.cards.filter(c=>c.ownerPlayerId===id&&['definition_side_deck','definition_side_hand'].includes(c.zone))).toHaveLength(15);
 for(let n=2;n<=16;n++){
  const key=master+'.skill.s'+n as keyof typeof pack.rules.cards;
  expect(pack.rules.cards[key]).toMatchObject({playKind:'attack',destinationZone:'attack_area'});
 }
 for(let n=0;n<3;n++){
  spendMana(m.state,id,m.state.players.find(q=>q.id===id)!.mana);
  grantMana(m.state,id,12,{source:'generic'});
 }
 advanceAbilityPhase(m.state,'action',m.state.round.roundNumber);m.state.round.prioritySeat=p.seat;
 const moonback='event.moon_holy_grail.moonback_return';
 const actor=()=>m.state.players.find(q=>q.id===id)!;
 actor().locationId='shinto';
 if(!m.state.eventDeck.includes(moonback))m.state.eventDeck.unshift(moonback);
 const rulePack=m.state.abilityRuntime!.pack;
 const event=listEventRuleCandidates(m.state,rulePack,['event_deck']).find(x=>x.eventCardId===moonback)!;
 moveEventRuleCandidates(m.state,rulePack,[event.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const pairs=()=>m.getPlayerView(id).legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId.startsWith('command-spell.moonback-pair:'));
 const scramble=own(master+'.skill.s17')!;
 expect(m.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:scramble.instanceId,abilityId:'chaos.s17.scramble'}).ok).toBe(true);
 const contest=m.state.abilityRuntime!.pendingDecision!;
 expect(m.dispatchPlayerAction(id,{type:'choose_target',decisionId:contest.id,selectedIds:['mana']}).ok).toBe(true);
 advanceAbilityPhase(m.state,'advance',m.state.round.roundNumber);m.state.round.prioritySeat=p.seat;
 const beast=own(master+'.skill.s11')!.instanceId;
 expect(m.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:own(master+'.skill.s1')!.instanceId,abilityId:'chaos.s1.play-beast'}).ok).toBe(true);
 let d=m.state.abilityRuntime!.pendingDecision!;
 expect(m.dispatchPlayerAction(id,{type:'choose_target',decisionId:d.id,selectedIds:[beast]}).ok).toBe(true);
 m=restoreMatchSession(m.serializeSession(),auth);d=m.state.abilityRuntime!.pendingDecision!;
 expect(m.dispatchPlayerAction(id,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,1)}).ok).toBe(true);
 expect(own(master+'.skill.s17')!.zone).toBe('removed_from_game');
 const seal=own(master+'.command-spell')!;expect(seal.generatedBy).toBe(beast);
 expect(m.state.players.find(q=>q.id===id)!.commandSpells).toBe(2);
 advanceAbilityPhase(m.state,'action',m.state.round.roundNumber);m.state.round.prioritySeat=p.seat;
 spendMana(m.state,id,m.state.players.find(q=>q.id===id)!.mana);
 const use={type:'activate_ability' as const, cardInstanceId:seal.instanceId, abilityId:'command-spell.moonback-pair:command-spell.gain-mana+command-spell.power-victory'};
 expect(pairs()).toContainEqual(use);
 const paid=m.dispatchPlayerAction(id,use);
 expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
 expect(pairs()).toEqual([]);
 expect(m.state.abilityRuntime!.ongoingEffects.some(x=>x.controllerId===id&&x.abilityId==='command-spell.power-victory')).toBe(true);
 m=restoreMatchSession(m.serializeSession(),auth);
 expect(m.state.players.find(q=>q.id===id)!.mana).toBe(4);
 expect(own(master+'.skill.s11')?.zone).toBe('attack_area');
 expect(m.state.players.find(q=>q.id===id)!.commandSpells).toBe(1);
 const savedWhileUsed=m.serializeSession();
 const other=m.state.players.find(q=>q.id!==id)!;
 m.state.round.prioritySeat=other.seat;
 expect(completePlayerActionTurn(m.state,other.id).ok).toBe(true);
 expect(own(master+'.skill.s11')?.zone).toBe('attack_area');
 m.state.round.prioritySeat=p.seat;
 expect(completePlayerActionTurn(m.state,id).ok).toBe(true);
 expect(own(master+'.skill.s11')?.zone).toBe('definition_side_discard');
 expect(m.getClientProjection(id).view.contestSeals).toEqual({remaining:1,max:3});
 expect(own(master+'.command-spell')?.zone).toBe('removed_from_game');
 expect(m.dispatchPlayerAction(id,use).ok).toBe(false);
 // Replay the same accepted first use, then actually spend the other seal before ending our turn.
 m=restoreMatchSession(savedWhileUsed,auth);
 const second=m.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:seal.instanceId,abilityId:'command-spell.gain-mana'});
 expect(second.ok,JSON.stringify(second.rejection)).toBe(true);
 expect(actor().commandSpells).toBe(0);
 expect(actor().mana).toBe(8);
 expect(own(master+'.skill.s11')?.zone).toBe('attack_area');
 expect(completePlayerActionTurn(m.state,id).ok).toBe(true);
 expect(own(master+'.skill.s11')?.zone).toBe('definition_side_discard');
 expect(m.getClientProjection(id).view.contestSeals).toEqual({remaining:0,max:3});
});

function clearOpening(m:MatchSession){
 for(let n=0;n<30;n++){
  const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(!d&&!w)return;
  const res=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
   m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(res.ok).toBe(true);
 }
 throw new Error('Unresolved opening interaction');
}

it('publishes native Workshop deployment draws once and never exposes the Beast identity to opponents',()=>{
 const m=new MatchSession({...auth,seed:220,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
 clearOpening(m);
 const p=m.state.players.find(q=>q.masterCardId===master)!;
 const opponent=m.state.players.find(q=>q.id!==p.id)!.id;
 spendMana(m.state,p.id,p.mana);
 advanceAbilityPhase(m.state,'advance',m.state.round.roundNumber);
 m.state.round.prioritySeat=p.seat;
 const before=m.getClientProjection(p.id).latestVisualEventSeq ?? 0;
 const result=m.dispatchPlayerAction(p.id,{type:'deploy_player',locationId:'magic_workshop'});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(result.events.some(e=>e.type==='visual_side_deck_draw_committed')).toBe(false);
 const recent=(id:string)=>m.getClientProjection(id).recentVisualEvents!.filter(e=>e.seq>before);
 const own=recent(p.id).filter(e=>e.kind==='card_zone_transition' && e.fromZone==='special_deck');
 expect(own).toHaveLength(1);
 expect(m.state.cards.find(c=>c.instanceId===own[0]!.cardInstanceId)?.zone).toBe('definition_side_hand');
 expect(recent(opponent).filter(e=>e.kind==='cards_drawn')).toEqual([expect.objectContaining({actorPlayerId:p.id,count:1})]);
 expect(recent(opponent).some(e=>e.cardInstanceId===own[0]!.cardInstanceId || e.fromZone==='special_deck')).toBe(false);
 expect(m.getClientProjection(p.id).latestVisualEventSeq).toBe(m.getClientProjection(opponent).latestVisualEventSeq);
 const restored=restoreMatchSession(m.serializeSession(),auth);
 expect(restored.getClientProjection(p.id).recentVisualEvents?.some(e=>e.cardInstanceId===own[0]!.cardInstanceId)).toBe(false);
});

function enterBeastBattle(index:6|7,wrongOutcome=false,faceDown=false){
 let m=new MatchSession({...auth,seed:220,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
 clearOpening(m);
 const id=m.state.players.find(q=>q.masterCardId===master)!.id;
 const pid=(i:string)=>m.state.players.find(q=>q.id===i)!;
 const original=(i:number)=>m.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===master+'.skill.s'+i)!;
 for(let n=0;n<3;n++){
  spendMana(m.state,id,pid(id).mana);
  grantMana(m.state,id,12,{source:'generic'});
 }
 advanceAbilityPhase(m.state,'advance',m.state.round.roundNumber);m.state.round.prioritySeat=pid(id).seat;
 const source=original(index).instanceId;
 expect(original(index).zone).toBe('definition_side_hand');
 expect(m.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:original(1).instanceId,abilityId:'chaos.s1.play-beast'}).ok).toBe(true);
 const choose=(picks:string[])=>m.dispatchPlayerAction(id,{type:'choose_target',decisionId:m.state.abilityRuntime!.pendingDecision!.id,selectedIds:picks});
 expect(choose([source]).ok).toBe(true);
 if(index===7)expect(choose(m.state.abilityRuntime!.pendingDecision!.candidates.slice(0,2)).ok).toBe(true);
 expect(original(index).zone).toBe('attack_area');
 // The deterministic setup above draws the finite reserve to guarantee the
 // exact subject is in hand. Seed two legal, still-private draw cards for S6.
 if(index===6){
  const seeded=m.state.cards.filter(c=>c.ownerPlayerId===id&&c.zone==='definition_side_hand').slice(0,2);
  expect(seeded).toHaveLength(2);
  seeded.forEach(c=>{c.zone='definition_side_deck';});
 }
 const foes=m.state.players.filter(q=>q.id!==id).slice(0,2).map(p=>p.id);
 for(const p of m.state.players){p.locationId=[id,...foes].includes(p.id)?'miyama_town':'magic_workshop';p.vp=5;}
 m.state.eventPlacements=[];m.state.currentSituationModifiers=[];
 Object.assign(m.state.modeState as object,{terrainAssignments:{}});
 if(faceDown){
  m.state.abilityRuntime!.cardState[source]!.faceDown=true;
  original(index).visibility={scope:'owner_only',ownerPlayerId:id};
 }
 if((index===6)!==wrongOutcome){
  const enemy=foes[0]!;
  const stronger=Object.values(pack.rules.cards).find(c=>c.cardType==='basic_attack'&&c.cardFace.basePower===5)!;
  m.state.cards.push({instanceId:'beast-result-fixture-stronger',definitionId:stronger.id,ownerPlayerId:enemy,controllerPlayerId:enemy,zone:'attack_area',visibility:{scope:'public'}});
  m.state.abilityRuntime!.cardState['beast-result-fixture-stronger']={active:true,faceDown:false,playedRound:m.state.round.roundNumber};
 }
 advanceAbilityPhase(m.state,'battle',m.state.round.roundNumber);
 m.state.round.prioritySeat=7;
 expect(m.passPriority('p7').ok).toBe(true);
 return {m,id,foes,source};
}

it.each([[6,false],[6,true],[7,false],[7,true]] as const)('Beast S%s keeps results untouched until private acceptance=%s', (index,accept)=>{
 const {m,id,foes,source}=enterBeastBattle(index);
 const snapshot=Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots!).find(r=>r.battleParticipantIds.includes(id))!;
 expect(snapshot).toBeDefined();
 expect(index===6?snapshot.loserIds:snapshot.winners).toContain(id);
 const abilityId=index===6?'chaos.s6.giant':'chaos.s7.sacrifice';
 const w=m.state.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.abilityId===abilityId))!;
 expect(w.controllerId).toBe(id);
 const signed=restoreMatchSession(m.serializeSession(),auth);
 expect(signed.getClientProjection(id).view.responseWindow?.id).toBe(w.id);
 expect(signed.getClientProjection(foes[0]!).view.responseWindow).toBeUndefined();
 const command={type:'resolve_response' as const,windowId:w.id,cardInstanceId:source,abilityId};
 const decline={type:'decline_this_window' as const,windowId:w.id};
 const count=()=>signed.state.cards.filter(c=>c.ownerPlayerId===id&&c.zone==='definition_side_hand').length;
 const points=()=>new Map(signed.state.players.map(p=>[p.id,p.vp]));
 const beforeCount=count(),beforePoints=points(),beforeRandom=signed.state.abilityRuntime!.randomState;
 const ctx={controllerId:id,sourceCardId:source,abilityId,event:w.event,variables:{},selections:{}};
 expect(()=>executeAbility(signed.state,ctx)).toThrow();
 expect(signed.dispatchPlayerAction(foes[0]!,command).ok).toBe(false);
 expect(signed.dispatchPlayerAction(foes[0]!,decline).ok).toBe(false);
 expect(signed.dispatchPlayerAction(id,{...command,windowId:w.id+'-forged'}).ok).toBe(false);
 expect(points()).toEqual(beforePoints);expect(count()).toBe(beforeCount);
 const beforeVisual=signed.getClientProjection(id).latestVisualEventSeq ?? 0;
 expect(signed.dispatchPlayerAction(id,accept?command:decline).ok).toBe(true);
 const transitions=(viewer:string)=>signed.getClientProjection(viewer).recentVisualEvents?.filter(e=>e.seq>beforeVisual && e.kind==='card_zone_transition') ?? [];
 const sideDraws=transitions(id).filter(e=>e.fromZone==='special_deck');
 expect(sideDraws).toHaveLength(accept&&index===6?2:0);
 expect(sideDraws.every(e=>e.toZone==='special_hand' && signed.state.cards.some(c=>c.instanceId===e.cardInstanceId && c.zone==='definition_side_hand'))).toBe(true);
 expect(transitions(foes[0]!)).toHaveLength(0);
 expect(signed.dispatchPlayerAction(id,command).ok).toBe(false);
 expect(count()).toBe(beforeCount+(accept&&index===6?2:0));
 if(!accept)expect(signed.state.abilityRuntime!.randomState).toBe(beforeRandom);
 for(const [playerId,vp] of points()){
  const delta=accept&&index===7?(playerId===id?2:snapshot.loserIds.includes(playerId)?-2:0):0;
  expect(vp).toBe(Math.max(0,beforePoints.get(playerId)!+delta));
 }
 expect(restoreMatchSession(signed.serializeSession(),auth).state.players.map(p=>p.vp)).toEqual(signed.state.players.map(p=>p.vp));
});

it.each([[6,true,false],[7,true,false],[6,false,true],[7,false,true]] as const)('Beast S%s opens no response for wrong result=%s, hidden source=%s',(index,wrong,hidden)=>{
 const {m}=enterBeastBattle(index,wrong,hidden);
 const id=index===6?'chaos.s6.giant':'chaos.s7.sacrifice';
 expect(m.state.abilityRuntime!.responseWindows.some(w=>w.choices.some(c=>c.abilityId===id))).toBe(false);
});

it.each([[5,1],[11,1],[12,1],[5,0]] as const)(
 'Devour reports only applied mana from %i after selecting %i private Beasts', (before,count)=>{
  const session=new MatchSession({...auth,seed:220,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
  clearOpening(session);
  const owner=()=>session.state.players.find(q=>q.masterCardId===master)!;
  const id=owner().id,foe=session.state.players.find(p=>p.id!==id)!.id;
  const own=(index:number)=>session.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===master+'.skill.s'+index)!;
  for(let i=0;i<3;i++){spendMana(session.state,id,owner().mana);grantMana(session.state,id,12,{source:'generic'});}
  advanceAbilityPhase(session.state,'advance',session.state.round.roundNumber);
  session.state.round.prioritySeat=owner().seat;
  expect(own(3).zone).toBe('definition_side_hand');
  expect(session.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:own(1).instanceId,abilityId:'chaos.s1.play-beast'}).ok).toBe(true);
  const first=session.state.abilityRuntime!.pendingDecision!;
  const source=own(3).instanceId;
  expect(session.dispatchPlayerAction(id,{type:'choose_target',decisionId:first.id,selectedIds:[source]}).ok).toBe(true);
  expect(own(3)).toMatchObject({zone:'attack_area',visibility:{scope:'public'}});
  advanceAbilityPhase(session.state,'action',session.state.round.roundNumber);
  session.state.round.prioritySeat=owner().seat;
  owner().mana=before;
  const abilityId='chaos.s3.devour';
  expect(session.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:source,abilityId}).ok).toBe(true);
  const pending=session.state.abilityRuntime!.pendingDecision!;
  expect(pending.target.id).toBe('chaos-beast-devour');
  const selected=pending.candidates.slice(0,count);
  expect(selected).toHaveLength(count);
  const restored=restoreMatchSession(session.serializeSession(),auth);
  const choose={type:'choose_target' as const,decisionId:pending.id,selectedIds:selected};
  if (before===5 && count===1) {
    const blocked=restoreMatchSession(session.serializeSession(),auth);
    addPhaseSeal(blocked.state,id);
    const snapshot=structuredClone(blocked.state);
    expect(blocked.dispatchPlayerAction(id,choose).ok).toBe(false);
    expect(blocked.state).toEqual(snapshot);
    expect(blocked.dispatchPlayerAction(id,{...choose,selectedIds:[]}).ok).toBe(true);
    expect(blocked.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(blocked.state.cards).toEqual(snapshot.cards);
  }
  expect(restored.dispatchPlayerAction(foe,choose).ok).toBe(false);
  expect(restored.dispatchPlayerAction(id,choose).ok).toBe(true);
  const after=Math.min(12,before+2*count),delta=after-before;
  expect(restored.state.players.find(q=>q.id===id)!.mana).toBe(after);
  const read=()=>restored.state.abilityRuntime!.events.filter(e=>e.type==='mana_adjusted'&&e.sourceCardId===source&&e.abilityId===abilityId);
  const expected=delta?[expect.objectContaining({controllerId:id,playerId:id,resource:'mana',before,after,delta,requestedDelta:2*count})]:[];
  expect(read()).toEqual(expected);
  for(const viewer of [foe,'spectator:devour-stage2c']){
    const logs=restored.projectToClientState(viewer).logs;
    const choice=logs.findLast(row=>row.type==='dispatch_ok'&&(row.payload?.command as {type?:string}|undefined)?.type==='choose_target');
    expect(choice?.payload?.command).toEqual({type:'choose_target',privateSelection:'redacted'});
    const journal=Array.isArray(choice?.payload?.tableJournal)?choice.payload.tableJournal:[];
    expect(journal.flatMap(row=>Array.isArray(row.deltas)?row.deltas:[])).toEqual(delta?[{player:id,resource:'mana',amount:delta}]:[]);
    for(const card of selected)expect(JSON.stringify(choice)).not.toContain(card);
  }
  expect(restored.dispatchPlayerAction(id,choose).ok).toBe(false);
  expect(read()).toEqual(expected);
});

it.each(['play','pay'] as const)('projects the same legal beast %s choices to its owner, including after save', (step) => {
  const session = new MatchSession({ ...auth, seed: 220, startingMasterIds: masters, startingServantIds: servants, humanPlayerIds: seats });
  for (let n = 0; n < 30; n++) {
    const { pendingDecision: d, responseWindows: [w] } = session.state.abilityRuntime!;
    if (!d && !w) break;
    const result = d
      ? session.dispatchPlayerAction(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) })
      : session.dispatchPlayerAction(w!.controllerId, { type: 'decline_this_window', windowId: w!.id });
    expect(result.ok).toBe(true);
  }
  const player = session.state.players.find(p => p.masterCardId === master)!;
  const owner = player.id;
  const owned = (n: number) => session.state.cards.find(c => c.definitionId === master + '.skill.s' + n && c.ownerPlayerId === owner)!;
  for (let n = 0; n < 3; n++) {
    spendMana(session.state, owner, session.state.players.find(p => p.id === owner)!.mana);
    grantMana(session.state, owner, 12, { source: 'generic' });
  }
  advanceAbilityPhase(session.state, 'advance', session.state.round.roundNumber);
  session.state.round.prioritySeat = player.seat;
  const beast = owned(11).instanceId;
  expect(session.dispatchPlayerAction(owner, { type: 'activate_ability', cardInstanceId: owned(1).instanceId, abilityId: 'chaos.s1.play-beast' }).ok).toBe(true);
  if (step === 'pay') {
    const pick = session.state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(owner, { type: 'choose_target', decisionId: pick.id, selectedIds: [beast] }).ok).toBe(true);
  }
  const restored = restoreMatchSession(session.serializeSession(), auth);
  for (const match of [session, restored]) {
    const view = match.getClientProjection(owner);
    const pending = view.view.pendingDecision!;
    const legal = view.view.legalActions.find(action => action.type === 'choose_target')!;
    const window = view.interactionWindows.find(entry => entry.id === pending.id)!;
    expect(legal.candidates.length).toBeGreaterThan(0);
    expect(pending.candidates).toEqual(legal.candidates);
    expect(window.candidates?.map(entry => entry.id)).toEqual(legal.candidates);
    expect(window.candidates?.every(entry => entry.kind === 'card' && entry.zone === 'definition_side_hand' && entry.label.length > 0)).toBe(true);
    expect(legal.candidates.includes(beast)).toBe(step === 'play');
    for (const other of [seats.find(seat => seat !== owner)!, 'spectator:chaos-test']) {
      const outsider = match.getClientProjection(other);
      expect(outsider.view.pendingDecision).toBeUndefined();
      expect(outsider.interactionWindows.some(entry => entry.id === pending.id)).toBe(false);
      expect(outsider.view.cards.some(card => legal.candidates.includes(card.instanceId))).toBe(false);
    }
  }
  if (step === 'pay') {
    const legal = restored.getClientProjection(owner).view.legalActions.find(action => action.type === 'choose_target')!;
    const payment = legal.candidates.slice(0, legal.min);
    expect(restored.dispatchPlayerAction(owner, { type: 'choose_target', decisionId: legal.decisionId, selectedIds: payment }).ok).toBe(true);
    expect(restored.state.cards.find(card => card.instanceId === beast)?.zone).toBe('attack_area');
    expect(restored.state.cards.filter(card => payment.includes(card.instanceId)).map(card => card.zone)).toEqual(payment.map(() => 'definition_side_discard'));
  }
});

it('spends three contest seals on repeated choices and projects real mana without duplicating Beast draws', () => {
  let session = new MatchSession({ ...auth, seed: 220, startingMasterIds: masters, startingServantIds: servants, humanPlayerIds: seats });
  clearOpening(session);
  const owner = session.state.players.find(row => row.masterCardId === master)!;
  const id = owner.id;
  const source = session.state.cards.find(row => row.ownerPlayerId === id && row.definitionId === master + '.skill.s17')!.instanceId;
  const mana = () => session.state.players.find(row => row.id === id)!;
  const balance = () => session.getClientProjection(id).view.contestSeals;
  const hand = () => session.state.cards.filter(card => card.ownerPlayerId === id && card.zone === 'definition_side_hand').length;
  const activate = { type: 'activate_ability' as const, abilityId: 'chaos.s17.scramble', cardInstanceId: source };
  advanceAbilityPhase(session.state, 'action', session.state.round.roundNumber);
  session.state.round.prioritySeat = owner.seat;

  for (const [i, before] of [5, 11, 12].entries()) {
    mana().mana = before;
    const expected = { remaining: 3 - i, max: 3 };
    expect(balance()).toEqual(expected);
    expect(session.getClientProjection(id).view.players.find(row => row.id === id)?.commandSpells).toBe(0);
    expect(session.dispatchPlayerAction(id, activate).ok).toBe(true);
    expect(balance()).toEqual(expected);
    const view = session.getClientProjection(id);
    const pending = view.view.pendingDecision!;
    const window = view.interactionWindows.find(row => row.id === pending.id)!;
    expect(window.candidates?.map(row => row.id)).toEqual(expect.arrayContaining(['mana', 'victory']));
    // The active signed save restores without auto-consuming or reopening a choice.
    session = restoreMatchSession(session.serializeSession(), auth);
    expect(balance()).toEqual(expected);
    expect(session.dispatchPlayerAction(id, { type: 'choose_target', decisionId: pending.id, selectedIds: [] }).ok).toBe(false);
    expect(balance()).toEqual(expected);
    const priorHand = hand(), eventOffset = session.state.abilityRuntime!.events.length;
    const select = { type: 'choose_target' as const, decisionId: pending.id, selectedIds: ['mana'] };
    if (i===0) {
      const blocked=restoreMatchSession(session.serializeSession(),auth);
      addPhaseSeal(blocked.state,id);
      const snapshot=structuredClone(blocked.state);
      expect(blocked.dispatchPlayerAction(id,select).ok).toBe(false);
      expect(blocked.state).toEqual(snapshot);
      expect(blocked.dispatchPlayerAction(id,{...select,selectedIds:[]}).ok).toBe(true);
      expect(blocked.state.abilityRuntime!.pendingDecision).toBeUndefined();
      expect(blocked.state.abilityRuntime!.abilityUsage).toEqual(snapshot.abilityRuntime!.abilityUsage);
    }
    expect(session.dispatchPlayerAction(id, select).ok).toBe(true);
    expect(balance()).toEqual({ remaining: 2 - i, max: 3 });
    expect(mana().mana).toBe(Math.min(12, before + 2));
    expect(hand()).toBe(priorHand + 1);
    const receipts = session.state.abilityRuntime!.events.slice(eventOffset);
    const delta = mana().mana - before;
    expect(receipts.filter(row => row.type === 'mana_adjusted' && row.sourceCardId === source)).toEqual(delta
      ? [expect.objectContaining({ playerId: id, delta, requestedDelta: 2 })] : []);
    expect(receipts.filter(row => row.type === 'definition_side_deck_drawn')).toEqual([expect.objectContaining({ playerId: id, delta: 1 })]);
    expect(session.dispatchPlayerAction(id, select).ok).toBe(false);
    expect(balance()).toEqual({ remaining: 2 - i, max: 3 });
    expect(session.getClientProjection(seats.find(seat => seat !== id)!).view.contestSeals).toBeUndefined();
    expect(session.getClientProjection('spectator:contest-seals').view.contestSeals).toBeUndefined();
  }
  session = restoreMatchSession(session.serializeSession(), auth);
  expect(balance()).toEqual({ remaining: 0, max: 3 });
  expect(session.dispatchPlayerAction(id, activate).ok).toBe(false);
});

it.each([false,true])('honors two paid victory choices once each (Emperor converted the reserve: %s)', (converted) => {
  let session = new MatchSession({ ...auth, seed: 220, startingMasterIds: masters, startingServantIds: servants, humanPlayerIds: seats });
  clearOpening(session);
  const owner = session.state.players.find(row => row.masterCardId === master)!;
  const id = owner.id, foe = session.state.players.find(row => row.id !== id)!.id;
  const source = session.state.cards.find(row => row.ownerPlayerId === id && row.definitionId === master + '.skill.s17')!.instanceId;
  advanceAbilityPhase(session.state, 'action', session.state.round.roundNumber);
  session.state.round.prioritySeat = owner.seat;
  for (let i = 0; i < 2; i++) {
    expect(session.dispatchPlayerAction(id, { type: 'activate_ability', cardInstanceId: source, abilityId: 'chaos.s17.scramble' }).ok).toBe(true);
    const pending = session.getClientProjection(id).view.pendingDecision!;
    expect(session.dispatchPlayerAction(id, { type: 'choose_target', decisionId: pending.id, selectedIds: ['victory'] }).ok).toBe(true);
  }
  expect(session.getClientProjection(id).view.contestSeals?.remaining).toBe(1);
  if(converted){
    for(let i=0;i<3;i++){
      spendMana(session.state,id,session.state.players.find(p=>p.id===id)!.mana);
      grantMana(session.state,id,12,{source:'generic'});
    }
    const own=(n:number)=>session.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===master+'.skill.s'+n)!;
    advanceAbilityPhase(session.state,'advance',session.state.round.roundNumber);
    session.state.round.prioritySeat=owner.seat;
    expect(session.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:own(1).instanceId,abilityId:'chaos.s1.play-beast'}).ok).toBe(true);
    let pending=session.state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(id,{type:'choose_target',decisionId:pending.id,selectedIds:[own(11).instanceId]}).ok).toBe(true);
    pending=session.state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(id,{type:'choose_target',decisionId:pending.id,selectedIds:pending.candidates.slice(0,1)}).ok).toBe(true);
    expect(own(17).zone).toBe('removed_from_game');
    expect(session.getClientProjection(id).view.contestSeals?.remaining).toBe(0);
  }
  session = restoreMatchSession(session.serializeSession(), auth);
  for (const p of session.state.players) { p.locationId = [id, foe].includes(p.id) ? 'miyama_town' : 'magic_workshop'; p.vp = 5; }
  session.state.eventPlacements = [];
  session.state.currentSituationModifiers = [];
  Object.assign(session.state.modeState as object, { terrainAssignments: {} });
  const basic = Object.values(pack.rules.cards).find(row => row.cardType === 'basic_attack' && row.cardFace.basePower === 5)!;
  const attack = 'chaos-contest-victory-fixture';
  session.state.cards.push({ instanceId: attack, definitionId: basic.id, ownerPlayerId:id, controllerPlayerId:id,
    zone:'attack_area',visibility:{scope:'public'} });
  session.state.abilityRuntime!.cardState[attack] = { active:true, faceDown:false, playedRound:session.state.round.roundNumber };
  advanceAbilityPhase(session.state, 'battle', session.state.round.roundNumber);
  session.state.round.prioritySeat = 7;
  expect(session.passPriority('p7').ok).toBe(true);
  expect(session.state.abilityRuntime!.events.filter(row => row.type==='chaos_scramble_win_reward' && row.sourceCardId===source)
    .map(row => row.delta)).toEqual([2,2]);
  session = restoreMatchSession(session.serializeSession(),auth);
  expect(session.state.abilityRuntime!.events.filter(row => row.type==='chaos_scramble_win_reward' && row.sourceCardId===source)).toHaveLength(2);
  expect(session.getClientProjection(id).view.contestSeals?.remaining).toBe(converted?0:1);
});
