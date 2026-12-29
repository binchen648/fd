import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAuthoringJson } from '../../src/ability/loader';
import { initializeAbilityRuntime } from '../../src/ability/interpreter';
import { createSeededGameState } from '../../src/tools/seeded-state';
import {
  ROMULUS_DISARM, ROMULUS_ROME, hasRome, disarmedByRomulus,
  establishRome, establishRomulusDisarm, pruneRomulusDisarm, allOpponentsAreRome, observeRomulusNativeEntry, observeRomulusWinSource,
} from '../../src/ability/romulus-state';
import { statusesOf } from '../../src/ability/status';
import { isRomulusCapability } from '../../src/ability/romulus-contract';

function setup() {
  const archive = JSON.parse(readFileSync('data/authoring/servants/servant.romulus.playtest.json','utf8'));
  const s = createSeededGameState();
  s.round.activePhase='action';
  s.players[0]!.servantCardId = 'servant.romulus';
  s.players.forEach(p => { p.locationId = 'miyama_town'; });
  s.cards = [];
  const pack = loadAuthoringJson(archive);
  initializeAbilityRuntime(s, pack);
  for (const skill of [1, 2]) {
    const id = 'p1-servant.romulus.skill.sc-romulus-' + skill;
    s.cards.push({instanceId:id,definitionId:id.slice(3),ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
    s.abilityRuntime!.cardState[id] = {active:true,faceDown:false,playedRound:1};
  }
  return s;
}
const S1='p1-servant.romulus.skill.sc-romulus-1', S2='p1-servant.romulus.skill.sc-romulus-2';
function entry(s:ReturnType<typeof setup>,id:string) {
  s.log.push({type:'movement',message:id,payload:{playerId:'p2',from:'shinto',to:'miyama_town',roundNumber:s.round.roundNumber}});
  s.abilityRuntime!.processedEvents.push(id);
  observeRomulusNativeEntry(s,{id,type:'after_controller_enters_location',playerId:'p2',locationId:'miyama_town',locationChanged:true});
  return establishRomulusDisarm(s,S1,'p2',id,'miyama_town');
}

describe('Romulus isolated status contract (not production admission)',()=>{
  it('fails closed on extra raw/compiled fields and nested privileged nodes',()=>{
    const path='data/authoring/servants/servant.romulus.playtest.json';
    const archive=JSON.parse(readFileSync(path,'utf8'));
    const raw=archive.cards[0].abilities[0];
    expect(isRomulusCapability(archive.cards[0].id,raw,'authoring')).toBe(true);
    const compiled=loadAuthoringJson(archive).cards[archive.cards[0].id]!.abilities[0]!;
    expect(isRomulusCapability(archive.cards[0].id,compiled)).toBe(true);
    for(const mutate of [
      (a:any)=>{a.unknownTopLevel=true;},(a:any)=>{a.execution.unknown=true;},
      (a:any)=>{a.responseWindow.hidden=true;},(a:any)=>{a.conditions[0].unknown=true;},
      (a:any)=>{a.effects[0].extra={type:'adjust_mana',amount:100};},
    ]){
      const bad=structuredClone(archive);mutate(bad.cards[0].abilities[0]);
      expect(loadAuthoringJson(bad).report.some(x=>x.abilityId===raw.id)).toBe(true);
      const runtime=structuredClone(compiled);mutate(runtime);
      expect(isRomulusCapability(archive.cards[0].id,runtime)).toBe(false);
    }
    const nested=structuredClone(archive);nested.cards[0].abilities[0].id='fixture.inert';
    nested.cards[0].abilities[0].effects=[{type:'adjust_mana',amount:1,extra:{type:'romulus_disarm_entering_opponent'}}];
    expect(loadAuthoringJson(nested).report.length).toBeGreaterThan(0);
  });
  it('same battlefield movement grants disarm, leaving or closing clears irrevocably, round expiry fails closed',()=>{
    const s=setup();
    expect(entry(s,'entry-1')).toBe(true);
    expect(disarmedByRomulus(s,'p2')).toBe(true);
    expect(statusesOf(s).filter(x=>x.id===ROMULUS_DISARM)).toHaveLength(1);
    s.players[1]!.locationId='shinto';
    pruneRomulusDisarm(s);
    s.players[1]!.locationId='miyama_town';
    expect(disarmedByRomulus(s,'p2')).toBe(false);
    expect(entry(s,'entry-2')).toBe(true);
    s.abilityRuntime!.cardState[S1]!.active=false;
    pruneRomulusDisarm(s);
    s.abilityRuntime!.cardState[S1]!.active=true;
    expect(disarmedByRomulus(s,'p2')).toBe(false);
    expect(entry(s,'entry-3')).toBe(true);
    s.round.roundNumber=2;
    expect(disarmedByRomulus(s,'p2')).toBe(false);
  });
  it('Roma needs a trusted victory receipt, stays after closing, and solo is not all opponents',()=>{
    const s=setup();
    s.round.activePhase='battle';
    const proof={battleId:'battle-phase:1:battle:miyama_town:1',battlePhaseResolutionId:'battle-phase:1',battlefieldId:'miyama_town',resultId:'battle-phase:1:battle:miyama_town:1:result',winners:['p1'],loserIds:['p2'],battleParticipantIds:['p1','p2'],battleEventPrintedVp:[]};
    expect(establishRome(s,S2,'p2',proof.resultId+':win:p1')).toBe(false);
    s.abilityRuntime!.trustedBattleResultSnapshots![proof.resultId]=proof;
    s.abilityRuntime!.processedEvents.push(proof.resultId+':win:p1');
    observeRomulusWinSource(s,S2,proof.resultId+':win:p1');
    expect(establishRome(s,S2,'p2',proof.resultId+':win:p1')).toBe(true);
    expect(hasRome(s,'p2')).toBe(true);
    expect(entry(s,'entry-4')).toBe(false);
    expect(allOpponentsAreRome(s,'p1',['p1'])).toBe(false);
    expect(allOpponentsAreRome(s,'p1',['p1','p2'])).toBe(true);
    expect(allOpponentsAreRome(s,'p1',['p1','p2','p3'])).toBe(false);
    s.abilityRuntime!.cardState[S2]!.active=false;
    s.round.roundNumber=2;
    expect(hasRome(s,'p2')).toBe(true);
    expect(statusesOf(s).filter(x=>x.id===ROMULUS_ROME)).toHaveLength(1);
  });
});
