import {projectCurrentPlayerPowerBreakdowns} from '../../src/core/combat-resolver';
import {validReinesHistory,isReinesNamedPhysical} from '../../src/ability/reines-abilities';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {expect,it} from 'vitest';
import {createPostOpeningSession,humans,activate,choose,dispatch,playPair} from '../acceptance/seven-roster-test-helpers';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower} from '../../src/ability/interpreter';
import {restoreMatchSession} from '../../src/match-session';
const ids=['master.reines.skill.trimmau-slash','master.reines.skill.trimmau-confession','master.reines.skill.trimmau-wings'];
function prepare(){
 const m=createPostOpeningSession({seed:20270102,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.reines','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
 startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=m.state,p=s.players[0]!;
 for(const pl of s.players){pl.mana=16;pl.locationId=pl.id===p.id?'miyama_town':'magic_workshop';}
 s.currentSituationModifiers=[];s.eventPlacements=[];
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=p.seat;
 dispatch(m,p.id,{type:'skip_normal_move'});
 return {m,s,p,r:s.abilityRuntime!};
}
it('native Reines starts with three authenticated private outside-game cards, then privately chooses one actual physical card',()=>{
 const {m,s,p}=prepare();
 const stock=()=>s.cards.filter(c=>c.ownerPlayerId===p.id&&ids.includes(c.definitionId));
 expect(stock().map(c=>c.definitionId).sort()).toEqual([...ids].sort());
 expect(stock().every(c=>c.zone==='outside_game')).toBe(true);
 const main=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.reines.skill.s1')!;
 const selected=stock().find(c=>c.definitionId===ids[0])!;
 activate(m,p.id,main.instanceId,'reines.alchemist');
 const decision=m.getPlayerView(p.id).pendingDecision!;
 expect(decision.candidates).toContain(selected.instanceId);
 choose(m,p.id,[selected.instanceId]);
 expect(stock().filter(c=>c.zone==='hand').map(c=>c.instanceId)).toEqual([selected.instanceId]);
 for(const viewer of ['p2','spectator:test']){
   const payload=JSON.stringify(m.projectToClientState(viewer));
   expect(payload).not.toContain(selected.instanceId);
 }
 expect(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state.cards.find(c=>c.instanceId===selected.instanceId)?.zone).toBe('hand');
},20000);

function obtain(m:ReturnType<typeof prepare>['m'],def:string){
 const s=m.state,p=s.players[0]!,source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.reines.skill.s1')!;
 const physical=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===def)!;
 activate(m,p.id,source.instanceId,'reines.alchemist');
 choose(m,p.id,[physical.instanceId]);
 return s.cards.find(c=>c.instanceId===physical.instanceId)!;
}
it('actual Trimmau hand-stage power is optional, independently usable and is not a play',()=>{
 const {m,s,p}=prepare();const slash=obtain(m,ids[0]!);
 const before=s.abilityRuntime!.attackPlayFacts?.length??0;
 s.round.activePhase='battle';s.round.prioritySeat=p.seat;
 expect(m.getPlayerView(p.id).legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===slash.instanceId&&a.abilityId==='reines.hand-power')).toBe(true);
 activate(m,p.id,slash.instanceId,'reines.hand-power');
 expect(s.cards.find(c=>c.instanceId===slash.instanceId)?.zone).toBe('hand');
 expect(s.abilityRuntime!.attackPlayFacts?.length??0).toBe(before);
 expect(s.abilityRuntime!.ongoingEffects.some(e=>e.sourceCardId===slash.instanceId&&e.abilityId==='reines.hand-power'&&e.ruleModifiers[0]?.definition.value===2)).toBe(true);
 for(const viewer of ['p2','spectator:test'])expect(JSON.stringify(m.projectToClientState(viewer))).not.toContain(slash.instanceId);
 expect(m.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:slash.instanceId,abilityId:'reines.hand-power'}).ok).toBe(false);
 // Later public visibility must not identify an earlier private hand-stage buff.
 const revealed=s.cards.find(c=>c.instanceId===slash.instanceId)!;
 revealed.zone='discard';
 revealed.visibility={scope:'public'};
 const power=projectCurrentPlayerPowerBreakdowns(s,[p.id])[p.id]!;
 const buff=power.modifiers.find(row=>row.label==='total_power.self_buff');
 expect(buff?.value).toBe(2);
 expect(buff).not.toHaveProperty('origin');
},20000);
it('actual Trimmau slash plays one more legal attack, with normal payment and committed play facts',()=>{
 const {m,s,p}=prepare();const slash=obtain(m,ids[0]!);
 playPair(m,p.id,slash.instanceId);
 s.round.prioritySeat=p.seat;
 const before=s.abilityRuntime!.attackPlayFacts?.length??0;
 activate(m,p.id,slash.instanceId,'reines.slash');
 const d=m.getPlayerView(p.id).pendingDecision!;
 expect(d.candidates.length).toBeGreaterThan(0);
 const chosen=d.candidates.find(id=>s.cards.some(c=>c.instanceId===id&&c.zone==='hand'))??d.candidates[0]!;
 choose(m,p.id,[chosen]);
 expect(s.cards.find(c=>c.instanceId===chosen)?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.attackPlayFacts?.length).toBe(before+1);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='reines_card_play_committed'&&e.cardInstanceId===slash.instanceId)).toHaveLength(1);
},20000);
it('actual Trimmau magic hand-stage mana gain is independent and not a play',()=>{
 const {m,s,p}=prepare();const magic=obtain(m,ids[1]!);
 s.round.activePhase='battle';s.round.prioritySeat=p.seat;
 s.players.find(q=>q.id===p.id)!.mana=4;
 const before=s.players.find(q=>q.id===p.id)!.mana;
 activate(m,p.id,magic.instanceId,'reines.hand-mana');
 expect(s.players.find(q=>q.id===p.id)!.mana).toBe(before+1);
 expect(s.cards.find(c=>c.instanceId===magic.instanceId)?.zone).toBe('hand');
 expect(s.abilityRuntime!.events.some(e=>e.type==='reines_card_play_committed'&&e.cardInstanceId===magic.instanceId)).toBe(false);
 for(const viewer of ['p2','spectator:test'])expect(JSON.stringify(m.projectToClientState(viewer))).not.toContain(magic.instanceId);
},20000);
it('actual Trimmau confession privately inspects a hidden same-place opponent, not a public true-name release',()=>{
 const {m,s,p}=prepare();const magic=obtain(m,ids[1]!);
 const opp=s.players[1]!;opp.locationId='miyama_town';
 playPair(m,p.id,magic.instanceId);s.round.prioritySeat=p.seat;
 expect(s.abilityRuntime!.revealedServants.includes(opp.id)).toBe(false);
 activate(m,p.id,magic.instanceId,'reines.confession');choose(m,p.id,[opp.id]);
 expect(s.abilityRuntime!.revealedServants.includes(opp.id)).toBe(false);
 const skills=s.cards.filter(c=>c.ownerPlayerId===opp.id&&c.zone==='skill'&&c.definitionId.startsWith('servant.'));
 expect(skills.length).toBeGreaterThan(0);
 for(const c of skills)expect(s.abilityRuntime!.cardExposureLedger.some(e=>e.instanceId===c.instanceId&&e.scope==='private_viewers'&&e.viewerIds?.includes(p.id))).toBe(true);
},20000);

