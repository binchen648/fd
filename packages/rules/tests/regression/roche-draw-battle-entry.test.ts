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

it('real Jeanne all-player draw suspends only the actual other-seat Roche recipient and resumes remaining recipients once',()=>{
 let r=room();const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,4);expect(normal).toHaveLength(4);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...normal.map(c=>c.instanceId));entry(r);top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.vp=10;
 const jeanne=r.state.players.find(p=>p.servantCardId==='servant.jeanne')!,actor=jeanne.id,source=actor+'-servant.jeanne.skill.sc-jeanne-2';r.state.round.prioritySeat=jeanne.seat;
 dispatch(r,actor,{type:'skip_normal_move'});playPair(r,actor,source);const hands=new Map(r.state.players.map(p=>[p.id,r.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand').length]));
 dispatch(r,actor,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-jeanne-2.luck-play'});const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(d.controllerId).toBe(owner);expect(d.context.controllerId).toBe(actor);expect(r.state.players[0]!.vp).toBe(4);
 const meta=d.interaction!;if(meta.kind!=='participant_dispute_v1'||!meta.drawChain)throw Error('missing recipient claim');meta.drawChain.drawingPlayerId=actor;expect(()=>signed(r)).toThrow();meta.drawChain.drawingPlayerId=owner;
 r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.players[0]!.vp).toBe(4);for(const p of r.state.players.filter(p=>p.id!==owner)){expect(r.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand')).toHaveLength(hands.get(p.id)!+1);}expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it('real Musashi earned Void wheel triggers third Betrayal from a different seat action-turn start',()=>{
 let r=room('servant.musashi');const copies=stock(r,3);const p=r.state.players[0]!;p.mana=8;r.state.players[1]!.locationId=p.locationId;dispatch(r,owner,{type:'skip_normal_move'});const np='p1-servant.musashi.skill.sc-musashi-original-noble-phantasm';playPair(r,owner,np);clean(r);
 advanceAbilityPhase(r.state,'battle');r.state.round.prioritySeat=1;let earned=false;for(let i=0;i<20&&!earned;i++){r.advanceToNextDecision();const d=r.state.abilityRuntime!.pendingDecision,w=r.state.abilityRuntime!.responseWindows[0];if(d?.target.id==='unowned_wheel'){expect(d.candidates).toContain('void');dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['void']});earned=true;break;}if(d)dispatch(r,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});else if(w)dispatch(r,w.controllerId,{type:'decline_this_window',windowId:w.id});else if(r.state.round.activePhase==='battle'){const actor=r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!;const out=r.passPriority(actor.id);expect(out.ok,JSON.stringify(out.rejection)).toBe(true);}}
 expect(earned).toBe(true);expect(r.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.musashiWheelMask).toBeGreaterThan(0);expect(r.battleHistory.some(b=>b.winnerPlayerIds.includes(owner)&&b.participantBreakdowns.length>1)).toBe(true);
 // Enter a later actual action-turn following the real earned wheel. Keep ordinary deck available for the earned draws.
 const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...normal.map(c=>c.instanceId));const wonRound=r.state.round.roundNumber;for(let i=0;i<30&&r.state.round.roundNumber===wonRound;i++){clean(r);r.advanceToNextDecision();if(r.state.round.activePhase==='round_end')r['startNextRound']();}expect(r.state.round.roundNumber).toBeGreaterThan(wonRound);clean(r);entry(r);top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.vp=10;
 dispatch(r,owner,{type:'skip_normal_move'});const a=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card');expect(a).toBeDefined();dispatch(r,owner,a!);const b=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card');if(b)dispatch(r,owner,b);dispatch(r,owner,{type:'confirm_staged_attack'});const pass=r.passPriority(owner);expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(d.context.event?.type).toBe('on_controller_action_turn_start');expect(d.context.event?.playerId).not.toBe(owner);expect(r.state.players[0]!.vp).toBe(4);r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it('real Danzou battle victory terminal pauses the already armed four-draw after hidden true name',()=>{
 let r=room('servant.danzou');const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...normal.map(c=>c.instanceId));entry(r);top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.vp=10;r.state.players[1]!.locationId=r.state.players[0]!.locationId;
 dispatch(r,owner,{type:'skip_normal_move'});const source='p1-servant.danzou.skill.sc-danzou-2';playPair(r,owner,source);clean(r);
 for(let i=0;i<70&&r.state.round.activePhase==='action';i++){clean(r);const actor=r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!;const legal=r.getPlayerView(actor.id).legalActions;const action=legal.find(a=>a.type==='skip_normal_move')??legal.find(a=>a.type==='stage_attack_card'&&a.faceDown)??legal.find(a=>a.type==='stage_attack_card')??legal.find(a=>a.type==='confirm_staged_attack')??legal.find(a=>a.type==='complete_empty_regular_play');if(action)dispatch(r,actor.id,action);else{const passed=r.passPriority(actor.id);expect(passed.ok,JSON.stringify(passed.rejection)).toBe(true);}}
 expect(r.state.round.activePhase).toBe('battle');for(let i=0;i<8&&r.state.round.prioritySeat!==1;i++){clean(r);const actor=r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!;const passed=r.passPriority(actor.id);expect(passed.ok,JSON.stringify(passed.rejection)).toBe(true);}clean(r);dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-danzou-2.tactical-reconstruction'});clean(r);
 let d=r.state.abilityRuntime!.pendingDecision;for(let i=0;i<20&&d?.target.id!=='participant-dispute';i++){r.advanceToNextDecision();d=r.state.abilityRuntime!.pendingDecision;const w=r.state.abilityRuntime!.responseWindows[0];if(d?.target.id==='participant-dispute')break;if(d)dispatch(r,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});else if(w)dispatch(r,w.controllerId,{type:'decline_this_window',windowId:w.id});else if(r.state.round.activePhase==='battle'){const actor=r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!;const out=r.passPriority(actor.id);expect(out.ok,JSON.stringify(out.rejection)).toBe(true);}}
 expect(d?.target.id).toBe('participant-dispute');expect(d!.context.event?.type).toBe('after_controller_wins_battle');expect(r.battleHistory.some(b=>b.winnerPlayerIds.includes(owner))).toBe(true);const vp=r.state.players[0]!.vp;const score=r.battleHistory.length;expect(r.state.abilityRuntime!.revealedServants.includes(owner)).toBe(false);
 r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d!.id,selectedIds:['decline']});expect(r.state.players[0]!.vp).toBe(vp);expect(r.battleHistory.length).toBe(score);expect(facts(r).filter(e=>e.sourceCardId===source).slice(-7).map(e=>e.details?.kind)).toEqual(['base','bonus','bonus','bonus','base','base','base']);expect(signed(r).state.players[0]!.vp).toBe(vp);
},30000);

