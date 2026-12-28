import { readFileSync } from 'node:fs';
import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { boundCardInfo,advanceAbilityPhase,settleRyougiVoidAtBattlePower } from '../../src/ability/interpreter';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { effectDefeatedPlayerIds, settledDefeatWitness, validEffectDefeatState } from '../../src/ability/effect-defeat';
import { VOID_DEFEAT, VOID_DEFEAT_COMMITTED } from '../../src/ability/ryougi-void-visibility';
import { loadAuthoringJson } from '../../src/ability/loader';
import { HeuristicPolicy,createAiPublicMemory } from '../../src/ai';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { listEventRuleCandidates,moveEventRuleCandidates } from '../../src/ability/event-rule';
import { finishOpening,humans,referenceSevenServants,type Session,player,dispatch,activate,choose,card,playPair } from '../acceptance/seven-roster-test-helpers';

const MASTER='master.shiki-ryougi',VOID=MASTER+'.skill.s1b',GRASP=MASTER+'.skill.s3';
const auth={persistenceSecret:'ryougi-void-contract',persistenceScope:'ryougi-void-contract'};
function start(protection=false,ascension=false) {
  const room=createMatchSession({...auth,seed:73,eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:[MASTER,'master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:ascension||protection?[ascension?'servant.shakespeare':referenceSevenServants[0],protection?'servant.bedivere':referenceSevenServants[1],...referenceSevenServants.slice(2)]:referenceSevenServants});
  finishOpening(room);
  const s=room.state,source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===VOID&&c.zone==='skill')!;
  expect(source).toBeDefined();expect(source.instanceId).toBe('p1-'+VOID);expect(source.generatedBy).toBeUndefined();
  const placements=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_battlefield']);
  if(placements.length)moveEventRuleCandidates(s,s.abilityRuntime!.pack,placements.map(c=>c.token),'event_discard');
  s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  advanceAbilityPhase(s,'advance',2);
  for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':p.id==='p3'?'shinto':'magic_workshop';p.mana=12;}
  if(protection){
    s.round.prioritySeat=2;
    const oath=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.bedivere.skill.sc-bedivere-2')!;
    activate(room,'p2',oath.instanceId,'sc-bedivere-2.guardian-oath');
    choose(room,'p2',[room.getPlayerView('p2').pendingDecision!.candidates[0]!]);
  }
  advanceAbilityPhase(room.state,'action');
  room.state.round.prioritySeat=1;room.state.round.startingSeat=1;
  return {room,sourceId:source.instanceId};
}
function bottoms(room:Session) {
  return room.state.players.flatMap(p=>{
    const cards=room.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='deck');
    return cards.length?[cards[cards.length-1]!]:[];
  });
}
const viewed=(room:Session,viewer:string)=>room.projectToClientState(viewer).view.cards.filter(c=>c.zone==='deck');
const expected=(room:Session,except:string[]=[])=>bottoms(room).filter(c=>!except.includes(c.ownerPlayerId)).map(c=>({instanceId:c.instanceId,definitionId:c.definitionId,ownerPlayerId:c.ownerPlayerId,controllerPlayerId:c.controllerPlayerId,zone:'deck',publiclyVisible:false}));
const sort=<T extends {instanceId:string}>(rows:T[])=>[...rows].sort((a,b)=>a.instanceId.localeCompare(b.instanceId));
function assertView(room:Session,except:string[]=[]){
  expect(sort(viewed(room,'p1'))).toEqual(sort(expected(room,except)));
  expect(room.getPlayerView('p1').privateDeckBottoms).toEqual(expected(room,except).map(c=>({playerId:c.ownerPlayerId,cardInstanceId:c.instanceId})));
  expect(room.projectToClientState('p1').view.privateDeckBottoms).toEqual(room.getPlayerView('p1').privateDeckBottoms);
  for(const audience of ['p2','p3','spectator:void'])expect(room.projectToClientState(audience).view.privateDeckBottoms).toBeUndefined();
  for(const audience of ['p2','p3','spectator:void'])expect(viewed(room,audience)).toEqual([]);
}
it('Void: actual native source privately sees only the current physical bottom of each real deck; no read records or mutation',()=>{
  const {room}=start();expect(bottoms(room)).toHaveLength(7);
  const before=structuredClone(room.state);
  assertView(room);
  for(const c of bottoms(room)){
    expect(boundCardInfo(room.state,'p1',c.instanceId).redacted).not.toBe(true);
    expect(boundCardInfo(room.state,'p2',c.instanceId).redacted).toBe(true);
    expect(boundCardInfo(room.state,'spectator:void',c.instanceId).redacted).toBe(true);
  }
  expect(room.state.cards).toEqual(before.cards);
  expect(room.state.abilityRuntime!.events).toEqual(before.abilityRuntime!.events);
  expect(room.state.abilityRuntime!.cardExposureLedger).toEqual(before.abilityRuntime!.cardExposureLedger);
  expect(room.state.log).toEqual(before.log);
  expect(room.state.abilityRuntime!.randomState).toBe(before.abilityRuntime!.randomState);
  expect(room.state.abilityRuntime!.sequence).toBe(before.abilityRuntime!.sequence);
  expect(room.state.abilityRuntime!.processedEvents).toEqual(before.abilityRuntime!.processedEvents);
});
it('Void: actual Grasp card return reshuffles the owner deck; signed restore reads only its new bottom, not the old one',()=>{
  let {room}=start();const old=bottoms(room).find(c=>c.ownerPlayerId==='p2')!.instanceId;
  dispatch(room,'p1',{type:'skip_normal_move'});
  for(let i=0;i<2;i++){
    const a=room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&!!a.faceDown===(i===0)&&card(room,a.cardInstanceId).zone==='hand'&&room.state.abilityRuntime!.pack.cards[card(room,a.cardInstanceId).definitionId]?.cardFace.cost===0);
    expect(a).toBeDefined();dispatch(room,'p1',a!);
  }
  const source=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===GRASP)!;
  dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:source.instanceId});
  dispatch(room,'p1',{type:'confirm_staged_attack'});
  activate(room,'p1',source.instanceId,'same-battlefield-private-hand-return');
  choose(room,'p1',['p2']);
  const choice=room.getPlayerView('p1').pendingDecision!.candidates[0]!;
  choose(room,'p1',[choice]);
  room=restoreMatchSession(room.serializeSession(),auth);
  const current=bottoms(room).find(c=>c.ownerPlayerId==='p2')!.instanceId;
  expect(current).not.toBe(old);assertView(room);
  expect(viewed(room,'p1').map(c=>c.instanceId)).not.toContain(old);
});
it('Void: an empty deck contributes no card; closed or replaced source revokes the right immediately, even after signed restore',()=>{
  let {room,sourceId}=start();
  // Bounded physical-zone fixture, leaving every original instance present.
  for(const c of room.state.cards.filter(c=>c.ownerPlayerId==='p3'&&c.zone==='deck'))c.zone='discard';
  expect(bottoms(room)).toHaveLength(6);assertView(room);
  room=restoreMatchSession(room.serializeSession(),auth);assertView(room);
  const source=card(room,sourceId);
  source.zone='removed_from_game';
  expect(viewed(room,'p1')).toEqual([]);
  for(const c of bottoms(room))expect(boundCardInfo(room.state,'p1',c.instanceId).redacted).toBe(true);
});
it('Void: an actually activated Bedivere Guardian Oath protects that player’s deck alone',()=>{
  const {room}=start(true);
  expect(bottoms(room)).toHaveLength(7);
  assertView(room,['p2']);
  const hidden=bottoms(room).find(c=>c.ownerPlayerId==='p2')!;
  expect(boundCardInfo(room.state,'p1',hidden.instanceId).redacted).toBe(true);
});
it('Void: wrong native identity, wrong controller, generated source and global prevention never grant a view',()=>{
  const {room,sourceId}=start();
  const source=card(room,sourceId),r=room.state.abilityRuntime!;
  source.instanceId='fake-void';
  expect(viewed(room,'p1')).toEqual([]);source.instanceId=sourceId;
  source.controllerPlayerId='p2';
  expect(viewed(room,'p1')).toEqual([]);expect(viewed(room,'p2')).toEqual([]);source.controllerPlayerId='p1';
  source.generatedBy='fake';
  expect(viewed(room,'p1')).toEqual([]);delete source.generatedBy;
  const prior=r.cardState[sourceId];r.cardState[sourceId]={...prior,faceDown:true,active:false};
  expect(viewed(room,'p1')).toEqual([]);if(prior)r.cardState[sourceId]=prior;else delete r.cardState[sourceId];
  r.preventEffects=true;expect(viewed(room,'p1')).toEqual([]);
  r.preventEffects=false;assertView(room);
});

