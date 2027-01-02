import { expect, it } from 'vitest';
import { createPostOpeningSession, humans, dispatch, activate, playPair } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase, initializeActionTurns, calculateCardPower, cardManaCost } from '../../src/ability/interpreter';
import { movePlayer } from '../../src/core/movement';
import {hasHistoricalMoriartyAmplifiedSkill,MORIARTY_S2,MORIARTY_DETACH_ABILITY} from '../../src/ability/moriarty-abilities';
import { validKariyaHistory,kariyaRoundPower,kariyaRequiredAttack } from '../../src/ability/kariya-abilities';
import {createAiPublicMemory,HeuristicPolicy} from '../../src/ai';
import { restoreMatchSession } from '../../src/match-session';
function prepared(nursery=false) {
  if(nursery)return createPostOpeningSession({seed:20270102,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kariya','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.nursery','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  return createPostOpeningSession({seed:20270102,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kariya','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
}
it('Kariya begins with an authenticated right-seat nemesis, not a reselected surviving neighbor',()=>{
  const m=prepared(),s=m.state,p=s.players.find(x=>x.masterCardId==='master.kariya')!;
  const active=[...s.players].sort((a,b)=>a.seat-b.seat);
  const right=active[(active.findIndex(x=>x.id===p.id)+1)%active.length]!;
  const receipt=s.abilityRuntime!.events.filter(e=>e.type==='kariya_nemesis_assigned'&&e.playerId===p.id);
  expect(receipt).toHaveLength(1);
  expect(receipt[0]!.details?.nemesisId).toBe(right.id);
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='kariya_nemesis_assigned')).toEqual(receipt);
},20000);
it('Kariya normal movement costs one extra per traversed step, with atomic affordability',()=>{
  const m=prepared(),s=m.state,p=s.players.find(x=>x.masterCardId==='master.kariya')!,q=s.players.find(x=>x.masterCardId==='master.shinji')!;
  for(const x of s.players){x.locationId='recon';x.mana=16;}
  p.locationId='magic_workshop';q.locationId='magic_workshop';s.eventPlacements=[];s.currentSituationModifiers=[];
  advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=p.seat;
  const a=movePlayer(s,{playerId:p.id,to:'miyama_town',movementKind:'normal'});
  const b=movePlayer(s,{playerId:q.id,to:'miyama_town',movementKind:'normal'});
  expect(a.moved&&b.moved).toBe(true);
  expect(a.manaSpent).toBe(b.manaSpent+1);
  const live=s.players.find(q=>q.id===p.id)!;live.mana=a.manaSpent-1;
  const refused=movePlayer(s,{playerId:p.id,to:'miyama_town',movementKind:'normal'});
  expect(refused.moved).toBe(false);
  expect(refused.nextState.players.find(x=>x.id===p.id)?.mana).toBe(live.mana);
},20000);
it('formal elimination of the actual nemesis grants four VP and Collapse only once',()=>{
  const m=prepared(),s=m.state,p=s.players.find(x=>x.masterCardId==='master.kariya')!;
  const right=s.players.find(x=>x.masterCardId==='master.shinji')!;
  s.players.forEach((x,i)=>{x.vp=x.id===right.id?0:x.id===p.id?40:20+i;});
  s.round={roundNumber:8,activePhase:'round_end',prioritySeat:p.seat};
  const before=p.vp;
  const native=m as unknown as {finalizeStandardRoundEnd():void};native.finalizeStandardRoundEnd();
  expect(s.players.find(x=>x.id===right.id)?.status).toBe('eliminated');
  expect(s.players.find(x=>x.id===p.id)?.vp).toBe(before+4);
  expect(s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.kariya.skill.s4')?.zone).toBe('skill');
  native.finalizeStandardRoundEnd();
  expect(s.players.find(x=>x.id===p.id)?.vp).toBe(before+4);
},20000);

function eliminated(nursery=false){
 const m=prepared(nursery),s=m.state,p=s.players.find(x=>x.masterCardId==='master.kariya')!,right=s.players.find(x=>x.masterCardId==='master.shinji')!;
 s.players.forEach((x,i)=>{x.vp=x.id===right.id?0:x.id===p.id?40:nursery&&x.servantCardId==='servant.nursery'?39:20+i;});
 s.round={roundNumber:8,activePhase:'round_end',prioritySeat:p.seat};
 (m as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
 expect(s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.kariya.skill.s4')?.zone).toBe('skill');
 return {m,s,actor:p.id};
}
/** Select a reproducible native RNG stream, not a synthetic chosen-card receipt. */
function seedFor(pool:readonly string[],id:string):number{
 for(let seed=1;seed<100000;seed++){
   const shuffled=[...pool];let state=seed;
   for(let i=shuffled.length-1;i>0;i--){let x=state;x^=x<<13;x^=x>>>17;x^=x<<5;state=x>>>0;const j=Math.floor((state/0x100000000)*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j]!,shuffled[i]!];}
   if(shuffled[0]===id)return seed;
 }
 throw Error('cannot select actual pool member');
}
function sampleBasic(f:ReturnType<typeof eliminated>,round=9,id?:string){
 const {s,actor}=f;const r=s.abilityRuntime!;
 const c=s.cards.find(c=>c.ownerPlayerId===actor&&(!id||c.instanceId===id)&&r.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 // Bounded fixture puts a real original card in the hand; the sample itself is always native.
 c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};
 const pool=s.cards.filter(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&['skill','hand'].includes(c.zone)).map(c=>c.instanceId);
 r.randomState=seedFor(pool,c.instanceId);
 advanceAbilityPhase(s,'round_start',round);
 expect(s.abilityRuntime!.events.some(e=>e.type==='kariya_collapse_sampled'&&e.roundNumber===round)).toBe(false);
 advanceAbilityPhase(s,'preparation',round);
 const sample=s.abilityRuntime!.events.filter(e=>e.type==='kariya_collapse_sampled'&&e.playerId===actor&&e.roundNumber===round);
 expect(sample).toHaveLength(1);
 expect(sample[0]?.cardInstanceId).toBe(c.instanceId);
 expect(sample[0]?.fromZone).toBe('hand');
 expect(sample[0]?.delta).toBe(3);
 expect(s.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe('kariya.collapse');
 expect(JSON.stringify(s.abilityRuntime!.responseWindows)).not.toContain('kariya.collapse');
 return c.instanceId;
}
it('real Collapse samples one physical card without relocating the mixed pool and keeps +3 only across this round real phases',()=>{
 const f=eliminated(),id=sampleBasic(f);
 let card=f.s.cards.find(c=>c.instanceId===id)!;
 expect(card.zone).toBe('hand');
 expect(kariyaRoundPower(f.s,card)).toBe(3);
 expect(kariyaRequiredAttack(f.s,f.actor)).toBe(id);
 expect(validKariyaHistory(f.s)).toBe(true);
 const saved=JSON.parse(JSON.stringify(f.m.serializeSession()));
 const restored=restoreMatchSession(saved);
 expect(kariyaRoundPower(restored.state,restored.state.cards.find(c=>c.instanceId===id)!)).toBe(3);
 expect(kariyaRequiredAttack(restored.state,f.actor)).toBe(id);
 const missing=structuredClone(restored.state);
 missing.abilityRuntime!.events=missing.abilityRuntime!.events.filter(e=>e.type!=='kariya_collapse_sampled');
 expect(validKariyaHistory(missing)).toBe(false);
 const noWitness=structuredClone(restored.state);
 noWitness.abilityRuntime!.processedEvents=noWitness.abilityRuntime!.processedEvents.filter(key=>!key.startsWith('kariya-collapse-sample:'));
 expect(validKariyaHistory(noWitness)).toBe(false);
 const other=f.s.cards.find(c=>c.instanceId!==id&&c.definitionId===card.definitionId)!;
 expect(kariyaRoundPower(f.s,other)).toBe(0);
 const malformed=structuredClone(f.s);
 const row=malformed.abilityRuntime!.events.find(e=>e.type==='kariya_collapse_sampled')!;
 row.cardInstanceId=other.instanceId;
 expect(validKariyaHistory(malformed)).toBe(false);
 const duplicate=structuredClone(f.s);
 duplicate.abilityRuntime!.events.push(structuredClone(duplicate.abilityRuntime!.events.find(e=>e.type==='kariya_collapse_sampled')!));
 expect(validKariyaHistory(duplicate)).toBe(false);
 advanceAbilityPhase(f.s,'action',9);
 card=f.s.cards.find(c=>c.instanceId===id)!;
 expect(kariyaRoundPower(f.s,card)).toBe(3);
},20000);
it('real second-round sampling of the same physical card gives +3, not +6; unselected later rounds are zero',()=>{
 const f=eliminated(),id=sampleBasic(f,9);
 advanceAbilityPhase(f.s,'round_end',9);
 expect(kariyaRoundPower(f.s,f.s.cards.find(c=>c.instanceId===id)!)).toBe(0);
 sampleBasic(f,10,id);
 expect(kariyaRoundPower(f.s,f.s.cards.find(c=>c.instanceId===id)!)).toBe(3);
 advanceAbilityPhase(f.s,'round_end',10);
 expect(kariyaRoundPower(f.s,f.s.cards.find(c=>c.instanceId===id)!)).toBe(0);
 expect(validKariyaHistory(f.s)).toBe(true);
},20000);
it('native stage and submit cannot omit a sampled legal card, but can finish the complete legal batch containing it',()=>{
 const f=eliminated(),id=sampleBasic(f),p=f.s.players.find(x=>x.id===f.actor)!;
 p.mana=16;p.locationId='miyama_town';
 for(const q of f.s.players.filter(q=>q.id!==f.actor))q.locationId='recon';
 f.s.eventPlacements=[];f.s.currentSituationModifiers=[];
 advanceAbilityPhase(f.s,'action',9);initializeActionTurns(f.s);f.s.round.prioritySeat=p.seat;
 dispatch(f.m,f.actor,{type:'skip_normal_move'});
 const choices=f.m.getPlayerView(f.actor).legalActions.filter(a=>a.type==='stage_attack_card');
 const target=choices.find(a=>a.cardInstanceId===id);expect(target).toBeDefined();
 const alternatives=choices.filter(a=>a.cardInstanceId!==id);
 const first=alternatives[0],second=alternatives.find(a=>a.cardInstanceId!==first?.cardInstanceId);
 expect(first&&second).toBeTruthy();
 dispatch(f.m,f.actor,first!);
 const manaBefore=f.s.players.find(q=>q.id===f.actor)!.mana;
 expect(f.m.dispatchPlayerAction(f.actor,second!).ok).toBe(false);
 expect(f.s.players.find(q=>q.id===f.actor)!.mana).toBe(manaBefore);
 dispatch(f.m,f.actor,{type:'cancel_staged_attack'});
 dispatch(f.m,f.actor,target!);
 const supplement=f.m.getPlayerView(f.actor).legalActions.find(a=>a.type==='stage_attack_card');
 if(supplement)dispatch(f.m,f.actor,supplement);
 dispatch(f.m,f.actor,{type:'confirm_staged_attack'});
 expect(f.s.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
 expect(kariyaRoundPower(f.s,f.s.cards.find(c=>c.instanceId===id)!)).toBe(3);
},20000);

it('a sampled ordinary skill that is not legally playable below 8 mana does not deadlock ordinary hand play',()=>{
 const f=eliminated(),{s,actor}=f,r=s.abilityRuntime!;
 const selected=s.cards.find(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&c.zone==='skill'&&
 r.pack.cards[c.definitionId]?.cardType==='servant_skill'&&r.pack.cards[c.definitionId]?.playRequirements.some(req=>req.type==='skill_zone_mana_at_least'&&req.value===8))!;
 expect(selected).toBeDefined();const id=selected.instanceId;
 const pool=s.cards.filter(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&['skill','hand'].includes(c.zone)).map(c=>c.instanceId);
 r.randomState=seedFor(pool,id);
 advanceAbilityPhase(s,'round_start',9);advanceAbilityPhase(s,'preparation',9);
 expect(kariyaRequiredAttack(s,actor)).toBe(id);
 const p=s.players.find(q=>q.id===actor)!;p.locationId='miyama_town';p.mana=2;
 for(const q of s.players.filter(q=>q.id!==actor))q.locationId='recon';
 s.eventPlacements=[];s.currentSituationModifiers=[];
 const hand=s.cards.filter(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&r.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 for(const c of hand){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};}
 advanceAbilityPhase(s,'action',9);initializeActionTurns(s);s.round.prioritySeat=p.seat;
 dispatch(f.m,actor,{type:'skip_normal_move'});
 const choices=f.m.getPlayerView(actor).legalActions.filter(a=>a.type==='stage_attack_card');
 expect(choices.some(a=>a.cardInstanceId===id)).toBe(false);
 const first=choices.find(a=>hand.some(c=>c.instanceId===a.cardInstanceId));expect(first).toBeDefined();
 dispatch(f.m,actor,first!);
 const other=f.m.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card');
 if(other)dispatch(f.m,actor,other);
 dispatch(f.m,actor,{type:'confirm_staged_attack'});
 expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
},20000);

it('nemesis cannot voluntarily leave the shared real battlefield on own turn; a third-party effect remains eligible',()=>{
 const m=prepared(),s=m.state,p=s.players.find(x=>x.masterCardId==='master.kariya')!,enemy=s.players.find(x=>x.masterCardId==='master.shinji')!;
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=enemy.seat;
 s.players.find(x=>x.id===p.id)!.locationId='miyama_town';s.players.find(x=>x.id===enemy.id)!.locationId='miyama_town';
 s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const q of s.players.filter(q=>q.id!==p.id&&q.id!==enemy.id))q.locationId='recon';
 const blocked=movePlayer(s,{playerId:enemy.id,to:'shinto',movementKind:'normal'});
 expect(blocked.reason).toBe('movement_locked');
 const forced=movePlayer(s,{playerId:enemy.id,to:'shinto',movementKind:'effect'});
 expect(forced.moved).toBe(true);
},20000);
function startAction(m:ReturnType<typeof prepared>,actor:string){
 const s=m.state;
 for(const p of s.players){p.mana=16;p.locationId=p.id===actor?'miyama_town':'recon';}
 s.currentSituationModifiers=[];s.eventPlacements=[];
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 dispatch(m,actor,{type:'skip_normal_move'});
}
function realAscension(m:ReturnType<typeof prepared>,actor:string){
 const s=m.state,provider=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(m,actor,provider.instanceId,'sc-shakespeare-2.role-reversal');
 const asc=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.kariya.skill.ascension')!;
 expect(asc.generatedBy).toBe(provider.instanceId);return asc.instanceId;
}
it('real ascension adds basic fee/power; paid Reactor join consumes four, not a formal play or top printed fee',()=>{
 const f=eliminated();sampleBasic(f);
 startAction(f.m,f.actor);
 const s=f.s,top=s.cards.find(c=>c.ownerPlayerId===f.actor&&c.controllerPlayerId===f.actor&&c.zone==='deck')!;
 expect(s.abilityRuntime!.pack.cards[top.definitionId]?.cardType).toBe('basic_attack');
 const cost=cardManaCost(s,top.instanceId),power=calculateCardPower(s,top.instanceId,0).value;
 const asc=realAscension(f.m,f.actor);
 expect(cardManaCost(s,top.instanceId)).toBe(cost+3);
 expect(calculateCardPower(s,top.instanceId,0).value).toBe(power+4);
 const before=s.players.find(p=>p.id===f.actor)!.mana,facts=s.abilityRuntime!.attackPlayFacts?.length??0;
 expect(f.m.getPlayerView(f.actor).legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===asc&&a.abilityId==='kariya.reactor-join')).toBe(true);
 activate(f.m,f.actor,asc,'kariya.reactor-join');
 expect(s.players.find(p=>p.id===f.actor)!.mana).toBe(before-4);
 expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.attackPlayFacts?.length??0).toBe(facts);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='kariya_reactor_attack_joined'&&e.cardInstanceId===top.instanceId)).toHaveLength(1);
},20000);
it('Reactor combat move uses real ascension and actual surviving nemesis battlefield',()=>{
 const m=prepared(),s=m.state,actor=s.players.find(p=>p.masterCardId==='master.kariya')!.id;
 startAction(m,actor);const asc=realAscension(m,actor);
 const p=s.players.find(p=>p.id===actor)!,enemy=s.players.find(p=>p.masterCardId==='master.shinji')!;
 p.locationId='magic_workshop';enemy.locationId='shinto';s.round.activePhase='battle';s.round.prioritySeat=p.seat;
 activate(m,actor,asc,'kariya.reactor-move');
 expect(s.players.find(p=>p.id===actor)?.locationId).toBe('shinto');
},20000);
it('real battle win against the authenticated nemesis yields exactly one +3 VP receipt',()=>{
 const m=prepared(),s=m.state,actor=s.players.find(p=>p.masterCardId==='master.kariya')!.id;
 startAction(m,actor);
 const p=s.players.find(p=>p.id===actor)!,enemy=s.players.find(p=>p.masterCardId==='master.shinji')!;
 const played=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>0)!;
 expect(played).toBeDefined();playPair(m,actor,played.instanceId);
 s.players.find(q=>q.id===enemy.id)!.locationId='miyama_town';s.players.find(q=>q.id===p.id)!.locationId='miyama_town';s.round.activePhase='battle';s.round.prioritySeat=7;
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(m.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toContain(actor);
 const proof=Object.values(s.abilityRuntime!.trustedBattleResultSnapshots??{}).find(b=>b.battlefieldId==='miyama_town');
 expect(proof?.battleParticipantIds).toContain(enemy.id);expect(proof?.loserIds).toContain(enemy.id);
 const rows=s.abilityRuntime!.events.filter(e=>e.type==='kariya_nemesis_win_reward'&&e.playerId===actor);
 expect(rows).toHaveLength(1);expect(rows[0]?.delta).toBe(3);
},20000);

it('real workshop deployment credits printed slot reward plus two, not an ordinary movement reward',()=>{
 const m=prepared(),s=m.state,actor=s.players.find(p=>p.masterCardId==='master.kariya')!.id;
 advanceAbilityPhase(s,'advance',s.round.roundNumber);const p=s.players.find(p=>p.id===actor)!;
 p.mana=0;s.round.prioritySeat=p.seat;
 for(const q of s.players)q.locationId=undefined;
 s.currentSituationModifiers=[];s.eventPlacements=[];
 const deploy=m.getPlayerView(actor).legalActions.find(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop');
 expect(deploy).toBeDefined();
 dispatch(m,actor,deploy!);
 const reward=(m as unknown as {logs:Array<{type:string;payload?:Record<string,unknown>}>}).logs.filter(e=>e.type==='workshop_deployment_mana_awarded'&&e.payload?.playerId===actor).slice(-1)[0]!;
 expect(reward.payload?.kariyaExtraManaReward).toBe(2);
 expect(reward.payload?.appliedManaReward).toBe(Number(reward.payload?.printedManaReward)+2);
},20000);

it('Kariya has the exact two-stone rating from the final rules table',async()=>{
 const {getMasterSaintQuartz}=await import('../../src/core/saint-quartz');
 expect(getMasterSaintQuartz('master.kariya')).toBe(2);
},20000);

it('a real Nursery battle-loss restart discards the old attempt power and makes a single new mandatory preparation sample',()=>{
 const f=eliminated(true),id=sampleBasic(f),s=f.s,actor=f.actor;
 startAction(f.m,actor);
 const nursery=s.players.find(q=>q.servantCardId==='servant.nursery')!;
 expect(nursery.status).toBe('active');
 s.players.find(q=>q.id===nursery.id)!.locationId='miyama_town';s.players.find(q=>q.id===nursery.id)!.mana=20;
 s.round.prioritySeat=nursery.seat;dispatch(f.m,nursery.id,{type:'skip_normal_move'});
 const source=s.cards.find(c=>c.ownerPlayerId===nursery.id&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
 playPair(f.m,nursery.id,source.instanceId);
 s.round.prioritySeat=s.players.find(q=>q.id===actor)!.seat;
 playPair(f.m,actor,id);
 s.players.find(q=>q.id===actor)!.locationId='miyama_town';s.players.find(q=>q.id===nursery.id)!.locationId='miyama_town';
 s.round.activePhase='battle';s.round.prioritySeat=7;
 (f.m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(s.round).toMatchObject({roundNumber:9,activePhase:'preparation'});
 expect(s.abilityRuntime!.events.filter(e=>e.type==='round_restarted_from_preparation')).toHaveLength(1);
 const rows=s.abilityRuntime!.events.filter(e=>e.type==='kariya_collapse_sampled'&&e.playerId===actor&&e.roundNumber===9);
 expect(rows.map(e=>e.details?.attempt)).toEqual(['0','1']);
 const first=s.cards.find(c=>c.instanceId===id)!,second=s.cards.find(c=>c.instanceId===rows[1]?.cardInstanceId)!;
 expect(kariyaRoundPower(s,first)).toBe(first.instanceId===second.instanceId?rows[1]!.delta:0);
 expect(kariyaRoundPower(s,second)).toBe(rows[1]!.delta);
 expect(validKariyaHistory(s)).toBe(true);
},20000);

it('production AI uses the actual owner view to complete a mandatory legal Collapse attack batch',()=>{
 const f=eliminated(),id=sampleBasic(f),s=f.s;
 startAction(f.m,f.actor);const policy=new HeuristicPolicy();
 let confirmed=false;
 for(let i=0;i<20&&!confirmed;i++){
   const matchView=f.m.getClientProjection(f.actor),view=matchView.view;
   const decision=policy.decide({view,matchView,seed:20270102,seat:view.players.find(p=>p.id===f.actor)!.seat,playerId:f.actor,config:{difficulty:'standard'},memory:createAiPublicMemory(matchView)});
   const command=decision.command;
   expect(command.type).not.toBe('pass_turn');
   const result=f.m.dispatchPlayerAction(f.actor,command);
   expect(result.ok,JSON.stringify({command,rejection:result.rejection})).toBe(true);
   if(command.type==='confirm_staged_attack')confirmed=true;
 }
 expect(confirmed).toBe(true);
 expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
},20000);

it('actual Corrosion inheritance of a previously publicly sampled physical servant skill preserves the valid historical record',()=>{
 const m=createPostOpeningSession({seed:20270102,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
   startingMasterIds:['master.kariya','master.shinji','master.sakura','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.sasaki','servant.drake','servant.shakespeare','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=m.state,actor=s.players.find(p=>p.masterCardId==='master.kariya')!.id,sakura=s.players.find(p=>p.masterCardId==='master.sakura')!.id;
 s.round.roundNumber=4;s.round.activePhase='action';s.round.prioritySeat=s.players.find(p=>p.id===sakura)!.seat;
 for(const p of s.players){p.mana=16;p.locationId=p.id===sakura?'miyama_town':'magic_workshop';}
 s.modeState={...s.modeState,actionTurns:{version:1,round:4,byPlayer:{[sakura]:{movement:'skipped',regularPlay:'pending'}}}};
 const provider=s.cards.find(c=>c.ownerPlayerId===sakura&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(m,sakura,provider.instanceId,'sc-shakespeare-2.role-reversal');
 expect(s.cards.some(c=>c.ownerPlayerId===sakura&&c.definitionId==='master.sakura.skill.ascension')).toBe(true);
 for(const [i,p] of s.players.entries()){p.vp=p.id===actor?40:p.id===sakura?39:p.masterCardId==='master.shinji'?0:20+i;delete p.locationId;}
 s.round={roundNumber:8,activePhase:'cleanup',prioritySeat:1};
 delete s.modeState?.actionTurns;advanceAbilityPhase(s,'round_end',8);
 (m as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
 for(let i=0;i<10&&s.abilityRuntime!.responseWindows.length;i++){
   const w=s.abilityRuntime!.responseWindows[0]!;
   dispatch(m,w.controllerId,{type:'decline_this_window',windowId:w.id});
 }
 expect(s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.kariya.skill.s4')?.zone).toBe('skill');
 const target=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='skill'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='servant_skill')!;
 const targetId=target.instanceId;
 const pool=s.cards.filter(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&['skill','hand'].includes(c.zone)).map(c=>c.instanceId);
 s.abilityRuntime!.randomState=seedFor(pool,targetId);
 advanceAbilityPhase(s,'round_start',9);advanceAbilityPhase(s,'preparation',9);
 expect(kariyaRequiredAttack(s,actor)).toBe(targetId);
 expect(validKariyaHistory(s)).toBe(true);
 for(const p of s.players){p.vp=p.id===actor?0:p.id===sakura?50:30;delete p.locationId;}
 s.round.activePhase='cleanup';advanceAbilityPhase(s,'round_end',9);
 (m as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
 expect(s.players.find(p=>p.id===actor)?.status).toBe('eliminated');
 const w=s.abilityRuntime!.responseWindows.find(w=>w.event.playerId===actor&&w.choices.some(c=>c.abilityId==='master.sakura.skill.ascension.inherit'))!;
 expect(w).toBeDefined();const choice=w.choices.find(c=>c.abilityId==='master.sakura.skill.ascension.inherit')!;
 dispatch(m,sakura,{type:'resolve_response',windowId:w.id,cardInstanceId:choice.cardInstanceId,abilityId:choice.abilityId});
 const d=s.abilityRuntime!.pendingDecision!;
 const eligible=s.cards.filter(c=>c.ownerPlayerId===actor&&c.zone!=='removed_from_game'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='servant_skill');
 const index=eligible.findIndex(c=>c.instanceId===targetId);expect(index).toBeGreaterThanOrEqual(0);
 dispatch(m,sakura,{type:'choose_target',decisionId:d.id,selectedIds:[d.candidates[index]!]});
 expect(s.cards.find(c=>c.instanceId===targetId)?.ownerPlayerId).toBe(sakura);
 expect(validKariyaHistory(s)).toBe(true);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 expect(restored.state.cards.find(c=>c.instanceId===targetId)?.ownerPlayerId).toBe(sakura);
 expect(kariyaRoundPower(restored.state,restored.state.cards.find(c=>c.instanceId===targetId)!)).toBe(0);
 const forged=structuredClone(restored.state);
 const transfer=forged.abilityRuntime!.events.find(e=>e.type==='sakura_corrosion_card_inherited'&&e.cardInstanceId===targetId)!;
 transfer.details!.previousOwner=sakura;
 expect(validKariyaHistory(forged)).toBe(false);
},20000);
it('owner, opponent and spectator see the exact public Nemesis relation and only the sampled public face',()=>{
 const f=eliminated(),id=sampleBasic(f),s=f.s,actor=f.actor,enemy=s.players.find(p=>p.masterCardId==='master.shinji')!.id;
 const unknown=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='deck'&&c.instanceId!==id&&c.visibility.scope!=='public'&&
   !(s.abilityRuntime!.cardExposureLedger??[]).some(e=>e.instanceId===c.instanceId&&e.scope==='public'));
 for(const viewer of [actor,'p3','spectator:kariya']){
   const view=f.m.getPlayerView(viewer);
   const relation=view.players.find(p=>p.id===enemy)?.tokens?.find(t=>t.id==='kariya.nemesis');
   expect(relation?.relatedPlayerIds).toContain(actor);
   expect(view.exposedIntelByPlayer?.[actor]?.some(c=>c.instanceId===id&&c.scope==='public')).toBe(true);
   if(viewer!==actor&&unknown)expect(JSON.stringify(view)).not.toContain(unknown.instanceId);
 }
},20000);
it('Collapse recognizes a real ability-only red skill granted attack status by Moriarty before its sample, including signed restore',()=>{
 const m=createPostOpeningSession({seed:202718,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
   startingMasterIds:['master.kariya','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.arash','servant.drake','servant.moriarty','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=m.state,r=s.abilityRuntime!,actor='p1',moriarty='p3';
 advanceAbilityPhase(s,'preparation',2);s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}
 const id=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.arash.skill.sc-arash-1')!.instanceId;
 const ability=r.pack.cards['servant.arash.skill.sc-arash-1']!.abilities.find(a=>a.kind==='phase_action')!;
 expect(ability).toBeDefined();
 dispatch(m,actor,{type:'activate_ability',cardInstanceId:id,abilityId:ability.id});
 const base=s.abilityRuntime!.pendingDecision!;expect(base?.target.id).toBe('moriarty-amplify-card');
 dispatch(m,moriarty,{type:'choose_target',decisionId:base.id,selectedIds:[base.candidates[0]!]});
 const skill=s.abilityRuntime!.pendingDecision!;expect(skill?.target.id).toBe('moriarty-amplify-skill');expect(skill.candidates).toContain(id);
 dispatch(m,moriarty,{type:'choose_target',decisionId:skill.id,selectedIds:[id]});
 expect(s.cards.some(c=>c.ownerPlayerId===moriarty&&c.zone==='attached')).toBe(true);
 s.players.forEach((x,i)=>{x.vp=x.id==='p2'?0:x.id===actor?40:x.id===moriarty?39:20+i;});
 s.round={roundNumber:8,activePhase:'round_end',prioritySeat:1};
 (m as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
 const pool=s.cards.filter(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&['skill','hand'].includes(c.zone)).map(c=>c.instanceId);
 s.abilityRuntime!.randomState=seedFor(pool,id);
 advanceAbilityPhase(s,'round_start',9);advanceAbilityPhase(s,'preparation',9);
 const sample=s.abilityRuntime!.events.find(e=>e.type==='kariya_collapse_sampled'&&e.cardInstanceId===id);
 expect(sample?.delta).toBe(3);
 expect(validKariyaHistory(s)).toBe(true);
 expect(restoreMatchSession(m.serializeSession()).state.round.roundNumber).toBe(9);
 const hist=s.abilityRuntime!,at=hist.events.indexOf(sample!);
 const attachAt=hist.events.findIndex(e=>e.type==='moriarty_amplify_authority'&&e.details?.stage==='attached'&&e.details.targetId===id);
 expect(attachAt).toBeGreaterThan(0);
 expect(hasHistoricalMoriartyAmplifiedSkill(s,id,actor,attachAt-1)).toBe(false);
 expect(hasHistoricalMoriartyAmplifiedSkill(s,id,actor,at)).toBe(true);
 const corrupted=structuredClone(s);
 corrupted.abilityRuntime!.processedEvents=corrupted.abilityRuntime!.processedEvents.filter(k=>!k.startsWith('moriarty-amplify-proof:'));
 expect(validKariyaHistory(corrupted)).toBe(false);
 const s2=s.cards.find(c=>c.ownerPlayerId===moriarty&&c.definitionId===MORIARTY_S2)!.instanceId;
 advanceAbilityPhase(s,'action',9);s.round.startingSeat=3;s.round.prioritySeat=3;initializeActionTurns(s);
 const step=m.getPlayerView(moriarty).legalActions.find(a=>a.type==='skip_normal_move'||a.type==='normal_move');
 expect(step,JSON.stringify({round:s.round,player:s.players.find(p=>p.id===moriarty),legal:m.getPlayerView(moriarty).legalActions})).toBeDefined();
 dispatch(m,moriarty,step!);playPair(m,moriarty,s2);
 advanceAbilityPhase(s,'battle',9);s.round.prioritySeat=3;
 dispatch(m,moriarty,{type:'activate_ability',cardInstanceId:s2,abilityId:MORIARTY_DETACH_ABILITY});
 const detach=s.abilityRuntime!.pendingDecision!;expect(detach.target.id).toBe('moriarty-detach-amplify');
 dispatch(m,moriarty,{type:'choose_target',decisionId:detach.id,selectedIds:[detach.candidates[0]!]});
 expect(hasHistoricalMoriartyAmplifiedSkill(s,id,actor,at)).toBe(true);
 expect(hasHistoricalMoriartyAmplifiedSkill(s,id,actor,s.abilityRuntime!.events.length-1)).toBe(false);
 expect(validKariyaHistory(s)).toBe(true);
 advanceAbilityPhase(s,'round_end',9);
 s.abilityRuntime!.randomState=seedFor(s.cards.filter(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&['skill','hand'].includes(c.zone)).map(c=>c.instanceId),id);
 advanceAbilityPhase(s,'round_start',10);advanceAbilityPhase(s,'preparation',10);
 expect(s.abilityRuntime!.events.find(e=>e.type==='kariya_collapse_sampled'&&e.cardInstanceId===id&&e.roundNumber===10)?.delta).toBe(0);
 expect(validKariyaHistory(s)).toBe(true);
},20000);
