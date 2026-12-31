import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,getLegalActions,initializeActionTurns,hasActiveRuleModifier} from '../../src/ability/interpreter';
import {hasEffectDefeat,validEffectDefeatState} from '../../src/ability/effect-defeat';
import {settleRoundStartPlayerDefeats} from '../../src/ability/round-start-player-defeat';
import {SHIROU_AVALON_RECEIPT} from '../../src/ability/shirou-elimination-rescue';
import {finishOpening,humans,dispatch,type Session} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'karna-actual-round-ten:'+('1'.repeat(64)),persistenceScope:'karna-actual-round-ten:'+('2'.repeat(64))};
const k2='p1-servant.karna.skill.sc-karna-2',k3='p1-servant.karna.skill.sc-karna-3',n1='p2-servant.nobunaga.skill.sc-nobunaga-1';
const options={...auth,seed:303,manualAiSteps:true,offlineReplaySnapshots:'none' as const};
function create(mode:'eliminated'|'survives'|'avalon'|'luck'|'frank'){
 const g=mode==='avalon'?createMatchSession({...options,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
  startingMasterIds:['master.kayneth','master.waver','master.shirou-emiya','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.karna','servant.nobunaga','servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki']}):mode==='luck'?createMatchSession({...options,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
  startingMasterIds:['master.kayneth','master.waver','master.artoira','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.karna','servant.nobunaga','servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki']}):mode==='frank'?createMatchSession({...options,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
  startingMasterIds:['master.kayneth','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.frank','servant.nobunaga','servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki']}):createMatchSession({...options,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
  startingMasterIds:['master.kayneth','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.karna','servant.nobunaga','servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki']});
 finishOpening(g);const s=g.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],currentSituationIsClimax:false,terrainAssignments:{}});
 // Bounded round-ten standings following earlier elimination checkpoints. The
 // new elimination, plays, battle result, obligation and next opening are real.
 for(const p of s.players){p.locationId='magic_workshop';p.mana=20;p.vp=p.id==='p1'?(mode==='frank'?1:26):p.id==='p2'?22:p.id==='p3'?(mode==='frank'?26:mode==='survives'||mode==='luck'?22:1):0;if(!['p1','p2','p3'].includes(p.id))p.status='eliminated';}
 s.players[0]!.locationId='miyama_town';s.players[2]!.locationId='miyama_town';return g;
}
function phase(g:Session,step:Parameters<typeof advanceAbilityPhase>[1],actor:string,round=10){advanceAbilityPhase(g.state,step,round);g.state.round.prioritySeat=g.state.players.find(p=>p.id===actor)!.seat;}
function action(g:Session,actor:string,round=10){phase(g,'action',actor,round);initializeActionTurns(g.state);g.state.round.prioritySeat=g.state.players.find(p=>p.id===actor)!.seat;const skip=getLegalActions(g.state,actor).find(a=>a.type==='skip_normal_move');if(skip)dispatch(g,actor,skip);}
function stage(g:Session,actor:string,source:string){dispatch(g,actor,{type:'stage_attack_card',cardInstanceId:source});if(!getLegalActions(g.state,actor).some(a=>a.type==='confirm_staged_attack')){const second=getLegalActions(g.state,actor).find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==source);expect(second).toBeDefined();dispatch(g,actor,second!);}dispatch(g,actor,{type:'confirm_staged_attack'});}
const grow=(g:Session)=>g.state.abilityRuntime!.cardState[n1]?.permanentPowerBonus??0;
function resolveAndAdvance(g:Session,round=10){const native=g as unknown as {resolveBattlePhase():void;finalizeStandardRoundEnd():void;startNextRound():boolean;finishBattleRound():void};native.resolveBattlePhase();
 for(let n=0;n<40&&g.state.round.roundNumber===round;n++){
  const s=g.state,r=s.abilityRuntime!;
  if(r.pendingDecision){const d=r.pendingDecision;dispatch(g,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});}
  else if(r.responseWindows.length){const w=r.responseWindows[0]!;dispatch(g,w.controllerId,{type:'decline_this_window',windowId:w.id});}
  else if(s.round.activePhase==='round_end'){native.finalizeStandardRoundEnd();break;}
  else{native.resolveBattlePhase();if(s.round.activePhase==='cleanup')native.finishBattleRound();else g.advanceToNextDecision();}
 }
 return ()=>{expect(native.startNextRound()).toBe(true);expect(g.state.round.roundNumber).toBe(round+1);};
}
it.each(['eliminated','survives','avalon','luck'] as const)('Karna round-ten real victory resolves only live next-round recipients (%s)',mode=>{
 let g=create(mode),s=g.state;
 phase(g,'advance','p1');dispatch(g,'p1',{type:'activate_ability',cardInstanceId:k2,abilityId:'sc-karna-2.shed-armor'});expect(s.cards.find(c=>c.instanceId===k2)?.zone).toBe('removed_from_game');
 action(g,'p1');stage(g,'p1',k3);action(g,'p2');stage(g,'p2',n1);
 let luckId:string|undefined;
 if(mode==='luck'){
  action(g,'p3');const luck=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='basic.luck'&&c.generatedBy==='p3-master.artoira.skill.s1')!;expect(luck).toBeDefined();
  // Use the actual opening-created entity, not a simulated immunity receipt.
  luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:'p3'};luckId=luck.instanceId;stage(g,'p3',luckId);
 }
 phase(g,'battle','p1');dispatch(g,'p1',{type:'activate_ability',cardInstanceId:k3,abilityId:'sc-karna-3.vasavi-shakti'});
 if(luckId){s.round.prioritySeat=s.players[2]!.seat;dispatch(g,'p3',{type:'activate_ability',cardInstanceId:luckId,abilityId:'basic.luck.immune-to-defeat'});expect(hasActiveRuleModifier(s,'p3','immune_to_defeat','add',{requireActivation:true})).toBe(true);}
 const start=resolveAndAdvance(g);expect(s.abilityRuntime!.karnaNextRoundDefeats).toEqual([expect.objectContaining({controllerId:'p1',targetPlayerId:'p3',originRound:10,dueRound:11})]);
 expect(s.players[2]!.status).toBe(mode==='eliminated'?'eliminated':'active');expect(grow(g)).toBe(mode==='eliminated'?1:0);
 if(mode==='avalon')expect(s.abilityRuntime!.events.filter(e=>e.type===SHIROU_AVALON_RECEIPT)).toEqual([expect.objectContaining({playerId:'p3',roundNumber:10})]);
 start();s=g.state;expect(hasEffectDefeat(s,'p3')).toBe(mode!=='eliminated');expect(grow(g)).toBe(1);
 const assigned=s.abilityRuntime!.events.filter(e=>e.type==='karna_next_round_defeat_assigned'&&e.roundNumber===11);
 const skipped=s.abilityRuntime!.events.filter(e=>e.type==='karna_next_round_defeat_skipped'&&e.roundNumber===11);
 expect(assigned).toHaveLength(mode==='eliminated'?0:1);expect(skipped).toHaveLength(mode==='eliminated'?1:0);
 const before=s.abilityRuntime!.events.length;settleRoundStartPlayerDefeats(s);expect(s.abilityRuntime!.events).toHaveLength(before);
 if(mode!=='eliminated'){const forged=structuredClone(s);const e=forged.abilityRuntime!.events.find(e=>e.type==='karna_next_round_defeat_assigned')!;e.type='karna_next_round_defeat_skipped';e.details={dueRound:'11',reason:'target_eliminated',eliminationEventId:'any-player-eliminated:10:p3'};expect(validEffectDefeatState(forged)).toBe(false);}
 if(mode==='eliminated'){
  expect(skipped[0]?.details).toEqual({dueRound:'11',reason:'target_eliminated',eliminationEventId:'any-player-eliminated:10:p3'});
  const forged=structuredClone(s);const e=forged.abilityRuntime!.events.find(e=>e.type==='karna_next_round_defeat_skipped')!;e.details!.reason='forged';expect(validEffectDefeatState(forged)).toBe(false);
  const noProof=structuredClone(s);noProof.abilityRuntime!.processedEvents=noProof.abilityRuntime!.processedEvents.filter(k=>k!=='any-player-eliminated:10:p3');expect(validEffectDefeatState(noProof)).toBe(false);
  const duplicate=structuredClone(s);duplicate.abilityRuntime!.events.push({...skipped[0]!,type:'karna_next_round_defeat_assigned',details:{dueRound:'11'}});expect(validEffectDefeatState(duplicate)).toBe(false);
  // Exact legacy released receipt shape remains restorable but cannot make an eliminated player effectively defeated again.
  const legacy=s.abilityRuntime!.events.find(e=>e===skipped[0])!;legacy.type='karna_next_round_defeat_assigned';legacy.details={dueRound:'11'};
  expect(validEffectDefeatState(s)).toBe(true);const old=restoreMatchSession(g.serializeSession(),auth);expect(hasEffectDefeat(old.state,'p3')).toBe(false);expect(grow(old)).toBe(1);
  legacy.type='karna_next_round_defeat_skipped';legacy.details={dueRound:'11',reason:'target_eliminated',eliminationEventId:'any-player-eliminated:10:p3'};
 }
 if(luckId)expect(hasActiveRuleModifier(s,'p3','immune_to_defeat','add',{requireActivation:true})).toBe(false); // prior-round Luck expires; it cannot erase the established next-round obligation.
 g=restoreMatchSession(g.serializeSession(),auth);expect(hasEffectDefeat(g.state,'p3')).toBe(mode!=='eliminated');expect(grow(g)).toBe(1);
},20000);
it('Frank legally played self-obligation ends without assigning defeated to an already eliminated owner',()=>{
 let g=create('frank'),s=g.state;action(g,'p1');stage(g,'p1','p1-servant.frank.skill.sc-frank-3');action(g,'p2');stage(g,'p2',n1);phase(g,'battle','p1');
 const start=resolveAndAdvance(g);expect(s.abilityRuntime!.roundStartDefeatObligations).toEqual([expect.objectContaining({controllerId:'p1',originRound:10,dueRound:11})]);expect(s.players[0]!.status).toBe('eliminated');expect(grow(g)).toBe(1);
 start();s=g.state;expect(hasEffectDefeat(s,'p1')).toBe(false);expect(grow(g)).toBe(1);expect(s.abilityRuntime!.events.filter(e=>e.type==='round_start_player_defeat_assigned'&&e.roundNumber===11)).toHaveLength(0);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='round_start_player_defeat_skipped'&&e.roundNumber===11)).toEqual([expect.objectContaining({playerId:'p1',details:{dueRound:'11',reason:'target_eliminated',eliminationEventId:'any-player-eliminated:10:p1'}})]);
 g=restoreMatchSession(g.serializeSession(),auth);expect(hasEffectDefeat(g.state,'p1')).toBe(false);expect(grow(g)).toBe(1);
},20000);

