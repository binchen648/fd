import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {activate,choose,dispatch,finishOpening,humans,playPair} from '../acceptance/seven-roster-test-helpers';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {projectCurrentPlayerPowerBreakdowns} from '../../src/core/combat-resolver';
import {buildTacticalProfile} from '../../src/ai/tactical-profile';
import {createAiPublicMemory,HeuristicPolicy} from '../../src/ai';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {getMasterSaintQuartz} from '../../src/core/saint-quartz';
import {SHIKI_MASTER,SHIKI_EYE,SHIKI_FLASH_STOCK,shikiDamage,shikiCapturedPlayers,shikiRemainingStock,shikiTopCards,validShikiCaptureHistory,validShikiOpeningHistory,validShikiAdditionalHistory,shikiGuessOptions,shikiGuessKey,shikiVisitedLocations,SHIKI_DRAW} from '../../src/ability/shiki-nanaya-native';
function opening(){return createMatchSession({seed:20270102,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
  startingMasterIds:['master.shiki-nanaya','master.shinji','master.dan','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
  startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});}
function begin(count=4){
 const m=opening(),s=m.state,actor=s.players.find(p=>p.masterCardId===SHIKI_MASTER)!.id;
 const d=m.getPlayerView(actor).pendingDecision!;
 expect(d.candidates).toHaveLength(6);expect(d.min).toBe(0);expect(d.max).toBe(4);
 const stock=shikiRemainingStock(s,actor),selected=count===0?[]:[...stock.filter(id=>id.includes(SHIKI_FLASH_STOCK[0])).slice(0,2),...stock.filter(id=>id.includes(SHIKI_FLASH_STOCK[1])).slice(0,2)].slice(0,count);
 const initialDeck=s.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='deck').length;
 choose(m,actor,selected);
 let old:string[]=[];
 if(selected.length){const d=m.getPlayerView(actor).pendingDecision!;expect(d.min).toBe(selected.length);expect(d.max).toBe(selected.length);old=d.candidates.slice(0,selected.length);choose(m,actor,old);}
 finishOpening(m);
 expect(s.abilityRuntime!.openingDeckMembership?.status).toBe('finalized');
 expect(s.cards.filter(c=>c.ownerPlayerId===actor&&['hand','deck'].includes(c.zone))).toHaveLength(initialDeck);
 return {m,s,actor,selected,old};
}
it('real opening allows 0..4 exact equal replacements, six finite stock and deferred Mystic Eyes',()=>{
 const f=begin(),s=f.s,r=s.abilityRuntime!;
 expect(getMasterSaintQuartz(SHIKI_MASTER)).toBe(1);
 expect(shikiRemainingStock(s,f.actor)).toHaveLength(2);
 expect(s.cards.filter(c=>c.ownerPlayerId===f.actor&&c.definitionId===SHIKI_EYE&&c.zone==='skill')).toHaveLength(1);
 expect(f.old.every(id=>s.cards.find(c=>c.instanceId===id)?.zone==='removed_from_game')).toBe(true);
 expect(f.selected.every(id=>s.cards.find(c=>c.instanceId===id)?.zone!=='outside_game')).toBe(true);
 expect(validShikiOpeningHistory(s)).toBe(true);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(f.m.serializeSession())));
 expect(validShikiOpeningHistory(restored.state)).toBe(true);
 const forged=structuredClone(restored.state);forged.abilityRuntime!.events=forged.abilityRuntime!.events.filter(e=>e.type!=='shiki_opening_committed');expect(validShikiOpeningHistory(forged)).toBe(false);
 expect(r.events.filter(e=>e.type==='shiki_opening_committed')).toHaveLength(1);
},20000);
it('zero is a legal original opening choice and never repeats the mandatory window',()=>{
 const f=begin(0);expect(shikiRemainingStock(f.s,f.actor)).toHaveLength(6);expect(f.s.abilityRuntime!.events.filter(e=>e.type==='shiki_opening_committed')).toHaveLength(1);
 expect(validShikiOpeningHistory(f.s)).toBe(true);
},20000);
function capture(f:ReturnType<typeof begin>,target='p2'){
 const {m,s,actor}=f;const p=s.players.find(p=>p.id===actor)!;
 const source=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===SHIKI_EYE)!;
 s.round.prioritySeat=p.seat;
 advanceAbilityPhase(s,'advance',s.round.roundNumber);s.round.prioritySeat=p.seat;
 activate(m,actor,source.instanceId,'shiki.mystic-eyes.capture');
 const options=m.getPlayerView(actor).pendingDecision!.candidates;
 expect(options).toContain(target);expect(options).toContain(actor);
 choose(m,actor,[target]);
 const top=shikiTopCards(s,target),d=m.getPlayerView(actor).pendingDecision!;
 expect(d.candidates).toEqual(top);
 expect(m.getPlayerView(actor).cards.filter(c=>top.includes(c.instanceId)&&c.definitionId)).toHaveLength(top.length);
 for(const viewer of s.players.filter(p=>p.id!==actor))expect(m.getPlayerView(viewer.id).cards.filter(c=>top.includes(c.instanceId))).toHaveLength(0);
 const keep=top.slice(1).reverse();choose(m,actor,[top[0]!]);if(keep.length)choose(m,actor,keep);
 expect(shikiTopCards(s,target).slice(0,keep.length)).toEqual(keep);
 expect(s.cards.find(c=>c.instanceId===top[0])?.zone).toBe('discard');
 expect(shikiDamage(s,actor)).toBe(1);expect(shikiCapturedPlayers(s,actor,true)).toContain(target);
 expect(validShikiCaptureHistory(s)).toBe(true);
 return {source:source.instanceId,target};
}
it('capture privately inspects the actual opponent top, discards one and orders the surviving physical cards',()=>{
 const f=begin();capture(f);
 expect(validShikiCaptureHistory(restoreMatchSession(JSON.parse(JSON.stringify(f.m.serializeSession()))).state)).toBe(true);
 const bad=structuredClone(f.s);bad.abilityRuntime!.events=bad.abilityRuntime!.events.filter(e=>e.type!=='shiki_damage_received');expect(validShikiCaptureHistory(bad)).toBe(false);
},20000);
it('only real incurred damage is deducted at actual round 9 and 11 opening',()=>{
 const f=begin();capture(f);const p=f.s.players.find(p=>p.id===f.actor)!;p.vp=20;
 advanceAbilityPhase(f.s,'round_start',9);expect(f.s.players.find(p=>p.id===f.actor)?.vp).toBe(19);
 advanceAbilityPhase(f.s,'round_start',10);expect(f.s.players.find(p=>p.id===f.actor)?.vp).toBe(19);
 advanceAbilityPhase(f.s,'round_start',11);expect(f.s.players.find(p=>p.id===f.actor)?.vp).toBe(18);
 expect(validShikiCaptureHistory(f.s)).toBe(true);
},20000);
it('same actual captured entrant compels only one of two legal physical Flash Sheath cards',()=>{
 const f=begin(),{m,s,actor}=f;capture(f,'p2');const p=s.players.find(p=>p.id===actor)!,other=s.players.find(p=>p.id==='p2')!;
 p.locationId='miyama_town';other.locationId='magic_workshop';other.mana=16;p.mana=16;
 for(const q of s.players.filter(q=>q.id!==p.id&&q.id!==other.id))q.locationId='recon';
 s.eventPlacements=[];s.currentSituationModifiers=[];
 const ids=f.selected.filter(id=>id.includes(SHIKI_FLASH_STOCK[0]));expect(ids).toHaveLength(2);
 for(const id of ids){const c=s.cards.find(c=>c.instanceId===id)!;c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};}
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=other.seat;
 dispatch(m,other.id,{type:'normal_move',locationId:'miyama_town'});
 const d=m.getPlayerView(actor).pendingDecision!;expect(d.min).toBe(1);expect(d.max).toBe(1);expect(d.candidates.sort()).toEqual(ids.sort());
 expect(m.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(false);
 choose(m,actor,[ids[1]!]);expect(s.cards.find(c=>c.instanceId===ids[1])?.zone).toBe('attack_area');expect(s.cards.find(c=>c.instanceId===ids[0])?.zone).toBe('hand');
},20000);

