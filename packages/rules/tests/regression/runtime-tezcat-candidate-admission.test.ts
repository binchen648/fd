import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import * as rules from '../../src/index';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {TEZCAT_S2_ABILITY_ID,TEZCAT_S2_SOURCE_ID,isTezcatS2SessionSource} from '../../src/ability/tezcat-secret-battle-plan';

it.each([false,true])('opens the exact portable Tezcat in a seven-seat Session and can skip or authorize the secret choice (activate: %s)',activate=>{
 const id='servant.tezcat';
 const config={seed:20261205,startingMasterIds:referenceSevenMasters,startingServantIds:[id,'servant.artoriac','servant.artoria-alt','servant.achilles','servant.drake','servant.euryale','servant.tomoe'],
   humanPlayerIds:Array.from({length:7},(_,i)=>'p'+(i+1)),persistenceSecret:'tezcat-authored-solo-test-20261205'};
 let room=afterKiritsuguSetup(createMatchSession(config));
 for(let i=0;i<14&&room.state.round.activePhase==='round_start';i++){
   const w=room.state.abilityRuntime!.responseWindows[0]!;
   expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
 }
 expect(room.state.round.activePhase).toBe('preparation');
 expect(room.state.players).toHaveLength(7);
 const owner=room.state.players.find(p=>p.servantCardId===id)!;
 const pack=room.state.abilityRuntime!.pack;
 const archive=JSON.parse(readFileSync('data/authoring/servants/servant.tezcat.playtest.json','utf8'));
 const mine=room.state.cards.filter(c=>c.ownerPlayerId===owner.id);
 const deck=mine.filter(c=>['hand','deck'].includes(c.zone));
 expect(deck).toHaveLength(12);
 expect(deck.map(c=>c.definitionId).sort()).toEqual([...pack.decks[id]!].sort());
 expect(mine.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(id+'.skill.')).map(c=>c.definitionId).sort()).toEqual(archive.cards.map((c:{id:string})=>c.id).sort());
 const s2=mine.find(c=>c.definitionId===TEZCAT_S2_SOURCE_ID)!;
 expect(isTezcatS2SessionSource(pack.cards[s2.definitionId])).toBe(true);
 const companion=deck.find(c=>c.zone==='hand'&&pack.cards[c.definitionId]!.cardType==='basic_attack')!;
 expect(companion).toBeDefined();
 const ok=(res:ReturnType<typeof room.dispatchPlayerAction>)=>expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
 room.state.round.activePhase='action';room.state.round.prioritySeat=owner.seat;
 room.state.eventPlacements=[];room.state.currentSituationModifiers=[];
 for(const p of room.state.players)p.locationId=p.id===owner.id?'miyama_town':'shinto';
 owner.vp=5;owner.mana=24;
 initializeActionTurns(room.state);
 ok(room.dispatchPlayerAction(owner.id,{type:'skip_normal_move'}));
 ok(room.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:s2.instanceId,faceDown:false}));
 ok(room.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:companion.instanceId,faceDown:false}));
 ok(room.dispatchPlayerAction(owner.id,{type:'confirm_staged_attack'}));
 expect(room.state.abilityRuntime!.cardState[s2.instanceId]).toMatchObject({paidManaOnPlay:2,active:true});
 advanceAbilityPhase(room.state,'battle',room.state.round.roundNumber);
 room.state.round.prioritySeat=owner.seat;
 const opponent=room.state.players.find(p=>p.id!==owner.id)!;
 const next=room.state.cards.find(c=>c.ownerPlayerId===owner.id&&c.zone==='deck')!;
 const rng=room.state.abilityRuntime!.randomState;
 const command={type:'activate_ability' as const,cardInstanceId:s2.instanceId,abilityId:TEZCAT_S2_ABILITY_ID};
 expect(room.runUntilHumanInputOrStop()).toBe('human_input');
 expect(room.getPlayerView(owner.id).pendingDecision).toBeUndefined();
 expect(room.getPlayerView(owner.id).legalActions).toContainEqual(command);
 expect(room.getPlayerView(opponent.id).legalActions).not.toContainEqual(command);
 expect(room.state.abilityRuntime!.randomState).toBe(rng);
 room=restoreMatchSession(room.serializeSession(),config);
 expect(room.dispatchPlayerAction(opponent.id,command).ok).toBe(false);
 if(!activate){
   expect(room.runAiTurn(owner.id)).toBeUndefined();
   expect(room.getPlayerView(owner.id).pendingDecision).toBeUndefined();
   ok(room.passPriority(owner.id));
   expect(room.state.abilityRuntime!.randomState).toBe(rng);
   for(let i=0;i<7&&room.state.round.activePhase==='battle';i++){
     const p=room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!;ok(room.passPriority(p.id));
   }
   expect(room.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual([owner.id]);
   expect(room.state.cards.find(c=>c.instanceId===next.instanceId)?.zone).not.toBe('removed_from_game');
   expect(room.state).not.toHaveProperty('modeState.tezcatS2Private');
   return;
 }
 const result=room.dispatchPlayerAction(owner.id,command);
 ok(result);expect(result.view.pendingDecision?.candidates).toContain('tezcat-x:1');
 let pending=room.getPlayerView(owner.id).pendingDecision!;
 expect(pending?.candidates).toContain('tezcat-x:1');
 expect(room.getPlayerView(opponent.id).pendingDecision).toBeUndefined();
 expect(room.getClientProjection('spectator').interactionWindows.some(w=>w.id===pending.id)).toBe(false);
 room=restoreMatchSession(room.serializeSession(),config);
 pending=room.getPlayerView(owner.id).pendingDecision!;
 ok(room.dispatchPlayerAction(owner.id,{type:'choose_target',decisionId:pending.id,selectedIds:['tezcat-x:1']}));
 for(let i=0;i<7&&room.state.round.activePhase==='battle';i++){
   const p=room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!;
   ok(room.passPriority(p.id));
 }
 const battle=room.battleHistory.find(b=>b.battlefieldId==='miyama_town');
 expect(battle?.winnerPlayerIds).toEqual([owner.id]);
 expect(battle?.competitionVpPool??0).toBe(0);
 expect(room.state.cards.find(c=>c.instanceId===next.instanceId)?.zone).toBe('removed_from_game');
});

