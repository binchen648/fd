import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect,it,vi } from 'vitest';
import { compileLoadedPlaytestPack,loadPlaytestContentPack,type CompiledPlaytestContentLibrary } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { COMMANDER_PROTOTYPES, rawCommanderResidueAbility, hasCommanderResidue } from '../../src/ability/commander-combat-residue';
import { ORTLINDE } from '../../src/ability/ortlinde-action-mana';
import { THRUD } from '../../src/ability/thrud-terminal-close';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { CardInstance } from '../../src/schema/card';
import * as rules from '../../src/index';

const VALKYRIE='servant.valkyrie', HILDR='card.x-commanderhildr';
function compiledCandidate() {
  const archive=JSON.parse(readFileSync(new URL('../../../../docs/agents/manifests/evidence/A-VALKYRIE-RESIDUE-20261205/servant.valkyrie.json',import.meta.url),'utf8')) as CompiledPlaytestContentLibrary['rules']['archives'][number];
  const {library}=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:fileURLToPath(new URL('../../../../',import.meta.url))}));
  library.rules.archives=library.rules.archives.filter(a=>a.id!==VALKYRIE);
  library.rules.archives.push(archive);
  const pack=compileExecutableCardPack(library);
  expect(pack.characters[VALKYRIE]?.cardIds.filter(id=>id.startsWith(VALKYRIE+'.skill.'))).toHaveLength(3);
  expect(pack.decks[VALKYRIE]).toHaveLength(12);
  return {library,pack,archive};
}
function setup() {
  const {pack}=compiledCandidate();
  const session=afterKiritsuguSetup(rules.createMatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3'],restorePackKind:'trusted_authoring_fixture'}));
  const s=createSeededGameState({activeSeats:[1,2,3]});
  s.round.activePhase='action';s.round.prioritySeat=1;
  s.players[0]!.servantCardId=VALKYRIE;
  s.players[0]!.locationId='miyama_town';s.players[1]!.locationId='shinto';s.players[2]!.locationId='shinto';
  session.state=s;session.logs=[];session.replay=[];session.replaySnapshots=[];session.battleHistory=[];
  const put=(instanceId:string,definitionId:string,player='p1',controller=player):CardInstance=>({
    instanceId,definitionId,zone:'attack_area',ownerPlayerId:player,controllerPlayerId:controller,visibility:{scope:'public'},
  });
  s.cards=[put('o',ORTLINDE),put('h',HILDR),put('t',THRUD),put('borrowed',ORTLINDE,'p1','p2'),put('dark',HILDR)];
  rules.initializeAbilityRuntime(s,pack);rules.initializeActionTurns(s);
  for(const c of s.cards)s.abilityRuntime!.cardState[c.instanceId]={active:c.instanceId!=='dark',faceDown:c.instanceId==='dark',playedRound:s.round.roundNumber};
  return session;
}
const use=(session:ReturnType<typeof setup>,actor:string,instance:string,definition:string)=>
  session.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:instance,abilityId:rawCommanderResidueAbility(definition).id});
