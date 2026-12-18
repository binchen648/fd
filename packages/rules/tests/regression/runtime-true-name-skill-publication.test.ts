import { expect, it } from 'vitest';
import { executeResolution, initializeActionTurns } from '../../src/index';
import { concealServantForRound } from '../../src/ability/owner-self-mechanics';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, humans, type Session } from '../acceptance/seven-roster-test-helpers';

const servant = 'servant.artoriac';
const release = servant + '.skill.sc-artoriac-1';
const auth = { persistenceSecret: 'true-name-skill-public-test-only', persistenceScope: 'true-name-skill-public' };
const players = ['p1','p2','spectator:true-name'];

function setup() {
  const session = createPostOpeningSession({...auth,seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true});
  const s = session.state;
  s.round.activePhase='action';
  s.round.prioritySeat=1;
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  for (const p of s.players) {p.locationId='shinto';p.mana=12;}
  initializeActionTurns(s);
  const all = s.cards.filter(c => c.ownerPlayerId==='p1' && c.zone==='skill' &&
    s.abilityRuntime!.pack.characters![servant]!.cardIds.includes(c.definitionId));
  expect(all.length).toBeGreaterThanOrEqual(3);
  return { session, all };
}

function publicIds(session: Session, viewer: string) {
  return session.projectToClientState(viewer).view.cards.filter(
    c => c.ownerPlayerId === 'p1' && c.publiclyVisible && c.definitionId !== undefined,
  ).map(c => c.instanceId);
}

function playRelease(session: Session, darkBuddy = false) {
  const s = session.state;
  const source = s.cards.find(c=>c.definitionId===release&&c.ownerPlayerId==='p1')!;
  const other = s.cards.find(c => c.ownerPlayerId==='p1' && c.zone==='hand' &&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  expect(other).toBeDefined();
  for (const command of [
    {type:'skip_normal_move'},
    {type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false},
    {type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:darkBuddy},
    {type:'confirm_staged_attack'},
  ] as const) {
    const out = session.dispatchPlayerAction('p1',command);
    expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
  }
  return other;
}

it('publishes the real servant skills after native release, and keeps them public after concealment and signed restore', () => {
  const {session,all}=setup();
  const s=session.state, ids=all.map(c=>c.instanceId);
  const publicBefore=all.find(c=>c.definitionId!==release)!;
  publicBefore.visibility={scope:'public'};
  const privateIds=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)).map(c=>c.instanceId);
  const masterIds=s.cards.filter(c=>c.ownerPlayerId==='p1'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='master_skill').map(c=>c.instanceId);
  for(const viewer of players) {
    expect(publicIds(session,viewer).filter(id=>ids.includes(id))).toEqual([publicBefore.instanceId]);
  }
  const dark = playRelease(session,true);
  expect(s.abilityRuntime!.revealedServants).toContain('p1');
  expect(s.abilityRuntime!.events.some(e=>e.type==='servant_package_revealed'&&e.playerId==='p1')).toBe(true);
  for(const viewer of players){
    expect(publicIds(session,viewer).filter(id=>ids.includes(id)).sort()).toEqual(ids.sort());
    expect(publicIds(session,viewer).some(id=>privateIds.includes(id)||masterIds.includes(id))).toBe(false);
  }
  for(const v of ['p2','spectator:true-name']){
    expect(session.projectToClientState(v).view.cards.some(c=>c.instanceId===dark.instanceId)).toBe(false);
  }
  for(const c of s.cards.filter(c=>ids.includes(c.instanceId)&&c.zone==='skill'&&c.instanceId!==publicBefore.instanceId)){
    expect(c.visibility.scope).toBe('owner_only');
    expect(s.abilityRuntime!.cardState[c.instanceId]?.active).not.toBe(true);
    expect(s.abilityRuntime!.cardState[c.instanceId]?.revealedByFaceUpPlay).not.toBe(true);
  }
  concealServantForRound(s,'p1');
  const restored=restoreMatchSession(session.serializeSession(),auth);
  for(const viewer of ['p2','spectator:true-name']){
    expect(restored.projectToClientState(viewer).view.players.find(x=>x.id==='p1')?.servantPackage).toBeUndefined();
    expect(publicIds(restored,viewer).filter(id=>ids.includes(id)).sort()).toEqual(ids);
    expect(restored.projectToClientState(viewer).view.cards.some(c=>c.instanceId===dark.instanceId)).toBe(false);
  }
  expect(publicIds(restored,'p1').filter(id=>ids.includes(id)).sort()).toEqual(ids);
  // A replacement not yet released does not inherit the old publication.
  restored.state.players[0]!.servantCardId='servant.artoria-alt';
  const replacement='servant.artoria-alt.skill.sc-artoria-alt-1';
  restored.state.cards.push({instanceId:'p1-'+replacement,definitionId:replacement,ownerPlayerId:'p1',controllerPlayerId:'p1',
    zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  expect(publicIds(restored,'spectator:true-name')).not.toContain('p1-'+replacement);
});

it('typed declaration publishes native skill slots but not copies or a controlled dark servant attack', () => {
  const {session,all}=setup();
  const s=session.state, dark=all.find(c=>c.definitionId!==release)!;
  const releaseCard=all.find(c=>c.definitionId===release)!;
  const copy={...releaseCard,instanceId:'generated:skill-copy',generatedBy:releaseCard.instanceId};
  s.cards.push(copy);
  dark.zone='attack_area';
  s.abilityRuntime!.cardState[dark.instanceId]={active:false,faceDown:true,playedRound:s.round.roundNumber};
  const result=executeResolution({state:s,controllerId:'p1',sourceCardId:releaseCard.instanceId,
    abilityId:'sc-artoriac-1.true-name-release',resolutionId:'native-reveal-fixture',causationId:'native-reveal',
    effects:[{id:'declare-true-name',type:'reveal_servant_package'}]});
  expect(result.results[0]?.status).toBe('applied');
  expect(result.emittedEvents.some(e=>e.type==='servant_package_revealed')).toBe(true);
  session.state=result.nextState;
  for(const viewer of players){
    const expected=all.filter(c=>c.instanceId!==dark.instanceId).map(c=>c.instanceId).sort();
    expect(publicIds(session,viewer).sort()).toEqual(expected);
    expect(publicIds(session,viewer)).not.toContain(copy.instanceId);
  }
  expect(session.projectToClientState('p2').view.cards.some(c=>c.instanceId===dark.instanceId)).toBe(false);
});

it('J05 uses the committed true-name reveal once in both public journal and visuals', () => {
  const {session}=setup();
  playRelease(session);
  for (const viewer of players) {
    const projection=session.projectToClientState(viewer);
    const facts=projection.logs.flatMap(log => log.payload?.tableJournal as Record<string,unknown>[] ?? []);
    expect(facts.filter(f => f.kind==='true_name_revealed')).toEqual([
      {kind:'true_name_revealed',actor:'p1'},
    ]);
    expect(projection.recentVisualEvents.filter(e=>e.kind==='true_name_revealed')).toMatchObject([
      {kind:'true_name_revealed',actorPlayerId:'p1',targetPlayerIds:['p1']},
    ]);
  }
});
