import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { dispatch, finishOpening, humans, playPair, referenceSevenMasters, referenceSevenServants, rejectAtomically, type Session } from '../acceptance/seven-roster-test-helpers';
import { initializeActionTurns, advanceAbilityPhase, calculateCardPower, cardManaCost, isCanonicalGenericPendingDecisionForRestore } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { IDLE_REST } from '../../src/ability/event-reward-routing';
import { getTotalPowerBreakdowns, projectCurrentPlayerPowers } from '../../src/core/combat-resolver';

const ID='master.tokiomi', FIRE=ID+'.skill.fire-blast', CREST=ID+'.skill.ascension', BURN='tokiomi.fire-blast.burn';
const auth={persistenceSecret:'test-tokiomi-assembly',persistenceScope:'test-tokiomi-assembly'};
const owner='p1', actor='p2';
const runtime=(s:Session)=>s.state.abilityRuntime!;
const card=(s:Session,id:string)=>s.state.cards.find(c=>c.definitionId===id&&c.ownerPlayerId===owner)!;
const player=(s:Session,id=owner)=>s.state.players.find(p=>p.id===id)!;
const restore=(s:Session)=>restoreMatchSession(JSON.parse(JSON.stringify(s.serializeSession())),auth);
const command=(id:string)=>({type:'activate_ability' as const,cardInstanceId:id,abilityId:BURN});
const token=(s:Session,pid=actor)=>s.getPlayerView(pid).players.find(p=>p.id===pid)?.tokens?.find(t=>t.id==='tokiomi.burn');
type BurnActorRoster={master?:string;servant?:string};
function table(shakespeare=false,sakura=false,musashi=false,actorRoster?:BurnActorRoster){
  const masters=sakura?[ID,'master.sakura',...referenceSevenMasters.slice(2)]:[ID,...referenceSevenMasters.filter(x=>x!==ID).slice(1)];
  const servants=shakespeare?['servant.shakespeare',...referenceSevenServants.filter(x=>x!=='servant.shakespeare').slice(1)]:musashi?['servant.musashi',...referenceSevenServants.filter(x=>x!=='servant.musashi').slice(1)]:[...referenceSevenServants];
  if(actorRoster?.master)masters[1]=actorRoster.master;
  if(actorRoster?.servant)servants[1]=actorRoster.servant;
  const s=createMatchSession({...auth,seed:73,eventPoolId:'event-set.midsummer',preserveRosterOrder:true,humanPlayerIds:humans,manualAiSteps:true,
    startingMasterIds:masters,startingServantIds:servants});
  finishOpening(s);
  expect(s.pairings[0]?.master.id).toBe(ID);
  return s;
}
it('formally admits Tokiomi and generates the native Fire Blast once before the first draw, restoring exact original identity',()=>{
  const room=table();
  const fire=card(room,FIRE);
  expect(fire).toMatchObject({ownerPlayerId:owner,controllerPlayerId:owner,zone:'skill',generatedBy:owner+'-'+ID+'.skill.elementalist'});
  expect(runtime(room).cardState[fire.instanceId]?.active).toBe(false);
  expect(runtime(room).pack.cards[FIRE]?.cardFace).toMatchObject({cost:2,basePower:0,attributes:['魔术']});
  expect(runtime(room).events.filter(e=>e.type==='card_created'&&e.cardInstanceId===fire.instanceId)).toHaveLength(1);
  expect(restore(room).state.cards.filter(c=>c.definitionId===FIRE)).toEqual([fire]);
});