function combatFixture(){
 const f=begin(),{s,actor}=f,p=s.players.find(p=>p.id===actor)!;
 p.locationId='magic_workshop';p.mana=16;
 for(const q of s.players.filter(q=>q.id!==actor))q.locationId=q.id==='p2'?'miyama_town':'recon';
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[]});
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.startingSeat=p.seat;s.round.prioritySeat=p.seat;initializeActionTurns(s);
 return f;
}
function handStock(f:ReturnType<typeof begin>,def:string){
 const c=f.s.cards.find(c=>f.selected.includes(c.instanceId)&&c.definitionId===def)!;
 expect(c).toBeDefined();c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:f.actor};return c.instanceId;
}
it('actual own movement opens optional Flash Step; real card play, Water Moon reveals one special and returns to a visited place',()=>{
 const f=combatFixture(),{m,s,actor}=f;
 const id=handStock(f,SHIKI_FLASH_STOCK[1]);
 dispatch(m,actor,{type:'normal_move',locationId:'miyama_town'});
 const w=s.abilityRuntime!.responseWindows[0];expect(w?.choices.some(c=>c.cardInstanceId===id&&c.abilityId==='shiki.flash-step.spider')).toBe(true);
 dispatch(m,actor,{type:'resolve_response',windowId:w!.id,cardInstanceId:id,abilityId:'shiki.flash-step.spider'});
 expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
 expect(shikiVisitedLocations(s,actor)).toEqual(expect.arrayContaining(['magic_workshop','miyama_town']));
 const special=s.cards.find(c=>c.instanceId!==id&&f.selected.includes(c.instanceId)&&c.definitionId===SHIKI_FLASH_STOCK[1])!;
 special.zone='hand';special.visibility={scope:'owner_only',ownerPlayerId:actor};
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 activate(m,actor,id,'shiki.flash-step.water');
 expect(m.getPlayerView(actor).pendingDecision?.candidates).toContain(special.instanceId);
 choose(m,actor,[special.instanceId]);expect(m.getPlayerView(actor).pendingDecision?.candidates).toContain('magic_workshop');
 choose(m,actor,['magic_workshop']);
 expect(s.players.find(p=>p.id===actor)?.locationId).toBe('magic_workshop');
 expect(s.cards.find(c=>c.instanceId===special.instanceId)?.zone).toBe('hand');
 expect(s.abilityRuntime!.cardExposureLedger?.some(e=>e.instanceId===special.instanceId&&e.scope==='public')).toBe(true);
 expect(validShikiAdditionalHistory(s)).toBe(true);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 expect(validShikiAdditionalHistory(restored.state)).toBe(true);
 const forged=structuredClone(restored.state);
 const visit=forged.abilityRuntime!.events.find(e=>e.type==='shiki_location_visit')!;
 visit.details!.locationId='recon';
 expect(validShikiAdditionalHistory(forged)).toBe(false);
 const missing=structuredClone(restored.state);
 missing.abilityRuntime!.processedEvents=missing.abilityRuntime!.processedEvents.filter(k=>!k.startsWith('shiki-visit-proof:'));
 expect(validShikiAdditionalHistory(missing)).toBe(false);
},20000);
it.each([true,false])('real Division guess uses public printed choices, actual revealed top and effective defeat, correct=%s',(correct)=>{
 const f=combatFixture(),{m,s,actor}=f,p=s.players.find(p=>p.id===actor)!;
 const id=handStock(f,SHIKI_FLASH_STOCK[0]);
 dispatch(m,actor,{type:'normal_move',locationId:'miyama_town'});
 for(const w of [...s.abilityRuntime!.responseWindows])dispatch(m,w.controllerId,{type:'decline_this_window',windowId:w.id});
 playPair(m,actor,id);
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=p.seat;
 const top=shikiTopCards(s,'p2')[0]!,physical=s.cards.find(c=>c.instanceId===top)!,printed=s.abilityRuntime!.pack.cards[physical.definitionId]!;
 const answer=shikiGuessKey(printed as Parameters<typeof shikiGuessKey>[0]);
 activate(m,actor,id,'shiki.flash-sheath.division');choose(m,actor,['p2']);
 const d=m.getPlayerView(actor).pendingDecision!;expect(d.candidates).toEqual(shikiGuessOptions(s).map(x=>x.id));
 choose(m,actor,[correct?answer:d.candidates.find(x=>x!==answer)!]);
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='shiki_division_committed')!;
 expect(receipt.cardInstanceId).toBe(top);expect(receipt.details?.shown).toBe(answer);expect(shikiDamage(s,actor)).toBe(1);
 expect(s.cards.find(c=>c.instanceId===top)?.zone).toBe('deck');
 expect(s.abilityRuntime!.effectDefeats?.some(e=>e.targetPlayerIds.includes('p2'))??false).toBe(correct);
 expect(validShikiAdditionalHistory(s)).toBe(true);
 const saved=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 expect(validShikiAdditionalHistory(saved.state)).toBe(true);
 const bad=structuredClone(saved.state);bad.abilityRuntime!.events=bad.abilityRuntime!.events.filter(e=>e.type!=='shiki_division_committed');
 expect(validShikiAdditionalHistory(bad)).toBe(false);
},20000);
it.each(['basic','stock','blocked'] as const)('real Kagetsu ascension commits remaining stock once and draws actual top (%s)',kind=>{
 const f=begin(),{m,s,actor}=f;capture(f,'p2');
 const p=s.players.find(p=>p.id===actor)!;p.locationId='miyama_town';p.mana=16;
 for(const q of s.players.filter(q=>q.id!==actor))q.locationId=q.id==='p2'?'miyama_town':'recon';
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[]});
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.startingSeat=p.seat;s.round.prioritySeat=p.seat;initializeActionTurns(s);
 dispatch(m,actor,{type:'skip_normal_move'});
 const remain=shikiRemainingStock(s,actor);
 const source=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(m,actor,source.instanceId,'sc-shakespeare-2.role-reversal');
 const asc=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.shiki-nanaya.skill.ascension');
 expect(asc?.generatedBy).toBe(source.instanceId);expect(remain).toHaveLength(2);
 expect(shikiRemainingStock(s,actor)).toHaveLength(0);
 expect(remain.every(id=>s.cards.find(c=>c.instanceId===id)?.zone==='deck')).toBe(true);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='shiki_stock_committed')).toHaveLength(1);
 // Fixed bounded physical top order; the subsequent draw, payment and play all use the real runtime.
 const top=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='deck'&&(kind==='stock'?remain.includes(c.instanceId):
 s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&(kind!=='blocked'||s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.cost===0)))!;
 expect(top).toBeDefined();
 const ix=s.cards.indexOf(top);s.cards.splice(ix,1);s.cards.unshift(top);
 if(kind==='blocked'){
   s.players.find(p=>p.id===actor)!.locationId='shinto';s.players.find(p=>p.id==='p2')!.locationId='shinto';
   s.eventPlacements=[{eventCardId:'event.witch_on_the_holy_night.kitsy_land',locationId:'shinto',visibility:{scope:'public'},ruleInstanceId:'shiki-kagetsu-kitsy'}];
   refreshDerivedCardPlayForbids(s);
 }
 const damageBefore=shikiDamage(s,actor);
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=p.seat;
 const pending=m.getPlayerView(actor).pendingDecision;
 if(kind!=='blocked'){
   expect(pending?.candidates).toEqual([top.instanceId]);choose(m,actor,[top.instanceId]);
   expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('attack_area');
 }else{
   expect(s.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe(SHIKI_DRAW);
   expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('hand');
 }
 expect(shikiDamage(s,actor)).toBe(damageBefore+Number(kind==='stock'));
 const done=s.abilityRuntime!.events.find(e=>e.type==='shiki_draw_finished')!;
 expect(done.details?.baseId).toBe(top.instanceId);
 expect(done.details?.outcome).toBe(kind==='blocked'?'blocked':'played');
 expect(validShikiAdditionalHistory(s)).toBe(true);
 expect(validShikiAdditionalHistory(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state)).toBe(true);
 const bad=structuredClone(s);bad.abilityRuntime!.events=bad.abilityRuntime!.events.filter(e=>e.type!=='shiki_draw_finished');
 expect(validShikiAdditionalHistory(bad)).toBe(false);
},20000);

