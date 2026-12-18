import { expect, it } from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

function batteryFixture(vp: number) {
  const master='master.caules';
  const others=Object.values(library.rules.characters).filter(p=>p.kind==='master'&&p.id!==master).slice(0,6).map(p=>p.id);
  const session=createMatchSession({seed:72,startingMasterIds:[master,...others],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
for(let i=0;i<24;i++){const state=session.state,rt=state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];if(!d&&!w)break;const res=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(res.ok,JSON.stringify(res.rejection)).toBe(true);}
  expect(session.state.abilityRuntime?.pendingDecision).toBeUndefined();
  const owner=session.state.players.find(p=>p.masterCardId===master)!;
  const other=session.state.players.find(p=>p.id!==owner.id)!;
  const battery=session.state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===master+'.skill.s2')!;
  expect(battery.zone).toBe('skill');
  owner.locationId='magic_workshop'; owner.vp=vp; owner.mana=1;
  session.state.round.activePhase='advance'; session.state.round.prioritySeat=owner.seat;
  const recharge=(X:number)=>({type:'activate_ability' as const,cardInstanceId:battery.instanceId,abilityId:'caules.s2.recharge',variables:{X}});
  return {session, owner, other, battery, recharge};
}

it('actual shipped Caules: only a committed workshop cost emits public VP loss and survives signed restore without re-payment',()=>{
  const {session, owner, other, battery, recharge}=batteryFixture(3);
  const losses=(s:typeof session,id:string)=>(s.getClientProjection(id).recentVisualEvents??[]).filter(e=>e.kind==='resource_delta'&&e.resource==='VP'&&e.delta===-2&&e.actorPlayerId===owner.id);
  for (const bad of [
    recharge(4),
    recharge(-1),
    recharge(1.5),
    {...recharge(2), variables:{X:2, unrelated:2}},
    {...recharge(2), variables:{}},
  ]) {
    expect(session.dispatchPlayerAction(owner.id,bad).ok).toBe(false);
    expect(session.state.players.find(p=>p.id===owner.id)).toMatchObject({vp:3,mana:1});
  }
  expect(losses(session,owner.id)).toHaveLength(0);
  const result=session.dispatchPlayerAction(owner.id,recharge(2));
  expect(result.ok,JSON.stringify({rejected:result.rejection,phase:session.state.round,servant:owner.servantCardId,decision:session.state.abilityRuntime?.pendingDecision?.id,windows:session.state.abilityRuntime?.responseWindows.map(x=>x.id),legal:session.getPlayerView(owner.id).legalActions.map(a=>a.type==='activate_ability'?a.abilityId:a.type)})).toBe(true);
  for(const id of [owner.id,other.id]) expect(losses(session,id)).toHaveLength(1);
  const receipts=(s:typeof session)=>s.state.abilityRuntime!.events.filter(e=>e.type==='ability_cost_paid'&&e.resource==='victory_points'&&e.sourceCardId===battery.instanceId);
  expect(receipts(session)).toHaveLength(1);
  expect(receipts(session)[0]).toMatchObject({before:3,after:1,delta:-2,details:{paymentKey:expect.any(String)}});
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
  expect(restored.state.players.find(p=>p.id===owner.id)).toMatchObject({vp:1,mana:6});
  expect(restored.dispatchPlayerAction(owner.id,recharge(0)).ok).toBe(false);
  expect(receipts(restored)).toEqual(receipts(session));
  expect(losses(restored,owner.id)).toHaveLength(0);
});
it('offers Caules charge at zero VP and commits exactly +1 mana without a VP change', () => {
  const {session, owner, battery, recharge}=batteryFixture(0);
  const offer = session.getClientProjection(owner.id).view.legalActions.find(a =>
    a.type==='activate_ability' && a.cardInstanceId===battery.instanceId && a.abilityId==='caules.s2.recharge');
  const result = session.dispatchPlayerAction(owner.id, recharge(0));
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  expect(session.state.players.find(p=>p.id===owner.id)).toMatchObject({vp:0,mana:2});
  expect(offer).toMatchObject({variableCosts:[{name:'X',min:0,max:0}]});
  expect(session.dispatchPlayerAction(owner.id,recharge(0)).ok).toBe(false);
});

it('offers the whole affordable VP range to Caules', () => {
  const {session, owner, battery}=batteryFixture(3);
  expect(session.getClientProjection(owner.id).view.legalActions).toContainEqual(expect.objectContaining({
    type:'activate_ability',cardInstanceId:battery.instanceId,abilityId:'caules.s2.recharge',
    variableCosts:[{name:'X',min:0,max:3}],
  }));
});
