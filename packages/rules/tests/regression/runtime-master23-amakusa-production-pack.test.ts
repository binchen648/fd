import { expect, it } from 'vitest';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const owner = 'master.amakusa';
const bazett = 'master.bazett';
const auth = { persistenceSecret: 'fd-amakusa-production-acceptance', persistenceScope: 'amakusa-local-admission' };

it('uses the real production master pool, allocates Amakusa and leaves Bazett intact in the same signed seven-seat game', () => {
  expect(Object.values(content.rules.characters).filter(e => e.kind === 'master' && e.id === owner)).toHaveLength(1);
  const masters = ['master.alice',bazett,'master.kayneth','master.shinji','master.kiritsugu','master.maiya',owner];
  const servants = Object.entries(content.rules.decks).filter(([, deck]) => deck.length === 12).slice(0,7).map(([id])=>id);
  const session = createMatchSession({...auth,seed:72,preserveRosterOrder:true,startingMasterIds:masters,startingServantIds:servants,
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
  function checkRoles(projectedSession: typeof session) {
    for (const viewer of ['p1','p7','p2','spectator:observer']) {
      const view=projectedSession.getClientProjection(viewer).view;
      const roleTokens=(id:string)=>view.players.find(p=>p.id===id)?.tokens?.filter(t=>t.id.startsWith('amakusa.role.'));
      expect(roleTokens('p7')).toEqual([expect.objectContaining({id:'amakusa.role.leader',labelZh:'红队领袖',visibility:'public',relatedPlayerIds:['p1']})]);
      expect(roleTokens('p1')).toEqual([expect.objectContaining({id:'amakusa.role.vassal',labelZh:'神仆',visibility:'public'})]);
      expect(roleTokens('p1')?.[0]).not.toHaveProperty('relatedPlayerIds');
      expect(roleTokens('p2') ?? []).toEqual([]);
      for (const id of ['p1','p7']) {
        const raw = JSON.stringify(roleTokens(id));
        for (const internal of ['memberSeat','leaderSeat','everMember','pendingSeat','servant.','sourceCardId']) {
          expect(raw).not.toContain(internal);
        }
      }
    }
  }
  check(session.state);
  expect(session.state.players.find(p=>p.masterCardId===owner)?.id).toBe('p7');
  expect(session.state.players.find(p=>p.masterCardId==='master.alice')?.id).toBe('p1');
  checkRoles(session);
  const saved=session.serializeSession();
  expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
  const restored=restoreMatchSession(saved,auth);
  check(restored.state);
  checkRoles(restored);
  // An ended relationship is immediately absent without replaying or altering the previous signed state.
  restored.state.players.find(p=>p.id==='p1')!.status='eliminated';
  const view=restored.getClientProjection('spectator:observer').view;
  expect(view.players.find(p=>p.id==='p7')?.tokens?.find(t=>t.id==='amakusa.role.leader')?.relatedPlayerIds).toEqual([]);
  expect(view.players.find(p=>p.id==='p1')?.tokens?.some(t=>t.id==='amakusa.role.vassal') ?? false).toBe(false);

  // Projection-only fixture: each leader independently resolves active relations in its own seat context.
  const state=restored.state, flags=state.abilityRuntime!.structuredPlayerFlagsByPlayer!;
  const first=state.players.find(p=>p.id==='p7')!, second=state.players.find(p=>p.id==='p6')!;
  second.masterCardId=owner;
  (flags.p6??={})['amakusa.leaderSeat']=second.seat;
  (flags.p3??={})['amakusa.memberSeat']=second.seat;
  (flags.p4??={})['amakusa.memberSeat']=first.seat;
  (flags.p2??={})['amakusa.pendingSeat']=first.seat;
  const role=(id:string)=>restored.getClientProjection('spectator:observer').view.players.find(p=>p.id===id)
    ?.tokens?.find(t=>t.id==='amakusa.role.leader')?.relatedPlayerIds;
  expect(role('p6')).toEqual(['p3']);
  expect(role('p7')).toEqual(['p4']);
});
