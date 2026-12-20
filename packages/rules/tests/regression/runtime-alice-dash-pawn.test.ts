import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { expect, it } from 'vitest';
import { MatchSession } from '../../src/match-session';
import { alicePhantom } from '../../src/ability/alice-play-and-loss';

it.each(['miyama_town','shinto'] as const)('moves only the chosen pawn with printed Dash: %s', originField => {
  const session = new MatchSession({ seed:17, preserveRosterOrder:true,
    startingMasterIds:['master.alice','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.ozymandias', ...Object.entries(pack.rules.decks).filter(([id, deck]) => id!=='servant.ozymandias' && deck.length===12).slice(0,6).map(([id])=>id)],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'] });
  const command = (player:string, input:Parameters<MatchSession['dispatchPlayerAction']>[1]) => {
    const result=session.dispatchPlayerAction(player,input);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  for(let i=0;i<24;i++){
    const r=session.state.abilityRuntime!;
    if(r.pendingDecision){
      const d=r.pendingDecision;command(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    }else if(r.responseWindows[0]){
      const w=r.responseWindows[0];command(w.controllerId,{type:'decline_this_window',windowId:w.id});
    }else break;
  }
  const state=session.state;
  const p=state.players.find(row=>row.id==='p1')!;
  expect(p.masterCardId).toBe('master.alice');
  state.round={...state.round, roundNumber:2,activePhase:'advance',prioritySeat:p.seat};
  for(const player of state.players) player.locationId=player.id==='p1'?'miyama_town':'magic_workshop';
  const deploy=state.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.alice.skill.s1')!;
  command(p.id,{type:'activate_ability',cardInstanceId:deploy.instanceId,abilityId:'alice.s1.deploy'});
  const placement=state.abilityRuntime!.pendingDecision!;
  command(p.id,{type:'choose_target',decisionId:placement.id,selectedIds:['shinto']});
  state.round.activePhase='action';state.round.prioritySeat=p.seat;
  expect(state.abilityRuntime!.pack.cards['basic.surveil']).toBeDefined();
  const dash:typeof state.cards[number]={instanceId:'alice-test:printed-dash',definitionId:'basic.surveil',ownerPlayerId:p.id,
    controllerPlayerId:p.id,zone:'attack_area',visibility:{scope:'public'}};
  state.cards.push(dash);
  dash.zone='attack_area';dash.visibility={scope:'public'};
  state.abilityRuntime!.cardState[dash.instanceId]={active:true,faceDown:false,playedRound:2};
  command(p.id,{type:'activate_ability',cardInstanceId:dash.instanceId,abilityId:'basic.surveil.battle-dash'});
  const origin=state.abilityRuntime!.pendingDecision!;
  expect(origin.candidates).toEqual(['miyama_town','shinto']);
  expect(session.getClientProjection(p.id).view.pendingDecision?.id).toBe(origin.id);
  for(const audience of ['p2','spectator']) expect(JSON.stringify(session.getClientProjection(audience))).not.toContain(origin.id);
  expect(session.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:origin.id,selectedIds:['miyama_town','shinto']}).ok).toBe(false);
  command(p.id,{type:'choose_target',decisionId:origin.id,selectedIds:[originField]});
  const destination=state.abilityRuntime!.pendingDecision!;
  expect(destination.candidates.length).toBeGreaterThan(0);
  const chosen=destination.candidates[0]!;
  command(p.id,{type:'choose_target',decisionId:destination.id,selectedIds:[chosen]});
  expect(state.players.find(row=>row.id===p.id)!.locationId).toBe(originField==='miyama_town'?chosen:'miyama_town');
  expect(alicePhantom(state,p.id)?.location).toBe(originField==='shinto'?chosen:'shinto');
});
