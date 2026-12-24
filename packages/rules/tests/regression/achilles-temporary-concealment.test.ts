import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { advanceAbilityPhase, processAbilityEvent, loadAuthoringJson, executeResolution, initializeActionTurns } from '../../src/index';
import { active, activate, choose, fixture, createPostOpeningSession, humans, referenceSevenServants, playPair, dispatch } from '../acceptance/seven-roster-test-helpers';

import { restoreMatchSession } from '../../src/match-session';
import { isProtectedFromOpponentEffects } from '../../src/ability/interpreter';
import { concealServantForRound, hasTemporaryServantConcealment, blocksServantRevealByConcealment } from '../../src/ability/owner-self-mechanics';

const auth = { persistenceSecret: 'concealment-test-only', persistenceScope: 'achilles-concealment' };
const blueSky = 'servant.achilles.skill.sc-achilles-2';
const heel = 'servant.achilles.skill.sc-achilles-1';
const battleAbility = 'sc-achilles-1.gale-advance';

function loss(session: ReturnType<typeof fixture>['session'], playerId: string, id: string) {
  const opponent = session.state.players.find(p => p.id !== playerId)!;
  const player = session.state.players.find(p => p.id === playerId)!;
  const battleId = 'battle-phase:' + session.state.round.roundNumber + ':battle:' + id;
  processAbilityEvent(session.state, {
    id: battleId + ':loss:' + playerId, type: 'after_controller_loses_battle',
    playerId, battlePhaseResolutionId: 'battle-phase:' + session.state.round.roundNumber,
    battleId, resultId: battleId + ':result', battlefieldId: player.locationId!,
    battleParticipantIds: [playerId, opponent.id], battleResult: { winners: [opponent.id], loserIds: [playerId] },
  });
}

function setup(publicBefore: boolean, signed = false) {
  const { session, playerId, sourceId } = signed ? formalFixture('servant.achilles',blueSky) : fixture(blueSky);
  const state = session.state;
  const owner = state.players.find(p => p.id === playerId)!;
  expect(owner.servantCardId).toBe('servant.achilles');
  const spectator = 'spectator:achilles-conceal';
  const opponent = state.players.find(p => p.id !== playerId)!;
  const viewers = [opponent.id, spectator];
  const heelCard = state.cards.find(c => c.ownerPlayerId === playerId && c.definitionId === heel)!;
  const ids = () => viewers.map(viewer => session.projectToClientState(viewer).view.players.find(p => p.id === playerId)?.servantPackage?.id);
  const publicHeel = () => viewers.map(viewer => session.projectToClientState(viewer).view.cards.some(c => c.instanceId === heelCard.instanceId && c.publiclyVisible));
  expect(ids()).toEqual([undefined, undefined]);
  if (publicBefore) {
    state.round.activePhase = 'battle';
    loss(session, playerId, 'prior-loss');
    expect(ids()).toEqual(['servant.achilles', 'servant.achilles']);
    expect(publicHeel()).toEqual([true, true]);
    state.round.activePhase = 'action';
  }
  // Bounded active NP fixture; all definitions and physical instances are the real production pack.
  active(session, sourceId);
  const manaBefore = owner.mana;
  activate(session, playerId, sourceId, 'sc-achilles-2.blue-sky');
  expect(session.getPlayerView(playerId).pendingDecision?.candidates).toContain('hide_true_name');
  choose(session, playerId, ['hide_true_name']);
  expect(session.state.players.find(p => p.id === playerId)!.mana).toBe(manaBefore - 3);
  expect(ids()).toEqual([undefined, undefined]);
  expect(session.state.abilityRuntime!.revealedServants).not.toContain(playerId);
  if (publicBefore) expect(publicHeel()).toEqual([true, true]);
  return { session, playerId, heelCard, ids, publicHeel };
}

