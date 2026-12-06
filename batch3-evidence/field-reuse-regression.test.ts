import {it,vi} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileLoadedPlaytestPack, loadPlaytestContentPack, validateLoadedPlaytestPack} from '../packages/content/src/playtest-pack-loader';
import {compileExecutableCardPack} from '../packages/rules/src/ability/executable-card-pack';
import {advanceAbilityPhase, dispatchAbilityCommand, initializeAbilityRuntime, initializeActionTurns, processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {hasPlayerStatus} from '../packages/rules/src/ability/status';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import type {GameState} from '../packages/rules/src/schema/game';
import type {AbilityEvent} from '../packages/rules/src/ability/types';

function load(file:string, id:string) {
 const archive=JSON.parse(readFileSync('batch3-evidence/'+file+'.json','utf8'));
 const bow=(archive.cards ?? archive.skillCards).find((c:{id:string})=>c.id===id);
 assert(bow,id);
 const pack=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:id.split('.skill.')[0],cards:[bow]});
 assert.deepEqual(pack.report,[]);
 return pack;
}
const robin='servant.robin.skill.sc-robin-3', cu='servant.cu.skill.sc-cu-3';
function setup(file:string,id:string,backup=false) {
 const s=createSeededGameState({activeSeats:[1,2,3,4,5,6,7]});
 s.cards=[];s.round.activePhase='battle';s.round.roundNumber=5;s.round.prioritySeat=1;
 for(const p of s.players){p.locationId=['p1','p2','p3'].includes(p.id)?'shinto':'miyama_town';p.vp=5;p.mana=12;}
 s.players[0]!.servantCardId=id.split('.skill.')[0]!;
 initializeAbilityRuntime(s,load(file,id),{seed:54});
 for (const instanceId of backup?['source','source-b']:['source']) {
  s.cards.push({instanceId,definitionId:id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:5};
 }
 return s;
}
function fire(s:GameState,source='source'){
 const res=dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:source,abilityId:'sc-robin-3.poison'});
 assert(res.ok,JSON.stringify(res));
}
const defeats=(s:GameState)=>(s.abilityRuntime?.effectDefeats ?? []).flatMap(e=>e.targetPlayerIds).sort();
it('Robin status lifecycle',()=>{
 let s=setup('robin-source-bound',robin,true);fire(s);
 assert(hasPlayerStatus(s,'p2','poisoned'));assert(hasPlayerStatus(s,'p3','poisoned'));
 assert(!hasPlayerStatus(s,'p4','poisoned'));assert.deepEqual(defeats(s),[]);
 // A copy changes the battlefield composition before the second activation.
 s=structuredClone(s);
 s.cards.find(c=>c.instanceId==='source')!.zone='discard';
 s.players.find(p=>p.id==='p3')!.locationId='miyama_town';
 s.players.find(p=>p.id==='p4')!.locationId='shinto';
 fire(s,'source-b');
 assert.deepEqual(defeats(s),['p2']);
 assert(hasPlayerStatus(s,'p3','poisoned'));assert(hasPlayerStatus(s,'p4','poisoned'));
 advanceAbilityPhase(s,'round_start',6);assert(hasPlayerStatus(s,'p3','poisoned'));
 advanceAbilityPhase(s,'round_start',7);assert(!hasPlayerStatus(s,'p3','poisoned'));
 console.log('PASS Robin: both opponents poisoned, old poison only defeated, source close/move preserved, expires after next round.');
});
it('Robin respects opponent immunity separately from immunity to being defeated',()=>{
 const s=setup('robin-source-bound',robin,true);
 s.abilityRuntime!.ongoingEffects.push({
  id:'test-opponent-immunity',sourceCardId:'source',abilityId:'fixture',controllerId:'p2',
  starts:'immediate',duration:'this_round',startRound:5,expiresAtRound:6,cleanup:'',
  sourceMustRemainActive:false,publicZones:[],
  ruleModifiers:[{controllerId:'p2',sourceCardId:'source',definition:{rule:'opponent_ability_effects',operation:'ignore',scope:{subject:'controller'}}}]
 });
 fire(s);
 assert(!hasPlayerStatus(s,'p2','poisoned'));
 assert(hasPlayerStatus(s,'p3','poisoned'));
 s.abilityRuntime!.effectDefeatImmunityRoundByPlayer={p3:5};
 fire(s,'source-b');
 assert.deepEqual(defeats(s),[]);
 assert(hasPlayerStatus(s,'p3','poisoned'));
});
function terminal(s:GameState,won:boolean){
 const event:AbilityEvent={id:'battle-phase:5:after_battle_ended',type:'after_battle_ended',battlePhaseResolutionId:'battle-phase:5',
 battleParticipantIds:['p1','p2','p3','p4','p5'],
 battleOutcomes:[{battlefieldId:'shinto',participantPlayerIds:['p1','p2','p3'],winnerPlayerIds:won?['p1','p2']:['p2']},
 {battlefieldId:'miyama_town',participantPlayerIds:['p4','p5'],winnerPlayerIds:['p4']}]};
 s.abilityRuntime!.pendingBattleTerminalEvent=event;
 return event;
}
it('Cu frozen outcomes',()=>{
for (const won of [true,false]) {
 const s=setup('cu-terminal-pilot',cu);
 s.players.find(p=>p.id==='p2')!.vp=1;
 s.players.find(p=>p.id==='p1')!.locationId='miyama_town';
 s.players.find(p=>p.id==='p2')!.locationId='miyama_town';
 s.players.find(p=>p.id==='p4')!.locationId='shinto';
 const e=terminal(s,won); processAbilityEvent(s,e);
 assert.deepEqual(s.players.map(p=>p.vp),[7,won?0:1,won?3:5,5,5,5,5]);
 processAbilityEvent(s,e);
 assert.equal(s.players[0]!.vp,7);
}
{
 const s=setup('cu-terminal-pilot',cu);
 processAbilityEvent(s,{id:'fake',type:'after_battle_ended'});
 assert.equal(s.players[0]!.vp,5);
}
console.log('PASS Cu: frozen win/tie and loss after displacement, floor and unrelated seat, duplicate event, missing terminal.');
});

