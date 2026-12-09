
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';

const raw=JSON.parse(readFileSync(new URL('./servant.jaguarman.pilot.json',import.meta.url),'utf8'));
const claw=raw.cards[2], pull=claw.abilities[1].id, penalty=claw.abilities[2].id;
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'b4-claw',persistenceScope:'b4:claw'};
const use={type:'activate_ability',cardInstanceId:'claw',abilityId:pull} as const;
type Match=ReturnType<typeof createMatchSession>;
type Act=Parameters<Match['dispatchPlayerAction']>[1];
const must=(m:Match,a:Act,p='p1')=>{const r=m.dispatchPlayerAction(p,a);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
function board(){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack,loaded=loadAuthoringJson(raw);
 expect(loaded.report).toEqual([]);
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players[0]!.servantCardId=raw.id;
 s.players.forEach(p=>{p.locationId='magic_workshop';p.vp=10;});
 s.players[0]!.mana=10;s.players[0]!.locationId='shinto';
 const from=s.map.locations.find(l=>l.tags.includes('battlefield')&&l.id!=='shinto'&&l.movementLinks.includes('shinto'))!.id;
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['hand','skill','attack_area','field'].includes(c.zone));
 s.cards.push(...[['claw',claw.id,'skill'],['pair','basic.luck','hand']].map(([instanceId,definitionId,zone])=>
  ({instanceId:instanceId!,definitionId:definitionId!,zone:zone!,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only' as const,ownerPlayerId:'p1'}})));
 const basic=base.cards['card.cardq1']!;
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards,
  'fixture.power12':{...basic,id:'fixture.power12',cardFace:{...basic.cardFace,basePower:12},abilities:[]}},
  characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 return {m,from};
}
function play(m:Match){
 must(m,{type:'skip_normal_move'});
 must(m,{type:'stage_attack_card',cardInstanceId:'claw'});
 must(m,{type:'stage_attack_card',cardInstanceId:'pair'});
 must(m,{type:'confirm_staged_attack'});
 expect(m.state.abilityRuntime!.cardState.claw?.paidManaOnPlay).toBe(5);
 expect(m.state.abilityRuntime!.revealedServants).toContain('p1');
}
it.each([true,false])('native pull is optional, private, and does not charge again (%s)',accept=>{
 const {m,from}=board();
 m.state.players[1]!.locationId=from;
 expect(m.dispatchPlayerAction('p1',use).ok).toBe(false);
 play(m); const mana=m.state.players[0]!.mana;
 must(m,use);
 const p=m.state.abilityRuntime!.pendingDecision!;
 expect(p.candidates).toEqual(['p2']);
 const submit={type:'choose_target',decisionId:p.id,selectedIds:accept?['p2']:[]} as const;
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 expect(restored.dispatchPlayerAction('p2',{...submit,selectedIds:['p2']}).ok).toBe(false);
 expect(restored.dispatchPlayerAction('p1',{...submit,selectedIds:['p3']}).ok).toBe(false);
 must(restored,{...submit,selectedIds:[...submit.selectedIds]});
 expect(restored.state.players[1]!.locationId).toBe(accept?'shinto':from);
 expect(restored.state.players[0]!.locationId).toBe('shinto');
 expect(restored.state.players[0]!.mana).toBe(mana);
 expect(restored.dispatchPlayerAction('p1',use).ok).toBe(false);
});
it('does not pull a target engaged at the adjacent field, including a selection that became stale',()=>{
 const {m,from}=board();
 m.state.players[1]!.locationId=from;m.state.players[2]!.locationId=from;
 play(m);
 expect(m.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(use));
 m.state.players[2]!.locationId='magic_workshop';
 must(m,use);
 const id=m.state.abilityRuntime!.pendingDecision!.id;
 m.state.players[2]!.locationId=from;
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:id,selectedIds:['p2']}).ok).toBe(false);
 expect(m.state.players[1]!.locationId).toBe(from);
});
it.each([true,false])('terminal VP requires active Claw and uses co-participants strictly below 12 (%s)',played=>{
 const {m,from}=board();
 if(played) play(m);
 const s=m.state;
 s.players[1]!.locationId='shinto'; s.players[2]!.locationId='shinto'; s.players[3]!.locationId=from;
 s.cards.push({instanceId:'twelve',definitionId:'fixture.power12',zone:'attack_area',ownerPlayerId:'p3',controllerPlayerId:'p3',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState.twelve={active:true,faceDown:false,playedRound:1};
 const gamePhase='battle-phase:1',terminal=gamePhase+':after_battle_ended';
 processAbilityEvent(s,{type:'after_battle_ended',id:'unrelated-terminal',battlePhaseResolutionId:gamePhase});
 expect(s.abilityRuntime!.events.some(e=>e.abilityId===penalty)).toBe(false);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 for(let i=0;i<28&&m.state.round.activePhase==='battle';i++){
  const r=m.passPriority(m.projectToClientState().priorityPlayerId!); expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 }
 const facts=Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(x=>x.battlefieldId==='shinto')!;
 expect(facts.battleParticipantPowers).toMatchObject({p2:0,p3:12});
 const losses=(x:Match)=>x.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.abilityId===penalty);
 expect(losses(m).map(e=>[e.playerId,e.delta,e.triggerEventId])).toEqual(played?[['p2',-2,terminal]]:[]);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 processAbilityEvent(restored.state,{type:'after_battle_ended',id:terminal,battlePhaseResolutionId:gamePhase,resultIds:[facts.resultId]});
 expect(losses(restored)).toEqual(losses(m));
});
it('rejects non-exact reuse of either reserved route',()=>{
 for(const [i,key,value] of [[1,'to','shinto'],[2,'amount',-3]] as const){
  const bad=structuredClone(raw);bad.cards[2].abilities[i].effects[0][key]=value;
  expect(loadAuthoringJson(bad).report).not.toEqual([]);
 }
});

it('the winning opponent at 11 also loses VP, with no VP transfer to Jaguarman',()=>{
 const {m}=board();play(m);
 const s=m.state;
 s.players[1]!.locationId='shinto';
 // Put the source below 11 in this settlement fixture without closing it.
 s.abilityRuntime!.pack.cards[claw.id]!.cardFace.basePower=1;
 const high=s.abilityRuntime!.pack.cards['fixture.power12']!;
 high.cardFace.basePower=11;
 s.cards.push({instanceId:'eleven',definitionId:high.id,zone:'attack_area',ownerPlayerId:'p2',controllerPlayerId:'p2',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState.eleven={active:true,faceDown:false,playedRound:1};
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 for(let i=0;i<28&&m.state.round.activePhase==='battle';i++){
  const r=m.passPriority(m.projectToClientState().priorityPlayerId!);
  expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 }
 const f=Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(x=>x.battlefieldId==='shinto')!;
 expect(f.winners).toEqual(['p2']);expect(f.battleParticipantPowers?.p2).toBe(11);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.abilityId===penalty)
  .map(e=>[e.playerId,e.delta])).toEqual([['p2',-2]]);
});

it('adjacency is one edge in either direction even when the normal move arrow is one-way',()=>{
 const {m}=board(),s=m.state;
 const field=s.map.locations.find(l=>l.id==='shinto')!;
 const other=s.map.locations.find(l=>field.movementLinks.includes(l.id)&&!l.movementLinks.includes(field.id))!;
 expect(other).toBeDefined();
 s.players[1]!.locationId=other.id;
 play(m);must(m,use);
 const pending=m.state.abilityRuntime!.pendingDecision!;
 expect(pending.candidates).toContain('p2');
 must(m,{type:'choose_target',decisionId:pending.id,selectedIds:['p2']});
 expect(m.state.players[1]!.locationId).toBe(field.id);
});
