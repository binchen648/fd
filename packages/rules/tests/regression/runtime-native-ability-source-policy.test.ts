import generated from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { sha256Hex } from '../../src/ability/portable-sha256';
import type {ExecutableCardPack} from '../../src/ability/executable-card-pack';
import { describe, expect, it } from 'vitest';
import { initializeActionTurns, skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, dispatch, humans, player, referenceSevenMasters, referenceSevenServants, playPair, choose } from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'native-source-policy',persistenceScope:'native-source-policy'};
const wither='sc-hassanser-2.wither';
const witherDefinition='servant.hassanser.skill.sc-hassanser-2';
const olcott='sc-helena-1.olcott';
const helena1='servant.helena.skill.sc-helena-1';
const helena3='servant.helena.skill.sc-helena-3';
function setup(legacy=false){
  const m=createPostOpeningSession({...auth,...(legacy?{offlineReplaySnapshots:'none' as const}:{}),seed:1225,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:referenceSevenMasters,startingServantIds:['servant.helena','servant.hassanser','servant.sasaki','servant.jeanne','servant.danzou',...referenceSevenServants.slice(0,2)]});
  const s=m.state;
  Object.assign(s.round,{roundNumber:3,activePhase:'action',prioritySeat:1,startingSeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],currentSituationIsClimax:false,terrainAssignments:{}});
  for(const p of s.players){p.locationId='miyama_town';p.mana=20;p.vp=20;}
  initializeActionTurns(s);
  const source=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId===witherDefinition)!;
  return {m,source};
}
function action(id:string){return {type:'activate_ability',cardInstanceId:id,abilityId:wither} as const;}
function realOlcott(m:ReturnType<typeof setup>['m'],target:string){
  const s=m.state;const c=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===helena1)!;
  // Bounded visible source: a previously legally revealed skill. The real Olcott move below performs the flip.
  s.cards.find(c=>c.instanceId===target)!.visibility={scope:'public'};
  const pay=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
    (s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes as string[]|undefined)?.includes('力量'))??s.cards.find(c=>c.controllerPlayerId==='p1'&&c.zone==='deck'&&c.definitionId.startsWith('basic.strength.'))!;
  expect(pay).toBeDefined();pay.zone='hand';pay.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  dispatch(m,'p1',{type:'skip_normal_move'});
  dispatch(m,'p1',{type:'activate_ability',cardInstanceId:c.instanceId,abilityId:olcott});
  const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(pay.instanceId);choose(m,'p1',[pay.instanceId]);
  expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(target);choose(m,'p1',[target]);
  expect(s.abilityRuntime!.cardState[target]?.faceDown).toBe(true);
}
describe('native face-down source is not an arbitrary copied or borrowed skill',()=>{
  it.each(['copied','borrowed'] as const)('rejects %s unpublished skill source atomically',mode=>{
    const {m,source}=setup();const s=m.state;
    const fake={...source,instanceId:'not-native-wither',generatedBy:'forged-copy',ownerPlayerId:mode==='borrowed'?'p1':'p2',controllerPlayerId:'p2',visibility:{scope:'owner_only' as const,ownerPlayerId:'p2'}};
    s.cards.push(fake);s.abilityRuntime!.cardState[fake.instanceId]={active:false,faceDown:true};
    s.round.activePhase='battle';s.round.prioritySeat=2;
    const before=structuredClone(s);
    expect(m.getPlayerView('p2').legalActions).not.toContainEqual(action(fake.instanceId));
    expect(m.dispatchPlayerAction('p2',action(fake.instanceId)).ok).toBe(false);
    expect(s).toEqual(before);
  });
  it.each(['none','same','other'] as const)('has real Olcott flip and legitimate passive stage after restore; S3=%s',mode=>{
    let {m,source}=setup();const id=source.instanceId;
    realOlcott(m,id);
    if(mode!=='none'){
      const np=m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===helena3)!;
      playPair(m,'p1',np.instanceId);
      const effect=m.state.abilityRuntime!.pack.cards[helena3]!.abilities.find(a=>a.activation.phase==='action')!;
      dispatch(m,'p1',{type:'activate_ability',cardInstanceId:np.instanceId,abilityId:effect.id});
    }
    m=restoreMatchSession(m.serializeSession(),auth);
    const s=m.state; s.round.activePhase='battle';s.round.prioritySeat=2;
    if(mode==='other'){player(m,'p2').locationId='shinto';player(m,'p3').locationId='shinto';}
    const target=s.cards.find(c=>c.instanceId===id)!;
    expect(skillCurrentlyFaceUp(s,target)).toBe(false);
    if(mode==='same'){expect(m.getPlayerView('p2').legalActions).not.toContainEqual(action(id));expect(m.dispatchPlayerAction('p2',action(id)).ok).toBe(false);}
    else{expect(m.getPlayerView('p2').legalActions).toContainEqual(action(id));dispatch(m,'p2',action(id));expect(skillCurrentlyFaceUp(s,target)).toBe(true);}
  });
});

