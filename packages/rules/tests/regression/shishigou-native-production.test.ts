import {it,expect} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower,isCanonicalGenericPendingDecisionForRestore,isDeferredAbilityRuntimeProvenanceValidForRestore} from '../../src/ability/interpreter';
import {cardManaCost} from '../../src/ability/interpreter';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {physicalCardFaceStateMatches} from '../../src/core/card-source-state';
import {getMasterSaintQuartz} from '../../src/core/saint-quartz';
import {COLD_MASTER,COLD_SOURCE,COLD_STORE,COLD_REVEAL,COLD_REVEAL_SLOT,COLD_ATTRIBUTE,COLD_POWER_TARGET,COLD_CAST,ASC_SOURCE,ASC_CAST,ASC_FINISH,validColdStorageForRestore} from '../../src/ability/shishigou-cold-storage';
import {assignDeploymentTerrain,ownedTerrainBase} from '../../src/ability/terrain-state';
import {terrainBonusAt} from '../../src/core/terrain-advantage';
import {finishOpening,humans,dispatch,playPair,type Session} from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'shishigou-native-secret:'+('1'.repeat(64)),persistenceScope:'shishigou-native-scope:'+('2'.repeat(64))};
const sourceId='p1-'+COLD_SOURCE;
function create(servant:'servant.muramasa'|'servant.gawain'|'servant.shakespeare'='servant.muramasa'){
 const options={...auth,seed:17,humanPlayerIds:humans,manualAiSteps:true,eventPoolId:'event-set.midsummer',offlineReplaySnapshots:'none' as const};
 const m=servant==='servant.gawain' ? createMatchSession({...options,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.shishigou','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
 startingServantIds:['servant.gawain','servant.astolfo','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']}) : servant==='servant.shakespeare' ? createMatchSession({...options,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.shishigou','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
 startingServantIds:['servant.shakespeare','servant.astolfo','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']}) : createMatchSession({...options,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.shishigou','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
 startingServantIds:['servant.muramasa','servant.astolfo','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(m);return m;
}
function action(m:Session,round:number,location:'magic_workshop'|'miyama_town'){
 const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],currentSituationIsClimax:false});
 advanceAbilityPhase(s,'action',round);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 s.players[0]!.locationId=location;s.players[0]!.mana=16;
}
function takeBasic(m:Session,attr:string){
 const s=m.state,c=s.cards.find(c=>c.ownerPlayerId==='p1'&&['deck','hand'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&getEffectiveCardAttributes(s,c.instanceId).includes(attr));
 expect(c).toBeDefined();if(c!.zone==='deck'){c!.zone='hand';c!.visibility={scope:'owner_only',ownerPlayerId:'p1'};}return c!;
}
const choose=(m:Session,ids:string[])=>dispatch(m,'p1',{type:'choose_target',decisionId:m.state.abilityRuntime!.pendingDecision!.id,selectedIds:ids});
function store(m:Session,id:string){
 const s=m.state;
 dispatch(m,'p1',{type:'skip_normal_move'});dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:true});
 const supplement=m.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==id);
 expect(supplement).toBeDefined();dispatch(m,'p1',supplement! as never);dispatch(m,'p1',{type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=s.players[0]!.seat;
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:COLD_STORE});
 const d=s.abilityRuntime!.pendingDecision!,i=d.context.selections.coldStorageBoundIds!.indexOf(id);expect(i).toBeGreaterThanOrEqual(0);choose(m,[d.candidates[i]!]);
}
function nextRound(m:Session){
 const native=m as unknown as {resolveBattlePhase():void;finalizeStandardRoundEnd():void;startNextRound():boolean};
 native.resolveBattlePhase();native.finalizeStandardRoundEnd();expect(native.startNextRound()).toBe(true);finishOpening(m);expect(m.state.round.roundNumber).toBe(2);
}
function reveal(m:Session,id:string){
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:COLD_REVEAL});
 const d=m.state.abilityRuntime!.pendingDecision!,i=d.context.selections.coldStorageBoundIds!.indexOf(id);expect(d.target.id).toBe(COLD_REVEAL_SLOT);expect(i).toBeGreaterThanOrEqual(0);
 expect(JSON.stringify(m.getPlayerView('p1').pendingDecision)).not.toContain(id);expect(isCanonicalGenericPendingDecisionForRestore(m.state,d)).toBe(true);
 choose(m,[d.candidates[i]!]);
}
it('production necromancy has the native four stones, original five faces, and reference cards cannot cast directly',()=>{
 const m=create(),s=m.state,p=s.players[0]!;
 expect(p.masterCardId).toBe(COLD_MASTER);expect(getMasterSaintQuartz(COLD_MASTER)).toBe(4);
 expect(s.abilityRuntime!.pack.characters![COLD_MASTER]?.cardIds).toEqual(expect.arrayContaining([COLD_SOURCE,COLD_MASTER+'.skill.s2',COLD_MASTER+'.skill.s3',COLD_MASTER+'.command-spell',ASC_SOURCE]));
 expect(s.cards.some(c=>c.definitionId===ASC_SOURCE)).toBe(false);
 action(m,1,'miyama_town');
 for(const suffix of ['s2','s3']){const c=s.cards.find(c=>c.definitionId===COLD_MASTER+'.skill.'+suffix)!;expect(c).toBeDefined();expect(m.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===c.instanceId)).toBe(false);}
});
it('native cold special: actual paired hidden play, blind removal, signed public reveal and real basic power double',()=>{
 let m=create();action(m,1,'magic_workshop');
 const secret=takeBasic(m,'特殊');store(m,secret.instanceId);
 expect(m.state.cards.find(c=>c.instanceId===secret.instanceId)?.visibility.scope).toBe('hidden_until_trigger');
 expect(physicalCardFaceStateMatches(m.state,secret.instanceId,true)).toBe(true);expect(physicalCardFaceStateMatches(m.state,secret.instanceId,false)).toBe(false);expect(physicalCardFaceStateMatches(m.state,'missing-physical-entity',false)).toBe(false);
 const wrongFace=structuredClone(m.state);wrongFace.abilityRuntime!.cardState[secret.instanceId]!.faceDown=false;expect(validColdStorageForRestore(wrongFace)).toBe(false);
 for(const id of ['p1','p2','spectator'])expect(m.getPlayerView(id).cards.some(c=>c.instanceId===secret.instanceId)).toBe(false);
 m=restoreMatchSession(m.serializeSession(),auth);nextRound(m);action(m,2,'miyama_town');const target=takeBasic(m,'力量');
 dispatch(m,'p1',{type:'skip_normal_move'});playPair(m,'p1',target.instanceId);
 const before=calculateCardPower(m.state,target.instanceId,0).value;
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(m.state)).toBe(true);m=restoreMatchSession(m.serializeSession(),auth);
 reveal(m,secret.instanceId);expect(m.state.abilityRuntime!.pendingDecision?.target.id).toBe(COLD_POWER_TARGET);
 expect(m.state.abilityRuntime!.pendingDecision?.candidates).toContain(target.instanceId);
 expect(validColdStorageForRestore(m.state)).toBe(true);expect(isCanonicalGenericPendingDecisionForRestore(m.state,m.state.abilityRuntime!.pendingDecision!)).toBe(true);
 m=restoreMatchSession(m.serializeSession(),auth);const invalid=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:m.state.abilityRuntime!.pendingDecision!.id,selectedIds:[secret.instanceId]});expect(invalid.ok).toBe(false);
 choose(m,[target.instanceId]);expect(calculateCardPower(m.state,target.instanceId,0).value).toBe(before*2);
 expect(m.state.abilityRuntime!.events.find(e=>e.type===COLD_CAST)?.details).toMatchObject({spell:'special',target:target.instanceId});
 m=restoreMatchSession(m.serializeSession(),auth);expect(calculateCardPower(m.state,target.instanceId,0).value).toBe(before*2);
 expect(m.state.abilityRuntime!.cardState[secret.instanceId]!.shishigouColdStorage?.status).toBe('consumed');
 expect(physicalCardFaceStateMatches(m.state,secret.instanceId,false)).toBe(true);expect(physicalCardFaceStateMatches(m.state,secret.instanceId,true)).toBe(false);
});
it('bounded physical Gawain dark attack (not an ordinary red-skill play) reveals two matching options but commits exactly one, with no target safely consumed',()=>{
 const m=create('servant.gawain');action(m,1,'magic_workshop');const s=m.state,c=s.cards.find(c=>c.definitionId==='servant.gawain.skill.sc-gawain-1'&&c.ownerPlayerId==='p1')!;
 expect(c).toBeDefined();expect(getEffectiveCardAttributes(s,c.instanceId)).toEqual(expect.arrayContaining(['力量','特殊']));
 // A bounded multi-attribute dark attack state checks the revealed-attribute
 // selection itself; the first scenario independently proves actual dark play.
 c.zone='attack_area';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 s.abilityRuntime!.cardState[c.instanceId]={active:false,faceDown:true,playedRound:1};
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=1;
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:COLD_STORE});choose(m,[s.abilityRuntime!.pendingDecision!.candidates[0]!]);
 action(m,2,'miyama_town');reveal(m,c.instanceId);
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(COLD_ATTRIBUTE);expect(d.candidates).toEqual(['strength','special']);
 const wrong=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['strength','special']});expect(wrong.ok).toBe(false);
 // Force effective target absence only via the real inactive state; reveal remains public.
 for(const a of s.cards.filter(c=>c.controllerPlayerId==='p1'&&c.zone==='attack_area'))s.abilityRuntime!.cardState[a.instanceId]!.active=false;
 choose(m,['special']);expect(s.abilityRuntime!.events.find(e=>e.type===COLD_CAST)?.details).toEqual({spell:'special',outcome:'skipped'});
 expect(s.abilityRuntime!.cardState[c.instanceId]!.shishigouColdStorage?.status).toBe('consumed');expect(validColdStorageForRestore(s)).toBe(true);
});
it('native Shakespeare grants ascension: actual active basic magic, 3 mana payment, current terrain double and signed replay rejection',()=>{
 let m=create('servant.shakespeare');action(m,1,'miyama_town');const s=m.state;
 const magic=takeBasic(m,'魔术');dispatch(m,'p1',{type:'activate_ability',cardInstanceId:'p1-servant.shakespeare.skill.sc-shakespeare-2',abilityId:'sc-shakespeare-2.role-reversal'});
 expect(s.cards.some(c=>c.definitionId===ASC_SOURCE&&c.zone==='skill')).toBe(true);
 dispatch(m,'p1',{type:'skip_normal_move'});playPair(m,'p1',magic.instanceId);assignDeploymentTerrain(s,'p1','miyama_town',[0]);
 const base=ownedTerrainBase(s,'p1','miyama_town'),mana=s.players[0]!.mana;expect(base).toBeGreaterThan(0);
 expect(m.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===magic.instanceId&&a.abilityId===ASC_CAST)).toBe(true);
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:magic.instanceId,abilityId:ASC_CAST});
 expect(s.players[0]!.mana).toBe(mana-3);expect(terrainBonusAt(s,'miyama_town','p1',0)).toBe(base*2);expect(s.abilityRuntime!.events.filter(e=>e.type===ASC_FINISH)).toHaveLength(1);
 m=restoreMatchSession(m.serializeSession(),auth);expect(terrainBonusAt(m.state,'miyama_town','p1',0)).toBe(base*2);
 for(const id of ['p1','p2','spectator'])expect(JSON.stringify(m.projectToClientState(id))).not.toContain(ASC_FINISH);
 m.state.abilityRuntime!.events=m.state.abilityRuntime!.events.filter(e=>e.type!==ASC_FINISH);
 expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow();
});

