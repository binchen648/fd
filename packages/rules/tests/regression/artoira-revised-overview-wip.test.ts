import {expect,it,vi} from 'vitest';
vi.mock('../../../../data/generated/fd-playtest-v1.content-library.json',async()=>{
 const {compileArtoiraRevisedOverviewWip}=await import('../fixtures/artoira-revised-overview-wip');
 return {default:compileArtoiraRevisedOverviewWip()};
});
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,calculateCardPower} from '../../src/ability/interpreter';
import {projectCurrentPlayerPowerBreakdowns} from '../../src/core/combat-resolver';
import {dispatch,finishOpening,humans,playPair,type Session} from '../acceptance/seven-roster-test-helpers';
import {isClimaxRound} from '../../src/core/rule-overrides';
import {immuneToEffectDefeat} from '../../src/ability/effect-defeat';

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
const generatedLuck=(g:Session)=>g.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.generatedBy==='p1-'+OVERVIEW&&c.definitionId==='basic.luck')!;
function boundedPlayField(g:Session){
 const s=g.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{currentSituationIsClimax:false,closedLocations:[],cardPlayForbids:[]});
 const p=s.players[0]!;p.mana=16;p.locationId='miyama_town';
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.prioritySeat=p.seat;
}
it('adds one canonical physical Luck at native game start, keeps combined membership and signed restore',()=>{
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
it('test-only second physical Muramasa: committed same-batch once, signed restore and genuine single close branch',()=>{
 const g=create(true,true);boundedPlayField(g);const s=g.state;
 s.players[0]!.mana=12;s.currentSituationCardId='situation.turning_point';
 for(const p of s.players.filter(p=>p.id!=='p1'&&p.id!=='p2'))p.locationId='recon';
 const basic=(rank:number)=>s.cards.find(c=>c.ownerPlayerId==='p1'&&['deck','hand'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower===rank)!;
 const ordinary=basic(2),other=basic(3);
 expect(ordinary,'real printed two in Shakespeare deck').toBeDefined();expect(other,'real printed three in Shakespeare deck').toBeDefined();
 for(const c of [ordinary,other])if(c.zone==='deck'){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const shakespeare=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 dispatch(g,'p1',{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 const a=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===MASTER+'.skill.ascension')!;
 // Documented only for this test: an additional legitimate physical instance of the actual compiled definition.
 // No second Shakespeare/ascension grant, no forged play fact, pair history, payment or printed X is supplied.
 const b='fixture-artoira-second-physical';s.cards.push({instanceId:b,definitionId:a.definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState[b]={active:false,faceDown:false,playedRound:s.round.roundNumber};
 dispatch(g,'p1',{type:'skip_normal_move'});
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:ordinary.instanceId});
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:a.instanceId});
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:b});
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:other.instanceId});
 dispatch(g,'p1',{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.attackPlayFacts?.filter(f=>[a.instanceId,b].includes(f.instanceId))).toHaveLength(2);
 expect(s.abilityRuntime!.cardState[a.instanceId]?.paidManaOnPlay).toBe(4);expect(s.abilityRuntime!.cardState[b]?.paidManaOnPlay).toBe(4);
 expect(calculateCardPower(s,a.instanceId,0).value).toBe(15);expect(calculateCardPower(s,b,0).value).toBe(10);
 const proof=s.abilityRuntime!.events.filter(e=>e.type==='artoira_muramasa_pair_printed');expect(proof).toHaveLength(1);
 expect(JSON.parse(proof[0]!.details!.ordinaryContributors!)).toEqual(expect.arrayContaining([{instanceId:ordinary.instanceId,definitionId:ordinary.definitionId,rank:2},{instanceId:other.instanceId,definitionId:other.definitionId,rank:3}]));
 const before=restore(g);expect(calculateCardPower(before.state,a.instanceId,0).value).toBe(15);expect(calculateCardPower(before.state,b,0).value).toBe(10);
 // Each negative branch is a new snapshot from the genuine command result, not a fabricated pair receipt.
 const duplicate=restore(g);duplicate.state.abilityRuntime!.events.push(structuredClone(proof[0]!));expect(()=>restore(duplicate)).toThrow();
 const wrong=restore(g);wrong.state.abilityRuntime!.events.find(e=>e.type==='artoira_muramasa_pair_printed')!.details!.aSequence='0';expect(()=>restore(wrong)).toThrow();
 const changed=restore(g);changed.state.abilityRuntime!.events.find(e=>e.type==='artoira_muramasa_pair_printed')!.details!.ordinaryContributors=JSON.stringify([{instanceId:ordinary.instanceId,definitionId:ordinary.definitionId,rank:50}]);expect(()=>restore(changed)).toThrow();
 const p2=s.players.find(p=>p.id==='p2')!;p2.locationId='miyama_town';p2.mana=12;s.round.prioritySeat=p2.seat;
 const spear=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.scathach.skill.sc-scathach-2')!;
 dispatch(g,'p2',{type:'skip_normal_move'});playPair(g,'p2',spear.instanceId);
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=p2.seat;
 dispatch(g,'p2',{type:'activate_ability',cardInstanceId:spear.instanceId,abilityId:'sc-scathach-2.piercing-spear-close'});
 const pending=s.abilityRuntime!.pendingDecision!;expect(pending.candidates).toContain(ordinary.instanceId);expect(pending.candidates).toContain(a.instanceId);
 const closeOrdinary=restore(g);dispatch(closeOrdinary,pending.controllerId,{type:'choose_target',decisionId:pending.id,selectedIds:[ordinary.instanceId]});
 expect(calculateCardPower(closeOrdinary.state,a.instanceId,0).value).toBe(13);expect(calculateCardPower(closeOrdinary.state,b,0).value).toBe(8);
 const ordinaryRestored=restore(closeOrdinary);expect(calculateCardPower(ordinaryRestored.state,a.instanceId,0).value).toBe(13);expect(calculateCardPower(ordinaryRestored.state,b,0).value).toBe(8);
 const closeA=restore(g);dispatch(closeA,pending.controllerId,{type:'choose_target',decisionId:pending.id,selectedIds:[a.instanceId]});
 expect(calculateCardPower(closeA.state,b,0).value).toBe(5);
 expect(calculateCardPower(restore(closeA).state,b,0).value).toBe(5);
},15000);