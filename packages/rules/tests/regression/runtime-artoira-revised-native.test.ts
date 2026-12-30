import {expect,it} from 'vitest';
import {getMasterSaintQuartz} from '../../src/core/saint-quartz';
import {isArtoiraCanonicalLuck,isMuramasaDefinition} from '../../src/ability/artoira-revised-contracts';
import {isRedMasterSkillAuthoringCard} from '../../src/ability/native-master-contracts';
import type {ExecutableCardDefinition} from '../../src/ability/types';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {orderedMuramasaPairPlan,muramasaPairAmounts,validMuramasaPairHistory} from '../../src/ability/artoira-muramasa-pair';
import {advanceAbilityPhase,calculateCardPower,classifyCardPlay} from '../../src/ability/interpreter';
import {projectCurrentPlayerPowerBreakdowns} from '../../src/core/combat-resolver';
import {dispatch,finishOpening,humans,playPair,type Session} from '../acceptance/seven-roster-test-helpers';
import {isClimaxRound} from '../../src/core/rule-overrides';
import {immuneToEffectDefeat} from '../../src/ability/effect-defeat';
import {effectiveCardDefinition,copiedSkillOriginal} from '../../src/ability/temporary-attacks';

const MASTER='master.artoira',OVERVIEW=MASTER+'.skill.s1',OPENING='artoira.revised.opening-luck';
const auth={persistenceSecret:'fb2-49-persistence-secret:'+('3'.repeat(64)),persistenceScope:'fb2-49-persistence-scope:'+('4'.repeat(64))};
function create(shakespeare=false,scathach=false){
 // Explicitly fixed rosters: the helper never chooses a random or catalog-order seat.
 let g:Session;
 if(shakespeare&&scathach){g=createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,offlineReplaySnapshots:'none',seed:17,preserveRosterOrder:true,humanPlayerIds:humans,manualAiSteps:true,eventPoolId:'event-set.midsummer',
  startingMasterIds:['master.artoira','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.shakespeare','servant.scathach','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});}
 else if(shakespeare){g=createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,offlineReplaySnapshots:'none',seed:17,preserveRosterOrder:true,humanPlayerIds:humans,manualAiSteps:true,eventPoolId:'event-set.midsummer',
  startingMasterIds:['master.artoira','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.shakespeare','servant.astolfo','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});}
 else {g=createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,offlineReplaySnapshots:'none',seed:17,preserveRosterOrder:true,humanPlayerIds:humans,manualAiSteps:true,eventPoolId:'event-set.midsummer',
  startingMasterIds:['master.artoira','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});}
 finishOpening(g);return g;
}
const restore=(g:Session)=>restoreMatchSession(g.serializeSession(),auth);
it('an unused Muramasa authority ignores unrelated games but rejects orphan dedicated history',()=>{
 const g=create();
 expect(g.state.cards.some(c=>c.definitionId===MASTER+'.skill.ascension')).toBe(false);
 expect(validMuramasaPairHistory(g.state)).toBe(true);
 const orphan=restore(g);orphan.state.abilityRuntime!.processedEvents.push('artoira-muramasa-proof:orphan');
 expect(validMuramasaPairHistory(orphan.state)).toBe(false);
 expect(()=>restore(orphan)).toThrow();
 const orphanRow=restore(g);orphanRow.state.abilityRuntime!.events.push({type:'artoira_muramasa_activation',playerId:'p1'});
 expect(validMuramasaPairHistory(orphanRow.state)).toBe(false);
 expect(()=>restore(orphanRow)).toThrow();
 expect(validMuramasaPairHistory(g.state)).toBe(true);
},15000);
const generatedLuck=(g:Session)=>g.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.generatedBy==='p1-'+OVERVIEW&&c.definitionId==='basic.luck')!;
function boundedPlayField(g:Session){
 const s=g.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{currentSituationIsClimax:false,closedLocations:[],cardPlayForbids:[]});
 const p=s.players[0]!;p.mana=16;p.locationId='miyama_town';
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.prioritySeat=p.seat;
}
it('adds one canonical physical Luck at native game start, keeps combined membership and signed restore',()=>{
 expect(getMasterSaintQuartz(MASTER)).toBe(3);
 let g=create();const s=g.state,physical=generatedLuck(g);
 expect(physical).toBeDefined();
 expect(s.abilityRuntime!.pack.cards[physical.definitionId]).toMatchObject({cardType:'basic_attack',cardFace:{cost:0,basePower:4,attributes:['\u7279\u6b8a']}});
 expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&['deck','hand'].includes(c.zone))).toHaveLength(13);
 const receipts=s.abilityRuntime!.events.filter(e=>e.abilityId===OPENING&&e.type==='visual_card_transition_committed');
 expect(receipts).toHaveLength(1);expect(receipts[0]).toMatchObject({playerId:'p1',sourceCardId:'p1-'+OVERVIEW,cardInstanceId:physical.instanceId,visibility:'p1',fromZone:'outside_game',toZone:'deck'});
 expect(g.getPlayerView('p2').cards.some(c=>c.instanceId===physical.instanceId)).toBe(false);
 g=restore(g);expect(generatedLuck(g).instanceId).toBe(physical.instanceId);
 expect(g.state.abilityRuntime!.events.filter(e=>e.abilityId===OPENING&&e.type==='visual_card_transition_committed')).toHaveLength(1);
 g.state.abilityRuntime!.events.push(structuredClone(receipts[0]!));expect(()=>restore(g)).toThrow();
},15000);
it('native generated Luck uses common basic attack +1, while the printed face remains 4; climax adds +4 total only while source valid',()=>{
 let g=create();boundedPlayField(g);const s=g.state,luck=generatedLuck(g),source=s.cards.find(c=>c.instanceId==='p1-'+OVERVIEW)!;
 // Bound the actual hand only, without generating or forging a play/activation proof.
 if(luck.zone==='deck'){luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 dispatch(g,'p1',{type:'skip_normal_move'});playPair(g,'p1',luck.instanceId);
 expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===luck.instanceId&&f.playerId==='p1')).toBe(true);
 expect(calculateCardPower(s,luck.instanceId,0).value).toBe(5);
 expect(s.abilityRuntime!.pack.cards[luck.definitionId]?.cardFace.basePower).toBe(4);
 const before=projectCurrentPlayerPowerBreakdowns(s,['p1']).p1!;
 expect(isClimaxRound(s)).toBe(false);
 s.currentSituationCardId='situation.fate_night';s.modeState!.currentSituationIsClimax=true;
 const after=projectCurrentPlayerPowerBreakdowns(s,['p1']).p1!;
 expect(isClimaxRound(s)).toBe(true);expect(after.effectivePower-before.effectivePower).toBe(4);
 expect(after.modifiers.some(m=>m.value===4&&m.label.includes('artoira'))).toBe(true);
 // A cloned invalid physical source cannot continue to grant current benefits.
 const detached=structuredClone(s);detached.cards.find(c=>c.instanceId===source.instanceId)!.zone='removed_from_game';
 expect(calculateCardPower(detached,luck.instanceId,0).value).toBe(4);
 expect(projectCurrentPlayerPowerBreakdowns(detached,['p1']).p1!.effectivePower).toBeLessThan(after.effectivePower);
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=s.players[0]!.seat;
 dispatch(g,'p1',{type:'activate_ability',cardInstanceId:luck.instanceId,abilityId:'basic.luck.immune-to-defeat'});
 expect(immuneToEffectDefeat(s,'p1','miyama_town')).toBe(true);
},15000);

it('native Shakespeare grants Muramasa; it must be appended, pays four, reads other printed basic power rather than its aura and ignores a dark companion',()=>{
 const g=create(true);boundedPlayField(g);const s=g.state,luck=generatedLuck(g);
 if(luck.zone==='deck'){luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const shakespeare=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 dispatch(g,'p1',{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 const muramasa=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===MASTER+'.skill.ascension')!;
 expect(muramasa).toBeDefined();expect(muramasa.zone).toBe('skill');
 dispatch(g,'p1',{type:'skip_normal_move'});
 expect(g.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:muramasa.instanceId}).ok).toBe(false);
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:luck.instanceId});
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:muramasa.instanceId});
 const supplement=g.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown);
 expect(supplement).toBeDefined();dispatch(g,'p1',supplement! as never);
 dispatch(g,'p1',{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===muramasa.instanceId&&f.playerId==='p1'&&!f.faceDown)).toBe(true);
 expect(s.abilityRuntime!.cardState[muramasa.instanceId]?.paidManaOnPlay).toBe(4);
 expect(calculateCardPower(s,luck.instanceId,0).value).toBe(5);
 expect(calculateCardPower(s,muramasa.instanceId,0).value).toBe(4);
 // Real opponent closure, not a hand-crafted false flag: keep Muramasa, close Luck.
 const p2=s.players.find(p=>p.id==='p2')!;p2.locationId='miyama_town';p2.mana=12;s.round.prioritySeat=p2.seat;
 const flute=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.astolfo.skill.sc-astolfo-1')!;
 dispatch(g,'p2',{type:'skip_normal_move'});playPair(g,'p2',flute.instanceId);
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=p2.seat;
 dispatch(g,'p2',{type:'activate_ability',cardInstanceId:flute.instanceId,abilityId:'panic-flute-close-to-one'});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.controllerId).toBe('p1');expect(d.candidates).toContain(muramasa.instanceId);
 dispatch(g,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[muramasa.instanceId]});
 expect(s.abilityRuntime!.cardState[luck.instanceId]?.active).toBe(false);
 expect(calculateCardPower(s,muramasa.instanceId,0).value).toBe(0);
},15000);
function actualAmakusaBenkeiMuramasa(servant="servant.benkei"){
 const g=servant==='servant.atalanta'?createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,offlineReplaySnapshots:'none',seed:17,preserveRosterOrder:true,humanPlayerIds:humans,manualAiSteps:true,eventPoolId:'event-set.midsummer',
  startingMasterIds:['master.amakusa','master.artoira','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.atalanta','servant.shakespeare','servant.scathach','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']}):
 createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,offlineReplaySnapshots:'none',seed:17,preserveRosterOrder:true,humanPlayerIds:humans,manualAiSteps:true,eventPoolId:'event-set.midsummer',
  startingMasterIds:['master.amakusa','master.artoira','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.benkei','servant.shakespeare','servant.scathach','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(g);const s=g.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],currentSituationIsClimax:false});
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=12;}
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.prioritySeat=2;
 const shakespeare=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 dispatch(g,'p2',{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 const declined=s.abilityRuntime!.pendingDecision;if(declined?.controllerId==='p1'&&declined.min===0)dispatch(g,'p1',{type:'choose_target',decisionId:declined.id,selectedIds:[]});
 const original=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId===MASTER+'.skill.ascension')!;
 expect(original).toBeDefined();expect(original.zone).toBe('skill');expect(original.generatedBy).toBe(shakespeare.instanceId);
 s.round.prioritySeat=1;dispatch(g,'p1',{type:'skip_normal_move'});
 const provider=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.amakusa.skill.s1a')!;
 const activate={type:'activate_ability' as const,cardInstanceId:provider.instanceId,abilityId:'amakusa.s1a.copy'};
 dispatch(g,'p1',activate);const copyChoice=s.abilityRuntime!.pendingDecision!;expect(copyChoice.candidates).toContain(original.instanceId);
 dispatch(g,'p1',{type:'choose_target',decisionId:copyChoice.id,selectedIds:[original.instanceId]});
 const copies=()=>s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.generatedBy===provider.instanceId&&c.definitionId===original.definitionId);
 expect(copies()).toHaveLength(1);
 return {g,s,original,activate,copies};
}
it('real Amakusa copies a native publicly granted Muramasa once; a repeated activation cannot create second or third same-round copies',()=>{
 const {g,s,activate,copies}=actualAmakusaBenkeiMuramasa();
 const before=s.abilityRuntime!.events.filter(e=>e.type==='amakusa_public_skill_copied').length;
 for(let i=0;i<2;i++)expect(g.dispatchPlayerAction('p1',activate).ok).toBe(false);
 expect(copies()).toHaveLength(1);expect(s.abilityRuntime!.events.filter(e=>e.type==='amakusa_public_skill_copied')).toHaveLength(before);
 expect(restore(g).state.cards.some(c=>c.instanceId===copies()[0]!.instanceId)).toBe(true);
},15000);
it('real Benkei copies the other public Muramasa after true same-location play; physical red master copy must still enter attack classification',()=>{
 const {g,s,original,copies}=actualAmakusaBenkeiMuramasa();
 // No copy is used yet: the original remains eligible to play this action.
 s.round.prioritySeat=2;dispatch(g,'p2',{type:'skip_normal_move'});
 const regular=g.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'))!;
 expect(regular).toBeDefined();dispatch(g,'p2',regular as never);dispatch(g,'p2',{type:'stage_attack_card',cardInstanceId:original.instanceId});
 const supplement=g.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;expect(supplement).toBeDefined();dispatch(g,'p2',supplement as never);dispatch(g,'p2',{type:'confirm_staged_attack'});
 const offer=s.abilityRuntime!.pendingDecision!;expect(offer.controllerId).toBe('p1');expect(offer.target.id).toBe('copy-opponent-skill-discard');
 dispatch(g,'p1',{type:'choose_target',decisionId:offer.id,selectedIds:[offer.candidates[0]!]});
 const benkei=s.cards.find(c=>c.ownerPlayerId==='p1'&&copiedSkillOriginal(s,c)?.original.id===original.definitionId)!;
 expect(benkei).toBeDefined();expect(copies()).toHaveLength(1);expect(benkei.instanceId).not.toBe(copies()[0]!.instanceId);
 const copied=effectiveCardDefinition(s,benkei.instanceId);expect(copied?.cardFace.basePower).toEqual(s.abilityRuntime!.pack.cards[original.definitionId]?.cardFace.basePower);
 // The physical copy is not automatically granted the original's additional-play marker, but its printed attack identity must survive.
 expect(classifyCardPlay(copied)).toEqual({playKind:'attack',destinationZone:'attack_area'});
 expect(copied?.additionalPlay).toBeUndefined();expect(copied?.abilities.some(a=>a.effects.some(e=>e.type==='append_only_rule'))).toBe(false);
 // Actual same-actor pair: Benkei's copy uses a regular slot, Amakusa's authentic canonical copy uses the additional slot.
 s.round.prioritySeat=1;
 const originalRank5=s.cards.find(c=>c.ownerPlayerId==='p1'&&['deck','hand'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower===5)!;
 expect(originalRank5).toBeDefined();if(originalRank5.zone==='deck'){originalRank5.zone='hand';originalRank5.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const first=copies()[0]!;
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:originalRank5.instanceId});
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:first.instanceId});
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:benkei.instanceId});
 dispatch(g,'p1',{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.cardState[first.instanceId]?.paidManaOnPlay).toBe(4);expect(s.abilityRuntime!.cardState[benkei.instanceId]?.paidManaOnPlay).toBe(4);
 expect(s.cards.find(c=>c.instanceId===benkei.instanceId)?.zone).toBe('attack_area');
 expect(calculateCardPower(s,first.instanceId,0).value).toBe(15);expect(calculateCardPower(s,benkei.instanceId,0).value).toBe(10);
 const paired=restore(g);expect(calculateCardPower(paired.state,first.instanceId,0).value).toBe(15);expect(calculateCardPower(paired.state,benkei.instanceId,0).value).toBe(10);
 // A genuinely paid live physical pair without its paired historical authority
 // cannot enter the new no-Muramasa early-out, even if both halves are removed.
 const unproven=restore(g),unprovenRt=unproven.state.abilityRuntime!;
 unprovenRt.events=unprovenRt.events.filter(e=>e.type!=='artoira_muramasa_pair_printed'&&e.type!=='artoira_muramasa_activation');
 unprovenRt.processedEvents=unprovenRt.processedEvents.filter(key=>!key.startsWith('artoira-muramasa-proof:'));
 expect(validMuramasaPairHistory(unproven.state)).toBe(false);
 expect(()=>restore(unproven)).toThrow();
 const proof=s.abilityRuntime!.events.find(e=>e.type==='artoira_muramasa_pair_printed')!;
 expect(JSON.parse(proof.details!.ordinaryContributors!)).toEqual([{instanceId:originalRank5.instanceId,definitionId:originalRank5.definitionId,rank:5}]);
 const duplicate=restore(g);duplicate.state.abilityRuntime!.events.push(structuredClone(proof));expect(()=>restore(duplicate)).toThrow();
 const wrong=restore(g);wrong.state.abilityRuntime!.events.find(e=>e.type==='artoira_muramasa_pair_printed')!.details!.aSequence='0';expect(()=>restore(wrong)).toThrow();
 const changed=restore(g);changed.state.abilityRuntime!.events.find(e=>e.type==='artoira_muramasa_pair_printed')!.details!.ordinaryContributors=JSON.stringify([{instanceId:originalRank5.instanceId,definitionId:originalRank5.definitionId,rank:50}]);expect(()=>restore(changed)).toThrow();

 // Real Scathach closure at a bounded two-participant battlefield, after both copies were actually played.
 const p2=s.players.find(p=>p.id==='p2')!,p3=s.players.find(p=>p.id==='p3')!;p2.locationId='recon';p3.locationId='miyama_town';s.round.prioritySeat=p3.seat;
 const spear=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='servant.scathach.skill.sc-scathach-2')!;
 dispatch(g,'p3',{type:'skip_normal_move'});playPair(g,'p3',spear.instanceId);
 // Benkei's real opponent-play prompt is not stale. Decline it explicitly.
 const response=s.abilityRuntime!.pendingDecision;
 if(response){expect(response.controllerId).toBe('p1');expect(response.min).toBe(0);dispatch(g,response.controllerId,{type:'choose_target',decisionId:response.id,selectedIds:[]});}
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=p3.seat;
 dispatch(g,'p3',{type:'activate_ability',cardInstanceId:spear.instanceId,abilityId:'sc-scathach-2.piercing-spear-close'});
 const close=s.abilityRuntime!.pendingDecision!;expect(close.candidates).toContain(first.instanceId);
 const closeOrdinary=restore(g);expect(close.candidates).toContain(originalRank5.instanceId);
 dispatch(closeOrdinary,close.controllerId,{type:'choose_target',decisionId:close.id,selectedIds:[originalRank5.instanceId]});
 expect(calculateCardPower(closeOrdinary.state,first.instanceId,0).value).toBe(10);
 expect(calculateCardPower(closeOrdinary.state,benkei.instanceId,0).value).toBe(5);
 expect(calculateCardPower(restore(closeOrdinary).state,first.instanceId,0).value).toBe(10);
 // Both authority pieces are genuine; moving the pair row past its real
 // intake/callback boundary must still be rejected after authenticated save.
 const shifted=restore(closeOrdinary),sr=shifted.state.abilityRuntime!;
 const pairIndex=sr.events.findIndex(e=>e.type==='artoira_muramasa_pair_printed');
 const [pair]=sr.events.splice(pairIndex,1);sr.events.push(pair!);
 expect(()=>restore(shifted)).toThrow();


 dispatch(g,close.controllerId,{type:'choose_target',decisionId:close.id,selectedIds:[first.instanceId]});
 expect(calculateCardPower(s,benkei.instanceId,0).value).toBe(5);
 expect(calculateCardPower(restore(g).state,benkei.instanceId,0).value).toBe(5);
},15000);

