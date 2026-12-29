import {HAORI_DRAW_STARTED,nextScheduledDraw} from '../../src/ability/scheduled-battle-entry-draw';
import {ordinaryDisputeParent} from '../../src/ability/ordinary-draw-parent';
import {readMeltCopyOrigin} from '../../src/ability/meltryllis-copy-origin';
import {it, expect, vi} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,dispatchAbilityCommand} from '../../src/ability/interpreter';
import {stepGameLoop} from '../../src/core/game-loop';
import {finishOpening,humans,playPair,dispatch} from '../acceptance/seven-roster-test-helpers';
import {executeResolution} from '../../src/ability/resolution-dataflow';
import {DRAW_BONUS_FACT,bonusRefillActualCount,provenMasterDeckDrawBonus} from '../../src/ability/master-deck-draw-bonus';
import {auth,owner,id,cmd,cards,room,clean,entry,guide,next,top,signed,facts,stock,finishOrdinaryActionTurns,type Room} from "./roche-draw-test-helpers";

it('true generated Betrayal drawn by global deferred refill grants an extra draw beyond three base cards',()=>{
 let r=room();guide(r);const grant=cards(r,'deck').find(c=>c.definitionId===id)!;expect(grant.generatedBy).toBe(cmd.cardInstanceId);next(r);top(r,grant.instanceId);
 expect(cards(r,'hand')).toHaveLength(0);entry(r);expect(cards(r,'hand')).toHaveLength(4);expect(cards(r,'hand').some(c=>c.instanceId===grant.instanceId)).toBe(true);r=signed(r);expect(cards(r,'hand')).toHaveLength(4);
},30000);

it('fixed Guidance after normal refill draws generated Betrayal then one extra, and creates only one further private copy',()=>{
 let r=room();guide(r);const grant=cards(r,'deck').find(c=>c.definitionId===id)!;next(r);const other=cards(r,'deck').filter(c=>c.definitionId!==id).slice(0,3);top(r,...other.map(c=>c.instanceId));entry(r);expect(cards(r,'hand')).toHaveLength(3);top(r,grant.instanceId);const output=guide(r);expect(output.events.some(e=>e.type===DRAW_BONUS_FACT)).toBe(false);expect(cards(r,'hand')).toHaveLength(5);expect(cards(r,'deck').filter(c=>c.definitionId===id)).toHaveLength(1);r=signed(r);expect(cards(r,'hand')).toHaveLength(5);
},30000);

it('two actual generated cards chain in order with separately labelled base and bonus draw occurrences',()=>{
 let r=room();const generated=stock(r,2);next(r);top(r,...generated.map(c=>c.instanceId));entry(r);
 expect(cards(r,'hand')).toHaveLength(5);expect(facts(r).slice(-5).map(e=>e.details?.kind)).toEqual(['base','bonus','bonus','base','base']);
 expect(facts(r).slice(-5).map(e=>e.details?.grantsBonus)).toEqual(['true','true','false','false','false']);
 r=signed(r);expect(cards(r,'hand')).toHaveLength(5);
});

