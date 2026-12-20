import { afterEach, expect, it, vi } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import type { MatchSession } from '../../src/match-session';
import type { GameState } from '../../src/schema/game';
import original from '../../../../data/authoring/masters/master.shirou-emiya.json';

const master='master.shirou-emiya', seal=master+'.command-spell', owner='p1';
const swords='card.derived.master.shirou-emiya.ganjiang-moye';
const seven=['p1','p2','p3','p4','p5','p6','p7'];
const power='command-spell.power-victory';
type TestHooks={
  queuePostScoringBattleEvents(results:GameState['battleResults'],logs:GameState['log'],remainders:Map<number,Map<string,0|1>>):void;
  flushPostScoringBattleEvents():void;
  finishBattleRound():void;
};
const player=(s:MatchSession)=>s.state.players.find(p=>p.id===owner)!;
const reward=(s:MatchSession)=>s.state.abilityRuntime!.events.filter(e=>e.type==='command_spell_victory_reward'&&e.playerId===owner);
const packPath='../../../../data/generated/fd-playtest-v1.content-library.json';
afterEach(()=>{vi.doUnmock(packPath);vi.resetModules();});

it.each([[true,8],[false,4]] as const)('ordinary Shirou printed=%s: genuine payment and two trusted results, no duplicate signed rewards', async (authored,expected)=>{
  const manifest='data/packs/fd-playtest-v1/pack.json';
  const lib=compileLoadedPlaytestPack(loadPlaytestContentPack(manifest,{workspaceRoot:process.cwd()})).library;
  expect(lib.masters.length).toBeGreaterThanOrEqual(31);
  const idx=lib.rules.archives.findIndex(a=>a.id===master);
  expect(idx).toBeGreaterThanOrEqual(0);
  expect(lib.rules.archives.filter(a=>a.id===master)).toHaveLength(1);
  const archive=structuredClone(original);
  if(!authored) archive.cards=archive.cards.filter(c=>c.id!==seal);
  lib.rules.archives[idx]=archive as unknown as typeof lib.rules.archives[number];
  const rules=compileExecutableCardPack(lib);
  if(authored){
    expect(rules.sourceMap[seal]).toMatchObject({archiveId:master});
    expect(rules.fallbackCommandSpells[master]).toBeUndefined();
  }else{
    expect(rules.sourceMap[seal]).toBeUndefined();
    expect(rules.fallbackCommandSpells[master]).toBe(seal);
  }
  vi.doMock(packPath,()=>({default:{...lib,rules}}));
  const kernel=await import('../../src/match-session');
  const { resolveBattlefield }=await import('../../src/core/combat-resolver');
  const { applyBattleScoring }=await import('../../src/core/scoring-resolver');
  const { processAbilityEvent }=await import('../../src/ability/interpreter');
  const auth={persistenceSecret:'only-local-test',persistenceScope:'shirou-printed-seal-'+authored};
  let session=kernel.createMatchSession({seed:20260905,eventPoolId:'event-set.midsummer',...auth,
    startingMasterIds:[master,'master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.caren'],
    startingServantIds:['servant.xiangyu','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    humanPlayerIds:seven,preserveRosterOrder:true});
  expect(session.pairings).toHaveLength(7);
  expect(session.pairings[0]?.master.id).toBe(master);
  const initialSwords=session.state.cards.filter(c=>c.definitionId===swords&&c.ownerPlayerId===owner);
  expect(initialSwords).toMatchObject([{zone:'skill',controllerPlayerId:owner}]);
  const isOwnNativeSeal=(s:MatchSession)=>s.state.cards.filter(c=>c.definitionId===seal&&c.ownerPlayerId===owner);
  expect(isOwnNativeSeal(session)).toMatchObject([{instanceId:owner+'-'+seal,zone:'skill',controllerPlayerId:owner}]);
  const restore=(s:MatchSession)=>kernel.restoreMatchSession(JSON.parse(JSON.stringify(s.serializeSession())),auth,true,'parsed_http_json');
  let commands=0;
  const dispatch=(id:string,c:Parameters<MatchSession['dispatchPlayerAction']>[1])=>{
    commands++;const r=session.dispatchPlayerAction(id,c);expect(r.ok,JSON.stringify({id,c,rejection:r.rejection})).toBe(true);
  };
  const pass=(id:string)=>{commands++;const r=session.passPriority(id);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
  for(let i=0;i<42;i++){
    const {phase,priorityPlayerId:actor}=session.getClientProjection(owner);
    if(phase==='battle')break;
    const view=session.getPlayerView(actor);
    const next=view.legalActions.find(c=>c.type==='choose_target');
    const decline=view.legalActions.find(c=>c.type==='decline_this_window');
    if(next){dispatch(actor,{type:'choose_target',decisionId:next.decisionId,selectedIds:next.candidates.slice(0,next.min)});continue;}
    if(decline){dispatch(actor,decline);continue;}
    if(phase==='advance'){
      const target=actor==='p1'||actor==='p2'||actor==='p3'?'shinto':'recon';
      const available=session.legalDeploymentActions(actor).filter(a=>a.type==='deploy_player');
      const action=available.find(a=>a.locationId===target)??available.find(a=>a.locationId==='miyama_town');
      expect(action).toBeDefined();dispatch(actor,action!);
      if(session.getClientProjection(owner).priorityPlayerId!==actor||session.state.round.activePhase!=='advance')continue;
    }
    if(phase==='action'){
      dispatch(actor,{type:'skip_normal_move'});
      if(actor===owner&&authored){
        const fork=restore(session);
        const v=()=>fork.getPlayerView(owner).legalActions;
        const plus=v().find(c=>c.type==='activate_ability'&&c.abilityId==='command-spell.gain-mana');
        expect(plus).toMatchObject({cardInstanceId:owner+'-'+seal});
        const before=player(fork).mana, tokens=player(fork).commandSpells;
        expect(fork.dispatchPlayerAction(owner,plus!).ok).toBe(true);
        expect(player(fork)).toMatchObject({mana:before+4,commandSpells:tokens-1,locationId:'shinto'});
        const beforeMoving=player(fork).mana;
        expect(fork.state.players.find(p=>p.id==='p2')?.locationId).toBe('shinto');
        const move=v().find(c=>c.type==='activate_ability'&&c.abilityId==='command-spell.free-move');
        expect(move).toMatchObject({cardInstanceId:owner+'-'+seal});
        expect(fork.dispatchPlayerAction(owner,move!).ok).toBe(true);
        const destination=fork.getPlayerView(owner).pendingDecision;
        expect(destination?.candidates).toContain('miyama_town');
        expect(fork.dispatchPlayerAction(owner,{type:'choose_target',decisionId:destination!.id,selectedIds:['miyama_town']}).ok).toBe(true);
        expect(player(fork)).toMatchObject({locationId:'miyama_town',mana:beforeMoving,commandSpells:tokens-2});
        const continued=restore(fork);
        expect(player(continued)).toMatchObject({locationId:'miyama_town',mana:beforeMoving,commandSpells:tokens-2});
      }
      for(const faceDown of [false,true]){
        const v=session.getPlayerView(actor);
        const a=v.legalActions.find(c=>c.type==='stage_attack_card'&&Boolean(c.faceDown)===faceDown&&
          v.cards.some(own=>own.instanceId===c.cardInstanceId&&own.zone==='hand'));
        expect(a).toBeDefined();dispatch(actor,a!);
      }
      dispatch(actor,{type:'confirm_staged_attack'});
      if(actor===owner){
        const get=()=>session.getPlayerView(owner).legalActions;
        expect(get().some(a=>a.type==='activate_ability'&&a.abilityId==='command-spell.gain-mana')).toBe(true);
        const seals=player(session).commandSpells;
        for(let n=0;n<2;n++){
          const a=get().find(c=>c.type==='activate_ability'&&c.abilityId===power);
          expect(a).toMatchObject({cardInstanceId:owner+'-'+seal});dispatch(owner,a!);
        }
        expect(player(session).commandSpells).toBe(seals-2);

      }
    }
    pass(actor);
  }
  expect(session.state.round.activePhase).toBe('battle');
  const battles=['p2','p3'].map(opponent=>{
    const fork=structuredClone(session.state);
    fork.eventPlacements=[];fork.currentSituationModifiers=[];
    for(const p of fork.players)p.locationId=p.id===owner||p.id===opponent?'shinto':'recon';
    for(const c of fork.cards)if(c.controllerPlayerId===owner&&c.zone==='attack_area'){
      const native=fork.abilityRuntime!.cardState[c.instanceId]!;
      native.permanentPowerBonus=(native.permanentPowerBonus??0)+25;
    }
    const final=resolveBattlefield(fork,{battlefieldId:'shinto',revealHiddenEvents:true}).nextState.battleResults;
    expect(final).toHaveLength(1);
    expect(final[0]?.winnerPlayerIds).toEqual([owner]);
    expect(final[0]?.participantBreakdowns?.find(p=>p.playerId===owner)?.modifiers
      .filter(m=>m.label===owner+'-'+seal+'.total_power').map(m=>m.value)).toEqual([2,2]);
    return final[0]!;
  });
  session.state.battleResults=battles;
  const logSize=session.state.log.length;
  Object.assign(session.state,applyBattleScoring(session.state).nextState);
  const ordinary=player(session).vp;
  (session as unknown as TestHooks).queuePostScoringBattleEvents(battles,session.state.log.slice(logSize),new Map());
  const result=()=>session.state.abilityRuntime!.pendingPostBattleEvents!.filter(e=>e.type==='after_battle_result_determined');
  expect(new Set(result().map(e=>e.battleId)).size).toBe(2);
  session=restore(session);
  const outcomes=result();
  (session as unknown as TestHooks).flushPostScoringBattleEvents();
  expect(player(session).vp-ordinary).toBe(expected);
  expect(reward(session).map(e=>e.delta)).toEqual(Array(expected/2).fill(2));
  if(authored)expect(new Set(reward(session).map(e=>e.battleId))).toEqual(new Set(outcomes.map(e=>e.battleId)));
  session=restore(session);
  for(const event of outcomes)processAbilityEvent(session.state,event);
  expect(player(session).vp-ordinary).toBe(expected);
  expect(reward(session)).toHaveLength(expected/2);
  const remaining=player(session).commandSpells;
  (session as unknown as TestHooks).finishBattleRound();
  expect(player(session).commandSpells).toBe(remaining);
  expect(session.state.cards.filter(c=>c.definitionId===swords&&c.ownerPlayerId===owner)).toMatchObject(initialSwords);
  console.log(JSON.stringify({authored,commands,pairedSword:initialSwords.length,paid:2,results:outcomes.length,bonus:expected,manaMoveSignedBranch:authored,replayed:false}));
},75_000);
