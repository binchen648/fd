import { expect, it } from 'vitest';
import { createPostOpeningSession, humans, playPair, dispatch, choose } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';

const auth={persistenceSecret:'p05-billy-red-test',persistenceScope:'p05-billy'};
const id='servant.billy.skill.sc-billy-3';
const abilityId='sc-billy-3.quick-draw';

it('offers Billy Quick Draw free first and only when its one-mana repeat is payable',()=>{
  const session=createPostOpeningSession({...auth,seed:20260907,humanPlayerIds:humans,
    startingServantIds:['servant.billy','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  const state=session.state;
  const source=state.cards.find(c=>c.definitionId===id)!;
  const owner=source.ownerPlayerId;
  state.eventPlacements=[]; state.currentSituationModifiers=[];
  for(const p of state.players){
    p.mana=12;
    p.locationId=p.id===owner?'miyama_town':'magic_workshop';
  }
  advanceAbilityPhase(state,'action');
  state.round.prioritySeat=state.players.find(p=>p.id===owner)!.seat;
  dispatch(session,owner,{type:'skip_normal_move'});
  playPair(session,owner,source.instanceId);
  const mana=(match=session)=>match.state.players.find(p=>p.id===owner)!;
  const offered=(match=session)=>match.getPlayerView(owner).legalActions.some(a=>
    a.type==='activate_ability'&&a.cardInstanceId===source.instanceId&&a.abilityId===abilityId);
  const use={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId};
  const chooseAttack=()=>{
    const target=session.getPlayerView(owner).pendingDecision!.candidates[0]!;
    expect(target).toBeTruthy();
    choose(session,owner,[target]);
    expect(state.cards.find(c=>c.instanceId===target)?.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState[target]?.faceDown).toBe(true);
  };
  mana().mana=0;
  expect(offered()).toBe(true);
  dispatch(session,owner,use);
  chooseAttack();
  expect(mana().mana).toBe(0);

  const noMana=restoreMatchSession(session.serializeSession(),auth);
  expect.soft(offered(noMana)).toBe(false);
  const before=noMana.state.abilityRuntime!.events.length;
  const rejected=noMana.dispatchPlayerAction(owner,use);
  expect.soft(rejected.ok).toBe(false);
  expect.soft(noMana.state.abilityRuntime?.pendingDecision).toBeUndefined();
  expect(mana(noMana).mana).toBe(0);
  expect.soft(noMana.state.abilityRuntime!.events).toHaveLength(before);

  mana().mana=1;
  expect(offered()).toBe(true);
  dispatch(session,owner,use);
  chooseAttack();
  expect(mana().mana).toBe(0);
});
