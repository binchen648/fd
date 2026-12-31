import { expect,it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns, processAbilityEvent } from '../../src/ability/interpreter';
import { finishOpening, humans, playPair, dispatch } from '../acceptance/seven-roster-test-helpers';
import { CARMILLA_S1,CARMILLA_VAMPIRISM } from '../../src/ability/carmilla-vampirism';
import { CARMILLA_DEPLOYMENT_ABILITY,CARMILLA_DEPLOYMENT_OPTION,hasCarmillaVampirismReceipt } from '../../src/ability/carmilla-deployment-choice';
import { quoteAmakusaMana } from '../../src/ability/amakusa-mana-payment';
import { isCurrentAmakusaVassal } from '../../src/ability/amakusa-linked-copy';
import { timedResourceSuppressed } from '../../src/core/rule-overrides';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { nativeRoundAttempt,nativeRoundAttemptEventId,currentNativeAttemptEventAllowed,validNativeRoundAttemptStateForRestore } from '../../src/ability/round-attempt-event';
import { drawLostbeltEvent,LOSTBELT_EVENT_IDS } from '../../src/core/alien-lostbelt-event-pile';
const JULIUS='master.julius';
it('native Julius cannot deploy at advance; own action entry must offer a real battlefield deployment',()=>{
  const room=createMatchSession({seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:humans,startingMasterIds:['master.julius','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);
  expect(room.state.players[0]!.masterCardId).toBe(JULIUS);
  expect(room.state.cards.some(c=>c.instanceId==='p1-'+JULIUS+'.skill.s1'&&c.zone==='skill')).toBe(true);
  room.state.round.activePhase='advance';
  room.state.round.prioritySeat=room.state.players[0]!.seat;
  expect(room.state.players[0]!.locationId).toBeUndefined();
  expect(room.legalDeploymentActions('p1')).toEqual([]);
  const result=room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'miyama_town'});
  expect(result.ok).toBe(false);
  expect(room.passPriority('p1').ok).toBe(true);
  expect(room.state.players[0]!.locationId).toBeUndefined();
  // Bounded action entry after actual advance pass; the real end-to-end phase
  // transition and any response continuation will be separate checks.
  room.state.round.activePhase='action';
  room.state.round.prioritySeat=room.state.players[0]!.seat;
  const actions=room.legalDeploymentActions('p1');
  expect(actions.some(a=>a.type==='deploy_player'&&a.locationId==='miyama_town')).toBe(true);
  expect(actions.some(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')).toBe(false);
});

it('actual advance passes and owner action deployment open action-start only after native entry',()=>{
  const auth={persistenceSecret:'julius-candidate-wip',persistenceScope:'julius-candidate-wip'};
  let room=createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,offlineReplaySnapshots:'none',seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:humans,startingMasterIds:['master.julius','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);
  const current=()=>room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!;
  const send=(actor:string,c:Parameters<typeof room.dispatchPlayerAction>[1])=>{const r=room.dispatchPlayerAction(actor,c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
  for(let i=0;i<60&&room.state.round.activePhase!=='action';i++){
    const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(d){send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
    if(w){send(w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
    if(room.state.round.activePhase==='advance'){
      const player=current(),actions=room.legalDeploymentActions(player.id);
      if(player.id==='p1'){
        expect(actions).toEqual([]);
        expect(room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'miyama_town'}).ok).toBe(false);
      }else if(actions.length){
        const a=actions.find(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop'&&(!a.terrainBid))??actions[0]!;
        if(a.type!=='deploy_player')throw Error('unexpected deploy action');
        send(player.id,{type:'deploy_player',locationId:a.locationId,...(a.terrainBid===undefined?{}:{terrainBid:a.terrainBid})});continue;
      }
    }
    const result=room.passPriority(current().id);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  expect(room.state.round.activePhase).toBe('action');
  // The global action reveal can still be awaiting an authorized response.
  // Entering the phase alone does not grant Julius an executable deployment.
  for(let i=0;i<20;i++){
    const rt=room.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
    if(d||w){
      expect(room.legalDeploymentActions('p1')).toEqual([]);
      expect(room.getPlayerView('p1').legalActions.some(a=>a.type==='deploy_player')).toBe(false);
    }
    if(d)send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
    else break;
  }
  expect(current().id).toBe('p1');
  expect(room.state.players[0]!.locationId).toBeUndefined();
  room=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
  const proof=room.state.abilityRuntime!.events.find(e=>e.type==='julius_advance_deferred'&&e.playerId==='p1')!;
  expect(proof).toBeDefined();
  const clone=(v:typeof proof)=>structuredClone(v);
  room.state.abilityRuntime!.events.push(clone(proof));
  expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth)).toThrow();
  room.state.abilityRuntime!.events.pop();
  const previous=proof.playerId;
  proof.playerId='p2';
  expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth)).toThrow();
  proof.playerId=previous;
  const runtime=room.state.abilityRuntime!;
  const proofIndex=runtime.events.indexOf(proof), markerIndex=runtime.processedEvents.findIndex(id=>id.startsWith('julius-stealth:')&&id.endsWith(':p1:julius_advance_deferred'));
  expect(proofIndex).toBeGreaterThanOrEqual(0);
  expect(markerIndex).toBeGreaterThanOrEqual(0);
  const marker=runtime.processedEvents[markerIndex]!;
  runtime.events.splice(proofIndex,1);runtime.processedEvents.splice(markerIndex,1);
  expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth)).toThrow();
  runtime.events.splice(proofIndex,0,proof);runtime.processedEvents.splice(markerIndex,0,marker);
  const r=room.state.abilityRuntime!,round=room.state.round.roundNumber,actionKey='action-turn-start:'+round+':p1';
  expect(r.processedEvents).not.toContain(actionKey);
  expect(room.getPlayerView('p1').legalActions.every(a=>a.type==='deploy_player')).toBe(true);
  for(const who of ['p2','spectator:julius'])expect(room.projectToClientState(who).view.legalActions.some(a=>a.type==='deploy_player')).toBe(false);
  expect(room.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(false);
  expect(room.passPriority('p1').ok).toBe(false);
  expect(room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'magic_workshop'}).ok).toBe(false);
  room.advanceToNextDecision();
  expect(current().id).toBe('p1');
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='julius_deployment_unavailable'&&e.playerId==='p1')).toBe(false);
  expect(room.state.abilityRuntime!.processedEvents).not.toContain(actionKey);
  send('p1',{type:'deploy_player',locationId:'miyama_town'});
  expect(room.state.players[0]!.locationId).toBe('miyama_town');
  for(const who of ['p1','p2','spectator:julius']){
    const projected=room.projectToClientState(who);
    expect(projected.view.players.find(p=>p.id==='p1')?.locationId).toBe('miyama_town');
    expect(projected.logs.some(row=>row.type==='player_deployed'&&row.payload?.playerId==='p1'&&row.payload?.locationId==='miyama_town')).toBe(true);
  }
  for(let i=0;i<20;i++){
    const rt=room.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
    if(d)send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
    else break;
  }
  expect(room.state.abilityRuntime!.processedEvents.filter(id=>id===actionKey)).toHaveLength(1);
  expect(room.state.abilityRuntime!.processedEvents).toContain('deploy:'+round+':p1');
  expect(room.legalDeploymentActions('p1')).toEqual([]);
  expect(room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'shinto'}).ok).toBe(false);
  expect(restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth).state.players[0]!.locationId).toBe('miyama_town');
  const live=room.state.abilityRuntime!;
  const beforeEvents=live.events,beforeKeys=live.processedEvents;
  live.events=beforeEvents.filter(e=>e.type!=='julius_advance_deferred'&&e.type!=='julius_deferred_deployed');
  live.processedEvents=beforeKeys.filter(id=>!id.startsWith('julius-stealth:'));
  expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth)).toThrow();
  live.events=beforeEvents;live.processedEvents=beforeKeys;
});