it('bounded pure planner: each of three authenticated epochs would pair once, ordered AB, AC, BC',()=>{
 const sources=[{id:'A',epoch:'10'},{id:'B',epoch:'20'},{id:'C',epoch:'30'}];
 const contributions:Record<string,number>={A:0,B:0,C:0};
 const order=orderedMuramasaPairPlan([sources[2]!,sources[0]!,sources[1]!]);
 expect(order.map(([a,b])=>a.id+b.id)).toEqual(['AB','AC','BC']);
 for(const [a,b] of order){const {aReceives,bReceives}=muramasaPairAmounts(5,contributions[a.id]!,contributions[b.id]!);contributions[a.id]!+=aReceives;contributions[b.id]!+=bReceives;}
 expect(Object.fromEntries(Object.entries(contributions).map(([id,n])=>[id,n+5]))).toEqual({A:35,B:40,C:30});
},15000);


it('real Amakusa and Atalanta: paid Muramasa first, then a real temporary copy enters and first-coexistence pairs exactly once',()=>{
 const {g,s,copies}=actualAmakusaBenkeiMuramasa('servant.atalanta');
 const p1=s.players[0]!;p1.locationId='shinto';p1.mana=25;
 Object.assign(s.modeState!,{terrainAssignments:{shinto:['p1']}});
 s.map.locations.find(l=>l.id==='shinto')!.terrainBonuses=[3];
 s.round.prioritySeat=p1.seat;
 const arrow=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.atalanta.skill.sc-atalanta-2')!;
 const ordinary=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&typeof s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower==='number')!;
 const first=copies()[0]!;
 expect(arrow&&ordinary&&first).toBeTruthy();
 for(const c of [arrow,first,ordinary])dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
 dispatch(g,'p1',{type:'confirm_staged_attack'});
 const sum=calculateCardPower(s,first.instanceId,0).value;
 expect(sum).toBeGreaterThan(0);expect(s.abilityRuntime!.events.filter(e=>e.type==='artoira_muramasa_pair_printed')).toHaveLength(0);
 const activation=s.abilityRuntime!.events.filter(e=>e.type==='artoira_muramasa_activation');
 expect(activation).toHaveLength(1);expect(activation[0]!.sourceCardId).toBe(first.instanceId);
 const facts=structuredClone(s.abilityRuntime!.attackPlayFacts),mana=p1.mana;
 dispatch(g,'p1',{type:'activate_ability',cardInstanceId:arrow.instanceId,abilityId:'sc-atalanta-2.copy'});
 const decision=s.abilityRuntime!.pendingDecision!;expect(decision.candidates).toContain(first.instanceId);
 dispatch(g,'p1',{type:'choose_target',decisionId:decision.id,selectedIds:[first.instanceId]});
 const second=s.cards.find(c=>c.generatedBy===arrow.instanceId&&c.definitionId===first.definitionId)!;
 expect(second).toBeDefined();expect(s.abilityRuntime!.attackPlayFacts).toEqual(facts);expect(p1.mana).toBe(mana);
 expect(calculateCardPower(s,first.instanceId,0).value).toBe(3*sum);
 expect(calculateCardPower(s,second.instanceId,0).value).toBe(2*sum);
 const restored=restore(g);
 expect(calculateCardPower(restored.state,first.instanceId,0).value).toBe(3*sum);
 expect(calculateCardPower(restored.state,second.instanceId,0).value).toBe(2*sum);
 expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='artoira_muramasa_pair_printed')).toHaveLength(1);
 const wrong=restore(g);wrong.state.abilityRuntime!.events.find(e=>e.type==='artoira_muramasa_activation'&&e.sourceCardId===second.instanceId)!.details!.originalActivation='0';expect(()=>restore(wrong)).toThrow();
 // Actual end-of-round expiry, not hand-written zone or epoch: both copied
 // originals have their normal cleanup, and no obsolete partner contribution.
 const oldRound=restored.state.round.roundNumber;
 advanceAbilityPhase(restored.state,'round_end',oldRound);
 expect(restored.state.cards.some(c=>c.instanceId===second.instanceId)).toBe(false);
 expect(restored.state.cards.find(c=>c.instanceId===first.instanceId)?.zone).toBe('removed_from_game');
 expect(restore(restored).state.abilityRuntime!.events.filter(e=>e.type==='artoira_muramasa_pair_printed')).toHaveLength(1);
 advanceAbilityPhase(restored.state,'preparation',oldRound+1);
 expect(restored.state.round.roundNumber).toBe(oldRound+1);
 expect(restore(restored).state.abilityRuntime!.events.filter(e=>e.type==='artoira_muramasa_activation')).toHaveLength(2);

},15000);