it('actual dataflow primitive emits both draws only in transaction and returns base-specific result; non-draw move does not trigger',()=>{
 const r=room();const grant=stock(r,1)[0]!;top(r,grant.instanceId);const before=structuredClone(r.state),events=facts(r).length;
 const input={state:r.state,controllerId:owner,sourceCardId:cmd.cardInstanceId,abilityId:cmd.abilityId,resolutionId:'wip.actual-draw',effects:[{id:'draw',type:'draw_cards' as const,player:'controller' as const,count:1}]};
 const out=executeResolution(input);expect(r.state).toEqual(before);expect(out.results[0]!.payload).toMatchObject({actualCount:1,movedCardIds:[grant.instanceId]});
 expect(out.nextState.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')).toHaveLength(cards(r,'hand').length+2);
 expect(out.emittedEvents.filter(e=>e.type===DRAW_BONUS_FACT)).toHaveLength(2);expect(out.nextState.abilityRuntime!.events.filter(e=>e.type===DRAW_BONUS_FACT)).toHaveLength(events);
 expect(()=>executeResolution({...input,effects:[...input.effects,{id:'fail',type:'fail_invariant',message:'rollback'}]})).toThrow();expect(r.state).toEqual(before);

});

it('third actual generated draw pauses before the earned bonus and base remainder; decline resumes the same refill once',()=>{
 const r=room();const generated=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,3);expect(normal).toHaveLength(3);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...generated.map(c=>c.instanceId),...normal.map(c=>c.instanceId));
 const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=8;}s.players[0]!.vp=10;
 r.advanceToNextDecision();const d=r.state.abilityRuntime!.pendingDecision!;expect(d?.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(3);
 const restored=signed(r);const pending=restored.state.abilityRuntime!.pendingDecision!;expect(pending.id).toBe(d.id);dispatch(restored,owner,{type:'choose_target',decisionId:pending.id,selectedIds:['decline']});
 expect(restored.state.players[0]!.vp).toBe(4);expect(cards(restored,'discard').filter(c=>c.definitionId===id),JSON.stringify({cards:restored.state.cards.filter(c=>c.ownerPlayerId===owner&&c.definitionId===id).map(c=>[c.instanceId,c.zone]),phase:restored.state.round.activePhase,round:restored.state.round.roundNumber,events:restored.state.abilityRuntime!.events.filter(e=>e.type.includes('participant_dispute')).slice(-3),pending:restored.state.abilityRuntime!.pendingDecision?.target.id})).toHaveLength(3);expect(cards(restored,'hand')).toHaveLength(3);expect(facts(restored).slice(-6).map(e=>e.details?.kind)).toEqual(['base','bonus','bonus','bonus','base','base']);
 expect(restored.dispatchPlayerAction(owner,{type:'choose_target',decisionId:pending.id,selectedIds:['decline']}).ok).toBe(false);expect(signed(restored).state.players[0]!.vp).toBe(4);
},30000);

it('zero genuine ordinary seals auto-declines third draw and resumes the same real refill without a dead choice',()=>{
 let r=room();const generated=stock(r,3);for(let n=0;n<3;n++)dispatch(r,owner,{type:'activate_ability',cardInstanceId:'p1-master.roche.command-spell',abilityId:'command-spell.gain-mana'});expect(r.state.players[0]!.commandSpells).toBe(0);next(r);
 const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,3);expect(normal).toHaveLength(3);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...generated.map(c=>c.instanceId),...normal.map(c=>c.instanceId));
 const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=8;}s.players[0]!.vp=10;r.advanceToNextDecision();
 expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.players[0]!.vp).toBe(4);expect(r.state.players[0]!.commandSpells).toBe(0);expect(cards(r,'hand')).toHaveLength(3);expect(cards(r,'discard').filter(c=>c.definitionId===id)).toHaveLength(3);expect(facts(r).slice(-6).map(e=>e.details?.kind)).toEqual(['base','bonus','bonus','bonus','base','base']);const summaries=r.logs.filter(e=>e.type==='automatic_settlement'&&JSON.stringify(e).includes('主从争斗'));expect(summaries).toHaveLength(1);for(const c of generated)expect(JSON.stringify(summaries)).not.toContain(c.instanceId);expect(JSON.stringify(r.projectToClientState('p2'))).toContain('主从争斗');r=signed(r);expect(r.state.abilityRuntime!.participantEffectDefeats).toHaveLength(1);
},30000);

it('a fourth physical generated card reached after third decline has its own genuine extra draw',()=>{
 let r=room();guide(r);for(let i=1;i<4;i++){next(r);const basics=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,4);expect(basics).toHaveLength(4);for(const c of basics){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...basics.map(c=>c.instanceId));entry(r);guide(r);}const generated=cards(r,'deck').filter(c=>c.definitionId===id);expect(generated).toHaveLength(4);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,3);expect(normal).toHaveLength(3);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...generated.map(c=>c.instanceId),...normal.map(c=>c.instanceId));
 const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=8;}s.players[0]!.vp=10;
 r.advanceToNextDecision();const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(3);r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(cards(r,'hand').map(c=>c.instanceId)).toContain(generated[3]!.instanceId);expect(cards(r,'hand')).toHaveLength(4);expect(facts(r).slice(-7).filter(e=>e.details?.grantsBonus==='true')).toHaveLength(4);expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it('real Suzuka provider opens before threshold: first generated draw bonus preserved through recycle and restore',()=>{
 let r=room('servant.suzuka');const generated=stock(r,1)[0]!;next(r);for(const c of cards(r,'deck'))if(c.instanceId!==generated.instanceId){c.zone='discard';c.visibility={scope:'public'};}top(r,generated.instanceId);
 const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=8;}
 r.advanceToNextDecision();expect(r.state.abilityRuntime!.pendingDecision?.target.id).toBe('recycle_keep');expect(cards(r,'hand').map(c=>c.instanceId)).toEqual([generated.instanceId]);r=signed(r);const d=r.state.abilityRuntime!.pendingDecision!;dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:[]});expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(cards(r,'hand')).toHaveLength(4);expect(facts(r).slice(-4).map(e=>e.details?.kind)).toEqual(['base','bonus','base','base']);expect(cards(signed(r),'hand')).toHaveLength(4);
},30000);