it('a real due-round assignment cannot be rewritten as an earlier elimination skip after a later cutoff',()=>{
 let g=create('eliminated'),s=g.state;
 phase(g,'advance','p1',9);dispatch(g,'p1',{type:'activate_ability',cardInstanceId:k2,abilityId:'sc-karna-2.shed-armor'});
 action(g,'p1',9);stage(g,'p1',k3);action(g,'p2',9);stage(g,'p2',n1);
 phase(g,'battle','p1',9);dispatch(g,'p1',{type:'activate_ability',cardInstanceId:k3,abilityId:'sc-karna-3.vasavi-shakti'});
 resolveAndAdvance(g,9)();s=g.state;expect(s.players[2]!.status).toBe('active');expect(hasEffectDefeat(s,'p3')).toBe(true);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='karna_next_round_defeat_assigned'&&e.roundNumber===10)).toHaveLength(1);
 expect(s.abilityRuntime!.processedEvents).not.toContain('any-player-eliminated:9:p3');
 finishOpening(g);s=g.state;
 for(let n=0;n<20&&(s.abilityRuntime!.pendingDecision||s.abilityRuntime!.responseWindows.length);n++){const r=s.abilityRuntime!,d=r.pendingDecision;if(d)dispatch(g,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});else{const w=r.responseWindows[0]!;dispatch(g,w.controllerId,{type:'decline_this_window',windowId:w.id});}}
 for(const p of s.players)p.locationId='magic_workshop';phase(g,'battle','p1',10);
 resolveAndAdvance(g,10)();s=g.state;expect(s.players[2]!.status).toBe('eliminated');
 expect(s.abilityRuntime!.processedEvents).toContain('any-player-eliminated:10:p3');
 expect(validEffectDefeatState(s)).toBe(true);g=restoreMatchSession(g.serializeSession(),auth);
 const forged=structuredClone(g.state);const old=forged.abilityRuntime!.events.find(e=>e.type==='karna_next_round_defeat_assigned'&&e.roundNumber===10)!;
 old.type='karna_next_round_defeat_skipped';old.details={dueRound:'10',reason:'target_eliminated',eliminationEventId:'any-player-eliminated:9:p3'};
 expect(validEffectDefeatState(forged)).toBe(false);
 old.details.eliminationEventId='any-player-eliminated:10:p3';expect(validEffectDefeatState(forged)).toBe(false);
},20000);
