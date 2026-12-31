import {expect,it} from 'vitest';
import * as rules from '../../src/index';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,isCanonicalGenericPendingDecisionForRestore,isDeferredAbilityRuntimeProvenanceValidForRestore,resolveEffect} from '../../src/ability/interpreter';
import {COLD_MASTER,COLD_SOURCE,COLD_STORE,COLD_EFFECT,COLD_TARGET,COLD_RECEIPT,COLD_PUBLIC,COLD_REVEAL,COLD_REVEAL_EFFECT,COLD_REVEALED,COLD_CAST,validColdStorageForRestore} from '../../src/ability/shishigou-cold-storage';
import {assignDeploymentTerrain,ownedTerrainBase} from '../../src/ability/terrain-state';
import {terrainBonusAt} from '../../src/core/terrain-advantage';
import {finishOpening,humans} from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'cold-storage-test-only',persistenceScope:'cold-storage-test-only',restorePackKind:'trusted_authoring_fixture' as const};
const sourceId='p1-'+COLD_SOURCE,secret='fixture-dark-cold-attack',other='fixture-other-dark-attack';
function archive() {return {schemaVersion:'fd-card-authoring-v1',archiveType:'master_skill_card_archive',id:COLD_MASTER,name:'狮子劫界离',class:'Master',publicInformation:{type:'master_package',initialMana:4},cards:[{
  id:COLD_SOURCE,name:'尸体冷藏',cardType:'master_skill',owner:{id:COLD_MASTER,type:'master'},cardFace:{typeLabel:'御主能力',attributes:[]},playTiming:{mode:'ability_only'},playRequirements:[],abilities:[{
    id:COLD_STORE,kind:'phase_action',printedClause:'战斗阶段：若你位于魔术工房，将一张你控制的暗置攻击移除游戏（不展示）。',activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},conditions:[],targets:[],effects:[{type:COLD_EFFECT}],cost:[],ruleModifiers:[],creates:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}
  },{
    id:COLD_REVEAL,kind:'phase_action',printedClause:'Reveal a previously cold-stored card then use one matching necromancy',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},conditions:[],targets:[],effects:[{type:COLD_REVEAL_EFFECT}],cost:[],ruleModifiers:[],creates:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}
  }]}]};}