it.each(['decline','pay'] as const)('real Napoleon mandatory draw-then-play honors third Betrayal %s',choice=>{
 let r=room('servant.napoleon');const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,copies[0]!.instanceId,copies[1]!.instanceId,...normal.map(c=>c.instanceId));entry(r);expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(2);top(r,copies[2]!.instanceId,...cards(r,'deck').filter(c=>c.definitionId!==id).map(c=>c.instanceId));r.state.players[0]!.vp=10;r.state.players[1]!.vp=20;r.state.players[1]!.locationId=r.state.players[0]!.locationId;
 dispatch(r,owner,{type:'skip_normal_move'});const source='p1-servant.napoleon.skill.sc-napoleon-2';dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});const supplement=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==id));expect(supplement).toBeDefined();dispatch(r,owner,supplement!);dispatch(r,owner,{type:'confirm_staged_attack'});finishOrdinaryActionTurns(r);expect(r.state.round.prioritySeat).toBe(1);dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-napoleon-2.light-of-possibility'});
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);r=signed(r);const paid=d.candidates.find(id=>id!=='decline')!;const chosen=choice==='pay'?paid:'decline';expect(chosen).toBeDefined();const result=r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:[chosen]});expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 if(choice==='decline'){expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(signed(r).state.players[0]!.vp).toBe(4);return;}
 const mandatory=r.state.abilityRuntime!.pendingDecision!;expect(mandatory.min).toBe(1);expect(mandatory.candidates.length).toBeGreaterThan(0);r=signed(r);
 expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:mandatory.id,selectedIds:[]}).ok).toBe(false);
 expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:mandatory.id,selectedIds:['not-a-real-card']}).ok).toBe(false);
 dispatch(r,owner,{type:'choose_target',decisionId:mandatory.id,selectedIds:[mandatory.candidates[0]!]});expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it('real Okita Haori schedules before battle and must suspend third Betrayal ahead of combat windows',()=>{
 let r=room('servant.okita');const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,copies[0]!.instanceId,copies[1]!.instanceId,...normal.map(c=>c.instanceId));r.state.players[0]!.mana=8;r.state.players[0]!.vp=10;r.state.eventPlacements=[];r.state.currentSituationModifiers=[];delete r.state.currentSituationCardId;
 advanceAbilityPhase(r.state,'advance');r.state.round.prioritySeat=1;const source='p1-servant.okita.skill.sc-okita-3',ability='sc-okita-3.oath-haori';dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:ability});expect(r.state.abilityRuntime!.usedAbilities[source+':'+ability]).toBe(r.state.round.roundNumber);
 entry(r);expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(2);top(r,copies[2]!.instanceId,...cards(r,'deck').filter(c=>c.definitionId!==id).map(c=>c.instanceId));r.state.players[0]!.vp=10;
 dispatch(r,owner,{type:'skip_normal_move'});for(let i=0;i<2;i++){const legal=r.getPlayerView(owner).legalActions,action=legal.find(a=>a.type==='stage_attack_card'&&a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==id))??legal.find(a=>a.type==='stage_attack_card'&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==id));expect(action,JSON.stringify({i,legal,hand:cards(r,'hand')})).toBeDefined();dispatch(r,owner,action!);}dispatch(r,owner,{type:'confirm_staged_attack'});
 finishOrdinaryActionTurns(r,false);const d=r.state.abilityRuntime!.pendingDecision!,tail=r.state.abilityRuntime!.pendingHaoriBattleEntry!;expect(d.target.id).toBe('participant-dispute');expect(tail.event.id).toBe(d.context.event?.id);expect(r.state.abilityRuntime!.responseWindows).toHaveLength(0);expect(r.state.abilityRuntime!.processedEvents).not.toContain(tail.event.id);expect(r.state.players[0]!.vp).toBe(4);
 const before=structuredClone(r.state);expect(r.dispatchPlayerAction(owner,{type:'cancel_decision',decisionId:d.id}).ok).toBe(false);expect(r.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:['decline']}).ok).toBe(false);expect(r.state).toEqual(before);
 delete r.state.abilityRuntime!.pendingHaoriBattleEntry;try{expect(()=>signed(r)).toThrow();}finally{r.state.abilityRuntime!.pendingHaoriBattleEntry=tail;}
 const mode=(r.state as unknown as {modeState:{okitaHaoriDraw:unknown}}).modeState,realQueue=mode.okitaHaoriDraw;
 mode.okitaHaoriDraw={p2:{sourceId:'fake',round:r.state.round.roundNumber}};try{expect(()=>signed(r)).toThrow();}finally{mode.okitaHaoriDraw=realQueue;}
 for(const viewer of [owner,'p2','spectator']){const projected=JSON.stringify(r.getPlayerView(viewer));expect(projected).not.toContain(HAORI_DRAW_STARTED);expect(projected).not.toContain('pendingHaoriBattleEntry');}
 expect(JSON.stringify(r.logs)).not.toContain(HAORI_DRAW_STARTED);
 r=signed(r);const output=dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(output.events.some(e=>e.type===HAORI_DRAW_STARTED)).toBe(false);expect(r.state.abilityRuntime!.pendingHaoriBattleEntry).toBeUndefined();
 const fujino=r.state.abilityRuntime!.pendingDecision!;expect(fujino.target.id).toBe('fujino-injury-activation');expect(fujino.context.event?.id).toBe(tail.event.id);expect(r.state.abilityRuntime!.processedEvents.filter(e=>e===tail.event.id)).toHaveLength(1);
 r=signed(r);clean(r);expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.abilityRuntime!.processedEvents.filter(e=>e===tail.event.id)).toHaveLength(1);expect(signed(r).state.players[0]!.vp).toBe(4);
},60000);