it('third-copy chain is unsupported and raw refill rejects before any card/log/event/RNG mutation',()=>{
 const r=room();const generated=stock(r,3);next(r);top(r,...generated.map(c=>c.instanceId));const before=structuredClone(r.state),logs=structuredClone(r.logs);
 expect(()=>r['drawToHandLimit'](r.state,owner)).toThrow('third generated draw');expect(r.state).toEqual(before);expect(r.logs).toEqual(logs);
});

it('a same-definition physical without unique generated receipt is not a draw bonus source',()=>{
 const r=room();const grant=stock(r,1)[0]!;next(r);top(r,grant.instanceId);
 // Deliberately remove only the real origin receipt from this negative bounded fixture.
 r.state.abilityRuntime!.events=r.state.abilityRuntime!.events.filter(e=>!(e.type==='visual_card_transition_committed'&&e.cardInstanceId===grant.instanceId&&e.fromZone==='outside_game'));
 entry(r);expect(cards(r,'hand')).toHaveLength(3);expect(facts(r)).toHaveLength(0);
});

it('real Caster search adds a genuine generated Betrayal to hand without treating selection as draw',()=>{
 const r=room();const grant=stock(r,1)[0]!;top(r,grant.instanceId);
 dispatch(r,owner,{type:'skip_normal_move'});const sourceId='p1-servant.artoriac.skill.sc-artoriac-2';playPair(r,owner,sourceId);
 const before=cards(r,'hand').length;dispatch(r,owner,{type:'activate_ability',cardInstanceId:sourceId,abilityId:'sc-artoriac-2.pay-x-look-x-plus-two',variables:{X:0}});
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(grant.instanceId);
 dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:[grant.instanceId]});expect(cards(r,'hand')).toHaveLength(before+1);expect(facts(r)).toHaveLength(0);
});

it('real Suzuka recycle continuation after third draw decline preserves remaining draws across signed choices',()=>{
 let r=room('servant.suzuka');const generated=stock(r,3);next(r);top(r,...generated.map(c=>c.instanceId));
 const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=8;}s.players[0]!.vp=10;
 r.advanceToNextDecision();expect(r.state.abilityRuntime!.pendingDecision?.target.id).toBe('participant-dispute');r=signed(r);let d=r.state.abilityRuntime!.pendingDecision!;dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});
 expect(r.state.abilityRuntime!.pendingDecision?.target.id).toBe('recycle_keep');r=signed(r);d=r.state.abilityRuntime!.pendingDecision!;dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:[]});
 for(let i=0;i<6&&r.state.abilityRuntime!.pendingDecision;i++){r=signed(r);const decision=r.state.abilityRuntime!.pendingDecision!;expect(['participant-dispute','recycle_keep']).toContain(decision.target.id);dispatch(r,owner,{type:'choose_target',decisionId:decision.id,selectedIds:decision.target.id==='participant-dispute'?['decline']:[]});}
 expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();const chain=facts(r)[0]!.triggerEventId,rows=facts(r).filter(e=>e.triggerEventId===chain);expect(rows.filter(e=>e.details?.kind==='base')).toHaveLength(3);expect(rows.filter(e=>e.details?.grantsBonus==='false')).toHaveLength(3);expect(signed(r).state.abilityRuntime!.pendingDecision).toBeUndefined();
},30000);