function blackScorpionSetup(){
  const room=createMatchSession({seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.julius','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  return prepareBlackScorpion(room);
}
function prepareBlackScorpion(room:ReturnType<typeof createMatchSession>){
  finishOpening(room);
  const s=room.state,p=s.players[0]!,round=s.round.roundNumber;
  expect(p.masterCardId).toBe(JULIUS);expect(p.servantCardId).toBe('servant.shakespeare');
  // Bounded first action after ordinary placement; the actual grant is native.
  s.round.activePhase='action';s.round.prioritySeat=p.seat;
  p.locationId='miyama_town';p.mana=12;initializeActionTurns(s);
  expect(room.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
  const cmd={type:'activate_ability' as const,cardInstanceId:'p1-servant.shakespeare.skill.sc-shakespeare-2',abilityId:'sc-shakespeare-2.role-reversal'};
  const grant=room.dispatchPlayerAction('p1',cmd);
  expect(grant.ok,JSON.stringify(grant.rejection)).toBe(true);
  expect(s.cards.find(c=>c.instanceId==='master-ascension:p1:'+JULIUS+'.skill.ascension')?.zone).toBe('skill');
  advanceAbilityPhase(room.state,'advance',round+1);
  delete room.state.players[0]!.locationId;room.state.round.prioritySeat=room.state.players[0]!.seat;
  expect(room.state.players[0]!.locationId).toBeUndefined();
  expect(room.passPriority('p1').ok).toBe(true);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='julius_advance_deferred'&&e.playerId==='p1'&&e.roundNumber===round+1)).toBe(true);
  room.state.round.activePhase='action';room.state.round.prioritySeat=room.state.players[0]!.seat;
  return {room,s:room.state,p:()=>room.state.players[0]!};
}
it('only a real Shakespeare-unlocked Black Scorpion permits deferred Workshop deployment',()=>{
  const {room,s,p}=blackScorpionSetup();
  expect(room.legalDeploymentActions('p1').some(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')).toBe(true);
  const asc=s.cards.find(c=>c.instanceId==='master-ascension:p1:'+JULIUS+'.skill.ascension')!;
  asc.zone='removed_from_game';
  expect(room.legalDeploymentActions('p1').some(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')).toBe(false);
  asc.zone='skill';
  const deploy=room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'magic_workshop'});
  expect(deploy.ok,JSON.stringify(deploy.rejection)).toBe(true);
  expect(p().locationId).toBe('magic_workshop');
});
it('real Black Scorpion action delay pays exactly two mana once, allows normal owner action, then deploys at own battle decision',()=>{
  const {room,s,p}=blackScorpionSetup();
  const cmd={type:'activate_ability' as const,cardInstanceId:'master-ascension:p1:'+JULIUS+'.skill.ascension',abilityId:'julius.black-scorpion-delay'};
  expect(room.getPlayerView('p1').legalActions).toContainEqual(cmd);
  const before=p().mana;
  p().mana=1;
  expect(room.getPlayerView('p1').legalActions).not.toContainEqual(cmd);
  expect(room.dispatchPlayerAction('p1',cmd).ok).toBe(false);
  expect(p().mana).toBe(1);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='julius_delay_mana_paid'&&e.playerId==='p1')).toBe(false);
  p().mana=before;
  const result=room.dispatchPlayerAction('p1',cmd);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(p().mana).toBe(before-2);
  expect(p().locationId).toBeUndefined();
  const paid=room.state.abilityRuntime!.events.find(e=>e.type==='julius_delay_mana_paid'&&e.playerId==='p1')!;
  expect(paid.details).toMatchObject({nominal:'2',actualOwn:'2'});
  expect(room.dispatchPlayerAction('p1',cmd).ok).toBe(false);
  expect(room.legalDeploymentActions('p1')).toEqual([]);
  expect(room.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
  // Bounded source-loss state after the real payment: no new active
  // Black Scorpion permission, but the paid battle-deployment obligation persists.
  room.state.cards.find(c=>c.instanceId===cmd.cardInstanceId)!.zone='removed_from_game';
  advanceAbilityPhase(s,'battle',s.round.roundNumber);
  s.round.prioritySeat=s.players[1]!.seat;
  expect(room.legalDeploymentActions('p1')).toEqual([]);
  s.round.prioritySeat=p().seat;
  expect(room.legalDeploymentActions('p1').some(a=>a.type==='deploy_player'&&a.locationId==='miyama_town')).toBe(true);
  expect(room.legalDeploymentActions('p1').some(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')).toBe(false);
  expect(p().mana).toBe(before-2);
  expect(room.passPriority('p1').ok).toBe(false);
  const deployed=room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'miyama_town'});
  expect(deployed.ok,JSON.stringify(deployed.rejection)).toBe(true);
  expect(p().locationId).toBe('miyama_town');
  expect(room.legalDeploymentActions('p1')).toEqual([]);
});
it('native Julius vassal cannot borrow Amakusa mana before his own deferred deployment',()=>{
  const auth={persistenceSecret:'julius-unplaced-amakusa',persistenceScope:'julius-unplaced-amakusa'};
  const native=createMatchSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.julius','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  const {room,s,p}=prepareBlackScorpion(native);
  const leader=s.players.find(x=>x.masterCardId==='master.amakusa')!;
  expect(isCurrentAmakusaVassal(s,leader.id,'p1')).toBe(true);
  // Bound the leader on another battlefield; Julius remains genuinely unplaced
  // after the real advance skip and Shakespeare's native ascension unlock.
  leader.locationId='shinto';leader.mana=8;
  const cmd={type:'activate_ability' as const,cardInstanceId:'master-ascension:p1:'+JULIUS+'.skill.ascension',abilityId:'julius.black-scorpion-delay'};
  expect(p().locationId).toBeUndefined();expect(quoteAmakusaMana(s,'p1')).toBeUndefined();
  p().mana=1;
  expect(room.getPlayerView('p1').legalActions).not.toContainEqual(cmd);
  expect(room.dispatchPlayerAction('p1',cmd).ok).toBe(false);
  expect(p().mana).toBe(1);expect(leader.mana).toBe(8);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(0);
  p().mana=2;
  expect(room.getPlayerView('p1').legalActions).toContainEqual(cmd);
  const paid=room.dispatchPlayerAction('p1',cmd);
  expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(p().mana).toBe(0);expect(leader.mana).toBe(8);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(s.abilityRuntime!.events.find(e=>e.type==='julius_delay_mana_paid')?.details).toMatchObject({nominal:'2',actualOwn:'2'});
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
  expect(restored.state.players.find(x=>x.id==='p1')?.mana).toBe(0);
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(0);
  // After actual legal battle deployment, the same vassal/leader on different
  // fields finally has a genuine common borrowing quote, not a forged one.
  advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=p().seat;
  const entry=room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'miyama_town'});
  expect(entry.ok,JSON.stringify(entry.rejection)).toBe(true);
  expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe(leader.id);
});
function paidBlackScorpion(){
  const result=blackScorpionSetup(),{room,p}=result;
  const cmd={type:'activate_ability' as const,cardInstanceId:'master-ascension:p1:'+JULIUS+'.skill.ascension',abilityId:'julius.black-scorpion-delay'};
  const before=p().mana;expect(room.dispatchPlayerAction('p1',cmd).ok).toBe(true);expect(p().mana).toBe(before-2);
  return {...result,cmd,before};
}
it('real Black Scorpion paid obligation restores before and after bounded source loss',()=>{
  const {room,cmd,before}=paidBlackScorpion();
  expect(restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession()))).state.players[0]!.mana).toBe(before-2);
  expect(room.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
  room.state.cards.find(c=>c.instanceId===cmd.cardInstanceId)!.zone='removed_from_game';
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())));
  expect(restored.state.players[0]!.mana).toBe(before-2);
  advanceAbilityPhase(restored.state,'battle',restored.state.round.roundNumber);
  restored.state.round.prioritySeat=restored.state.players[0]!.seat;
  expect(restored.legalDeploymentActions('p1').some(a=>a.type==='deploy_player'&&a.locationId==='miyama_town')).toBe(true);
  expect(restored.legalDeploymentActions('p1').some(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')).toBe(false);
});
it.each(['0','1','3'])('real Black Scorpion payment signed restore rejects forged actual own debit %s',amount=>{
  const {room}=paidBlackScorpion();
  const paid=room.state.abilityRuntime!.events.find(e=>e.type==='julius_delay_mana_paid'&&e.playerId==='p1')!;
  expect(paid.details).toMatchObject({nominal:'2',actualOwn:'2'});
  paid.details!.actualOwn=amount;
  expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())))).toThrow();
});
function agingSetup(){
  const room=createMatchSession({seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.julius','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);
  return room;
}
it('Rapid Aging at real round-end offers both legal branches and removes exactly the chosen two own discard cards',()=>{
  let room=agingSetup();
  const s=room.state;
  // Bounded hand/discard inventory from the genuine native deck, not a
  // fabricated target/card definition. The round-end trigger is real.
  const own=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck').slice(0,2);
  expect(own).toHaveLength(2);own.forEach(c=>{c.zone='discard';c.visibility={scope:'public'};});
  const hand=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId);
  expect(hand.length).toBeGreaterThan(0);
  advanceAbilityPhase(s,'round_end',s.round.roundNumber);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d?.controllerId).toBe('p1');
  expect(d.candidates.slice().sort()).toEqual(['julius-aging-random','julius-aging-remove']);
  for(const who of ['p2','spectator:julius'])expect(room.projectToClientState(who).view.legalActions.some(a=>a.type==='choose_target')).toBe(false);
  room=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())));
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['julius-aging-remove']}).ok).toBe(true);
  const pick=room.state.abilityRuntime!.pendingDecision!;
  expect(pick.candidates.slice().sort()).toEqual(own.map(c=>c.instanceId).sort());
  expect(room.projectToClientState('p1').view.legalActions).toContainEqual(expect.objectContaining({type:'choose_target',decisionId:pick.id,candidates:pick.candidates}));
  for(const who of ['p2','spectator:julius'])expect(room.projectToClientState(who).view.legalActions.some(a=>a.type==='choose_target')).toBe(false);
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pick.id,selectedIds:own.map(c=>c.instanceId)}).ok).toBe(true);
  expect(room.state.cards.filter(c=>own.some(o=>c.instanceId===o.instanceId)).every(c=>c.zone==='removed_from_game')).toBe(true);
  expect(room.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId)).toEqual(hand);
});
it.each([false,true])('Rapid Aging random branch is mandatory when alone and chooses no individual hand card (%s)',both=>{
  const room=agingSetup(),s=room.state;
  if(both)for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck').slice(0,2)){c.zone='discard';c.visibility={scope:'public'};}
  const hand=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId);
  const round=s.round.roundNumber;
  advanceAbilityPhase(s,'round_end',round);
  const d=room.state.abilityRuntime!.pendingDecision;
  const phaseIds=room.state.abilityRuntime!.processedEvents.filter(id=>/^phase-[1-9][0-9]*$/.test(id));
  const event=d?.context.event??{id:phaseIds[phaseIds.length-1]!,type:'round_end'};
  if(both){
    expect(d?.candidates).toContain('julius-aging-random');
    expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d!.id,selectedIds:['julius-aging-random']}).ok).toBe(true);
  }else expect(d).toBeUndefined();
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
  const discarded=()=>room.state.cards.filter(c=>hand.includes(c.instanceId)&&c.zone==='discard').map(c=>c.instanceId);
  expect(discarded()).toHaveLength(1);
  const once=discarded();processAbilityEvent(room.state,event);
  expect(discarded()).toEqual(once);
});