it('two distinct scheduled draw rows are consumed in original order without changing the suspended remainder',()=>{
 const first={sourceId:'native-a',round:4},second={sourceId:'native-b',round:4},queue={p3:first,p1:second};
 const head=nextScheduledDraw(queue)!;expect(head).toEqual({owner:'p3',row:first,remaining:{p1:second}});expect(queue).toEqual({p3:first,p1:second});
 const tail=nextScheduledDraw(head.remaining)!;expect(tail).toEqual({owner:'p1',row:second,remaining:{}});expect(nextScheduledDraw(tail.remaining)).toBeUndefined();
});

it('real native Haori ordinary battle-entry generates no deferred marker without Roche',()=>{
 const r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.waver','master.fiore','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.okita','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});finishOpening(r);r.state.eventPlacements=[];r.state.currentSituationModifiers=[];delete r.state.currentSituationCardId;
 advanceAbilityPhase(r.state,'advance');r.state.round.prioritySeat=1;const source='p1-servant.okita.skill.sc-okita-3',ability='sc-okita-3.oath-haori';dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:ability});entry(r);
 const before=cards(r,'hand').length;const state=stepGameLoop(r.state).nextState;expect(state.round.activePhase).toBe('battle');expect(state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')).toHaveLength(before+1);expect(state.abilityRuntime!.pendingHaoriBattleEntry).toBeUndefined();expect(state.abilityRuntime!.events.filter(e=>e.type===HAORI_DRAW_STARTED)).toHaveLength(0);expect(state.abilityRuntime!.pendingDecision?.target.id).toBe('fujino-injury-activation');
},30000);