it('native Suzuka bonus provider combination is explicitly unsupported before raw hand mutation',()=>{
 const r=room('servant.suzuka'),grant=stock(r,1)[0]!;next(r);top(r,grant.instanceId);const before=structuredClone(r.state),logs=structuredClone(r.logs);
 expect(()=>r['drawToHandLimit'](r.state,owner)).toThrow('provider bonus refill');expect(r.state).toEqual(before);expect(r.logs).toEqual(logs);
});

it('Guidance third true draw immediately disputes, pays one seal, resumes the same draw and creates one copy only afterwards',()=>{
 let r=room();const copies=stock(r,3);next(r);const base=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,3);expect(base).toHaveLength(3);for(const c of base){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...base.map(c=>c.instanceId));entry(r);
 const ordinary=r.state.cards.find(c=>c.ownerPlayerId===owner&&c.zone==='discard'&&c.definitionId!==id);if(ordinary){ordinary.zone='deck';ordinary.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.vp=10;r.state.players[0]!.commandSpells=3;
 guide(r);const decision=r.state.abilityRuntime!.pendingDecision!;expect(decision.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(5);expect(r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.definitionId===id)).toHaveLength(3);
 r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:decision.id,selectedIds:['pay']});expect(r.state.players[0]!.commandSpells).toBe(2);
 for(let i=0;i<5&&r.state.abilityRuntime!.pendingDecision?.target.id==='participant-dispute';i++){const d=r.state.abilityRuntime!.pendingDecision!;dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});}
 expect(r.state.abilityRuntime!.pendingDecision?.target.id).not.toBe('participant-dispute');expect(r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.definitionId===id)).toHaveLength(4);expect(r.state.players[0]!.commandSpells).toBe(2);expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:decision.id,selectedIds:['pay']}).ok).toBe(false);r=signed(r);expect(r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.definitionId===id)).toHaveLength(4);
},30000);

it('third draw decline with exhausted initial deck performs real automatic recycle then finishes base and bonus obligations',()=>{
 let r=room();const generated=stock(r,3);next(r);top(r,...generated.map(c=>c.instanceId));
 const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=8;}s.players[0]!.vp=10;
 r.advanceToNextDecision();expect(r.state.abilityRuntime!.pendingDecision?.target.id).toBe('participant-dispute');
 for(let i=0;i<5&&r.state.abilityRuntime!.pendingDecision?.target.id==='participant-dispute';i++){r=signed(r);const d=r.state.abilityRuntime!.pendingDecision!;dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});}
 expect(r.state.abilityRuntime!.pendingDecision?.target.id).not.toBe('participant-dispute');const chain=facts(r)[0]!.triggerEventId,rows=facts(r).filter(e=>e.triggerEventId===chain);expect(rows.filter(e=>e.details?.kind==='base')).toHaveLength(3);expect(rows.filter(e=>e.details?.grantsBonus==='false')).toHaveLength(3);r=signed(r);expect(r.state.abilityRuntime!.pendingDecision?.target.id).not.toBe('participant-dispute');
},30000);

it.each(['missing','duplicated','reordered'] as const)('signed deferred refill rejects %s extra-draw receipts',caseName=>{
 const r=room();const grant=stock(r,1)[0]!;next(r);top(r,grant.instanceId);entry(r);expect(cards(r,'hand')).toHaveLength(4);
 if(caseName==='missing')r.state.abilityRuntime!.events=r.state.abilityRuntime!.events.filter(e=>e.type!==DRAW_BONUS_FACT);
 else if(caseName==='duplicated')r.state.abilityRuntime!.events.push(structuredClone(facts(r)[0]!));
 else{const es=r.state.abilityRuntime!.events,i=es.findIndex(e=>e.type===DRAW_BONUS_FACT),j=es.findIndex(e=>e.type===DRAW_BONUS_FACT&&e.details?.ordinal==='1');[es[i],es[j]]=[es[j]!,es[i]!];}
 expect(()=>signed(r)).toThrow();
});

