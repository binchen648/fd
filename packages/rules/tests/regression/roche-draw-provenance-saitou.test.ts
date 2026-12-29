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

it.each(['decline','pay'] as const)('real Saitou Flag draw and reveal respects third Betrayal %s before automatic play and close',choice=>{
 let r=room('servant.saitou');const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,copies[0]!.instanceId,copies[1]!.instanceId,...normal.map(c=>c.instanceId));entry(r);expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(2);const flag='p1-servant.saitou.skill.sc-saitou-2';dispatch(r,owner,{type:'skip_normal_move'});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:flag});const supplement=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==id));expect(supplement).toBeDefined();dispatch(r,owner,supplement!);dispatch(r,owner,{type:'confirm_staged_attack'});
 const basic=r.state.cards.find(c=>c.ownerPlayerId===owner&&c.zone==='deck'&&['card.cardb3','card.cardq2','card.cardb2','card.cardq3'].includes(c.definitionId))!;expect(basic).toBeDefined();top(r,copies[2]!.instanceId,basic.instanceId,...cards(r,'deck').filter(c=>c.definitionId!==id&&c.instanceId!==basic.instanceId).map(c=>c.instanceId));r.state.players[0]!.vp=10;r.state.players[0]!.mana=12;
 dispatch(r,owner,{type:'activate_ability',cardInstanceId:flag,abilityId:'sc-saitou-2.flag'});const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');const before=r.state.abilityRuntime!.attackPlayFacts?.length??0;r=signed(r);const selected=choice==='pay'?d.candidates.find(id=>id!=='decline')!:'decline';dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:[selected]});
 clean(r);const after=r.state.abilityRuntime!.attackPlayFacts?.length??0;if(choice==='decline')expect(after).toBe(before);else expect(after).toBeGreaterThan(before);expect(signed(r).state.players[0]!.vp).toBe(4);
},60000);