it('native granted strength moves to a real other battlefield and grants location +2 after the 3-mana commitment',()=>{
 let m=create('servant.shakespeare');action(m,1,'miyama_town');const s=m.state,strength=takeBasic(m,'力量');
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:'p1-servant.shakespeare.skill.sc-shakespeare-2',abilityId:'sc-shakespeare-2.role-reversal'});
 dispatch(m,'p1',{type:'skip_normal_move'});playPair(m,'p1',strength.instanceId);
 const mana=s.players[0]!.mana;dispatch(m,'p1',{type:'activate_ability',cardInstanceId:strength.instanceId,abilityId:ASC_CAST});
 expect(s.players[0]!.mana).toBe(mana-3);expect(s.abilityRuntime!.pendingDecision?.candidates).toContain('shinto');
 m=restoreMatchSession(m.serializeSession(),auth);choose(m,['shinto']);expect(m.state.players[0]!.locationId).toBe('shinto');expect(terrainBonusAt(m.state,'shinto','p1',-1)).toBe(2);
 m=restoreMatchSession(m.serializeSession(),auth);expect(terrainBonusAt(m.state,'shinto','p1',-1)).toBe(2);
});
it.each(['paid','unaffordable'] as const)('native granted agility %s: actual 3 mana and legal top payment or skipped hidden top',mode=>{
 let m=create('servant.shakespeare');action(m,1,'miyama_town');const s=m.state,agility=takeBasic(m,'迅捷');
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:'p1-servant.shakespeare.skill.sc-shakespeare-2',abilityId:'sc-shakespeare-2.role-reversal'});
 dispatch(m,'p1',{type:'skip_normal_move'});playPair(m,'p1',agility.instanceId);
 const top=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&cardManaCost(s,c.instanceId)>0)!;
 expect(top).toBeDefined();s.cards=[top,...s.cards.filter(c=>c!==top)];
 const cost=cardManaCost(s,top.instanceId);if(mode==='unaffordable')s.players[0]!.mana=3;const mana=s.players[0]!.mana;
 const references=(viewer:string)=>{const hits:string[]=[];const scan=(v:unknown,p:string)=>{if(typeof v==='string'&&v.includes(top.instanceId))hits.push(p+':'+v);else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))scan(x,p+'.'+k);};scan(m.projectToClientState(viewer),viewer);return hits;};
 const ownBefore=references('p1');expect(references('p2')).toEqual([]);expect(references('spectator')).toEqual([]);
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:agility.instanceId,abilityId:ASC_CAST});
 expect(s.players[0]!.mana).toBe(mana-3-(mode==='paid'?cost:0));
 expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe(mode==='paid'?'attack_area':'deck');
 if(mode==='unaffordable'){
  // The existing owner-only zone roster already carries this physical ID;
  // the skipped spell must not disclose any additional top-card reference.
  expect(references('p1')).toEqual(ownBefore);expect(references('p2')).toEqual([]);expect(references('spectator')).toEqual([]);
  for(const viewer of ['p1','p2','spectator'])expect(m.getPlayerView(viewer).cards.some(c=>c.instanceId===top.instanceId)).toBe(false);
 }
 m=restoreMatchSession(m.serializeSession(),auth);expect(validColdStorageForRestore(m.state)).toBe(true);
});
it('native granted special doubles only the chosen physical strength attack and pays once',()=>{
 const m=create('servant.shakespeare');action(m,1,'miyama_town');const s=m.state,special=takeBasic(m,'特殊'),strength=takeBasic(m,'力量');
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:'p1-servant.shakespeare.skill.sc-shakespeare-2',abilityId:'sc-shakespeare-2.role-reversal'});
 dispatch(m,'p1',{type:'skip_normal_move'});dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:special.instanceId});dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:strength.instanceId});dispatch(m,'p1',{type:'confirm_staged_attack'});
 const before=calculateCardPower(s,strength.instanceId,0).value,mana=s.players[0]!.mana;
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:special.instanceId,abilityId:ASC_CAST});expect(s.players[0]!.mana).toBe(mana-3);
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual([strength.instanceId]);choose(m,[strength.instanceId]);
 expect(calculateCardPower(s,strength.instanceId,0).value).toBe(before*2);expect(s.players[0]!.mana).toBe(mana-3);
 expect(calculateCardPower(restoreMatchSession(m.serializeSession(),auth).state,strength.instanceId,0).value).toBe(before*2);
});