it('ordinary draw chain internal receipt never leaks in another seat deployment/pass response, nor views and logs',()=>{
 const r=room();const grant=stock(r,1)[0]!;next(r);top(r,grant.instanceId);entry(r);expect(facts(r)).toHaveLength(4);
 for(const viewer of [owner,'p2','spectator'])expect(JSON.stringify(r.getPlayerView(viewer))).not.toContain(DRAW_BONUS_FACT);
 expect(JSON.stringify(r.logs)).not.toContain(DRAW_BONUS_FACT);
 const a=signed(r);a.state.round.activePhase='advance';a.state.round.prioritySeat=2;delete a.state.players.find(p=>p.id==='p2')!.locationId;
 const choice=a.getPlayerView('p2').legalActions.find(c=>c.type==='deploy_player');expect(choice).toBeDefined();const dep=a.dispatchPlayerAction('p2',choice!);expect(dep.ok,JSON.stringify(dep.rejection)).toBe(true);expect(dep.events.some(e=>e.type===DRAW_BONUS_FACT)).toBe(false);
 const b=signed(r);b.state.round.activePhase='preparation';b.state.round.prioritySeat=2;const pass=b.passPriority('p2');expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);expect(pass.events.some(e=>e.type===DRAW_BONUS_FACT)).toBe(false);
 expect(facts(r)).toHaveLength(4);
});

it('historical refill receipts survive native creator removal and current control changes without granting new draw eligibility',()=>{
 let r=room();const grant=stock(r,1)[0]!;next(r);top(r,grant.instanceId);entry(r);const provenance=facts(r)[0]!;
 r.state.cards.find(c=>c.instanceId===cmd.cardInstanceId)!.zone='removed_from_game';r=signed(r);for(const viewer of [owner,'p2','spectator'])expect(JSON.stringify(r.getPlayerView(viewer))).not.toContain(DRAW_BONUS_FACT);expect(JSON.stringify(r.logs)).not.toContain(DRAW_BONUS_FACT);
 const card=r.state.cards.find(c=>c.instanceId===grant.instanceId)!;expect(provenMasterDeckDrawBonus(r.state,card,owner)).toBe(true);
 // Structural counterexample only; no player action is fabricated and no transfer mechanic is claimed.
 card.controllerPlayerId='p2';expect(provenMasterDeckDrawBonus(r.state,card,owner)).toBe(false);
 expect(bonusRefillActualCount(r.state,owner,provenance.sourceCardId!,provenance.abilityId!,provenance.roundNumber!,3)).toBe(4);
});

it.each([false,true])('real Bedivere full-recycle listener coexists with Roche actual shifted refill recycle=%s',recycle=>{
 let r=room('servant.bedivere');const generated=stock(r,recycle?3:1);next(r);const source='p1-servant.bedivere.skill.sc-bedivere-3',ability='sc-bedivere-3.fleeting';const existing=r.state.abilityRuntime!.ongoingEffects.filter(e=>e.sourceCardId===source&&e.abilityId===ability).length;
 if(recycle)for(const c of cards(r,'deck').filter(c=>c.definitionId!==id)){c.zone='discard';c.visibility={scope:'public'};}
 else {const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,6);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}}
 top(r,...generated.map(c=>c.instanceId));const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=8;}s.players[0]!.vp=10;
 r.advanceToNextDecision();if(!recycle){expect(cards(r,'hand')).toHaveLength(4);expect(r.state.abilityRuntime!.ongoingEffects.filter(e=>e.sourceCardId===source&&e.abilityId===ability)).toHaveLength(existing);expect(signed(r).state.abilityRuntime!.ongoingEffects.filter(e=>e.sourceCardId===source&&e.abilityId===ability)).toHaveLength(existing);return;}
 expect(r.state.abilityRuntime!.pendingDecision?.target.id).toBe('participant-dispute');for(let i=0;i<8&&r.state.abilityRuntime!.pendingDecision?.target.id==='participant-dispute';i++){r=signed(r);const d=r.state.abilityRuntime!.pendingDecision!;dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});}
 expect(r.state.abilityRuntime!.pendingDecision?.target.id).not.toBe('participant-dispute');const modifiers=r.state.abilityRuntime!.ongoingEffects.filter(e=>e.sourceCardId===source&&e.abilityId===ability);expect(modifiers.length).toBeGreaterThan(existing);expect(signed(r).state.abilityRuntime!.ongoingEffects.filter(e=>e.sourceCardId===source&&e.abilityId===ability)).toEqual(modifiers);
},60000);
