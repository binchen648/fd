import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { advanceAbilityPhase, calculateCardPower } from '../../src/ability/interpreter';
import { doumanTerrainActivated } from '../../src/ability/uolga-apostle-terrain';
import { gravityUse, gravityAwardKey } from '../../src/ability/uolga-gravity-np';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { projectCurrentPlayerPowers } from '../../src/core/combat-resolver';
import { createPostOpeningSession, referenceSevenServants, humans, finishOpening } from '../acceptance/seven-roster-test-helpers';
import {restoreMatchSession} from '../../src/match-session';
import {movementLockAt} from '../../src/ability/movement-locks';
import {movePlayer} from '../../src/core/movement';
import {applySituationAtRoundStart} from '../../src/core/situation-engine';
import {getLegalActions,dispatchAbilityCommand,resolveEffect} from '../../src/ability/interpreter';
import * as resources from '../../src/core/rule-overrides';
const evidence='docs/agents/evidence/A-SITUATION-EFFECT-CLOSURE-20261212';
const seeds:Record<string,number>=JSON.parse(readFileSync(`${evidence}/SEED-FIXTURES.json`,'utf8'));
function fixture(id:string, attributes:string[][], location='shinto'){
 const session=createPostOpeningSession({seed:seeds[id],startingServantIds:referenceSevenServants,humanPlayerIds:humans});
 const s=session.state;expect(s.currentSituationCardId).toBe(id);
 s.eventPlacements=[];s.currentSituationModifiers=s.currentSituationModifiers?.map(m=>structuredClone(m));
 for(const p of s.players)p.locationId=p.id==='p1'?location:'recon';
 // Explicit non-production physical attack fixtures; the actual situation catalog,
 // natural opening, resource/event handling and power projection consumers are retained.
 const base=Object.values(s.abilityRuntime!.pack.cards).find(d=>d.cardType==='basic_attack'&&typeof d.cardFace.basePower==='number')!;
 expect(base).toBeDefined();
 attributes.forEach((attrs,index)=>{
  const definition=structuredClone(base);definition.id=`fixture.situation.attack.${index}`;
  definition.cardFace={...definition.cardFace,cost:0,basePower:4,attributes:attrs};definition.abilities=[];
  s.abilityRuntime!.pack.cards[definition.id]=definition;
  const instanceId=`fixture-attack-${index}`;
  s.cards.push({instanceId,definitionId:definition.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 });
 return session;
}
function situationDelta(session:ReturnType<typeof fixture>){
 const baseline=structuredClone(session.state);delete baseline.currentSituationModifiers;
 return projectCurrentPlayerPowers(session.state,['p1']).p1!-projectCurrentPlayerPowers(baseline,['p1']).p1!;
}
describe('all-situation effects: source-image power contracts through real Session opening',()=>{
 it.each([['situation.calm_before_storm',2],['situation.angra_mainyu_shadow',1]] as const)('applies %s to a canonical printed 迅捷 attack', (id,bonus)=>{
  expect(situationDelta(fixture(id,[['迅捷']]))).toBe(bonus);
 });
 it('does not confuse two matching attacks with all attacks sharing one attribute',()=>{
  expect(situationDelta(fixture('situation.longing_for_future',[['力量'],['力量'],['魔术']]))).toBe(0);
 });
 it('does not confuse pairwise overlap with an intersection common to every attack',()=>{
  expect(situationDelta(fixture('situation.longing_for_future',[['力量','迅捷'],['力量','魔术'],['迅捷','魔术']]))).toBe(0);
 });
 it('adds3 exactly once when every attack has an attribute in common',()=>{
  expect(situationDelta(fixture('situation.longing_for_future',[['力量','迅捷'],['力量','魔术'],['力量','宝具']]))).toBe(3);
 });
 it('adds the printed per-attack bonus to each matching physical attack',()=>{
  expect(situationDelta(fixture('situation.furious',[['力量'],['力量'],['魔术']]))).toBe(4);
 });
 it('does not grant the printed city-only common-attribute bonus in the workshop',()=>{
  expect(situationDelta(fixture('situation.longing_for_future',[['力量'],['力量']],'magic_workshop'))).toBe(0);
 });
});

const contracts=JSON.parse(readFileSync(`${evidence}/CARD-CONTRACTS.json`,'utf8')).cards as Array<any>;
function openSituation(contract:any){
 const options={seed:seeds[contract.id] ?? 1,startingServantIds:referenceSevenServants,humanPlayerIds:humans};
 const session=createPostOpeningSession(options);
 if(contract.family==='climax'){
  // Bounded real round-opening boundary, not a natural nine/ten/eleven-round match.
  (session as any).startRound(contract.expected.round);
  finishOpening(session);
 }
 expect(session.state.currentSituationCardId).toBe(contract.id);
 return session;
}
describe('all13 real situation openings: resources and event placement',()=>{
 it.each(contracts)('$id grants its printed mana through the actual resource consumer',contract=>{
  const spy=vi.spyOn(resources,'grantMana');
  try{
   const session=openSituation(contract);
   const calls=spy.mock.calls.map((args,index)=>({args,result:spy.mock.results[index]}))
    .filter(c=>c.args[3]?.source==='situation'&&c.args[0].round.roundNumber===session.state.round.roundNumber);
   // The initial round calls reference the same mutable state: use the last seven grants.
   const grants=calls.slice(-7);
   expect(grants).toHaveLength(7);
   for(const {args,result} of grants){
    expect(args[2]).toBe(contract.mana);
    expect(args[3]?.isClimaxSituation).toBe(contract.family==='climax');
    expect(result.type).toBe('return');
    expect(result.value.after-result.value.before).toBe(result.value.actualAmount);
   }
  }finally{spy.mockRestore();}
 });
 it.each(contracts)('$id places base events plus exactly its printed extra events',contract=>{
  const session=openSituation(contract);
  const extras=contract.family==='events'?contract.expected:contract.expected?.extraPublicEvents ?? {};
  const placements=session.state.eventPlacements;
  for(const city of ['miyama_town','shinto']){
   expect(placements.filter(p=>p.locationId===city&&p.visibility.scope==='public')).toHaveLength((city==='miyama_town'?1:0)+(extras[city]??0));
  }
  const skipsShintoBase = contract.id==='situation.gate_of_hell' || contract.id==='situation.heavens_cup';
  expect(placements.filter(p=>p.locationId==='shinto'&&p.visibility.scope!=='public')).toHaveLength(skipsShintoBase?0:1);
 });
});

describe('climax restrictions and restore through direct consumers',()=>{
 it.each(contracts.filter(c=>c.id==='situation.gate_of_hell'||c.id==='situation.heavens_cup'))('$id forbids entry by normal and effect movement, atomically',contract=>{
  const session=openSituation(contract);session.state.eventPlacements=[];
  session.state.round.activePhase='action';
  for(const p of session.state.players)p.locationId='magic_workshop';
  const actor=session.state.players[0]!;actor.locationId='miyama_town';actor.mana=12;
  for(const to of ['shinto','recon'] as const)for(const movementKind of ['normal','effect'] as const){
   const before=structuredClone(session.state);
   expect(movePlayer(session.state,{playerId:actor.id,to,movementKind}).moved).toBe(false);
   expect(session.state).toEqual(before);
  }
 });
 it.each(contracts.filter(c=>c.family==='climax'))('$id enforces actual deployment capacity and preserves it on restore',contract=>{
  const session=openSituation(contract);session.state.round.activePhase='advance';session.state.round.prioritySeat=1;
  const actor=session.state.players[0]!;delete actor.locationId;
  for(const p of session.state.players.slice(1))p.locationId='miyama_town';
  const restricted=contract.id!=='situation.fate_night';
  expect(session.legalDeploymentActions(actor.id).some(a=>a.type==='deploy_player'&&a.locationId==='shinto')).toBe(!restricted);
  expect(session.legalDeploymentActions(actor.id).some(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')).toBe(true);
  if(restricted){
   session.state.players[1]!.locationId='magic_workshop';
   expect(session.legalDeploymentActions(actor.id).some(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')).toBe(false);
  }
  const restored=restoreMatchSession(session.serializeSession());
  expect(restored.legalDeploymentActions(actor.id)).toEqual(session.legalDeploymentActions(actor.id));
  expect(restored.getState()).toEqual(session.getState());
 });
 it.each([false,true])('preserves power and city scope through save/restore, missing old metadata=%s',(legacy)=>{
  const session=createPostOpeningSession({seed:seeds['situation.longing_for_future'],startingServantIds:referenceSevenServants,humanPlayerIds:humans});
  session.state.eventPlacements=[];
  for(const p of session.state.players)p.locationId=p.id==='p1'?'shinto':'recon';
  const attacks=session.state.cards.filter(c=>c.controllerPlayerId==='p1'&&session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack');
  const same=attacks.filter(c=>session.state.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes.includes('魔术')).slice(0,2);
  expect(same).toHaveLength(2);
  for(const c of same){c.zone='attack_area';c.visibility={scope:'public'};session.state.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:1};}
  if(legacy){delete (session.state as any).modeState.situationPowerLocations;delete (session.state as any).modeState.situationPowerSourceId;}
  const restored=restoreMatchSession(session.serializeSession());
  const before=structuredClone(restored.state);
  expect(situationDelta(restored)).toBe(3);
  restored.projectToClientState('p1');
  expect(restored.state).toEqual(before);
  restored.state.players[0]!.locationId='magic_workshop';expect(situationDelta(restored)).toBe(0);
 });
});

describe('power family boundaries and lifecycle',()=>{
 it.each([
  ['situation.furious','力量',2],['situation.calm_before_storm','敏捷',2],['situation.perfect_flow','魔术',2],
  ['situation.angra_mainyu_curse','力量',1],['situation.angra_mainyu_shadow','敏捷',1],['situation.angra_mainyu_substance','魔术',1],
 ] as const)('%s counts each multi-attribute attack once and excludes the workshop',(id,tag,amount)=>{
  const session=fixture(id,[[tag,tag,'特殊'],['特殊']]);expect(situationDelta(session)).toBe(amount);
  session.state.players[0]!.locationId='magic_workshop';expect(situationDelta(session)).toBe(0);
 });
 it('requires at least one attack for the common-attribute total bonus',()=>{
  expect(situationDelta(fixture('situation.longing_for_future',[]))).toBe(0);
 });
 it('does not count a facedown inactive attack when finding the common attribute',()=>{
  const session=fixture('situation.longing_for_future',[['力量'],['魔术']]);
  session.state.abilityRuntime!.cardState['fixture-attack-1']={active:false,faceDown:true,playedRound:1};
  expect(situationDelta(session)).toBe(3);
 });
 it('clears the current power bonus during real round-card cleanup',()=>{
  const session=fixture('situation.furious',[['力量']]);
  expect(situationDelta(session)).toBe(2);
  (session as any).discardRoundSituationAndEvents();
  expect(session.state.currentSituationModifiers).toBeUndefined();
  expect(session.state.currentSituationCardId).toBeUndefined();
  expect(session.state.situationDiscardPile).toContain('situation.furious');
  expect(session.state).not.toHaveProperty('modeState.situationPowerSourceId');
  expect(session.state).not.toHaveProperty('modeState.situationPowerLocations');
 });
});

describe('situation boundary cleanup',()=>{
 it('removes situation entry/capacity/power restrictions after round-card cleanup',()=>{
  const session=openSituation(contracts.find(c=>c.id==='situation.gate_of_hell'));
  (session as any).discardRoundSituationAndEvents();
  session.state.round.activePhase='action';
  for(const p of session.state.players)p.locationId='miyama_town';
  session.state.players[1]!.locationId='magic_workshop';
  const actor=session.state.players[0]!;actor.locationId='miyama_town';
  expect(movePlayer(session.state,{playerId:actor.id,to:'shinto',movementKind:'effect'}).moved).toBe(true);
  session.state.round.activePhase='advance';session.state.round.prioritySeat=1;delete actor.locationId;
  expect(session.legalDeploymentActions(actor.id).some(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')).toBe(true);
 });
 it('does not forbid leaving a location that the current situation forbids entering',()=>{
  const session=openSituation(contracts.find(c=>c.id==='situation.gate_of_hell'));session.state.eventPlacements=[];
  for(const p of session.state.players)p.locationId='magic_workshop';
  session.state.players[0]!.locationId='shinto';
  expect(movementLockAt(session.state,'shinto','p1')).toEqual({blocksEntry:true,blocksExit:false});
 });
});

describe('real Angra situation noble-forbid consumers',()=>{
 it.each(contracts.filter(c=>c.id.startsWith('situation.angra_')))('$id rejects a faceup noble, preserves state, and honors the existing explicit exception',contract=>{
  const session=openSituation(contract);const s=session.state;
  const np=s.cards.find(c=>c.definitionId==='servant.artoriac.skill.sc-artoriac-3')!;
  expect(np).toBeDefined();const actor=np.controllerPlayerId;
  s.eventPlacements=[];s.round.activePhase='action';s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
  for(const p of s.players){p.locationId=p.id===actor?'shinto':'magic_workshop';p.mana=12;}
  expect(session.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
  const forbidden=getLegalActions(s,actor);
  expect(forbidden.some(a=>(a.type==='stage_attack_card'||a.type==='play_card')&&a.cardInstanceId===np.instanceId&&!a.faceDown)).toBe(false);
  const before=structuredClone(s);
  expect(dispatchAbilityCommand(s,actor,{type:'stage_attack_card',cardInstanceId:np.instanceId}).ok).toBe(false);
  expect(s).toEqual(before);
  s.ruleOverrides={...s.ruleOverrides,ignoreSituationPlayForbidAttributesByPlayer:{[actor]:['宝具']}};
  expect(getLegalActions(s,actor).some(a=>(a.type==='stage_attack_card'||a.type==='play_card')&&a.cardInstanceId===np.instanceId&&!a.faceDown)).toBe(true);
 });
});

function doubleFirstAttack(session:ReturnType<typeof fixture>){
 const id='fixture-attack-0';
 session.state.abilityRuntime!.ongoingEffects.push({id:'fixture-current-double',sourceCardId:id,abilityId:'fixture-double',controllerId:'p1',starts:'immediate',duration:'this_round',startRound:1,cleanup:'expire_after_duration',sourceMustRemainActive:true,publicZones:[],ruleModifiers:[{sourceCardId:id,controllerId:'p1',definition:{id:'fixture-current-double',rule:'attack.currentPower',operation:'multiply',scope:{object:'source_card'},value:2}}]} as any);
}
describe('common total bonus versus individual current-power multiplication',()=>{
 it.each([[[['力量']],3],[[['力量'],['魔术']],0]] as const)('keeps aggregate eligibility and value out of the per-card multiplier (%j)',(attrs,expected)=>{
  const session=fixture('situation.longing_for_future',attrs.map(a=>[...a]));doubleFirstAttack(session);
  expect(situationDelta(session)).toBe(expected);
 });
 it('still includes a per-attack situation bonus before doubling current attack power',()=>{
  const session=fixture('situation.furious',[['力量']]);doubleFirstAttack(session);expect(situationDelta(session)).toBe(4);
 });
});

describe('alternate situation and temporary-attack consumers',()=>{
 it('does not inherit native situation city scope after a generic resolver replaces its source',()=>{
  const session=fixture('situation.furious',[['力量']],'magic_workshop');
  const next=applySituationAtRoundStart(session.state,{cardId:'fixture-generic-situation',battleModifiers:[{sourceId:'fixture-generic-situation',targetTag:'力量',value:2}]}).nextState;
  const baseline=structuredClone(next);delete baseline.currentSituationModifiers;
  expect(projectCurrentPlayerPowers(next,['p1']).p1!-projectCurrentPlayerPowers(baseline,['p1']).p1!).toBe(2);
 });
 it('applies the normal shared attribute bonus to an actually created temporary attack',()=>{
  const session=fixture('situation.furious',[]);const s=session.state;
  const source=s.cards.find(c=>c.controllerPlayerId==='p1'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='servant_skill')!;
  expect(source).toBeDefined();
  resolveEffect(s,{controllerId:'p1',sourceCardId:source.instanceId,abilityId:s.abilityRuntime!.pack.cards[source.definitionId]!.abilities[0]!.id,variables:{},selections:{}},{type:'create_temporary_attack',count:1,basePower:4,attribute:'力量',basic:false});
  expect(situationDelta(session)).toBe(2);
 });
});

describe('authoritative public current-situation UI projection',()=>{
 it.each(contracts)('$id exposes its original name, full text and source-bound effects read-only',contract=>{
  const session=openSituation(contract);const before=structuredClone(session.state);
  const dto=(session.projectToClientState('p1') as any).currentSituation;
  expect(dto).toMatchObject({id:contract.id,name:contract.name,manaRecovery:contract.mana});
  expect(dto.rulesText).toBeTruthy();expect(dto.effects.length).toBeGreaterThan(0);
  expect(dto.effects.every((e:any)=>e.sourceId===contract.id&&e.detail&&e.label)).toBe(true);
  expect(session.state).toEqual(before);
  (session as any).discardRoundSituationAndEvents();
  expect((session.projectToClientState('p1') as any).currentSituation).toBeUndefined();
 });
 it('distinguishes ongoing restrictions from settled opening grants',()=>{
  const session=openSituation(contracts.find(c=>c.id==='situation.gate_of_hell'));
  const effects=(session.projectToClientState('p1') as any).currentSituation.effects;
  expect(effects).toContainEqual(expect.objectContaining({kind:'resource',status:'resolved'}));
  expect(effects).toContainEqual(expect.objectContaining({kind:'event',status:'resolved'}));
  expect(effects).toContainEqual(expect.objectContaining({kind:'restriction',status:'active'}));
  expect(effects).toContainEqual(expect.objectContaining({kind:'restriction',status:'active',label:'新都关闭'}));
  expect(effects).toContainEqual(expect.objectContaining({kind:'restriction',status:'active',label:'侦察关闭'}));
 });
});

const LEO='servant.leonidas.skill.sc-leonidas-3';
const NP='servant.artoriac.skill.sc-artoriac-3';
const EXEMPT_NP='servant.artoria-alt.skill.sc-artoria-alt-1';

function nobleForbidCombatFixture(includeBasic: boolean, exemption?: 'card' | 'player') {
 const contract=contracts.find(c=>c.id==='situation.angra_mainyu_shadow')!;
 const session=openSituation(contract);const s=session.state;
 const r=s.abilityRuntime!;
 const actor=s.players[0]!;s.eventPlacements=[];s.round.activePhase='battle';s.round.prioritySeat=actor.seat;
 for(const p of s.players){p.locationId='miyama_town';p.mana=24;}
 if(exemption==='player'){
  const archive=JSON.parse(readFileSync('data/authoring/masters/master.zouken.json','utf8'));
  const source=archive.cards.find((c:{id:string})=>c.id==='master.zouken.skill.s5');
  resources.installGameStartRuleOverride(s,actor.id,source.abilities[0].effects[0]);
 }
 const basic=Object.values(r.pack.cards).find(d=>d.cardType==='basic_attack'&&d.cardFace.cost===0)!;
 for(const [id,definitionId,hidden] of [
  ['leo',LEO,false],['hidden-noble',exemption==='card'?EXEMPT_NP:NP,true],
  ...(includeBasic?[['hidden-basic',basic.id,true]]:[]),
 ] as [string,string,boolean][]){
  expect(r.pack.cards[definitionId]).toBeDefined();
  s.cards.push({instanceId:id,definitionId,ownerPlayerId:actor.id,controllerPlayerId:actor.id,zone:'attack_area',
   visibility:hidden?{scope:'owner_only',ownerPlayerId:actor.id}:{scope:'public'}});
  r.cardState[id]={active:!hidden,faceDown:hidden,playedRound:s.round.roundNumber};
 }
 return {session,s,actor:actor.id,activate:{type:'activate_ability' as const,cardInstanceId:'leo',abilityId:LEO+'.activate-3x'}};
}

describe('Angra noble prohibition also applies to face-down attacks',()=>{
 it('does not offer combat activation when all targets are forbidden',()=>{
  const {session,s,actor,activate}=nobleForbidCombatFixture(false);
  expect(getLegalActions(s,actor)).not.toContainEqual(expect.objectContaining(activate));
  const before=structuredClone(s);
  expect(session.dispatchPlayerAction(actor,activate).ok).toBe(false);
  expect(s).toEqual(before);
 });
 it('offers only the legal basic attack and rejects a prohibited target before spending or revealing',()=>{
  const {session,s,actor,activate}=nobleForbidCombatFixture(true);
  expect(session.dispatchPlayerAction(actor,activate).ok).toBe(true);
  const decision=s.abilityRuntime!.pendingDecision!;
  expect(decision.candidates).toEqual(['hidden-basic']);
  const before=structuredClone(s);
  expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:decision.id,selectedIds:['hidden-noble']}).ok).toBe(false);
  expect(s).toEqual(before);
  expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:decision.id,selectedIds:['hidden-basic']}).ok).toBe(true);
  expect(s.abilityRuntime!.cardState['hidden-basic']?.active).toBe(true);
  expect(s.abilityRuntime!.cardState['hidden-noble']?.faceDown).toBe(true);
 });
 it.each(['card','player'] as const)('honors the existing explicit %s exception',exemption=>{
  const {session,s,actor,activate}=nobleForbidCombatFixture(false,exemption);
  expect(session.dispatchPlayerAction(actor,activate).ok).toBe(true);
  const decision=s.abilityRuntime!.pendingDecision!;
  expect(decision.candidates).toEqual(['hidden-noble']);
  expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:decision.id,selectedIds:['hidden-noble']}).ok).toBe(true);
  expect(s.abilityRuntime!.cardState['hidden-noble']).toMatchObject({active:true,faceDown:false});
 });
 it('rechecks the live prohibition when a previously legal combat choice is submitted',()=>{
  const {session,s,actor,activate}=nobleForbidCombatFixture(false,'player');
  expect(session.dispatchPlayerAction(actor,activate).ok).toBe(true);
  const decision=s.abilityRuntime!.pendingDecision!;
  expect(decision.candidates).toEqual(['hidden-noble']);
  delete s.ruleOverrides!.ignoreSituationPlayForbidAttributesByPlayer;
  const before=structuredClone(s);
  expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:decision.id,selectedIds:['hidden-noble']}).ok).toBe(false);
  expect(s).toEqual(before);
 });
 it('does not let the all-cards-forbidden regular turn fallback stage a forbidden NP face down',()=>{
  const session=openSituation(contracts.find(c=>c.id==='situation.angra_mainyu_shadow')!);const s=session.state;
  const actor=s.players[0]!;s.eventPlacements=[];s.round.activePhase='action';s.round.prioritySeat=actor.seat;
  for(const p of s.players){p.locationId=p.id===actor.id?'miyama_town':'magic_workshop';p.mana=12;}
  // A bounded fixture that gives a hand attack only the NP attribute, independent of skill-zone permission.
  const r=s.abilityRuntime!;
  const hand=s.cards.filter(c=>c.controllerPlayerId===actor.id&&c.zone==='hand');
  const base=Object.values(r.pack.cards).find(d=>d.cardType==='basic_attack'&&typeof d.cardFace.basePower==='number')!;
  const id='fixture.situation.fallback-noble';
  r.pack.cards[id]={...base,id,cardFace:{...base.cardFace,attributes:['宝具']}};
  for(const c of hand)c.definitionId=id;
  expect(session.dispatchPlayerAction(actor.id,{type:'skip_normal_move'}).ok).toBe(true);
  const command={type:'stage_attack_card' as const,cardInstanceId:hand[0]!.instanceId,faceDown:true};
  expect(getLegalActions(s,actor.id)).not.toContainEqual(expect.objectContaining(command));
  const before=structuredClone(s);
  expect(session.dispatchPlayerAction(actor.id,command).ok).toBe(false);
  expect(s).toEqual(before);
  s.ruleOverrides={...s.ruleOverrides,ignoreSituationPlayForbidAttributesByPlayer:{[actor.id]:['宝具']}};
  expect(getLegalActions(s,actor.id)).toContainEqual(expect.objectContaining(command));
 });
});

