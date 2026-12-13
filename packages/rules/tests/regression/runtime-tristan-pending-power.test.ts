import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { loadAuthoringJson } from '../../src/ability/loader';
import { calculateCardPower, initializeAbilityRuntime } from '../../src/ability/interpreter';
import { deriveBattleParticipantsFromState, projectCurrentPlayerPowers } from '../../src/core/combat-resolver';
import { restoreTrustedAuthoringFixtureSession } from '../trusted-authoring-fixture';

const archive = JSON.parse(readFileSync('packages/rules/tests/fixtures/b-tristan-2551e8f2.json', 'utf8'));
const originalId = 'servant.tristan.skill.sc-tristan-2';

function setup(){
 let session=createMatchSession({seed:20260907,startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants}),s=session.state,canonical=s.abilityRuntime!.pack;
 const loaded=loadAuthoringJson(archive);expect(loaded.report).toEqual([]);
 const fixtures=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.copy-x',name:'disclosed copy host',class:'Archer',cards:[
  {id:'fixture.material',name:'consumer discard',cardType:'basic_attack',cardFace:{cost:0,basePower:1,attributes:['迅捷']},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities:[]}
 ]});expect(fixtures.report).toEqual([]);
 s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.locationId=p.id==='p1'?'shinto':'miyama_town';p.mana=20;}
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...canonical,cards:{...canonical.cards,...loaded.cards,...fixtures.cards}});
 s.round.activePhase='action';s.round.prioritySeat=1;
 s.cards.push({instanceId:'original',definitionId:originalId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 for(let i=0;i<3;i++)s.cards.push({instanceId:'discard-'+i,definitionId:'fixture.material',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'discard',visibility:{scope:'public'}});
 session=restoreTrustedAuthoringFixtureSession(session.serializeSession());
 session.state.players.find(p=>p.id==='p2')!.locationId='shinto';
 expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
 // The native paid batch consumer initializes the original. Its initial
 {
  const r=session.dispatchPlayerAction('p1',{type:'play_card',cardInstanceId:'original',faceDown:false});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  expect(r.view.players.find(p=>p.id==='p1')!.totalPower).toBeUndefined();
  expect(projectCurrentPlayerPowers(session.state,['p2']).p2).toBe(0);
  const waiting=session.getState();expect(session.getPlayerView('p1').pendingDecision!.candidates).toEqual(expect.arrayContaining(['discard-0','discard-1','discard-2']));expect(session.getState()).toEqual(waiting);
  expect(()=>deriveBattleParticipantsFromState(session.state,'shinto')).toThrow('Stored card value is unavailable');
  const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());expect(restored.getPlayerView('p2').players.find(p=>p.id==='p1')!.totalPower).toBeUndefined();
  session=restored;
 }
 {
  const d=session.state.abilityRuntime!.pendingDecision!;
  {const before=session.getState();expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['host']}).ok).toBe(false);expect(session.getState()).toEqual(before);}
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['discard-0','discard-1','discard-2']}).ok).toBe(true);
  {const done=session.getState();expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['discard-0']}).ok).toBe(false);expect(session.getState()).toEqual(done);}
 }
 return session;
}
it('keeps the original Tristan paid play and restored target choice usable while its printed power is pending', () => {
  const session = setup();
  expect(calculateCardPower(session.state, 'original').value).toBe(5);
  expect(session.getPlayerView('p2').players.find(player => player.id === 'p1')?.totalPower).toBe(5);
  expect(session.state.players.find(player => player.id === 'p1')?.mana).toBe(18);
});

it.each(['missing', 'wrong-phase', 'limited'])('rejects printed power with %s initialization', (variant) => {
  const modified = structuredClone(archive);
  const source = modified.cards.find((card: { id: string }) => card.id === originalId);
  const initializer = source.abilities[0];
  if (variant === 'missing') initializer.activation.trigger = 'after_controller_loses_battle';
  if (variant === 'wrong-phase') initializer.activation.phase = 'combat';
  if (variant === 'limited') initializer.limit = { type: 'per_game', uses: 1 };
  expect(loadAuthoringJson(modified).report).toContainEqual(expect.objectContaining({
    cardId: originalId, path: 'cardFace.basePower.formula', status: 'unsupported',
  }));
});
