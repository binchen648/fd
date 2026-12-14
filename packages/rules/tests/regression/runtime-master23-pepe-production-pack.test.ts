import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, projectAbilityState } from '../../src/ability/interpreter';
import { currentIndiaCycle, indiaEventDefinition } from '../../src/ability/peperoncino-era-cycle';

it('admits Peperoncino from the actual default pack without mixing India cards into the opening deck',()=>{
  const master='master.peperoncino';
  const auth={persistenceSecret:'pepe-admission',persistenceScope:'pepe-admission'};
  const seats=['p1','p2','p3','p4','p5','p6','p7'];
  const servants=Object.entries(pack.rules.decks).filter(([,deck])=>deck.length===12).slice(0,7).map(([id])=>id);
  const masters=[master,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
  expect(pack.masters.map(m=>m.id)).toContain(master);
  const m=new MatchSession({...auth,seed:4,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
  for(let n=0;n<32;n++){
    const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)break;
    const result=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(result.ok).toBe(true);
  }
  const p=m.state.players.find(q=>q.masterCardId===master)!;
  const opponent=m.state.players.find(q=>q.id!==p.id)!;
  expect(m.state.players).toHaveLength(7);
  expect(m.state.eventDeck?.some(id=>indiaEventDefinition(id))).toBe(false);
  expect(m.state.cards.some(c=>c.ownerPlayerId===p.id&&c.definitionId===master+'.skill.s2'&&c.zone==='skill')).toBe(true);
  advanceAbilityPhase(m.state,'preparation',m.state.round.roundNumber);
  expect(currentIndiaCycle(m.state)?.cards).toHaveLength(10);
  const projected=projectAbilityState(m.state,opponent.id).players.find(q=>q.id===p.id);
  expect(projected?.tokens?.find(t=>t.id==='peperoncino.india.size')).toMatchObject({visibility:'public',stacks:0});
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect(currentIndiaCycle(restored.state)?.cards).toHaveLength(10);
});