function setup(actualPlay=false,storedDefinition='card.cardb4',specialDeck=false) {
 const options={...auth,seed:actualPlay?20261201:17,humanPlayerIds:humans,offlineReplaySnapshots:'none' as const};
 const m=actualPlay||specialDeck?createMatchSession({...options,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
 startingServantIds:['servant.muramasa','servant.xiangyu','servant.hokusai','servant.artoriac','servant.drake','servant.achilles','servant.tomoe']}):createMatchSession({...options,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
 startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 finishOpening(m);
 const s=m.state,canonical=s.abilityRuntime!.pack,loaded=rules.loadAuthoringJson(archive());expect(loaded.report).toEqual([]);
 // Trusted test-only source, never added to the formal roster. The bounded
 // attack-area setup represents two already declared physical dark attacks.
 s.players[0]!.masterCardId=COLD_MASTER;
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||c.zone!=='skill');
 s.cards.push({instanceId:sourceId,definitionId:COLD_SOURCE,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'public'}});
 if(!actualPlay)s.cards.push(
  {instanceId:secret,definitionId:storedDefinition,ownerPlayerId:'p2',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'owner_only',ownerPlayerId:'p2'}},
  {instanceId:other,definitionId:'card.cardq1',ownerPlayerId:'p1',controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;
 rules.initializeAbilityRuntime(s,{...canonical,cards:{...canonical.cards,...loaded.cards,[COLD_SOURCE]:{...loaded.cards[COLD_SOURCE]!,ownerId:COLD_MASTER,initialZone:'skill',playKind:'ability_only',destinationZone:'field'}},characters:{...canonical.characters,[COLD_MASTER]:{id:COLD_MASTER,name:'狮子劫界离',class:'Master',kind:'master',cardIds:[COLD_SOURCE],publicInformation:{type:'master_package',initialMana:4}}}});
 if(!actualPlay){s.abilityRuntime!.cardState[secret]={active:false,faceDown:true,playedRound:1};s.abilityRuntime!.cardState[other]={active:false,faceDown:true,playedRound:1};}
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.prioritySeat=1;s.players[0]!.locationId='magic_workshop';
 if(!actualPlay)advanceAbilityPhase(s,'battle',1);
 else {advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=1;}
 return m;
}
it('exact authoring source and combat action exposes only a blind slot, then moves the real controlled dark card with no face',()=>{
 const m=setup(),s=m.state;
 const action=m.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.cardInstanceId===sourceId&&a.abilityId===COLD_STORE);expect(action).toBeDefined();
 const activation=m.dispatchPlayerAction('p1',action!);expect(activation.ok,JSON.stringify(activation.rejection)).toBe(true);
 const p=s.abilityRuntime!.pendingDecision!;expect(p.target.id).toBe(COLD_TARGET);expect(p.candidates).toEqual(['shishigou-cold-slot:1']);
 expect(isCanonicalGenericPendingDecisionForRestore(s,p)).toBe(true);
 const view=m.getPlayerView('p1').pendingDecision!;expect(JSON.stringify(view)).not.toContain(secret);expect(JSON.stringify(view)).not.toContain('card.cardb4');
 const shifted=structuredClone(p);shifted.context.selections.coldStorageBoundIds=[other];expect(isCanonicalGenericPendingDecisionForRestore(s,shifted)).toBe(false);
 const before=structuredClone(s);expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:p.id,selectedIds:[secret]}).ok).toBe(false);expect(s).toEqual(before);
 const result=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:p.id,selectedIds:[p.candidates[0]!]} );expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(s.cards.find(c=>c.instanceId===secret)).toMatchObject({zone:'removed_from_game',ownerPlayerId:'p2',controllerPlayerId:'p1',visibility:{scope:'hidden_until_trigger'}});
 expect(s.cards.find(c=>c.instanceId===other)?.zone).toBe('attack_area');expect(validColdStorageForRestore(s)).toBe(true);
 expect(s.abilityRuntime!.events.filter(e=>e.type===COLD_RECEIPT)).toHaveLength(1);expect(s.abilityRuntime!.events.filter(e=>e.type===COLD_PUBLIC)).toHaveLength(1);
 expect(s.abilityRuntime!.cardState[secret]!.shishigouColdStorage).toEqual({controllerId:'p1',sourceCardId:sourceId,originalOwner:'p2',definitionId:'card.cardb4',storedRound:1,playedRound:1,locationId:'magic_workshop',wasFaceDown:true,status:'hidden'});
 expect(JSON.stringify(result.events)).not.toContain(secret);
 for(const viewer of ['p1','p2','spectator:cold']){
   expect(m.getPlayerView(viewer).cards.some(c=>c.instanceId===secret)).toBe(false);
   const wire=JSON.stringify(m.projectToClientState(viewer));expect(wire).not.toContain(secret);expect(wire).not.toContain(COLD_RECEIPT);expect(wire).not.toContain('shishigouColdStorage');
 }
 const damaged=structuredClone(s);damaged.abilityRuntime!.events=damaged.abilityRuntime!.events.filter(e=>e.type!==COLD_RECEIPT);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(damaged)).toBe(false);
 damaged.abilityRuntime!.processedEvents=damaged.abilityRuntime!.processedEvents.filter(k=>!k.startsWith('shishigou-cold-proof:'));
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(damaged)).toBe(false);
  damaged.abilityRuntime!.events=damaged.abilityRuntime!.events.filter(e=>e.type!==COLD_PUBLIC);
 expect(validColdStorageForRestore(damaged)).toBe(false);
 const fieldGone=structuredClone(s);delete fieldGone.abilityRuntime!.cardState[secret]!.shishigouColdStorage;
 expect(validColdStorageForRestore(fieldGone)).toBe(false);
 const badLifecycle=structuredClone(s);badLifecycle.abilityRuntime!.cardState[secret]!.shishigouColdStorage!.playedRound=2;
 expect(validColdStorageForRestore(badLifecycle)).toBe(false);
 const ordinaryExile=structuredClone(s);ordinaryExile.cards.find(c=>c.instanceId===other)!.zone='removed_from_game';ordinaryExile.cards.find(c=>c.instanceId===other)!.visibility={scope:'hidden_until_trigger'};
 expect(validColdStorageForRestore(ordinaryExile)).toBe(true);
 const publicForgery=structuredClone(s);publicForgery.abilityRuntime!.events.find(e=>e.type===COLD_PUBLIC)!.cardInstanceId=secret;
 expect(validColdStorageForRestore(publicForgery)).toBe(false);
 const epoch=structuredClone(s);epoch.round.roundNumber+=1;
 expect(validColdStorageForRestore(epoch)).toBe(true);
 epoch.abilityRuntime!.cardState[sourceId]={...epoch.abilityRuntime!.cardState[sourceId],active:false};
 expect(validColdStorageForRestore(epoch)).toBe(true);
 epoch.cards.find(c=>c.instanceId===sourceId)!.zone='removed_from_game';
 expect(validColdStorageForRestore(epoch)).toBe(true);
 epoch.cards.find(c=>c.instanceId===sourceId)!.ownerPlayerId='p2';
 expect(validColdStorageForRestore(epoch)).toBe(false);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);
 expect(restored.state.cards.find(c=>c.instanceId===secret)?.visibility.scope).toBe('hidden_until_trigger');
 expect(restored.state.abilityRuntime!.cardState[secret]!.shishigouColdStorage).toEqual(s.abilityRuntime!.cardState[secret]!.shishigouColdStorage);
 expect(restored.getPlayerView('p1').cards.some(c=>c.instanceId===secret)).toBe(false);
 expect(restored.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===COLD_STORE)).toBe(false);
 // Sign a semantically damaged state too; an intact envelope is not enough.
 restored.state.abilityRuntime!.events=damaged.abilityRuntime!.events;
 restored.state.abilityRuntime!.processedEvents=damaged.abilityRuntime!.processedEvents;
 expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(restored.serializeSession())),auth)).toThrow();
},20000);
it('rejects forged native marker and wrong phase, workshop or controller in the actual legal-action gateway',()=>{
 const wrong=archive();wrong.cards[0]!.id='fixture.fake.cold';expect(rules.loadAuthoringJson(wrong).report.length).toBeGreaterThan(0);
 const m=setup(),s=m.state;const offered=()=>m.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===COLD_STORE);
 expect(offered()).toBe(true);s.players[0]!.locationId='shinto';expect(offered()).toBe(false);s.players[0]!.locationId='magic_workshop';
 s.cards.find(c=>c.instanceId===secret)!.controllerPlayerId='p2';expect(offered()).toBe(false);
});