it('actual Trimmau wings use reverse action and forward independent hand battle movement',()=>{
 const {m,s,p}=prepare();const wings=obtain(m,ids[2]!);
 // Leave the workshop (the reverse arrow destination) unoccupied.
 for(const peer of s.players.filter(q=>q.id!==p.id))peer.locationId='shinto';
 const from=s.players.find(q=>q.id===p.id)!.locationId!;
 const reverse=s.map.locations.filter(l=>l.movementLinks.includes(from)).map(l=>l.id);
 playPair(m,p.id,wings.instanceId);s.round.prioritySeat=p.seat;
 activate(m,p.id,wings.instanceId,'reines.reverse-step');
 const dest=m.getPlayerView(p.id).pendingDecision!.candidates[0]!;
 expect(reverse).toContain(dest);choose(m,p.id,[dest]);
 expect(s.players.find(q=>q.id===p.id)?.locationId).toBe(dest);
 expect(s.abilityRuntime!.events.some(e=>e.type==='reines_card_play_committed'&&e.cardInstanceId===wings.instanceId)).toBe(true);
 const second=prepare();const wing2=obtain(second.m,ids[2]!);
 for(const peer of second.s.players.filter(q=>q.id!==second.p.id))peer.locationId='magic_workshop';
 second.s.round.activePhase='battle';second.s.round.prioritySeat=second.p.seat;
 const start=second.s.players.find(q=>q.id===second.p.id)!.locationId!;
 const forward=second.s.map.locations.find(l=>l.id===start)!.movementLinks;
 activate(second.m,second.p.id,wing2.instanceId,'reines.hand-step');
 const end=second.m.getPlayerView(second.p.id).pendingDecision!.candidates[0]!;
 expect(forward).toContain(end);choose(second.m,second.p.id,[end]);
 expect(second.s.players.find(q=>q.id===second.p.id)?.locationId).toBe(end);
 expect(second.s.cards.find(c=>c.instanceId===wing2.instanceId)?.zone).toBe('hand');
 expect(second.s.abilityRuntime!.events.some(e=>e.type==='reines_card_play_committed'&&e.cardInstanceId===wing2.instanceId)).toBe(false);
},20000);
it('actual pre-ascension play counts retrospectively, real ascension adds strength and permanent power',()=>{
 const {m,s,p}=prepare();const slash=obtain(m,ids[0]!);
 playPair(m,p.id,slash.instanceId);s.round.prioritySeat=p.seat;
 expect(calculateCardPower(s,slash.instanceId,0).value).toBe(3);
 const shakespeare=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(m,p.id,shakespeare.instanceId,'sc-shakespeare-2.role-reversal');
 const asc=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.reines.skill.ascension')!;
 expect(asc?.generatedBy).toBe(shakespeare.instanceId);
 expect(calculateCardPower(s,slash.instanceId,0).value).toBe(4);
 expect(getEffectiveCardAttributes(s,slash.instanceId)).toEqual(expect.arrayContaining(['力量','迅捷','魔术']));
 const saved=JSON.parse(JSON.stringify(m.serializeSession()));
 const restored=restoreMatchSession(saved);
 expect(calculateCardPower(restored.state,slash.instanceId,0).value).toBe(4);
 const altered=structuredClone(saved);
 altered.state.abilityRuntime.cardPlayCountByInstance[slash.instanceId]=99;
 expect(()=>restoreMatchSession(altered)).toThrow();
},20000);
it('real settled battle invokes Little Devil after score, chooses only an actual predicted elimination loser',()=>{
 const {m,s,p}=prepare();const slash=obtain(m,ids[0]!);
 playPair(m,p.id,slash.instanceId);
 const loser=s.players[1]!,safe=s.players[2]!,rest=s.players.slice(3);
 loser.locationId='miyama_town';safe.locationId='miyama_town';loser.vp=1;safe.vp=25;
 s.players.find(q=>q.id===p.id)!.vp=30;rest.forEach((q,i)=>q.vp=10+i);
 s.round.activePhase='battle';s.round.prioritySeat=7;
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 const pending=s.abilityRuntime!.pendingDecision;
 expect(pending?.context.abilityId).toBe('reines.devil-steal');
 expect(pending?.candidates).toEqual([loser.id]);
 const before=s.players.find(q=>q.id===p.id)!.vp;
 choose(m,p.id,[loser.id]);
 expect(s.players.find(q=>q.id===loser.id)!.vp).toBe(0);
 expect(s.players.find(q=>q.id===p.id)!.vp).toBe(before+1);
},20000);