it('restores the exact old authenticated policy-free embedded pack without rewriting its identity',()=>{
  let {m,source}=setup(true);const id=source.instanceId;
  const old=structuredClone(m.state.abilityRuntime!.pack) as ExecutableCardPack;
  for(const def of Object.values(old.cards))for(const a of def.abilities)delete a.sourceEligibility;
  const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?
    Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([key,child])=>[key,canonical(child)])):v;
  const {pack,dictionaries,masters,servants,cards,eventSets}=generated;
  old.definitionHash=sha256Hex(JSON.stringify(canonical({schemaVersion:old.schemaVersion,pack,
    presentation:{dictionaries,masters,servants,cards,eventSets},cards:old.cards,
    ...(old.eventRules&&Object.keys(old.eventRules).length?{eventRules:old.eventRules}:{}),
    ...(old.eventCatalog&&Object.keys(old.eventCatalog).length?{eventCatalog:old.eventCatalog}:{}),
    characters:old.characters,decks:old.decks,fallbackCommandSpells:old.fallbackCommandSpells})));
  old.contentIdentity.definitionHash=old.definitionHash;
  m.state.abilityRuntime!.pack=old;
  // A live opening witness cannot authorize an unrelated historical pack.
  expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow(/Invalid MatchSession state container/);
  // This specific old policy-free schema predates opening membership.
  delete m.state.abilityRuntime!.openingDeckMembership;
  realOlcott(m,id);
  m=restoreMatchSession(m.serializeSession(),auth);
  expect(m.state.abilityRuntime!.pack).toEqual(old);
  expect(m.state.abilityRuntime!.openingDeckMembership).toBeUndefined();
  m.state.round.activePhase='battle';m.state.round.prioritySeat=2;
  expect(m.getPlayerView('p2').legalActions).toContainEqual(action(id));dispatch(m,'p2',action(id));
  expect(m.state.abilityRuntime!.pack).toEqual(old);
});

it('ordinary Jeanne action with a quoted passive clause still needs actual activation',()=>{
  const {m}=setup(); const s=m.state;
  const source=s.cards.find(c=>c.ownerPlayerId==='p4'&&c.definitionId==='servant.jeanne.skill.sc-jeanne-2')!;
  const command={type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-jeanne-2.luck-play'} as const;
  s.round.prioritySeat=4;
  expect(m.getPlayerView('p4').legalActions).not.toContainEqual(command);
  expect(m.dispatchPlayerAction('p4',command).ok).toBe(false);
  dispatch(m,'p4',{type:'skip_normal_move'});playPair(m,'p4',source.instanceId);
  expect(m.getPlayerView('p4').legalActions).toContainEqual(command);
  dispatch(m,'p4',command);
});
it('a legitimate physically dark native source remains blocked by Second Blade',()=>{
  const {m,source}=setup(); const s=m.state;realOlcott(m,source.instanceId);
  const sasaki=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='servant.sasaki.skill.sc-sasaki-2')!;
  // Bounded already-played source; its actual legal phase declaration creates the prohibition.
  sasaki.zone='attack_area';sasaki.visibility={scope:'public'};
  s.abilityRuntime!.cardState[sasaki.instanceId]={active:true,faceDown:false,playedRound:3};
  s.round.activePhase='action';s.round.prioritySeat=3;
  dispatch(m,'p3',{type:'activate_ability',cardInstanceId:sasaki.instanceId,abilityId:'sc-sasaki-2.same-battlefield-silence'});
  s.round.activePhase='battle';s.round.prioritySeat=2;
  expect(m.getPlayerView('p2').legalActions).not.toContainEqual(action(source.instanceId));
  expect(m.dispatchPlayerAction('p2',action(source.instanceId)).ok).toBe(false);
});

it('real Olcott flip allows native Overclock but does not qualify a dark active attack',()=>{
  const {m}=setup(); const s=m.state;
  const id=s.cards.find(c=>c.ownerPlayerId==='p5'&&c.definitionId==='servant.danzou.skill.sc-danzou-2')!.instanceId;
  const command={type:'activate_ability',cardInstanceId:id,abilityId:'sc-danzou-2.overclock'} as const;
  realOlcott(m,id);s.round.prioritySeat=5;
  const source=s.cards.find(c=>c.instanceId===id)!;
  // A distinct, deliberately bounded physical attack state is not the original
  // native skill slot. The structural active-card predicate must still reject it.
  source.zone='attack_area';s.abilityRuntime!.cardState[source.instanceId]!.active=true;
  expect(m.getPlayerView('p5').legalActions).not.toContainEqual(command);
  expect(m.dispatchPlayerAction('p5',command).ok).toBe(false);
  source.zone='skill';s.abilityRuntime!.cardState[source.instanceId]!.active=false;
  expect(m.getPlayerView('p5').legalActions).toContainEqual(command);
  dispatch(m,'p5',command);
});