it('ordinary dark-play batch produces two independent blind slots; slot two moves its bound entity, not slot one',()=>{
 const m=setup(true),s=m.state;
 const actor=s.players.find(p=>p.id==='p1')!;actor.mana=12;
 expect(m.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
 const basics=s.cards.filter(c=>c.controllerPlayerId==='p1'&&c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack');
 expect(basics.length).toBeGreaterThanOrEqual(2);
 const ids=basics.slice(0,2).map(c=>c.instanceId);
 for(const id of ids){const result=m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:true});expect(result.ok,JSON.stringify(result.rejection)).toBe(true);}
 const result=m.dispatchPlayerAction('p1',{type:'confirm_staged_attack'});expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 for(const id of ids){expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');expect(s.abilityRuntime!.cardState[id]).toMatchObject({active:false,faceDown:true});}
 // The phase is advanced through the real phase engine; this is still a bounded
 // all-human fixture, not a claim of a naturally completed complete round.
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=1;
 const action=m.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===COLD_STORE);expect(action).toBeDefined();
 expect(m.dispatchPlayerAction('p1',action!).ok).toBe(true);
 const pending=s.abilityRuntime!.pendingDecision!;expect(pending.candidates).toEqual(['shishigou-cold-slot:1','shishigou-cold-slot:2']);
 const bound=pending.context.selections.coldStorageBoundIds!;expect(new Set(bound)).toEqual(new Set(ids));
 const currentChoice=JSON.stringify(m.getPlayerView('p1').pendingDecision);for(const id of bound)expect(currentChoice).not.toContain(id);
 const forged=structuredClone(pending);forged.context.selections.coldStorageBoundIds=[...bound].reverse();expect(isCanonicalGenericPendingDecisionForRestore(s,forged)).toBe(false);
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:[pending.candidates[1]!]}).ok).toBe(true);
 expect(s.cards.find(c=>c.instanceId===bound[0])?.zone).toBe('attack_area');
 expect(s.cards.find(c=>c.instanceId===bound[1])).toMatchObject({zone:'removed_from_game',visibility:{scope:'hidden_until_trigger'}});
 expect(validColdStorageForRestore(s)).toBe(true);
 for(const viewer of ['p1','p2','spectator:cold'])expect(m.getPlayerView(viewer).cards.some(c=>c.instanceId===bound[1])).toBe(false);
});
it('trusted magic subcontract reveals the actual stored card once and doubles only owned terrain, with real reveal action enabled',()=>{
 const m=setup(false,'card.carda3'),s=m.state;
 const action=m.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===COLD_STORE)!;
 expect(m.dispatchPlayerAction('p1',action).ok).toBe(true);
 const p=s.abilityRuntime!.pendingDecision!;
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:p.id,selectedIds:[p.candidates[0]!]}).ok).toBe(true);
 expect(s.abilityRuntime!.cardState[secret]!.shishigouColdStorage?.status).toBe('hidden');
 // A bounded next action phase; no published owner/source registration.
 advanceAbilityPhase(s,'action',2);s.round.roundNumber=2;s.round.prioritySeat=1;s.players[0]!.locationId='miyama_town';
 assignDeploymentTerrain(s,'p1','miyama_town',[0,1]);
 const base=ownedTerrainBase(s,'p1','miyama_town');expect(base).toBeGreaterThan(0);
 expect(m.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===COLD_REVEAL)).toBe(true);
 const ctx={controllerId:'p1',sourceCardId:sourceId,abilityId:COLD_REVEAL,variables:{},selections:{coldStorageRevealSlot:['shishigou-cold-slot:1']}};
 const before=structuredClone(s);
 expect(()=>resolveEffect(s,{...ctx,selections:{coldStorageRevealSlot:[secret]}},{type:COLD_REVEAL_EFFECT})).toThrow();
 expect(s).toEqual(before);
 // Trusted internal effect transaction exercises the real source and public receipt.
 resolveEffect(s,ctx,{type:COLD_REVEAL_EFFECT});
 expect(s.abilityRuntime!.cardState[secret]!.shishigouColdStorage).toMatchObject({status:'consumed',revealedRound:2,spell:'magic',revealedAttributes:['魔术'],revealedPrintedAttributes:['魔术']});
 expect(s.cards.find(c=>c.instanceId===secret)?.visibility.scope).toBe('public');
 expect(s.abilityRuntime!.events.filter(e=>e.type===COLD_REVEALED)).toHaveLength(1);
 expect(s.abilityRuntime!.events.filter(e=>e.type===COLD_CAST)).toHaveLength(1);
 expect(terrainBonusAt(s,'miyama_town','p1',0)).toBe(base*2);
 expect(ownedTerrainBase(s,'p1','miyama_town')).toBe(base);
 for(const viewer of ['p1','p2','spectator:cold'])expect(m.getPlayerView(viewer).cards.some(c=>c.instanceId===secret)).toBe(true);
 const after=structuredClone(s);
 expect(()=>resolveEffect(s,ctx,{type:COLD_REVEAL_EFFECT})).toThrow();expect(s).toEqual(after);
 expect(validColdStorageForRestore(s)).toBe(true);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);
 expect(restored.state.abilityRuntime!.cardState[secret]!.shishigouColdStorage?.status).toBe('consumed');
 expect(terrainBonusAt(restored.state,'miyama_town','p1',0)).toBe(base*2);
 const missing=structuredClone(s);missing.abilityRuntime!.events=missing.abilityRuntime!.events.filter(e=>e.type!==COLD_CAST);
 expect(validColdStorageForRestore(missing)).toBe(false);
 const missingTerrain=structuredClone(s);(missingTerrain.modeState as {terrainMultipliers?:unknown[]}).terrainMultipliers=[];
 const coordinated=structuredClone(s),rt=coordinated.abilityRuntime!,e=rt.events.find(e=>e.type===COLD_REVEALED)!;
 e.details!.attributes=JSON.stringify(['魔术','宝具']);
 rt.processedEvents=rt.processedEvents.map(k=>k.startsWith('shishigou-reveal-proof:')?'shishigou-reveal-proof:'+JSON.stringify([e.playerId,e.sourceCardId,e.cardInstanceId,e.roundNumber,e.details?.definitionId,e.details?.attributes,e.details?.spells]):k);
 expect(validColdStorageForRestore(coordinated)).toBe(false);
 rt.cardState[secret]!.shishigouColdStorage!.revealedAttributes=['魔术','宝具'];
 expect(validColdStorageForRestore(coordinated)).toBe(false);
 expect(validColdStorageForRestore(missingTerrain)).toBe(false);
});