it('inventory choice is private on pending restore and invalid outsider selection is atomic',()=>{
 const {m,s,p}=prepare();const main=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.reines.skill.s1')!;
 activate(m,p.id,main.instanceId,'reines.alchemist');
 const saved=JSON.parse(JSON.stringify(m.serializeSession()));
 const restored=restoreMatchSession(saved),d=restored.getPlayerView(p.id).pendingDecision!;
 expect(d.candidates).toHaveLength(3);
 const bad=restored.state.cards.find(c=>c.ownerPlayerId!==p.id&&c.zone==='hand')!;
 expect(restored.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:[bad.instanceId]}).ok).toBe(false);
 expect(restored.getPlayerView(p.id).pendingDecision?.candidates).toEqual(d.candidates);
 choose(restored,p.id,[d.candidates[0]!]);
 expect(restored.state.cards.find(c=>c.instanceId===d.candidates[0])?.zone).toBe('hand');
},20000);
it('actual defeat discards every held card, including acquired Trimmau, without changing outside stock',()=>{
 const {m,s,p}=prepare();const slash=obtain(m,ids[0]!);const foe=s.players[1]!;
 foe.locationId='miyama_town';foe.mana=12;
 s.round.prioritySeat=foe.seat;
 dispatch(m,foe.id,{type:'skip_normal_move'});
 const attack=s.cards.find(c=>c.ownerPlayerId===foe.id&&c.zone==='hand'&&typeof s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower==='number'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>0)!;
 playPair(m,foe.id,attack.instanceId);
 const held=s.cards.filter(c=>c.controllerPlayerId===p.id&&c.zone==='hand').map(c=>c.instanceId);
 expect(held).toContain(slash.instanceId);
 s.round.activePhase='battle';s.round.prioritySeat=7;
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(m.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toContain(foe.id);
 for(const id of held)expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('discard');
 expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&ids.includes(c.definitionId)&&c.zone==='outside_game')).toHaveLength(2);
},20000);
it('native quartz rating is exactly one and public card catalog retains the three distinct original faces',async()=>{
 const {getMasterSaintQuartz}=await import('../../src/core/saint-quartz');
 expect(getMasterSaintQuartz('master.reines')).toBe(1);
 const {s}=prepare();
 const faces=ids.map(id=>s.abilityRuntime!.pack.cards[id]!.cardFace);
 expect(faces.map(f=>[f.cost,f.basePower])).toEqual([[1,3],[1,2],[1,4]]);
},20000);