it('plays the real S1 and S3 together, charging other attacks +2 and exactly one Seal with a signed combat continuation',()=>{
 const id='servant.tezcat';
 const config={seed:20261205,startingMasterIds:referenceSevenMasters,startingServantIds:[id,'servant.artoriac','servant.artoria-alt','servant.achilles','servant.drake','servant.euryale','servant.tomoe'],
   humanPlayerIds:Array.from({length:7},(_,i)=>'p'+(i+1)),persistenceSecret:'tezcat-source-shared-play-20261205'};
 let room=afterKiritsuguSetup(createMatchSession(config));
 for(let i=0;i<14&&room.state.round.activePhase==='round_start';i++){
   const w=room.state.abilityRuntime!.responseWindows[0]!;
   expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
 }
 const owner=room.state.players.find(p=>p.servantCardId===id)!;
 const foe=room.state.players.find(p=>p.id!==owner.id)!;
 const remote=room.state.players.find(p=>p.id!==owner.id&&p.id!==foe.id)!;
 const own=room.state.cards.filter(c=>c.ownerPlayerId===owner.id);
 const first=own.find(c=>c.definitionId===id+'.skill.sc-tezcat-1')!;
 const third=own.find(c=>c.definitionId===id+'.skill.sc-tezcat-3')!;
 const pack=room.state.abilityRuntime!.pack;
 const basic=own.find(c=>c.zone==='hand'&&pack.cards[c.definitionId]!.cardType==='basic_attack'&&
   (pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes('力量'))!;
 expect(basic).toBeDefined();
 const sc=(p:typeof owner)=>(p as typeof p & {commandSpells:number}).commandSpells;
 const seals=sc(owner);
 room.state.round.activePhase='action';room.state.round.prioritySeat=owner.seat;
 room.state.eventPlacements=[];room.state.currentSituationModifiers=[];
 for(const p of room.state.players)p.locationId=p.id===owner.id||p.id===foe.id?'miyama_town':'shinto';
 owner.mana=25;
 initializeActionTurns(room.state);
 const send=(cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
   const r=room.dispatchPlayerAction(owner.id,cmd);
   expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
   return r;
 };
 send({type:'skip_normal_move'});
 for(const c of [third,basic,first])send({type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
 send({type:'confirm_staged_attack'});
 const state=room.state.abilityRuntime!.cardState;
 expect(sc(room.state.players.find(p=>p.id===owner.id)!)).toBe(seals-1);
 expect(state[third.instanceId]).toMatchObject({paidManaOnPlay:7,active:true,removeAtRoundEnd:true});
 expect(state[basic.instanceId]).toMatchObject({paidManaOnPlay:Number(pack.cards[basic.definitionId]!.cardFace.cost)+2,active:true});
 expect(state[first.instanceId]).toMatchObject({paidManaOnPlay:0,active:true});
 expect(rules.calculateCardPower(room.state,third.instanceId).value).toBe(6);
 expect(rules.calculateCardPower(room.state,basic.instanceId).value).toBe(Number(pack.cards[basic.definitionId]!.cardFace.basePower)+1);
 expect(rules.calculateCardPower(room.state,first.instanceId).value).toBe(3);
 advanceAbilityPhase(room.state,'battle',room.state.round.roundNumber);
 room.state.round.prioritySeat=owner.seat;
 room=restoreMatchSession(room.serializeSession(),config);
 send({type:'activate_ability',cardInstanceId:third.instanceId,abilityId:'sc-tezcat-3.defeat-engaged'});
 expect(room.state.abilityRuntime!.effectDefeats?.flatMap(e=>e.targetPlayerIds)).toEqual([foe.id]);
 expect(room.state.players.find(p=>p.id===foe.id)!.status).toBe('active');
 expect(room.state.abilityRuntime!.effectDefeats?.flatMap(e=>e.targetPlayerIds)).not.toContain(remote.id);
});