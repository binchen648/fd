import { applyBattleScoring } from '../../src/core/scoring-resolver';
import {createMatchSession as create,restoreMatchSession as restore} from '../../src/match-session';
import { grantMana } from '../../src/core/rule-overrides';
import { situationById, type MatchSituationDefinition } from '../../src/core/match-situations';
import { neutralActionPhaseManaAmount } from '../../src/ability/loader';
import { assignedTerrainSlotIndex, terrainBonusAt } from '../../src/core/terrain-advantage';
import {expect,it} from 'vitest';
import { advanceAbilityPhase, processAbilityEvent, resolveEffect, cardManaCost, calculateCardPower, classifyCardPlay } from '../../src/ability/interpreter';
import { listEventRuleCandidates,moveEventRuleCandidates } from '../../src/ability/event-rule';
import { projectCurrentPlayerPowerBreakdowns,resolveBattlefield } from '../../src/core/combat-resolver';
import type { MatchSession } from '../../src/match-session';

const id='event.witch_on_the_holy_night.nightfall';
const auth={persistenceSecret:'fd-nightfall-signed-test',persistenceScope:'fd-nightfall-signed-test'};
const moonCases = [
 ['close-quarters','close_quarters','力量','敏捷'],
 ['showdown','showdown','力量','魔术'],
 ['stand-firm','stand_firm','敏捷','魔术'],
] as const;
const summerCases=[
 ['cruise-date','魔术'],['ice-snow-warrior','力量'],['ice-thunder-fist','敏捷'],
] as const;
const entryCases=[
 ['happy-drive','surprise','敏捷','迅捷'],['like-a-bird','phantasmal-species','力量','力量'],['twin-tails','robin','魔术','魔术'],
] as const;