import { compileLoadedPlaytestPack,loadPlaytestContentPack,validateLoadedPlaytestPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { joinAttackArea } from '../../src/ability/attack-entry-facts';
import { HeuristicPolicy, createAiPublicMemory } from '../../src/ai';
import { BURN_BATCH,BURN_QUOTE,BURN_SETTLED,BURN_APPLIED,BURN_REMOVED,BURN_PAYMENT } from '../../src/ability/tokiomi-burn';
import { addPhaseSeal } from './phase-gate-fixture';
const events=(s:Session,type:string)=>runtime(s).events.filter(e=>e.type===type);
function action(s:Session,id=owner,mana=12,round=s.state.round.roundNumber){
  if(round!==s.state.round.roundNumber)advanceAbilityPhase(s.state,'action',round);
  else s.state.round.activePhase='action';
  s.state.eventPlacements=[];s.state.currentSituationModifiers=[];delete s.state.currentSituationCardId;
  s.state.round.startingSeat=1;s.state.round.prioritySeat=player(s,id).seat;
  for(const p of s.state.players)p.locationId=[owner,actor,'p3'].includes(p.id)?'miyama_town':'shinto';
  player(s,id).mana=mana;initializeActionTurns(s.state);
}
function pair(s:Session,id:string){
  const h=s.state.cards.filter(c=>c.ownerPlayerId===id&&c.zone==='hand'&&runtime(s).pack.cards[c.definitionId]?.cardType==='basic_attack');
  expect(h.length).toBeGreaterThanOrEqual(2);
  return [h.find(c=>cardManaCost(s.state,c.instanceId)===0)??h[0]!,h.find(c=>c.instanceId!==(h.find(x=>cardManaCost(s.state,x.instanceId)===0)??h[0]!).instanceId)!] as const;
}
function unlock(s:Session){
  const source=s.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(source).toBeDefined();dispatch(s,owner,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  expect(card(s,CREST)).toMatchObject({instanceId:'master-ascension:p1:'+CREST,generatedBy:source.instanceId,zone:'skill'});
}
function stageFire(s:Session){
  action(s,owner,8);const fire=card(s,FIRE).instanceId;
  dispatch(s,owner,{type:'skip_normal_move'});
  rejectAtomically(s,owner,{type:'stage_attack_card',cardInstanceId:fire});
  const [face,dark]=pair(s,owner);
  dispatch(s,owner,{type:'stage_attack_card',cardInstanceId:face.instanceId,faceDown:false});
  dispatch(s,owner,{type:'stage_attack_card',cardInstanceId:dark.instanceId,faceDown:true});
  player(s).mana=7;rejectAtomically(s,owner,{type:'stage_attack_card',cardInstanceId:fire});
  player(s).mana=8;expect(s.getPlayerView(owner).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===fire)).toBe(true);
  dispatch(s,owner,{type:'stage_attack_card',cardInstanceId:fire,faceDown:false});
  const cost=cardManaCost(s.state,face.instanceId)+cardManaCost(s.state,fire);
  const next=restore(s);dispatch(next,owner,{type:'confirm_staged_attack'});
  expect(player(next).mana).toBe(8-cost);
  expect(runtime(next).playCounters?.attacksDeclaredByPlayer[owner]).toBe(2);
  expect(runtime(next).attackPlayFacts?.filter(f=>f.playerId===owner)).toHaveLength(3);
  return next;
}
function burnBattle(shakespeare=false,upgraded=false,sakura=false,actorRoster?:BurnActorRoster){
  let s=table(shakespeare,sakura,false,actorRoster);
  if(upgraded){action(s);dispatch(s,owner,{type:'skip_normal_move'});unlock(s);}
  const fire=card(s,FIRE).instanceId;
  s.state.round.activePhase='battle';s.state.round.prioritySeat=1;
  rejectAtomically(s,owner,command(fire)); // not played, no ordinary red-back stage activation
  s=stageFire(s);
  expect(s.getPlayerView(owner).legalActions).not.toContainEqual(command(fire));
  s.state.round.activePhase='battle';s.state.round.prioritySeat=1;
  const forged=restore(s);runtime(forged).cardState[fire]!.active=false;
  rejectAtomically(forged,owner,command(fire));
  s=restore(s);expect(s.getPlayerView(owner).legalActions).toContainEqual(command(fire));
  dispatch(s,owner,command(fire));
  expect(token(s)?.stacks).toBe(1);expect(token(s,'p3')?.stacks).toBe(1);
  expect(token(s,owner)).toBeUndefined();expect(token(s,'p4')).toBeUndefined();
  rejectAtomically(s,owner,command(fire));
  return s;
}
const penalty=(s:Session,id=actor)=>getTotalPowerBreakdowns(s.state,{playerId:id,totalPower:0}).find(e=>e.payload.sourceId==='tokiomi.burn')?.value;
function darkBatch(s:Session,round=s.state.round.roundNumber+1,mana=8){
  action(s,actor,mana,round);
  // Place the actual production Idle Rest event using its authoritative public event writer.
  if(!s.state.eventDeck.includes(IDLE_REST))s.state.eventDeck.unshift(IDLE_REST);
  const idle=listEventRuleCandidates(s.state,runtime(s).pack,['event_deck']).find(x=>x.eventCardId===IDLE_REST)!;
  expect(idle).toBeDefined();
  moveEventRuleCandidates(s.state,runtime(s).pack,[idle.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'});
  dispatch(s,actor,{type:'skip_normal_move'});
  const cards=pair(s,actor);
  for(const c of cards)dispatch(s,actor,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:true});
  expect(events(s,BURN_BATCH)).toHaveLength(0);expect(s.getPlayerView(actor).pendingDecision).toBeUndefined();
  dispatch(s,actor,{type:'cancel_staged_attack'});
  expect(events(s,BURN_BATCH)).toHaveLength(0);
  for(const c of cards)dispatch(s,actor,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:true});
  dispatch(s,actor,{type:'confirm_staged_attack'});
  expect(events(s,BURN_BATCH)).toHaveLength(1);expect(events(s,BURN_QUOTE)).toHaveLength(1);
  return cards;
}
const pick=(s:Session,id:string)=>
  ({type:'choose_target' as const,decisionId:s.getPlayerView(actor).pendingDecision!.id,selectedIds:[id]});

it('requires actual paid appended Fire Blast, applies one public mark only to real opponents and keeps it after closing',()=>{
  let room=burnBattle();
  const fire=card(room,FIRE);expect(calculateCardPower(room.state,fire.instanceId,0).value).toBe(0);
  expect(events(room,BURN_APPLIED)).toHaveLength(2);expect(penalty(room)).toBe(-2);
  expect(projectCurrentPlayerPowers(room.state,[actor])[actor]).toBeGreaterThanOrEqual(0);
  runtime(room).cardState[fire.instanceId]!.active=false;
  room=restore(room);expect(penalty(room)).toBe(-2);
  for(const who of [owner,actor,'spectator:tokiomi'])expect(room.getPlayerView(who).players.find(p=>p.id===actor)?.tokens).toContainEqual(
    expect.objectContaining({id:'tokiomi.burn',stacks:1,labelZh:'燃烧',visibility:'public'}));
},30000);

it('actual Shakespeare Crest changes Fire Blast cost and per-card power, not printed base or ordinary attacks',()=>{
  const room=burnBattle(true,true);
  const fire=card(room,FIRE);expect(cardManaCost(room.state,fire.instanceId)).toBe(4);
  expect(runtime(room).pack.cards[FIRE]!.cardFace).toMatchObject({cost:2,basePower:0});
  expect(runtime(room).cardState[fire.instanceId]?.paidManaOnPlay).toBe(4);
  expect(calculateCardPower(room.state,fire.instanceId,0).value).toBe(2);
  expect(penalty(room)).toBe(-3);expect(restore(room).state.cards.some(c=>c.definitionId===CREST)).toBe(true);
},30000);

it.each(['remove','keep'] as const)('real paid both-dark batch creates one private rule-level opportunity (%s), survives flipping a played card and signed restore',option=>{
  let room=burnBattle();const cards=darkBatch(room);
  const d=runtime(room).pendingDecision!;expect(d.context.sourceCardId).toBe('');expect(d.tokiomiBurnRemoval?.version).toBe(1);
  expect(room.getPlayerView(actor).pendingDecision?.candidates).toEqual(['remove','keep']);
  expect(events(room,BURN_BATCH)[0]!.details).not.toHaveProperty('sourceCardId');
  for(const who of [owner,'spectator:tokiomi']){
    const projection=room.projectToClientState(who);
    expect(projection.view.pendingDecision).toBeUndefined();expect(projection.interactionWindows).toEqual([]);
    for(const c of cards)expect(JSON.stringify(projection)).not.toContain(JSON.stringify(c.instanceId));
  }
  // The accepted physical play receipt, not later visibility, governs eligibility.
  runtime(room).cardState[cards[0].instanceId]!.faceDown=false;
  room=restore(room);
  expect(room.getPlayerView(actor).pendingDecision?.candidates).toEqual(['remove','keep']);
  const command=pick(room,option);rejectAtomically(room,owner,command);
  const before=player(room,actor).mana;
  dispatch(room,actor,command);
  expect(player(room,actor).mana).toBe(before);expect(token(room)?.stacks??0).toBe(option==='remove'?0:1);
  expect(events(room,BURN_SETTLED)).toHaveLength(1);expect(events(room,BURN_REMOVED)).toHaveLength(option==='remove'?1:0);
  const done=restore(room);rejectAtomically(done,actor,command);expect(runtime(done).pendingDecision).toBeUndefined();
},30000);

it('re-quotes a real stale two-mana Crest choice without charging or consuming the committed batch',()=>{
  let room=burnBattle(true,true);darkBatch(room,2,8);
  const first=runtime(room).pendingDecision!;expect(first.candidates).toEqual(['remove','keep']);
  const mana=player(room,actor).mana;
  // Bounded stale-live-quote state with a genuine historic Shakespeare grant.
  runtime(room).cardState[card(room,CREST).instanceId]!.faceDown=true;
  room=restore(room);expect(penalty(room)).toBe(-2);
  expect(room.getPlayerView(actor).pendingDecision?.candidates).toEqual(['refresh','keep']);
  rejectAtomically(room,actor,{type:'choose_target',decisionId:first.id,selectedIds:['remove']});
  dispatch(room,actor,pick(room,'refresh'));
  const next=runtime(room).pendingDecision!;expect(next.id).not.toBe(first.id);expect(next.tokiomiBurnRemoval?.version).toBe(2);
  expect(events(room,BURN_SETTLED)).toHaveLength(0);expect(player(room,actor).mana).toBe(mana);
  room=restore(room);expect(room.getPlayerView(actor).pendingDecision?.candidates).toEqual(['remove','keep']);
  rejectAtomically(room,actor,{type:'choose_target',decisionId:first.id,selectedIds:['keep']});
  dispatch(room,actor,pick(room,'remove'));expect(player(room,actor).mana).toBe(mana);expect(token(room)).toBeUndefined();
  expect(events(room,BURN_SETTLED)).toHaveLength(1);
},30000);

it('re-quotes free to paid after real Crest becomes usable, demands new confirmation and debits exactly two',()=>{
  let room=burnBattle(true,true);
  runtime(room).cardState[card(room,CREST).instanceId]!.faceDown=true;
  darkBatch(room,2,8);const first=runtime(room).pendingDecision!;const before=player(room,actor).mana;
  runtime(room).cardState[card(room,CREST).instanceId]!.faceDown=false;
  room=restore(room);
  rejectAtomically(room,actor,{type:'choose_target',decisionId:first.id,selectedIds:['remove']});
  dispatch(room,actor,pick(room,'refresh'));expect(player(room,actor).mana).toBe(before);
  const current=pick(room,'remove');
  dispatch(room,actor,current);expect(player(room,actor).mana).toBe(before-2);expect(token(room)).toBeUndefined();
  expect(events(room,BURN_REMOVED)).toHaveLength(1);rejectAtomically(restore(room),actor,current);
},30000);

it('no free removal or orphan replay from fabricated historical facts, quote metadata, or duplicate batch receipts',()=>{
  let room=burnBattle(true,true);darkBatch(room,2,1);
  expect(room.getPlayerView(actor).pendingDecision?.candidates).toEqual(['keep']);
  rejectAtomically(room,actor,pick(room,'remove'));
  const d=runtime(room).pendingDecision!;
  expect(isCanonicalGenericPendingDecisionForRestore(room.state,d)).toBe(true);
  const batch=events(room,BURN_BATCH)[0]!,quote=events(room,BURN_QUOTE)[0]!;
  const original=quote.type;quote.type='ability_resolution_feedback';
  expect(isCanonicalGenericPendingDecisionForRestore(room.state,d)).toBe(false);quote.type=original;
  runtime(room).events.push({...batch});expect(isCanonicalGenericPendingDecisionForRestore(room.state,d)).toBe(false);runtime(room).events.pop();
  d.tokiomiBurnRemoval!.version=9;expect(isCanonicalGenericPendingDecisionForRestore(room.state,d)).toBe(false);d.tokiomiBurnRemoval!.version=1;
  room=restore(room);dispatch(room,actor,pick(room,'keep'));expect(token(room)?.stacks).toBe(1);
},30000);

it('joining two attacks without normal play never opens a removal; actual post-play AI offers choose without getting stuck',()=>{
  const room=burnBattle();action(room,actor,8,2);
  const cards=pair(room,actor);
  for(const c of cards){expect(joinAttackArea(room.state,c)).toBe(1);runtime(room).cardState[c.instanceId]={active:false,faceDown:true,playedRound:2};}
  expect(events(room,BURN_BATCH)).toHaveLength(0);expect(runtime(room).pendingDecision).toBeUndefined();
  const actual=burnBattle();darkBatch(actual);
  const match=actual.projectToClientState(actor);
  const decision=new HeuristicPolicy().decide({playerId:actor,seat:2,seed:73,config:{difficulty:'standard'},
    matchView:match,view:match.view,memory:createAiPublicMemory(match)}).command;
  expect(decision.type).toBe('choose_target');dispatch(actual,actor,decision);
  expect(runtime(actual).pendingDecision).toBeUndefined();expect(events(actual,BURN_SETTLED)).toHaveLength(1);
},30000);

it.each(['wrong-target','wrong-amount','wrong-trigger','wrong-crest-price','wrong-fire-face'] as const)(
  'rejects malformed production Burn shape (%s)',kind=>{
    const loaded=loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()});
    const issues=validateLoadedPlaytestPack(loaded,{workspaceRoot:process.cwd(),sourceAssetValidation:'metadata_only'});
    expect(issues.filter(e=>e.blocking)).toEqual([]);
    const {library}=compileLoadedPlaytestPack(loaded,issues);
    const archive=library.rules.archives.find(a=>a.id===ID)!;
    const fire=archive.cards.find(c=>c.id===FIRE)!,crest=archive.cards.find(c=>c.id===CREST)!;
    const a=fire.abilities!.find(a=>a.id===BURN)! as any;
    if(kind==='wrong-target')a.effects[0].selector='all_players';
    if(kind==='wrong-amount')a.effects[0].amount=2;
    if(kind==='wrong-trigger')a.activation.phase='action';
    if(kind==='wrong-crest-price')(crest.abilities![0] as any).effects[0].removeManaCost=4;
    if(kind==='wrong-fire-face')fire.cardFace!.attributes=['力量'];
    expect(()=>compileExecutableCardPack(library)).toThrow(/Tokiomi Burn/);
  },30000);