it('Void: exact authoring prevents foreign or broader permissions and preserves original source identity',()=>{
  const raw=JSON.parse(readFileSync('data/authoring/masters/master.shiki-ryougi.playtest.json','utf8'));
  const get=(input:typeof raw)=>input.cards.find((c:{id:string})=>c.id===VOID);
  expect(loadAuthoringJson(raw).report).toEqual([]);
  expect(library.rules.cards[VOID]).toMatchObject({id:VOID,ownerId:MASTER,cardType:'master_skill',playKind:'ability_only',initialZone:'skill'});
  expect(library.rules.characters[MASTER].cardIds).toContain(VOID);
  for(const change of [
    (a:typeof raw)=>{get(a).owner.id='master.kayneth';},
    (a:typeof raw)=>{get(a).playTiming={mode:'attack',phase:'action'};},
    (a:typeof raw)=>{get(a).abilities[0].ruleModifiers[0].scope.mode='all_viewers';},
    (a:typeof raw)=>{get(a).abilities[0].effects=[{type:'adjust_mana',amount:1}];},
    (a:typeof raw)=>{get(a).id=MASTER+'.skill.fake-void';},
  ]){
    const malformed=structuredClone(raw);change(malformed);
    expect(loadAuthoringJson(malformed).report.some(i=>/Void requires|Unsupported private deck-bottom|Unmapped rule or operation/.test(i.reason))).toBe(true);
    const input={...library,rules:{schemaVersion:'fd-card-rule-content-v1',archives:[malformed]}} as unknown as Parameters<typeof compileExecutableCardPack>[0];
    expect(()=>compileExecutableCardPack(input)).toThrow(/Void requires|Unsupported private deck-bottom|Unmapped rule or operation|Master rule-shaped archive|owner/);
  }
});