it.each([false,true])('Rapid Aging fallback draws one real card then random-discards it, or leaves empty inventory unchanged (%s empty deck)',empty=>{
  const room=agingSetup(),s=room.state;
  for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&(c.zone==='hand'||c.zone==='discard')))c.zone='deck';
  if(empty)for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'))c.zone='removed_from_game';
  const deck=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck').map(c=>c.instanceId);
  advanceAbilityPhase(s,'round_end',s.round.roundNumber);
  const after=room.state.cards;
  expect(after.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')).toHaveLength(0);
  expect(after.filter(c=>deck.includes(c.instanceId)&&c.zone==='discard')).toHaveLength(empty?0:1);
  expect(after.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck')).toHaveLength(empty?0:deck.length-1);
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
});
it('Rapid Aging real one-card discard recycle produces a draw then a real random discard',()=>{
  const room=agingSetup(),s=room.state;
  const pool=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['deck','discard','hand'].includes(c.zone));
  expect(pool.length).toBeGreaterThan(1);
  for(const c of pool)c.zone='removed_from_game';
  pool[0]!.zone='discard';pool[0]!.visibility={scope:'public'};
  const cardId=pool[0]!.instanceId;
  advanceAbilityPhase(s,'round_end',s.round.roundNumber);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='visual_deck_draw_committed'&&e.cardInstanceId===cardId&&e.abilityId==='julius.rapid-aging')).toBe(true);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='random_hand_discard'&&e.cardInstanceId===cardId&&e.abilityId==='julius.rapid-aging')).toBe(true);
  expect(room.state.cards.find(c=>c.instanceId===cardId)?.zone).toBe('discard');
});