it.each([false,true])('real offline Haori draw %s crosses the shared battle tail only when actual third draw requires it',needsDispute=>{
 const r=room('servant.okita');const copies=stock(r,needsDispute?3:1);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...(needsDispute?copies.slice(0,2):[]).map(c=>c.instanceId),...normal.map(c=>c.instanceId));r.state.players[0]!.mana=8;r.state.players[0]!.vp=10;r.state.eventPlacements=[];r.state.currentSituationModifiers=[];delete r.state.currentSituationCardId;
 advanceAbilityPhase(r.state,'advance');r.state.round.prioritySeat=1;const source='p1-servant.okita.skill.sc-okita-3',ability='sc-okita-3.oath-haori';dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:ability});entry(r);const last=copies.at(-1)!;top(r,last.instanceId,...cards(r,'deck').filter(c=>c.definitionId!==id).map(c=>c.instanceId));r.state.players[0]!.vp=10;
 const before=cards(r,'hand').length,opened=stepGameLoop(r.state),state=opened.nextState;expect(opened.transition).toMatchObject({from:'action',to:'battle'});expect(opened.pauseReason).toBe('ability_resolution');
 const d=state.abilityRuntime!.pendingDecision!;if(!needsDispute){expect(d.target.id).toBe('fujino-injury-activation');expect(state.abilityRuntime!.pendingHaoriBattleEntry).toBeUndefined();expect(state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')).toHaveLength(before+2);return;}
 expect(d.target.id).toBe('participant-dispute');const tail=state.abilityRuntime!.pendingHaoriBattleEntry!;expect(state.abilityRuntime!.processedEvents).not.toContain(tail.event.id);
 expect(stepGameLoop(state).nextState).toBe(state);expect(dispatchAbilityCommand(state,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']}).ok).toBe(true);
 expect(state.abilityRuntime!.pendingHaoriBattleEntry).toBeUndefined();expect(state.abilityRuntime!.pendingDecision?.target.id).toBe('fujino-injury-activation');expect(state.abilityRuntime!.pendingDecision?.context.event?.id).toBe(tail.event.id);expect(state.abilityRuntime!.processedEvents.filter(e=>e===tail.event.id)).toHaveLength(1);expect(state.players[0]!.vp).toBe(4);
},60000);

it('real Haori draws the last physical Betrayal and recycles for its earned bonus without opening a dispute or replaying battle entry',()=>{
 let r=room('servant.okita');const copies=stock(r,1);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);
 expect(normal).toHaveLength(8);
 for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,...normal.map(c=>c.instanceId));r.state.players[0]!.mana=8;r.state.players[0]!.vp=10;r.state.eventPlacements=[];r.state.currentSituationModifiers=[];delete r.state.currentSituationCardId;
 advanceAbilityPhase(r.state,'advance');r.state.round.prioritySeat=1;
 const source='p1-servant.okita.skill.sc-okita-3',ability='sc-okita-3.oath-haori';
 dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:ability});entry(r);
 const last=copies[0]!;expect(last.zone).toBe('deck');
 dispatch(r,owner,{type:'skip_normal_move'});
 for(let i=0;i<2;i++){
  const legal=r.getPlayerView(owner).legalActions,action=legal.find(a=>a.type==='stage_attack_card'&&a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==id))??legal.find(a=>a.type==='stage_attack_card'&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==id));
  expect(action).toBeDefined();dispatch(r,owner,action!);
 }
 dispatch(r,owner,{type:'confirm_staged_attack'});
 // Deterministic bounded deck exhaustion; the final Betrayal is a proven production-generated entity.
 for(const c of cards(r,'deck').filter(c=>c.instanceId!==last.instanceId)){c.zone='discard';c.visibility={scope:'public'};}
 expect(cards(r,'deck').map(c=>c.instanceId)).toEqual([last.instanceId]);
 expect(cards(r,'discard').some(c=>c.definitionId!==id)).toBe(true);
 const before=cards(r,'hand').length;r.state.players[0]!.vp=10;
 expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(0);
 finishOrdinaryActionTurns(r,false);
 const a=r.state.abilityRuntime!;
 expect(a.pendingDecision?.target.id).toBe('fujino-injury-activation');
 expect(a.pendingHaoriBattleEntry).toBeUndefined();
 expect(a.participantEffectDefeats).toBeUndefined();
 expect(r.state.players[0]!.vp).toBe(10);
 expect(cards(r,'hand')).toHaveLength(before+2);
 const draws=facts(r).filter(e=>e.sourceCardId===source&&e.roundNumber===r.state.round.roundNumber);
 expect(draws.map(e=>e.details?.kind)).toEqual(['base','bonus']);
 expect(draws[0]?.cardInstanceId).toBe(last.instanceId);expect(draws[0]?.details?.grantsBonus).toBe('true');
 expect(draws[1]?.details?.grantsBonus).toBe('false');
 const receipt=a.events.filter(e=>e.type===HAORI_DRAW_STARTED);
 expect(receipt).toHaveLength(1);
 const window=receipt[0]!.triggerEventId!;
 expect(a.processedEvents.filter(e=>e===window)).toHaveLength(1);
 expect(a.pendingDecision?.context.event?.id).toBe(window);
 r=signed(r);clean(r);r=signed(r);
 expect(facts(r).filter(e=>e.sourceCardId===source&&e.roundNumber===r.state.round.roundNumber)).toEqual(draws);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type===HAORI_DRAW_STARTED)).toEqual(receipt);
 expect(r.state.abilityRuntime!.processedEvents.filter(e=>e===window)).toHaveLength(1);
 expect(r.state.players[0]!.vp).toBe(10);
},60000);