it('owner-confirmed pure noble-phantasm reveal is consumed once with no spell',()=>{
 const m=setup(false,'servant.kintoki.skill.sc-kintoki-3'),s=m.state;
 const action=m.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===COLD_STORE)!;
 expect(m.dispatchPlayerAction('p1',action).ok).toBe(true);
 const p=s.abilityRuntime!.pendingDecision!;
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:p.id,selectedIds:[p.candidates[0]!]}).ok).toBe(true);
 advanceAbilityPhase(s,'action',2);s.round.roundNumber=2;s.round.prioritySeat=1;s.players[0]!.locationId='miyama_town';
 const ctx={controllerId:'p1',sourceCardId:sourceId,abilityId:COLD_REVEAL,variables:{},selections:{coldStorageRevealSlot:['shishigou-cold-slot:1']}};
 assignDeploymentTerrain(s,'p1','miyama_town',[0,1]);const base=ownedTerrainBase(s,'p1','miyama_town');
 expect(base).toBeGreaterThan(0);
 resolveEffect(s,ctx,{type:COLD_REVEAL_EFFECT});
 expect(s.abilityRuntime!.cardState[secret]!.shishigouColdStorage).toMatchObject({status:'consumed',revealedRound:2,spell:'none'});
 expect(s.cards.find(c=>c.instanceId===secret)?.visibility.scope).toBe('public');
 expect(s.abilityRuntime!.events.find(e=>e.type===COLD_REVEALED)?.details?.spells).toBe('[]');
 expect(s.abilityRuntime!.events.find(e=>e.type===COLD_CAST)?.details?.spell).toBe('none');
 expect(terrainBonusAt(s,'miyama_town','p1',0)).toBe(base);
 expect(validColdStorageForRestore(s)).toBe(true);
 const committed=structuredClone(s);expect(()=>resolveEffect(s,ctx,{type:COLD_REVEAL_EFFECT})).toThrow();expect(s).toEqual(committed);
 const bad=structuredClone(s);bad.abilityRuntime!.events.find(e=>e.type===COLD_REVEALED)!.details!.spells='["magic"]';expect(validColdStorageForRestore(bad)).toBe(false);
});