it.each([true,false])('Anemia checks an actual previous contested battle, not merely a battlefield location (contested=%s)',contested=>{
 const f=begin(),{m,s,actor}=f;const p=s.players.find(p=>p.id===actor)!;
 p.locationId='miyama_town';p.mana=16;
 for(const q of s.players.filter(q=>q.id!==actor))q.locationId=contested&&q.id==='p2'?'miyama_town':'recon';
 s.eventPlacements=[];s.currentSituationModifiers=[];
 const anemia=()=>projectCurrentPlayerPowerBreakdowns(s,[actor])[actor]?.modifiers.filter(row=>row.label.includes('master.shiki-nanaya.skill.s1a'));
 expect(anemia()).toEqual([]);
 s.round.activePhase='battle';s.round.prioritySeat=7;
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(Object.values(s.abilityRuntime!.trustedBattleResultSnapshots??{}).some(b=>b.battleParticipantIds.includes(actor)&&b.battleParticipantIds.length>1)).toBe(contested);
 advanceAbilityPhase(s,'round_start',2);
 const p2=s.players.find(q=>q.id===actor)!;p2.locationId='miyama_town';
 expect(anemia()?.map(row=>row.value)).toEqual(contested?[-2]:[]);
},20000);

it('ordinary AI selects real Capture targets and completes private discard/order without exposing candidates to opponents',()=>{
 const f=begin(),{m,s,actor}=f,p=s.players.find(p=>p.id===actor)!;
 advanceAbilityPhase(s,'advance',s.round.roundNumber);s.round.prioritySeat=p.seat;
 const eye=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===SHIKI_EYE)!;
 activate(m,actor,eye.instanceId,'shiki.mystic-eyes.capture');
 const policy=new HeuristicPolicy();
 for(let i=0;i<5&&s.abilityRuntime!.pendingDecision;i++){
   const matchView=m.getClientProjection(actor),view=matchView.view;
   const command=policy.decide({view,matchView,seed:20270102+i,seat:p.seat,playerId:actor,config:{difficulty:'standard'},memory:createAiPublicMemory(matchView)}).command;
   expect(command.type).toBe('choose_target');
   dispatch(m,actor,command);
 }
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(shikiDamage(s,actor)).toBe(1);expect(shikiCapturedPlayers(s,actor)).toHaveLength(1);
 expect(validShikiCaptureHistory(s)).toBe(true);
 const row=s.abilityRuntime!.events.find(e=>e.type==='shiki_capture_committed')!;
 const privateIds=JSON.parse(row.details!.top!) as string[];
 for(const op of s.players.filter(q=>q.id!==actor&&q.id!==row.details?.targetPlayerId)){
   const views=m.getPlayerView(op.id).cards;
   expect(views.filter(c=>privateIds.includes(c.instanceId)&&c.zone==='deck')).toHaveLength(0);
 }
},20000);