it('Rapid Aging cannot manufacture a draw under the real Sitonai freeze',()=>{
  const room=createMatchSession({seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.julius','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.sitonai','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);
  const s=room.state;
  s.round.activePhase='action';s.round.prioritySeat=s.players[1]!.seat;
  s.players[1]!.locationId='shinto';s.players[1]!.mana=20;initializeActionTurns(s);
  dispatch(room,'p2',{type:'skip_normal_move'});
  const src='p2-servant.sitonai.skill.sc-sitonai-2';
  playPair(room,'p2',src);
  const command={type:'activate_ability' as const,cardInstanceId:src,abilityId:'sc-sitonai-2.freeze-draw'};
  dispatch(room,'p2',command);
  for(let i=0;i<20;i++){
    const d=room.state.abilityRuntime!.pendingDecision,w=room.state.abilityRuntime!.responseWindows[0];
    if(d)dispatch(room,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)dispatch(room,w.controllerId,{type:'decline_this_window',windowId:w.id});
    else break;
  }
  expect(timedResourceSuppressed(room.state,'normal_card_draw','p1')).toBe(true);
  for(const c of room.state.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','discard'].includes(c.zone)))c.zone='deck';
  const deck=room.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck').map(c=>c.instanceId);
  advanceAbilityPhase(room.state,'round_end',room.state.round.roundNumber);
  expect(room.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck').map(c=>c.instanceId)).toEqual(deck);
  expect(room.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')).toHaveLength(0);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='visual_deck_draw_committed'&&e.playerId==='p1'&&e.abilityId==='julius.rapid-aging')).toBe(false);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='julius_aging_settled'&&e.playerId==='p1'&&e.details?.mode==='unavailable')).toBe(true);
});
function aiJuliusSetup(){
  const room=createMatchSession({seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p2','p3','p4','p5','p6','p7'],humanPlayerId:'p2',
    startingMasterIds:['master.julius','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);return room;
}
it('AI Julius actually skips advance and submits one own deferred deployment through projected legal actions',()=>{
  const room=aiJuliusSetup(),s=room.state;
  advanceAbilityPhase(s,'advance',s.round.roundNumber);
  s.round.prioritySeat=s.players[0]!.seat;
  expect(s.players[0]!.locationId).toBeUndefined();
  const step=room.stepAiOnce();
  expect(step.acted,JSON.stringify(step)).toBe(true);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='julius_advance_deferred'&&e.playerId==='p1')).toHaveLength(1);
  expect(room.state.players[0]!.locationId).toBeUndefined();
  // Enter bounded owner action after real AI skip, like the first route test.
  room.state.round.activePhase='action';room.state.round.prioritySeat=room.state.players[0]!.seat;
  initializeActionTurns(room.state);
  const deploy=room.stepAiOnce();
  expect(deploy.acted,JSON.stringify(deploy)).toBe(true);
  expect(room.state.players[0]!.locationId).toMatch(/^(miyama_town|shinto)$/);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='julius_deferred_deployed'&&e.playerId==='p1')).toHaveLength(1);
});
it('AI Julius resolves real Rapid Aging owner-only options with no host or extra action',()=>{
  const room=aiJuliusSetup(),s=room.state;
  for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck').slice(0,2)){c.zone='discard';c.visibility={scope:'public'};}
  advanceAbilityPhase(s,'round_end',s.round.roundNumber);
  expect(room.state.abilityRuntime!.pendingDecision?.controllerId).toBe('p1');
  for(let i=0;i<4&&room.state.abilityRuntime!.pendingDecision;i++){
    const step=room.stepAiOnce();
    expect(step.acted,JSON.stringify(step)).toBe(true);
  }
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='julius_aging_settled'&&e.playerId==='p1')).toHaveLength(1);
});

it('Julius with no actual legal destination and no paid-delay choice skips only deployment, not the whole owner action',()=>{
  const room=agingSetup(),s=room.state;
  advanceAbilityPhase(s,'advance',s.round.roundNumber);s.round.prioritySeat=s.players[0]!.seat;
  expect(room.passPriority('p1').ok).toBe(true);
  s.round.activePhase='action';s.round.prioritySeat=s.players[0]!.seat;
  initializeActionTurns(s);
  Object.assign(s.modeState!,{closedLocations:['miyama_town','shinto']});
  expect(room.legalDeploymentActions('p1')).toEqual([]);
  const round=s.round.roundNumber;
  room.advanceToNextDecision();
  expect(room.state.round.prioritySeat).toBe(room.state.players[0]!.seat);
  expect(room.state.players[0]!.locationId).toBeUndefined();
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='julius_deployment_unavailable'&&e.playerId==='p1')).toHaveLength(1);
  expect(room.state.abilityRuntime!.processedEvents).toContain('action-turn-start:'+round+':p1');
  expect(room.state.abilityRuntime!.processedEvents).not.toContain('deploy-location:'+round+':p1');
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())));
  expect(restored.state.players[0]!.locationId).toBeUndefined();
  expect(restored.state.abilityRuntime!.processedEvents).toContain('action-turn-start:'+round+':p1');
  expect(room.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
});
it('Julius with no destination but a legal paid delay cannot skip it; after paying, impossible battle deployment does not create a location',()=>{
  const {room,s,p}=blackScorpionSetup();
  Object.assign(s.modeState!,{closedLocations:['miyama_town','shinto','magic_workshop']});
  const cmd={type:'activate_ability' as const,cardInstanceId:'master-ascension:p1:'+JULIUS+'.skill.ascension',abilityId:'julius.black-scorpion-delay'};
  expect(room.legalDeploymentActions('p1')).toEqual([]);
  expect(room.getPlayerView('p1').legalActions).toContainEqual(cmd);
  room.advanceToNextDecision();
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='julius_deployment_unavailable'&&e.playerId==='p1')).toBe(false);
  const before=p().mana;expect(room.dispatchPlayerAction('p1',cmd).ok).toBe(true);expect(p().mana).toBe(before-2);
  advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=p().seat;
  expect(room.legalDeploymentActions('p1')).toEqual([]);
  room.advanceToNextDecision();
  expect(room.state.round.prioritySeat).toBe(p().seat);
  expect(p().locationId).toBeUndefined();
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='julius_deployment_unavailable'&&e.playerId==='p1')).toHaveLength(1);
  expect(room.state.abilityRuntime!.processedEvents).not.toContain('deploy-location:'+s.round.roundNumber+':p1');
  expect(p().mana).toBe(before-2);
  expect(restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession()))).state.players[0]!.locationId).toBeUndefined();
  const live=room.state.abilityRuntime!,events=live.events,keys=live.processedEvents;
  live.events=events.filter(e=>e.type!=='julius_deployment_unavailable');
  live.processedEvents=keys.filter(k=>!k.endsWith(':julius_deployment_unavailable'));
  expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())))).toThrow();
  live.events=events;live.processedEvents=keys;
});