it('a signed but ungranted extra canonical physical Muramasa cannot manufacture a new activation epoch',()=>{
 const g=create(true);boundedPlayField(g);const s=g.state;
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 dispatch(g,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 const a=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===MASTER+'.skill.ascension')!;
 const forged=restore(g),f=forged.state;
 const copy={...a,instanceId:'ungranted-canonical-muramasa',generatedBy:undefined,zone:'attack_area' as const};
 f.cards.push(copy);f.abilityRuntime!.cardState[copy.instanceId]={active:true,faceDown:false,playedRound:f.round.roundNumber};
 expect(()=>restore(forged)).toThrow();
},15000);


it('native Muramasa returned by real standard cleanup can be played in a later round with a different activation epoch',()=>{
 const g=create(true);boundedPlayField(g);const s=g.state,p1=s.players[0]!;
 const provider=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 dispatch(g,'p1',{type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 const muramasa=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===MASTER+'.skill.ascension')!;
 function actualPlay(){
  const state=g.state;const p=state.players[0]!;
  p.mana=16;p.locationId='miyama_town';state.round.prioritySeat=p.seat;
  dispatch(g,'p1',{type:'skip_normal_move'});
  const one=g.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'))!;
  expect(one).toBeDefined();dispatch(g,'p1',one as never);dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:muramasa.instanceId});
  const two=g.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;
  expect(two).toBeDefined();dispatch(g,'p1',two as never);dispatch(g,'p1',{type:'confirm_staged_attack'});
 }
 actualPlay();
 const first=s.abilityRuntime!.events.find(e=>e.type==='artoira_muramasa_activation')!;
 expect(first).toBeDefined();expect(restore(g).state.abilityRuntime!.events.filter(e=>e.type==='artoira_muramasa_activation')).toHaveLength(1);
 // Bounded phase setup as other acceptance tests; zone return and next-round
 // state are the actual MatchSession cleanup/round-start writers.
 s.round.activePhase='cleanup';
 expect(g.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 expect(s.cards.find(c=>c.instanceId===muramasa.instanceId)?.zone).toBe('skill');
 expect(g.runUntilHumanInputOrStop()).toBe('human_input');
 expect(s.round.roundNumber).toBe(2);
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;Object.assign(s.modeState!,{currentSituationIsClimax:false,closedLocations:[],cardPlayForbids:[]});
 advanceAbilityPhase(s,'action',s.round.roundNumber);
 actualPlay();
 const history=s.abilityRuntime!.events.filter(e=>e.type==='artoira_muramasa_activation');
 expect(history).toHaveLength(2);expect(history[1]!.sourceCardId).toBe(first.sourceCardId);expect(history[1]!.roundNumber).toBe(2);
 expect(Number(history[1]!.details!.epoch)).toBeGreaterThan(Number(first.details!.epoch));
 expect(history[1]!.details!.playSequence).not.toBe(first.details!.playSequence);
 expect(restore(g).state.abilityRuntime!.events.filter(e=>e.type==='artoira_muramasa_activation')).toHaveLength(2);
 // Server-signed negative: an extra proof with a new serial but the same
 // actual formal play/physical sequence cannot invent a second activation.
 const forged=restore(g),rt=forged.state.abilityRuntime!;
 const duplicate=structuredClone(history[1]!);duplicate.details!.epoch=String(++rt.sequence);
 rt.events.push(duplicate);
 rt.processedEvents.push('artoira-muramasa-proof:'+JSON.stringify([duplicate.type,duplicate.roundNumber,duplicate.playerId,duplicate.sourceCardId,duplicate.cardInstanceId,duplicate.details]));
 expect(()=>restore(forged)).toThrow();

},15000);


