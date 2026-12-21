import { ALIEN_CLIMAX_IDS, ALIEN_GOD_MASTER } from '../../src/ability/olga-olive-branch';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { addPhaseSeal } from './phase-gate-fixture';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {expect,it} from 'vitest';
import {compileLoadedPlaytestPack,loadPlaytestContentPack,type CompiledPlaytestContentLibrary} from '@fd/content';
import {compileExecutableCardPack} from '../../src/ability/executable-card-pack';
import {hasEffectDefeat,immuneToEffectDefeat} from '../../src/ability/effect-defeat';
import {nitocrisRestorationRows} from '../../src/ability/nitocris-egyptian-magic';
import {projectCurrentPlayerPowerBreakdowns} from '../../src/core/combat-resolver';
import {createSeededGameState} from '../../src/tools/seeded-state';
import * as rules from '../../src/index';

const C='servant.nitocris',S2=C+'.skill.sc-nitocris-2',S3=C+'.skill.sc-nitocris-3';
const sourceName='sc-nitocris-3.combat-ignore-defeat';
const cmd2={type:'activate_ability' as const,cardInstanceId:'s2',abilityId:'sc-nitocris-2.combat-defeat-all'};
const cmd3={type:'activate_ability' as const,cardInstanceId:'s3',abilityId:sourceName};
const options={humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3','p4'],restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'nitocris-source-signed-20261205'};
function setup(){
 const raw=JSON.parse(readFileSync(new URL('../../../../data/authoring/servants/servant.nitocris.playtest.json',import.meta.url),'utf8')) as CompiledPlaytestContentLibrary['rules']['archives'][number];
 const {library}=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:fileURLToPath(new URL('../../../../',import.meta.url))}));
 library.rules.archives=library.rules.archives.filter(a=>a.id!==C);library.rules.archives.push(raw);
 const pack=compileExecutableCardPack(library);
 expect(pack.characters[C]?.cardIds).toHaveLength(3);
 expect(pack.decks[C]).toHaveLength(12);
 const session=afterKiritsuguSetup(rules.createMatchSession(options));
 const s=createSeededGameState({activeSeats:[1,2,3,4]});s.round.activePhase='battle';s.round.prioritySeat=2;
 for(const p of s.players.filter(p=>p.status==='active'))p.locationId=p.id==='p4'?'miyama_town':'shinto';
 s.players[0]!.servantCardId=C;s.players[1]!.servantCardId=C;
 s.cards=[{instanceId:'s2',definitionId:S2,zone:'attack_area',controllerPlayerId:'p2',ownerPlayerId:'p2',visibility:{scope:'public'}},
 {instanceId:'s3',definitionId:S3,zone:'attack_area',controllerPlayerId:'p1',ownerPlayerId:'p1',visibility:{scope:'public'}}];
 session.state=s;session.logs=[];session.replay=[];session.replaySnapshots=[];session.battleHistory=[];
 rules.initializeAbilityRuntime(s,pack);rules.initializeActionTurns(s);
 for(const c of s.cards)s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 return session;
}
const restore=(s:ReturnType<typeof setup>)=>rules.restoreMatchSession(s.serializeSession(),options);
it('uses source-correct Nitocris S2 and combat-only activated S3 after a real effect defeat and signed restore',()=>{
 const game=setup();
 expect(immuneToEffectDefeat(game.state,'p1','shinto')).toBe(false);
 expect(game.dispatchPlayerAction('p1',cmd2).ok).toBe(false);
 const defeated=game.dispatchPlayerAction('p2',cmd2);expect(defeated.ok,JSON.stringify(defeated.rejection)).toBe(true);
 for(const [id,actual] of [['p1',true],['p2',false],['p3',true],['p4',false]] as const)expect(hasEffectDefeat(game.state,id),id).toBe(actual);
 expect(game.dispatchPlayerAction('p2',cmd2).ok).toBe(false);
 const restored=restore(game);
 expect(hasEffectDefeat(restored.state,'p1')).toBe(true);
 restored.state.round.prioritySeat=1;
 expect(restored.dispatchPlayerAction('p2',cmd3).ok).toBe(false);
 const activated=restored.dispatchPlayerAction('p1',cmd3);expect(activated.ok,JSON.stringify(activated.rejection)).toBe(true);
 expect(hasEffectDefeat(restored.state,'p1')).toBe(false);
 expect(hasEffectDefeat(restored.state,'p3')).toBe(true);
 expect(restored.state.abilityRuntime!.effectDefeats).toHaveLength(1);
 const durable=restore(restored);expect(immuneToEffectDefeat(durable.state,'p1','shinto')).toBe(true);
 expect(durable.dispatchPlayerAction('p1',cmd3).ok).toBe(false);
 durable.state.abilityRuntime!.cardState.s3!.active=false;
 expect(immuneToEffectDefeat(durable.state,'p1','shinto')).toBe(false);
});
it('does not turn the Combat-only declaration into a passive or activate a closed, wrong-phase or globally prevented source',()=>{
 const game=setup(),s=game.state;
 s.round.prioritySeat=1;s.round.activePhase='action';
 expect(game.dispatchPlayerAction('p1',cmd3).ok).toBe(false);
 s.round.activePhase='battle';s.abilityRuntime!.cardState.s3!.faceDown=true;
 expect(game.dispatchPlayerAction('p1',cmd3).ok).toBe(false);
 s.abilityRuntime!.cardState.s3!.faceDown=false;
 s.abilityRuntime!.preventEffects=true;
 expect(game.dispatchPlayerAction('p1',cmd3).ok).toBe(false);
 expect(immuneToEffectDefeat(s,'p1','shinto')).toBe(false);
});

