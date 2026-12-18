import { expect, it } from 'vitest';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import type { AbilityCommand } from '../../src/ability/types';
import { MatchSession, restoreMatchSession } from '../../src/match-session';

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

it('Olcott gives only the affected skill owner a private face-down receipt', () => {
  const room=new MatchSession({
    seed:17,preserveRosterOrder:true,humanPlayerIds:seats,
    startingMasterIds:['master.waver','master.alice','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.helena','servant.diarmuid','servant.anastasia','servant.jaguarman','servant.angra','servant.enkidu','servant.gil'],
  });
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
  target.visibility={scope:'owner_only',ownerPlayerId:'p2'};
  rt.cardState[target.instanceId]={ active:false,faceDown:false,playedRound:1 };
  const payment=state.cards.find(c=>c.ownerPlayerId==='p1' && c.definitionId==='card.cardb2')!;
  payment.zone='hand';
  apply(room,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-helena-1.olcott'});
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
