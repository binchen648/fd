import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower} from '../../src/ability/interpreter';
import {AMAKUSA_MANA_TARGET,AMAKUSA_MANA_SELF,AMAKUSA_MANA_CANCEL,quoteAmakusaMana} from '../../src/ability/amakusa-mana-payment';
import {finishOpeningSession} from '../../../../e2e/support/fixed-roster-fixture';
import {rejectAtomically} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'ordinary-fixed-fee-shared',persistenceScope:'ordinary-fixed-fee-shared'};
const def='servant.artoria-alt.skill.sc-artoria-alt-1',abilityId='sc-artoria-alt-1.chain-of-wind-king';
const akihaTarget='akiha-mana-payment',akihaSelf='akiha-pay-own-mana',akihaCancel='akiha-cancel-payment';
type Room=ReturnType<typeof createMatchSession>;
const pending=(room:Room)=>room.state.abilityRuntime!.pendingDecision!;
const choose=(room:Room,ids:string[])=>room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending(room).id,selectedIds:ids});
const activate=(room:Room,source:string)=>room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source,abilityId});
const snapshot=(room:Room,source:string)=>({mana:[room.state.players[0]!.mana,room.state.players[1]!.mana,room.state.players[6]!.mana],
  power:calculateCardPower(room.state,source).value,
  windBonuses:room.state.abilityRuntime!.ongoingEffects.filter(e=>e.sourceCardId===source&&e.abilityId===abilityId)
   .flatMap(e=>e.ruleModifiers.map(m=>m.definition.value)),
  akiha:room.state.abilityRuntime!.events.filter(e=>e.type==='akiha_mana_contributed').length,
  amakusa:room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed').length});
function setup(own:number){
 const room=createMatchSession({persistenceSecret:'ordinary-fixed-fee-shared',persistenceScope:'ordinary-fixed-fee-shared',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds:['master.akiha','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
  startingServantIds:['servant.artoria-alt','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpeningSession(room);
 const s=room.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=10;}
 s.players[6]!.locationId='shinto';s.players[6]!.mana=4;s.players[0]!.mana=20;
 expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===def)!;
 const companion=s.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 companion.zone='hand';companion.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 const send=(cmd:Parameters<Room['dispatchPlayerAction']>[1])=>{const x=room.dispatchPlayerAction('p1',cmd);expect(x.ok,JSON.stringify(x.rejection)).toBe(true);};
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:source.instanceId});
 send({type:'stage_attack_card',cardInstanceId:companion.instanceId,faceDown:true});send({type:'confirm_staged_attack'});
 for(let i=0;i<8;i++){
  const target=s.abilityRuntime!.pendingDecision?.target.id;
  if(target===akihaTarget)expect(choose(room,[akihaSelf]).ok).toBe(true);
  else if(target===AMAKUSA_MANA_TARGET)expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(true);
  else break;
 }
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(s.abilityRuntime!.cardState[source.instanceId]?.active).toBe(true);
 expect(s.abilityRuntime!.attackPlayFacts!.filter(f=>f.instanceId===source.instanceId)).toHaveLength(1);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='akiha_mana_contributed'||e.type==='amakusa_mana_contributed')).toHaveLength(0);
 s.players[0]!.mana=own;s.players[1]!.mana=10;s.players[6]!.mana=4;
 expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
 return {room,source:source.instanceId};
}
const action=(source:string)=>({type:'activate_ability' as const,cardInstanceId:source,abilityId});

it('does not offer a four-mana single fee with only two own plus one Akiha and one Amakusa credit',()=>{
 const {room,source}=setup(2),before=snapshot(room,source);
 expect(room.getPlayerView('p1').legalActions).not.toContainEqual(action(source));
 rejectAtomically(room,'p1',action(source));
 expect(snapshot(room,source)).toEqual(before);
},20000);

