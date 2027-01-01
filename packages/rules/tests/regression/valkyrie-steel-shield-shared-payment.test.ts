import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, cardManaCost } from '../../src/ability/interpreter';
import { quoteAmakusaMana } from '../../src/ability/amakusa-mana-payment';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth = { persistenceSecret:'valkyrie-steel-shield-payment', persistenceScope:'valkyrie-steel-shield-payment' };
const aid='sc-valkyrie-2.steel-shield';
it.each(['amakusa','akiha','mixed'] as const)('funds Steel Shield with %s without treating the joined card as played', funding => {
  let room=funding==='amakusa'?createMatchSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.valkyrie','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']}):
    createMatchSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.akiha','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.valkyrie','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
  finishOpeningSession(room);
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  const s1=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.valkyrie.skill.sc-valkyrie-1')!;
  const s2=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.valkyrie.skill.sc-valkyrie-2')!;
  for(const p of s.players){p.mana=10;delete p.locationId;}
  advanceAbilityPhase(s,'advance',1);s.round.prioritySeat=s.players[0]!.seat;
  const choose=(selectedIds:string[])=>room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:room.getPlayerView('p1').pendingDecision!.id,selectedIds});
  const descent=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:s1.instanceId,abilityId:'sc-valkyrie-1.maiden-descent'});
  expect(descent.ok,JSON.stringify(descent.rejection)).toBe(true);
  const placement=choose(['card.x-commanderortlinde::attack_area','card.x-commanderhildr::hand','card.x-commanderthrud::hand']);
  expect(placement.ok,JSON.stringify(placement.rejection)).toBe(true);
  const commander=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.x-commanderortlinde')!;
  expect(commander.zone).toBe('attack_area');
  expect(s.abilityRuntime!.cardState[commander.instanceId]!.active).toBe(true);
  // Bound battlefield and resource input; the three Commander entities and their
  // actual placement were created by the real production ability, not fabricated.
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=10;}
  const payer=funding==='amakusa'?'p7':'p2';
  if(funding==='amakusa'||funding==='mixed'){s.players[6]!.locationId='shinto';expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');}
  advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=s.players[0]!.seat;
  const cost=cardManaCost(s,s2.instanceId);expect(cost).toBe(2);
  s.players[0]!.mana=cost-1;
  const sponsor=()=>room.state.players.find(p=>p.id===payer)!;
  const action={type:'activate_ability' as const,cardInstanceId:s2.instanceId,abilityId:aid};
  const offered=()=>room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===s2.instanceId&&a.abilityId===aid);
  const snapshot=()=>({own:room.state.players[0]!.mana,sponsor:sponsor().mana,source:room.state.cards.find(c=>c.instanceId===s2.instanceId)!.zone,
    commander:room.state.cards.find(c=>c.instanceId===commander.instanceId)!.zone,facts:structuredClone(room.state.abilityRuntime!.attackPlayFacts??[]),
    plays:structuredClone(room.state.abilityRuntime!.cardPlayCountByInstance??{})});
  if(funding==='mixed'){
    // Each sponsor can fund one mana, but the single ability-payment
    // protocol does not combine Akiha and Amakusa in this same debit.
    room.state.players[0]!.mana=0;
    const mixedUnpayable=snapshot();expect(offered()).toBe(false);
    expect(room.dispatchPlayerAction('p1',action).ok).toBe(false);expect(snapshot()).toEqual(mixedUnpayable);
    expect(room.state.players[6]!.mana).toBe(10);
    room.state.players[0]!.mana=cost-1;
    room.state.players[6]!.mana=0;
  }
  sponsor().mana=0;const noCredit=snapshot();expect(offered()).toBe(false);
  expect(room.dispatchPlayerAction('p1',action).ok).toBe(false);expect(snapshot()).toEqual(noCredit);
  sponsor().mana=10;if(funding==='mixed')room.state.players[6]!.mana=10;
  const before=snapshot();
  expect(offered()).toBe(true);expect(snapshot()).toEqual(before);
  const activated=room.dispatchPlayerAction('p1',action);expect(activated.ok,JSON.stringify(activated.rejection)).toBe(true);
  const original=room.getPlayerView('p1').pendingDecision!;
  expect(original.candidates).toEqual([commander.instanceId]);
  expect(original.playBudget).toEqual({mana:2,costs:{[commander.instanceId]:2}});
  expect(snapshot()).toEqual(before);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(room.getPlayerView('p1').pendingDecision).toMatchObject({id:original.id,candidates:original.candidates,playBudget:original.playBudget});
  // Stale funding input must not accidentally allow a free join.
  sponsor().mana=0;if(funding==='mixed')room.state.players[6]!.mana=0;const stale=snapshot();
  expect(room.getPlayerView('p1').pendingDecision?.playBudget).toEqual({mana:1,costs:{[commander.instanceId]:2}});
  expect(choose([commander.instanceId]).ok).toBe(false);expect(snapshot()).toEqual(stale);
  sponsor().mana=10;if(funding==='mixed')room.state.players[6]!.mana=10;
  const openPayment=()=>{const opened=choose([commander.instanceId]);expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
    expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe(funding==='amakusa'?'amakusa-borrow-mana-payment':'akiha-mana-payment');
    expect(snapshot()).toEqual(before);};
  openPayment();room=restoreMatchSession(room.serializeSession(),auth);
  const cancel=funding==='amakusa'?'amakusa-cancel-payment':'akiha-cancel-payment';
  expect(choose([cancel]).ok).toBe(true);expect(snapshot()).toEqual(before);
  expect(room.getPlayerView('p1').pendingDecision).toMatchObject({id:original.id,candidates:original.candidates,playBudget:original.playBudget});
  openPayment();room=restoreMatchSession(room.serializeSession(),auth);
  const paidDecision=room.getPlayerView('p1').pendingDecision!.id;
  expect(room.getPlayerView('p2').pendingDecision).toBeUndefined();
  expect(room.dispatchPlayerAction('p2',{type:'choose_target',decisionId:paidDecision,selectedIds:[payer]}).ok).toBe(false);
  const paid=choose([payer]);expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(snapshot()).toEqual({...before,own:0,sponsor:9,source:'attack_area',commander:'hand'});
  if(funding==='mixed')expect(room.state.players[6]!.mana).toBe(10);
  const r=room.state.abilityRuntime!;
  expect(r.cardState[s2.instanceId]).toMatchObject({active:true,faceDown:false,paidManaOnPlay:0});
  expect(r.cardState[commander.instanceId]?.active).toBe(false);
  const joined=r.events.filter(e=>e.type==='active_definition_recalled_source_joined_without_play'&&e.sourceCardId===s2.instanceId);
  expect(joined).toHaveLength(1);expect(joined[0]).toMatchObject({playerId:'p1',requestedDelta:-2,delta:-1});
  expect(r.events.filter(e=>e.type===(funding==='amakusa'?'amakusa_mana_contributed':'akiha_mana_contributed')).map(e=>[e.playerId,e.delta])).toEqual([[payer,-1]]);
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:paidDecision,selectedIds:[payer]}).ok).toBe(false);
  expect(offered()).toBe(false);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(snapshot()).toEqual({...before,own:0,sponsor:9,source:'attack_area',commander:'hand'});
},20000);
