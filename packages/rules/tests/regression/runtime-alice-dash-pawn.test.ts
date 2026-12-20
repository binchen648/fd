import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { expect, it } from 'vitest';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { alicePhantom } from '../../src/ability/alice-play-and-loss';

import { immuneToEffectDefeat } from '../../src/ability/effect-defeat';
const auth={persistenceSecret:'alice-pawn-test',persistenceScope:'alice-pawn-test'};
function fixture() {
  const session = new MatchSession({ ...auth, seed:17, preserveRosterOrder:true,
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
  return {session,state,p,command};
}
it.each(['miyama_town','shinto'] as const)('moves only the chosen pawn with printed Dash: %s', originField => {
  const {session,state,p,command}=fixture();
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

it.each(['miyama_town','shinto'] as const)('activates printed Luck only for the selected pawn: %s',field=>{
  const {session,state,p,command}=fixture();
  state.round.activePhase='battle';state.round.prioritySeat=p.seat;
  const luck:typeof state.cards[number]={instanceId:'alice-test:printed-luck',definitionId:'basic.luck',ownerPlayerId:p.id,
    controllerPlayerId:p.id,zone:'attack_area',visibility:{scope:'public'}};
  state.cards.push(luck);
  state.abilityRuntime!.cardState[luck.instanceId]={active:true,faceDown:false,playedRound:2};
  for(const loc of ['miyama_town','shinto']) expect(immuneToEffectDefeat(state,p.id,loc)).toBe(false);
  const activate={type:'activate_ability',cardInstanceId:luck.instanceId,abilityId:'basic.luck.immune-to-defeat'} as const;
  command(p.id,activate);
  const selection=state.abilityRuntime!.pendingDecision;
  expect(selection?.candidates).toEqual(['miyama_town','shinto']);
  for(const loc of ['miyama_town','shinto']) expect(immuneToEffectDefeat(state,p.id,loc)).toBe(false);
  for(const audience of ['p2','spectator']) expect(JSON.stringify(session.getClientProjection(audience))).not.toContain(selection!.id);
  const restored=restoreMatchSession(session.serializeSession(),auth);
  for(const current of [session,restored]){
    const pick={type:'choose_target',decisionId:selection!.id,selectedIds:[field]} as const;
    expect(current.dispatchPlayerAction('p2',{...pick,selectedIds:[field]}).ok).toBe(false);
    expect(current.dispatchPlayerAction(p.id,{...pick,selectedIds:[field]}).ok).toBe(true);
    expect(current.dispatchPlayerAction(p.id,{...pick,selectedIds:[field]}).ok).toBe(false);
    for(const loc of ['miyama_town','shinto']) expect(immuneToEffectDefeat(current.state,p.id,loc)).toBe(loc===field);
    const settled=restoreMatchSession(current.serializeSession(),auth);
    for(const loc of ['miyama_town','shinto']) expect(immuneToEffectDefeat(settled.state,p.id,loc)).toBe(loc===field);
    settled.state.abilityRuntime!.cardState[luck.instanceId]!.active=false;
    expect(immuneToEffectDefeat(settled.state,p.id,field)).toBe(false);
  }
});