it('Void: native battle settlement applies defeat to every empty-deck participant, including the owner, but not remote players',()=>{
  const {room,sourceId}=start();
  const s=room.state;
  player(room,'p4').locationId='miyama_town';
  for(const c of s.cards) if(c.zone==='deck'&&['p1','p2','p3'].includes(c.ownerPlayerId))c.zone='discard';
  advanceAbilityPhase(s,'battle');
  const {nextState}=resolveBattlefield(s,{battlefieldId:'miyama_town'});
  const facts=(nextState.abilityRuntime!.effectDefeats??[]).filter(f=>f.sourceCardId===sourceId);
  expect(facts).toHaveLength(1);
  expect(facts[0]).toMatchObject({controllerId:'p1',battlefieldId:'miyama_town'});
  expect(facts[0]!.targetPlayerIds.slice().sort()).toEqual(['p1','p2']);
  expect(nextState.battleResults.at(-1)?.winnerPlayerIds).toEqual(['p4']);
  expect(validEffectDefeatState(nextState)).toBe(true);
  const forged=structuredClone(nextState);
  const bad=forged.abilityRuntime!.effectDefeats!.find(f=>f.sourceCardId===sourceId)!;
  bad.targetPlayerIds.push('p3');
  forged.abilityRuntime!.processedEvents.push(settledDefeatWitness(bad));
  expect(validEffectDefeatState(forged)).toBe(false);
  const again=resolveBattlefield(nextState,{battlefieldId:'miyama_town'}).nextState;
  expect(again.abilityRuntime!.effectDefeats).toEqual(nextState.abilityRuntime!.effectDefeats);
});