it('Capture may legally choose self exactly once per game; a later round cannot select the previously captured player',()=>{
 const f=begin(),{m,s,actor}=f;const {source}=capture(f,actor);
 advanceAbilityPhase(s,'round_start',2);advanceAbilityPhase(s,'advance',2);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 activate(m,actor,source,'shiki.mystic-eyes.capture');
 const d=m.getPlayerView(actor).pendingDecision!;expect(d.candidates).not.toContain(actor);expect(d.candidates).toContain('p2');
 const before=shikiDamage(s,actor);
 const rejected=m.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[actor]});
 expect(rejected.ok).toBe(false);expect(shikiDamage(s,actor)).toBe(before);
 choose(m,actor,['p2']);const remaining=shikiTopCards(s,'p2');
 choose(m,actor,[]);choose(m,actor,remaining);
 expect(shikiCapturedPlayers(s,actor)).toEqual([actor,'p2']);
 expect(shikiDamage(s,actor)).toBe(2);
 expect(validShikiCaptureHistory(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state)).toBe(true);
},20000);


it('rejects a real round-nine/eleven damage deduction whose settlement receipt disappears',()=>{
 const f=begin();capture(f);f.s.players.find(p=>p.id===f.actor)!.vp=20;
 advanceAbilityPhase(f.s,'round_start',9);advanceAbilityPhase(f.s,'round_start',11);
 expect(f.s.abilityRuntime!.events.filter(e=>e.type==='shiki_death_vp_loss')).toHaveLength(2);
 expect(validShikiCaptureHistory(restoreMatchSession(JSON.parse(JSON.stringify(f.m.serializeSession()))).state)).toBe(true);
 for(const round of [9,11]){
   const bad=structuredClone(f.s);
   bad.abilityRuntime!.events=bad.abilityRuntime!.events.filter(e=>!(e.type==='shiki_death_settled'&&e.roundNumber===round));
   expect(validShikiCaptureHistory(bad)).toBe(false);
 }
},20000);