it('real Danzou victory draws the last physical Betrayal and recycles the remaining four-draw suffix without a dispute',()=>{
 let r=room('servant.danzou');const generated=stock(r,1)[0]!;next(r);
 const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);
 expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,...normal.map(c=>c.instanceId));entry(r);r.state.players[0]!.vp=10;r.state.players[1]!.locationId=r.state.players[0]!.locationId;
 expect(generated.zone).toBe('deck');expect(provenMasterDeckDrawBonus(r.state,generated,owner)).toBe(true);
 for(const c of cards(r,'deck').filter(c=>c.instanceId!==generated.instanceId)){c.zone='discard';c.visibility={scope:'public'};}
 expect(cards(r,'deck').map(c=>c.instanceId)).toEqual([generated.instanceId]);expect(cards(r,'discard').some(c=>c.definitionId!==id)).toBe(true);
 dispatch(r,owner,{type:'skip_normal_move'});const source='p1-servant.danzou.skill.sc-danzou-2';playPair(r,owner,source);clean(r);
 finishOrdinaryActionTurns(r);
 for(let i=0;i<8&&r.state.round.prioritySeat!==1;i++){clean(r);const actor=r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!;const passed=r.passPriority(actor.id);expect(passed.ok,JSON.stringify(passed.rejection)).toBe(true);}
 clean(r);dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-danzou-2.tactical-reconstruction'});clean(r);
 const round=r.state.round.roundNumber;
 const sourceFacts=()=>facts(r).filter(e=>e.sourceCardId===source&&e.roundNumber===round);
 for(let i=0;i<20&&sourceFacts().length<5;i++){
   r.advanceToNextDecision();const d=r.state.abilityRuntime!.pendingDecision,w=r.state.abilityRuntime!.responseWindows[0];
   expect(d?.target.id).not.toBe('participant-dispute');if(sourceFacts().length>=5)break;
   if(d)dispatch(r,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
   else if(w)dispatch(r,w.controllerId,{type:'decline_this_window',windowId:w.id});
   else if(r.state.round.activePhase==='battle'){const actor=r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!;const out=r.passPriority(actor.id);expect(out.ok,JSON.stringify(out.rejection)).toBe(true);}
 }
 expect(r.battleHistory.some(b=>b.winnerPlayerIds.includes(owner))).toBe(true);
 const rows=sourceFacts();expect(rows.map(e=>e.details?.kind)).toEqual(['base','bonus','base','base','base']);
 expect(rows[0]?.cardInstanceId).toBe(generated.instanceId);expect(rows[0]?.details?.grantsBonus).toBe('true');
 expect(r.state.abilityRuntime!.participantEffectDefeats).toBeUndefined();
 const score=r.battleHistory.length,vp=r.state.players[0]!.vp;r=signed(r);
 expect(sourceFacts()).toEqual(rows);expect(r.battleHistory.length).toBe(score);expect(r.state.players[0]!.vp).toBe(vp);
},60000);