it('trusted strength reveal opens a canonical real battlefield movement and grants +2 only after the move',()=>{
 const m=setup(),s=m.state;
 const action=m.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===COLD_STORE)!;
 expect(m.dispatchPlayerAction('p1',action).ok).toBe(true);
 const p=s.abilityRuntime!.pendingDecision!;
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:p.id,selectedIds:[p.candidates[0]!]}).ok).toBe(true);
 advanceAbilityPhase(s,'action',2);s.round.roundNumber=2;s.round.prioritySeat=1;s.players[0]!.locationId='miyama_town';
 const ctx={controllerId:'p1',sourceCardId:sourceId,abilityId:COLD_REVEAL,variables:{},selections:{coldStorageRevealSlot:['shishigou-cold-slot:1']}};
 resolveEffect(s,ctx,{type:COLD_REVEAL_EFFECT});
 expect(s.abilityRuntime!.cardState[secret]!.shishigouColdStorage).toMatchObject({status:'revealed',revealedRound:2,revealedAttributes:['力量']});
 expect(s.abilityRuntime!.events.filter(e=>e.type===COLD_CAST)).toHaveLength(0);
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toContain('shinto');expect(d.candidates).not.toContain('magic_workshop');expect(d.candidates).not.toContain('recon');
 expect(isCanonicalGenericPendingDecisionForRestore(s,d)).toBe(true);
 expect(validColdStorageForRestore(s)).toBe(true);
 const forged=structuredClone(d);forged.candidates.push('recon');expect(isCanonicalGenericPendingDecisionForRestore(s,forged)).toBe(false);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);
 expect(restored.state.abilityRuntime!.pendingDecision).toEqual(d);
 const pre=structuredClone(s),bad=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['magic_workshop']});expect(bad.ok).toBe(false);expect(s).toEqual(pre);
 const valid=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']});expect(valid.ok,JSON.stringify(valid.rejection)).toBe(true);
 expect(s.players[0]!.locationId).toBe('shinto');expect(ownedTerrainBase(s,'p1','shinto')).toBe(0);
 expect(terrainBonusAt(s,'shinto','p1',-1)).toBe(2);
 expect(s.abilityRuntime!.events).toContainEqual(expect.objectContaining({type:'ability_player_moved',playerId:'p1',sourceCardId:sourceId,abilityId:COLD_REVEAL,details:{fromLocationId:'miyama_town',locationId:'shinto'}}));
 expect(s.abilityRuntime!.cardState[secret]!.shishigouColdStorage).toMatchObject({status:'consumed',spell:'strength'});
 expect(validColdStorageForRestore(s)).toBe(true);
 const noMove=structuredClone(s);noMove.abilityRuntime!.events=noMove.abilityRuntime!.events.filter(e=>e.type!=='ability_player_moved'||e.abilityId!==COLD_REVEAL);expect(validColdStorageForRestore(noMove)).toBe(false);
 const noTerrain=structuredClone(s);(noTerrain.modeState as {terrainBonuses?:unknown[]}).terrainBonuses=[];expect(validColdStorageForRestore(noTerrain)).toBe(false);
 const after=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);expect(terrainBonusAt(after.state,'shinto','p1',-1)).toBe(2);
});