describe('Achilles Blue Sky temporary true-name concealment', () => {
  it.each([true, false])('restores prior public identity at next round only if previously public (%s)', publicBefore => {
    const { session, ids, publicHeel } = setup(publicBefore);
    advanceAbilityPhase(session.state, 'round_start', session.state.round.roundNumber + 1);
    expect(ids()).toEqual(publicBefore ? ['servant.achilles', 'servant.achilles'] : [undefined, undefined]);
    if (publicBefore) expect(publicHeel()).toEqual([true,true]);
  });

  it.each([true, false])('allows a later forced battle-loss reveal and does not hide it again (%s)', publicBefore => {
    const { session, playerId, heelCard, ids } = setup(publicBefore);
    const s = session.state;
    s.round.activePhase = 'battle';
    const opponent = s.players.find(p => p.id !== playerId)!;
    opponent.locationId = s.players.find(p => p.id === playerId)!.locationId;
    expect(session.getPlayerView(playerId).legalActions).toContainEqual({ type: 'activate_ability', cardInstanceId: heelCard.instanceId, abilityId: battleAbility });
    loss(session, playerId, 'current-loss');
    expect(ids()).toEqual(['servant.achilles', 'servant.achilles']);
    expect(hasTemporaryServantConcealment(s,playerId)).toBe(false);
    advanceAbilityPhase(s, 'round_start', s.round.roundNumber + 1);
    expect(ids()).toEqual(['servant.achilles', 'servant.achilles']);
  });
});

describe('formal concealment effect schema', () => {
  function archive() {
    return JSON.parse(readFileSync('data/authoring/servants/servant.achilles.json','utf8'));
  }
  function hideNode(raw: ReturnType<typeof archive>) {
    return raw.cards.find((card: {id:string}) => card.id === blueSky).abilities[0].effects[0].branches[2].then[1];
  }
  it('accepts the official duration in the branch', () => {
    const loaded = loadAuthoringJson(archive());
    expect(loaded.cards[blueSky]!.abilities.find(a => a.id === 'sc-achilles-2.blue-sky')?.execution.mode).toBe('automatic');
  });
  it.each([{ duration: 'forever' }, { extra: true }])('rejects malformed nested concealed-name shape %j', fields => {
    const raw = archive();
    Object.assign(hideNode(raw), fields);
    const loaded = loadAuthoringJson(raw);
    expect(loaded.cards[blueSky]!.abilities.find(a => a.id === 'sc-achilles-2.blue-sky')?.execution.mode).toBe('unsupported');
  });
});
function formalFixture(servant: string, cardId: string) {
  const startingServantIds = [servant,...referenceSevenServants.filter(id => id !== servant).slice(0,6)];
  const session = createPostOpeningSession({ ...auth, startingServantIds, preserveRosterOrder:true, humanPlayerIds:humans, seed:20261224 });
  const s=session.state, playerId='p1';
  expect(s.players[0]!.servantCardId).toBe(servant);
  s.round.activePhase='action';
  s.round.prioritySeat=1;
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  for(const p of s.players) {p.mana=15;p.vp=10;p.locationId='magic_workshop';}
  s.players[0]!.locationId='miyama_town';
  s.players[1]!.locationId='miyama_town';
  initializeActionTurns(s);
  dispatch(session,playerId,{type:'skip_normal_move'});
  const source=s.cards.find(c=>c.ownerPlayerId===playerId&&c.definitionId===cardId)!;
  expect(source).toBeDefined();
  return {session,playerId,sourceId:source.instanceId};
}

function typedReveal(session: ReturnType<typeof fixture>['session'], sourceId: string, id: string) {
  const result=executeResolution({
    state:session.state, controllerId:'p1', sourceCardId:sourceId,
    abilityId:id, resolutionId:id, causationId:id,
    effects:[{id:'reveal',type:'reveal_servant_package'}],
  });
  session.state=result.nextState;
  return result.results[0]?.status;
}