it('rejects an actual ascension stock transfer whose committed stock or grant receipt disappears',()=>{
 const f=begin(),{m,s,actor}=f,p=s.players.find(q=>q.id===actor)!;
 p.locationId='miyama_town';p.mana=16;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.startingSeat=p.seat;s.round.prioritySeat=p.seat;initializeActionTurns(s);
 dispatch(m,actor,{type:'skip_normal_move'});
 const remain=shikiRemainingStock(s,actor),source=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(m,actor,source.instanceId,'sc-shakespeare-2.role-reversal');
 const asc=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.shiki-nanaya.skill.ascension')!;
 expect(asc.generatedBy).toBe(source.instanceId);expect(remain.every(id=>s.cards.find(c=>c.instanceId===id)?.zone==='deck')).toBe(true);
 const transfers=s.abilityRuntime!.events.filter(e=>e.type==='visual_card_transition_committed'&&e.sourceCardId===asc.instanceId&&e.abilityId==='shiki.kagetsu.stock'&&e.fromZone==='outside_game'&&e.toZone==='deck');
 expect(transfers.map(e=>e.cardInstanceId).sort()).toEqual([...remain].sort());
 expect(validShikiAdditionalHistory(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state)).toBe(true);
 for(const remove of ['stock','grant','transfer','stock-and-transfer']){
   const bad=structuredClone(s);
   bad.abilityRuntime!.events=bad.abilityRuntime!.events.filter(e=>!((remove==='stock'||remove==='stock-and-transfer')&&e.type==='shiki_stock_committed'||
     remove==='grant'&&e.type==='card_created'&&e.cardInstanceId===asc.instanceId||
     (remove==='transfer'||remove==='stock-and-transfer')&&e.type==='visual_card_transition_committed'&&e.sourceCardId===asc.instanceId&&e.abilityId==='shiki.kagetsu.stock'&&e.fromZone==='outside_game'));
   expect(validShikiAdditionalHistory(bad),remove).toBe(false);
 }
},20000);