it.each(['akiha','amakusa','own'] as const)('pays the exact ordinary fixed fee using one actual category, with signed cancel/retry and no repeated contribution: %s',mode=>{
 let {room,source}=setup(mode==='own'?4:3);
 const before=snapshot(room,source);
 expect(room.getPlayerView('p1').legalActions).toContainEqual(action(source));
 expect(activate(room,source).ok).toBe(true);
 expect(pending(room).target.id).toBe(akihaTarget);
 expect(pending(room).candidates).toContain('p2');
 expect(snapshot(room,source)).toEqual(before);
 for(const other of ['p2','spectator:fixed-fee'])expect(room.getPlayerView(other).pendingDecision).toBeUndefined();
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(choose(room,[akihaCancel]).ok).toBe(true);
 expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(snapshot(room,source)).toEqual(before);
 expect(activate(room,source).ok).toBe(true);
 let payment=pending(room).id;
 if(mode==='akiha')expect(choose(room,['p2']).ok).toBe(true);
 else{
  expect(choose(room,[akihaSelf]).ok).toBe(true);
  expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);
  expect(snapshot(room,source)).toEqual(before);
  room=restoreMatchSession(room.serializeSession(),auth);
  if(mode==='amakusa')expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(false);
  payment=pending(room).id;
  expect(choose(room,[mode==='amakusa'?'p7':AMAKUSA_MANA_SELF]).ok).toBe(true);
 }
 const result=snapshot(room,source);
 expect(result).toEqual({mana:[0,mode==='akiha'?9:10,mode==='amakusa'?3:4],power:before.power+4,windBonuses:[3],
  akiha:mode==='akiha'?1:0,amakusa:mode==='amakusa'?1:0});
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:payment,selectedIds:[mode==='akiha'?'p2':'p7']});
 rejectAtomically(room,'p1',action(source));expect(snapshot(room,source)).toEqual(result);
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(snapshot(room,source)).toEqual(result);
},25000);

it('rejects an invalidated Akiha payer and a newly eligible unoffered payer; cancellation permits a new genuine choice',()=>{
 let {room,source}=setup(3);
 expect(activate(room,source).ok).toBe(true);
 expect(pending(room).target.id).toBe(akihaTarget);
 expect(pending(room).candidates).toContain('p2');
 expect(pending(room).candidates).not.toContain('p3');
 room=restoreMatchSession(room.serializeSession(),auth);
 const id=pending(room).id;
 // Bounded change of real payer qualification during an uncommitted window.
 // No receipt, balance deduction, or historical eligibility is fabricated.
 room.state.players[1]!.mana=5;
 room.state.players[2]!.locationId='miyama_town';
 const before=snapshot(room,source),third=room.state.players[2]!.mana;
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:id,selectedIds:['p2']});
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:id,selectedIds:['p3']});
 expect(snapshot(room,source)).toEqual(before);
 expect(room.state.players[2]!.mana).toBe(third);
 expect(choose(room,[akihaCancel]).ok).toBe(true);
 expect(activate(room,source).ok).toBe(true);
 expect(pending(room).candidates).not.toContain('p2');
 expect(pending(room).candidates).toContain('p3');
 expect(choose(room,['p3']).ok).toBe(true);
 expect(room.state.players[2]!.mana).toBe(third-1);
 expect(snapshot(room,source)).toMatchObject({mana:[0,5,4],akiha:1,amakusa:0,windBonuses:[3]});
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(room.state.players[2]!.mana).toBe(third-1);
},20000);

it('rejects a disappeared Amakusa lender and preserves the original Akiha decline until cancellation',()=>{
 let {room,source}=setup(3);
 expect(activate(room,source).ok).toBe(true);
 expect(choose(room,[akihaSelf]).ok).toBe(true);
 expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);
 room=restoreMatchSession(room.serializeSession(),auth);
 const id=pending(room).id;
 room.state.players[6]!.mana=0;
 const before=snapshot(room,source);
 expect(quoteAmakusaMana(room.state,'p1')).toBeUndefined();
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:id,selectedIds:['p7']});
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:id,selectedIds:['p2']});
 expect(snapshot(room,source)).toEqual(before);
 expect(choose(room,[AMAKUSA_MANA_CANCEL]).ok).toBe(true);
 expect(activate(room,source).ok).toBe(true);
 expect(pending(room).target.id).toBe(akihaTarget);
 expect(choose(room,['p2']).ok).toBe(true);
 expect(snapshot(room,source)).toMatchObject({mana:[0,9,0],akiha:1,amakusa:0,windBonuses:[3]});
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(snapshot(room,source)).toMatchObject({mana:[0,9,0],akiha:1,amakusa:0,windBonuses:[3]});
},20000);
