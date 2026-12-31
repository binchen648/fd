import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { isCanonicalGenericPendingDecisionForRestore, isDeferredAbilityRuntimeProvenanceValidForRestore } from '../../src/ability/interpreter';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth = { persistenceSecret:'parvati-natural-multistage', persistenceScope:'parvati-natural-multistage' };
const source='p1-servant.parvati.skill.sc-parvati-3';
const chosen=['p1-card.cardq2-1','p1-card.carda3-1','p1-card.cardq4-1'];
const ids=['parvati_trishula_declared','parvati_trishula_selected','parvati_trishula_attack_committed'];
type Room=ReturnType<typeof createMatchSession>;
function send(room:Room,command:Parameters<Room['dispatchPlayerAction']>[1]){
  const result=room.dispatchPlayerAction('p1',command);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  return result;
}
const pick=(room:Room,selectedIds:string[])=>send(room,{type:'choose_target',decisionId:room.getPlayerView('p1').pendingDecision!.id,selectedIds});
const restore=(room:Room)=>restoreMatchSession(room.serializeSession(),{...auth,restorePackKind:'production_executable'});
const runtime=(room:Room)=>room.state.abilityRuntime!;
const history=(room:Room)=>runtime(room).events.filter(e=>ids.includes(e.type));
function setup(){
  const room=createMatchSession({...auth,seed:20,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1'],startingMasterIds:['master.jinako','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
    startingServantIds:['servant.parvati','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
  // The seeded match plays the actual opening/advance/action route. No physical
  // card, phase, priority, mana, or receipt is injected to obtain the window.
  finishOpeningSession(room);
  for(let i=0;i<80;i++){
    const phase=room.state.round.activePhase;
    const p=room.state.players.find(x=>x.seat===room.state.round.prioritySeat)!;
    if(p.id==='p1'){
      if(phase==='action')break;
      if(phase==='advance'){
        const deploy=room.getPlayerView('p1').legalActions.find(a=>a.type==='deploy_player'&&a.locationId==='miyama_town');
        if(deploy){send(room,deploy);continue;}
      }
      room.passPriority('p1');
    }else expect(room.stepAiOnce(true).acted).toBe(true);
  }
  expect(room.state.round.activePhase).toBe('action');
  expect(room.state.players.find(p=>p.seat===room.state.round.prioritySeat)?.id).toBe('p1');
  send(room,{type:'skip_normal_move'});
  for(let i=0;i<2;i++)send(room,{type:'activate_ability',cardInstanceId:'p1-master.jinako.command-spell',abilityId:'command-spell.gain-mana'});
  send(room,{type:'activate_ability',cardInstanceId:'p1-master.jinako.skill.s2',abilityId:'jinako.basic-conversion'});
  send(room,{type:'stage_attack_card',cardInstanceId:source});
  send(room,{type:'stage_attack_card',cardInstanceId:'p1-basic.luck-1',faceDown:true});
  send(room,{type:'confirm_staged_attack'});
  send(room,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-parvati-3.trishula-play'});
  expect(runtime(room).pendingDecision?.target.id).toBe('parvati-trishula-hand');
  expect(room.getPlayerView('p1').pendingDecision!.candidates).toEqual(expect.arrayContaining(chosen));
  expect(room.state.players[0]!.mana).toBe(5);
  expect(history(room).map(e=>e.type)).toEqual(['parvati_trishula_declared']);
  return room;
}
function uncommitted(room:Room){
  expect(room.state.players[0]!.mana).toBe(5);
  expect(history(room).map(e=>e.type)).toEqual(['parvati_trishula_declared']);
  expect(chosen.every(id=>room.state.cards.find(c=>c.instanceId===id)?.zone==='hand')).toBe(true);
  expect(runtime(room).attackPlayFacts?.some(f=>chosen.includes(f.instanceId))).toBe(false);
}
function privatePrompt(room:Room){
  const id=runtime(room).pendingDecision!.id;
  expect(room.getPlayerView('p2').pendingDecision).toBeUndefined();
  const spectator=room.projectToClientState('spectator:audit');
  expect(spectator.view.pendingDecision).toBeUndefined();
  expect(spectator.interactionWindows.some(w=>w.id===id)).toBe(false);
  for(const viewer of ['p1','p2','spectator:audit'])
    expect(JSON.stringify(room.projectToClientState(viewer))).not.toContain('effectPlayChoices');
}

it('restores both native conversion checkpoints, cancels back to the original decision, and commits exactly once',()=>{
  let room=restore(setup()); // direct legacy-shaped parent remains valid
  const parent=runtime(room).pendingDecision!;
  pick(room,chosen);uncommitted(room);privatePrompt(room);
  const first=runtime(room).pendingDecision!;
  expect(first.target.id).toBe('effect-play-basic-conversion');
  expect(first.candidates).toEqual(['original','basic.surveil','cancel-effect-play']);
  expect(isCanonicalGenericPendingDecisionForRestore(room.state,first)).toBe(true);
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(room.state)).toBe(true);
  room=restore(room);
  expect(runtime(room).pendingDecision).toEqual(first);
  pick(room,['basic.surveil']);uncommitted(room);privatePrompt(room);
  const second=runtime(room).pendingDecision!;
  expect(second.candidates).toEqual(['original','basic.luck','cancel-effect-play']);
  expect(second.sharedAttackPayment?.effectPlayChoices).toEqual([{cardInstanceId:chosen[0],mode:'basic.surveil'}]);
  room=restore(room);expect(runtime(room).pendingDecision).toEqual(second);
  const cancelled=pick(room,['cancel-effect-play']);
  expect(cancelled.events).toEqual([]);uncommitted(room);
  expect(runtime(room).pendingDecision).toEqual(parent);
  room=restore(room);
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:second.id,selectedIds:['basic.luck']}).ok).toBe(false);
  pick(room,chosen);pick(room,['basic.surveil']);room=restore(room);pick(room,['basic.luck']);
  expect(runtime(room).pendingDecision).toBeUndefined();
  expect(room.state.players[0]!.mana).toBe(3);
  expect(chosen.map(id=>room.state.cards.find(c=>c.instanceId===id)?.zone)).toEqual(['attack_area','attack_area','attack_area']);
  expect(chosen.map(id=>runtime(room).cardState[id]!.paidManaOnPlay)).toEqual([1,0,1]);
  expect(chosen.map(id=>runtime(room).cardState[id]!.basicAttackConversion?.target)).toEqual(['basic.surveil','basic.luck',undefined]);
  expect(runtime(room).attackPlayFacts?.filter(f=>chosen.includes(f.instanceId))).toHaveLength(3);
  expect(history(room).map(e=>e.type)).toEqual(['parvati_trishula_declared','parvati_trishula_selected',...Array(3).fill('parvati_trishula_attack_committed')]);
  expect(restore(room).state.players[0]!.mana).toBe(3);
},45000);