it('Garden of Sinners: the static innate authoring envelope rejects foreign skill types and extra/attack timing fields',()=>{
  const raw=JSON.parse(readFileSync('data/authoring/masters/master.shiki-ryougi.playtest.json','utf8'));
  const get=(input:typeof raw)=>input.cards.find((c:{id:string})=>c.id===MASTER+'.skill.ascension');
  expect(loadAuthoringJson(raw).report).toEqual([]);
  for(const change of [
    (a:typeof raw)=>{get(a).cardType='servant_skill';},
    (a:typeof raw)=>{get(a).cardType='basic_attack';},
    (a:typeof raw)=>{get(a).playTiming={mode:'attack',phase:'action',window:'controller_play_card_window'};},
    (a:typeof raw)=>{get(a).playTiming={mode:'ability_only',phase:'action'};},
  ]){
    const malformed=structuredClone(raw);change(malformed);
    expect(loadAuthoringJson(malformed).report.some(i=>i.reason==='Invalid exact Ryougi ascension card envelope')).toBe(true);
  }
});

it('Garden of Sinners: real Shakespeare unlock grants each active agility attack +2 and its own battle discard, through signed restore',()=>{
  let {room}=start(false,true);
  const source=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(source).toBeDefined();
  dispatch(room,'p1',{type:'skip_normal_move'});
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  const ascension=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===MASTER+'.skill.ascension')!;
  expect(ascension).toMatchObject({generatedBy:source.instanceId,zone:'skill'});
  const pair=room.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardq1').map(c=>c.instanceId);
  expect(pair).toHaveLength(2);
  // Bounded hand setup, only real opening physical members; actual attacks are paid and committed by the ordinary dispatcher.
  for(const id of pair)card(room,id).zone='hand';
  for(const id of pair)dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:false});
  dispatch(room,'p1',{type:'confirm_staged_attack'});
  advanceAbilityPhase(room.state,'battle'); room.state.round.prioritySeat=1;
  const power=()=>pair.map(id=>room.getPlayerView('p1').cards.find(c=>c.instanceId===id)!.currentPower!);
  const boosted=power(),previous=room.state.abilityRuntime!.cardState[ascension.instanceId];
  room.state.abilityRuntime!.cardState[ascension.instanceId]={...previous,faceDown:true,active:false};
  expect(power().map((x,i)=>boosted[i]!-x)).toEqual([2,2]);
  expect(room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.abilityId==='ryougi.ascension.granted-discard')).toBe(false);
  if(previous)room.state.abilityRuntime!.cardState[ascension.instanceId]=previous;else delete room.state.abilityRuntime!.cardState[ascension.instanceId];
  const ability='ryougi.ascension.granted-discard';
  const available=()=>room.getPlayerView('p1').legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId===ability).map(a=>a.cardInstanceId);
  expect(available()).toEqual(expect.arrayContaining(pair));
  const state=room.state.abilityRuntime!.cardState[pair[0]!]!;const attributes=state.attributeOverrides;
  state.attributeOverrides=['力量'];
  expect(available()).not.toContain(pair[0]);expect(power()[0]).toBe(boosted[0]!-2);
  state.attributeOverrides=['敏捷'];
  expect(available()).toContain(pair[0]);expect(power()[0]).toBe(boosted[0]);
  if(attributes)state.attributeOverrides=attributes;else delete state.attributeOverrides;
  expect(available()).toContain(pair[0]);
  const bottom=(owner:string)=>room.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='deck').at(-1)!;
  let target=bottom('p2');activate(room,'p1',pair[0]!,ability);
  expect(room.getPlayerView('p1').pendingDecision!.candidates).toEqual(expect.arrayContaining(['p1','p2']));
  expect(room.getPlayerView('p1').pendingDecision!.candidates).not.toContain('p3');
  expect(room.getPlayerView('p2').pendingDecision).toBeUndefined();
  room=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
  const matchView=room.projectToClientState('p1');
  const ai=new HeuristicPolicy(),args={playerId:'p1',seat:player(room,'p1').seat,seed:123,view:matchView.view,matchView,memory:createAiPublicMemory(matchView),config:{difficulty:'standard' as const}};
  const decision=ai.decide(args);expect(decision).toEqual(ai.decide(args));
  expect(decision.command).toMatchObject({type:'choose_target',selectedIds:['p2']});
  dispatch(room,'p1',decision.command);expect(card(room,target.instanceId).zone).toBe('discard');
  expect(available()).not.toContain(pair[0]);expect(available()).toContain(pair[1]);
  target=bottom('p1');activate(room,'p1',pair[1]!,ability);choose(room,'p1',['p1']);
  expect(card(room,target.instanceId).zone).toBe('discard');expect(available()).not.toContain(pair[1]);
});