it('mixed regular attack faces never establish a Burn opportunity, while the genuine ordinary batch succeeds',()=>{
  const room=burnBattle();action(room,actor,8,2);dispatch(room,actor,{type:'skip_normal_move'});
  const [face,dark]=pair(room,actor);
  dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:face.instanceId,faceDown:false});
  dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:dark.instanceId,faceDown:true});
  dispatch(room,actor,{type:'confirm_staged_attack'});
  expect(events(room,BURN_BATCH)).toHaveLength(0);expect(events(room,BURN_QUOTE)).toHaveLength(0);
  expect(runtime(room).pendingDecision).toBeUndefined();expect(token(room)?.stacks).toBe(1);
},30000);

it('stacks actual independent Fire Blast uses across rounds; current Crest changes all marks without changing their count',()=>{
  let room=burnBattle(true,true);
  // Bounded second-round post-cleanup fixture. Return the original physical
  // Fire to skill, and give p1 the original ordinary deck cards in hand.
  // Both Fire plays/actual costs/activations are committed through real commands.
  action(room,owner,12,2);
  const original=card(room,FIRE);original.zone='skill';
  runtime(room).cardState[original.instanceId]={active:false,faceDown:false,playedRound:1,revealedByFaceUpPlay:true};
  const ownDeck=room.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='deck'&&runtime(room).pack.cards[c.definitionId]?.cardType==='basic_attack');
  for(const c of ownDeck.slice(0,2)){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
  room=stageFire(room);
  Object.assign(room.state.round,{activePhase:'battle',prioritySeat:1});
  dispatch(room,owner,command(original.instanceId));expect(token(room)?.stacks).toBe(2);expect(penalty(room)).toBe(-6);
  runtime(room).cardState[card(room,CREST).instanceId]!.faceDown=true;
  room=restore(room);expect(token(room)?.stacks).toBe(2);expect(penalty(room)).toBe(-4);
  expect(events(room,BURN_APPLIED).filter(e=>e.playerId===actor)).toHaveLength(2);
},30000);

