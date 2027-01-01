import {expect,it} from 'vitest';
import {advanceAbilityPhase,cardManaCost,initializeActionTurns} from '../../src/ability/interpreter';
import {aliceAscensionSource,alicePhantom,ALICE_TERRAIN} from '../../src/ability/alice-play-and-loss';
import {totalControlledTerrainBonus,terrainContributionAt,assignedTerrainSlotIndex} from '../../src/core/terrain-advantage';
import {phantomTerrainIndex} from '../../src/ability/terrain-state';
import {WITCH_RANK_EVENT,witchRankTerrain} from '../../src/ability/event-witch-rank';
import {listEventRuleCandidates,moveEventRuleCandidates} from '../../src/ability/event-rule';
import {restoreMatchSession} from '../../src/match-session';
import {activate,choose,createPostOpeningSession,humans,dispatch,playPair} from '../acceptance/seven-roster-test-helpers';
import type {LocationId} from '../../src/schema/location';
import {activeMoonMerge} from '../../src/ability/moon-merge';

const auth={persistenceSecret:'ashwatthama-actual-terrain-recheck',persistenceScope:'ashwatthama-actual-terrain-recheck'};
function prepare(servant:string,phantomField:LocationId,pool='event-set.witch_on_the_holy_night',moon=false){
 let m: ReturnType<typeof createPostOpeningSession>;
 switch(servant+':'+moon){
 case 'servant.ashwatthama:false': m=createPostOpeningSession({...auth,seed:20261230,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,eventPoolId:pool,startingMasterIds:['master.alice','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.ashwatthama','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});break;
 case 'servant.shakespeare:false': m=createPostOpeningSession({...auth,seed:20261230,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,eventPoolId:pool,startingMasterIds:['master.alice','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});break;
 case 'servant.edison:false': m=createPostOpeningSession({...auth,seed:20261230,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,eventPoolId:pool,startingMasterIds:['master.alice','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.edison','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});break;
 case 'servant.ashwatthama:true': m=createPostOpeningSession({...auth,seed:20261230,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,eventPoolId:pool,startingMasterIds:['master.alice','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.ashwatthama','servant.bb','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});break;
 case 'servant.shakespeare:true': m=createPostOpeningSession({...auth,seed:20261230,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,eventPoolId:pool,startingMasterIds:['master.alice','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.shakespeare','servant.bb','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});break;
 default: throw new Error('Unregistered terrain test roster '+servant+':'+moon);
 }
 const s=m.state,r=s.abilityRuntime!,p=s.players[0]!;
 if(moon){
   const bb=s.players[1]!;
   // BB really opens the Moon Cup in the prior action phase; no synthetic merge.
   advanceAbilityPhase(s,'action',s.round.roundNumber);
   for(const pl of s.players){pl.mana=25;pl.locationId=pl.id===bb.id?'shinto':'magic_workshop';}
   s.currentSituationModifiers=[];Object.assign(s.modeState!,{closedLocations:[],deploymentLimitOnly:{},cardPlayForbids:[]});
   initializeActionTurns(s);s.round.prioritySeat=bb.seat;
   const safe='event.witch_on_the_holy_night.clock_tower';
   expect(s.eventDeck).toContain(safe);s.eventDeck=s.eventDeck.filter(id=>id!==safe);s.eventDeck.unshift(safe);
   const bb1=s.cards.find(c=>c.ownerPlayerId===bb.id&&c.definitionId==='servant.bb.skill.sc-bb-1')!;
   activate(m,bb.id,bb1.instanceId,'sc-bb-1.move-to-moon');choose(m,bb.id,['moon_holy_grail']);
   drain(m);
   expect(s.locationConfig!.enabledLocationIds).toContain('moon_holy_grail');
   advanceAbilityPhase(s,'advance',s.round.roundNumber+1);drain(m);
 }
 // Bounded ordinary advance, retaining the actual loaded catalog and event
 // inventory. Deployment and phantom placement are real public commands.
 s.round.activePhase='advance';s.round.prioritySeat=p.seat;
 for(const pl of s.players){delete pl.locationId;pl.mana=16;pl.vp=pl.id===p.id?0:10;}
 s.currentSituationModifiers=[];Object.assign(s.modeState!,{terrainAssignments:{},closedLocations:[],deploymentLimitOnly:{},cardPlayForbids:[]});
 const old=listEventRuleCandidates(s,r.pack,['event_battlefield']);
 if(old.length)moveEventRuleCandidates(s,r.pack,old.map(x=>x.token),'event_discard');
 expect(m.dispatchPlayerCommand(p.id,{type:'deploy_player',locationId:'miyama_town'}).ok).toBe(true);
 const alice=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.alice.skill.s1')!;
 s.round.prioritySeat=p.seat;activate(m,p.id,alice.instanceId,'alice.s1.deploy');choose(m,p.id,[phantomField]);
 expect(alicePhantom(s,p.id)?.location).toBe(phantomField);
 expect(s.players.find(pl=>pl.id===p.id)?.locationId).toBe('miyama_town');
 return {m,s,p,r};
}
function rankAt(s:ReturnType<typeof prepare>['s'],field:LocationId,eventId=WITCH_RANK_EVENT){
 const r=s.abilityRuntime!;
 const token=listEventRuleCandidates(s,r.pack,['event_deck','event_discard']).find(c=>c.eventCardId===eventId);
 expect(token).toBeDefined();
 moveEventRuleCandidates(s,r.pack,[token!.token],'event_battlefield',{locationId:field,visibility:'public'});
}
function physicalTerrain(s:ReturnType<typeof prepare>['s'],id:string,field:LocationId,phantom:boolean){
 return terrainContributionAt(s,field,id,(phantom?phantomTerrainIndex(s,id,field):assignedTerrainSlotIndex(s,field,id))??-1,true)?.value??0;
}
it('real Alice and Ashwatthama deploy independently, sum each physical effective terrain and quote actual S3 cost',()=>{
 const {m,s,p}=prepare('servant.ashwatthama','shinto');
 const body=physicalTerrain(s,p.id,'miyama_town',false),phantom=physicalTerrain(s,p.id,'shinto',true);
 const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.ashwatthama.skill.sc-ashwatthama-3')!;
 expect(body).toBeGreaterThan(0);expect(phantom).toBeGreaterThan(0);
 expect(totalControlledTerrainBonus(s,p.id)).toBe(body+phantom);
 expect(cardManaCost(s,source.instanceId)).toBe(Math.max(0,7-body-phantom));
 rankAt(s,'shinto');expect(witchRankTerrain(s,'shinto',p.id)).toBe(3);expect(witchRankTerrain(s,'miyama_town',p.id)).toBe(0);
 expect(totalControlledTerrainBonus(s,p.id)).toBe(body+phantom+3);
 expect(cardManaCost(s,source.instanceId)).toBe(Math.max(0,7-body-phantom-3));
},20000);

it('real Alice and Shakespeare acquire the actual ascension; shared original slot terms count once, independent phantom event remains',()=>{
 const {m,s,p}=prepare('servant.shakespeare','shinto');
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=p.seat;
 const shakespeare=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 dispatch(m,p.id,{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 const asc=aliceAscensionSource(s,p.id,ALICE_TERRAIN);expect(asc).toBeDefined();
 expect(asc?.generatedBy).toBe(shakespeare.instanceId);
 const body=physicalTerrain(s,p.id,'miyama_town',false),phantom=physicalTerrain(s,p.id,'shinto',true);
 expect(totalControlledTerrainBonus(s,p.id)).toBe(body+phantom);
 rankAt(s,'shinto');expect(witchRankTerrain(s,'shinto',p.id)).toBe(3);expect(witchRankTerrain(s,'miyama_town',p.id)).toBe(0);
 // No physical identity or activation receipt is manufactured by this test.
 expect(totalControlledTerrainBonus(s,p.id)).toBe(body+phantom+3);
 const restored=restoreMatchSession(m.serializeSession(),auth);
 expect(totalControlledTerrainBonus(restored.state,p.id)).toBe(body+phantom+3);
},20000);

it('real same-site Alice body/phantom do not count two slots',()=>{
 const {s,p}=prepare('servant.ashwatthama','miyama_town');
 const body=physicalTerrain(s,p.id,'miyama_town',false),phantom=physicalTerrain(s,p.id,'miyama_town',true);
 expect(totalControlledTerrainBonus(s,p.id)).toBe(Math.max(body,phantom));
},20000);
it('real Alice with Edison pays and plays the shared global terrain bonus once across both physical sites',()=>{
 const {m,s,p}=prepare('servant.edison','shinto');
 const before=totalControlledTerrainBonus(s,p.id);
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=p.seat;
 const edison=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.edison.skill.sc-edison-3')!;
 dispatch(m,p.id,{type:'skip_normal_move'});playPair(m,p.id,edison.instanceId);
 expect(s.abilityRuntime!.attackPlayFacts?.some(row=>row.instanceId===edison.instanceId&&row.playerId===p.id)).toBe(true);
 expect(totalControlledTerrainBonus(s,p.id)).toBe(before+2);
 rankAt(s,'shinto');expect(witchRankTerrain(s,'shinto',p.id)).toBe(3);
 expect(totalControlledTerrainBonus(s,p.id)).toBe(before+2+3);
},20000);

it('real printed terrain slot suppression reduces the owned terrain but a combat-total-only omission does not',()=>{
 const suppressed=prepare('servant.ashwatthama','shinto','event-set.midsummer');
 const {s,p}=suppressed;
 const body=physicalTerrain(s,p.id,'miyama_town',false);
 const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.ashwatthama.skill.sc-ashwatthama-3')!;
 rankAt(s,'shinto','event.midsummer.seaside_corner_racer');
 expect(physicalTerrain(s,p.id,'shinto',true)).toBe(0);
 expect(totalControlledTerrainBonus(s,p.id)).toBe(body);
 expect(cardManaCost(s,source.instanceId)).toBe(Math.max(0,7-body));
 const omitted=prepare('servant.ashwatthama','shinto');
 const original=totalControlledTerrainBonus(omitted.s,omitted.p.id);
 const costCard=omitted.s.cards.find(c=>c.ownerPlayerId===omitted.p.id&&c.definitionId==='servant.ashwatthama.skill.sc-ashwatthama-3')!;
 const cost=cardManaCost(omitted.s,costCard.instanceId);
 rankAt(omitted.s,'shinto','event.witch_on_the_holy_night.road_home');
 expect(totalControlledTerrainBonus(omitted.s,omitted.p.id)).toBe(original);
 expect(cardManaCost(omitted.s,costCard.instanceId)).toBe(cost);
},20000);
function drain(m:ReturnType<typeof prepare>['m']){
 for(let i=0;i<20;i++){
   const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
   if(d)dispatch(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
   else if(w)dispatch(m,w.controllerId,{type:'decline_this_window',windowId:w.id});
   else return;
 }
 throw Error('Native interaction did not drain');
}

it('real BB C.C.C. merges Alice physical sites; Ashwatthama quotes the greater actual terrain once',()=>{
 const {m,s,p}=prepare('servant.ashwatthama','moon_holy_grail','event-set.witch_on_the_holy_night',true);
 const bb=s.players[1]!;s.round.prioritySeat=bb.seat;
 expect(m.dispatchPlayerCommand(bb.id,{type:'deploy_player',locationId:'miyama_town'}).ok).toBe(true);
 const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.ashwatthama.skill.sc-ashwatthama-3')!;
 const body=physicalTerrain(s,p.id,'miyama_town',false),phantom=physicalTerrain(s,p.id,'moon_holy_grail',true);
 expect(body).toBeGreaterThan(0);expect(phantom).toBeGreaterThan(0);expect(totalControlledTerrainBonus(s,p.id)).toBe(body+phantom);
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=bb.seat;
 const ccc=s.cards.find(c=>c.ownerPlayerId===bb.id&&c.definitionId==='servant.bb.skill.sc-bb-3')!;
 dispatch(m,bb.id,{type:'skip_normal_move'});playPair(m,bb.id,ccc.instanceId);drain(m);
 expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===ccc.instanceId&&f.playerId===bb.id&&!f.faceDown)).toBe(true);
 expect(activeMoonMerge(s)?.other).toBe('miyama_town');
 expect(totalControlledTerrainBonus(s,p.id)).toBe(Math.max(body,phantom));
 expect(cardManaCost(s,source.instanceId)).toBe(Math.max(0,7-Math.max(body,phantom)));
 s.round.activePhase='battle';
 expect(projectCurrentPlayerPowerBreakdowns(s,[p.id])[p.id]?.terrainBonus).toBe(Math.max(body,phantom));
},20000);
it('real Alice ascension remains effective when real BB CCC joins the two physical locations',()=>{
 const {m,s,p}=prepare('servant.shakespeare','moon_holy_grail','event-set.witch_on_the_holy_night',true);
 const bb=s.players[1]!;s.round.prioritySeat=bb.seat;
 expect(m.dispatchPlayerCommand(bb.id,{type:'deploy_player',locationId:'miyama_town'}).ok).toBe(true);
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=p.seat;
 const shakespeare=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 dispatch(m,p.id,{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 expect(aliceAscensionSource(s,p.id,ALICE_TERRAIN)?.generatedBy).toBe(shakespeare.instanceId);
 const body=physicalTerrain(s,p.id,'miyama_town',false),phantom=physicalTerrain(s,p.id,'moon_holy_grail',true);
 expect(body).toBeGreaterThan(0);expect(phantom).toBeGreaterThan(0);expect(totalControlledTerrainBonus(s,p.id)).toBe(body+phantom);
 const beforeEffectiveBody=terrainContributionAt(s,'miyama_town',p.id,assignedTerrainSlotIndex(s,'miyama_town',p.id)??-1)?.value??0;
 const beforeEffectivePhantom=terrainContributionAt(s,'moon_holy_grail',p.id,-1)?.value??0;
 expect(beforeEffectiveBody).toBe(body+phantom);expect(beforeEffectivePhantom).toBe(body+phantom);
 s.round.prioritySeat=bb.seat;
 const ccc=s.cards.find(c=>c.ownerPlayerId===bb.id&&c.definitionId==='servant.bb.skill.sc-bb-3')!;
 dispatch(m,bb.id,{type:'skip_normal_move'});playPair(m,bb.id,ccc.instanceId);drain(m);
 expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===ccc.instanceId&&f.playerId===bb.id&&!f.faceDown)).toBe(true);
 expect(activeMoonMerge(s)?.other).toBe('miyama_town');
 const afterEffectiveBody=terrainContributionAt(s,'miyama_town',p.id,assignedTerrainSlotIndex(s,'miyama_town',p.id)??-1)?.value??0;
 const afterEffectivePhantom=terrainContributionAt(s,'moon_holy_grail',p.id,-1)?.value??0;
 expect(afterEffectiveBody).toBe(beforeEffectiveBody);expect(afterEffectivePhantom).toBe(beforeEffectivePhantom);
 expect(totalControlledTerrainBonus(s,p.id)).toBe(Math.max(afterEffectiveBody,afterEffectivePhantom));
 // This is the existing effective group contribution, not just max printed slot.
 expect(totalControlledTerrainBonus(s,p.id)).toBe(body+phantom);
},20000);
import {projectAbilityFieldPower,projectCurrentPlayerPowerBreakdowns,resolveBattlefield} from '../../src/core/combat-resolver';

it('native Alice shared terrain remains counted once in merged battle score and all viewers',()=>{
 const {m,s,p}=prepare('servant.shakespeare','moon_holy_grail','event-set.witch_on_the_holy_night',true);
 const bb=s.players[1]!;s.round.prioritySeat=bb.seat;
 expect(m.dispatchPlayerCommand(bb.id,{type:'deploy_player',locationId:'miyama_town'}).ok).toBe(true);
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=p.seat;
 const shakespeare=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(m,p.id,shakespeare.instanceId,'sc-shakespeare-2.role-reversal');
 expect(aliceAscensionSource(s,p.id,ALICE_TERRAIN)?.generatedBy).toBe(shakespeare.instanceId);
 const body=physicalTerrain(s,p.id,'miyama_town',false),phantom=physicalTerrain(s,p.id,'moon_holy_grail',true);
 expect(body).toBeGreaterThan(0);expect(phantom).toBeGreaterThan(0);
 s.round.prioritySeat=bb.seat;
 const ccc=s.cards.find(c=>c.ownerPlayerId===bb.id&&c.definitionId==='servant.bb.skill.sc-bb-3')!;
 dispatch(m,bb.id,{type:'skip_normal_move'});playPair(m,bb.id,ccc.instanceId);drain(m);
 expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===ccc.instanceId&&f.playerId===bb.id&&!f.faceDown)).toBe(true);
 expect(activeMoonMerge(s)?.other).toBe('miyama_town');
 const expected=body+phantom;
 expect(totalControlledTerrainBonus(s,p.id)).toBe(expected);
 s.round.activePhase='battle';
 const current=projectCurrentPlayerPowerBreakdowns(s,[p.id])[p.id]!;
 const result=resolveBattlefield(s,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1);
 expect(result).toBeDefined();
 const row=result!.participantBreakdowns.find(x=>x.playerId===p.id)!;
 const actual=row.modifiers.filter(x=>x.source==='location'&&x.payload.targetTag==='terrain').reduce((n,x)=>n+x.value,0);
 expect.soft(current.terrainBonus).toBe(expected);
 expect.soft(projectAbilityFieldPower(s,'miyama_town',[p.id]).get(p.id)).toBe(current.effectivePower);
 const restored=restoreMatchSession(m.serializeSession(),auth);
 expect(projectCurrentPlayerPowerBreakdowns(restored.state,[p.id])[p.id]?.terrainBonus).toBe(expected);
 expect(projectAbilityFieldPower(restored.state,'miyama_town',[p.id]).get(p.id)).toBe(current.effectivePower);
 expect.soft(actual).toBe(expected);
 for(const viewer of [p.id,bb.id,'spectator:test']){
   const view=m.projectToClientState(viewer).view;
   expect.soft(view.battlePowerBreakdownsByPlayer?.[p.id]?.terrainBonus).toBe(expected);
 }
},20000);

it('native Achilles duel suppresses the actual Alice phantom opponent only at the duel battlefield',()=>{
 const {m,s,p}=prepare('servant.shakespeare','shinto');
 const achilles=s.players.find(x=>x.servantCardId==='servant.achilles')!;
 s.round.prioritySeat=achilles.seat;
 expect(m.dispatchPlayerCommand(achilles.id,{type:'deploy_player',locationId:'shinto'}).ok).toBe(true);
 const beforeBody=physicalTerrain(s,p.id,'miyama_town',false),beforePhantom=physicalTerrain(s,p.id,'shinto',true);
 expect(beforeBody).toBeGreaterThan(0);expect(beforePhantom).toBeGreaterThan(0);
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=achilles.seat;
 const duel=s.cards.find(c=>c.ownerPlayerId===achilles.id&&c.definitionId==='servant.achilles.skill.sc-achilles-3')!;
 dispatch(m,achilles.id,{type:'skip_normal_move'});playPair(m,achilles.id,duel.instanceId);drain(m);
 s.round.prioritySeat=achilles.seat;
 activate(m,achilles.id,duel.instanceId,'sc-achilles-3.hero-duel');drain(m);
 expect(s.abilityRuntime!.ongoingEffects.some(e=>e.sourceCardId===duel.instanceId&&e.ruleModifiers.some(x=>x.definition.rule==='terrain_and_external_servant_or_npc_effects'))).toBe(true);
 s.round.activePhase='battle';
 const afterBody=physicalTerrain(s,p.id,'miyama_town',false),afterPhantom=physicalTerrain(s,p.id,'shinto',true);
 const result=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(result).toBeDefined();
 const row=result!.participantBreakdowns.find(x=>x.playerId===p.id)!;
 const actual=row.modifiers.filter(x=>x.source==='location'&&x.payload.targetTag==='terrain').reduce((n,x)=>n+x.value,0);
 expect.soft(afterBody).toBe(beforeBody);
 expect.soft(afterPhantom).toBe(0);
 const restored=restoreMatchSession(m.serializeSession(),auth);
 expect(physicalTerrain(restored.state,p.id,'miyama_town',false)).toBe(beforeBody);
 expect(physicalTerrain(restored.state,p.id,'shinto',true)).toBe(0);
 expect.soft(actual).toBe(0);
},20000);