it('rejects a forged parent source/target/actor, selection or conversion receipt at the second native prompt',()=>{
  let room=setup();pick(room,chosen);pick(room,['basic.surveil']);
  room=restore(room);
  const state=room.state;const d=runtime(room).pendingDecision!;
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(state)).toBe(true);
  const corrupt=(patch:(p:NonNullable<typeof d.sharedAttackPayment>)=>void)=>{
    const forged=structuredClone(state);const share=forged.abilityRuntime!.pendingDecision!.sharedAttackPayment!;
    patch(share);
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(forged)).toBe(false);
    expect(isCanonicalGenericPendingDecisionForRestore(forged,forged.abilityRuntime!.pendingDecision!)).toBe(false);
  };
  corrupt(x=>{x.previousDecision!.context.sourceCardId='p1-master.jinako.skill.s2';});
  corrupt(x=>{x.previousDecision!.target.id='unrelated';});
  corrupt(x=>{delete (x.previousDecision as Partial<NonNullable<typeof x.previousDecision>>).target;});
  corrupt(x=>{delete (x.previousDecision as Partial<NonNullable<typeof x.previousDecision>>).context;});
  corrupt(x=>{x.previousDecision!.controllerId='p2';});
  corrupt(x=>{x.previousDecision!.context.controllerId='p2';});
  corrupt(x=>{x.command={type:'choose_target',decisionId:x.previousDecision!.id,selectedIds:[chosen[0]!]};});
  corrupt(x=>{x.effectPlayChoices![0]!.cardInstanceId=chosen[1]!;});
  corrupt(x=>{x.effectPlayChoices![0]!.mode='basic.luck';});
  corrupt(x=>{x.effectPlayChoices!.push({...x.effectPlayChoices![0]!});});
  // Re-signing a malformed continuation cannot convert it into a legal live state.
  d.sharedAttackPayment!.previousDecision!.target.id='unrelated';
  expect(()=>restore(room)).toThrow();
},45000);