it('a real corrupted Chalice quotes nominal Crest cost two but actual payment zero through common transaction',async()=>{
  let room=burnBattle(true,true,true);const {hasSakuraCorruptedChalice}=await import('../../src/ability/sakura-master');
  // Native existing round-eight trigger, not an invented mana immunity flag.
  room.state.round.activePhase='cleanup';room.state.round.roundNumber=8;
  for(const p of room.state.players)p.vp=p.id===actor?1:5;
  advanceAbilityPhase(room.state,'round_end',8);
  expect(hasSakuraCorruptedChalice(room.state,actor)).toBe(true);
  darkBatch(room,9,0);expect(room.getPlayerView(actor).pendingDecision?.candidates).toEqual(['remove','keep']);
  room=restore(room);const before=player(room,actor).mana;
  const manaBefore=runtime(room).manaSpentThisRound?.[actor]??0;
  dispatch(room,actor,pick(room,'remove'));
  expect(player(room,actor).mana).toBe(before);expect(runtime(room).manaSpentThisRound?.[actor]??0).toBe(manaBefore);
  expect(events(room,BURN_PAYMENT)).toContainEqual(expect.objectContaining({requestedDelta:-2,delta:0,before,after:before,visibility:actor}));
  expect(token(restore(room))).toBeUndefined();
},30000);

