import { expect, it } from 'vitest';
import { active, createPostOpeningSession, dispatch, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const servant = 'servant.danzou';
const sourceDef = servant + '.skill.sc-danzou-3';

it.each([true, false])('attributes actual native Presence defeat, never its declined offer (%s)', (commit) => {
  const m = createPostOpeningSession({ seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
    startingServantIds: [servant, ...referenceSevenServants.slice(1)] });
  const s = m.state;
  Object.assign(s.round, { activePhase:'battle', prioritySeat:1 });
  s.eventPlacements=[]; s.currentSituationModifiers=[];
  for (const p of s.players) { p.locationId = ['p1','p2','p3'].includes(p.id) ? 'shinto' : 'magic_workshop'; p.vp=20; }
  const source = s.cards.find(c=>c.definitionId===sourceDef&&c.ownerPlayerId==='p1')!;
  active(m,source.instanceId);
  // Three native participants at the battle-entry checkpoint, with clear Power ordering.
  for (const [player,count] of [['p2',4],['p3',1]] as const) {
    const pool=s.cards.filter(c=>c.ownerPlayerId===player&&['deck','hand'].includes(c.zone));
    for (const c of pool.slice(0,count)) { c.definitionId='basic.strength.5'; active(m,c.instanceId); }
  }
  const p1Attack=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;
  p1Attack.definitionId='basic.strength.5';active(m,p1Attack.instanceId);
  const settle=()=> (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  settle();
  const actions=m.getPlayerView('p1').legalActions;
  const response=actions.find(a=>a.type==='resolve_response'&&a.cardInstanceId===source.instanceId);
  expect(response).toBeDefined();
  if (!response || response.type!=='resolve_response') throw new Error('No actual Presence response');
  const action=commit?response:actions.find(a=>a.type==='decline_this_window');
  expect(action).toBeDefined();
  dispatch(m,'p1',action!);
  if (!m.battleHistory.some(b=>b.battlefieldId==='shinto')) settle();
  const battle=m.battleHistory.find(b=>b.battlefieldId==='shinto')!;
  expect(battle).toBeDefined();
  expect(battle.presenceConcealmentDefeatedPlayerIds??[]).toEqual(commit?['p2']:[]);
  for (const viewer of ['p1','p2','spectator:p07']) {
    const view=m.projectToClientState(viewer);
    const facts = view.logs.flatMap(log=>(log.payload?.automaticFacts??[]) as Array<{source?:{id?:string;abilityId?:string};playerId?:string;change?:{kind?:string}}>)
      .filter(f=>f.change?.kind==='defeat' && f.source?.id===source.instanceId && f.source.abilityId===response.abilityId);
    expect.soft(facts.map(f=>f.playerId),viewer).toEqual(commit?['p2']:[]);
    const visuals=view.recentVisualEvents.filter(e=>e.kind==='effect_defeat_timing' && e.actorPlayerId==='p1');
    expect(visuals.map(e=>e.targetPlayerIds)).toEqual(commit?[['p2']]:[]);
  }
});