function fixture(
  scope:string,
  secondServant='servant.drake',
  startingMasterIds=['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
){
 const session=create({...auth,persistenceScope:scope,seed:73,
  startingMasterIds,
  startingServantIds:['servant.artoriac',secondServant,'servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const state=session.state;
 for(let i=0;i<12;i++){
  const rt=state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
  if(!d&&!w)break;
  const x=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
    session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(x.ok,JSON.stringify(x.rejection)).toBe(true);
 }
 state.eventPlacements=[];state.currentSituationModifiers=[];
 Object.assign(state.modeState!,{closedLocations:[],terrainAssignments:{}});
 for(const p of state.players)p.locationId=['p1','p2'].includes(p.id)?'shinto':p.id==='p3'?'miyama_town':'magic_workshop';
 advanceAbilityPhase(state,'battle');
 const rt=state.abilityRuntime!;
 const attacks:string[]=[];
 for(const playerId of ['p1','p1','p2','p3']){
  const physical=state.cards.find(c=>c.ownerPlayerId===playerId&&c.zone==='hand'&&rt.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  expect(physical).toBeTruthy();
  physical.zone='attack_area';physical.visibility={scope:'public'};
  rt.cardState[physical.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  attacks.push(physical.instanceId);
 }
 state.eventDeck.unshift(id);
 const selected=listEventRuleCandidates(state,rt.pack,['event_deck']).find(c=>c.eventCardId===id)!;
 expect(selected).toBeTruthy();
 moveEventRuleCandidates(state,rt.pack,[selected.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 expect(state.cards.some(c=>c.definitionId===id)).toBe(false);
 return {session,state,attacks};
}
const ids=['p1','p2','p3'];
const rows=(s:MatchSession['state'])=>projectCurrentPlayerPowerBreakdowns(s,ids);
const mods=(s:MatchSession['state'],p:string)=>rows(s)[p]?.modifiers.filter(m=>m.source==='event'&&m.label.startsWith(id+'.'))??[];
it('uses current true-name and battlefield, once per face-up active attack, without mutating the read',()=>{
 const {state,attacks}=fixture('nightfall-read');
 const before=rows(state);
 const rt=state.abilityRuntime!;
 expect(ids.map(p=>mods(state,p).length)).toEqual([0,0,0]);
 rt.revealedServants.push('p1','p3');
 const sameState=structuredClone(state);
 expect(mods(state,'p1').map(m=>m.value)).toEqual([-2,-2]);
 expect(rows(state).p1!.effectivePower).toBe(before.p1!.effectivePower-4);
 expect(mods(state,'p2')).toEqual([]);
 expect(mods(state,'p3')).toEqual([]);
 expect(state).toEqual(sameState);
 const second=state.cards.find(c=>c.instanceId===attacks[1])!;
 second.visibility={scope:'owner_only',ownerPlayerId:'p1'};rt.cardState[second.instanceId]!.faceDown=true;
 expect(mods(state,'p1').map(m=>m.value)).toEqual([-2]);
 state.players.find(p=>p.id==='p1')!.locationId='miyama_town';
 expect(mods(state,'p1')).toEqual([]);
});
it('restores the neutral event, affects real battle settlement, and expires on hide or discard',()=>{
 const scope='nightfall-restore';const {state,session}=fixture(scope);
 state.abilityRuntime!.revealedServants.push('p1');
 const saved=session.serializeSession();
 expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
 const restored=restore(saved,{...auth,persistenceScope:scope});
 expect(mods(restored.state,'p1').map(row=>row.value)).toEqual([-2,-2]);
 const result=resolveBattlefield(restored.getState(),{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(result?.battlefieldId).toBe('shinto');
 const active=restored.state.eventPlacements[0]!;
 active.visibility={scope:'hidden_until_trigger'};
 expect(mods(restored.state,'p1')).toEqual([]);
 active.visibility={scope:'public'};
 const pack=restored.state.abilityRuntime!.pack;
 const source=listEventRuleCandidates(restored.state,pack,['event_battlefield']).find(c=>c.eventCardId===id)!;
 moveEventRuleCandidates(restored.state,pack,[source.token],'event_discard');
 expect(mods(restored.state,'p1')).toEqual([]);
 const control=resolveBattlefield(restored.getState(),{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 const power=(battle:typeof result)=>battle?.participantBreakdowns.find(p=>p.playerId==='p1')?.effectivePower ?? NaN;
 expect(power(result)).toBe(power(control)-4);
});
it.each(moonCases)('%s counts matching physical attacks once and needs a distinct pair',(_filename,key,a,b)=>{
 const scope='moon-pair-'+key;
 const {state,attacks,session}=fixture(scope);
 const rt=state.abilityRuntime!;
 const source=listEventRuleCandidates(state,rt.pack,['event_battlefield']).find(c=>c.eventCardId===id)!;
 moveEventRuleCandidates(state,rt.pack,[source.token],'event_discard');
 const eventId='event.moon_holy_grail.'+key;
 state.eventDeck.unshift(eventId);
 const event=listEventRuleCandidates(state,rt.pack,['event_deck']).find(c=>c.eventCardId===eventId)!;
 moveEventRuleCandidates(state,rt.pack,[event.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const values=(s:MatchSession['state'],p='p1')=>rows(s)[p]!.modifiers
   .filter(m=>m.source==='event'&&m.label.startsWith(eventId+'.')).map(m=>m.value).sort();
 const [first, second,, other]=attacks;
 rt.cardState[first!]!.attributeOverrides=[a,b];
 rt.cardState[second!]!.attributeOverrides=['宝具'];
 rt.cardState[other!]!.attributeOverrides=[a,b];
 expect(values(state)).toEqual([2]);
 expect(values(state,'p3')).toEqual([]);
 rt.cardState[second!]!.attributeOverrides=[a];
 expect(values(state)).toEqual([2,2,4]);
 rt.cardState[first!]!.attributeOverrides=[a];
 expect(values(state)).toEqual([2,2]);
 rt.cardState[first!]!.attributeOverrides=[b];
 const loaded=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(values(loaded.state)).toEqual([2,2,4]);
 const battle=resolveBattlefield(loaded.getState(),{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(battle?.participantBreakdowns.find(p=>p.playerId==='p1')?.modifiers
   .filter(m=>m.source==='event'&&m.label.startsWith(eventId+'.')).map(m=>m.value).sort()).toEqual([2,2,4]);
 const physical=state.cards.find(c=>c.instanceId===second)!;
 physical.visibility={scope:'owner_only',ownerPlayerId:'p1'};rt.cardState[second!]!.faceDown=true;
 expect(values(state)).toEqual([2]);
 state.eventPlacements[0]!.visibility={scope:'hidden_until_trigger'};
 expect(values(state)).toEqual([]);
});

it('Road Home omits only terrain power from the live battlefield aggregate and restores the occupied slot',()=>{
 const scope='road-home';const {state,session}=fixture(scope);
 const rt=state.abilityRuntime!;
 const previous=listEventRuleCandidates(state,rt.pack,['event_battlefield']).find(c=>c.eventCardId===id)!;
 moveEventRuleCandidates(state,rt.pack,[previous.token],'event_discard');
 Object.assign(state.modeState!,{terrainAssignments:{shinto:['p1','p2'],miyama_town:['p3']}});
 const firstSlot=assignedTerrainSlotIndex(state,'shinto','p1');
 expect(firstSlot).toBe(0);
 const terrain=terrainBonusAt(state,'shinto','p1',0)!;
 expect(terrain).toBeGreaterThan(0);
 const before=rows(state);
 const eventId='event.witch_on_the_holy_night.road_home';
 state.eventDeck.unshift(eventId);
 const card=listEventRuleCandidates(state,rt.pack,['event_deck']).find(c=>c.eventCardId===eventId)!;
 moveEventRuleCandidates(state,rt.pack,[card.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const current=rows(state);
 expect(current.p1!.effectivePower).toBe(before.p1!.effectivePower-terrain);
 expect(current.p2!.modifiers.some(m=>m.payload?.targetTag==='terrain')).toBe(false);
 expect(current.p3).toEqual(before.p3);
 expect(assignedTerrainSlotIndex(state,'shinto','p1')).toBe(0);
 expect(terrainBonusAt(state,'shinto','p1',0)).toBe(terrain);
 const loaded=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(assignedTerrainSlotIndex(loaded.state,'shinto','p1')).toBe(0);
 const battle=resolveBattlefield(loaded.getState(),{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(battle?.participantBreakdowns.find(p=>p.playerId==='p1')?.effectivePower).toBe(current.p1!.effectivePower);
 state.eventPlacements[0]!.visibility={scope:'hidden_until_trigger'};
 expect(rows(state)).toEqual(before);
 state.eventPlacements[0]!.visibility={scope:'public'};
 const live=listEventRuleCandidates(state,rt.pack,['event_battlefield']).find(c=>c.eventCardId===eventId)!;
 moveEventRuleCandidates(state,rt.pack,[live.token],'event_discard');
 expect(rows(state)).toEqual(before);
});
it('Winter Morning grants actual mana once at global action start, including after restore',()=>{
 const scope='winter-morning';const {state,session}=fixture(scope);
 const idWinter='event.witch_on_the_holy_night.winter_morning';
 const rt=state.abilityRuntime!;
 state.round.activePhase='advance';
 for(const p of state.players) p.mana=p.id==='p2'?11:3;
 state.eventDeck.unshift(idWinter);
 const card=listEventRuleCandidates(state,rt.pack,['event_deck']).find(c=>c.eventCardId===idWinter)!;
 moveEventRuleCandidates(state,rt.pack,[card.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const mana=(s:MatchSession['state'])=>s.players.map(p=>p.mana);
 const start=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(mana(start.state)).toEqual([3,11,3,3,3,3,3]);
 for(const playerId of ['p1','p2']) {
  processAbilityEvent(start.state,{id:'test-action-turn-'+playerId,type:'on_controller_action_turn_start',playerId});
 }
 expect(mana(start.state)).toEqual([3,11,3,3,3,3,3]);
 expect(start.state.round.activePhase).toBe('advance');
 const winterPlacement=start.state.eventPlacements.find(p=>p.eventCardId===idWinter);
 expect(winterPlacement).toMatchObject({ruleInstanceId:expect.any(String),locationId:'shinto',visibility:{scope:'public'}});
 const def=start.state.abilityRuntime!.pack.eventRules?.[idWinter];
 expect(def?.mode).toBe('automatic');
 expect(neutralActionPhaseManaAmount(def!.abilities[0]),JSON.stringify(def!.abilities[0])).toBe(2);
 advanceAbilityPhase(start.state,'action');
 expect(mana(start.state)).toEqual([5,12,3,3,3,3,3]);
 const loaded=restore(start.serializeSession(),{...auth,persistenceScope:scope});
 loaded.state.round.activePhase='advance';
 advanceAbilityPhase(loaded.state,'action');
 expect(mana(loaded.state)).toEqual([5,12,3,3,3,3,3]);
 state.eventPlacements.find(p=>p.eventCardId===idWinter)!.visibility={scope:'hidden_until_trigger'};
 advanceAbilityPhase(state,'action');
 expect(mana(state)).toEqual([3,11,3,3,3,3,3]);
});
it('Kuonji grants once per entrant after actual deployment and resets only when the event enters again',()=>{
 const scope='kuonji-first-entry';const {state,session}=fixture(scope,'servant.drake',['master.kayneth','master.bazett','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie']);
 const kuonji='event.witch_on_the_holy_night.kuonji_mansion';
 const pack=state.abilityRuntime!.pack;
 const mana=(s:MatchSession['state'],id:string)=>s.players.find(p=>p.id===id)!.mana;
 const live=(s:MatchSession['state'])=>s.eventPlacements.find(p=>p.eventCardId===kuonji)!;
 const entry=(s:MatchSession['state'],actor:string,key:string,changed=true,locationId='miyama_town')=>
   processAbilityEvent(s,{id:key,type:'after_controller_enters_location',playerId:actor,locationId,locationChanged:changed});
 advanceAbilityPhase(state,'advance',2);
 for(const p of state.players){delete p.locationId;p.mana=3;}
 state.players.find(p=>p.id==='p2')!.locationId='miyama_town';
 (session as unknown as {recordEventPlacement(s:MatchSession['state'],id:string,loc:string,visibility:string):void})
   .recordEventPlacement(state,kuonji,'miyama_town','public');
 const physicalId=live(state).ruleInstanceId;
 expect(physicalId).toEqual(expect.any(String));
 expect(mana(state,'p2')).toBe(4);
 state.round.prioritySeat=state.players.find(p=>p.id==='p1')!.seat;
 const cmd=session.dispatchPlayerCommand('p1',{type:'deploy_player',locationId:'miyama_town'});
 expect(cmd.ok,JSON.stringify(cmd.rejection)).toBe(true);
 expect(mana(state,'p1')).toBe(4);
 const receipts=(s:MatchSession['state'])=>Object.keys(s.abilityRuntime!.abilityUsage).filter(key=>key.startsWith('neutral-first-entry:'));
 expect(receipts(state),JSON.stringify({event:live(state),logs:session.logs.slice(-5)})).toHaveLength(2);
 const saved=restore(session.serializeSession(),{...auth,persistenceScope:scope}).state;
 expect(receipts(saved)).toEqual(receipts(state));
 expect(live(saved).ruleInstanceId).toBe(physicalId);
 expect(mana(saved,'p1')).toBe(4);
 const control=structuredClone(saved);
 control.eventPlacements=control.eventPlacements.filter(p=>p.eventCardId!==kuonji);
 entry(control,'p1','kuonji-reentry-after-restore');
 entry(saved,'p1','kuonji-reentry-after-restore');
 expect(receipts(saved)).toEqual(receipts(control));
 expect(mana(saved,'p1'),JSON.stringify({newEvents:saved.abilityRuntime!.events.slice(-8),oldEvents:control.abilityRuntime!.events.slice(-8)})).toBe(mana(control,'p1'));
 entry(saved,'p2','kuonji-second-player-stays',false);
 expect(mana(saved,'p2')).toBe(4);
 entry(saved,'p2','kuonji-wrong-location',true,'shinto');
 expect(mana(saved,'p2')).toBe(4);
 entry(saved,'p2','kuonji-second-player-first-entry');
 expect(mana(saved,'p2')).toBe(4);
 const active=listEventRuleCandidates(saved,pack,['event_battlefield']).find(r=>r.eventCardId===kuonji)!;
 moveEventRuleCandidates(saved,pack,[active.token],'event_discard');
 entry(saved,'p1','kuonji-away');
 expect(receipts(saved)).toHaveLength(2);
 const discard=listEventRuleCandidates(saved,pack,['event_discard']).find(r=>r.eventCardId===kuonji)!;
 moveEventRuleCandidates(saved,pack,[discard.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'});
 expect(live(saved).ruleInstanceId).toBe(physicalId);
 expect(receipts(saved)).toHaveLength(0);
 const replayControl=structuredClone(saved);
 replayControl.eventPlacements=replayControl.eventPlacements.filter(p=>p.eventCardId!==kuonji);
 entry(replayControl,'p1','kuonji-new-occupation-interval');
 entry(saved,'p1','kuonji-new-occupation-interval');
 expect(receipts(saved)).toHaveLength(1);
 expect(mana(saved,'p1')).toBe(mana(replayControl,'p1')+1);
 live(saved).visibility={scope:'hidden_until_trigger'};
 entry(saved,'p2','kuonji-hidden-entry');
 expect(mana(saved,'p2')).toBe(4);
});

it('Kuonji adds one per matching attack and none for a lone Noble Phantasm attribute',()=>{
 const {state,attacks}=fixture('kuonji-power');
 const rt=state.abilityRuntime!;
 const eventId='event.witch_on_the_holy_night.kuonji_mansion';
 state.eventDeck.unshift(eventId);
 const event=listEventRuleCandidates(state,rt.pack,['event_deck']).find(x=>x.eventCardId===eventId)!;
 moveEventRuleCandidates(state,rt.pack,[event.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const own=(p:string)=>rows(state)[p]!.modifiers.filter(m=>m.source==='event'&&m.label.startsWith(eventId+'.')).map(m=>m.value);
 rt.cardState[attacks[0]!]!.attributeOverrides=['力量','魔术','迅捷'];
 rt.cardState[attacks[1]!]!.attributeOverrides=['特殊'];
 rt.cardState[attacks[2]!]!.attributeOverrides=['宝具'];
 rt.cardState[attacks[3]!]!.attributeOverrides=['力量'];
 expect(own('p1')).toEqual([1,1]);expect(own('p2')).toEqual([]);expect(own('p3')).toEqual([]);
});
it.each(summerCases)('%s picks +2 or +4 using the live situation print, without double applying', (slug,attr)=>{
 const scope='summer-mana-print:'+slug; const {state,attacks,session}=fixture(scope);
 const rt=state.abilityRuntime!;
 const eventId='event.midsummer.'+slug.replaceAll('-','_');
 state.eventDeck.unshift(eventId);
 const event=listEventRuleCandidates(state,rt.pack,['event_deck']).find(c=>c.eventCardId===eventId)!;
 moveEventRuleCandidates(state,rt.pack,[event.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const values=(s:MatchSession['state'],id='p1')=>rows(s)[id]!.modifiers.filter(m=>m.source==='event'&&m.label.startsWith(eventId+'.')).map(m=>m.value);
 rt.cardState[attacks[0]!]!.attributeOverrides=[attr,attr==='敏捷'?'迅捷':'特殊'];
 rt.cardState[attacks[1]!]!.attributeOverrides=['宝具'];
 rt.cardState[attacks[2]!]!.attributeOverrides=['宝具'];
 rt.cardState[attacks[3]!]!.attributeOverrides=[attr];
 state.currentSituationCardId='situation.angra_mainyu_shadow';
 state.players.find(p=>p.id==='p1')!.mana=9;
 expect(values(state)).toEqual([2]);
 state.currentSituationCardId='situation.turning_point';
 state.players.find(p=>p.id==='p1')!.mana=0;
 expect(values(state)).toEqual([4]);
 expect(values(state,'p2')).toEqual([]);
 expect(values(state,'p3')).toEqual([]);
 const loaded=restore(session.serializeSession(),{...auth,persistenceScope:scope}).state;
 expect(values(loaded)).toEqual([4]);
 const resolved=resolveBattlefield(loaded,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(resolved?.participantBreakdowns.find(p=>p.playerId==='p1')?.modifiers.filter(m=>m.source==='event'&&m.label.startsWith(eventId+'.')).map(m=>m.value)).toEqual([4]);
 delete state.currentSituationCardId;
 expect(values(state)).toEqual([2]);
 state.eventPlacements.find(p=>p.eventCardId===eventId)!.visibility={scope:'hidden_until_trigger'};
 expect(values(state)).toEqual([]);
});
function addTerrainEvent(state:MatchSession['state'],key:string) {
 const pack=state.abilityRuntime!.pack;
 const eventId='event.midsummer.'+key;
 state.eventDeck.unshift(eventId);
 const card=listEventRuleCandidates(state,pack,['event_deck']).find(c=>c.eventCardId===eventId)!;
 moveEventRuleCandidates(state,pack,[card.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 return state.eventPlacements.find(p=>p.eventCardId===eventId)!;
}
it('Sea Flier adds three per actual slot, preserves the map print and restores a two-slot battle',()=>{
 const scope='sea-flier-slots';const {state,session}=fixture(scope);
 const printed=state.map.locations.find(l=>l.id==='shinto')!.terrainBonuses!;
 expect(printed.length).toBeGreaterThanOrEqual(2);
 const original=printed.slice();
 Object.assign(state.modeState!,{terrainAssignments:{shinto:['p1','p2'],miyama_town:['p3']}});
 const other=terrainBonusAt(state,'miyama_town','p3',0);
 const sea=addTerrainEvent(state,'sea_flier');
 expect(terrainBonusAt(state,'shinto','p1',0)).toBe(original[0]!+3);
 expect(terrainBonusAt(state,'shinto','p2',1)).toBe(original[1]!+3);
 expect(terrainBonusAt(state,'miyama_town','p3',0)).toBe(other);
 Object.assign(state.modeState!,{terrainAssignments:{shinto:['p1','p1'],miyama_town:['p3']}});
 expect(terrainBonusAt(state,'shinto','p1',0)).toBe(original[0]!+original[1]!+6);
 expect(terrainBonusAt(state,'shinto','p2',-1)).toBeUndefined();
 expect(printed).toEqual(original);
 const restored=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(terrainBonusAt(restored.state,'shinto','p1',0)).toBe(original[0]!+original[1]!+6);
 const battle=resolveBattlefield(restored.state,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(battle?.participantBreakdowns.find(p=>p.playerId==='p1')?.modifiers.find(m=>m.payload?.targetTag==='terrain')?.value)
   .toBe(original[0]!+original[1]!+6);
 sea.visibility={scope:'hidden_until_trigger'};
 expect(terrainBonusAt(state,'shinto','p1',0)).toBe(original[0]!+original[1]!);
});
it('Seaside Corner Racer zeros only the slot and its no-slot penalty applies even with no attack',()=>{
 const scope='racer-slots';const {state,session,attacks}=fixture(scope);
 Object.assign(state.modeState!,{terrainAssignments:{shinto:['p1',null],miyama_town:['p3']}});
 const personal={playerId:'p1',locationId:'shinto',layer:'final',bonus:2};
 Object.assign(state.modeState!,{terrainBonuses:[personal]});
 const p2attack=state.cards.find(card=>card.instanceId===attacks[2])!;
 p2attack.zone='discard';state.abilityRuntime!.cardState[p2attack.instanceId]!.active=false;
 const base=rows(state);
 addTerrainEvent(state,'sea_flier');
 const racer=addTerrainEvent(state,'seaside_corner_racer');
 const current=rows(state);
 expect(assignedTerrainSlotIndex(state,'shinto','p1')).toBe(0);
 expect(assignedTerrainSlotIndex(state,'shinto','p2')).toBeUndefined();
 expect(terrainBonusAt(state,'shinto','p1',0)).toBe(2);
 expect(base.p2!.effectivePower).toBe(0);
 expect(current.p2).toMatchObject({effectivePower:0,totalModifier:-3});
 expect(current.p3).toEqual(base.p3);
 const loaded=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(assignedTerrainSlotIndex(loaded.state,'shinto','p1')).toBe(0);
 const result=resolveBattlefield(loaded.state,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(result?.participantBreakdowns.find(p=>p.playerId==='p2')?.effectivePower).toBe(current.p2!.effectivePower);
 racer.visibility={scope:'hidden_until_trigger'};
 expect(rows(state).p2!.effectivePower).toBe(base.p2!.effectivePower);
 expect(terrainBonusAt(state,'shinto','p1',0)).toBeGreaterThan(2);
});

it('floors final power across viewers and resolves a real zero tie without hiding the event penalty',()=>{
 const {state,session,numeric,place}=basePowerFixture('racer-final-zero');
 Object.assign(state.modeState!,{terrainAssignments:{shinto:['p1',null]}});
 const hidden=numeric.filter(c=>c.controllerPlayerId==='p2'&&state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 expect(hidden).toHaveLength(2);
 for(const c of hidden){
  c.zone='attack_area';c.visibility={scope:'owner_only',ownerPlayerId:'p2'};
  state.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:true,playedRound:state.round.roundNumber};
 }
 const racer=place('event.midsummer.seaside_corner_racer');
 for(const viewer of ['p2','p1','spectator:power-floor']){
  const {view}=session.projectToClientState(viewer);
  expect(view.players.find(p=>p.id==='p2')?.totalPower).toBe(0);
  const b=view.battlePowerBreakdownsByPlayer?.p2;
  expect(b).toMatchObject({basePower:0,totalModifier:-3,effectivePower:0});
  expect(b?.modifiers).toContainEqual(expect.objectContaining({source:'event',label:racer.eventCardId+'.no-slot-penalty.modifier',value:-3}));
 }
 const battle=resolveBattlefield(state,{battlefieldId:'shinto'}).nextState;
 const result=battle.battleResults.at(-1);
 expect(result).toMatchObject({tied:true,margin:0});
 expect(result?.winnerPlayerIds.slice().sort()).toEqual(['p1','p2']);
 expect(result?.participantBreakdowns.map(b=>b.effectivePower)).toEqual([0,0]);
 const scored=applyBattleScoring(battle).nextState;
 const gains=['p1','p2'].map(id=>scored.players.find(p=>p.id===id)!.vp-battle.players.find(p=>p.id===id)!.vp);
 expect(gains[0]).toBeGreaterThan(0);
 expect(gains[1]).toBe(gains[0]);
});
it('applies the floor after all adjustments, without erasing the penalty on a five-power attack',()=>{
 const {state,numeric,put,place,original}=basePowerFixture('racer-final-positive');
 const hit=numeric.find(c=>c.controllerPlayerId==='p2'&&original(c.definitionId)===5)!;
 expect(hit).toBeDefined();
 place('event.midsummer.seaside_corner_racer');
 const bonus=place('event.moon_holy_grail.unmatched');
 // The real +4 no-active-basic effect offsets -3 before the lower bound is applied.
 expect(rows(state).p2).toMatchObject({basePower:0,effectivePower:1,totalModifier:1});
 bonus.visibility={scope:'hidden_until_trigger'};
 put(hit);
 expect(rows(state).p2).toMatchObject({basePower:5,effectivePower:2,totalModifier:-3});
 expect(resolveBattlefield(state,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)?.participantBreakdowns.find(b=>b.playerId==='p2')?.effectivePower).toBe(2);
});

it('Clock Tower adds current-round capped situation and event mana to occupied base terrain only',()=>{
 const scope='clock-tower-mana';const {state,session}=fixture(scope);
 const pack=state.abilityRuntime!.pack;
 const place=(eventCardId:string)=>{
  state.eventDeck.unshift(eventCardId);
  const row=listEventRuleCandidates(state,pack,['event_deck']).find(r=>r.eventCardId===eventCardId)!;
  moveEventRuleCandidates(state,pack,[row.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  return state.eventPlacements.find(p=>p.eventCardId===eventCardId)!;
 };
 advanceAbilityPhase(state,'advance',2);
 Object.assign(state.modeState!,{
  terrainAssignments:{shinto:['p1',null],miyama_town:['p3']},
  terrainMultipliers:[{playerId:'p1',multiplier:2}],
 });
 for(const p of state.players)p.mana=p.id==='p1'?8:1;
 const before=terrainBonusAt(state,'shinto','p1',0)!;
 const remoteBefore=terrainBonusAt(state,'miyama_town','p3',0);
 const clock=place('event.witch_on_the_holy_night.clock_tower');
 grantMana(state,'p1',1,{source:'generic'});
 expect(terrainBonusAt(state,'shinto','p1',0)).toBe(before);
 (session as unknown as {applySituation(s:MatchSession['state'],def:MatchSituationDefinition):void})
   .applySituation(state,situationById.get('situation.turning_point')!);
 expect(terrainBonusAt(state,'shinto','p1',0)).toBe(before+4);
 place('event.witch_on_the_holy_night.winter_morning');
 advanceAbilityPhase(state,'action');
 expect(state.players.find(p=>p.id==='p1')!.mana).toBe(12);
 expect(terrainBonusAt(state,'shinto','p1',0)).toBe(before+6);
 expect(terrainBonusAt(state,'shinto','p2',-1)).toBeUndefined();
 expect(terrainBonusAt(state,'miyama_town','p3',0)).toBe(remoteBefore);
 const saved=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(terrainBonusAt(saved.state,'shinto','p1',0)).toBe(before+6);
 const result=resolveBattlefield(saved.state,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(result?.participantBreakdowns.find(p=>p.playerId==='p1')?.modifiers.find(m=>m.payload?.targetTag==='terrain')?.value)
  .toBe(before+6);
 // Phase advance replaces child references; retrieve the live placement again.
 const current=state.eventPlacements.find(p=>p.eventCardId===clock.eventCardId)!;
 current.visibility={scope:'hidden_until_trigger'};
 expect(terrainBonusAt(state,'shinto','p1',0)).toBe(before);
 current.visibility={scope:'public'};
 state.round.roundNumber++;
 expect(terrainBonusAt(state,'shinto','p1',0)).toBe(before);
});
it.each(entryCases)('%s and %s distinguish play, join, temporary creation, activation and lingering residual',
 (summer,witch,attr,printedAttr)=>{
 const scope='actual-entry:'+summer;const {state,session,attacks}=fixture(scope);
 const actor='p1';const r=state.abilityRuntime!;
 const lookup=(s:MatchSession['state'],id:string)=>s.cards.find(c=>c.instanceId===id)!;
 const tryPlace=(s:MatchSession['state'],eventId:string,locationId:'shinto'|'miyama_town'='shinto')=>{
  const pack=s.abilityRuntime!.pack;
  s.eventDeck.unshift(eventId);
  const event=listEventRuleCandidates(s,pack,['event_deck']).find(c=>c.eventCardId===eventId)!;
  moveEventRuleCandidates(s,pack,[event.token],'event_battlefield',{locationId,visibility:'public'});
 };
 const summerId='event.midsummer.'+summer.replaceAll('-','_');
 const witchId='event.witch_on_the_holy_night.'+witch.replaceAll('-','_');
 tryPlace(state,summerId);tryPlace(state,witchId);
 const mods=(s:MatchSession['state'],id:string)=>rows(s)[actor]!.modifiers.filter(m=>m.source==='event'&&m.label.startsWith(id+'.')).map(m=>m.value).sort();
 // A continuously present card has no entry receipt even if its generic playedRound looks current.
 r.cardState[attacks[0]!]!.attributeOverrides=[attr];
 r.cardState[attacks[0]!]!.residual=true;
 expect(mods(state,summerId)).toEqual([]);expect(mods(state,witchId)).toEqual([]);
 const skill=state.cards.find(c=>c.controllerPlayerId===actor&&r.pack.cards[c.definitionId]?.abilities.length)!;
 const effectCtx={controllerId:actor,sourceCardId:skill.instanceId,abilityId:r.pack.cards[skill.definitionId]!.abilities[0]!.id,variables:{},selections:{}};
 const tempCase=structuredClone(state);
 resolveEffect(tempCase,effectCtx,{type:'create_temporary_attack',count:1,basePower:2,attribute:printedAttr,basic:true});
 expect(mods(tempCase,summerId)).toEqual([]);
 const positiveFace=state.cards.find(c=>c.controllerPlayerId===actor && c.zone==='skill' &&
   typeof r.pack.cards[c.definitionId]?.cardFace.basePower==='number' &&
   typeof r.pack.cards[c.definitionId]?.cardFace.cost==='number' && Number(r.pack.cards[c.definitionId]?.cardFace.cost)>0)!;
 expect(positiveFace).toBeDefined();
 positiveFace.zone='attack_area';positiveFace.visibility={scope:'owner_only',ownerPlayerId:actor};
 r.cardState[positiveFace.instanceId]={active:false,faceDown:true,playedRound:0,attributeOverrides:[attr]};
 resolveEffect(state,{...effectCtx,selections:{target_attack:[positiveFace.instanceId]}},
   {type:'move_card',target:'target_attack',to:{zone:'attack_area'},activate:true});
 const currentCost=cardManaCost(state,positiveFace.instanceId);
 expect(currentCost).toBeGreaterThan(0);
 expect(mods(state,summerId)).toEqual([]);expect(mods(state,witchId)).toEqual([currentCost]);
 const spare=state.cards.filter(c=>c.controllerPlayerId===actor&&c.zone==='hand'&&r.pack.cards[c.definitionId]?.cardType==='basic_attack');
 expect(spare.length).toBeGreaterThanOrEqual(1);
 const join=spare[0]!;
 r.cardState[join.instanceId]={active:false,faceDown:false,playedRound:0,attributeOverrides:[attr]};
 resolveEffect(state,{...effectCtx,selections:{entry_target:[join.instanceId]}},
   {type:'add_attribute_basic_from_hand_or_deck_as_residual_until_loss',target:'entry_target',attribute:(r.pack.cards[join.definitionId]!.cardFace.attributes as string[])[0]});
 r.cardState[join.instanceId]!.attributeOverrides=[attr];
 expect(mods(state,summerId)).toEqual([3]);
 const afterJoinWitch=mods(state,witchId);
 const loaded=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(mods(loaded.state,summerId)).toEqual([3]);expect(mods(loaded.state,witchId)).toEqual(afterJoinWitch);
 const p=loaded.state.players.find(p=>p.id===actor)!;
 p.locationId='miyama_town';
 expect(mods(loaded.state,summerId)).toEqual([]);expect(mods(loaded.state,witchId)).toEqual([]);
 tryPlace(loaded.state,summerId,'miyama_town');tryPlace(loaded.state,witchId,'miyama_town');
 expect(mods(loaded.state,summerId)).toEqual([3]);expect(mods(loaded.state,witchId)).toEqual(afterJoinWitch);
 expect(lookup(loaded.state,join.instanceId).zone).toBe('attack_area');
 loaded.state.round.roundNumber++;
 expect(mods(loaded.state,summerId)).toEqual([]);expect(mods(loaded.state,witchId)).toEqual([]);
});
it('a committed real regular attack qualifies but staging alone does not',()=>{
 const scope='actual-entry-regular-play';const {session,state}=fixture(scope);
 const player='p1', eventId='event.midsummer.like_a_bird';
 state.round.activePhase='action';state.round.prioritySeat=state.players.find(p=>p.id===player)!.seat;
 state.players.find(p=>p.id===player)!.mana=12;
 const pack=state.abilityRuntime!.pack;
 state.eventDeck.unshift(eventId);
 const candidate=listEventRuleCandidates(state,pack,['event_deck']).find(c=>c.eventCardId===eventId)!;
 moveEventRuleCandidates(state,pack,[candidate.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const view=()=>session.getPlayerView(player);
 const value=()=>rows(state)[player]!.modifiers.filter(m=>m.source==='event'&&m.label.startsWith(eventId+'.')).map(m=>m.value);
 const execute=(command:Parameters<MatchSession['dispatchPlayerAction']>[1])=>{
  const result=session.dispatchPlayerAction(player,command);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 };
 execute({type:'skip_normal_move'});
 const selection=view().legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown &&
   pack.cards[state.cards.find(c=>c.instanceId===a.cardInstanceId)?.definitionId??'']?.cardType==='basic_attack');
 expect(selection).toBeDefined();
 if(selection?.type!=='stage_attack_card')throw new Error('No legal basic attack');
 execute(selection);expect(value()).toEqual([]);
 if(!view().legalActions.some(a=>a.type==='confirm_staged_attack')){
  const second=view().legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId!==selection.cardInstanceId&&!a.faceDown);
  if(second?.type!=='stage_attack_card')throw new Error('No second legal attack');
  execute(second);
 }
 execute({type:'confirm_staged_attack'});
 const played=state.abilityRuntime!.attackPlayFacts?.find(f=>f.instanceId===selection.cardInstanceId&&f.round===state.round.roundNumber);
 expect(played).toBeDefined();
 state.abilityRuntime!.cardState[selection.cardInstanceId]!.attributeOverrides=['力量'];
 expect(value()).toContain(3);
});
function basePowerFixture(scope:string, secondServant?:string) {
 const {state,session}=fixture(scope,secondServant);
 const r=state.abilityRuntime!;
 state.eventPlacements=[];
 for(const c of state.cards.filter(c=>c.zone==='attack_area')) {
   c.zone='discard';r.cardState[c.instanceId]!.active=false;
 }
 const original=(id:string)=>r.pack.cards[id]?.cardFace.basePower;
 const numeric=state.cards.filter(c=>typeof original(c.definitionId)==='number'&&
   classifyCardPlay(r.pack.cards[c.definitionId]).playKind==='attack');
 const put=(c:MatchSession['state']['cards'][number],bonus=0)=>{
   c.zone='attack_area';c.visibility={scope:'public'};
   r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber,permanentPowerBonus:bonus};
   return c.instanceId;
 };
 const place=(eventId:string)=>{
   state.eventDeck.unshift(eventId);
   const candidate=listEventRuleCandidates(state,r.pack,['event_deck']).find(row=>row.eventCardId===eventId)!;
   moveEventRuleCandidates(state,r.pack,[candidate.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
   return state.eventPlacements.find(p=>p.eventCardId===eventId)!;
 };
 return {state,session,numeric,put,place,original};
}
it('Howl doubles only the base of the public printed-highest attacks, including ties across opponents',()=>{
 const scope='howl-printed-ties';const {state,session,numeric,put,place,original}=basePowerFixture(scope);
 const first=numeric.find(c=>c.controllerPlayerId==='p1'&&Number(original(c.definitionId))>=3&&
   numeric.some(d=>d.controllerPlayerId==='p2'&&original(c.definitionId)===original(d.definitionId)))!;
 expect(first).toBeDefined();
 const printed=Number(original(first.definitionId));
 const second=numeric.find(c=>c.controllerPlayerId==='p2'&&original(c.definitionId)===printed)!;
 const lower=numeric.find(c=>c.controllerPlayerId==='p1'&&Number(original(c.definitionId))<printed)!;
 const remote=numeric.find(c=>c.controllerPlayerId==='p3'&&Number(original(c.definitionId))>printed)!;
 expect(lower).toBeDefined();expect(remote).toBeDefined();
 const ids=[put(first,3),put(second,2),put(lower,20),put(remote)];
 const before=ids.map(id=>calculateCardPower(state,id).value);
 const event=place('event.witch_on_the_holy_night.howl_at_moon');
 expect(ids.map(id=>calculateCardPower(state,id).value)).toEqual([before[0]!+printed,before[1]!+printed,before[2],before[3]]);
 const saved=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 const result=resolveBattlefield(saved.state,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(result?.participantBreakdowns.find(p=>p.playerId==='p1')?.effectivePower)
   .toBe(rows(saved.state).p1!.effectivePower);
 event.visibility={scope:'hidden_until_trigger'};
 expect(ids.map(id=>calculateCardPower(state,id).value)).toEqual(before);
});
it('Children Kingdom sets a 4/5 base to one without deleting independent current-power additions',()=>{
 const scope='children-base';const {state,session,numeric,put,place,original}=basePowerFixture(scope);
 const first=numeric.find(c=>c.controllerPlayerId==='p1'&&[4,5].includes(Number(original(c.definitionId))))!;
 expect(first).toBeDefined();
 const other=numeric.find(c=>c.controllerPlayerId==='p1'&&Number(original(c.definitionId))===3)!;
 expect(other).toBeDefined();
 const printed=Number(original(first.definitionId));
 const a=put(first,3), b=put(other,2);
 const before=[calculateCardPower(state,a).value,calculateCardPower(state,b).value];
 place('event.midsummer.children_kingdom');
 expect(calculateCardPower(state,a).value).toBe(before[0]!-printed+1);
 expect(calculateCardPower(state,b).value).toBe(before[1]);
 const saved=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 const result=resolveBattlefield(saved.state,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(result?.participantBreakdowns.find(p=>p.playerId==='p1')?.effectivePower)
   .toBe(rows(saved.state).p1!.effectivePower);
});
it('Inspiration discounts only hand and skill-zone attacks of players at its own battlefield',()=>{
 const scope='inspiration-cost';const {session,state,place}=basePowerFixture(scope);
 const pack=state.abilityRuntime!.pack;
 const actor='p1';
 const positive=state.cards.find(c=>c.controllerPlayerId===actor&&c.zone==='skill'&&
   classifyCardPlay(pack.cards[c.definitionId]).playKind==='attack'&&typeof pack.cards[c.definitionId]?.cardFace.cost==='number'&&
   Number(pack.cards[c.definitionId]?.cardFace.cost)>=2)!;
 expect(positive).toBeDefined();
 const id=positive.instanceId;
 const unmodified=cardManaCost(state,id);
 const event=place('event.moon_holy_grail.inspiration');
 expect(cardManaCost(state,id)).toBe(unmodified-2);
 positive.zone='hand';
 expect(cardManaCost(state,id)).toBe(unmodified-2);
 const restored=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(cardManaCost(restored.state,id)).toBe(unmodified-2);
 positive.zone='attack_area';
 expect(cardManaCost(state,id)).toBe(unmodified);
 positive.zone='skill';
 state.players.find(p=>p.id===actor)!.locationId='miyama_town';
 expect(cardManaCost(state,id)).toBe(unmodified);
 state.players.find(p=>p.id===actor)!.locationId='shinto';
 event.visibility={scope:'hidden_until_trigger'};
 expect(cardManaCost(state,id)).toBe(unmodified);
});

it('Unmatched awards a total plus four without an active Basic Attack, including an empty attack area',()=>{
 const scope='unmatched-no-basic';const {state,session,place}=basePowerFixture(scope);
 const before=rows(state);
 const event=place('event.moon_holy_grail.unmatched');
 expect(rows(state).p1!.effectivePower).toBe(before.p1!.effectivePower+4);
 expect(rows(state).p3).toEqual(before.p3);
 const rt=state.abilityRuntime!;
 const basic=state.cards.find(c=>c.controllerPlayerId==='p1'&&rt.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 basic.zone='attack_area';basic.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 rt.cardState[basic.instanceId]={active:false,faceDown:true,playedRound:state.round.roundNumber};
 expect(rows(state).p1!.modifiers.map(m=>m.label)).toContain(event.eventCardId+'.no-active-basic-plus-four.modifier');
 basic.visibility={scope:'public'};rt.cardState[basic.instanceId]!.active=true;rt.cardState[basic.instanceId]!.faceDown=false;
 const restored=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 const active=rows(restored.state);
 expect(active.p1!.modifiers.map(m=>m.label)).not.toContain(event.eventCardId+'.no-active-basic-plus-four.modifier');
 expect(active.p2!.modifiers.map(m=>m.label)).toContain(event.eventCardId+'.no-active-basic-plus-four.modifier');
 const battle=resolveBattlefield(restored.state,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(battle?.participantBreakdowns.find(p=>p.playerId==='p2')?.effectivePower).toBe(active.p2!.effectivePower);
});
it('Kitsy Land forbids entering and leaving by movement, but allows deployment and paid basic attacks',()=>{
 const scope='kitsy-play-movement';const {session,state,place}=basePowerFixture(scope);
 const actor='p1', player=state.players.find(p=>p.id===actor)!;
 state.round.activePhase='action';state.round.prioritySeat=player.seat;player.mana=12;
 state.players.filter(p=>p.id!==actor).forEach(p=>p.locationId='magic_workshop');
 const pack=state.abilityRuntime!.pack;
 const available=()=>session.getPlayerView(actor).legalActions;
 const moves=()=>available().filter(a=>a.type==='normal_move').map(a=>a.locationId);
 expect(moves().length).toBeGreaterThan(0);
 const event=place('event.witch_on_the_holy_night.kitsy_land');
 expect(moves()).toEqual([]);
 const command=session.dispatchPlayerAction(actor,{type:'normal_move',locationId:'miyama_town'});
 expect(command.ok).toBe(false);
 player.locationId='miyama_town';
 event.visibility={scope:'hidden_until_trigger'};
 expect(moves()).toContain('shinto');
 event.visibility={scope:'public'};
 expect(moves()).not.toContain('shinto');
 player.locationId='shinto';
 expect(session.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 // Pick a physical paid Basic Attack from the actual deck, rather than relying on opening hand order.
 const free=state.cards.find(c=>c.controllerPlayerId===actor&&['hand','deck','discard'].includes(c.zone)&&
   pack.cards[c.definitionId]?.cardType==='basic_attack'&&pack.cards[c.definitionId]!.cardFace.cost===1)!;
 expect(free).toBeDefined();
 free.zone='hand';
 free.visibility={scope:'owner_only',ownerPlayerId:actor};
 const paidInitially=cardManaCost(state,free.instanceId);
 expect(paidInitially).toBeGreaterThan(0);
 expect(paidInitially).toBeLessThanOrEqual(2);
 expect(session.getPlayerView(actor).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===free.instanceId)).toBe(true);
 place('event.moon_holy_grail.inspiration');
 expect(cardManaCost(state,free.instanceId)).toBe(0);
 expect(free).toBeDefined();
 const canStageFaceUp=(sess:MatchSession,id:string)=>sess.getPlayerView(actor).legalActions.some(a=>
   (a.type==='stage_attack_card'||a.type==='play_card')&&a.cardInstanceId===id&&!a.faceDown);
 const canStageFaceDown=(sess:MatchSession,id:string)=>sess.getPlayerView(actor).legalActions.some(a=>
   (a.type==='stage_attack_card'||a.type==='play_card')&&a.cardInstanceId===id&&a.faceDown===true);
 // Kitsy Land tests printed zero, not the actual payment after Inspiration.
 const printedZero=state.cards.find(c=>c.controllerPlayerId===actor&&['hand','deck','discard'].includes(c.zone)&&
   pack.cards[c.definitionId]?.cardType==='basic_attack'&&pack.cards[c.definitionId]!.cardFace.cost===0)!;
 expect(printedZero).toBeDefined();
 printedZero.zone='hand';
 printedZero.visibility={scope:'owner_only',ownerPlayerId:actor};
 expect(canStageFaceUp(session,free.instanceId)).toBe(true);
 expect(canStageFaceDown(session,free.instanceId)).toBe(true);
 expect(canStageFaceUp(session,printedZero.instanceId)).toBe(false);
 expect(canStageFaceDown(session,printedZero.instanceId)).toBe(true);
 const saved=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(canStageFaceUp(saved,free.instanceId)).toBe(true);
 expect(canStageFaceDown(saved,free.instanceId)).toBe(true);
 expect(canStageFaceUp(saved,printedZero.instanceId)).toBe(false);
 expect(canStageFaceDown(saved,printedZero.instanceId)).toBe(true);
 const forbidden=session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:printedZero.instanceId});
 expect(forbidden.ok).toBe(false);
 const before=saved.state.players.find(p=>p.id===actor)!.mana;
 expect(saved.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:free.instanceId}).ok).toBe(true);
 expect(saved.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:printedZero.instanceId,faceDown:true}).ok).toBe(true);
 expect(saved.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(saved.state.players.find(p=>p.id===actor)!.mana).toBe(before);
 expect(saved.state.abilityRuntime!.cardState[free.instanceId]).toMatchObject({active:true,faceDown:false,paidManaOnPlay:0});
 const paid=state.cards.find(c=>c.controllerPlayerId===actor&&c.zone==='hand'&&pack.cards[c.definitionId]?.cardType==='basic_attack'&&cardManaCost(state,c.instanceId)>0);
 if(paid)expect(canStageFaceUp(session,paid.instanceId)).toBe(true);
 const live=state.eventPlacements.find(p=>p.eventCardId==='event.witch_on_the_holy_night.kitsy_land')!;
 live.visibility={scope:'hidden_until_trigger'};
 expect(canStageFaceUp(session,free.instanceId)).toBe(true);
 expect(canStageFaceUp(session,printedZero.instanceId)).toBe(true);
 live.visibility={scope:'public'};
 advanceAbilityPhase(state,'advance',2);
 for(const p of state.players)delete p.locationId;
 state.round.prioritySeat=state.players.find(p=>p.id===actor)!.seat;
 expect(session.dispatchPlayerCommand(actor,{type:'deploy_player',locationId:'shinto'}).ok).toBe(true);
});
it('Goddess Transformation follows the live cross-field leader and gives tied leaders no bonus',()=>{
 const scope='goddess-vp-gap';const {state,session,place}=basePowerFixture(scope);
 const players=Object.fromEntries(state.players.map(p=>[p.id,p]));
 players.p1!.vp=3;players.p2!.vp=10;players.p3!.vp=12;
 players.p4!.vp=50;players.p4!.status='eliminated';
 for(const player of state.players.slice(4))player.vp=0;
 const event=place('event.moon_holy_grail.goddess_transformation');
 const value=(s:MatchSession['state'],id:string)=>rows(s)[id]!.modifiers
   .filter(m=>m.source==='event'&&m.label.startsWith(event.eventCardId+'.')).map(m=>m.value);
 expect(value(state,'p1')).toEqual([9]);expect(value(state,'p2')).toEqual([2]);expect(value(state,'p3')).toEqual([]);
 players.p2!.vp=12;
 expect(value(state,'p2')).toEqual([]);
 players.p2!.vp=15;
 expect(value(state,'p1')).toEqual([12]);expect(value(state,'p2')).toEqual([]);
 const restored=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(value(restored.state,'p1')).toEqual([12]);
 const result=resolveBattlefield(restored.state,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(result?.participantBreakdowns.find(p=>p.playerId==='p1')?.modifiers
   .filter(m=>m.label.startsWith(event.eventCardId+'.')).map(m=>m.value)).toEqual([12]);
 event.visibility={scope:'hidden_until_trigger'};
 expect(value(state,'p1')).toEqual([]);
});
it('balances the real Okita Weakness override against a negative Seaside Corner Racer subtotal',()=>{
 const {state,place}=basePowerFixture('okita-seaside-final-floor','servant.okita');
 Object.assign(state.modeState!,{terrainAssignments:{shinto:['p1',null]}});
 const weak=state.cards.find(c=>c.ownerPlayerId==='p2' && c.definitionId==='card.x-weak');
 expect(weak).toBeDefined();
 weak!.zone='hand';
 place('event.midsummer.seaside_corner_racer');
 const settled=resolveBattlefield(state,{battlefieldId:'shinto'}).nextState;
 const battle=settled.battleResults.at(-1)!;
 const b=battle.participantBreakdowns.find(row=>row.playerId==='p2')!;
 expect(b).toMatchObject({basePower:0,effectivePower:0});
 expect(b.modifiers.filter(m=>m.source==='event').map(m=>m.value)).toContain(-3);
 expect(b.modifiers.reduce((sum,m)=>sum+m.value,0)).toBe(b.totalModifier);
 expect(b.modifiers.find(m=>m.payload?.sourceId==='card.x-weak')?.value).toBe(3);
 expect(battle.tied).toBe(true);
 expect(settled.cards.find(c=>c.instanceId===weak!.instanceId)?.zone).toBe('discard');
});