it('formal Burn grant cannot be faked merely by matching receipt fields under another event type',()=>{
  const room=burnBattle(true,true);
  const receipt=events(room,'card_created').find(e=>e.cardInstanceId===card(room,CREST).instanceId)!;
  const other=events(room,'card_created').find(e=>e.cardInstanceId===card(room,FIRE).instanceId)!;
  expect(receipt).toBeDefined();expect(other).toBeDefined();
  expect(cardManaCost(room.state,card(room,FIRE).instanceId)).toBe(4);
  receipt.type='ability_resolution_feedback';expect(cardManaCost(room.state,card(room,FIRE).instanceId)).toBe(2);expect(penalty(room)).toBe(-2);
  receipt.type='card_created';expect(cardManaCost(room.state,card(room,FIRE).instanceId)).toBe(4);
  other.type='ability_resolution_feedback';expect(cardManaCost(room.state,card(room,FIRE).instanceId)).toBe(2);
},30000);


it('keeps the original native Fire Blast usable after a genuine same-player Musashi Wind copy and signed recovery',()=>{
  let room=table(false,false,true);
  // Checkpoint after native Wind had already been earned, as in its existing
  // formal tests. The subsequent Fire play and Wind copy both use real commands.
  ((runtime(room).structuredPlayerFlagsByPlayer??={}).p1??={}).musashiWheelMask=2;
  room=stageFire(room);
  const original=card(room,FIRE),wheel=room.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId==='servant.musashi.skill.sc-musashi-six-wheels')!;
  const cost=cardManaCost(room.state,original.instanceId),power=calculateCardPower(room.state,original.instanceId,0).value;
  const priorFacts=structuredClone(runtime(room).attackPlayFacts);
  dispatch(room,owner,{type:'activate_ability',cardInstanceId:wheel.instanceId,abilityId:'sc-musashi-six-wheels.wind'});
  const d=room.getPlayerView(owner).pendingDecision!;expect(d.candidates).toContain(original.instanceId);
  dispatch(room,owner,{type:'choose_target',decisionId:d.id,selectedIds:[original.instanceId]});
  expect(runtime(room).attackPlayFacts).toEqual(priorFacts);
  const copy=room.state.cards.find(c=>c.generatedBy===wheel.instanceId&&c.definitionId===FIRE)!;
  expect(copy).toBeDefined();expect(runtime(room).cardState[copy.instanceId]?.temporaryAttack?.copiedFrom).toBe(original.instanceId);
  room=restore(room);
  expect(cardManaCost(room.state,original.instanceId)).toBe(cost);
  expect(calculateCardPower(room.state,original.instanceId,0).value).toBe(power);
  Object.assign(room.state.round,{activePhase:'battle',prioritySeat:1});
  expect(room.getPlayerView(owner).legalActions).toContainEqual(command(original.instanceId));
  // Structural negative only: a fake second non-temporary same-definition
  // instance is not a legal Wind copy and must still invalidate admission.
  const forged=restore(room),fake={...original,instanceId:'forged-non-temporary-fire'};
  forged.state.cards.push(fake);runtime(forged).cardState[fake.instanceId]={active:true,faceDown:false,playedRound:1};
  rejectAtomically(forged,owner,command(original.instanceId));
  // No new interpretation of the copied card's own Burn entitlement.
  rejectAtomically(room,owner,command(copy.instanceId));
  dispatch(room,owner,command(original.instanceId));expect(token(room)?.stacks).toBe(1);
  expect(token(restore(room))?.stacks).toBe(1);
},30000);

