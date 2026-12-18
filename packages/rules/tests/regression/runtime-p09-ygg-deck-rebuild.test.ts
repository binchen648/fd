import { expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { activate, createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

const role='master.caules-yggdmillennia';
const auth={persistenceSecret:'p09-ygg-deck',persistenceScope:'p09-ygg-deck'};
const viewers=['p1','p2','spectator:p09'];

function facts(m:Session, viewer:string) {
  return m.projectToClientState(viewer).logs.flatMap(l=>(l.payload?.automaticFacts??[]) as Record<string,unknown>[])
    .filter(f=>(f.change as {kind?:string}|undefined)?.kind==='deck_rebuild');
}

it('records a native exact-deck rebuild once without disclosing the fresh cards', () => {
  let m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,...auth,
    startingMasterIds:[role,...referenceSevenMasters.slice(1)],
    startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
  const owner=m.state.players.find(p=>p.id==='p1')!;
  expect(owner.masterCardId).toBe(role);
  m.state.round.activePhase='action';
  m.state.round.prioritySeat=owner.seat;
  const source=m.state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  activate(m,owner.id,source.instanceId,'sc-shakespeare-2.role-reversal');
  const asc=m.state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===role+'.skill.ascension')!;
  expect(asc.generatedBy).toBe(source.instanceId);
  expect(m.state.abilityRuntime!.pendingExactDeckRebuilds).toHaveLength(1);
  for(const viewer of viewers) expect(facts(m,viewer)).toEqual([]);
  m=restoreMatchSession(m.serializeSession(),auth);
  const oldPublic=m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;
  expect(oldPublic).toBeDefined();
  oldPublic.zone='discard'; oldPublic.visibility={scope:'public'};
  const oldPrivate=m.state.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&c.visibility.scope!=='public').map(c=>c.instanceId);
  m.state.round.activePhase='round_end';
  m.runUntilHumanInputOrStop();
  expect(m.state.round.roundNumber).toBe(2);
  expect(m.state.abilityRuntime!.pendingExactDeckRebuilds).toHaveLength(0);
  const fresh=m.state.cards.filter(c=>c.ownerPlayerId===owner.id&&c.generatedBy===asc.instanceId);
  expect(fresh).toHaveLength(12);
  expect(m.state.abilityRuntime!.events).toContainEqual(expect.objectContaining({type:'exact_deck_rebuilt',playerId:'p1',movedCount:12}));

  const resumed=restoreMatchSession(m.serializeSession(),auth);
  resumed.runUntilHumanInputOrStop();
  expect(resumed.state.cards.filter(c=>c.generatedBy===asc.instanceId)).toHaveLength(12);
  for(const viewer of viewers){
    const view=m.projectToClientState(viewer);
    const actual=facts(m,viewer);
    expect.soft(actual,viewer).toHaveLength(1);
    expect.soft(actual[0],viewer).toMatchObject({playerId:'p1',audience:'public',change:{kind:'deck_rebuild',count:12}});
    if(actual[0]) expect(['preparation','cleanup']).toContain(actual[0].stage);
    expect(facts(resumed,viewer)).toEqual(actual);
    for(const id of oldPrivate) expect(JSON.stringify(actual)).not.toContain(id);
    for(const live of [m,resumed]) {
      const raw=JSON.stringify(live.projectToClientState(viewer));
      expect.soft(raw,viewer).toContain(oldPublic.instanceId);
      for(const id of oldPrivate) expect.soft(raw.includes(id),viewer+':'+id).toBe(viewer==='p1');
    }
    for(const c of fresh) {
      expect(JSON.stringify(actual)).not.toContain(c.instanceId);
      expect(JSON.stringify(actual)).not.toContain(c.definitionId);
      if(viewer!=='p1') {
        expect(JSON.stringify(view)).not.toContain(c.instanceId);
        expect(JSON.stringify(resumed.projectToClientState(viewer))).not.toContain(c.instanceId);
      }
    }
  }
});