it('real Musashi earned Void wheel draws the last physical Betrayal and recycles the bonus on the next seat turn',()=>{
 let r=room('servant.musashi');const generated=stock(r,1)[0]!;
 const p=r.state.players[0]!;p.mana=8;r.state.players[1]!.locationId=p.locationId;dispatch(r,owner,{type:'skip_normal_move'});
 const np='p1-servant.musashi.skill.sc-musashi-original-noble-phantasm';playPair(r,owner,np);clean(r);
 advanceAbilityPhase(r.state,'battle');r.state.round.prioritySeat=1;let earned=false;
 for(let i=0;i<20&&!earned;i++){r.advanceToNextDecision();const d=r.state.abilityRuntime!.pendingDecision,w=r.state.abilityRuntime!.responseWindows[0];
   if(d?.target.id==='unowned_wheel'){expect(d.candidates).toContain('void');dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['void']});earned=true;break;}
   if(d)dispatch(r,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
   else if(w)dispatch(r,w.controllerId,{type:'decline_this_window',windowId:w.id});
   else if(r.state.round.activePhase==='battle'){const actor=r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!;const out=r.passPriority(actor.id);expect(out.ok,JSON.stringify(out.rejection)).toBe(true);}
 }
 expect(earned).toBe(true);expect(r.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.musashiWheelMask).toBeGreaterThan(0);
 expect(r.battleHistory.some(b=>b.winnerPlayerIds.includes(owner)&&b.participantBreakdowns.length>1)).toBe(true);
 const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);
 expect(normal.length).toBeGreaterThanOrEqual(3);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,...normal.map(c=>c.instanceId));const wonRound=r.state.round.roundNumber;
 for(let i=0;i<30&&r.state.round.roundNumber===wonRound;i++){clean(r);r.advanceToNextDecision();if(r.state.round.activePhase==='round_end')r['startNextRound']();}
 expect(r.state.round.roundNumber).toBeGreaterThan(wonRound);clean(r);entry(r);
 const actual=r.state.cards.find(c=>c.instanceId===generated.instanceId)!;expect(actual.zone).toBe('deck');expect(provenMasterDeckDrawBonus(r.state,actual,owner)).toBe(true);
 for(const c of cards(r,'deck').filter(c=>c.instanceId!==actual.instanceId)){c.zone='discard';c.visibility={scope:'public'};}
 expect(cards(r,'deck').map(c=>c.instanceId)).toEqual([actual.instanceId]);expect(cards(r,'discard').some(c=>c.definitionId!==id)).toBe(true);r.state.players[0]!.vp=10;
 dispatch(r,owner,{type:'skip_normal_move'});const a=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card');expect(a).toBeDefined();dispatch(r,owner,a!);const b=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card');if(b)dispatch(r,owner,b);dispatch(r,owner,{type:'confirm_staged_attack'});
 const hand=cards(r,'hand').length,round=r.state.round.roundNumber;
 const pass=r.passPriority(owner);expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
 expect(r.state.abilityRuntime!.pendingDecision?.target.id).not.toBe('participant-dispute');
 expect(r.state.abilityRuntime!.participantEffectDefeats).toBeUndefined();expect(r.state.players[0]!.vp).toBe(10);
 expect(cards(r,'hand')).toHaveLength(hand+2);
 const rows=facts(r).filter(e=>e.roundNumber===round&&e.cardInstanceId===actual.instanceId);expect(rows).toHaveLength(1);expect(rows[0]?.details?.kind).toBe('base');
 const chainRows=facts(r).filter(e=>e.triggerEventId===rows[0]?.triggerEventId);
 expect(chainRows.map(e=>e.details?.kind)).toEqual(['base','bonus']);expect(chainRows[0]?.details?.grantsBonus).toBe('true');
 r=signed(r);expect(facts(r).filter(e=>e.triggerEventId===rows[0]?.triggerEventId)).toEqual(chainRows);expect(r.state.players[0]!.vp).toBe(10);
},60000);