// Real native cards only: a bounded later-turn fixture moves existing
// opening members, never synthesizes an attack or allowance.
function setActorHand(room:Session,count:number,id=actor){
  const pool=room.state.cards.filter(c=>c.ownerPlayerId===id&&c.controllerPlayerId===id&&['hand','deck'].includes(c.zone));
  const chosen=pool.filter(c=>runtime(room).pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,count);
  expect(chosen).toHaveLength(count);
  for(const c of pool){c.zone=chosen.includes(c)?'hand':'deck';c.visibility={scope:'owner_only',ownerPlayerId:id};}
  return chosen;
}
function enableIdleRest(room:Session){
  if(!room.state.eventDeck.includes(IDLE_REST))room.state.eventDeck.unshift(IDLE_REST);
  const idle=listEventRuleCandidates(room.state,runtime(room).pack,['event_deck']).find(x=>x.eventCardId===IDLE_REST)!;
  expect(idle).toBeDefined();
  moveEventRuleCandidates(room.state,runtime(room).pack,[idle.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'});
}
function assertBurnBatchExactlyOnce(room:Session,expected:boolean){
  expect(events(room,BURN_BATCH)).toHaveLength(expected?1:0);
  expect(events(room,BURN_QUOTE)).toHaveLength(expected?1:0);
  if(!expected){expect(runtime(room).pendingDecision).toBeUndefined();expect(token(room)?.stacks).toBe(1);return;}
  const restored=restore(room),chosen=pick(restored,'remove');
  expect(restored.getPlayerView(actor).pendingDecision?.candidates).toEqual(['remove','keep']);
  dispatch(restored,actor,chosen);
  const again=restore(restored);
  expect(events(again,BURN_BATCH)).toHaveLength(1);
  expect(events(again,BURN_REMOVED)).toHaveLength(1);
  expect(events(again,BURN_SETTLED)).toHaveLength(1);
  expect(runtime(again).pendingDecision).toBeUndefined();
  rejectAtomically(again,actor,chosen);
}
it.each([[2,true],[1,false],[3,true]] as const)('Sieg native three-slot batch with %i actual dark attacks opens at most one Burn removal (%s)',(darkCount,expected)=>{
  const room=burnBattle(false,false,false,{master:'master.sieg'});
  action(room,actor,12,2);enableIdleRest(room);const cards=setActorHand(room,3);
  dispatch(room,actor,{type:'skip_normal_move'});
  for(let i=0;i<cards.length;i++)dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:cards[i]!.instanceId,faceDown:i>=cards.length-darkCount});
  expect(events(room,BURN_BATCH)).toHaveLength(0);
  dispatch(room,actor,{type:'confirm_staged_attack'});
  const played=runtime(room).attackPlayFacts?.filter(f=>f.playerId===actor&&f.round===2);
  expect(played).toHaveLength(3);expect(played?.map(f=>f.faceDown)).toEqual(Array.from({length:3},(_,i)=>i>=3-darkCount));
  assertBurnBatchExactlyOnce(room,expected);
},30000);

it('counts a legitimate appended attack in the actual paid batch without requiring all attacks to be dark',()=>{
  const room=burnBattle(false,false,false,{servant:'servant.hassanser'});
  action(room,actor,12,2);enableIdleRest(room);
  const cards=setActorHand(room,2),extra=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.hassanser.skill.sc-hassanser-2')!;
  expect(extra).toBeDefined();
  dispatch(room,actor,{type:'skip_normal_move'});
  for(const c of cards)dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:true});
  const append={type:'stage_attack_card',cardInstanceId:extra.instanceId,faceDown:false} as const;
  expect(room.getPlayerView(actor).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===extra.instanceId&&!a.faceDown)).toBe(true);
  dispatch(room,actor,append);
  dispatch(room,actor,{type:'confirm_staged_attack'});
  const played=runtime(room).attackPlayFacts?.filter(f=>f.playerId===actor&&f.round===2);
  expect(played).toHaveLength(3);expect(played?.filter(f=>f.faceDown)).toHaveLength(2);
  expect(played?.some(f=>f.instanceId===extra.instanceId&&f.faceDown===false)).toBe(true);
  assertBurnBatchExactlyOnce(room,true);
},30000);

