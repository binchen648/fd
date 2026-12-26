import { expect, it } from 'vitest';
import { advanceAbilityPhase, getLegalActions, initializeActionTurns } from '../../src/ability/interpreter';
import {
  readCommittedPhaseObligationEvidence, type CommittedPhaseDeclarationId,
} from '../../src/ability/committed-phase-obligation-evidence';
import { restoreMatchSession } from '../../src/match-session';
import {
  choose, createPostOpeningSession, dispatch, humans, playPair, referenceSevenMasters,
  referenceSevenServants, type Session,
} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'committed-phase-obligation-evidence',persistenceScope:'committed-phase-obligation-evidence'};
const claw='servant.jaguarman.skill.sc-jaguarman-3', pull='sc-jaguarman-3.pull';
const sword='master.rin.skill.ascension', gain='rin.ascension.gain-spent-mana';
const secondBlade='servant.sasaki.skill.sc-sasaki-2';

function setup(rin:boolean) {
  const servant=rin?'servant.shakespeare':'servant.jaguarman';
  const master=rin?'master.rin':referenceSevenMasters[0];
  const m=createPostOpeningSession({...auth,seed:20261225,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:[master,...referenceSevenMasters.filter(id=>id!==master).slice(0,6)],
    startingServantIds:[servant,'servant.sasaki','servant.astolfo',...referenceSevenServants.filter(id=>id!==servant).slice(0,4)]});
  // Bounded round fixture, but all tested sources are played and declared by
  // real commands using the unmodified production definitions.
  const s=m.state;
  Object.assign(s.round,{roundNumber:3,activePhase:'action',prioritySeat:1,startingSeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],currentSituationIsClimax:false,terrainAssignments:{}});
  for(const p of s.players){p.locationId=!rin&&p.id==='p3'?'shinto':'miyama_town';p.mana=20;p.vp=20;}
  initializeActionTurns(s);
  if(rin) {
    const provider=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='skill'&&
      s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension')))!;
    const ability=s.abilityRuntime!.pack.cards[provider.definitionId]!.abilities.find(a=>
      a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
    dispatch(m,'p1',{type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:ability.id});
  }
  const id=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===(rin?sword:claw))!.instanceId;
  dispatch(m,'p1',{type:'skip_normal_move'});playPair(m,'p1',id);
  expect(s.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({
    instanceId:id,playerId:'p1',round:s.round.roundNumber,faceDown:false,
  }));
  return {m,id,round:s.round.roundNumber};
}

function evidence(m:Session,id:string,abilityId:CommittedPhaseDeclarationId) {
  const s=m.state, source=s.cards.find(c=>c.instanceId===id)!;
  // Snapshot the ephemeral view for comparison across commands/checkpoints.
  return structuredClone(readCommittedPhaseObligationEvidence(s.abilityRuntime!,s.round.roundNumber,source,abilityId));
}

function restore(m:Session) {
  const snapshot=m.serializeSession();
  expect(snapshot.deferredRuntimeStateSeal).toBeDefined();
  return restoreMatchSession(snapshot,auth);
}

function battle(m:Session) {
  advanceAbilityPhase(m.state,'battle');
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
}

it('reads the committed Claw declaration but not a completed obligation until the real target selection resolves',()=>{
  let {m,id,round}=setup(false);
  // Probe the real play facts through an isolated runtime copy. Creating the
  // reader, testing the terminal marker and checking declaration metadata must
  // not touch the attack ledger before the policy reaches the identity check.
  const r=m.state.abilityRuntime!, source=m.state.cards.find(c=>c.instanceId===id)!;
  const probe={...r};let playReads=0;
  Object.defineProperty(probe,'attackPlayFacts',{get(){playReads++;return r.attackPlayFacts;}});
  const view=readCommittedPhaseObligationEvidence(probe,round,source,pull);
  expect(view.settledThisRound).toBe(false);
  expect(view.declaration.usedThisRound).toBe(false);
  expect(view.declaration.phaseActionCount).toBe(0);
  expect(view.declaration.selectionPending).toBe(false);
  expect(playReads).toBe(0);
  expect(view.playIdentityConsistent).toBe(true);
  expect(playReads).toBe(1);

  const before=evidence(m,id,pull);
  expect(before).toMatchObject({declaration:{usedThisRound:false,phaseActionCount:0,selectionPending:false},
    settledThisRound:false,controllerIsOwner:true,playIdentityConsistent:true});
  const command={type:'activate_ability',cardInstanceId:id,abilityId:pull} as const;
  expect(getLegalActions(m.state,'p1')).toContainEqual(command);
  dispatch(m,'p1',command);
  const selecting=evidence(m,id,pull);
  expect(selecting).toMatchObject({declaration:{usedThisRound:true,phaseActionCount:1,selectionPending:true},settledThisRound:false});
  expect(m.state.abilityRuntime!.pendingDecision?.candidates).toContain('p3');
  m=restore(m);
  expect(evidence(m,id,pull)).toEqual(selecting);
  expect(()=>advanceAbilityPhase(m.state,'battle')).toThrow();
  choose(m,'p1',['p3']);
  expect(evidence(m,id,pull)).toMatchObject({
    declaration:{usedThisRound:true,phaseActionCount:1,selectionPending:false},settledThisRound:false,
  });
  battle(m);
  expect(evidence(m,id,pull).settledThisRound).toBe(true);
  const rows=m.state.abilityRuntime!.events.filter(e=>e.sourceCardId===id&&
    e.abilityId==='sc-jaguarman-3.battle-end-vp'&&e.type==='victory_points_adjusted'&&e.playerId==='p2');
  expect(rows).toEqual([expect.objectContaining({delta:-2})]);
});

it.each([false,true])('real played Second Blade prevents a new Sword declaration but not an established terminal (declared=%s)',declared=>{
  let {m,id,round}=setup(true);
  const command={type:'activate_ability',cardInstanceId:id,abilityId:gain} as const;
  expect(getLegalActions(m.state,'p1')).toContainEqual(command);
  if(declared)dispatch(m,'p1',command);
  const afterDeclaration=evidence(m,id,gain);
  expect(afterDeclaration.declaration.usedThisRound).toBe(declared);
  expect(afterDeclaration.declaration.selectionPending).toBe(false);
  expect(afterDeclaration.settledThisRound).toBe(false);

  const blade=m.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId===secondBlade)!;
  m.state.round.prioritySeat=2;
  dispatch(m,'p2',{type:'skip_normal_move'});playPair(m,'p2',blade.instanceId);
  expect(m.state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({
    instanceId:blade.instanceId,playerId:'p2',round,faceDown:false,
  }));
  dispatch(m,'p2',{type:'activate_ability',cardInstanceId:blade.instanceId,abilityId:'sc-sasaki-2.same-battlefield-silence'});
  m.state.round.prioritySeat=1;
  expect(getLegalActions(m.state,'p1')).not.toContainEqual(command);
  const locked=structuredClone(m.state);
  expect(m.dispatchPlayerAction('p1',command).ok).toBe(false);
  expect(m.state).toEqual(locked);
  expect(evidence(m,id,gain)).toEqual(afterDeclaration);
  m=restore(m);
  expect(evidence(m,id,gain)).toEqual(afterDeclaration);
  battle(m);
  const rows=m.state.abilityRuntime!.events.filter(e=>e.type==='source_card_removed_from_game'&&
    e.sourceCardId===id&&e.abilityId==='rin.ascension.remove-after-battle');
  expect(rows).toHaveLength(declared?1:0);
  expect(evidence(m,id,gain).settledThisRound).toBe(declared);
});