function enterCombat(session:ReturnType<typeof setup>){
  for(const actor of ['p1','p2','p3']){
    for (const type of ['skip_normal_move','complete_empty_regular_play'] as const) {
      const action=session.getPlayerView(actor).legalActions.find(a=>a.type===type);
      if(action)expect(session.dispatchPlayerAction(actor,action).ok).toBe(true);
    }
    const pass=session.passPriority(actor);expect(pass.ok, JSON.stringify(pass.rejection)).toBe(true);
  }
  expect(session.state.round.activePhase).toBe('battle');
}
it('chooses one shared Combat clause per controller, projects it publicly only when visible, and keeps the chosen physical attack for one cleanup',()=>{
  const session=setup();
  expect(use(session,'p1','o',ORTLINDE).ok).toBe(false);
  enterCombat(session);
  expect(use(session,'p2','borrowed',ORTLINDE).ok).toBe(false);
  expect(use(session,'p1','dark',HILDR).ok).toBe(false);
  const picked=use(session,'p1','o',ORTLINDE);expect(picked.ok,JSON.stringify(picked.rejection)).toBe(true);
  for(const [instance,definition] of [['h',HILDR],['t',THRUD],['o',ORTLINDE]])expect(use(session,'p1',instance!,definition!).ok).toBe(false);
  expect(use(session,'p1','borrowed',ORTLINDE).ok).toBe(false);
  expect(session.getPlayerView('p2').cards.find(c=>c.instanceId==='o')?.residual).toMatchObject({isResidual:true,cleanupPolicy:'expire_after_duration'});
  expect(session.getPlayerView('p2').cards.some(c=>c.instanceId==='dark')).toBe(false);
  const restored=rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
  expect(hasCommanderResidue(restored.state,restored.state.cards.find(c=>c.instanceId==='o')!)).toBe(true);
  expect(use(restored,'p1','h',HILDR).ok).toBe(false);
  expect(restored.passPriority('p1').ok).toBe(true);
  expect(use(restored,'p2','borrowed',ORTLINDE).ok).toBe(true);
  expect(restored.getPlayerView('p1').cards.find(c=>c.instanceId==='borrowed')?.residual).toMatchObject({controllerPlayerId:'p2',ownerPlayerId:'p1'});
  expect(restored.passPriority('p2').ok).toBe(true);
  expect(restored.passPriority('p3').ok).toBe(true);
  expect(restored.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  expect(restored.state.cards.find(c=>c.instanceId==='o')?.zone).toBe('attack_area');
  expect(restored.getPlayerView('p1').cards.find(c=>c.instanceId==='o')?.residual).toBeUndefined();
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='commander_temporary_residual').map(e=>e.playerId)).toEqual(['p1','p2']);
});

it('uses the complete compiled candidate for seven-seat startup, card source slots and standard restore',async()=>{
  const {library,pack,archive}=compiledCandidate();
  const skills=[1,2,3].map(n=>VALKYRIE+'.skill.sc-valkyrie-'+n);
  const imageIds=['111709_136','111659_760','111655_040','111723_952','111719_057','111714_040'];
  const sources=archive.cards.map(c=>c.source as {imagePath?:string;reviewedAgainstImage?:boolean}|undefined);
  expect(sources.map(source=>source?.imagePath?.split('/').at(-1))).toEqual(imageIds.map(id=>'ScreenShot_2025-11-01_'+id+'.png'));
  expect(sources.every(source=>source?.reviewedAgainstImage===true)).toBe(true);
  vi.resetModules();
  vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...library,rules:pack}}));
  try {
    const {createMatchSession,restoreMatchSession}=await import('../../src/match-session');
    const session=createMatchSession({seed:20261205,preserveRosterOrder:true,
      startingMasterIds:['master.celenike','master.caules','master.shirou-emiya','master.leonardo','master.shinji','master.fiore','master.iliya'],
      startingServantIds:['servant.artoriac','servant.tomoe','servant.kintoki',VALKYRIE,'servant.ereshkigal','servant.drake','servant.achilles'],
      humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
    finishOpening(session);
    expect(session.state.players).toHaveLength(7);
    const seat=session.state.players.find(p=>p.servantCardId===VALKYRIE)!;
    const cards=session.state.cards.filter(c=>c.ownerPlayerId===seat.id);
    expect(cards.filter(c=>c.zone==='skill').map(c=>c.definitionId).filter(id=>skills.includes(id)).sort()).toEqual(skills);
    const deckAndHand=cards.filter(c=>['deck','hand'].includes(c.zone)).map(c=>c.definitionId);
    expect(deckAndHand.sort()).toEqual([...pack.decks[VALKYRIE]!].sort());
    expect(deckAndHand.filter(id=>COMMANDER_PROTOTYPES.includes(id)).sort()).toEqual([...COMMANDER_PROTOTYPES].sort());
    expect(restoreMatchSession(session.serializeSession()).state.cards).toEqual(session.state.cards);
  } finally {
    vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');
  }
});