it('a genuine King Cannon bonus combined with Sieg legally stages four dark attacks and consumes one removal',()=>{
  const room=burnBattle(false,false,false,{master:'master.sieg',servant:'servant.kinggil'});
  action(room,actor,12,2);setActorHand(room,0);dispatch(room,actor,{type:'skip_normal_move'});
  const construction=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.kinggil.skill.sc-kinggil-1')!;
  const cannon=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.kinggil.skill.sc-kinggil-3')!;
  dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:construction.instanceId});dispatch(room,actor,{type:'confirm_staged_attack'});
  advanceAbilityPhase(room.state,'round_end',2);action(room,actor,12,3);setActorHand(room,0);dispatch(room,actor,{type:'skip_normal_move'});
  dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:cannon.instanceId});dispatch(room,actor,{type:'confirm_staged_attack'});
  expect(runtime(room).roundPlayBonuses).toEqual([expect.objectContaining({beneficiaryId:actor,dueRound:4,drawn:false})]);
  advanceAbilityPhase(room.state,'round_end',3);room['startRound'](4,room.state,1);finishOpening(room);
  expect(runtime(room).roundPlayBonuses).toEqual([expect.objectContaining({beneficiaryId:actor,dueRound:4,drawn:true})]);
  expect(room.state.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='hand')).toHaveLength(5);
  action(room,actor,12,4);enableIdleRest(room);dispatch(room,actor,{type:'skip_normal_move'});
  for(let n=0;n<4;n++){
    const offer=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&
      room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
    expect(offer).toBeDefined();dispatch(room,actor,offer!);
  }
  dispatch(room,actor,{type:'confirm_staged_attack'});
  expect(runtime(room).attackPlayFacts?.filter(f=>f.playerId===actor&&f.round===4&&f.faceDown)).toHaveLength(4);
  assertBurnBatchExactlyOnce(room,true);
},30000);

it('isolates settled Burn receipts across an authentic Nursery same-round restart and cold signed replay',()=>{
  let room=table(false,false,false,{servant:'servant.nursery'});
  action(room,actor,20);const nursery=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
  dispatch(room,actor,{type:'skip_normal_move'});playPair(room,actor,nursery.instanceId);
  room=stageFire(room);
  room.state.round.activePhase='battle';room.state.round.prioritySeat=1;
  dispatch(room,owner,command(card(room,FIRE).instanceId));
  expect(token(room)?.stacks).toBe(1);
  action(room,actor,12,2);enableIdleRest(room);
  const first=setActorHand(room,2);
  dispatch(room,actor,{type:'skip_normal_move'});for(const c of first)dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:true});
  dispatch(room,actor,{type:'confirm_staged_attack'});const prior=pick(room,'keep');dispatch(room,actor,prior);
  expect(events(room,BURN_SETTLED)).toHaveLength(1);expect(token(room)?.stacks).toBe(1);
  // Native residual Nursery loses against the high-power real owner field.
  for(const p of room.state.players){if(p.id!==owner&&p.id!==actor){p.status='eliminated';delete p.locationId;}}
  room.state.round.activePhase='battle';room.state.round.prioritySeat=1;
  runtime(room).roundTotalPowerAdjustments={round:2,byPlayer:{[owner]:100}};
  (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(room.state.round).toMatchObject({roundNumber:2,activePhase:'preparation'});
  expect(events(room,'round_restarted_from_preparation')).toHaveLength(1);
  expect(events(room,BURN_SETTLED)).toHaveLength(1);
  room=restore(room);expect(token(room)?.stacks).toBe(1);
  // Past receipt generation must come from the exact native restart witness,
  // not a hand-edited boundary in even a locally signed payload.
  const originalHistory=structuredClone(runtime(room).events),originalUsage={...runtime(room).abilityUsage};
  for(const variation of ['round','source','actor','ability','duplicate','missing-round','usage','settlement'] as const){
    const forged=room,receipt=events(forged,'round_restarted_from_preparation')[0]!;
    if(variation==='round')receipt.roundNumber=1;
    if(variation==='source')receipt.sourceCardId='p2-forged-restart';
    if(variation==='actor')receipt.playerId=owner;
    if(variation==='ability')receipt.abilityId='forged-restart-ability';
    if(variation==='duplicate')runtime(forged).events.push(structuredClone(receipt));
    if(variation==='missing-round')delete receipt.roundNumber;
    if(variation==='usage')delete runtime(forged).abilityUsage[receipt.sourceCardId+':'+receipt.abilityId];
    if(variation==='settlement')runtime(forged).events.splice(runtime(forged).events.findIndex(e=>e.type===BURN_SETTLED),1);
    expect(()=>restore(forged),variation).toThrow();
    runtime(room).events=structuredClone(originalHistory);runtime(room).abilityUsage={...originalUsage};
  }
  action(room,actor,12,2);enableIdleRest(room);const second=setActorHand(room,2);
  dispatch(room,actor,{type:'skip_normal_move'});for(const c of second)dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:true});
  dispatch(room,actor,{type:'confirm_staged_attack'});expect(events(room,BURN_BATCH)).toHaveLength(2);
  rejectAtomically(room,actor,prior);
  room=restore(room);const latest=pick(room,'remove');dispatch(room,actor,latest);
  room=restore(room);expect(events(room,BURN_SETTLED)).toHaveLength(2);expect(events(room,BURN_REMOVED)).toHaveLength(1);
  expect(token(room)).toBeUndefined();rejectAtomically(room,actor,latest);
},60000);