it('Void: closed native source does not assign defeat; actual player immunity is distinct from Bedivere card-zone protection',()=>{
  for(const closed of [false,true]){
    const {room,sourceId}=start(true),s=room.state;
    player(room,'p5').locationId='miyama_town';
    s.round.prioritySeat=5;
    const seal=s.cards.find(c=>c.ownerPlayerId==='p5'&&c.definitionId==='master.gatou.command-spell')!;
    expect(seal).toBeDefined();
    activate(room,'p5',seal.instanceId,'command-spell.gain-mana');
    for(const c of s.cards)if(c.zone==='deck'&&['p1','p2','p5'].includes(c.ownerPlayerId))c.zone='discard';
    if(closed)s.abilityRuntime!.cardState[sourceId]={active:false,faceDown:true};
    advanceAbilityPhase(s,'battle');
    const next=resolveBattlefield(s,{battlefieldId:'miyama_town'}).nextState;
    const fact=next.abilityRuntime!.effectDefeats?.find(f=>f.sourceCardId===sourceId);
    if(closed)expect(fact).toBeUndefined();else expect(fact?.targetPlayerIds.slice().sort()).toEqual(['p1','p2']);
  }
});

it('Void: real activated Luck defeats are ignored by the shared immunity resolver, not by a private special exception',()=>{
  const {room,sourceId}=start();
  const luck=room.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='basic.luck')!;
  expect(luck).toBeDefined();luck.zone='hand';room.state.round.prioritySeat=2;
  dispatch(room,'p2',{type:'skip_normal_move'});playPair(room,'p2',luck.instanceId);
  advanceAbilityPhase(room.state,'battle');room.state.round.prioritySeat=2;
  activate(room,'p2',luck.instanceId,'basic.luck.immune-to-defeat');
  for(const c of room.state.cards)if(c.zone==='deck'&&['p1','p2'].includes(c.ownerPlayerId))c.zone='discard';
  const next=resolveBattlefield(room.state,{battlefieldId:'miyama_town'}).nextState;
  expect(next.abilityRuntime!.effectDefeats?.find(f=>f.sourceCardId===sourceId)?.targetPlayerIds.slice().sort()).toEqual(['p1','p2']);
  expect(effectDefeatedPlayerIds(next,'miyama_town')).toContain('p1');
  expect(effectDefeatedPlayerIds(next,'miyama_town')).not.toContain('p2');
});

