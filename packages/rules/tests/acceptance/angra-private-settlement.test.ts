import { expect, it } from 'vitest';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { activate, active, createPostOpeningSession, humans, referenceSevenServants } from './seven-roster-test-helpers';

const auth = { persistenceSecret: 'angra-window-regression', persistenceScope: 'angra:private' };
function settlement(count: number, lose = false) {
  const m = createPostOpeningSession({ ...auth, seed: 63, preserveRosterOrder: true, humanPlayerIds: humans,
    startingServantIds: ['servant.angra', ...referenceSevenServants.slice(1)] });
  const s = m.state;
  advanceAbilityPhase(s, 'action', 7);
  s.round.prioritySeat = 1;
  s.eventPlacements = []; s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { closedLocations: [], cardPlayForbids: [] });
  const p = s.players.find(p => p.id === 'p1')!;
  p.locationId = 'miyama_town'; p.mana = 10;
  const source = s.cards.find(c => c.ownerPlayerId === p.id && c.definitionId === 'servant.angra.skill.sc-angra-1')!;
  active(m, source.instanceId);
  activate(m, p.id, source.instanceId, 'sc-angra-1.arm-for-battle-end');
  const pool = s.cards.filter(c => c.ownerPlayerId === p.id && ['deck', 'hand'].includes(c.zone));
  const basic = pool.filter(c => c.definitionId !== 'card.x-avenger');
  const hand = lose ? [pool.find(c => c.definitionId === 'card.x-avenger')!, ...basic.slice(0, count - 1)] : basic.slice(0,count);
  for (const c of pool) c.zone = hand.includes(c) ? 'hand' : 'deck';
  if (lose) for (const c of s.cards.filter(c => c.ownerPlayerId === 'p2' && ['deck','hand'].includes(c.zone))) active(m,c.instanceId);
  s.round.activePhase = 'battle'; s.round.startingSeat = 1; s.round.prioritySeat = 7;
  for (const x of s.players) { x.locationId = ['p1','p2'].includes(x.id) ? 'miyama_town' : 'magic_workshop'; x.vp = 16; }
  expect(m.passPriority('p7').ok).toBe(true);
  return { m, hand: hand.map(c=>c.instanceId) };
}
it.each([3,4])('auto-discards a complete %i-card hand without a chooser', count => {
  const {m,hand}=settlement(count);
  expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(m.state.cards.filter(c=>hand.includes(c.instanceId)).map(c=>c.zone)).toEqual(hand.map(()=>'discard'));
});
it.each([false,true])('projects and accepts exactly four own cards (restore=%s)', restore => {
  const {m,hand}=settlement(6);
  const session=restore ? restoreMatchSession(m.serializeSession(),auth) : m;
  const d=session.state.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toEqual(hand);
  for(const view of [session.getPlayerView('p1'),session.projectToClientState('p1').view]) {
    expect(view.pendingDecision).toMatchObject({candidates:hand,min:4,max:4});
    expect(view.legalActions).toContainEqual(expect.objectContaining({type:'choose_target',decisionId:d.id,candidates:hand,min:4,max:4}));
  }
  for (const viewer of ['p2', 'spectator:angra']) {
    const projection = session.projectToClientState(viewer);
    expect(projection.view.pendingDecision?.candidates ?? []).toEqual([]);
    expect(projection.view.legalActions.some(a => a.type === 'choose_target' && a.decisionId === d.id)).toBe(false);
    const payload = JSON.stringify(projection);
    for (const id of hand) expect(payload).not.toContain(JSON.stringify(id));
  }
  const choose=(actor:string,ids:string[])=>session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:ids}).ok;
  expect(choose('p2',hand.slice(0,4))).toBe(false);
  expect(choose('p1',hand.slice(0,3))).toBe(false);
  expect(choose('p1',hand.slice(0,4))).toBe(true);
  expect(choose('p1',hand.slice(0,4))).toBe(false);
});
it('only offers a real winner after discarding Avenger on a loss',()=>{
  const {m}=settlement(4,true);
  const d=m.state.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('angra-verg-winner');
  expect(d.candidates).toEqual(['p2']);
  expect(m.getPlayerView('p1').pendingDecision?.candidates).toEqual(['p2']);
  expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({type:'choose_target',candidates:['p2']}));
});