it('a real opponent true-name declaration makes Confession award +4 instead of private inspection',()=>{
 const {m,s,p}=prepare();const magic=obtain(m,ids[1]!);
 const opp=s.players[1]!;opp.locationId='miyama_town';opp.mana=12;
 s.round.prioritySeat=opp.seat;dispatch(m,opp.id,{type:'skip_normal_move'});
 const reveal=s.cards.find(c=>c.ownerPlayerId===opp.id&&c.definitionId==='servant.drake.skill.sc-drake-3')!;
 playPair(m,opp.id,reveal.instanceId);
 for(let i=0;i<8&&(s.abilityRuntime!.pendingDecision||s.abilityRuntime!.responseWindows.length);i++){
   const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
   if(d)choose(m,d.controllerId,d.candidates.slice(0,d.min));
   else if(w)dispatch(m,w.controllerId,{type:'decline_this_window',windowId:w.id});
 }
 expect(s.abilityRuntime!.revealedServants.includes(opp.id)).toBe(true);
 s.round.prioritySeat=p.seat;playPair(m,p.id,magic.instanceId);
 s.round.prioritySeat=p.seat;activate(m,p.id,magic.instanceId,'reines.confession');choose(m,p.id,[opp.id]);
 expect(s.abilityRuntime!.ongoingEffects.some(e=>e.sourceCardId===magic.instanceId&&e.abilityId==='reines.confession'&&e.ruleModifiers[0]?.definition.value===4)).toBe(true);
},20000);

