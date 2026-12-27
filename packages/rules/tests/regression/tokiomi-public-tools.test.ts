import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'tokiomi-public-tool-test-secret',persistenceScope:'tokiomi-public-tool-contract'};
const master='master.tokiomi',teacher=master+'.skill.teacher',tools=['silver-sword','grimoire','gem','mana-meter'];
function newRoom(actorServant='servant.jeanne',actorMaster='master.bazett',eventPoolId?:string,secondServant='servant.drake'){return createMatchSession({...auth,...(eventPoolId?{eventPoolId}:{}),seed:17,preserveRosterOrder:true,humanPlayerIds:humans,
  startingMasterIds:[master,'master.waver','master.celenike','master.dan','master.caren',actorMaster,'master.fujino'],
  startingServantIds:['servant.artoriac',secondServant,'servant.achilles','servant.tomoe','servant.kintoki',actorServant,'servant.medea']});}
function restore(room:ReturnType<typeof newRoom>){return restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);}
it('provisions four exact active public instances from the original teacher once in the real native opening',()=>{
  let room=newRoom();finishOpening(room);
  for(const term of tools){
    const definition=master+'.tool.'+term;
    const instances=room.state.cards.filter(c=>c.definitionId===definition);
    expect(instances).toHaveLength(1);
    const c=instances[0]!;
    expect(c).toMatchObject({instanceId:'public-tokiomi:p1:'+definition,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'field',visibility:{scope:'public'},generatedBy:'p1-'+teacher});
    expect(room.state.abilityRuntime!.cardState[c.instanceId]?.active).toBe(true);
    for(const viewer of ['p1','p2','spectator:tools'])expect(room.getPlayerView(viewer).cards.some(c=>c.instanceId===instances[0]!.instanceId)).toBe(true);
  }
  room=restore(room);
  expect(room.state.cards.filter(c=>tools.some(t=>c.definitionId===master+'.tool.'+t))).toHaveLength(4);
},30000);

