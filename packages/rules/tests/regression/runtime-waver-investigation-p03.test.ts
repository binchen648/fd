import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { advanceAbilityPhase, skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import type { AbilityCommand } from '../../src/ability/types';
import { initializeActionTurns } from '../../src/index';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { createMatchRoom, restoreMatchRoom } from '../../src/match-room';

const waver='waver.investigation';
const seats=['p1','p2','p3','p4','p5','p6','p7'];
function apply(match:MatchSession, actor:string, command:AbilityCommand) {
  const result=match.dispatchPlayerAction(actor,command);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}
function stage(match:MatchSession, round:number, phase:'advance'|'action'='advance') {
  advanceAbilityPhase(match.state,phase,round);
  match.state.round.prioritySeat=1;
  match.state.round.startingSeat=1;
}

it('P03 Waver Investigation: cross-location private choice, decline without cooldown, exactly next round blocked and signed restore',()=>{
  let match=new MatchSession({
    seed:17,preserveRosterOrder:true,humanPlayerIds:seats,
    startingMasterIds:['master.waver','master.alice','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
  });
  for(let n=0;n<24;n++) {
    const {pendingDecision:d,responseWindows:[w]}=match.state.abilityRuntime!;
    if(!d&&!w)break;
    if(d) apply(match,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else apply(match,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  match.state.players.find(p=>p.id==='p1')!.locationId='shinto';
  match.state.players.find(p=>p.id==='p2')!.locationId='miyama_town';
  const source=match.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.waver.skill.s3')!;
  expect(source.zone).toBe('skill');
  const command={type:'activate_ability',cardInstanceId:source.instanceId,abilityId:waver} as const;
  const available=()=>match.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===source.instanceId&&a.abilityId===waver);
  stage(match,1,'action');
  expect(available()).toBe(false);
  expect(match.dispatchPlayerAction('p1',command).ok).toBe(false);

  const open=()=>{
    expect(available()).toBe(true);
    apply(match,'p1',command);
    const target=match.state.abilityRuntime!.pendingDecision!;
    expect(target.candidates).toContain('p2');
    apply(match,'p1',{type:'choose_target',decisionId:target.id,selectedIds:['p2']});
    const choice=match.state.abilityRuntime!.pendingDecision!;
    expect(choice.target.id).toBe('inspected_hand_card');
    expect(choice.min).toBe(0);
    expect(choice.max).toBe(1);
    return choice;
  };
  function assertPublicEffect(expected:number, room=match) {
    for(const viewer of ['p1','p2','p3','spectator:p03']) {
      const projection=room.projectToClientState(viewer);
      const facts=projection.logs.flatMap(l=>(l.payload?.tableJournal??[]) as Record<string, unknown>[]).filter(f=>f.kind==='waver_investigation_topdeck');
      expect(facts,viewer).toEqual(expected?[{kind:'waver_investigation_topdeck',actor:'p1',players:['p2'],count:1}]:[]);
      const visuals=projection.recentVisualEvents.filter(v=>String(v.kind)==='waver_investigation_topdeck');
      // Live visuals are intentionally not replayed on restore; the journal is durable.
      expect(visuals,viewer).toHaveLength(room===match?expected:0);
      if(expected && room===match){
        expect(visuals[0]).toMatchObject({actorPlayerId:'p1',targetPlayerIds:['p2'],count:1});
        expect(visuals[0]).not.toHaveProperty('cardInstanceId');
        expect(visuals[0]).not.toHaveProperty('targetCardInstanceIds');
        for(const hidden of [chosenId,chosen.id,match.state.cards.find(c=>c.instanceId===chosenId)!.definitionId]) expect(JSON.stringify([visuals,facts])).not.toContain(hidden);
      }
    }
  }
  stage(match,1);
  const declined=open();
  apply(match,'p1',{type:'choose_target',decisionId:declined.id,selectedIds:[]});
  expect(match.state.abilityRuntime!.usedAbilities['hand-topdeck:p1:'+waver]).toBeUndefined();

  assertPublicEffect(0);
  stage(match,2);
  const chosen=open();
  const chosenId=chosen.candidates[0]!;
  expect(chosenId).toBeTruthy();
  expect(match.state.cards.find(c=>c.instanceId===chosenId)).toMatchObject({ownerPlayerId:'p2',zone:'hand'});
  for(const viewer of ['p2','p3','spectator:p03']) {
    expect(match.getPlayerView(viewer).pendingDecision).toBeUndefined();
    const logs=JSON.stringify(match.projectToClientState(viewer).logs);
    expect(logs).not.toContain(chosen.id);
    if(viewer!=='p2') expect(logs).not.toContain(chosenId);
  }
  expect(match.getPlayerView('p1').pendingDecision?.candidates).toContain(chosenId);
  expect(match.dispatchPlayerAction('p2',{type:'choose_target',decisionId:chosen.id,selectedIds:[chosenId]}).ok).toBe(false);
  match=restoreMatchSession(match.serializeSession());
  expect(match.getPlayerView('p1').pendingDecision?.id).toBe(chosen.id);
  for(const viewer of ['p2','p3','spectator:p03']) {
    expect(match.getPlayerView(viewer).pendingDecision).toBeUndefined();
    const logs=match.projectToClientState(viewer).logs;
    expect(JSON.stringify(viewer==='p2'?logs.filter(log=>log.type!=='cards_drawn'):logs)).not.toContain(chosenId);
  }
  apply(match,'p1',{type:'choose_target',decisionId:chosen.id,selectedIds:[chosenId]});
  expect(match.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='deck')?.instanceId).toBe(chosenId);
  expect(match.state.abilityRuntime!.usedAbilities['hand-topdeck:p1:'+waver]).toBe(3);
  expect(match.dispatchPlayerAction('p1',{type:'choose_target',decisionId:chosen.id,selectedIds:[chosenId]}).ok).toBe(false);

  assertPublicEffect(1);
  assertPublicEffect(1,restoreMatchSession(match.serializeSession()));
  stage(match,3);
  expect(available()).toBe(false);
  expect(match.dispatchPlayerAction('p1',command).ok).toBe(false);
  stage(match,4);
  expect(available()).toBe(true);
});

function openOlcottPayment() {
  const host='seat-1';
  const table=createMatchRoom({roomId:'olcott-resume',hostClientId:host,manualAiSteps:true,
    seed:17,preserveRosterOrder:true,
    startingMasterIds:['master.waver','master.alice','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.helena','servant.diarmuid','servant.anastasia','servant.jaguarman','servant.angra','servant.enkidu','servant.gil'],
  });
  for(let seat=1;seat<=7;seat++) {
    const clientId='seat-'+seat;
    if(seat!==1) table.joinRoom({clientId,displayName:clientId});
    table.selectSeat(clientId,seat);
  }
  table.joinRoom({clientId:'watcher',displayName:'Watcher',role:'spectator'});
  table.startMatch(host);
  const room=table.session!;
  for(let n=0;n<24;n++) {
    const {pendingDecision:d,responseWindows:[w]}=room.state.abilityRuntime!;
    if(!d&&!w)break;
    if(d) apply(room,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else apply(room,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  stage(room,2,'action');
  const state=room.state, rt=state.abilityRuntime!;
  const source=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.helena.skill.sc-helena-1')!;
  const target=state.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.diarmuid.skill.sc-diarmuid-3')!;
  for(const p of state.players) {p.locationId='shinto';p.mana=12;}
  // Publish the real native skill through Diarmuid's true-name release, not a raw face flag.
  state.eventPlacements=[];state.currentSituationModifiers=[];
  Object.assign(state.round,{prioritySeat:2,startingSeat:2});
  initializeActionTurns(state);
  const release=state.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.diarmuid.skill.sc-diarmuid-2')!;
  const buddy=state.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand'&&rt.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  apply(room,'p2',{type:'skip_normal_move'});
  apply(room,'p2',{type:'stage_attack_card',cardInstanceId:release.instanceId});
  apply(room,'p2',{type:'stage_attack_card',cardInstanceId:buddy.instanceId,faceDown:true});
  apply(room,'p2',{type:'confirm_staged_attack'});
  expect(state.abilityRuntime!.revealedServants).toContain('p2');
  expect(skillCurrentlyFaceUp(state,state.cards.find(c=>c.instanceId===target.instanceId)!)).toBe(true);
  Object.assign(state.round,{prioritySeat:1,startingSeat:1});
  initializeActionTurns(state);
  const payment=state.cards.find(c=>c.ownerPlayerId==='p1' && c.definitionId==='card.cardb2')!;
  payment.zone='hand';
  apply(room,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-helena-1.olcott'});
  return {table,room,target,payment,state};
}

it('Olcott gives only the affected skill owner a private face-down receipt', () => {
  const {room,target,payment,state}=openOlcottPayment();
  for(const id of [payment.instanceId,target.instanceId]) {
    const d=state.abilityRuntime!.pendingDecision!;
    expect(d.candidates).toContain(id);
    apply(room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[id]});
  }
  expect(room.getPlayerView('p2').cards.find(c=>c.instanceId===target.instanceId)).toMatchObject({faceDown:true,definitionId:target.definitionId});
  for(const viewer of ['p1','p2','p3','spectator:dark']) {
    const all=room.projectToClientState(viewer);
    const facts=all.logs.flatMap(l=>(l.payload?.tableJournal??[]) as Record<string,unknown>[]).filter(f=>f.privateAbility==='skill_turned_face_down');
    expect(facts,viewer).toEqual(viewer==='p2'?[expect.objectContaining({actor:'p1',players:['p2'],cards:[target.instanceId]})]:[]);
    if(viewer!=='p2') expect(JSON.stringify(all)).not.toContain(target.instanceId);
  }
});

it('keeps Olcott receipt identity, order and audience through pending and settled restore', () => {
  const {table,room,target,payment}=openOlcottPayment();
  const pay=room.getPlayerView('p1').pendingDecision!;
  apply(room,'p1',{type:'choose_target',decisionId:pay.id,selectedIds:[payment.instanceId]});
  const choice=room.getPlayerView('p1').pendingDecision!;
  expect(choice.candidates).toContain(target.instanceId);
  const resumedTable=restoreMatchRoom(table.serializeRoom(),table.getPersistenceContext());
  const resumed=resumedTable.session!;
  const viewers=['p1','p2','p3','spectator:dark'];
  const raw=(branch:MatchSession,viewer:string)=>JSON.stringify(branch.projectToClientState(viewer));
  for(const branch of [room,resumed]) {
    expect(branch.getPlayerView('p1').pendingDecision?.id).toBe(choice.id);
    for(const viewer of viewers.slice(1)) {
      expect(raw(branch,viewer)).not.toContain(choice.id);
      expect(branch.getPlayerView(viewer).cards.find(c=>c.instanceId===target.instanceId)?.definitionId).toBe(target.definitionId);
    }
  }

  const command:AbilityCommand={type:'choose_target',decisionId:choice.id,selectedIds:[target.instanceId]};
  for(const branch of [room,resumed]) apply(branch,'p1',command);
  const restoredTable=restoreMatchRoom(resumedTable.serializeRoom(),resumedTable.getPersistenceContext());
  const reconnected=restoredTable.session!;
  const receipts=(branch:MatchSession,viewer:string)=>branch.projectToClientState(viewer).logs
    .flatMap(log=>((log.payload?.tableJournal??[]) as Record<string,unknown>[])
      .map((fact,index)=>({id:log.id,index,fact})))
    .filter(row=>row.fact.privateAbility==='skill_turned_face_down');
  for(const [clientId,viewer] of [['seat-1','p1'],['seat-2','p2'],['seat-3','p3'],['watcher','spectator:dark']] as const) {
    restoredTable.disconnect(clientId);
    const credential=restoredTable.getIssuedCredential(clientId);
    restoredTable.authenticateClient(clientId,credential);
    expect(restoredTable.reconnect(credential).id).toBe(clientId);
    const projection=restoredTable.getProjection(clientId);
    const facts=projection.match!.logs.flatMap(log=>((log.payload?.tableJournal??[]) as Record<string,unknown>[])
      .map((fact,index)=>({id:log.id,index,fact}))).filter(row=>row.fact.privateAbility==='skill_turned_face_down');
    expect(facts).toEqual(receipts(room,viewer));
    if(viewer!=='p2') expect(JSON.stringify(projection)).not.toContain(target.instanceId);
    expect(JSON.stringify(projection)).not.toContain(choice.id);
  }
  const expected=receipts(room,'p2');
  expect(expected).toHaveLength(1);
  expect(expected[0]!.fact).toMatchObject({actor:'p1',players:['p2'],cards:[target.instanceId]});
  for(const branch of [room,resumed,reconnected]) {
    expect(branch.getPlayerView('p2').cards.find(c=>c.instanceId===target.instanceId))
      .toMatchObject({faceDown:true,definitionId:target.definitionId});
    expect(branch.getPlayerView('p1').pendingDecision).toBeUndefined();
    expect(receipts(branch,'p2')).toEqual(expected);
    expect(branch.dispatchPlayerAction('p1',command).ok).toBe(false);
    expect(receipts(branch,'p2')).toEqual(expected);
    for(const viewer of viewers.filter(id=>id!=='p2')) {
      expect(receipts(branch,viewer)).toHaveLength(0);
      expect(raw(branch,viewer)).not.toContain(target.instanceId);
      expect(raw(branch,viewer)).not.toContain(choice.id);
    }
  }
});

it.each(['candidates','private projection','forged submission'] as const)('Olcott rejects the unpublished Sion library target: %s', check => {
  const room=new MatchSession({seed:17,preserveRosterOrder:true,humanPlayerIds:seats,
    startingMasterIds:['master.waver','master.sion','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.helena','servant.diarmuid','servant.artoriac','servant.jaguarman','servant.angra','servant.enkidu','servant.gil']});
  const state=room.state;
  for(let n=0;n<50;n++) {
    const {pendingDecision:d,responseWindows:[w]}=state.abilityRuntime!;
    if(!d&&!w)break;
    if(d) apply(room,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else apply(room,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  const rt=()=>state.abilityRuntime!;
  const library=state.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='master.sion.skill.s2')!;
  const targetId=rt().cardState[library.instanceId]!.trainingCover!.coveredInstanceId;
  const target=state.cards.find(c=>c.instanceId===targetId)!;
  const core=state.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='master.sion.skill.s1')!;
  state.currentSituationModifiers=[];state.eventPlacements=[];
  for(const p of state.players){p.locationId='shinto';p.mana=12;}
  Object.assign(state.round,{roundNumber:2,activePhase:'preparation',prioritySeat:2,startingSeat:2});
  apply(room,'p2',{type:'activate_ability',cardInstanceId:core.instanceId,abilityId:'sion.s1.train-library'});
  expect(state.cards.find(c=>c.instanceId===library.instanceId)?.zone).toBe('removed_from_game');
  expect(target.visibility.scope).toBe('owner_only');
  expect(rt().cardState[targetId]?.faceDown).toBe(false);
  expect(skillCurrentlyFaceUp(state,target)).toBe(false);
  expect(rt().revealedServants).not.toContain('p2');
  // Real positive comparison: another player's true-name release publishes the remaining native slots.
  Object.assign(state.round,{activePhase:'action',prioritySeat:3,startingSeat:3});
  initializeActionTurns(state);
  const release=state.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='servant.artoriac.skill.sc-artoriac-1')!;
  const buddy=state.cards.find(c=>c.ownerPlayerId==='p3'&&c.zone==='hand'&&rt().pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  apply(room,'p3',{type:'skip_normal_move'});
  apply(room,'p3',{type:'stage_attack_card',cardInstanceId:release.instanceId});
  apply(room,'p3',{type:'stage_attack_card',cardInstanceId:buddy.instanceId,faceDown:true});
  apply(room,'p3',{type:'confirm_staged_attack'});
  expect(rt().revealedServants).toContain('p3');
  const publicTarget=state.cards.find(c=>c.ownerPlayerId==='p3'&&c.zone==='skill'&&rt().pack.cards[c.definitionId]?.cardType==='servant_skill'&&skillCurrentlyFaceUp(state,c))!;
  expect(publicTarget).toBeDefined();
  Object.assign(state.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
  initializeActionTurns(state);
  const source=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.helena.skill.sc-helena-1')!;
  const payment=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardb2')!;
  payment.zone='hand';
  apply(room,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-helena-1.olcott'});
  const first=room.getPlayerView('p1').pendingDecision!;
  apply(room,'p1',{type:'choose_target',decisionId:first.id,selectedIds:[payment.instanceId]});
  const pending=room.getPlayerView('p1').pendingDecision!;
  expect(pending.candidates).toContain(publicTarget.instanceId);
  if(check==='candidates') expect(pending.candidates).not.toContain(targetId);
  if(check==='private projection') {
    for(const viewer of ['p1','p3','spectator:olcott']) expect(JSON.stringify(room.projectToClientState(viewer))).not.toContain(targetId);
    expect(room.getPlayerView('p2').cards.find(c=>c.instanceId===targetId)?.definitionId).toBe(target.definitionId);
  }
  if(check==='forged submission') {
    const snapshot=()=>createHash('sha256').update(JSON.stringify(state)).digest('hex');
    const before=snapshot();
    expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:[targetId]}).ok).toBe(false);
    expect(snapshot()).toBe(before);
  }
  apply(room,'p1',{type:'choose_target',decisionId:pending.id,selectedIds:[publicTarget.instanceId]});
  expect(state.abilityRuntime!.cardState[publicTarget.instanceId]?.faceDown).toBe(true);
  expect(state.abilityRuntime!.cardState[targetId]?.faceDown).toBe(false);
});