it('restores the real Amakusa copy of a member Reines ascension without treating it as original stock',()=>{
 const m=createPostOpeningSession({seed:20270102,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
   startingMasterIds:['master.amakusa','master.reines','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.drake','servant.shakespeare','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=m.state,amakusa=s.players.find(p=>p.masterCardId==='master.amakusa')!,reines=s.players.find(p=>p.masterCardId==='master.reines')!;
 expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[reines.id]?.['amakusa.memberSeat']).toBe(amakusa.seat);
 for(const pl of s.players){pl.mana=16;pl.locationId='miyama_town';}
 s.currentSituationModifiers=[];s.eventPlacements=[];
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=reines.seat;
 dispatch(m,reines.id,{type:'skip_normal_move'});
 const shakes=s.cards.find(c=>c.ownerPlayerId===reines.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(m,reines.id,shakes.instanceId,'sc-shakespeare-2.role-reversal');
 const asc=s.cards.find(c=>c.ownerPlayerId===reines.id&&c.definitionId==='master.reines.skill.ascension')!;
 expect(asc.generatedBy).toBe(shakes.instanceId);
 expect(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state.cards.some(c=>c.instanceId===asc.instanceId)).toBe(true);
 s.round.prioritySeat=amakusa.seat;dispatch(m,amakusa.id,{type:'skip_normal_move'});
 const provider=s.cards.find(c=>c.ownerPlayerId===amakusa.id&&c.definitionId==='master.amakusa.skill.s1a')!;
 activate(m,amakusa.id,provider.instanceId,'amakusa.s1a.copy');
 expect(m.getPlayerView(amakusa.id).pendingDecision!.candidates).toContain(asc.instanceId);
 choose(m,amakusa.id,[asc.instanceId]);
 const copy=s.cards.find(c=>c.ownerPlayerId===amakusa.id&&c.definitionId===asc.definitionId&&c.generatedBy===provider.instanceId)!;
 expect(copy).toBeDefined();
 expect(copy.instanceId).not.toBe(asc.instanceId);
 expect(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state.cards.some(c=>c.instanceId===copy.instanceId)).toBe(true);
 expect(isReinesNamedPhysical(s,copy)).toBe(false);
 const malformed=structuredClone(s);
 const physical=malformed.cards.find(c=>c.instanceId===copy.instanceId)!;
 physical.generatedBy=shakes.instanceId;
 expect(validReinesHistory(malformed)).toBe(false);
 const missing=structuredClone(s);
 missing.abilityRuntime!.events=missing.abilityRuntime!.events.filter(e=>e.cardInstanceId!==copy.instanceId||e.type!=='amakusa_public_skill_copied');
 expect(validReinesHistory(missing)).toBe(false);
 advanceAbilityPhase(s,'round_end',s.round.roundNumber);
 expect(s.cards.find(c=>c.instanceId===copy.instanceId)?.zone).toBe('removed_from_game');
 advanceAbilityPhase(s,'preparation',s.round.roundNumber+1);
 expect(validReinesHistory(s)).toBe(true);
 expect(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state.cards.find(c=>c.instanceId===copy.instanceId)?.zone).toBe('removed_from_game');
},20000);
it('restores a real Atalanta temporary attack copying formally played Trimmau without increasing native stock or play history',()=>{
 const m=createPostOpeningSession({seed:20270102,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
   startingMasterIds:['master.reines','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.atalanta','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=m.state,p=s.players[0]!;
 for(const pl of s.players){pl.mana=16;pl.locationId=pl.id===p.id?'miyama_town':'magic_workshop';}
 s.currentSituationModifiers=[];s.eventPlacements=[];
 Object.assign(s.modeState!,{terrainAssignments:{miyama_town:[p.id]}});
 s.map.locations.find(l=>l.id==='miyama_town')!.terrainBonuses=[3];
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=p.seat;
 dispatch(m,p.id,{type:'skip_normal_move'});
 const slash=obtain(m,ids[0]!);
 const arrow=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.atalanta.skill.sc-atalanta-2')!;
 for(const c of [arrow,slash])dispatch(m,p.id,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
 dispatch(m,p.id,{type:'confirm_staged_attack'});s.round.prioritySeat=p.seat;
 expect(s.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:slash.instanceId,playerId:p.id,faceDown:false}));
 expect(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state.cards.some(c=>c.instanceId===slash.instanceId)).toBe(true);
 activate(m,p.id,arrow.instanceId,'sc-atalanta-2.copy');
 expect(m.getPlayerView(p.id).pendingDecision!.candidates).toContain(slash.instanceId);
 choose(m,p.id,[slash.instanceId]);
 const copy=s.cards.find(c=>c.generatedBy===arrow.instanceId&&c.definitionId===slash.definitionId)!;
 expect(copy).toBeDefined();expect(copy.instanceId).not.toBe(slash.instanceId);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='reines_card_play_committed'&&e.playerId===p.id)).toHaveLength(1);
 expect(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state.cards.some(c=>c.instanceId===copy.instanceId)).toBe(true);
 expect(isReinesNamedPhysical(s,copy)).toBe(false);
 const malformed=structuredClone(s);
 malformed.abilityRuntime!.cardState[copy.instanceId]!.temporaryAttack!.copiedPlayIndex=999;
 expect(validReinesHistory(malformed)).toBe(false);
 const missing=structuredClone(s);
 delete missing.abilityRuntime!.cardState[copy.instanceId]!.temporaryAttack;
 expect(validReinesHistory(missing)).toBe(false);
},20000);