import { cardManaCost,calculateCardPower,initializeActionTurns } from '../../src/ability/interpreter';
import { assignDeploymentTerrain,releaseTerrain,terrainSlotsWithPhantoms,terrainIndexes } from '../../src/ability/terrain-state';
import { selectableOpeningDeckMembers } from '../../src/ability/opening-deck-members';
import { isPrintedBasicAttackId } from '../../src/ability/printed-legacy-basic-attacks';
import { deriveBattleParticipantsFromState,getTotalPowerBreakdowns } from '../../src/core/combat-resolver';
import type { AbilityCommand } from '../../src/ability/types';
const actor='p6',owner='p1';
const toolId=(tool:string)=>'public-tokiomi:'+owner+':'+master+'.tool.'+tool;
const use=(tool:string)=>({type:'activate_ability' as const,cardInstanceId:toolId(tool),abilityId:'tokiomi.tool.'+tool+'.use'});
const receipts=(room:ReturnType<typeof newRoom>)=>room.state.abilityRuntime!.events.filter(e=>e.type==='public_tool_v1_commit');
const player=(room:ReturnType<typeof newRoom>,id:string)=>room.state.players.find(p=>p.id===id)!;
const physical=(room:ReturnType<typeof newRoom>,id:string)=>room.state.cards.find(c=>c.instanceId===id)!;
function actionRoom(actorServant='servant.jeanne',actorMaster='master.bazett',eventPoolId?:string,secondServant='servant.drake'){
  const room=newRoom(actorServant,actorMaster,eventPoolId,secondServant);finishOpening(room);
  const s=room.state; // Bounded later-phase fixture after REAL selected opening, never a raw unfinished opening.
  s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;
  Object.assign(s.round,{activePhase:'action',startingSeat:1,prioritySeat:6});initializeActionTurns(s);
  for(const p of s.players){p.locationId=[actor,owner].includes(p.id)?'shinto':'miyama_town';p.mana=12;}
  return room;
}
function dispatch(room:ReturnType<typeof newRoom>,who:string,command:AbilityCommand){
  const r=room.dispatchPlayerAction(who,command);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);return r;
}
function rejectUnchanged(room:ReturnType<typeof newRoom>,who:string,command:AbilityCommand){
  const before=room.getState();expect(room.dispatchPlayerAction(who,command).ok).toBe(false);expect(room.getState()).toEqual(before);
}
function pending(room:ReturnType<typeof newRoom>,who:string){
  const action=room.getPlayerView(who).legalActions.find(a=>a.type==='choose_target');
  if(action?.type!=='choose_target')throw Error('missing actual tool target');return action;
}
function pick(room:ReturnType<typeof newRoom>,who:string,choice:string[]){const a=pending(room,who);dispatch(room,who,{type:'choose_target',decisionId:a.decisionId,selectedIds:choice});}
function playBasic(room:ReturnType<typeof newRoom>,wanted?:string){
  dispatch(room,actor,{type:'skip_normal_move'});
  const legal=room.getPlayerView(actor).legalActions;
  const p=legal.find(a=>a.type==='play_card'&&(!wanted||a.cardInstanceId===wanted)&&a.faceDown!==true&&isPrintedBasicAttackId(physical(room,a.cardInstanceId).definitionId));
  if(p?.type==='play_card'){dispatch(room,actor,p);return p.cardInstanceId;}
  const staged=legal.find(a=>a.type==='stage_attack_card'&&(!wanted||a.cardInstanceId===wanted)&&a.faceDown!==true&&isPrintedBasicAttackId(physical(room,a.cardInstanceId).definitionId));
  if(staged?.type!=='stage_attack_card')throw Error('fixture needs real playable basic attack');dispatch(room,actor,staged);
  let confirm=room.getPlayerView(actor).legalActions.find(a=>a.type==='confirm_staged_attack');
  if(!confirm){const second=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId!==staged.cardInstanceId&&a.faceDown!==true);
    if(second?.type!=='stage_attack_card')throw Error('ordinary second attack unavailable');dispatch(room,actor,second);
    confirm=room.getPlayerView(actor).legalActions.find(a=>a.type==='confirm_staged_attack');}
  if(!confirm)throw Error('fixture needs valid real confirm');dispatch(room,actor,confirm);return staged.cardInstanceId;
}
it('uses Gem exactly once only in either of the final two seats; actual owner receives VP and loses at most one mana, with real discounted payment and zero-cost floor',()=>{
  let room=actionRoom();
  const selected=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='skill'&&c.definitionId==='servant.jeanne.skill.sc-jeanne-2')!;
  expect(selected).toBeDefined();const id=selected.instanceId,beforeCost=cardManaCost(room.state,id),oldVp=player(room,owner).vp;
  player(room,owner).mana=1;
  expect(room.getPlayerView('p5').legalActions).not.toContainEqual(use('gem'));
  rejectUnchanged(room,'p5',use('gem'));
  expect(room.getPlayerView(actor).legalActions).toContainEqual(use('gem'));
  dispatch(room,actor,use('gem'));
  expect(player(room,owner).vp).toBe(oldVp+1);expect(player(room,owner).mana).toBe(0);
  expect(cardManaCost(room.state,id)).toBe(3);expect(beforeCost).toBe(4);
  const zero=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&isPrintedBasicAttackId(c.definitionId)&&cardManaCost(room.state,c.instanceId)===0)!;
  expect(zero).toBeDefined();expect(cardManaCost(room.state,zero.instanceId)).toBe(0);
  expect(receipts(room)).toHaveLength(1);rejectUnchanged(room,actor,use('gem'));rejectUnchanged(room,actor,use('grimoire'));
  const before=player(room,actor).mana;dispatch(room,actor,{type:'skip_normal_move'});
  const stage=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&a.faceDown!==true);
  if(stage?.type!=='stage_attack_card')throw Error('missing real Gem-discounted skill play');dispatch(room,actor,stage);
  const second=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===zero.instanceId&&a.faceDown!==true);
  if(second?.type!=='stage_attack_card')throw Error('missing legal zero-fee second card');dispatch(room,actor,second);dispatch(room,actor,{type:'confirm_staged_attack'});
  expect(player(room,actor).mana).toBe(before-3);
  room=restore(room);expect(receipts(room)).toHaveLength(1);
  room.state.round.prioritySeat=7;rejectUnchanged(room,'p7',use('gem'));
},30000);
it('Silver Sword selects only actual active printed basic attacks, cancels for free and settles current card power and one engaged-owner total penalty',()=>{
  let room=actionRoom();
  expect(room.getPlayerView(actor).legalActions).not.toContainEqual(use('silver-sword'));
  const attack=playBasic(room);
  const before=calculateCardPower(room.state,attack,0).value,oldVp=player(room,owner).vp;
  dispatch(room,actor,use('silver-sword'));expect(pending(room,actor).candidates).toContain(attack);
  pick(room,actor,[]);expect(receipts(room)).toHaveLength(0);expect(player(room,owner).vp).toBe(oldVp);
  dispatch(room,actor,use('silver-sword'));room=restore(room);pick(room,actor,[attack]);
  expect(calculateCardPower(room.state,attack,0).value).toBe(before+2);expect(player(room,owner).vp).toBe(oldVp+1);
  expect(receipts(room)).toHaveLength(1);
  const participant=deriveBattleParticipantsFromState(room.state,'shinto').find(p=>p.playerId===owner)!;
  expect(getTotalPowerBreakdowns(room.state,participant).filter(x=>x.value===-2)).toHaveLength(1);
  room=restore(room);expect(calculateCardPower(room.state,attack,0).value).toBe(before+2);rejectUnchanged(room,actor,use('silver-sword'));
},30000);
it('Grimoire two private unpaid choices can cancel; paid search survives close and signed restore, never draws, and owner discards one actual hand card',()=>{
  let room=actionRoom();const oldVp=player(room,owner).vp,oldHand=room.state.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='hand').length;
  dispatch(room,actor,use('grimoire'));
  const first=pending(room,actor).candidates[0]!;pick(room,actor,[first]);
  expect(pending(room,actor).candidates).not.toContain(first);pick(room,actor,[]);
  expect(physical(room,first).zone).toBe('hand');expect(receipts(room)).toHaveLength(0);
  dispatch(room,actor,use('grimoire'));pick(room,actor,[first]);const second=pending(room,actor).candidates[0]!;
  const a=pending(room,actor);rejectUnchanged(room,actor,{type:'choose_target',decisionId:a.decisionId,selectedIds:[first]});
  room=restore(room);pick(room,actor,[second]);
  expect(receipts(room)).toHaveLength(1);expect(player(room,owner).vp).toBe(oldVp+1);
  expect([physical(room,first).zone,physical(room,second).zone]).toEqual(['discard','discard']);
  const search=pending(room,actor);expect(search.candidates).toEqual(selectableOpeningDeckMembers(room.state,actor));
  expect(search.min).toBe(1);expect(room.getPlayerView(owner).pendingDecision).toBeUndefined();expect(room.getPlayerView('spectator:book').pendingDecision).toBeUndefined();
  rejectUnchanged(room,actor,{type:'choose_target',decisionId:search.decisionId,selectedIds:[]});
  const chosen=search.candidates.find(id=>physical(room,id).zone==='deck')!;expect(chosen).toBeDefined();
  // Bounded signed state fixture: source is closed after successful payment; the established obligation does not re-check active eligibility.
  const tool=physical(room,toolId('grimoire'));tool.zone='discard';room.state.abilityRuntime!.cardState[tool.instanceId]!.active=false;
  const drawBefore=room.state.abilityRuntime!.events.filter(e=>e.type==='cards_drawn'||e.type==='card_drawn').length;
  room=restore(room);expect(pending(room,actor).candidates).toContain(chosen);pick(room,actor,[chosen]);
  expect(physical(room,chosen).zone).toBe('hand');expect(room.state.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='hand')).toHaveLength(oldHand-1);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='cards_drawn'||e.type==='card_drawn')).toHaveLength(drawBefore);
  const final=pending(room,owner);const ownerHand=final.candidates.length;expect(ownerHand).toBeGreaterThan(0);
  expect(room.getPlayerView(actor).pendingDecision).toBeUndefined();room=restore(room);pick(room,owner,[final.candidates[0]!]);
  expect(physical(room,final.candidates[0]!).zone).toBe('discard');expect(room.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')).toHaveLength(ownerHand-1);
  expect(receipts(room)).toHaveLength(1);expect(player(room,owner).vp).toBe(oldVp+1);expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
  rejectUnchanged(room,owner,{type:'choose_target',decisionId:final.decisionId,selectedIds:[final.candidates[0]!]});
},30000);
it('Mana Meter commits one actual empty same-battlefield terrain index, not an occupied or forged destination',()=>{
  let room=actionRoom();const s=room.state;
  expect(assignDeploymentTerrain(s,actor,'shinto',[0])).toBe(0);expect(assignDeploymentTerrain(s,owner,'shinto',[1])).toBe(1);
  const vp=player(room,owner).vp;
  // Primary-city terrain is exactly [3,1], both occupied: no offer. A resident may
  // legitimately be present without terrain; release only that resident's terrain via the writer.
  expect(room.getPlayerView(actor).legalActions).not.toContainEqual(use('mana-meter'));
  rejectUnchanged(room,actor,use('mana-meter'));releaseTerrain(s,owner);
  const slots=terrainSlotsWithPhantoms(room.state,'shinto');
  dispatch(room,actor,use('mana-meter'));const d=pending(room,actor);
  expect(d.candidates).not.toContain('shinto:0');expect(d.candidates).toContain('shinto:1');
  const target=d.candidates.find(id=>id.startsWith('shinto:')&&slots[Number(id.split(':')[1])]===null)!;expect(target).toBeDefined();
  rejectUnchanged(room,actor,{type:'choose_target',decisionId:d.decisionId,selectedIds:['miyama_town:0']});
  room=restore(room);pick(room,actor,[target]);
  expect(terrainIndexes(room.state,actor,'shinto')).toEqual([Number(target.split(':')[1])]);
  expect(terrainIndexes(room.state,owner,'shinto')).toEqual([]);expect(player(room,owner).vp).toBe(vp+1);expect(receipts(room)).toHaveLength(1);
  room=restore(room);expect(terrainIndexes(room.state,actor,'shinto')).toEqual([Number(target.split(':')[1])]);
},30000);


