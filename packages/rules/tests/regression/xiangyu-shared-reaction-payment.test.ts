import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { quoteAmakusaMana } from '../../src/ability/amakusa-mana-payment';
import { reactionCounterValue } from '../../src/ability/reaction-counter-capability';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth={persistenceSecret:'xiangyu-reaction-gain-payment',persistenceScope:'xiangyu-reaction-gain-payment'};
it.each(['amakusa','akiha'] as const)('one-mana Reaction gain can be funded by %s at zero personal mana', funding=>{
  let room=funding==='amakusa'?createMatchSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.xiangyu','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']}):
    createMatchSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.akiha','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.xiangyu','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
  finishOpeningSession(room);
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=10;}
  const payer=funding==='amakusa'?'p7':'p2';
  if(funding==='amakusa'){s.players[6]!.locationId='shinto';expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe(payer);}
  advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
  s.players[0]!.mana=0;
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.xiangyu.skill.sc-xiangyu-3')!;
  const action={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId:'sc-xiangyu-3.gain-reaction'};
  const actor=()=>room.state.players[0]!;
  const sponsor=()=>room.state.players.find(p=>p.id===payer)!;
  const balance=()=>reactionCounterValue(room.state,'p1','xiangyu.reaction');
  const offered=()=>room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===source.instanceId&&a.abilityId===action.abilityId);
  sponsor().mana=0;expect(offered()).toBe(false);expect(room.dispatchPlayerAction('p1',action).ok).toBe(false);expect(balance()).toBe(0);
  sponsor().mana=10;
  const open=()=>{expect(offered()).toBe(true);const out=room.dispatchPlayerAction('p1',action);expect(out.ok,JSON.stringify(out.rejection)).toBe(true);expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe(funding==='amakusa'?'amakusa-borrow-mana-payment':'akiha-mana-payment');expect([actor().mana,sponsor().mana,balance()]).toEqual([0,10,0]);};
  const choose=(id:string)=>room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:room.getPlayerView('p1').pendingDecision!.id,selectedIds:[id]});
  open();room=restoreMatchSession(room.serializeSession(),auth);
  expect(choose(funding==='amakusa'?'amakusa-cancel-payment':'akiha-cancel-payment').ok).toBe(true);
  expect([actor().mana,sponsor().mana,balance()]).toEqual([0,10,0]);
  open();room=restoreMatchSession(room.serializeSession(),auth);const result=choose(payer);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect([actor().mana,sponsor().mana,balance()]).toEqual([0,9,2]);
  expect(offered()).toBe(false);expect(room.dispatchPlayerAction('p1',action).ok).toBe(false);
  room=restoreMatchSession(room.serializeSession(),auth);expect([actor().mana,sponsor().mana,balance()]).toEqual([0,9,2]);
},20000);
