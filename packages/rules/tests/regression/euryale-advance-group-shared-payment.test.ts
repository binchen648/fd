import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,cardManaCost,initializeActionTurns} from '../../src/ability/interpreter';
import {AMAKUSA_MANA_TARGET,AMAKUSA_MANA_SELF,AMAKUSA_MANA_CANCEL,quoteAmakusaMana} from '../../src/ability/amakusa-mana-payment';
import {finishOpeningSession} from '../../../../e2e/support/fixed-roster-fixture';
import {createAiPublicMemory,HeuristicPolicy} from '../../src/ai';
import {rejectAtomically} from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'euryale-advance-group-share',persistenceScope:'euryale-advance-group-share'};
const sourceDef='servant.euryale.skill.sc-euryale-2',companionDef='servant.euryale.skill.sc-euryale-1',abilityId='sc-euryale-2.prelude';
type Room=ReturnType<typeof createMatchSession>;
const pending=(room:Room)=>room.state.abilityRuntime!.pendingDecision!;
const choose=(room:Room,selectedIds:string[])=>room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending(room).id,selectedIds});
const activation=(source:string)=>({type:'activate_ability' as const,cardInstanceId:source,abilityId});
function setup(own:number,lender=true,kayneth=true){
 const room=kayneth?createMatchSession({persistenceSecret:'euryale-advance-group-share',persistenceScope:'euryale-advance-group-share',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds:['master.kayneth','master.kiritsugu','master.sieg','master.maiya','master.gatou','master.irisviel','master.amakusa'],
  startingServantIds:['servant.euryale','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']}):createMatchSession({persistenceSecret:'euryale-advance-group-share',persistenceScope:'euryale-advance-group-share',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
  startingServantIds:['servant.euryale','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpeningSession(room);
 const s=room.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
 // Bound the native prior-round resource/location preconditions; never forge play receipts or skill permissions.
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':p.id==='p7'?'shinto':'recon';}
 s.players[0]!.mana=own;if(!lender)s.players[6]!.mana=0;
 expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe(lender?'p7':undefined);
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===sourceDef)!;
 const companion=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===companionDef)!;
 expect([source.zone,companion.zone]).toEqual(['skill','skill']);
 expect([cardManaCost(s,source.instanceId),cardManaCost(s,companion.instanceId)]).toEqual([4,0]);
 advanceAbilityPhase(s,'advance',3);s.round.prioritySeat=s.players[1]!.seat;
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 return {room,source:source.instanceId,companion:companion.instanceId};
}
it('admits the native four-mana pair with three own and one actual Amakusa contribution',()=>{
 const initial=setup(3); let {room}=initial; const {source,companion}=initial;
 const opened=room.dispatchPlayerAction('p1',activation(source));
 expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
 expect(pending(room).candidates).toEqual([companion]);
 expect(room.getPlayerView('p1').pendingDecision!.playBudget).toMatchObject({mana:4,costs:{[companion]:4}});
 const projected=room.projectToClientState('p1');
 expect(projected.view.pendingDecision?.playBudget).toEqual(room.getPlayerView('p1').pendingDecision!.playBudget);
 expect(projected.interactionWindows.some(w=>w.id===pending(room).id)).toBe(true);
 const ai=new HeuristicPolicy().decide({playerId:'p1',seed:20261231,seat:1,matchView:projected,view:projected.view,
  memory:createAiPublicMemory(),config:{difficulty:'advanced',archetype:'balanced'}}).command;
 expect(ai).toMatchObject({type:'choose_target',selectedIds:[companion]});
 const original=pending(room).id,initialLender=room.state.players[6]!.mana;
 const before=()=>({own:room.state.players[0]!.mana,lender:room.state.players[6]!.mana,
   zones:[source,companion].map(id=>room.state.cards.find(c=>c.instanceId===id)!.zone),
   facts:room.state.abilityRuntime!.attackPlayFacts!.filter(f=>[source,companion].includes(f.instanceId))});
 const unplayed=before();
 for(const viewer of ['p2','spectator:euryale-advance'])expect(room.getPlayerView(viewer).pendingDecision).toBeUndefined();
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(pending(room).id).toBe(original);
 expect(choose(room,[companion]).ok).toBe(true);
 expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);
 expect(before()).toEqual(unplayed);
 room=restoreMatchSession(room.serializeSession(),auth);
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:pending(room).id,selectedIds:[AMAKUSA_MANA_SELF]});
 expect(choose(room,[AMAKUSA_MANA_CANCEL]).ok).toBe(true);
 expect(before()).toEqual(unplayed);
 expect(pending(room).id).toBe(original);
 expect(choose(room,[companion]).ok).toBe(true);
 const payment=pending(room).id;
 expect(choose(room,['p7']).ok).toBe(true);
 expect(before()).toMatchObject({own:0,lender:initialLender-1,zones:['attack_area','attack_area']});
 expect(room.state.abilityRuntime!.cardState[source]?.paidManaOnPlay).toBe(3);
 expect(room.state.abilityRuntime!.cardState[companion]?.paidManaOnPlay).toBe(0);
 const facts=before().facts;expect(facts).toHaveLength(2);
 expect(facts.map(f=>f.instanceId)).toEqual([source,companion]);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
 const committed=before();
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:payment,selectedIds:['p7']});
 expect(before()).toEqual(committed);
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(before()).toEqual(committed);
 // Finish the genuine action-end replacement without re-paying either advance card.
 const state=room.state;advanceAbilityPhase(state,'action',3);initializeActionTurns(state);state.round.prioritySeat=state.players[0]!.seat;
 const wanted=state.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&
  state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&cardManaCost(state,c.instanceId)===0).slice(0,2);
 expect(wanted).toHaveLength(2);
 for(const c of wanted){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 expect(room.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
 for(const c of wanted)expect(room.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:c.instanceId}).ok).toBe(true);
 expect(room.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 const converted=room.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.cardInstanceId===companion&&a.abilityId.startsWith('phase-replacement:'));
 expect(converted).toBeDefined();const vp=state.players[0]!.vp;
 expect(room.dispatchPlayerAction('p1',converted!).ok).toBe(true);expect(state.players[0]!.vp).toBe(vp);
 expect(state.abilityRuntime!.pendingPlayerActionEnds).toHaveLength(1);
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(room.passPriority('p1').ok).toBe(true);
 expect(room.state.players[0]!.vp).toBe(vp+3);
 expect(room.state.abilityRuntime!.pendingPlayerActionEnds).toEqual([]);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
},20000);
it('retains the known native four-own advance pair with the same real phase and roster',()=>{
 const {room,source,companion}=setup(4,false);
 const opened=room.dispatchPlayerAction('p1',activation(source));
 expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
 expect(pending(room).candidates).toEqual([companion]);
 expect(choose(room,[companion]).ok).toBe(true);
 expect(room.state.players[0]!.mana).toBe(0);
 expect(room.state.abilityRuntime!.cardState[source]?.paidManaOnPlay).toBe(4);
 expect(room.state.abilityRuntime!.cardState[companion]?.paidManaOnPlay).toBe(0);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(0);
},20000);
it.each([[3,false],[2,true]] as const)('rejects the genuine group when own %s and lender %s cannot cover four', (own,lender)=>{
 const {room,source}=setup(own,lender);
 rejectAtomically(room,'p1',activation(source));
 expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(0);
},20000);
it('does not let shared credit waive the genuine eight-mana requirement for another master',()=>{
 const {room,source}=setup(3,true,false);
 rejectAtomically(room,'p1',activation(source));
 expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
},20000);
