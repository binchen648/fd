import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,cardManaCost,initializeActionTurns} from '../../src/ability/interpreter';
import {AMAKUSA_MANA_TARGET,AMAKUSA_MANA_SELF,AMAKUSA_MANA_CANCEL,quoteAmakusaMana} from '../../src/ability/amakusa-mana-payment';
import {finishOpeningSession} from '../../../../e2e/support/fixed-roster-fixture';
import {createAiPublicMemory,HeuristicPolicy} from '../../src/ai';
import {rejectAtomically} from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'mixed-batch-mana',persistenceScope:'mixed-batch-mana'};
const akihaTarget='akiha-mana-payment',akihaSelf='akiha-pay-own-mana',akihaCancel='akiha-cancel-payment';
type Room=ReturnType<typeof createMatchSession>;
const pending=(room:Room)=>room.state.abilityRuntime!.pendingDecision!;
const choose=(room:Room,selectedIds:string[])=>room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending(room).id,selectedIds});
function setup(){
 const room=createMatchSession({persistenceSecret:'mixed-batch-mana',persistenceScope:'mixed-batch-mana',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds:['master.akiha','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
  startingServantIds:['servant.suzuka','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpeningSession(room);const s=room.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':p.id==='p7'?'shinto':'recon';p.mana=10;}
 s.players[0]!.mana=2;s.players[6]!.mana=4;
 expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
 const cards=['basic.surveil','basic.preparation'].map(def=>s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===def)!);
 for(const c of cards){expect(['deck','hand']).toContain(c.zone);c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const ids=cards.map(c=>c.instanceId);expect(ids.map(id=>cardManaCost(s,id))).toEqual([1,1]);
 advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 expect(room.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
 for(const id of ids)expect(room.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:false}).ok).toBe(true);
 return {room,ids};
}
const snapshot=(room:Room,ids:string[])=>({own:room.state.players[0]!.mana,akiha:room.state.players[1]!.mana,amakusa:room.state.players[6]!.mana,
 zones:ids.map(id=>room.state.cards.find(c=>c.instanceId===id)!.zone),
 facts:(room.state.abilityRuntime!.attackPlayFacts??[]).filter(f=>ids.includes(f.instanceId)),
 akihaReceipts:room.state.abilityRuntime!.events.filter(e=>e.type==='akiha_mana_contributed'),
 amakusaReceipts:room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed'),
 spend:['p1','p2','p7'].map(id=>room.state.abilityRuntime!.manaSpentThisRound?.[id]??0),
 used:room.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.['amakusa.lastBorrowRound'],
 akihaUsed:room.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.['akiha.payment.lastRound:p2']});
it('commits BOTH independently selected providers for two real one-mana attacks',()=>{
 let {room,ids}=setup();const before=snapshot(room,ids);
 expect(room.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(pending(room).target.id).toBe(akihaTarget);expect(pending(room).candidates).toContain('p2');
 for(const viewer of ['p2','p7','spectator:mixed-mana'])expect(room.getPlayerView(viewer).pendingDecision).toBeUndefined();
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(choose(room,['p2']).ok).toBe(true);
 expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);expect(pending(room).candidates).toContain('p7');
 expect(snapshot(room,ids)).toEqual(before);
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(choose(room,[AMAKUSA_MANA_CANCEL]).ok).toBe(true);expect(snapshot(room,ids)).toEqual(before);
 expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(room.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(choose(room,['p2']).ok).toBe(true);const payment=pending(room).id;
 room=restoreMatchSession(room.serializeSession(),auth);
 const result=choose(room,['p7']);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(snapshot(room,ids)).toMatchObject({own:2,akiha:9,amakusa:3,zones:['attack_area','attack_area'],akihaReceipts:[expect.objectContaining({playerId:'p2',delta:-1})],amakusaReceipts:[expect.objectContaining({playerId:'p7',delta:-1})]});
 expect(snapshot(room,ids).facts).toHaveLength(2);
 expect(ids.map(id=>room.state.abilityRuntime!.cardState[id]?.paidManaOnPlay)).toEqual([0,0]);
 expect(snapshot(room,ids).spend).toEqual([0,1,1]);
 expect(snapshot(room,ids).used).toBe(room.state.round.roundNumber);expect(snapshot(room,ids).akihaUsed).toBe(room.state.round.roundNumber);
 expect(quoteAmakusaMana(room.state,'p1')).toBeUndefined();
 const completed=snapshot(room,ids);
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:payment,selectedIds:['p7']});
 rejectAtomically(room,'p1',{type:'confirm_staged_attack'});
 expect(snapshot(room,ids)).toEqual(completed);
 room=restoreMatchSession(room.serializeSession(),auth);expect(snapshot(room,ids)).toEqual(completed);
},20000);
it.each(['akiha','amakusa','own'] as const)('preserves existing single-provider and own-only batch payment: %s',mode=>{
 let {room,ids}=setup();
 expect(room.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(pending(room).target.id).toBe(akihaTarget);
 expect(choose(room,[mode==='akiha'?'p2':akihaSelf]).ok).toBe(true);
 if(mode!=='akiha'){expect(pending(room).target.id).toBe(akihaTarget);expect(choose(room,[akihaSelf]).ok).toBe(true);}
 expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);
 expect(choose(room,[mode==='amakusa'?'p7':AMAKUSA_MANA_SELF]).ok).toBe(true);
 const actual=snapshot(room,ids);
 expect(actual).toMatchObject({own:mode==='own'?0:1,akiha:mode==='akiha'?9:10,amakusa:mode==='amakusa'?3:4,zones:['attack_area','attack_area']});
 expect(actual.facts).toHaveLength(2);
 expect(actual.akihaReceipts).toHaveLength(mode==='akiha'?1:0);expect(actual.amakusaReceipts).toHaveLength(mode==='amakusa'?1:0);
 expect(actual.spend).toEqual([mode==='own'?2:1,mode==='akiha'?1:0,mode==='amakusa'?1:0]);
 expect(actual.used).toBe(mode==='amakusa'?room.state.round.roundNumber:undefined);
 expect(actual.akihaUsed).toBe(mode==='akiha'?room.state.round.roundNumber:undefined);
 const expectedPaid=mode==='own'?2:1;
 expect(ids.reduce((n,id)=>n+(room.state.abilityRuntime!.cardState[id]?.paidManaOnPlay??0),0)).toBe(expectedPaid);
 room=restoreMatchSession(room.serializeSession(),auth);expect(snapshot(room,ids)).toEqual(actual);
},20000);
it('lets the stock AI advance through actual legal payment prompts without duplicate charges',()=>{
 const {room,ids}=setup();expect(room.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 const policy=new HeuristicPolicy();const memory=createAiPublicMemory();
 for(let i=0;i<4&&pending(room);i++){
  const client=room.projectToClientState('p1');
  const command=policy.decide({playerId:'p1',seed:20261231,seat:1,matchView:client,view:client.view,memory,config:{difficulty:'advanced',archetype:'balanced'}}).command;
  expect(command?.type).toBe('choose_target');
  expect(room.dispatchPlayerAction('p1',command!).ok).toBe(true);
 }
 expect(pending(room)).toBeUndefined();const actual=snapshot(room,ids);
 expect(actual.facts).toHaveLength(2);expect(actual.zones).toEqual(['attack_area','attack_area']);
 expect((2-actual.own)+(10-actual.akiha)+(4-actual.amakusa)).toBe(2);
 expect(actual.spend.reduce((a,b)=>a+b,0)).toBe(2);
},20000);
it('rejects a no-longer-eligible lender before either reserved payment commits, then allows a fresh selection',()=>{
 let {room,ids}=setup();expect(room.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(choose(room,['p2']).ok).toBe(true);expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);
 room=restoreMatchSession(room.serializeSession(),auth);
 // Bounded eligibility change after restoring a genuine payment window; not an assertion of concurrent live room commands.
 room.state.players[6]!.mana=0;const before=snapshot(room,ids);
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:pending(room).id,selectedIds:['p7']});
 expect(snapshot(room,ids)).toEqual(before);
 expect(choose(room,[AMAKUSA_MANA_CANCEL]).ok).toBe(true);expect(snapshot(room,ids)).toEqual(before);
 expect(room.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(choose(room,['p2']).ok).toBe(true);
 const actual=snapshot(room,ids);expect(actual).toMatchObject({own:1,akiha:9,amakusa:0,zones:['attack_area','attack_area'],spend:[1,1,0]});
 expect(actual.akihaReceipts).toHaveLength(1);expect(actual.amakusaReceipts).toHaveLength(0);expect(actual.facts).toHaveLength(2);
},20000);
