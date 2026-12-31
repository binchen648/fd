import { expect,it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { isDeferredAbilityRuntimeProvenanceValidForRestore } from '../../src/ability/interpreter';
import {LIONKING_NP,validLionKingRemovalHistory} from '../../src/ability/lionking-removal-history';
import {getEventPrintedReward} from '../../src/ability/event-printed-reward';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {readPhysicalEventDeck,writePhysicalEventDeck} from '../../src/ability/borrowed-event-identity';
import { readMeltCopyOrigin } from '../../src/ability/meltryllis-copy-origin';
import { finishOpening,humans,playPair,dispatch } from '../acceptance/seven-roster-test-helpers';
import { auth,entry,clean,next,signed } from './roche-draw-test-helpers';

it('a genuine reversed Melt Rhongomyniad copy can retire a real event, restore and expire without losing its historical proof',()=>{
  let r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds:['servant.meltryllis','servant.lionking','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  finishOpening(r);entry(r);
  const owner='p1',transformer='p1-servant.meltryllis.skill.sc-meltryllis-3',absorber='p1-servant.meltryllis.skill.sc-meltryllis-1';
  r.state.players[0]!.mana=12;dispatch(r,owner,{type:'skip_normal_move'});playPair(r,owner,transformer);clean(r);next(r);entry(r);
  r.state.players[0]!.mana=12;r.state.players[1]!.locationId=r.state.players[0]!.locationId;
  dispatch(r,owner,{type:'skip_normal_move'});playPair(r,owner,absorber);
  let accepted=false;
  for(let i=0;i<20&&(r.state.abilityRuntime!.pendingDecision||r.state.abilityRuntime!.responseWindows.length);i++){
    const rt=r.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
    if(d)dispatch(r,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w){const pick=w.choices.find(c=>c.cardInstanceId===transformer&&c.abilityId==='sc-meltryllis-3.alter-ego-transform');
      if(pick&&!accepted){dispatch(r,w.controllerId,{type:'resolve_response',windowId:w.id,cardInstanceId:transformer,abilityId:pick.abilityId});accepted=true;}
      else dispatch(r,w.controllerId,{type:'decline_this_window',windowId:w.id});}
  }
  expect(accepted).toBe(true);expect(r.state.abilityRuntime!.cardState[absorber]?.reversed).toBe(true);
  // Preserve donor S1 in the skill zone through actual ordinary plays, not a state rollback.
  for(let i=0;i<70&&r.state.round.activePhase==='action';i++){
    clean(r);const actor=r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!;
    const legal=r.getPlayerView(actor.id).legalActions;
    const isBasic=(a:{type:string;cardInstanceId?:string})=>a.type==='stage_attack_card'&&r.state.cards.some(c=>
      c.instanceId===a.cardInstanceId&&r.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack');
    const action=legal.find(a=>a.type==='skip_normal_move')??legal.find(a=>isBasic(a)&&'faceDown' in a&&a.faceDown)??
      legal.find(isBasic)??legal.find(a=>a.type==='confirm_staged_attack')??legal.find(a=>a.type==='complete_empty_regular_play');
    if(action)dispatch(r,actor.id,action);else expect(r.passPriority(actor.id).ok).toBe(true);
  }
  expect(r.state.round.activePhase).toBe('battle');clean(r);expect(r.state.round.prioritySeat).toBe(1);dispatch(r,owner,{type:'activate_ability',cardInstanceId:absorber,abilityId:'sc-meltryllis-1.absorb'});
  expect(r.state.abilityRuntime!.pendingSkillInfections?.some(e=>e.targetPlayerId==='p2'&&e.reversedAtDeclaration)).toBe(true);clean(r);
  const deck=readPhysicalEventDeck(r.state),pack=r.state.abilityRuntime!.pack;
  const index=deck.findIndex(row=>getEventPrintedReward(pack,row.eventCardId).kind==='fixed'&&!pack.eventCatalog?.[row.eventCardId]?.returnsToEventDeck&&!pack.eventCatalog?.[row.eventCardId]?.forbiddenAttributes?.length);
  expect(index).toBeGreaterThanOrEqual(0);const draw=deck[index]!;writePhysicalEventDeck(r.state,[draw,...deck.filter((_,i)=>i!==index)]);
  next(r);
  // Keep a single real native donor skill eligible for the random capture; never inject a copy or a receipt.
  const original='p2-'+LIONKING_NP;
  expect(r.state.cards.find(c=>c.instanceId===original)?.zone).toBe('skill');
  for(const c of r.state.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='skill'&&c.instanceId!==original)){c.zone='removed_from_game';c.visibility={scope:'public'};}
  const state=r.state;state.currentSituationModifiers=[];state.currentSituationCardId='situation.turning_point';delete state.currentSituationColorToken;refreshDerivedCardPlayForbids(state);
  expect(state.eventPlacements.some(e=>e.eventCardId===draw.eventCardId&&e.locationId==='miyama_town')).toBe(true);
  Object.assign(state.round,{activePhase:'advance',startingSeat:2,prioritySeat:1});
  for(const p of state.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=12;}
  r.advanceToNextDecision();clean(r);
  const generated=r.state.cards.find(c=>c.generatedBy===absorber&&c.definitionId===LIONKING_NP)!;
  expect(generated).toBeDefined();const capturedRound=r.state.round.roundNumber;
  expect(readMeltCopyOrigin(r.state,generated.instanceId,owner,capturedRound)?.definitionId).toBe(LIONKING_NP);
  for(let i=0;i<70&&r.state.round.prioritySeat!==1;i++){
    clean(r);const actor=r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!;const legal=r.getPlayerView(actor.id).legalActions;
    const action=legal.find(a=>a.type==='skip_normal_move')??legal.find(a=>a.type==='stage_attack_card'&&a.faceDown)??legal.find(a=>a.type==='stage_attack_card')??legal.find(a=>a.type==='confirm_staged_attack')??legal.find(a=>a.type==='complete_empty_regular_play');
    if(action)dispatch(r,actor.id,action);else expect(r.passPriority(actor.id).ok).toBe(true);
  }
  expect(r.state.round.prioritySeat).toBe(1);r.state.players[0]!.mana=12;
  dispatch(r,owner,{type:'skip_normal_move'});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:generated.instanceId,faceDown:false});
  const supplement=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown);
  expect(supplement).toBeDefined();dispatch(r,owner,supplement!);dispatch(r,owner,{type:'confirm_staged_attack'});
  clean(r);
  const s=r.state;for(const p of s.players)p.locationId=p.id===owner||p.id==='p3'?'miyama_town':'magic_workshop';
  s.round.activePhase='battle';(r as unknown as {resolveBattlePhase():void}).resolveBattlePhase();clean(r);
  expect(s.eventOutsideGame).toContain(draw.eventCardId);
  expect(s.abilityRuntime!.events.some(e=>e.type==='lionking_removed_event_vp_updated'&&e.sourceCardId===generated.instanceId)).toBe(true);
  r=signed(r);expect(validLionKingRemovalHistory(r.state)).toBe(true);
  next(r);expect(r.state.cards.some(c=>c.instanceId===generated.instanceId)).toBe(false);
  expect(readMeltCopyOrigin(r.state,generated.instanceId,owner,capturedRound,true)?.definitionId).toBe(LIONKING_NP);
  r=signed(r);expect(validLionKingRemovalHistory(r.state)).toBe(true);
  const forged=structuredClone(r.state);
  forged.abilityRuntime!.events.find(e=>e.type==='melt_infected_copy_created'&&e.cardInstanceId===generated.instanceId)!.details!.originalId='not-the-original';
  expect(validLionKingRemovalHistory(forged)).toBe(false);
},60000);