describe('shared concealment lifecycle and compatibility', () => {
  it('preserves prior public identity through repeated temporary hiding and signed restore, without granting immunity', () => {
    const {session,playerId,ids}=setup(true,true);
    const s=session.state;
    const opponent=s.players.find(p=>p.id!==playerId)!;
    opponent.locationId=s.players.find(p=>p.id===playerId)!.locationId;
    expect(hasTemporaryServantConcealment(s,playerId)).toBe(true);
    expect(blocksServantRevealByConcealment(s,playerId)).toBe(false);
    expect(isProtectedFromOpponentEffects(s,playerId,opponent.id)).toBe(false);
    // This is the shared write contract, not a second legal use of the same phase ability.
    concealServantForRound(s,playerId,'allow');
    expect(ids()).toEqual([undefined,undefined]);
    const restored=restoreMatchSession(session.serializeSession(),auth);
    expect(hasTemporaryServantConcealment(restored.state,playerId)).toBe(true);
    expect(blocksServantRevealByConcealment(restored.state,playerId)).toBe(false);
    for(const viewer of [opponent.id,'spectator:achilles-conceal']){
      const view=restored.projectToClientState(viewer).view;
      expect(view.players.find(p=>p.id===playerId)?.servantPackage).toBeUndefined();
      expect(view.cards.some(c=>c.ownerPlayerId===playerId&&c.definitionId===heel&&c.publiclyVisible)).toBe(true);
    }
    advanceAbilityPhase(restored.state,'round_start',restored.state.round.roundNumber+1);
    expect(restored.state.abilityRuntime!.revealedServants).toContain(playerId);
    expect(hasTemporaryServantConcealment(restored.state,playerId)).toBe(false);
  });

  it('allows a legal formal card declaration through ordinary temporary concealment',()=>{
    const {session,playerId,sourceId}=formalFixture('servant.artoriac','servant.artoriac.skill.sc-artoriac-1');
    // Set up the same shared policy to exercise the other (card declaration) reveal consumer.
    concealServantForRound(session.state,playerId,'allow');
    expect(blocksServantRevealByConcealment(session.state,playerId)).toBe(false);
    playPair(session,playerId,sourceId);
    expect(session.state.abilityRuntime!.revealedServants).toContain(playerId);
    expect(hasTemporaryServantConcealment(session.state,playerId)).toBe(false);
    advanceAbilityPhase(session.state,'round_start',session.state.round.roundNumber+1);
    expect(session.state.abilityRuntime!.revealedServants).toContain(playerId);
  });

  it('keeps the real Siegfried cloak blocking true-name release and protecting the same location through round end',()=>{
    const {session,playerId,sourceId}=formalFixture('servant.siegfried','servant.siegfried.skill.sc-siegfried-1');
    expect(typedReveal(session,sourceId,'prior-name')).toBe('applied');
    active(session,sourceId);
    activate(session,playerId,sourceId,'sc-siegfried-1.invisibility-cloak');
    expect(blocksServantRevealByConcealment(session.state,playerId)).toBe(true);
    expect(isProtectedFromOpponentEffects(session.state,playerId,'p2')).toBe(true);
    expect(typedReveal(session,sourceId,'blocked-name')).toBe('no_op');
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(playerId);
    advanceAbilityPhase(session.state,'round_start',session.state.round.roundNumber+1);
    expect(session.state.abilityRuntime!.revealedServants).toContain(playerId);
    expect(blocksServantRevealByConcealment(session.state,playerId)).toBe(false);
    expect(isProtectedFromOpponentEffects(session.state,playerId,'p2')).toBe(false);
  });

  it.each([
    ['servant.hassan','servant.hassan.skill.sc-hassan-2',undefined],
    ['servant.mordred','servant.mordred.skill.sc-mordred-1','servant.mordred.skill.sc-mordred-1.hide-name'],
  ])('keeps official %s ordinary hiding permanent', (servant,cardId,phaseAbility) => {
    const {session,playerId,sourceId}=formalFixture(servant!,cardId!);
    expect(typedReveal(session,sourceId,'prior-permanent')).toBe('applied');
    if(phaseAbility) {
      active(session,sourceId);
      activate(session,playerId,sourceId,phaseAbility);
    } else playPair(session,playerId,sourceId);
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(playerId);
    expect(hasTemporaryServantConcealment(session.state,playerId)).toBe(false);
    advanceAbilityPhase(session.state,'round_start',session.state.round.roundNumber+1);
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(playerId);
  });
});