import { expect,it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns, processAbilityEvent } from '../../src/index';
import { coreEventRetainedAt, installCoreRetention } from '../../src/ability/event-core-retention';
import { reactionCounterValue } from '../../src/ability/reaction-counter-capability';
import { active, activate, createPostOpeningSession, dispatch, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

it.each([1,2])('expires only old Core Intrusion retention after a settled solo result (mark R%s)', markRound=>{
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true});
  const s=m.state;
  for(const p of s.players) {p.locationId=p.id==='p1'?'shinto':'magic_workshop';p.vp=20;}
  s.eventPlacements=[];s.currentSituationModifiers=[];
  const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  s.round.roundNumber=markRound;
  active(m,basic.instanceId);
  installCoreRetention(s,basic);
  advanceAbilityPhase(s,'battle',2);
  s.round.prioritySeat=1;
  expect(coreEventRetainedAt(s,basic)).toBe(markRound);
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(m.battleHistory.find(r=>r.battlefieldId==='shinto')?.winnerPlayerIds).toEqual(['p1']);
  const resolved=()=>s.cards.find(c=>c.instanceId===basic.instanceId)!;
  expect(coreEventRetainedAt(s,resolved())).toBe(markRound===1?undefined:2);
});

function swapRoom() {
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,
    startingServantIds:['servant.xiangyu','servant.ushiwakamaru',...referenceSevenServants.slice(2)]});
  const s=m.state;
  Object.assign(s.round,{activePhase:'action',prioritySeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'shinto':p.id==='p3'?'miyama_town':'magic_workshop';p.mana=12;}
  initializeActionTurns(s);
  dispatch(m,'p1',{type:'skip_normal_move'});
  const arm=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.xiangyu.skill.sc-xiangyu-1')!;
  activate(m,'p1',arm.instanceId,'sc-xiangyu-1.arm-matrix');
  s.round.prioritySeat=2;
  dispatch(m,'p2',{type:'skip_normal_move'});
  const swap=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.ushiwakamaru.skill.sc-ushiwakamaru-1')!;
  active(m,swap.instanceId);
  return {m,swap,s};
}

it('credits the opponent physically swapped into Xiang Yu’s field on another seat’s turn',()=>{
  const {m,swap,s}=swapRoom();
  const before=reactionCounterValue(s,'p1','xiangyu.reaction');
  activate(m,'p2',swap.instanceId,'sc-ushiwakamaru-1.exchange');
  const d=m.getPlayerView('p2').pendingDecision!;
  expect(d.candidates).toContain('p3');
  dispatch(m,'p2',{type:'choose_target',decisionId:d.id,selectedIds:['p3']});
  expect(s.players.find(p=>p.id==='p3')?.locationId).toBe('shinto');
  expect(s.players.find(p=>p.id==='p2')?.locationId).toBe('miyama_town');
  expect(reactionCounterValue(s,'p1','xiangyu.reaction')).toBe(before+1);
  const arm=s.abilityRuntime!.reactionArms!.find(a=>a.controllerId==='p1')!;
  expect(arm.moved).toEqual(['p3']);
  expect(arm.pending.p3).toBeUndefined();
  expect(s.abilityRuntime!.events.filter(e=>e.type==='reaction_counter_gained').at(-1)?.details?.actor).toBe('p3');
  // Deliver a second authenticated-shaped entry notification with a distinct ID:
  // the per-round player ledger, not event-ID deduplication, is the guard.
  processAbilityEvent(s,{id:'r02-reentry-control',type:'after_controller_enters_location',
    playerId:'p3',locationId:'shinto',locationChanged:true});
  expect(reactionCounterValue(s,'p1','xiangyu.reaction')).toBe(before+1);
  expect(arm.moved).toEqual(['p3']);
  expect(arm.pending.p3).toBeUndefined();
});