import { HeuristicPolicy, createAiPublicMemory } from '../../src/ai';
it('an unpaid closed tool only cancels, rejects forged actor/source/target, and no receipt or resource is consumed',()=>{
  let room=actionRoom();const vp=player(room,owner).vp;
  rejectUnchanged(room,'p7',use('grimoire'));
  rejectUnchanged(room,actor,{...use('grimoire'),cardInstanceId:'forged-public-tool'});
  dispatch(room,actor,use('grimoire'));const first=pending(room,actor);
  rejectUnchanged(room,owner,{type:'choose_target',decisionId:first.decisionId,selectedIds:[first.candidates[0]!]});
  const c=physical(room,toolId('grimoire'));c.zone='discard';room.state.abilityRuntime!.cardState[c.instanceId]!.active=false;
  room=restore(room);const expired=pending(room,actor);expect(expired).toMatchObject({min:0,max:0,candidates:[]});
  rejectUnchanged(room,actor,{type:'choose_target',decisionId:first.decisionId,selectedIds:[first.candidates[0]!]});
  pick(room,actor,[]);expect(receipts(room)).toHaveLength(0);expect(player(room,owner).vp).toBe(vp);
  expect(room.getPlayerView(actor).legalActions).not.toContainEqual(use('grimoire'));
},30000);
it('Tokiomi can use his own Gem as the final seat, receives no VP and cannot lose negative mana',()=>{
  let room=actionRoom();const oldVp=player(room,owner).vp;
  Object.assign(room.state.round,{startingSeat:2,prioritySeat:1});initializeActionTurns(room.state);
  player(room,owner).mana=0;
  expect(room.getPlayerView(owner).legalActions).toContainEqual(use('gem'));dispatch(room,owner,use('gem'));
  expect(player(room,owner).mana).toBe(0);expect(player(room,owner).vp).toBe(oldVp);expect(receipts(room)).toHaveLength(1);
  room=restore(room);rejectUnchanged(room,owner,use('gem'));
},30000);
it('Gem reduces the real Li Shuwen Peak multiplied quote before multiplication, and survives the subsequent source close',()=>{
  let room=actionRoom('servant.lishuwen');
  room.state.round.activePhase='advance';room.state.round.prioritySeat=6;
  const peak=room.state.cards.find(c=>c.definitionId==='servant.lishuwen.skill.sc-lishuwen-1'&&c.ownerPlayerId===actor)!;
  const spear=room.state.cards.find(c=>c.definitionId==='servant.lishuwen.skill.sc-lishuwen-3'&&c.ownerPlayerId===actor)!;
  expect(room.getPlayerView(actor).legalActions).toContainEqual(expect.objectContaining({type:'activate_ability',cardInstanceId:peak.instanceId,abilityId:'sc-lishuwen-1.peak'}));
  dispatch(room,actor,{type:'activate_ability',cardInstanceId:peak.instanceId,abilityId:'sc-lishuwen-1.peak'});
  room.state.round.activePhase='action';initializeActionTurns(room.state);
  expect(cardManaCost(room.state,spear.instanceId)).toBe(6);dispatch(room,actor,use('gem'));
  expect(cardManaCost(room.state,spear.instanceId)).toBe(4);
  const tool=physical(room,toolId('gem'));tool.zone='discard';room.state.abilityRuntime!.cardState[tool.instanceId]!.active=false;
  room=restore(room);expect(cardManaCost(room.state,spear.instanceId)).toBe(4);
},30000);
it('Grimoire requires one opening member cost if no original is currently searchable; paid search then retrieves exactly a paid original',()=>{
  let room=actionRoom('servant.jeanne','master.kayneth');
  const ledger=room.state.abilityRuntime!.openingDeckMembership;if(ledger?.status!=='finalized')throw Error('missing roster');
  const originals=ledger.membersByPlayer[actor]!;
  // A real independent-deck retrieval which was not in the original ordinary roster.
  dispatch(room,actor,{type:'skip_normal_move'});
  const alchemist=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.kayneth.skill.alchemist')!;
  dispatch(room,actor,{type:'activate_ability',cardInstanceId:alchemist.instanceId,abilityId:'alchemist.draw-volumen'});
  const independent=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.definitionId.startsWith('master.kayneth.deck.volumen-hydrargyrum'))!;
  expect(independent).toBeDefined();expect(originals).not.toContain(independent.instanceId);
  // Bounded no-searchable-member zone fixture, retaining every actual instance.
  for(const c of room.state.cards.filter(c=>originals.includes(c.instanceId)&&['deck','discard'].includes(c.zone)))c.zone='removed_from_game';
  expect(selectableOpeningDeckMembers(room.state,actor)).toEqual([]);
  dispatch(room,actor,use('grimoire'));
  const first=pending(room,actor);expect(first.candidates).not.toContain(independent.instanceId);expect(first.candidates.every(id=>originals.includes(id))).toBe(true);
  const member=first.candidates[0]!;pick(room,actor,[member]);expect(pending(room,actor).candidates).toContain(independent.instanceId);
  pick(room,actor,[independent.instanceId]);
  expect(pending(room,actor).candidates).toEqual([member]);pick(room,actor,[member]);
  expect(physical(room,member).zone).toBe('hand');expect(physical(room,independent.instanceId).zone).toBe('discard');
  room=restore(room);expect(receipts(room)).toHaveLength(1);
},30000);
it('AI runs each private Grimoire target through the actual deterministic policy, including an empty owner hand',()=>{
  const room=actionRoom();
  for(const c of room.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand'))c.zone='discard';
  dispatch(room,actor,use('grimoire'));
  const ai=new HeuristicPolicy();
  for(let i=0;i<3;i++){
    const chooser=room.state.abilityRuntime!.pendingDecision!.controllerId,matchView=room.projectToClientState(chooser);
    const args={playerId:chooser,seat:player(room,chooser).seat,seed:123,view:matchView.view,matchView,memory:createAiPublicMemory(matchView),config:{difficulty:'standard' as const}};
    const decision=ai.decide(args);expect(decision).toEqual(ai.decide(args));
    expect(decision.command.type).toBe('choose_target');
    if(decision.command.type!=='choose_target')throw Error('AI did not settle tool target');
    expect(decision.command.selectedIds).toHaveLength(1);dispatch(room,chooser,decision.command);
  }
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(receipts(room)).toHaveLength(1);
},30000);
it('rejects signed but incoherent pending target metadata, and never trusts an unsigned recomputed receipt',()=>{
  const room=actionRoom();dispatch(room,actor,use('grimoire'));
  const snapshot=JSON.parse(JSON.stringify(room.serializeSession()));
  const offer=snapshot.state.abilityRuntime.events.findLast((e:any)=>e.type==='public_tool_v1_offer');offer.details.owner='p2';
  expect(()=>restoreMatchSession(snapshot,auth)).toThrow();
  const d=room.state.abilityRuntime!.pendingDecision!;d.candidates.push('not-a-real-card');
  expect(()=>restore(room)).toThrow(/Invalid/);
},30000);


import { joinAttackArea,hasCurrentRoundAttackEntry } from '../../src/ability/attack-entry-facts';
it('rejects resurrection of completed paid search and owner discard even in a locally signed stale pending snapshot',()=>{
  let room=actionRoom();dispatch(room,actor,use('grimoire'));pick(room,actor,[pending(room,actor).candidates[0]!]);pick(room,actor,[pending(room,actor).candidates[0]!]);
  const oldSearch=structuredClone(room.state.abilityRuntime!.pendingDecision!);
  pick(room,actor,[pending(room,actor).candidates[0]!]);
  const oldDiscard=structuredClone(room.state.abilityRuntime!.pendingDecision!);
  pick(room,owner,[pending(room,owner).candidates[0]!]);room=restore(room);
  expect(receipts(room)).toHaveLength(1);
  const consumed=room.state.abilityRuntime!.events.filter(e=>e.type==='public_tool_v1_stage_consumed');
  expect(consumed).toHaveLength(4);
  const paid=room.state.abilityRuntime!.events.filter(e=>e.type==='public_tool_v1_book_cost_paid');
  expect(paid).toHaveLength(1);expect(paid[0]!.details!.first).not.toBe(paid[0]!.details!.second);
  expect(paid[0]!.visibility).toBe(actor);
  // A test-signed stale state, not an unsigned client forgery: the consumed chronology must block it.
  for(const old of [oldSearch,oldDiscard]){
    const branch=restore(room);branch.state.abilityRuntime!.pendingDecision=old;
    expect(branch.getPlayerView(old.controllerId).legalActions.filter(a=>a.type==='choose_target')).toEqual([]);
    rejectUnchanged(branch,old.controllerId,{type:'choose_target',decisionId:old.id,selectedIds:[old.candidates[0]!]});
    expect(()=>restore(branch)).toThrow(/Invalid/);
  }
  expect(receipts(room)).toHaveLength(1);
},30000);
it('paid searches replace stale offers with the newly legal original members, and only actual exhaustion can finish empty',()=>{
  let room=actionRoom();dispatch(room,actor,use('grimoire'));pick(room,actor,[pending(room,actor).candidates[0]!]);pick(room,actor,[pending(room,actor).candidates[0]!]);
  const old=pending(room,actor),fresh=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!;
  expect(old.candidates).not.toContain(fresh.instanceId);
  for(const id of old.candidates)physical(room,id).zone='removed_from_game';
  fresh.zone='deck';room=restore(room);
  const refreshed=pending(room,actor);expect(refreshed.decisionId).toBe(old.decisionId);expect(refreshed).toMatchObject({min:1,max:1,candidates:[fresh.instanceId]});
  rejectUnchanged(room,actor,{type:'choose_target',decisionId:old.decisionId,selectedIds:[old.candidates[0]!]});
  rejectUnchanged(room,actor,{type:'choose_target',decisionId:old.decisionId,selectedIds:[]});
  // The currently authorized target set can also become truly empty, which
  // consumes the same paid obligation, not a second payment or a new activation.
  const exhausted=restore(room);physical(exhausted,fresh.instanceId).zone='removed_from_game';
  expect(pending(exhausted,actor)).toMatchObject({min:0,max:0,candidates:[]});
  pick(exhausted,actor,[]);expect(receipts(exhausted)).toHaveLength(1);expect(pending(exhausted,owner).min).toBe(1);
  pick(room,actor,[fresh.instanceId]);expect(physical(room,fresh.instanceId).zone).toBe('hand');
  const ownerOld=pending(room,owner),replacement=room.state.cards.find(c=>c.ownerPlayerId===owner&&c.zone==='deck')!;
  for(const id of ownerOld.candidates)physical(room,id).zone='discard';replacement.zone='hand';room=restore(room);
  expect(pending(room,owner)).toMatchObject({decisionId:ownerOld.decisionId,candidates:[replacement.instanceId],min:1,max:1});
  pick(room,owner,[replacement.instanceId]);expect(physical(room,replacement.instanceId).zone).toBe('discard');
  expect(receipts(room)).toHaveLength(1);expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
},30000);
it('Sword uses shared physical join and present control, not ownership, raw active flags, or ordinary printed 7/9 attacks',()=>{
  let room=actionRoom('servant.jeanne','master.bazett',undefined,'servant.ibaraki');
  const alien=room.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='deck'&&isPrintedBasicAttackId(c.definitionId))!;
  const fabricated=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='deck'&&isPrintedBasicAttackId(c.definitionId))!;
  // Bounded physical writer fixture: the shared join writer is real and records a join,
  // not a regular play. Merely relocating a different raw card has no such evidence.
  expect(joinAttackArea(room.state,alien,{controllerId:actor})).toBe(1);alien.visibility={scope:'public'};
  room.state.abilityRuntime!.cardState[alien.instanceId]={active:true,faceDown:false,playedRound:1};
  fabricated.zone='attack_area';fabricated.visibility={scope:'public'};room.state.abilityRuntime!.cardState[fabricated.instanceId]={active:true,faceDown:false,playedRound:1};
  const nonBasic=['card.cardb5','card.cardb6'].map(def=>room.state.cards.find(c=>c.definitionId===def&&['deck','hand','discard'].includes(c.zone))!);
  for(const c of nonBasic){expect(c).toBeDefined();expect(joinAttackArea(room.state,c,{controllerId:actor})).toBe(1);c.visibility={scope:'public'};
    room.state.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:1};}
  expect(alien.ownerPlayerId).toBe('p2');expect(alien.controllerPlayerId).toBe(actor);
  expect(hasCurrentRoundAttackEntry(room.state,alien,true)).toBe(true);expect(hasCurrentRoundAttackEntry(room.state,fabricated,true)).toBe(false);
  expect(room.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===alien.instanceId)??false).toBe(false);
  const power=calculateCardPower(room.state,alien.instanceId,0).value;
  dispatch(room,actor,use('silver-sword'));const choose=pending(room,actor);
  expect(choose.candidates).toContain(alien.instanceId);expect(choose.candidates).not.toContain(fabricated.instanceId);
  for(const c of nonBasic)expect(choose.candidates).not.toContain(c.instanceId);
  rejectUnchanged(room,actor,{type:'choose_target',decisionId:choose.decisionId,selectedIds:[fabricated.instanceId]});
  room=restore(room);pick(room,actor,[alien.instanceId]);expect(calculateCardPower(room.state,alien.instanceId,0).value).toBe(power+2);
  room=restore(room);expect(calculateCardPower(room.state,alien.instanceId,0).value).toBe(power+2);
  expect(room.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===alien.instanceId)??false).toBe(false);
},30000);
it('rejects a surviving tool and copied provision receipt when the real native opening root is absent',()=>{
  const room=actionRoom();expect(room.getPlayerView(actor).legalActions).toContainEqual(use('gem'));
  room.state.abilityRuntime!.processedEvents=room.state.abilityRuntime!.processedEvents.filter(id=>id!=='match-session-game-start');
  expect(room.getPlayerView(actor).legalActions).not.toContainEqual(use('gem'));rejectUnchanged(room,actor,use('gem'));
  expect(()=>restore(room)).toThrow(/Invalid/);
},30000);