it('runs real seven-seat Maiden Descent into Ortlinde discount and Gungnir retrigger without inventing play facts',async()=>{
  const {library,pack}=compiledCandidate();
  const {ORTLINDE_ACTION}=await import('../../src/ability/ortlinde-action-mana');
  vi.resetModules();
  vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...library,rules:pack}}));
  try{
    const {createMatchSession,restoreMatchSession}=await import('../../src/match-session');
    const {initializeActionTurns,advanceAbilityPhase,cardManaCost,calculateCardPower}=await import('../../src/ability/interpreter');
    const config={seed:20261205,startingMasterIds:referenceSevenMasters,
      startingServantIds:[VALKYRIE,'servant.artoriac','servant.drake','servant.achilles','servant.ereshkigal','servant.tomoe','servant.kintoki'],
      humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],persistenceSecret:'valkyrie-native-integrated-20261205'};
    let session=afterKiritsuguSetup(createMatchSession(config));
    const player=session.state.players.find(p=>p.servantCardId===VALKYRIE)!;
    const get=(def:string)=>session.state.cards.find(c=>c.ownerPlayerId===player.id&&c.definitionId===def)!;
    const first=get(VALKYRIE+'.skill.sc-valkyrie-1'), third=get(VALKYRIE+'.skill.sc-valkyrie-3');
    const cast=(command:Parameters<typeof session.dispatchPlayerAction>[1])=>{
      const res=session.dispatchPlayerAction(player.id,command);
      expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
      return res;
    };
    const other=session.state.players.find(p=>p.id!==player.id)!;
    for(let i=0;i<15&&session.state.round.activePhase==='round_start';i++){
      const w=session.state.abilityRuntime!.responseWindows[0]!;
      expect(session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
    }
    expect(session.state.round.activePhase).toBe('preparation');
    advanceAbilityPhase(session.state,'advance',session.state.round.roundNumber);
    session.state.round.prioritySeat=player.seat;player.mana=7;player.locationId='miyama_town';
    session.state.currentSituationModifiers=[];session.state.eventPlacements=[];
    cast({type:'activate_ability',cardInstanceId:first.instanceId,abilityId:'sc-valkyrie-1.maiden-descent'});
    const p=session.getPlayerView(player.id).pendingDecision!;
    expect(p).toBeDefined();expect(session.getPlayerView(other.id).pendingDecision).toBeUndefined();
    const deployment=[ORTLINDE+'::attack_area',HILDR+'::attack_area',THRUD+'::hand'];
    expect(p.candidates).toEqual(expect.arrayContaining(deployment));
    session=restoreMatchSession(session.serializeSession(),config);
    cast({type:'choose_target',decisionId:p.id,selectedIds:deployment});
    const [ort,hild]=[get(ORTLINDE),get(HILDR)];
    expect([ort.zone,hild.zone,get(THRUD).zone]).toEqual(['attack_area','attack_area','hand']);
    expect((session.state.abilityRuntime!.attackPlayFacts??[]).filter(x=>[ort.instanceId,hild.instanceId].includes(x.instanceId))).toEqual([]);
    const before=[calculateCardPower(session.state,ort.instanceId).value,calculateCardPower(session.state,hild.instanceId).value];
    advanceAbilityPhase(session.state,'action',session.state.round.roundNumber);
    session.state.round.prioritySeat=player.seat;
    initializeActionTurns(session.state);
    cast({type:'skip_normal_move'});
    const regular=cardManaCost(session.state,third.instanceId);
    cast({type:'activate_ability',cardInstanceId:ort.instanceId,abilityId:ORTLINDE_ACTION});
    session=restoreMatchSession(session.serializeSession(),config);
    expect(cardManaCost(session.state,third.instanceId)).toBe(Math.max(0,regular-2));
    const companion=session.state.cards.find(c=>c.ownerPlayerId===player.id&&c.zone==='hand'&&
      pack.cards[c.definitionId]!.cardType==='basic_attack'&&cardManaCost(session.state,c.instanceId)===0)!;
    expect(companion).toBeDefined();
    for(const c of [third,companion])cast({type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
    cast({type:'confirm_staged_attack'});
    expect(session.state.abilityRuntime!.cardState[third.instanceId]!.paidManaOnPlay).toBe(Math.max(0,regular-2));
    cast({type:'activate_ability',cardInstanceId:third.instanceId,abilityId:'false-gungnir-retrigger-commanders'});
    expect([calculateCardPower(session.state,ort.instanceId).value,calculateCardPower(session.state,hild.instanceId).value])
      .toEqual([before[0]!+2,before[1]!+3]);
    expect((session.state.abilityRuntime!.attackPlayFacts??[]).filter(x=>[ort.instanceId,hild.instanceId].includes(x.instanceId))).toEqual([]);
    expect(session.dispatchPlayerAction(player.id,{type:'activate_ability',cardInstanceId:third.instanceId,abilityId:'false-gungnir-retrigger-commanders'}).ok).toBe(false);
  }finally{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');}
});

it.each(['discard','removed_from_game'] as const)('recalls a physical Commander from %s on the exact all-human roster',async(zone)=>{
  const {library,pack}=compiledCandidate();
  vi.resetModules();
  vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...library,rules:pack}}));
  try{
    const {createMatchSession,restoreMatchSession}=await import('../../src/match-session');
    const {initializeActionTurns,advanceAbilityPhase}=await import('../../src/ability/interpreter');
    const opt={seed:20261205,startingMasterIds:referenceSevenMasters,startingServantIds:[VALKYRIE,'servant.artoriac','servant.drake','servant.achilles','servant.ereshkigal','servant.tomoe','servant.kintoki'],
     humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],persistenceSecret:'valkyrie-native-hildr-20261205'};
    let room=afterKiritsuguSetup(createMatchSession(opt));
    for(let i=0;i<15&&room.state.round.activePhase==='round_start';i++){
      const w=room.state.abilityRuntime!.responseWindows[0]!;
      expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
    }
    const actor=room.state.players.find(p=>p.servantCardId===VALKYRIE)!;
    const color=room.state.players.find(p=>p.id!==actor.id)!;
    const own=room.state.cards.filter(c=>c.ownerPlayerId===actor.id);
    const h=own.find(c=>c.definitionId===HILDR)!;
    const t=own.find(c=>c.definitionId===THRUD)!;
    const basic=own.find(c=>c.zone==='hand'&&pack.cards[c.definitionId]!.cardType==='basic_attack')!;
    // Seed only the previous-turn disposition. Today's plays, choice, closure and return are real.
    h.zone='hand';h.visibility={scope:'owner_only',ownerPlayerId:actor.id};
    t.zone=zone;t.visibility={scope:'public'};
    advanceAbilityPhase(room.state,'action',room.state.round.roundNumber);
    actor.mana=16;actor.locationId='miyama_town';room.state.round.prioritySeat=actor.seat;
    room.state.currentSituationModifiers=[];room.state.eventPlacements=[];
    initializeActionTurns(room.state);
    const send=(command:Parameters<typeof room.dispatchPlayerAction>[1])=>{
      const out=room.dispatchPlayerAction(actor.id,command);
      expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
    };
    send({type:'skip_normal_move'});
    for(const c of [h,basic])send({type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
    send({type:'confirm_staged_attack'});
    send({type:'activate_ability',cardInstanceId:h.instanceId,abilityId:HILDR+'.close-and-recall'});
    const stage=room.getPlayerView(actor.id).pendingDecision!;
    const option=stage.candidates.find(c=>c===zone||c.endsWith(':'+zone));
    expect(option,JSON.stringify(stage.candidates)).toBeDefined();
    send({type:'choose_target',decisionId:stage.id,selectedIds:[option!]});
    room=restoreMatchSession(room.serializeSession(),opt);
    const choice=room.getPlayerView(actor.id).pendingDecision!;
    expect(choice.candidates).toEqual([t.instanceId]);
    expect(room.getPlayerView(color.id).pendingDecision).toBeUndefined();
    expect(room.getClientProjection('spectator').interactionWindows.some(w=>w.id===choice.id)).toBe(false);
    expect(room.dispatchPlayerAction(color.id,{type:'choose_target',decisionId:choice.id,selectedIds:[t.instanceId]}).ok).toBe(false);
    send({type:'choose_target',decisionId:choice.id,selectedIds:[t.instanceId]});
    const restored=restoreMatchSession(room.serializeSession(),opt);
    expect(restored.state.cards.find(c=>c.instanceId===t.instanceId)).toMatchObject({zone:'hand',ownerPlayerId:actor.id});
    expect(restored.state.abilityRuntime!.cardState[h.instanceId]).toMatchObject({active:false,faceDown:true});
    expect(restored.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:choice.id,selectedIds:[t.instanceId]}).ok).toBe(false);
  }finally{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');}
});