it('an authentic linked Amakusa Nursery copy restarts without replaying settled Burn, and the new batch settles once',()=>{
 const room0=createMatchSession({...auth,seed:73,eventPoolId:'event-set.midsummer',preserveRosterOrder:true,humanPlayerIds:humans,manualAiSteps:true,
   startingMasterIds:[ID,'master.amakusa',...referenceSevenMasters.slice(2)],startingServantIds:[referenceSevenServants[0],referenceSevenServants[1],'servant.nursery',...referenceSevenServants.slice(3)]});
 finishOpening(room0);const room=stageFire(room0);
 room.state.round.activePhase='battle';room.state.round.prioritySeat=1;
 dispatch(room,owner,command(card(room,FIRE).instanceId));expect(token(room,'p3')?.stacks).toBe(1);
 action(room,actor,20,2);
 const nursery=room.state.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
 const source=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.amakusa.skill.s1a')!;
 expect(nursery).toBeDefined();expect(source).toBeDefined();nursery.visibility={scope:'public'};
 dispatch(room,actor,{type:'skip_normal_move'});
 dispatch(room,actor,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'amakusa.s1a.copy'});
 const copyChoice=room.getPlayerView(actor).pendingDecision!;
 expect(copyChoice.candidates).toContain(nursery.instanceId);
 dispatch(room,actor,{type:'choose_target',decisionId:copyChoice.id,selectedIds:[nursery.instanceId]});
 const copy=room.state.cards.find(c=>c.generatedBy===source.instanceId&&c.definitionId===nursery.definitionId)!;
 expect(copy).toBeDefined();playPair(room,actor,copy.instanceId);
 expect(runtime(room).cardState[copy.instanceId]?.active).toBe(true);
 action(room,'p3',20,2);enableIdleRest(room);
 const hand=pair(room,'p3');dispatch(room,'p3',{type:'skip_normal_move'});
 for(const c of hand)dispatch(room,'p3',{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:true});
 dispatch(room,'p3',{type:'confirm_staged_attack'});
 const pending=room.getPlayerView('p3').pendingDecision!;
 dispatch(room,'p3',{type:'choose_target',decisionId:pending.id,selectedIds:['keep']});
 expect(events(room,BURN_SETTLED)).toHaveLength(1);
 for(const pl of room.state.players){if(![owner,actor,'p3'].includes(pl.id)){pl.status='eliminated';delete pl.locationId;}}
 room.state.round.activePhase='battle';room.state.round.prioritySeat=1;
 runtime(room).roundTotalPowerAdjustments={round:2,byPlayer:{[owner]:100}};
 (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(events(room,'round_restarted_from_preparation')).toContainEqual(expect.objectContaining({playerId:actor,sourceCardId:copy.instanceId,roundNumber:2}));
 expect(room.state.round).toMatchObject({roundNumber:2,activePhase:'preparation'});
 const recovered=restore(room);expect(recovered.state.round.activePhase).toBe('preparation');
 const originalHistory=structuredClone(runtime(recovered).events);
 for(const variation of ['actor','source','round','pair-owner','pair-round','missing-use','wrong-use','duplicate-pair'] as const){
   const forged=recovered,restart=events(forged,'round_restarted_from_preparation')[0]!,
     pairReceipt=events(forged,'amakusa_public_skill_copied')[0]!,use=events(forged,'amakusa_public_skill_used')[0]!;
   if(variation==='actor')restart.playerId='p3';
   if(variation==='source')restart.sourceCardId=nursery.instanceId;
   if(variation==='round')restart.roundNumber=1;
   if(variation==='pair-owner')pairReceipt.details!.owner=owner;
   if(variation==='pair-round')pairReceipt.details!.round='1';
   if(variation==='missing-use')runtime(forged).events.splice(runtime(forged).events.indexOf(use),1);
   if(variation==='wrong-use')use.cardInstanceId=source.instanceId;
   if(variation==='duplicate-pair')runtime(forged).events.push(structuredClone(pairReceipt));
   expect(()=>restore(forged),variation).toThrow();
   runtime(recovered).events=structuredClone(originalHistory);
 }
 action(recovered,'p3',20,2);enableIdleRest(recovered);const second=setActorHand(recovered,2,'p3');
 dispatch(recovered,'p3',{type:'skip_normal_move'});
 for(const c of second)dispatch(recovered,'p3',{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:true});
 dispatch(recovered,'p3',{type:'confirm_staged_attack'});
 expect(events(recovered,BURN_BATCH)).toHaveLength(2);
 const latest=restore(recovered),d=latest.getPlayerView('p3').pendingDecision!;
 const remove={type:'choose_target' as const,decisionId:d.id,selectedIds:['remove']};
 dispatch(latest,'p3',remove);
 const final=restore(latest);
 expect(events(final,BURN_SETTLED)).toHaveLength(2);expect(events(final,BURN_REMOVED)).toHaveLength(1);
 expect(token(final,'p3')).toBeUndefined();rejectAtomically(final,'p3',remove);
},90000);
