import { expect, it } from 'vitest';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const owner = 'master.amakusa';
const bazett = 'master.bazett';
const auth = { persistenceSecret: 'fd-amakusa-production-acceptance', persistenceScope: 'amakusa-local-admission' };

it('uses the real production master pool, allocates Amakusa and leaves Bazett intact in the same signed seven-seat game', () => {
  expect(Object.values(content.rules.characters).filter(e => e.kind === 'master' && e.id === owner)).toHaveLength(1);
  const masters = [owner,bazett,'master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
  const servants = Object.entries(content.rules.decks).filter(([, deck]) => deck.length === 12).slice(0,7).map(([id])=>id);
  const session = createMatchSession({...auth,seed:72,startingMasterIds:masters,startingServantIds:servants,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  for(let i=0;i<24;i++){
    const rt=session.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
    if(!d&&!w)break;
    const result=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  function check(state: typeof session.state) {
    expect(state.players.map(p=>p.masterCardId).sort()).toEqual([...masters].sort());
    const seats=[...state.players].sort((a,b)=>a.seat-b.seat), leader=seats.find(p=>p.masterCardId===owner)!;
    const member=seats[(seats.indexOf(leader)+1)%7]!;
    const sword=seats.find(p=>p.masterCardId===bazett)!;
    expect(state.ruleOverrides?.logicalDayByPlayer?.[sword.id]).toBe(1);
    expect(state.abilityRuntime!.structuredPlayerFlagsByPlayer?.[member.id]?.['amakusa.memberSeat']).toBe(leader.seat);
    const skills=state.cards.filter(c=>c.ownerPlayerId===leader.id&&c.definitionId.startsWith(owner+'.skill.'));
    expect(skills.map(c=>c.definitionId).sort()).toEqual(['s1','s1a','s2','s3'].map(k=>owner+'.skill.'+k).sort());
    expect(state.abilityRuntime!.pack.cards[owner+'.skill.ascension']).toBeDefined();
    const seal=state.cards.find(c=>c.ownerPlayerId===leader.id&&c.definitionId===owner+'.command-spell');
    expect(seal).toBeDefined();
    expect(state.abilityRuntime!.pack.cards[seal!.definitionId]!.abilities.map(a=>a.id).sort()).toEqual([
      'command-spell.free-move','command-spell.gain-mana','command-spell.power-victory',
    ]);
  }
  check(session.state);
  const saved=session.serializeSession();
  expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
  check(restoreMatchSession(saved,auth).state);
});