it('AI Julius settles unavailable deployment once and acts again without a phantom deployment',()=>{
  const room=aiJuliusSetup(),s=room.state;
  advanceAbilityPhase(s,'advance',s.round.roundNumber);s.round.prioritySeat=s.players[0]!.seat;
  expect(room.stepAiOnce().acted).toBe(true);
  s.round.activePhase='action';s.round.prioritySeat=s.players[0]!.seat;initializeActionTurns(s);
  Object.assign(s.modeState!,{closedLocations:['miyama_town','shinto']});
  expect(room.stepAiOnce().acted).toBe(true);
  expect(room.state.players[0]!.locationId).toBeUndefined();
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='julius_deployment_unavailable'&&e.playerId==='p1')).toHaveLength(1);
  expect(room.stepAiOnce().acted).toBe(true);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='julius_deployment_unavailable'&&e.playerId==='p1')).toHaveLength(1);
});

it('native Nursery restarts the same numbered round and Julius owes exactly the new action deployment and entry',()=>{
 const auth={persistenceSecret:'julius-native-nursery-attempt',persistenceScope:'julius-native-nursery-attempt'};
 let room=createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,offlineReplaySnapshots:'none',seed:31,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
   startingMasterIds:['master.julius','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.nursery','servant.artoria-alt','servant.achilles','servant.drake','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 finishOpening(room);
 const state=()=>room.state,rt=()=>state().abilityRuntime!;
 const drain=()=>{for(let i=0;i<20;i++){
  const d=rt().pendingDecision,w=rt().responseWindows[0];
  if(d)dispatch(room,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
  else if(w)dispatch(room,w.controllerId,{type:'decline_this_window',windowId:w.id});else return;
 }throw new Error('native Julius/Nursery continuation did not settle');};
 const owner=()=>state().players.find(p=>p.id==='p1')!;
 const source=state().cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
 // Bounded first-round setup, but the residual itself is actually played and paid.
 state().round.activePhase='action';state().round.prioritySeat=owner().seat;owner().locationId='miyama_town';owner().mana=20;
 state().eventPlacements=[];state().currentSituationModifiers=[];Object.assign(state().modeState!,{cardPlayForbids:[],closedLocations:[]});
 state().currentSituationCardId='situation.turning_point';delete state().currentSituationColorToken;refreshDerivedCardPlayForbids(state());
 dispatch(room,'p1',{type:'skip_normal_move'});playPair(room,'p1',source.instanceId);drain();
 expect(rt().cardState[source.instanceId]).toMatchObject({active:true,faceDown:false,playedRound:1});
 advanceAbilityPhase(state(),'advance',2);
 const india='event.alien_god.creation_destruction_cycle';
 state().lostbeltEventPile={version:1,remaining:[india,...LOSTBELT_EVENT_IDS.filter(id=>id!==india)],drawn:[]};
 state().round.prioritySeat=owner().seat;delete owner().locationId;delete state().players[1]!.locationId;
 for(const p of state().players.slice(2)){p.status='eliminated';delete p.locationId;}
 const enterAction=(destination:'miyama_town'|'shinto',attempt:number)=>{
   expect(state().round.activePhase).toBe('advance');
   expect(room.legalDeploymentActions('p1')).toEqual([]);
   expect(room.passPriority('p1').ok).toBe(true);
   expect(owner().locationId).toBeUndefined();
   dispatch(room,'p2',{type:'deploy_player',locationId:destination});drain();
   expect(state().round).toMatchObject({roundNumber:2,activePhase:'action',prioritySeat:owner().seat});
   const deploy=nativeRoundAttemptEventId(state(),'deploy-location','p1'),action=nativeRoundAttemptEventId(state(),'action-turn-start','p1');
   expect(nativeRoundAttempt(state())).toBe(attempt);
   expect(rt().processedEvents).not.toContain(deploy);expect(rt().processedEvents).not.toContain(action);
   expect(room.legalDeploymentActions('p1').some(a=>a.type==='deploy_player'&&a.locationId===destination)).toBe(true);
   // The second attempt must be restorable while genuinely awaiting deployment.
   if(attempt){
     expect(validNativeRoundAttemptStateForRestore(state())).toBe(true);
     const changed=structuredClone(state()),changedRt=changed.abilityRuntime!;
     changedRt.processedEvents=changedRt.processedEvents.filter(k=>k!=='julius-stealth:2:1:p1:julius_advance_deferred');
     expect(validNativeRoundAttemptStateForRestore(changed)).toBe(false);
     const wrongActor=structuredClone(state());wrongActor.round.prioritySeat=state().players[1]!.seat;
     expect(validNativeRoundAttemptStateForRestore(wrongActor)).toBe(false);
     room=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
     expect(room.legalDeploymentActions('p1').length).toBeGreaterThan(0);
   }
   dispatch(room,'p1',{type:'deploy_player',locationId:destination});drain();
   expect(owner().locationId).toBe(destination);
   expect(rt().processedEvents.filter(id=>id===deploy)).toHaveLength(1);
   expect(rt().processedEvents.filter(id=>id===action)).toHaveLength(1);
   expect(rt().deploymentHistoryThisRound?.byPlayer.p1).toEqual([destination]);
 };
 enterAction('miyama_town',0);
 expect(drawLostbeltEvent(state())).toBe(india);
 state().eventPlacements=[{eventCardId:india,locationId:'miyama_town',visibility:{scope:'public'},battleModifiers:[],ruleInstanceId:'lostbelt-julius-nursery-fixture'}];
 state().players[1]!.mana=20;state().round.prioritySeat=state().players[1]!.seat;
 dispatch(room,'p2',{type:'skip_normal_move'});
 const phantasm=state().cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.artoria-alt.skill.sc-artoria-alt-1')!;
 playPair(room,'p2',phantasm.instanceId);
 // Advance actual action end and actual India defeat; no fabricated restart row.
 state().round.activePhase='action';state().round.startingSeat=owner().seat;state().round.prioritySeat=state().players[1]!.seat;
 const progress={movement:'skipped',regularPlay:'complete'};
 Object.assign(state().modeState!,{actionTurns:{version:1,round:2,byPlayer:{p1:progress,p2:progress}}});
 room.advanceToNextDecision();expect(state().round.activePhase).toBe('battle');
 (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(state().round).toMatchObject({roundNumber:2,activePhase:'preparation'});
 expect(rt().events.filter(e=>e.type==='round_restarted_from_preparation')).toHaveLength(1);
 expect(rt().deploymentHistoryThisRound?.byPlayer.p1??[]).toEqual([]);
 for(let i=0;i<20&&state().round.activePhase==='preparation';i++){
  drain();if(state().round.activePhase==='preparation')expect(room.passPriority(state().players.find(p=>p.seat===state().round.prioritySeat)!.id).ok).toBe(true);
 }
 enterAction('shinto',1);
 expect(rt().processedEvents.filter(id=>id.startsWith('deploy-location:2:p1'))).toEqual(['deploy-location:2:p1','deploy-location:2:p1:nursery-attempt:1']);
 expect(rt().events.filter(e=>e.type==='julius_deferred_deployed'&&e.playerId==='p1'&&e.roundNumber===2).map(e=>[e.details?.epoch,e.details?.locationId])).toEqual([['0','miyama_town'],['1','shinto']]);
 room=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
 expect(owner().locationId).toBe('shinto');expect(rt().deploymentHistoryThisRound?.byPlayer.p1).toEqual(['shinto']);
 // Stale old canonical identity and a different actor cannot forge new entry.
 const current=nativeRoundAttemptEventId(state(),'deploy-location','p1');
 expect(currentNativeAttemptEventAllowed(state(),{id:'deploy-location:2:p1',type:'after_player_deployed_to_location',playerId:'p1',locationId:'shinto'})).toBe(false);
 expect(currentNativeAttemptEventAllowed(state(),{id:current,type:'after_player_deployed_to_location',playerId:'p2',locationId:'shinto'})).toBe(false);
});

it.each(['action','battle','advance'] as const)('native Carmilla previous Vampirism only constrains a true advance deployment, not Julius %s',phase=>{
  const auth={persistenceSecret:'julius-real-carmilla',persistenceScope:'julius-real-carmilla'};
  let room=createMatchSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.julius','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.carmilla','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);
  const state=()=>room.state, actor=phase==='advance'?'p3':'p1';
  const p=(id:string)=>state().players.find(x=>x.id===id)!;
  const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{const r=room.dispatchPlayerAction(id,cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);};
  const drain=()=>{for(let i=0;i<24;i++){const r=state().abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];if(d)send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});else return;}};
  const s=state();s.round.activePhase='action';s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  s.modeState.cardPlayForbids=[];s.modeState.closedLocations=[];s.modeState.terrainAssignments={};
  for(const pl of s.players){pl.locationId=pl.id===actor||pl.id==='p2'?'miyama_town':'recon';pl.mana=12;}
  initializeActionTurns(s);
  const basic=(id:string)=>s.cards.filter(c=>c.ownerPlayerId===id&&['deck','hand'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>=2).sort((a,b)=>Number(s.abilityRuntime!.pack.cards[b.definitionId]?.cardFace.basePower)-Number(s.abilityRuntime!.pack.cards[a.definitionId]?.cardFace.basePower));
  const attacker=basic(actor).slice(0,2), companion=basic('p2')[0]!, vamp=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId===CARMILLA_S1)!;
  expect(attacker).toHaveLength(2);expect(companion&&vamp).toBeDefined();
  for(const c of [...attacker,companion]){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:c.ownerPlayerId};}
  s.round.prioritySeat=p(actor).seat;send(actor,{type:'skip_normal_move'});
  if(actor==='p1')send('p1',{type:'activate_ability',cardInstanceId:'p1-servant.shakespeare.skill.sc-shakespeare-2',abilityId:'sc-shakespeare-2.role-reversal'});
  for(const c of attacker)send(actor,{type:'stage_attack_card',cardInstanceId:c.instanceId});
  send(actor,{type:'confirm_staged_attack'});drain();
  s.round.prioritySeat=p('p2').seat;send('p2',{type:'skip_normal_move'});
  send('p2',{type:'stage_attack_card',cardInstanceId:vamp.instanceId});send('p2',{type:'stage_attack_card',cardInstanceId:companion.instanceId,faceDown:true});
  send('p2',{type:'confirm_staged_attack'});drain();
  const battleRound=s.round.roundNumber;
  p('p2').mana=5; // actual positive gain room, not already capped
  advanceAbilityPhase(s,'battle',battleRound);s.round.prioritySeat=p('p2').seat;
  send('p2',{type:'activate_ability',cardInstanceId:vamp.instanceId,abilityId:CARMILLA_VAMPIRISM});
  (room as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  const target=state().abilityRuntime!.pendingDecision;
  if(target?.context.abilityId===CARMILLA_VAMPIRISM||target?.context.abilityId===CARMILLA_VAMPIRISM+'.settle'){expect(target.candidates).toContain(actor);send('p2',{type:'choose_target',decisionId:target.id,selectedIds:[actor]});}drain();
  if(state().abilityRuntime!.pendingBattleTerminalEvent)(room as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  drain();
  expect(state().abilityRuntime!.events.filter(e=>e.type==='carmilla_vampirism_mana_transferred')).toEqual([expect.objectContaining({playerId:actor,controllerId:'p2',delta:2})]);
  const next=battleRound+1;
  advanceAbilityPhase(state(),'advance',next);for(const pl of state().players)delete pl.locationId;
  state().modeState.terrainAssignments={};state().modeState.closedLocations=[];state().modeState.cardPlayForbids=[];state().eventPlacements=[];state().currentSituationModifiers=[];
  state().round.prioritySeat=p(actor).seat;state().round.startingSeat=p(actor).seat;p('p2').mana=5;p(actor).mana=6;
  expect(hasCarmillaVampirismReceipt(state(),'p2',actor)).toBe(true);
  if(actor==='p1'){
    expect(room.passPriority(actor).ok).toBe(true);
    state().round.activePhase='action';state().round.prioritySeat=p(actor).seat;
    if(phase==='battle'){
      send(actor,{type:'activate_ability',cardInstanceId:'master-ascension:p1:'+JULIUS+'.skill.ascension',abilityId:'julius.black-scorpion-delay'});
      advanceAbilityPhase(state(),'battle',next);state().round.prioritySeat=p(actor).seat;
    }
  }
  const before=p('p2').mana;const deploy={type:'deploy_player' as const,locationId:'shinto' as const};
  expect(room.getPlayerView(actor).legalActions).toContainEqual(deploy);
  send(actor,deploy);
  if(phase==='advance'){
    const pending=room.getPlayerView('p2').pendingDecision!;
    expect(pending?.abilityId).toBe(CARMILLA_DEPLOYMENT_ABILITY);
    expect(pending.candidates).toContain(CARMILLA_DEPLOYMENT_OPTION+'miyama_town');
    send('p2',{type:'choose_target',decisionId:pending.id,selectedIds:[CARMILLA_DEPLOYMENT_OPTION+'miyama_town']});
    expect(p('p2').mana).toBe(before-2);
    send(actor,{type:'deploy_player',locationId:'miyama_town'});
    expect(p(actor).locationId).toBe('miyama_town');
  }else{
    expect(p(actor).locationId).toBe('shinto');
    expect(room.getPlayerView('p2').pendingDecision).toBeUndefined();
    expect(state().modeState.carmillaDeploymentChoice).toBeUndefined();
    expect(p('p2').mana).toBe(before);
    expect(room.legalDeploymentActions(actor)).toEqual([]);
  }
  room=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
  expect(p(actor).locationId).toBe(phase==='advance'?'miyama_town':'shinto');
  expect(p('p2').mana).toBe(phase==='advance'?before-2:before);
});