describe('Angra noble prohibition blocks phase abilities on play-only exempt NPs', () => {
 it('allows Artoria Alter Excalibur Morgan to be played under Angra but blocks Wind King Hammer phase_action unless player ignores situation use forbid', () => {
  const session = openSituation(contracts.find(c => c.id === 'situation.angra_mainyu_shadow')!);
  const s = session.state;
  const r = s.abilityRuntime!;
  const actor = s.players[0]!;
  s.eventPlacements = [];
  s.round.activePhase = 'action';
  s.round.prioritySeat = actor.seat;
  for (const p of s.players) { p.locationId = p.id === actor.id ? 'miyama_town' : 'magic_workshop'; p.mana = 12; }

  const excaliburId = 'artoria-alt-excalibur-angra';
  expect(r.pack.cards[EXEMPT_NP]).toBeDefined();
  s.cards.push({
   instanceId: excaliburId,
   definitionId: EXEMPT_NP,
   ownerPlayerId: actor.id,
   controllerPlayerId: actor.id,
   zone: 'skill',
   visibility: { scope: 'public' },
  });
  r.cardState[excaliburId] = { active: false, faceDown: false };

  // 1. Play-only exemption allows playing Excalibur Morgan face-up under Angra.
  expect(session.dispatchPlayerAction(actor.id, { type: 'skip_normal_move' }).ok).toBe(true);
  const partner = s.cards.find(c => c.controllerPlayerId === actor.id && c.zone === 'hand')!;
  expect(session.dispatchPlayerAction(actor.id, { type: 'stage_attack_card', cardInstanceId: excaliburId }).ok).toBe(true);
  expect(session.dispatchPlayerAction(actor.id, { type: 'stage_attack_card', cardInstanceId: partner.instanceId }).ok).toBe(true);
  expect(session.dispatchPlayerAction(actor.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
  expect(s.cards.find(c => c.instanceId === excaliburId)?.zone).toBe('attack_area');

  // 2. Wind King Hammer phase_action must NOT be offered or executable under Angra.
  const manaBeforeHammer = session.state.players.find(p => p.id === actor.id)!.mana;
  const hammer = { type: 'activate_ability' as const, cardInstanceId: excaliburId, abilityId: 'sc-artoria-alt-1.chain-of-wind-king' };
  expect(getLegalActions(session.state, actor.id)).not.toContainEqual(expect.objectContaining(hammer));
  const before = structuredClone(session.state);
  expect(session.dispatchPlayerAction(actor.id, hammer).ok).toBe(false);
  expect(session.state).toEqual(before);

  // 3. Control: Zouken's player-level "ignore situation NP use forbid" DOES allow Wind King Hammer.
  session.state.ruleOverrides = { ...session.state.ruleOverrides, ignoreSituationPlayForbidAttributesByPlayer: { [actor.id]: ['宝具'] } };
  expect(getLegalActions(session.state, actor.id)).toContainEqual(expect.objectContaining(hammer));
  expect(session.dispatchPlayerAction(actor.id, hammer).ok).toBe(true);
  expect(session.state.players.find(p => p.id === actor.id)?.mana).toBe(manaBeforeHammer - 4);
 });

 it.each([
  ['master.u-olga-marie.skill.np-muramasa', 'uolga.np-muramasa.action'],
  ['master.u-olga-marie.skill.np-rasputin', 'uolga.np-rasputin.action'],
  ['master.u-olga-marie.skill.np-douman', 'uolga.np-douman.action'],
 ] as const)('blocks %s phase_action (%s) under Angra despite play-only exemption, and allows it with Zouken use exemption', (cardDefId, abilityId) => {
  const session = openSituation(contracts.find(c => c.id === 'situation.angra_mainyu_shadow')!);
  const s = session.state;
  const r = s.abilityRuntime!;
  const actor = s.players[0]!;
  s.eventPlacements = [];
  s.round.activePhase = 'action';
  s.round.prioritySeat = actor.seat;
  for (const p of s.players) { p.locationId = p.id === actor.id ? 'miyama_town' : 'shinto'; p.mana = 12; }

  const npId = `uolga-np-${abilityId}`;
  expect(r.pack.cards[cardDefId]).toBeDefined();
  s.cards.push({
   instanceId: npId,
   definitionId: cardDefId,
   ownerPlayerId: actor.id,
   controllerPlayerId: actor.id,
   zone: 'attack_area',
   visibility: { scope: 'public' },
  });
  r.cardState[npId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };

  const cmd = { type: 'activate_ability' as const, cardInstanceId: npId, abilityId };
  expect(getLegalActions(s, actor.id)).not.toContainEqual(expect.objectContaining(cmd));
  const before = structuredClone(s);
  expect(session.dispatchPlayerAction(actor.id, cmd).ok).toBe(false);
  expect(s).toEqual(before);

  // Control: player-level use exemption (Zouken) restores phase_action eligibility.
  s.ruleOverrides = { ...s.ruleOverrides, ignoreSituationPlayForbidAttributesByPlayer: { [actor.id]: ['宝具'] } };
  expect(getLegalActions(s, actor.id)).toContainEqual(expect.objectContaining(cmd));
 });
});


const nativeAuth={persistenceSecret:'situation-native-noble-contract',persistenceScope:'situation-native-noble-contract'};
const cheatId='event.moon_holy_grail.cheat_device';
const UOLGA='master.u-olga-marie';

function nativeNobleGame(zouken=false){
 const session=zouken
  ?createPostOpeningSession({persistenceSecret:nativeAuth.persistenceSecret,persistenceScope:nativeAuth.persistenceScope,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,eventPoolId:'event-set.moon_holy_grail',
   startingMasterIds:['master.zouken','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
   startingServantIds:['servant.artoria-alt','servant.drake','servant.achilles','servant.artoriac','servant.ereshkigal','servant.tomoe','servant.kintoki']})
  :createPostOpeningSession({persistenceSecret:nativeAuth.persistenceSecret,persistenceScope:nativeAuth.persistenceScope,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,eventPoolId:'event-set.moon_holy_grail',
   startingMasterIds:['master.u-olga-marie','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
   startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=session.state,pack=s.abilityRuntime!.pack;
 // Bound only the phase, mana, position, and authoritative situation to the tested round.
 // Keep native roster, source cards and card generation; use physical event moves.
 advanceAbilityPhase(s,'action',s.round.roundNumber);
 s.round.prioritySeat=s.players[0]!.seat;
 for(const p of s.players){p.locationId=p.id==='p1'?'shinto':'magic_workshop';p.mana=24;}
 const existing=listEventRuleCandidates(s,pack,['event_battlefield']);
 if(existing.length)moveEventRuleCandidates(s,pack,existing.map(x=>x.token),'event_discard');
 s.currentSituationCardId='situation.angra_mainyu_shadow';
 delete s.currentSituationColorToken;
 s.currentSituationModifiers=[{sourceId:s.currentSituationCardId,targetTag:'迅捷',value:1}];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 refreshDerivedCardPlayForbids(s);
 return session;
}

function ownNative(session:ReturnType<typeof nativeNobleGame>,id:string){
 const c=session.state.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId===id);
 expect(c,id).toBeDefined();return c!;
}

function chooseNative(session:ReturnType<typeof nativeNobleGame>,selected:string){
 const d=session.state.abilityRuntime!.pendingDecision!;
 expect(d?.candidates).toContain(selected);
 const r=session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[selected]});
 expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
}

function nativeApostle(name:string){
 const session=nativeNobleGame();
 const src=ownNative(session,'servant.shakespeare.skill.sc-shakespeare-2');
 const r=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:src.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 chooseNative(session,ownNative(session,UOLGA+'.skill.apostle-'+name).instanceId);
 chooseNative(session,ownNative(session,'servant.shakespeare.skill.sc-shakespeare-1').instanceId);
 chooseNative(session,'finish');
 const generated=ownNative(session,UOLGA+'.skill.np-'+name);
 expect(generated.zone).toBe('skill');
 expect(generated.generatedBy).toBeTruthy();
 return {session,cardId:generated.instanceId};
}

function setCheat(session:ReturnType<typeof nativeNobleGame>,enabled:boolean){
 const s=session.state,pack=s.abilityRuntime!.pack;
 const row=listEventRuleCandidates(s,pack,enabled?['event_deck','event_discard']:['event_battlefield']).find(x=>x.eventCardId===cheatId);
 expect(row,'native physical cheat device from the Moon pool').toBeDefined();
 moveEventRuleCandidates(s,pack,[row!.token],enabled?'event_battlefield':'event_discard',enabled?{locationId:'shinto',visibility:'public'}:{});
 refreshDerivedCardPlayForbids(s);
}

function nativePlay(session:ReturnType<typeof nativeNobleGame>,cardId:string,append=false){
 const s=session.state;
 const skip=session.dispatchPlayerAction('p1',{type:'skip_normal_move'});
 expect(skip.ok,JSON.stringify(skip.rejection)).toBe(true);
 const partner=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.zone==='hand')!;
 const stage=(id:string)=>{
  const r=session.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:id});
  expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 };
 if(append){stage(partner.instanceId);stage(s.cards.find(c=>c.controllerPlayerId==='p1'&&c.zone==='hand'&&c.instanceId!==partner.instanceId)!.instanceId);stage(cardId);}
 else {stage(cardId);stage(partner.instanceId);}
 const played=session.dispatchPlayerAction('p1',{type:'confirm_staged_attack'});
 expect(played.ok,JSON.stringify(played.rejection)).toBe(true);
 expect(s.cards.find(c=>c.instanceId===cardId)?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.cardState[cardId]).toMatchObject({active:true,faceDown:false});
}

