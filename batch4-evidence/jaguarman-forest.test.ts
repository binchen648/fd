import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,calculateCardPower,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent,processAbilitySystemEvent} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
const raw=JSON.parse(readFileSync(new URL('./jaguarman-forest.partial.json',import.meta.url),'utf8'));
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-forest',persistenceScope:'batch4:forest'};
const id=raw.cards[0].id, ability=raw.cards[0].abilities[0].id;
function board(){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack, loaded=loadAuthoringJson(raw);
 expect(loaded.report).toEqual([]);
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.players[0]!.servantCardId=raw.id;s.players[0]!.mana=12;
 s.players.forEach(p=>{p.locationId='magic_workshop';});
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['hand','skill','attack_area','field'].includes(c.zone));
 s.cards.push({instanceId:'forest',definitionId:id,zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);return m;
}
it.each([false,true])('the native paid move into Recon offers its owner a free optional join (%s)',accept=>{
 let m=board();
 const got=m.dispatchPlayerAction('p1',{type:'normal_move',locationId:'recon'});expect(got.ok,JSON.stringify(got.rejection)).toBe(true);
 const getWindow=()=>m.state.abilityRuntime!.responseWindows.find(w=>w.choices.some(e=>e.abilityId===ability))??m.state.abilityRuntime!.responseWindows[0];
 const win=getWindow();expect(win).toBeDefined();
 const available=m.getPlayerView('p1').legalActions.find(a=>a.type==='resolve_response'&&'abilityId' in a&&a.abilityId===ability);
 expect(available).toBeDefined();
 const mana=m.state.players[0]!.mana;
 m=restoreMatchSession(m.serializeSession(),cfg);
 expect(m.dispatchPlayerAction('p2',available!).ok).toBe(false);
 const r=m.dispatchPlayerAction('p1',accept?available!:{type:'decline_this_window',windowId:win!.id});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 expect(m.state.cards.find(c=>c.instanceId==='forest')?.zone).toBe(accept?'attack_area':'skill');
 expect(m.state.players[0]!.mana).toBe(mana);
 if(accept)expect(calculateCardPower(m.state,'forest').value).toBe(6);
 expect(m.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId==='forest')??false).toBe(false);
 expect(m.dispatchPlayerAction('p1',available!).ok).toBe(false);
});
it('unrelated entry, other player entering Recon, and ordinary presence do not offer Forest',()=>{
 const m=board(); const s=m.state;
 for(const [playerId,locationId] of [['p1','shinto'],['p2','recon']] as const){
  processAbilitySystemEvent(s,'forest-negative',{type:'after_controller_enters_location',playerId,locationId,locationChanged:true});
  expect(s.abilityRuntime!.responseWindows).toHaveLength(0);
 }
 expect(s.cards.find(c=>c.instanceId==='forest')?.zone).toBe('skill');
});



function activateForestForBattleFixture(m:ReturnType<typeof board>){
 const s=m.state;
 const c=s.cards.find(c=>c.instanceId==='forest')!;
 c.zone='attack_area';c.visibility={scope:'public'};
 s.abilityRuntime!.cardState.forest={active:true,faceDown:false,playedRound:0};
}
it('applies strengthened 3, not on first deployment; doubles once after movement or redeployment after color',()=>{
 let m=board();
 expect(raw.cards[0].printedText).toMatch(/^（加强）/);
 expect(raw.cards[0].cardFace.basePower).toBe(3);
 activateForestForBattleFixture(m);
 m.state.players[0]!.locationId='shinto';
 processAbilityEvent(m.state,{id:'deploy-location:1:p1',type:'after_player_deployed_to_location',playerId:'p1',locationId:'shinto'});
 expect(calculateCardPower(m.state,'forest').value).toBe(3);
 m.state.round.roundNumber=2;
 processAbilityEvent(m.state,{id:'deploy-location:2:p1',type:'after_player_deployed_to_location',playerId:'p1',locationId:'shinto'});
 expect(calculateCardPower(m.state,'forest',2).value).toBe(10);
 m.state.abilityRuntime!.movementDistanceThisRound.p1=1;
 expect(calculateCardPower(m.state,'forest',2).value).toBe(10);
 m=restoreMatchSession(m.serializeSession(),cfg);
 expect(calculateCardPower(m.state,'forest',2).value).toBe(10);
 m.state.abilityRuntime!.movementDistanceThisRound.p1=0;
 m.state.round.roundNumber=3;
 expect(calculateCardPower(m.state,'forest').value).toBe(3);
 m.state.abilityRuntime!.movementDistanceThisRound.p1=1;
 expect(calculateCardPower(m.state,'forest').value).toBe(6);
});
it.each([0,1])('real battle settlement versus %i opponent only closes with opposition',opponents=>{
 let m=board();
 activateForestForBattleFixture(m);
 m.state.players[0]!.locationId='shinto';
 if(opponents) m.state.players[1]!.locationId='shinto';
 advanceAbilityPhase(m.state,'battle');m.state.round.prioritySeat=1;
 for(let i=0;i<25&&m.state.round.activePhase==='battle';i++){
  const r=m.passPriority(m.projectToClientState().priorityPlayerId!);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 }
 const battle=Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(x=>x.battlefieldId==='shinto');
 expect(battle?.battleParticipantIds).toHaveLength(opponents+1);
 expect(m.state.cards.find(c=>c.instanceId==='forest')?.zone).toBe(opponents?'skill':'attack_area');
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='attack_closed'&&e.sourceCardId==='forest')).toHaveLength(opponents?1:0);
 m=restoreMatchSession(m.serializeSession(),cfg);
 expect(m.state.cards.find(c=>c.instanceId==='forest')?.zone).toBe(opponents?'skill':'attack_area');
});