it('Garden of Sinners: actual protected and empty-deck players are not legal targets, stale closed-source selection cannot discard',()=>{
  const {room}=start(true,true);
  const source=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  dispatch(room,'p1',{type:'skip_normal_move'});
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  const ascension=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===MASTER+'.skill.ascension')!;
  const attack=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardq1')!;
  attack.zone='hand';playPair(room,'p1',attack.instanceId);
  player(room,'p4').locationId='miyama_town';
  for(const c of room.state.cards)if(c.ownerPlayerId==='p4'&&c.zone==='deck')c.zone='discard';
  advanceAbilityPhase(room.state,'battle');room.state.round.prioritySeat=1;
  activate(room,'p1',attack.instanceId,'ryougi.ascension.granted-discard');
  const pending=room.getPlayerView('p1').pendingDecision!;
  expect(pending.candidates).toEqual(['p1']);
  const bottom=room.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck').at(-1)!;
  room.state.abilityRuntime!.cardState[ascension.instanceId]={active:false,faceDown:true};
  const before=structuredClone(room.state.cards);
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:['p1']}).ok).toBe(false);
  expect(room.state.cards).toEqual(before);expect(card(room,bottom.instanceId).zone).toBe('deck');
});


it('Void: real final battle priority persists committed defeat evidence through authenticated recovery after round cleanup',()=>{
  const {room,sourceId}=start();
  const s=room.state;player(room,'p4').locationId='miyama_town';
  // Original deck members only: both native participants carry empty decks into the final battle.
  for(const c of s.cards)if(c.ownerPlayerId==='p1'&&c.zone==='deck')c.zone='hand';
  for(const c of s.cards)if(c.ownerPlayerId==='p2'&&c.zone==='deck')c.zone='discard';
  advanceAbilityPhase(s,'battle');s.round.startingSeat=1;s.round.prioritySeat=7;
  const result=room.passPriority('p7');expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(room.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual(['p4']);
  const receipt=room.state.abilityRuntime!.events.find(e=>e.type===VOID_DEFEAT_COMMITTED&&e.sourceCardId===sourceId);
  expect(receipt).toMatchObject({playerId:'p1',sourceCardId:sourceId,abilityId:VOID_DEFEAT,battlefieldId:'miyama_town',details:{round:'2'}});
  const targets=JSON.parse(receipt!.details!.targetIds!) as string[];
  expect(targets.slice().sort()).toEqual(['p1','p2']);
  const witness=settledDefeatWitness({round:2,battlefieldId:'miyama_town',controllerId:'p1',sourceCardId:sourceId,sourceDefinitionId:VOID,abilityId:VOID_DEFEAT,targetPlayerIds:targets});
  expect(room.state.abilityRuntime!.processedEvents).toContain(witness);
  const recovered=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
  expect(recovered.state.abilityRuntime!.events.filter(e=>e.type===VOID_DEFEAT_COMMITTED&&e.sourceCardId===sourceId)).toEqual([receipt]);
  expect(recovered.state.abilityRuntime!.processedEvents).toContain(witness);
  expect(recovered.battleHistory).toEqual(room.battleHistory);
});

it('Void: normal workshop does not assign defeat, but a genuinely played Taiga ascension makes it a battlefield and survives signed recovery',()=>{
  const room=createMatchSession({...auth,seed:73,eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:[MASTER,'master.kayneth','master.kiritsugu','master.maiya','master.taiga','master.irisviel','master.olga-marie'],
    startingServantIds:[...referenceSevenServants.slice(0,2),'servant.angra',referenceSevenServants[3]!,'servant.shakespeare',...referenceSevenServants.slice(5)]});
  finishOpening(room);const s=room.state;
  const placements=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_battlefield']);
  if(placements.length)moveEventRuleCandidates(s,s.abilityRuntime!.pack,placements.map(c=>c.token),'event_discard');
  s.currentSituationModifiers=[];Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  advanceAbilityPhase(s,'advance',2);
  for(const p of s.players){p.locationId=['p1','p2','p5'].includes(p.id)?'magic_workshop':'recon';p.mana=12;}
  advanceAbilityPhase(s,'battle');
  for(const c of s.cards)if(c.zone==='deck'&&['p1','p2'].includes(c.ownerPlayerId))c.zone=c.ownerPlayerId==='p1'?'hand':'discard';
  settleRyougiVoidAtBattlePower(s,'magic_workshop',new Set(['p1','p2','p5']));
  expect(s.abilityRuntime!.effectDefeats??[]).toHaveLength(0);
  advanceAbilityPhase(s,'action');s.round.prioritySeat=3;
  // Real independent terminal choice replaces the retired forced round-end hand discard barrier.
  const verg=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='servant.angra.skill.sc-angra-1')!;
  dispatch(room,'p3',{type:'skip_normal_move'});playPair(room,'p3',verg.instanceId);
  activate(room,'p3',verg.instanceId,'sc-angra-1.arm-for-battle-end');
  const available=s.cards.filter(c=>c.ownerPlayerId==='p3'&&['hand','deck'].includes(c.zone));
  expect(available.length).toBeGreaterThanOrEqual(5);
  for(const [i,c] of available.entries()){c.zone=i<5?'hand':'deck';c.visibility={scope:'owner_only',ownerPlayerId:'p3'};}
  s.round.prioritySeat=5;
  const src=s.cards.find(c=>c.ownerPlayerId==='p5'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  dispatch(room,'p5',{type:'skip_normal_move'});
  activate(room,'p5',src.instanceId,'sc-shakespeare-2.role-reversal');
  const asc=s.cards.find(c=>c.ownerPlayerId==='p5'&&c.definitionId==='master.taiga.skill.ascension')!;
  player(room,'p5').mana=12;
  playPair(room,'p5',asc.instanceId);
  advanceAbilityPhase(s,'battle');s.round.startingSeat=1;s.round.prioritySeat=7;
  const result=room.passPriority('p7');expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(room.battleHistory.find(b=>b.battlefieldId==='magic_workshop')?.winnerPlayerIds).toEqual(['p5']);
  expect(room.state.abilityRuntime!.pendingDecision).toMatchObject({controllerId:'p3',target:{id:'angra-verg-discard'},min:4,max:4});
  const facts=room.state.abilityRuntime!.effectDefeats!;
  expect(facts.find(f=>f.sourceDefinitionId===VOID)?.targetPlayerIds.slice().sort()).toEqual(['p1','p2']);
  expect(validEffectDefeatState(room.state)).toBe(true);
  const recovered=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
  expect(recovered.state.abilityRuntime!.effectDefeats).toEqual(facts);
  // Settle the genuine outstanding terminal choice and run the original cleanup path.
  const choice=recovered.state.abilityRuntime!.pendingDecision!;
  dispatch(recovered,'p3',{type:'choose_target',decisionId:choice.id,selectedIds:choice.candidates.slice(0,choice.min)});
  recovered.runUntilHumanInputOrRoundEnd();
  expect(recovered.state.round.activePhase).toBe('round_end');
  expect(recovered.state.abilityRuntime!.effectDefeats).toBeUndefined();
  const retired=recovered.state.cards.find(c=>c.instanceId===asc.instanceId)!;
  expect(['attack_area','field']).not.toContain(retired.zone);
  const receipt=recovered.state.abilityRuntime!.events.find(e=>e.type===VOID_DEFEAT_COMMITTED&&e.battlefieldId==='magic_workshop');
  expect(receipt).toMatchObject({playerId:'p1',abilityId:VOID_DEFEAT,details:{round:'2'}});
  expect((JSON.parse(receipt!.details!.targetIds!) as string[]).sort()).toEqual(['p1','p2']);
  // Isolated validator regression, not a resumable gameplay checkpoint: retain the exact real
  // transient rows against the genuine post-cleanup state, where only historical workshop proof remains.
  const historical=structuredClone(recovered.state);
  historical.abilityRuntime!.effectDefeats=structuredClone(facts);
  expect(validEffectDefeatState(historical)).toBe(true);
  const forged=structuredClone(historical);forged.abilityRuntime!.trustedBattleResultSnapshots={};
  expect(validEffectDefeatState(forged)).toBe(false);
});