import { SUPERIOR_COPY, SUPERIOR_FIREPOWER } from '../../src/ability/superior-firepower';
import { dissolveTemporaryAttacks } from '../../src/ability/temporary-attacks';
it('includes a real Superior Firepower temporary basic copy generated by native activation, without fabricating play facts',()=>{
  let room=actionRoom('servant.jeanne','master.bazett','event-set.moon_holy_grail');
  const state=room.state;
  // Use the same catalogue mirror and real event placement writer as the existing native event regression.
  state.eventDeck=[SUPERIOR_FIREPOWER,...(state.eventDeck??[]).filter(id=>id!==SUPERIOR_FIREPOWER)];
  (room as unknown as {placeEvent(state:typeof state, location:'shinto', face:'public'):void}).placeEvent(state,'shinto','public');
  const special=state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='basic.luck'&&c.zone==='hand')??
    state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='basic.luck'&&c.zone==='deck')!;
  expect(special).toBeDefined();if(special.zone==='deck'){
    const exchange=state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!;exchange.zone='deck';special.zone='hand';
  }
  const attack=playBasic(room,special.instanceId);
  const copy=room.getPlayerView(actor).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===SUPERIOR_COPY&&a.eventSource?.attackInstanceId===attack);
  if(copy?.type!=='activate_ability')throw Error('native Superior copy unavailable');dispatch(room,actor,copy);
  const generated=room.state.cards.find(c=>c.ownerPlayerId===actor&&room.state.abilityRuntime!.cardState[c.instanceId]?.temporaryAttack?.version===4)!;
  expect(generated).toBeDefined();expect(hasCurrentRoundAttackEntry(room.state,generated,true)).toBe(true);
  expect(room.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===generated.instanceId)??false).toBe(false);
  const before=calculateCardPower(room.state,generated.instanceId,0).value;
  dispatch(room,actor,use('silver-sword'));expect(pending(room,actor).candidates).toContain(generated.instanceId);pick(room,actor,[generated.instanceId]);
  expect(calculateCardPower(room.state,generated.instanceId,0).value).toBe(before+2);room=restore(room);
  expect(calculateCardPower(room.state,generated.instanceId,0).value).toBe(before+2);
  // A bounded closure followed by the actual native temporary dissolution writer.
  room.state.abilityRuntime!.cardState[generated.instanceId]!.active=false;dissolveTemporaryAttacks(room.state);
  expect(room.state.cards.some(c=>c.instanceId===generated.instanceId)).toBe(false);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='temporary_attack_dissolved'&&e.sourceCardId===generated.instanceId)).toBe(true);
  room=restore(room);expect(receipts(room)).toHaveLength(1);rejectUnchanged(room,actor,use('silver-sword'));
},30000);