function agilityFixture(mode:'paid'|'empty'|'unaffordable'|'forbidden') {
 const m=setup(false,'card.cardq1',true),s=m.state;
 const action=m.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===COLD_STORE)!;
 expect(m.dispatchPlayerAction('p1',action).ok).toBe(true);
 const d=s.abilityRuntime!.pendingDecision!;
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[d.candidates[0]!]}).ok).toBe(true);
 advanceAbilityPhase(s,'action',2);s.round.roundNumber=2;s.round.prioritySeat=1;s.players[0]!.locationId='miyama_town';s.players[0]!.mana=mode==='unaffordable'?0:12;
 if(mode==='empty')for(const c of s.cards)if(c.ownerPlayerId==='p1'&&c.controllerPlayerId==='p1'&&c.zone==='deck')c.zone='discard';
 const top=mode==='empty'?undefined:s.cards.find(c=>c.ownerPlayerId==='p1'&&c.controllerPlayerId==='p1'&&['deck','hand'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&(mode==='forbidden'?c.definitionId==='basic.luck':rules.cardManaCost(s,c.instanceId)>0));
 if(mode!=='empty'){expect(top).toBeDefined();top!.zone='deck';top!.visibility={scope:'owner_only',ownerPlayerId:'p1'};s.cards=[top!,...s.cards.filter(c=>c!==top)];}
 if(mode==='forbidden'){
   s.locationConfig.enabledLocationIds.push('moon_holy_grail');s.players[0]!.locationId='moon_holy_grail';
   s.eventPlacements=[{locationId:'moon_holy_grail',eventCardId:'event.moon_holy_grail.intimidation',ruleInstanceId:'fixture-cold-agility-forbid',visibility:{scope:'public'},victoryPoints:1}];
 }
 return {m,s,top,ctx:{controllerId:'p1',sourceCardId:sourceId,abilityId:COLD_REVEAL,variables:{},selections:{coldStorageRevealSlot:['shishigou-cold-slot:1']}}};
}

