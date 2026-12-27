import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { addPhaseSeal } from './phase-gate-fixture';

const humans = Array.from({ length: 7 }, (_, i) => 'p' + (i + 1));
const auth = {persistenceSecret:'deferred-cost-guard-test',persistenceScope:'deferred-cost'};

it.each(['seal', 'phase', 'source', 'target', 'balance'] as const)('rejects unpaid Avenger choice after %s becomes illegal without charging', (stale) => {
  const masters = ['master.sion', ...referenceSevenMasters.filter(id => id !== 'master.sion').slice(0,6)];
  const m = createMatchSession({...auth, startingMasterIds:masters, seed:72, humanPlayerIds:humans});
  const s = m.state, r = s.abilityRuntime!;
  delete r.pendingDecision; r.responseWindows=[]; r.hostRequests=[];
  const p = s.players.find(p=>p.masterCardId==='master.sion')!;
  p.vp=4; p.mana=12; p.locationId='shinto'; s.round.activePhase='action'; s.round.prioritySeat=p.seat;
  const def='master.sion.skill.s13', ability='sion.s13.avenger';
  const instance='trained-avenger';
  s.cards.push({instanceId:instance,definitionId:def,ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'skill',visibility:{scope:'public'}});
  const target=s.cards.find(c=>c.ownerPlayerId===p.id && r.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  target.zone='discard'; target.visibility={scope:'public'};
  const open = m.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:instance,abilityId:ability});
  expect(open.ok,JSON.stringify(open.rejection)).toBe(true);
  const d=m.state.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain(target.instanceId);
  expect(m.state.players.find(x=>x.id===p.id)!.vp).toBe(4);
  const payer=m.state.players.find(x=>x.id===p.id)!;
  switch (stale) {
    case 'seal': addPhaseSeal(m.state,p.id); break;
    case 'phase': m.state.round.activePhase='battle'; break;
    case 'source': m.state.cards.find(c=>c.instanceId===instance)!.zone='removed_from_game'; break;
    case 'target': m.state.cards.find(c=>c.instanceId===target.instanceId)!.zone='deck'; break;
    case 'balance': payer.vp=1; break;
  }
  const before=payer.vp;
  const submit=m.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:[target.instanceId]});
  expect(submit.ok).toBe(false);
  expect(m.state.players.find(x=>x.id===p.id)!.vp).toBe(before);
  expect(m.state.abilityRuntime!.events.filter(e=>e.type==='ability_cost_paid'&&e.sourceCardId===instance)).toHaveLength(0);
  expect(m.state.cards.find(c=>c.instanceId===target.instanceId)!.zone).toBe(stale==='target'?'deck':'discard');
  if (stale==='seal') {
    const choice={type:'choose_target' as const,decisionId:d.id,candidates:[],min:0,max:0};
    expect(m.getPlayerView(p.id).legalActions).toContainEqual(choice);
    expect(m.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(true);
    expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
  }
});

it('restores a paid Military choice, revalidates the target and never charges twice', () => {
  let m = createMatchSession({...auth,startingMasterIds:referenceSevenMasters,seed:20260916,humanPlayerIds:humans});
  finishOpening(m);
  const s=m.state, r=s.abilityRuntime!;
  delete r.pendingDecision; r.responseWindows=[]; r.hostRequests=[];
  const p=s.players.find(p=>p.masterCardId==='master.maiya')!;
  p.locationId='recon';p.mana=6;s.round.activePhase='advance';s.round.prioritySeat=p.seat;
  const source=s.cards.find(c=>c.controllerPlayerId===p.id&&c.definitionId==='master.maiya.skill.military')!;
  const cmd=m.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'military.attach-support-shot'});
  expect(cmd.ok,JSON.stringify(cmd.rejection)).toBe(true);
  const decision=m.state.abilityRuntime!.pendingDecision!;
  const money=()=>m.state.players.find(x=>x.id===p.id)!.mana;
  const receipts=()=>m.state.abilityRuntime!.events.filter(e=>e.type==='mana_paid'&&e.sourceCardId===source.instanceId);
  expect(money()).toBe(4); expect(receipts()).toHaveLength(1);
  m.state.players.find(x=>x.id===p.id)!.mana=0; // A paid continuation may finish without funds.
  m=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);
  const choose={type:'choose_target' as const,decisionId:decision.id,selectedIds:[decision.candidates[0]!]};
  expect(m.dispatchPlayerAction(p.id,{...choose,selectedIds:['not-an-offered-target']}).ok).toBe(false);
  const settled=m.dispatchPlayerAction(p.id,choose);
  expect(settled.ok,JSON.stringify(settled.rejection)).toBe(true);
  expect(m.dispatchPlayerAction(p.id,choose).ok).toBe(false);
  expect(money()).toBe(0); expect(receipts()).toHaveLength(1);
});