it('arms Egyptian Magic in Action and replaces exactly one sole-winner event VP before ordinary scoring',()=>{
 const game=setup(),s=game.state;
 s.round.activePhase='action';s.round.prioritySeat=1;
 s.cards.push({instanceId:'s1',definitionId:C+'.skill.sc-nitocris-1',zone:'attack_area',controllerPlayerId:'p1',ownerPlayerId:'p1',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState.s1={active:true,faceDown:false,playedRound:s.round.roundNumber};
 s.eventPlacements=[{locationId:'shinto',eventCardId:'event.waxing_moon_ritual.keian_ceremony',victoryPoints:1,visibility:{scope:'public'}},
  {locationId:'shinto',eventCardId:'event.waxing_moon_ritual.banquet',victoryPoints:3,visibility:{scope:'public'}}];
 s.players[0]!.mana=4;
 const arm=game.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'s1',abilityId:'sc-nitocris-1.egyptian-magic'});
 expect(arm.ok,JSON.stringify(arm.rejection)).toBe(true);
 expect((s as typeof s & {modeState:{terrainMultipliers?:unknown[]}}).modeState.terrainMultipliers)
  .toEqual([expect.objectContaining({playerId:'p1',multiplier:3,sourceCardId:'s1',expiresAtRound:s.round.roundNumber+1})]);
 s.round.activePhase='battle';
 for(let i=0;i<4&&!game.getPlayerView('p1').pendingDecision;i++){
   const priority=game.state.players.find(p=>p.seat===game.state.round.prioritySeat)!;
   const pass=game.passPriority(priority.id);
   expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
 }
 expect(game.logs.some(log=>log.type==='battle_decisions_completed')).toBe(true);
 const after=restore(game),selected=after.getPlayerView('p1').pendingDecision!;
 expect(selected.candidates).toHaveLength(2);
 expect(after.getPlayerView('p2').pendingDecision).toBeUndefined();
 expect(after.getClientProjection('spectator').interactionWindows.some(w=>w.id===selected.id)).toBe(false);
 expect(after.state.players[0]!.vp).toBe(0);
 const choice={type:'choose_target' as const,decisionId:selected.id,selectedIds:[selected.candidates[0]!]};
 expect(after.dispatchPlayerAction('p2',choice).ok).toBe(false);
 expect(after.dispatchPlayerAction('p1',{...choice,selectedIds:['foreign-slot']}).ok).toBe(false);
 expect(after.passPriority('p1').ok).toBe(false);
 expect(after.state.eventPlacements).toHaveLength(2);
 const settled=after.dispatchPlayerAction('p1',choice);expect(settled.ok,JSON.stringify(settled.rejection)).toBe(true);
 expect(after.state.players[0]!.vp).toBe(6); // 3 unburied event VP + 3 competition VP, chosen 1 replaced
 expect(after.state.players[0]!.mana).toBe(5);
 for (const viewer of ['p1','p2','spectator:journal']) {
   const log=after.projectToClientState(viewer).logs.find(r=>r.type==='battle_scored'&&r.payload?.battlefieldId==='shinto');
   expect(log?.payload).toMatchObject({specialAwards:[{playerId:'p1',
     reasons:[{source:'battle_vp',label:'nitocris.egyptian_magic',value:-1}]}]});
   expect(JSON.stringify(log?.payload)).not.toContain(selected.candidates[0]);
 }
 const end=restore(after);
 const mode=(end.state as typeof s & {modeState:{nitocrisBuriedEvents?:unknown[]}}).modeState;
 expect(mode.nitocrisBuriedEvents).toEqual([expect.objectContaining({controllerId:'p1',sourceId:'s1',printedVp:1,
  placement:expect.objectContaining({eventCardId:'event.waxing_moon_ritual.keian_ceremony'})})]);
 expect(end.state.eventDiscardPile?.some(e=>e.eventCardId==='event.waxing_moon_ritual.keian_ceremony')).toBe(false);
 expect(end.dispatchPlayerAction('p1',choice).ok).toBe(false);
 expect(end.state.players[0]!.vp).toBe(6);
 // Holy Festival uses the actual buried physical event from prior settlement, not the discard pile.
 const next=end.state;
 rules.advanceAbilityPhase(next,'action',next.round.roundNumber+1);
 next.round.prioritySeat=1;
 const festival={type:'activate_ability' as const,cardInstanceId:'s3',abilityId:'sc-nitocris-3.holy-festival'};
 const sky=next.cards.find(c=>c.instanceId==='s3')!;
 sky.zone='attack_area';sky.visibility={scope:'public'};
 next.abilityRuntime!.cardState.s3={active:true,faceDown:false,playedRound:next.round.roundNumber};
 const before=next.players[0]!.vp;
 expect(end.dispatchPlayerAction('p2',festival).ok).toBe(false);
 const activated=end.dispatchPlayerAction('p1',festival);
 expect(activated.ok,JSON.stringify(activated.rejection)).toBe(true);
 expect(end.state.players[0]!.vp).toBe(before+1);
 const recovered=restore(end);
 expect(recovered.dispatchPlayerAction('p1',festival).ok).toBe(false);
 expect(recovered.state.players[0]!.vp).toBe(before+1);
});