it('printed Muramasa remains an exact red master attack and not a servant or innate source; live colors never replace its authored face',()=>{
 const r=create().state.abilityRuntime!;
 const muramasa=r.pack.cards[MASTER+'.skill.ascension']!;
 const luck=r.pack.cards['basic.luck'] as ExecutableCardDefinition;
 expect(isMuramasaDefinition(muramasa)).toBe(true);expect(isArtoiraCanonicalLuck(luck)).toBe(true);
 expect(isRedMasterSkillAuthoringCard(muramasa)).toBe(true);
 expect(isRedMasterSkillAuthoringCard({...muramasa,cardType:'servant_skill'})).toBe(false);
 expect(isRedMasterSkillAuthoringCard({...muramasa,playTiming:{mode:'ability_only'}})).toBe(false);
 expect(isRedMasterSkillAuthoringCard(luck)).toBe(false);
 expect(isMuramasaDefinition({...muramasa,cardType:'servant_skill'})).toBe(false);
 expect(isMuramasaDefinition({...muramasa,playTiming:{mode:'ability_only'}})).toBe(false);
 expect(isMuramasaDefinition({...muramasa,cardFace:{...muramasa.cardFace,attributes:['宝具','力量']}})).toBe(false);
 expect(isMuramasaDefinition({...muramasa,cardFace:{...muramasa.cardFace,attributes:['特殊','宝具']}})).toBe(false);
 expect(isArtoiraCanonicalLuck({...luck,cardFace:{...luck.cardFace,attributes:['力量']}})).toBe(false);
},15000);
