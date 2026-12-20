import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {initializeActionTurns,resolveEffect} from '../../src/ability/interpreter';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';

const id='servant.skadi', s1=id+'.skill.sc-skadi-1', s2=id+'.skill.sc-skadi-2', s3=id+'.skill.sc-skadi-3';
const action='sc-skadi-1.staged-rune-choice';
const config={
  seed:20261205, humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds: referenceSevenMasters, startingServantIds:[id,'servant.artoriac','servant.artoria-alt','servant.achilles','servant.drake','servant.euryale','servant.tomoe'],
  persistenceSecret:'skadi-production-candidate-rune',persistenceScope:'skadi-production-candidate-rune',
};

it('loads the printed Skadi from the real seven-seat pack and resolves her native rune from a closed card through signed restore',()=>{
  let session=afterKiritsuguSetup(createMatchSession(config));
  const ok=(res:ReturnType<typeof session.dispatchPlayerAction>)=>expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
  for(let i=0;i<12&&session.state.round.activePhase==='round_start';i++){
    const w=session.state.abilityRuntime!.responseWindows[0]!;
    expect(w).toBeDefined();
    ok(session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}));
  }
  expect(session.state.round.activePhase).toBe('preparation');
  expect(session.state.players.filter(p=>p.status==='active')).toHaveLength(7);
  const p=session.state.players.find(p=>p.servantCardId===id)!;
  const rival=session.state.players.find(x=>x.id!==p.id)!;
  const remote=session.state.players.find(x=>x.id!==rival.id&&x.id!==p.id)!;
  const pack=session.state.abilityRuntime!.pack;
  const cards=session.state.cards.filter(c=>c.ownerPlayerId===p.id);
  expect(cards.filter(c=>c.zone==='skill'&&[s1,s2,s3].includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual([s1,s2,s3]);
  const ownDeck=cards.filter(c=>['hand','deck'].includes(c.zone));
  expect(ownDeck.map(c=>c.definitionId).sort()).toEqual([...pack.decks[id]!].sort());
  expect(ownDeck).toHaveLength(12);
  expect(pack.cards[s2]!.abilities).toEqual([]);
  const skill=cards.find(c=>c.definitionId===s1)!;
  // Seed a deterministic legal action turn; the pack, physical cards, commands and continuation stay native.
  session.state.round.activePhase='action';
  session.state.round.prioritySeat=p.seat;
  session.state.eventPlacements=[];
  session.state.currentSituationModifiers=[];
  for(const other of session.state.players)other.locationId=other.id===p.id||other.id===rival.id?'miyama_town':'shinto';
  p.mana=20;rival.mana=2;remote.mana=2;
  initializeActionTurns(session.state);
  const pair=ownDeck.filter(c=>getEffectiveCardAttributes(session.state,c.instanceId).includes('魔术')).slice(0,2);
  expect(pair).toHaveLength(2);
  for(const c of pair)c.zone='hand';
  ok(session.dispatchPlayerAction(p.id,{type:'skip_normal_move'}));
  for(const c of pair)ok(session.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false}));
  ok(session.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'}));
  resolveEffect(session.state,{controllerId:p.id,sourceCardId:skill.instanceId,abilityId:action,variables:{},selections:{}},
    {type:'close_cards',selection:'all',cardIds:[pair[0]!.definitionId]});
  expect(session.state.abilityRuntime!.cardState[pair[0]!.instanceId]).toMatchObject({active:false,faceDown:true});
  const activate=session.getPlayerView(p.id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===action);
  expect(activate).toBeDefined();
  ok(session.dispatchPlayerAction(p.id,activate!));
  session=restoreMatchSession(session.serializeSession(),config);
  const selection=session.getPlayerView(p.id).pendingDecision!;
  expect(selection.candidates).toEqual(expect.arrayContaining(pair.map(c=>c.instanceId)));
  expect(session.getPlayerView(rival.id).pendingDecision).toBeUndefined();
  expect(session.getClientProjection('spectator').interactionWindows.some(w=>w.id===selection.id)).toBe(false);
  const before=session.state.players.find(x=>x.id===p.id)!.mana;
  ok(session.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:selection.id,selectedIds:pair.map(c=>c.instanceId)}));
  session=restoreMatchSession(session.serializeSession(),config);
  expect(session.state.players.find(x=>x.id===p.id)!.mana).toBe(before-3);
  expect(session.state.players.find(x=>x.id===rival.id)!.mana).toBe(0);
  expect(session.state.players.find(x=>x.id===remote.id)!.mana).toBe(2);
  expect(session.getPlayerView(p.id).legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===action)).toBe(false);
});