it('does not open Egyptian Magic burial after the same player natively plays the S2 prohibition',()=>{
 const game=setup(), s=game.state; const p=s.players[0]!;
 s.round.activePhase='action';s.round.prioritySeat=1;p.mana=24;
 const rt=s.abilityRuntime!;
 const s1=C+'.skill.sc-nitocris-1';
 const basic=Object.values(rt.pack.cards).find(c=>c.cardType==='basic_attack'&&typeof c.cardFace.basePower==='number')!;
 expect(basic).toBeDefined();
 const publicCard=(instanceId:string,definitionId:string)=>({instanceId,definitionId,zone:'attack_area' as const,
   controllerPlayerId:'p1',ownerPlayerId:'p1',visibility:{scope:'public' as const}});
 s.cards.push(publicCard('burial-source',s1),
    {...publicCard('forbid-source',S2),zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
    {...publicCard('companion',basic.id),zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 rt.cardState['burial-source']={active:true,faceDown:false,playedRound:s.round.roundNumber};
 s.eventPlacements=[{locationId:'shinto',eventCardId:'event.waxing_moon_ritual.keian_ceremony',victoryPoints:1,visibility:{scope:'public'}}];
 rules.initializeActionTurns(s);
 const ok=(result:ReturnType<typeof game.dispatchPlayerAction>)=>expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 ok(game.dispatchPlayerAction('p1',{type:'skip_normal_move'}));
 for(const cardInstanceId of ['forbid-source','companion'])ok(game.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId,faceDown:false}));
 ok(game.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}));
 ok(game.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'burial-source',abilityId:'sc-nitocris-1.egyptian-magic'}));
 expect(game.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId==='forbid-source'&&!f.faceDown)).toBe(true);
 game.state.round.activePhase='battle';
 game.state.round.prioritySeat=1;
 for(let i=0;i<4&&game.state.round.activePhase==='battle';i++){
   const priority=game.state.players.find(q=>q.seat===game.state.round.prioritySeat)!;
   ok(game.passPriority(priority.id));
 }
 expect(game.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual(['p1']);
 expect(game.getPlayerView('p1').pendingDecision).toBeUndefined();
 expect(game.logs.some(e=>e.type==='nitocris_event_buried')).toBe(false);
 expect(game.state.players[0]!.vp).toBe(4);
});