function nativeReject(session:ReturnType<typeof nativeNobleGame>,cmd:Parameters<typeof session.dispatchPlayerAction>[1]){
 expect(getLegalActions(session.state,'p1')).not.toContainEqual(expect.objectContaining(cmd));
 const before=structuredClone(session.state);
 expect(session.dispatchPlayerAction('p1',cmd).ok).toBe(false);
 expect(session.state).toEqual(before);
}

describe('native noble use versus play-only exemptions under Angra',()=>{
 it.each([['muramasa',6],['rasputin',4],['douman',2]] as const)('really upgrades and plays %s; only real Cheat Device allows its paid use', (name,cost)=>{
  const {session,cardId}=nativeApostle(name);
  nativePlay(session,cardId,name==='muramasa');
  const s=session.state;
  const cmd={type:'activate_ability' as const,cardInstanceId:cardId,abilityId:'uolga.np-'+name+'.action'};
  if(name==='rasputin')expect(s.abilityRuntime!.responseWindows.flatMap(w=>w.choices).some(c=>c.abilityId==='uolga.np-rasputin.move')).toBe(false);
  if(name==='douman')expect(doumanTerrainActivated(s,cardId,'p1')).toBe(true);
  nativeReject(session,cmd);
  setCheat(session,true);
  const currentPower=calculateCardPower(s,cardId).value;
  const deck=s.cards.filter(c=>c.controllerPlayerId==='p1'&&c.zone==='deck').slice(0,3);
  const mana=s.players[0]!.mana;
  expect(getLegalActions(s,'p1')).toContainEqual(expect.objectContaining(cmd));
  const accepted=session.dispatchPlayerAction('p1',cmd);
  expect(accepted.ok,JSON.stringify(accepted.rejection)).toBe(true);
  expect(s.players[0]!.mana).toBe(mana-cost);
  if(name==='muramasa'){
   expect(deck).toHaveLength(3);
   expect(deck.every(c=>s.cards.find(x=>x.instanceId===c.instanceId)?.zone==='removed_from_game')).toBe(true);
   expect(calculateCardPower(s,cardId).value).toBe(currentPower+deck.reduce((sum,c)=>sum+(Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)||0),0));
  }
  if(name==='rasputin')expect(s.abilityRuntime!.abilityUsage[gravityAwardKey(s.round.roundNumber,'p1')]).toBe(1);
  if(name==='douman')expect(s.abilityRuntime!.abilityUsage[gravityUse(s.round.roundNumber,cardId,'p1')]).toBe(1);
 });
 it.each([false,true])('rechecks a real Rasputin optional response after signed restore (Cheat Device remains=%s)',remains=>{
  const {session,cardId}=nativeApostle('rasputin');
  setCheat(session,true);
  nativePlay(session,cardId);
  const win=session.state.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.abilityId==='uolga.np-rasputin.move'));
  expect(win).toBeDefined();
  const resumed=restoreMatchSession(session.serializeSession(),nativeAuth);
  const cmd={type:'resolve_response' as const,windowId:win!.id,cardInstanceId:cardId,abilityId:'uolga.np-rasputin.move'};
  if(!remains){setCheat(resumed,false);nativeReject(resumed,cmd);expect(resumed.state.players[0]!.locationId).toBe('shinto');}
  else {
   const r=resumed.dispatchPlayerAction('p1',cmd);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
   expect(resumed.state.abilityRuntime!.pendingDecision?.candidates).not.toContain('magic_workshop');
   chooseNative(resumed,'miyama_town');
   expect(resumed.state.players[0]!.locationId).toBe('miyama_town');
  }
 });
 it('native Zouken game-start player use exception really pays Wind King Hammer without Cheat Device',()=>{
  const session=nativeNobleGame(true);
  const src=ownNative(session,EXEMPT_NP);
  nativePlay(session,src.instanceId);
  const s=session.state,mana=s.players[0]!.mana;
  const cmd={type:'activate_ability' as const,cardInstanceId:src.instanceId,abilityId:'sc-artoria-alt-1.chain-of-wind-king'};
  expect(getLegalActions(s,'p1')).toContainEqual(expect.objectContaining(cmd));
  const r=session.dispatchPlayerAction('p1',cmd);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  expect(s.players[0]!.mana).toBe(mana-4);
 });
 it.each([false,true])('blocks Ozymandias temple passive/action placement under Angra unless Zouken exemption applies (zouken=%s)',(zouken)=>{
  const session=zouken
   ?createPostOpeningSession({persistenceSecret:nativeAuth.persistenceSecret,persistenceScope:nativeAuth.persistenceScope,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,eventPoolId:'event-set.moon_holy_grail',
    startingMasterIds:['master.zouken','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.ozymandias','servant.drake','servant.achilles','servant.artoriac','servant.ereshkigal','servant.tomoe','servant.kintoki']})
   :createPostOpeningSession({persistenceSecret:nativeAuth.persistenceSecret,persistenceScope:nativeAuth.persistenceScope,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,eventPoolId:'event-set.moon_holy_grail',
    startingMasterIds:['master.kayneth','master.bazett','master.zouken','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.ozymandias','servant.drake','servant.achilles','servant.artoriac','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  const s=session.state,pack=s.abilityRuntime!.pack;
  advanceAbilityPhase(s,'action',s.round.roundNumber);
  s.round.prioritySeat=s.players[0]!.seat;
  for(const p of s.players){p.locationId=p.id==='p1'?'shinto':'magic_workshop';p.mana=24;}
  const existing=listEventRuleCandidates(s,pack,['event_battlefield']);
  if(existing.length)moveEventRuleCandidates(s,pack,existing.map(x=>x.token),'event_discard');
  s.currentSituationCardId='situation.angra_mainyu_shadow';
  delete s.currentSituationColorToken;
  s.currentSituationModifiers=[{sourceId:s.currentSituationCardId,targetTag:'迅捷',value:1}];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  refreshDerivedCardPlayForbids(s);

  const templeDef='servant.ozymandias.skill.sc-ozymandias-1';
  expect(pack.cards[templeDef]?.cardFace.attributes).toContain('宝具');
  const temple=ownNative(session,templeDef);
  const placeCmd={type:'activate_ability' as const,cardInstanceId:temple.instanceId,abilityId:templeDef+'.place-temple'};
  if(!zouken){
   nativeReject(session,placeCmd);
   expect(temple.zone).toBe('skill');
   setCheat(session,true);
  }
  const manaBefore=s.players[0]!.mana;
  expect(getLegalActions(s,'p1')).toContainEqual(expect.objectContaining(placeCmd));
  const accepted=session.dispatchPlayerAction('p1',placeCmd);
  expect(accepted.ok,JSON.stringify(accepted.rejection)).toBe(true);
  expect(s.players[0]!.mana).toBe(manaBefore-4);
  expect(session.state.cards.find(c=>c.instanceId===temple.instanceId)?.zone).toBe('field');
  expect(session.state.abilityRuntime!.cardState[temple.instanceId]).toMatchObject({active:true,boardLocationId:'shinto'});
 });
});
