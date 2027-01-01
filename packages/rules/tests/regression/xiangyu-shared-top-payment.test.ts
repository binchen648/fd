import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, cardManaCost } from '../../src/ability/interpreter';
import { quoteAmakusaMana, AMAKUSA_MANA_CANCEL, AMAKUSA_MANA_TARGET } from '../../src/ability/amakusa-mana-payment';
import { reactionCounterValue, setReactionCounterValue } from '../../src/ability/reaction-counter-capability';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth = { persistenceSecret:'xiangyu-top-shared', persistenceScope:'xiangyu-top-shared' };
const abilityId = 'sc-xiangyu-2.play-top';
const counter = 'xiangyu.reaction';
it('offers and commits the printed paid deck-top attack with actual Amakusa credit, without consuming the query or cancellation', () => {
  let room = createMatchSession({...auth, seed:20261231, preserveRosterOrder:true, randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.xiangyu','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
  finishOpeningSession(room);
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=10;}
  s.players[6]!.locationId='shinto';s.players[6]!.mana=4;
  expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
  const skill=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.xiangyu.skill.sc-xiangyu-2')!;
  const top=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardb5')!;
  // Only fix the physical deck order and initial resource boundary.
  top.zone='deck';top.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  s.cards.splice(s.cards.indexOf(top),1);s.cards.unshift(top);
  advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=s.players[0]!.seat;
  const cost=cardManaCost(s,top.instanceId);expect(cost).toBeGreaterThan(0);
  s.players[0]!.mana=cost-1;setReactionCounterValue(s,'p1',counter,4);
  const action={type:'activate_ability' as const,cardInstanceId:skill.instanceId,abilityId};
  const offered=()=>room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===skill.instanceId&&a.abilityId===abilityId);
  const snapshot=()=>({mana:room.state.players[0]!.mana,lender:room.state.players[6]!.mana,reaction:reactionCounterValue(room.state,'p1',counter),zone:room.state.cards.find(c=>c.instanceId===top.instanceId)!.zone});
  const before=snapshot();
  // Without the lender, the exact same top card is unaffordable at projection and submission.
  room.state.players[6]!.mana=0;
  const noCredit=snapshot();
  expect(offered()).toBe(false);
  expect(room.dispatchPlayerAction('p1',action).ok).toBe(false);
  expect(snapshot()).toEqual(noCredit);
  room.state.players[6]!.mana=4;
  expect(offered()).toBe(true);expect(snapshot()).toEqual(before);
  const open=()=>{const result=room.dispatchPlayerAction('p1',action);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe(AMAKUSA_MANA_TARGET);expect(snapshot()).toEqual(before);};
  const choose=(id:string)=>room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:room.getPlayerView('p1').pendingDecision!.id,selectedIds:[id]});
  open();
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(choose(AMAKUSA_MANA_CANCEL).ok).toBe(true);expect(snapshot()).toEqual(before);
  open();room=restoreMatchSession(room.serializeSession(),auth);
  const paidDecision=room.getPlayerView('p1').pendingDecision!.id;
  expect(room.getPlayerView('p2').pendingDecision).toBeUndefined();
  const paid=choose('p7');expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(snapshot()).toEqual({mana:0,lender:3,reaction:0,zone:'attack_area'});
  expect(room.state.abilityRuntime!.attackPlayFacts!.filter(f=>f.instanceId===top.instanceId)).toHaveLength(1);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
  expect(offered()).toBe(false);
  const settled=snapshot();
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:paidDecision,selectedIds:['p7']}).ok).toBe(false);
  expect(snapshot()).toEqual(settled);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(snapshot()).toEqual(settled);
},20000);

it('does not disclose the blind physical deck-top face in an Akiha payment window, including after signed restore', () => {
  let room=createMatchSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.akiha','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.xiangyu','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
  finishOpeningSession(room);
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=10;}
  const skill=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.xiangyu.skill.sc-xiangyu-2')!;
  const top=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardb5')!;
  top.zone='deck';top.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  s.cards.splice(s.cards.indexOf(top),1);s.cards.unshift(top);
  advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=s.players[0]!.seat;
  const cost=cardManaCost(s,top.instanceId);
  expect(cost).toBe(3);
  s.players[0]!.mana=cost-1;setReactionCounterValue(s,'p1',counter,4);
  const action={type:'activate_ability' as const,cardInstanceId:skill.instanceId,abilityId};
  const snapshot=()=>({own:room.state.players[0]!.mana,other:room.state.players[1]!.mana,reaction:reactionCounterValue(room.state,'p1',counter),zone:room.state.cards.find(c=>c.instanceId===top.instanceId)!.zone});
  const before=snapshot();
  const open=()=>{const result=room.dispatchPlayerAction('p1',action);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe('akiha-mana-payment');expect(snapshot()).toEqual(before);};
  const assertAnonymous=()=>{
    const d=room.state.abilityRuntime!.pendingDecision!;
    const name=room.state.abilityRuntime!.pack.cards[top.definitionId]!.name;
    const window=room.projectToClientState('p1').interactionWindows.find(w=>w.id===d.id)!;
    expect(window.candidates?.map(c=>c.id)).toEqual(d.candidates);
    expect(window.candidates?.some(c=>c.label.includes(name))).toBe(false);
    expect(window.candidates?.some(c=>c.label.includes('本次费用'))).toBe(true);
    expect(room.getPlayerView('p1').cards.some(c=>c.instanceId===top.instanceId)).toBe(false);
    for(const viewer of ['p2','spectator:xiangyu-payment']){
      expect(room.projectToClientState(viewer).interactionWindows.some(w=>w.id===d.id)).toBe(false);
    }
  };
  const choose=(id:string)=>room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:room.getPlayerView('p1').pendingDecision!.id,selectedIds:[id]});
  open();assertAnonymous();
  room=restoreMatchSession(room.serializeSession(),auth);assertAnonymous();
  expect(choose('akiha-cancel-payment').ok).toBe(true);expect(snapshot()).toEqual(before);
  open();assertAnonymous();const result=choose('p2');expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(snapshot()).toEqual({own:0,other:9,reaction:0,zone:'attack_area'});
},20000);