// Get a buried event through the actual S1 action and battle; only the phase
// checkpoint and controlled matchup are seeded.
it.each([[0,false],[1,false],[2,false],[1,true]] as const)('restores %s buried events, Whiteout=%s, after private reconnect', (count,whiteout)=>{
  let game=setup(),s=game.state;
  s.round.activePhase='action';s.round.prioritySeat=1;
  s.cards.push({instanceId:'s1',definitionId:C+'.skill.sc-nitocris-1',zone:'attack_area',controllerPlayerId:'p1',ownerPlayerId:'p1',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState.s1={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const ceremony='event.waxing_moon_ritual.keian_ceremony';
  s.eventPlacements=[{locationId:'shinto',eventCardId:ceremony,victoryPoints:1,visibility:{scope:'public'}}];
  if(whiteout)Object.assign(s.eventPlacements[0]!,{ruleInstanceId:'event-rule-400',publicRevealId:'public-event-reveal:1-401'});
  s.players[0]!.mana=4;
  const send=(p:string,command:Parameters<typeof game.dispatchPlayerAction>[1])=>{
    const applied=game.dispatchPlayerAction(p,command);expect(applied.ok,JSON.stringify(applied.rejection)).toBe(true);
  };
  send('p1',{type:'activate_ability',cardInstanceId:'s1',abilityId:'sc-nitocris-1.egyptian-magic'});
  s.round.activePhase='battle';
  for(let i=0;i<4&&!game.getPlayerView('p1').pendingDecision;i++){
    const p=game.state.players.find(p=>p.seat===game.state.round.prioritySeat)!;
    expect(game.passPriority(p.id).ok).toBe(true);
  }
  const burial=game.getPlayerView('p1').pendingDecision!;
  send('p1',{type:'choose_target',decisionId:burial.id,selectedIds:[burial.candidates[0]!]});
  game=restore(game);s=game.state;
  // A second, independent S1 battle supplies a distinct printed event worth 3.
  const banquet='event.waxing_moon_ritual.banquet';
  rules.advanceAbilityPhase(s,'action',s.round.roundNumber+1);
  s.round.prioritySeat=1;
  for(const p of s.players.filter(p=>p.status==='active'))p.locationId=p.id==='p4'?'miyama_town':'shinto';
  const burialSource=s.cards.find(c=>c.instanceId==='s1')!;
  burialSource.zone='attack_area';burialSource.visibility={scope:'public'};
  s.abilityRuntime!.cardState.s1={active:true,faceDown:false,playedRound:s.round.roundNumber};
  s.eventPlacements=[{locationId:'shinto',eventCardId:banquet,victoryPoints:3,visibility:{scope:'public'}}];
  send('p1',{type:'activate_ability',cardInstanceId:'s1',abilityId:'sc-nitocris-1.egyptian-magic'});
  s.round.activePhase='battle';
  for(let i=0;i<4&&!game.getPlayerView('p1').pendingDecision;i++){
    const p=game.state.players.find(p=>p.seat===game.state.round.prioritySeat)!;
    expect(game.passPriority(p.id).ok).toBe(true);
  }
  const second=game.getPlayerView('p1').pendingDecision!;
  expect(second,JSON.stringify({round:game.state.round, battles:game.battleHistory.slice(-3).map(b=>[b.battlefieldId,b.winnerPlayerIds]), current:game.state.battleResults, events:game.state.eventPlacements, used:game.state.abilityRuntime!.usedAbilities, phases:game.logs.slice(-10).map(l=>[l.round,l.type,l.message]),players:game.state.players.slice(0,4)})).toBeDefined();
  send('p1',{type:'choose_target',decisionId:second.id,selectedIds:[second.candidates[0]!]});
  game=restore(game);s=game.state;
  rules.advanceAbilityPhase(s,'action',s.round.roundNumber+1);
  s.round.prioritySeat=1;
  if(whiteout){s.round.roundNumber=9;s.currentSituationCardId=ALIEN_CLIMAX_IDS[0];s.players[1]!.masterCardId=ALIEN_GOD_MASTER;}
  s.players[0]!.locationId='miyama_town';
  s.cards.push({instanceId:'p1-s2',definitionId:S2,zone:'attack_area',controllerPlayerId:'p1',ownerPlayerId:'p1',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState['p1-s2']={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const activate={type:'activate_ability' as const,cardInstanceId:'p1-s2',abilityId:'sc-nitocris-2.return-buried-events'};
  send('p1',{type:'skip_normal_move'});
  send('p1',{type:'complete_empty_regular_play'});
  const active=game.state.abilityRuntime!.pack.cards[S2]?.abilities.find(a=>a.id===activate.abilityId);
  expect(active).toBeDefined();
  const q=active&&nitocrisRestorationRows(game.state,'p1-s2','p1',active);
  expect(q,JSON.stringify({active,phase:game.state.round, owner:game.state.players[0], source:game.state.abilityRuntime!.cardState['p1-s2']})).toBeDefined();
  expect(game.getPlayerView('p1').legalActions).toContainEqual(activate);
  send('p1',activate);
  const pending=game.getPlayerView('p1').pendingDecision!;
  expect(pending).toMatchObject({min:0,max:2,candidates:[burial.candidates[0],second.candidates[0]]});
  expect(game.getClientProjection('p1').interactionWindows.find(w=>w.id===pending.id)).toMatchObject({title:'选择要放回战场的事件牌'});
  expect(game.getPlayerView('p2').pendingDecision).toBeUndefined();
  expect(game.getClientProjection('spectator').interactionWindows).toEqual([]);
  game=restore(game);s=game.state;
  if (count===1) {
    const blocked=restore(game);
    addPhaseSeal(blocked.state,'p1');
    const snapshot=structuredClone(blocked.state);
    const confirm={type:'choose_target' as const,decisionId:pending.id,selectedIds:pending.candidates.slice(0,1)};
    expect(blocked.dispatchPlayerAction('p1',confirm).ok).toBe(false);
    expect(blocked.state).toEqual(snapshot);
    expect(blocked.dispatchPlayerAction('p1',{...confirm,selectedIds:[]}).ok).toBe(true);
    expect(blocked.state.abilityRuntime!.usedAbilities).toEqual(snapshot.abilityRuntime!.usedAbilities);
    expect(blocked.state.abilityRuntime!.pendingDecision).toBeUndefined();
  }
  const submit=(p:string,selectedIds:string[])=>game.dispatchPlayerAction(p,{type:'choose_target',decisionId:pending.id,selectedIds});
  expect(submit('p2',pending.candidates).ok).toBe(false);
  expect(submit('p1',['not-a-physical-event']).ok).toBe(false);
  expect(submit('p1',[pending.candidates[0]!,pending.candidates[0]!]).ok).toBe(false);
  const total=()=>projectCurrentPlayerPowerBreakdowns(game.state,['p1']).p1!.totalModifier;
  const before=total();
  const selected=pending.candidates.slice(0,count);
  const committed=submit('p1',selected);expect(committed.ok,JSON.stringify(committed.rejection)).toBe(true);
  const restoredEvents = game.state.eventPlacements.filter(e=>e.locationId==='miyama_town').map(e=>e.eventCardId);
  expect(restoredEvents).toEqual([ceremony,banquet].slice(0,count));
  const expectedBonus=[0,1,4][count]!;
  if(whiteout){
    const placement=game.state.eventPlacements.find(e=>e.eventCardId===ceremony)!;
    expect(placement).toMatchObject({ruleInstanceId:'event-rule-400',victoryPoints:1,publicRevealId:expect.stringMatching(/^public-event-reveal:9-/)});
    const response=game.getPlayerView('p2').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='whiteout.avoid_event');
    expect(response).toBeDefined();
    if(!response)throw new Error('Missing Whiteout decision');
    expect(game.getClientProjection('spectator').interactionWindows).toEqual([]);
    game=restore(game);
    expect(game.getPlayerView('p2').legalActions).toContainEqual(response);
    send('p2',response);
    expect(game.dispatchPlayerAction('p2',response).ok).toBe(false);
  }
  expect(total()).toBe(before+expectedBonus);
  expect(submit('p1',selected).ok).toBe(false);
  expect(game.getPlayerView('p1').legalActions).not.toContainEqual(activate);
  game=restore(game);
  expect(total()).toBe(before+expectedBonus);
  game.state.abilityRuntime!.cardState['p1-s2']!.active=false;
  expect(total()).toBe(before+expectedBonus);
  const current=game.state.round.roundNumber;
  rules.advanceAbilityPhase(game.state,'action',current+1);
  expect(total()).toBe(before);
});

it.each([
  {otherEvent:'akasaka',otherVp:2,expected:3,ownerVp:3},
  {otherEvent:'banquet',otherVp:3,expected:4,ownerVp:3},
])('keeps the other winner on $expected VP; the 1-VP event gives Nitocris 1 mana',({otherEvent,otherVp,expected,ownerVp})=>{
 let game=setup(),s=game.state;
 s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players.filter(p=>p.status==='active')) {
   p.locationId=p.seat<=2?'shinto':'miyama_town';p.vp=0;p.mana=4;
 }
 for(const c of s.cards) {
   c.zone='skill';c.visibility={scope:'owner_only',ownerPlayerId:c.ownerPlayerId};
   s.abilityRuntime!.cardState[c.instanceId]!.active=false;
 }
 const def=C+'.skill.sc-nitocris-1';
 for(const [id,playerId] of [['s1','p1'],['equal-power','p2']] as const){
   s.cards.push({instanceId:id,definitionId:def,zone:'attack_area',controllerPlayerId:playerId,ownerPlayerId:playerId,visibility:{scope:'public'}});
   s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 const prefix='event.waxing_moon_ritual.';
 s.eventPlacements=[[prefix+'keian_ceremony',1],[prefix+otherEvent,otherVp]].map(([eventCardId,victoryPoints])=>
   ({locationId:'shinto',eventCardId:String(eventCardId),victoryPoints:Number(victoryPoints),visibility:{scope:'public'}}));
 const send=(p:string,command:Parameters<typeof game.dispatchPlayerAction>[1])=>{
   const r=game.dispatchPlayerAction(p,command);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);return r;
 };
 send('p1',{type:'activate_ability',cardInstanceId:'s1',abilityId:'sc-nitocris-1.egyptian-magic'});
 s.round.activePhase='battle';
 for(let i=0;i<4&&!game.getPlayerView('p1').pendingDecision;i++) {
   const p=game.state.players.find(p=>p.seat===game.state.round.prioritySeat)!;
   const r=game.passPriority(p.id);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 }
 const provisional=game.state.battleResults.find(b=>b.battlefieldId==='shinto');
 expect(provisional?.winnerPlayerIds).toEqual(['p1','p2']);
 expect(provisional?.baseVpPerWinner).toBe(expected);
 const pending=game.getPlayerView('p1').pendingDecision!;
 expect(pending?.candidates).toHaveLength(2);
 expect(game.getPlayerView('p2').pendingDecision).toBeUndefined();
 expect(game.getClientProjection('spectator').interactionWindows).toEqual([]);
 game=restore(game);
 const choose={type:'choose_target' as const,decisionId:pending.id,selectedIds:[pending.candidates[0]!]};
 expect(game.dispatchPlayerAction('p2',choose).ok).toBe(false);
 expect(game.dispatchPlayerAction('p1',{...choose,selectedIds:['foreign-identifier']}).ok).toBe(false);
 const score=send('p1',choose);
 expect(score.events.find(e=>e.type==='nitocris_event_buried')?.details).toMatchObject({printedVp:'1',ownVpReduction:String(expected-ownerVp)});
 expect(game.state.players.find(p=>p.id==='p1')).toMatchObject({vp:ownerVp,mana:5});
 expect(game.state.players.find(p=>p.id==='p2')).toMatchObject({vp:expected,mana:4});
 expect(game.dispatchPlayerAction('p1',choose).ok).toBe(false);
 const reconnect=restore(game);
 expect(reconnect.state.players.find(p=>p.id==='p1')).toMatchObject({vp:ownerVp,mana:5});
 expect(reconnect.state.players.find(p=>p.id==='p2')).toMatchObject({vp:expected,mana:4});
 expect(reconnect.battleHistory.find(b=>b.battlefieldId==='shinto')?.baseVpPerWinner).toBe(expected);
});

it('starts the compiled candidate with seven real seats and plays Egyptian Magic below 8 mana', () => {
  const humanPlayerIds=Array.from({length:7},(_,i)=>'p'+(i+1));
  const auth={persistenceSecret:'nitocris-seven-seat-candidate-attestation',persistenceScope:'nitocris-seven-seat'};
  let room=afterKiritsuguSetup(rules.createMatchSession({...auth,humanPlayerIds,seed:8832,startingMasterIds: referenceSevenMasters, startingServantIds:[
    C,'servant.tezcat','servant.carmilla','servant.sasaki','servant.darius','servant.stheno','servant.hassan',
  ]}));
  const state=room.state;
  const actor=state.players.find(p=>p.servantCardId===C)!;
  const p=actor.id;
  const send=(playerId:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
    const r=room.dispatchPlayerAction(playerId,cmd);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  };
  const rt=state.abilityRuntime!;
  expect(state.players).toHaveLength(7);
  const cards=state.cards.filter(c=>c.ownerPlayerId===p);
  expect(cards.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(C+'.')).map(c=>c.definitionId).sort())
    .toEqual([C+'.skill.sc-nitocris-1',S2,S3]);
  const physicalDeck=cards.filter(c=>c.zone==='hand'||c.zone==='deck');
  expect(physicalDeck.map(c=>c.definitionId).sort()).toEqual([...rt.pack.decks[C]!].sort());
  expect(physicalDeck).toHaveLength(12);
  for(let i=0;i<35&&state.round.activePhase==='round_start';i++){
    const w=state.abilityRuntime!.responseWindows[0]!;
    send(w.controllerId,{type:'decline_this_window',windowId:w.id});
  }
  expect(state.round.activePhase).toBe('preparation');
  const round=state.round.roundNumber;
  rules.advanceAbilityPhase(state,'action',round);
  state.round.startingSeat=actor.seat;state.round.prioritySeat=actor.seat;
  for(const a of state.players){
    a.locationId=a.id===p?'shinto':'miyama_town';
    if(a.id===p){a.vp=0;a.mana=7;}
  }
  state.currentSituationModifiers=[];
  const event='event.waxing_moon_ritual.keian_ceremony';
  state.eventPlacements=[{locationId:'shinto',eventCardId:event,victoryPoints:1,visibility:{scope:'public'}}];
  const companion=state.cards.find(c=>c.ownerPlayerId===p&&c.zone==='hand'&&rt.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  const s1=state.cards.find(c=>c.ownerPlayerId===p&&c.definitionId===C+'.skill.sc-nitocris-1')!;
  expect(s1).toBeDefined();expect(companion).toBeDefined();
  rules.initializeActionTurns(state);
  send(p,{type:'skip_normal_move'});
  for(const c of [s1,companion])send(p,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  send(p,{type:'confirm_staged_attack'});
  send(p,{type:'activate_ability',cardInstanceId:s1.instanceId,abilityId:'sc-nitocris-1.egyptian-magic'});
  const manaBefore=state.players.find(a=>a.id===p)!.mana;
  rules.advanceAbilityPhase(state,'battle',round);
  state.round.prioritySeat=actor.seat;
  for(let i=0;i<8&&!room.getPlayerView(p).pendingDecision;i++){
    const a=room.state.players.find(a=>a.seat===room.state.round.prioritySeat)!;
    expect(room.passPriority(a.id).ok).toBe(true);
  }
  const ticket=room.getPlayerView(p).pendingDecision!;
  expect(ticket?.candidates).toHaveLength(1);
  room=rules.restoreMatchSession(room.serializeSession(),auth);
  send(p,{type:'choose_target',decisionId:ticket.id,selectedIds:ticket.candidates});
  expect(room.state.players.find(a=>a.id===p)).toMatchObject({mana:manaBefore+1,vp:0});
  expect(room.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([p]);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='nitocris_event_buried')).toHaveLength(1);
});