const workspaceRoot=process.cwd();
const rawLibrary=loadPlaytestContentPack(resolve(workspaceRoot,'batch3-evidence/preflight/medusa-with-seventeen-pilot.json'),{workspaceRoot});
const issues=validateLoadedPlaytestPack(rawLibrary,{workspaceRoot,sourceAssetValidation:'metadata_only'});
assert(!issues.some(i=>i.blocking));
const {library: compiledLibrary}=compileLoadedPlaytestPack(rawLibrary,issues);
const library={...compiledLibrary,rules:compileExecutableCardPack(compiledLibrary)};
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
async function actual(id:string) {
 const api=await import('../packages/rules/src/match-session');
 const hero=id.split('.skill.')[0]!;
 const other=hero==='servant.robin'?'servant.cu':'servant.robin';
 const m=api.createMatchSession({seed:18473,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingServantIds:[hero,other,'servant.mordred','servant.atalanta','servant.enkidu','servant.gil','servant.boudica']});
 const s=m.state,p=s.players.find(x=>x.servantCardId===hero)!;
 const a=s.players.find(x=>x.id!==p.id)!;
 const b=s.players.find(x=>x.id!==p.id&&x.id!==a.id)!;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening;delete mode.matchReveal;
 s.round.activePhase='action';s.round.prioritySeat=p.seat;s.round.startingSeat=p.seat;
 for(const q of s.players){q.locationId=[p.id,a.id,b.id].includes(q.id)?'shinto':'miyama_town';q.mana=12;q.vp=8;}
 s.eventPlacements=[];s.currentSituationModifiers=[];
 const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===id)!;
 const pack=s.abilityRuntime!.pack;
 const companion=s.cards.find(c=>c.ownerPlayerId===p.id&&['deck','hand'].includes(c.zone) &&
    pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 assert(source); assert(companion);
 companion.zone='hand';companion.visibility={scope:'owner_only',ownerPlayerId:p.id};
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,pack);
 initializeActionTurns(s);
 const must=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction(p.id,c);assert(r.ok,JSON.stringify(r.rejection));
 };
 must({type:'skip_normal_move'});
 must({type:'stage_attack_card',cardInstanceId:source.instanceId});
 must({type:'stage_attack_card',cardInstanceId:companion.instanceId});
 must({type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=p.seat;
 return {api,m,s,p,a,b,source,must};
}
it('compiled Robin: native play, two recipient statuses, restore and invalid recipient rejection',async()=>{
 const {api,m,p,a,b,source,must}=await actual(robin);
 must({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-robin-3.poison'});
 const snap=m.serializeSession();
 const restored=api.restoreMatchSession(snap);
 assert(hasPlayerStatus(restored.state,a.id,'poisoned'));
 assert(hasPlayerStatus(restored.state,b.id,'poisoned'));
 assert(!hasPlayerStatus(restored.state,p.id,'poisoned'));
 const broken=structuredClone(snap);
 const statuses=(broken.state as GameState & {activeStatuses:Array<{targetPlayerId:string}>}).activeStatuses;
 statuses[0]!.targetPlayerId='NOT_A_PLAYER';
 assert.throws(()=>api.restoreMatchSession(broken));
});
it('compiled Cu: native seven-seat battle terminal settles and restores',async()=>{
 const {api,m,s,p,a,b}=await actual(cu);
 for(let i=0;i<25&&m.state.round.activePhase==='battle';i++){
  const priority=m.projectToClientState().priorityPlayerId;
  assert(priority);
  const result=m.passPriority(priority);assert(result.ok,JSON.stringify(result.rejection));
 }
 const events=s.abilityRuntime!.events.filter(e=>e.type==='effect_resolved' && e.abilityId==='sc-cu-3.gouging-soaring-spear');
 assert.equal(events.length,2,JSON.stringify(s.abilityRuntime!.events.slice(-8)));
 const restored=api.restoreMatchSession(m.serializeSession());
 assert.deepEqual(restored.state.players.map(q=>q.vp),m.state.players.map(q=>q.vp));
 assert(m.state.players.find(x=>x.id===p.id)!.vp>8);
 assert(m.state.players.find(x=>x.id===a.id)!.vp<8);
 assert(m.state.players.find(x=>x.id===b.id)!.vp<8);
});