it('Division compares the actual printed white power of admitted X cards and separates the green cost from 15 power',()=>{
 const {s}=begin(),pack=s.abilityRuntime!.pack;
 const actual=[
   ['servant.artoriac.skill.sc-artoriac-3','真圆集结誓约之星','X'],
   ['servant.tristan.skill.sc-tristan-2','高声颂爱','X'],
   ['servant.drake.skill.sc-drake-3','暴风雨的航海家','X'],
   ['servant.gil.skill.sc-gil-np','天地乖离开辟之星','15'],
   ['servant.altera.skill.sc-altera-2','军神之剑·泪之星','15']
 ] as const;
 for(const [id,name,power] of actual){
   const def=pack.cards[id]!;
   expect(JSON.parse(decodeURIComponent(shikiGuessKey(def as Parameters<typeof shikiGuessKey>[0])))).toEqual([name,power]);
 }
 expect(pack.cards['servant.gil.skill.sc-gil-np']!.cardFace.cost).toBe(9);
 expect(pack.cards['servant.altera.skill.sc-altera-2']!.cardFace.cost).toBe(12);
},20000);


it('merged native Kariya and Shiki have independent actual AI tactical profile sources',()=>{
 const {s}=begin(),pack=s.abilityRuntime!.pack;
 const a=buildTacticalProfile(pack.characters!['master.kariya']!,pack.cards);
 const b=buildTacticalProfile(pack.characters!['master.shiki-nanaya']!,pack.cards);
 // Static draft profile deliberately describes initial, not later granted cards.
 expect(a.sources.mana).toContain('kariya.worm');
 expect(a.sources.specialDeck).toEqual(expect.arrayContaining(['master.kariya.skill.s3','master.kariya.skill.s4']));
 expect(b.sources.deckSetup).toContain('shiki.demon-hunter.opening');
 expect(b.sources.specialDeck).toContain('master.shiki-nanaya.skill.s2');
},20000);