it.each(['paid','empty','unaffordable','forbidden'] as const)('trusted agility %s: real top play pays actual cost or skips without returning the cold reveal',mode=>{
 const {m,s,top,ctx}=agilityFixture(mode),mana=s.players[0]!.mana;
 const cost=mode==='paid'?rules.cardManaCost(s,top!.instanceId):0;
 if(mode==='paid')expect(cost).toBeGreaterThan(0);
 resolveEffect(s,ctx,{type:COLD_REVEAL_EFFECT});
 const lifecycle=s.abilityRuntime!.cardState[secret]!.shishigouColdStorage!;
 expect(lifecycle).toMatchObject({status:'consumed',spell:'agility'});
 expect(s.cards.find(c=>c.instanceId===secret)?.visibility.scope).toBe('public');
 const cast=s.abilityRuntime!.events.find(e=>e.type===COLD_CAST)!;
 if(mode==='paid'){
   expect(s.players[0]!.mana).toBe(mana-cost);expect(s.cards.find(c=>c.instanceId===top!.instanceId)?.zone).toBe('attack_area');
   expect(lifecycle.agilityProof).toMatchObject({kind:'played',topInstanceId:top!.instanceId,paidMana:cost});expect(cast.details).toEqual({spell:'agility',outcome:'played',target:top!.instanceId});
 }else{
   expect(s.players[0]!.mana).toBe(mana);expect(cast.details).toEqual({spell:'agility',outcome:'skipped'});
   if(top){expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('deck');expect(lifecycle.agilityProof).toMatchObject({kind:'blocked',topInstanceId:top.instanceId,reason:mode==='forbidden'?'play_forbidden':'insufficient_mana'});for(const viewer of ['p1','p2','spectator:cold'])expect(m.getPlayerView(viewer).cards.some(c=>c.instanceId===top.instanceId)).toBe(false);}
   else expect(lifecycle.agilityProof).toEqual({kind:'empty'});
 }
 expect(validColdStorageForRestore(s)).toBe(true);
 const before=structuredClone(s);expect(()=>resolveEffect(s,ctx,{type:COLD_REVEAL_EFFECT})).toThrow();expect(s).toEqual(before);
 if(mode==='paid'){const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);expect(restored.state.abilityRuntime!.cardState[secret]!.shishigouColdStorage?.agilityProof).toEqual(lifecycle.agilityProof);}
});