it('rejects deleting the paid pending stage or its required child offer even when the modified state is locally signed',()=>{
  const room=actionRoom();dispatch(room,actor,use('grimoire'));pick(room,actor,[pending(room,actor).candidates[0]!]);pick(room,actor,[pending(room,actor).candidates[0]!]);
  const search=pending(room,actor);expect(receipts(room)).toHaveLength(1);
  const missing=restore(room);delete missing.state.abilityRuntime!.pendingDecision;
  expect(()=>restore(missing)).toThrow(/Invalid/);
  const orphan=restore(room);orphan.state.abilityRuntime!.events=orphan.state.abilityRuntime!.events.filter(e=>!(e.type==='public_tool_v1_offer'&&e.triggerEventId===search.decisionId));
  delete orphan.state.abilityRuntime!.pendingDecision;expect(()=>restore(orphan)).toThrow(/Invalid/);
  pick(room,actor,[search.candidates[0]!]);const ownerDecision=pending(room,owner);
  const missingOwner=restore(room);delete missingOwner.state.abilityRuntime!.pendingDecision;expect(()=>restore(missingOwner)).toThrow(/Invalid/);
  const missingChild=restore(room);missingChild.state.abilityRuntime!.events=missingChild.state.abilityRuntime!.events.filter(e=>!(e.type==='public_tool_v1_offer'&&e.triggerEventId===ownerDecision.decisionId));
  delete missingChild.state.abilityRuntime!.pendingDecision;expect(()=>restore(missingChild)).toThrow(/Invalid/);
  pick(room,owner,[ownerDecision.candidates[0]!]);expect(restore(room).state.abilityRuntime!.pendingDecision).toBeUndefined();
},30000);
