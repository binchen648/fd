import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { expect, it } from 'vitest';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

it('P05 public Hildr close is recorded once without exposing its recall choice', () => {
  const opt={seed:20261205,startingMasterIds: referenceSevenMasters, startingServantIds:['servant.valkyrie','servant.artoriac','servant.drake','servant.achilles','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],persistenceSecret:'p05-hildr-close-voucher'};
  let room=afterKiritsuguSetup(createMatchSession(opt));
  for(let i=0;i<15&&room.state.round.activePhase==='round_start';i++){
    const w=room.state.abilityRuntime!.responseWindows[0]!;
    expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
  }
  const actor=room.state.players.find(p=>p.servantCardId==='servant.valkyrie')!;
  const opponent=room.state.players.find(p=>p.id!==actor.id)!;
  const own=room.state.cards.filter(c=>c.ownerPlayerId===actor.id);
  const hildr=own.find(c=>c.definitionId==='card.x-commanderhildr')!;
  const thrud=own.find(c=>c.definitionId==='card.x-commanderthrud')!;
  const basic=own.find(c=>c.zone==='hand'&&room.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  hildr.zone='hand';hildr.visibility={scope:'owner_only',ownerPlayerId:actor.id};
  thrud.zone='discard';thrud.visibility={scope:'public'};
  const s=room.state;
  advanceAbilityPhase(s,'action',s.round.roundNumber);
  actor.mana=16;actor.locationId='miyama_town';s.round.prioritySeat=actor.seat;
  s.currentSituationModifiers=[];s.eventPlacements=[];
  initializeActionTurns(s);
  const send=(command:Parameters<typeof room.dispatchPlayerAction>[1])=>{
    const out=room.dispatchPlayerAction(actor.id,command);
    expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
  };
  send({type:'skip_normal_move'});
  for(const c of [hildr,basic])send({type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  send({type:'confirm_staged_attack'});
  send({type:'activate_ability',cardInstanceId:hildr.instanceId,abilityId:'card.x-commanderhildr.close-and-recall'});
  const stage=room.getPlayerView(actor.id).pendingDecision!;
  const zone=stage.candidates.find(id=>id==='discard'||id.endsWith(':discard'));
  expect(zone).toBeTruthy();
  send({type:'choose_target',decisionId:stage.id,selectedIds:[zone!]});
  room=restoreMatchSession(room.serializeSession(),opt);
  const choice=room.getPlayerView(actor.id).pendingDecision!;
  expect(choice.candidates).toEqual([thrud.instanceId]);
  const viewers=[actor.id,opponent.id,'spectator:p05'];
  for(const viewer of viewers.slice(1))expect(room.getPlayerView(viewer).pendingDecision).toBeUndefined();
  const closed=(viewer:string)=>room.projectToClientState(viewer).logs.flatMap(log=>
    ((log.payload?.tableJournal ?? []) as {closedCards?:{instanceId:string}[]}[]).flatMap(f=>f.closedCards??[])
  ).filter(c=>c.instanceId===hildr.instanceId);
  for(const viewer of viewers)expect(closed(viewer)).toHaveLength(0);
  expect(room.state.abilityRuntime!.cardState[hildr.instanceId]?.active).toBe(true);
  const before=room.state.abilityRuntime!.events.length;
  send({type:'choose_target',decisionId:choice.id,selectedIds:[thrud.instanceId]});
  expect(room.state.abilityRuntime!.events.slice(before).filter(e=>e.type==='attack_closed'&&e.sourceCardId===hildr.instanceId)).toHaveLength(1);
  expect(room.state.abilityRuntime!.cardState[hildr.instanceId]).toMatchObject({active:false,faceDown:true});
  expect(room.state.cards.find(c=>c.instanceId===thrud.instanceId)?.zone).toBe('hand');
  for(const viewer of viewers.slice(1)){
    const receipt=room.projectToClientState(viewer).logs.filter(log=>log.message===actor.id+':choose_target').at(-1);
    expect(JSON.stringify(receipt)).not.toContain(choice.id);
    expect(JSON.stringify(receipt)).not.toContain(thrud.instanceId);
  }
  for(const viewer of viewers)expect(closed(viewer)).toHaveLength(1);
  room=restoreMatchSession(room.serializeSession(),opt);
  for(const viewer of viewers)expect(closed(viewer)).toHaveLength(1);
});
