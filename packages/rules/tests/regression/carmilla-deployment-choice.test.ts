import { expect,it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileLoadedPlaytestPack,loadPlaytestContentPack,type CompiledPlaytestContentLibrary } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { CARMILLA_S1,CARMILLA_VAMPIRISM,rawCarmillaVampirism } from '../../src/ability/carmilla-vampirism';
import { CARMILLA_DEPLOYMENT_ABILITY,CARMILLA_DEPLOYMENT_DECLINE,CARMILLA_DEPLOYMENT_OPTION,CARMILLA_DEPLOYMENT_SOURCE,
  rawCarmillaDeploymentMarker,isCarmillaDeploymentSource,hasCarmillaVampirismReceipt } from '../../src/ability/carmilla-deployment-choice';
import { installStatus } from '../../src/ability/status';
import { initializeActionTurns,initializeAbilityRuntime } from '../../src/ability/interpreter';
import { createMatchRoom,restoreMatchRoom,type MatchRoom } from '../../src/match-room';
import type { MatchSession } from '../../src/match-session';

const match=(room:MatchRoom)=>(room as unknown as { session:MatchSession }).session;
const owner='servant.carmilla';
const exactSource='carmilla-verified-torture';
const receipts=(room:MatchRoom)=>match(room).state.abilityRuntime!.events.filter(e=>e.type==='carmilla_vampirism_mana_transferred');
const mana=(room:MatchRoom,p='p1')=>match(room).state.players.find(x=>x.id===p)!.mana;
const rejoin=(room:MatchRoom)=>restoreMatchRoom(JSON.parse(JSON.stringify(room.serializeRoom())),
  {...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
const choose=(room:MatchRoom,actor:string,id:string,option:string)=>room.dispatchClientCommand(actor,
  {type:'choose_target',decisionId:id,selectedIds:[option]});

function enter(donorMana=1,nearMatch=false) {
  const root=fileURLToPath(new URL('../../../../',import.meta.url));
  const archive=JSON.parse(readFileSync(new URL('../fixtures/carmilla-vampirism-source-unregistered.json',import.meta.url),'utf8')) as CompiledPlaytestContentLibrary['rules']['archives'][number];
  (archive.cards.find(c=>c.id===CARMILLA_S1)!.abilities??=[]).push(rawCarmillaVampirism());
  const authored=rawCarmillaDeploymentMarker();
  if(nearMatch)authored.printedClause+=' mismatch';
  (archive.cards.find(c=>c.id===CARMILLA_DEPLOYMENT_SOURCE)!.abilities??=[]).push(authored);
  const {library}=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:root}));
  library.rules.archives=library.rules.archives.filter(a=>a.id!==owner);
  library.rules.archives.push(archive);
  const pack=compileExecutableCardPack(library);
  expect(isCarmillaDeploymentSource(pack.cards[CARMILLA_DEPLOYMENT_SOURCE])).toBe(!nearMatch);
  const room=createMatchRoom({roomId:'real-carmilla-deploy',hostClientId:'host',seed:42,restorePackKind:'trusted_authoring_fixture',preserveRosterOrder:true,randomizeInitialSeats:false,startingMasterIds:['master.celenike','master.ciel','master.bazett','master.dan','master.akiha','master.kirei','master.ryuunosuke'],startingServantIds:['servant.barghest','servant.melusine','servant.okita','servant.kagetora','servant.jaguarman','servant.corday','servant.tesla']});
  for(const name of ['p1','p2','p3','watch'])room.joinRoom({clientId:name,displayName:name,role:name==='watch'?'spectator':'player'});
  for(let i=1;i<=3;i++)room.selectSeat('p'+i,i);
  room.startMatch('host');
  const s=match(room).state;
  s.servantOwnership={[owner]:'p1'};
  s.players[0]!.servantCardId=owner;
  s.players.forEach((p,i)=>{p.status=i<3?'active':'eliminated';p.mana=i===1?donorMana:5;p.vp=10;
    if(i<2)p.locationId='shinto';else if(i===2)p.locationId='magic_workshop';else delete p.locationId;});
  s.cards=[
    {instanceId:'real-carmilla-vampirism',definitionId:CARMILLA_S1,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}},
    {instanceId:exactSource,definitionId:CARMILLA_DEPLOYMENT_SOURCE,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
    {instanceId:'carmilla-donor-att',definitionId:'basic.strength.5',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}},
  ];
  s.eventPlacements=[]; s.currentSituationModifiers=[]; s.battleResults=[];
  s.round={roundNumber:1,activePhase:'battle',prioritySeat:1,startingSeat:1};
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,pack); initializeActionTurns(s);
  for(const id of ['real-carmilla-vampirism','carmilla-donor-att'])
    s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
  for(const p of ['p1','p2','p3'])expect(room.endClientTurn(p).ok).toBe(true);
  if(donorMana>0) {
    const action=room.getProjection('p1').match!.view.legalActions.find(a=>a.type==='resolve_response'&&a.abilityId===CARMILLA_VAMPIRISM)!;
    if(action?.type!=='resolve_response')throw new Error('Expected the native Vampirism response');
    expect(room.dispatchClientCommand('p1',action).ok).toBe(true);
    const window=room.getProjection('p1').match!.view.pendingDecision!;
    expect(window.candidates).toEqual(['p2']);
    expect(room.dispatchClientCommand('p1',{type:'choose_target',decisionId:window.id,selectedIds:['p2']}).ok).toBe(true);
    expect(receipts(room)).toEqual([expect.objectContaining({playerId:'p2',controllerId:'p1',delta:donorMana})]);
  } else expect(receipts(room)).toEqual([]);
  // Seed the next advance entry only (the S1 transfer and S2 deployment are native).
  const next=match(room).state;
  next.round={roundNumber:2,activePhase:'advance',prioritySeat:2,startingSeat:2};
  for(const player of next.players)delete player.locationId;
  delete next.abilityRuntime!.pendingDecision;
  next.abilityRuntime!.responseWindows=[];
  next.abilityRuntime!.hostRequests=[];
  next.eventPlacements=[];
  next.ruleOverrides={};
  return room;
}

it.each([1,2])('uses actual positive previous S1 transfer %s, then charges 2 once, and victim alone picks legal terrain after signed restore',amount=>{
  const room=enter(amount);
  // Deterministic setup of already-live native terrain-bid constraint.
  installStatus(match(room).state,{id:'inferno_fire',controllerId:'p3',locationId:'miyama_town'});
  expect(hasCarmillaVampirismReceipt(match(room).state,'p1','p2')).toBe(true);
  const before=mana(room);
  const deploy={type:'deploy_player' as const,locationId:'shinto' as const};
  expect(room.dispatchClientCommand('p2',deploy).ok).toBe(true);
  expect(match(room).state.players.find(p=>p.id==='p2')!.locationId).toBeUndefined();
  expect(mana(room)).toBe(before);
  const offered=room.getProjection('p1').match!.view.pendingDecision!;
  expect(offered).toMatchObject({abilityId:CARMILLA_DEPLOYMENT_ABILITY,visibility:'owner_only'});
  expect(offered.candidates).toContain(CARMILLA_DEPLOYMENT_OPTION+'miyama_town');
  expect(offered.candidates).not.toContain(CARMILLA_DEPLOYMENT_OPTION+'recon');
  const projected=room.getProjection('p1').match!.interactionWindows.find(w=>w.id===offered.id)!;
  expect(projected.candidates?.map(c=>c.id)).toEqual(offered.candidates);
  expect(projected.candidates?.find(c=>c.id===CARMILLA_DEPLOYMENT_DECLINE)).not.toHaveProperty('locationId');
  for (const candidate of projected.candidates!.filter(c=>c.id!==CARMILLA_DEPLOYMENT_DECLINE)) {
    expect(candidate.kind).toBe('location');
    expect(candidate).toHaveProperty('locationId',candidate.id.slice(CARMILLA_DEPLOYMENT_OPTION.length));
  }
  for(const player of ['p2','p3','watch']) {
    expect(room.getProjection(player).match!.view.pendingDecision).toBeUndefined();
    expect(room.getProjection(player).match!.interactionWindows).toEqual([]);
    expect(JSON.stringify(room.getProjection(player))).not.toContain('carmilla_vampirism_mana_transferred');
    expect(JSON.stringify(room.getProjection(player))).not.toContain(exactSource);
  }
  const restored=rejoin(room);
  expect(restored.getProjection('p1').match!.view.pendingDecision?.id).toBe(offered.id);
  expect(restored.getProjection('p1').match!.interactionWindows.find(w=>w.id===offered.id)?.candidates).toEqual(projected.candidates);
  expect(choose(restored,'p1',offered.id,'miyama_town').ok).toBe(false);
  const selected=CARMILLA_DEPLOYMENT_OPTION+'miyama_town';
  expect(choose(restored,'p2',offered.id,selected).ok).toBe(false);
  expect(choose(restored,'p1',offered.id,CARMILLA_DEPLOYMENT_OPTION+'recon').ok).toBe(false);
  expect(mana(restored)).toBe(before);
  expect(choose(restored,'p1',offered.id,selected).ok).toBe(true);
  expect(mana(restored)).toBe(before-2);
  expect(choose(restored,'p1',offered.id,selected).ok).toBe(false);
  const locked=rejoin(restored);
  const actions=locked.getProjection('p2').match!.view.legalActions.filter(a=>a.type==='deploy_player');
  expect(actions.length).toBeGreaterThan(1);
  expect(actions.every(a=>a.locationId==='miyama_town')).toBe(true);
  expect(locked.dispatchClientCommand('p2',deploy).ok).toBe(false);
  const beforeTerrain=match(locked).state.players.find(p=>p.id==='p2')!.vp;
  const accepted=locked.dispatchClientCommand('p2',{type:'deploy_player',locationId:'miyama_town',terrainBid:1});
  expect(accepted.ok).toBe(true);
  expect(accepted.events.some(e=>e.type==='carmilla_vampirism_mana_transferred')).toBe(false);
  expect(match(locked).state.players.find(p=>p.id==='p2')).toMatchObject({locationId:'miyama_town',vp:beforeTerrain-1});
  expect(mana(locked)).toBe(before-2);
  expect(match(locked).state.cards.find(c=>c.instanceId===exactSource)?.visibility.scope).toBe('public');
  const finished=rejoin(locked);
  expect(choose(finished,'p1',offered.id,selected).ok).toBe(false);
  expect(finished.dispatchClientCommand('p2',{type:'deploy_player',locationId:'miyama_town',terrainBid:1}).ok).toBe(false);
  expect(finished.getProjection('p1').match!.view.pendingDecision).toBeUndefined();
  expect(match(finished).state.players.find(p=>p.id==='p2')).toMatchObject({locationId:'miyama_town',vp:beforeTerrain-1});
  expect(mana(finished)).toBe(before-2);
  expect(match(finished).logs.filter(e=>e.type==='deployment_location_chosen'&&e.payload?.playerId==='p2')).toHaveLength(1);
});

it('declining preserves mana and source secrecy and permits the original native deployment',()=>{
  const room=enter();
  const before=mana(room);
  expect(room.dispatchClientCommand('p2',{type:'deploy_player',locationId:'shinto'}).ok).toBe(true);
  const offered=room.getProjection('p1').match!.view.pendingDecision!;
  expect(choose(room,'p1',offered.id,CARMILLA_DEPLOYMENT_DECLINE).ok).toBe(true);
  expect(room.dispatchClientCommand('p2',{type:'deploy_player',locationId:'shinto'}).ok).toBe(true);
  expect(mana(room)).toBe(before);
  expect(match(room).state.cards.find(c=>c.instanceId===exactSource)?.visibility.scope).toBe('owner_only');
  expect(match(room).state.players.find(p=>p.id==='p2')!.locationId).toBe('shinto');
});

it.each(['zero','wrong-victim','wrong-round','near-match','cannot-pay','illegal-proposal','native-lock'] as const)(
  'leaves native deployment untouched or rejected for %s',issue=>{
    const room=enter(issue==='zero'?0:1,issue==='near-match');
    const s=match(room).state;
    const p=issue==='wrong-victim'?'p3':'p2';
    if(issue==='wrong-victim')s.round.prioritySeat=3;
    if(issue==='wrong-round')s.round.roundNumber=3;
    if(issue==='cannot-pay')s.players[0]!.mana=1;
    if(issue==='native-lock')s.ruleOverrides={...s.ruleOverrides,mustDeployToBattlefieldPlayerIds:['p2']};
    if(issue==='illegal-proposal') {
      expect(room.dispatchClientCommand(p,{type:'deploy_player',locationId:'recon'}).ok).toBe(false);
      expect(room.getProjection('p1').match!.view.pendingDecision).toBeUndefined();
      return;
    }
    const command={type:'deploy_player' as const,locationId:'shinto' as const};
    expect(room.dispatchClientCommand(p,command).ok).toBe(true);
    if(issue==='native-lock') {
      const offered=room.getProjection('p1').match!.view.pendingDecision!;
      expect(offered.candidates).toContain(CARMILLA_DEPLOYMENT_OPTION+'miyama_town');
      expect(offered.candidates).not.toContain(CARMILLA_DEPLOYMENT_OPTION+'recon');
      return;
    }
    expect(room.getProjection('p1').match!.view.pendingDecision).toBeUndefined();
    expect(match(room).state.players.find(x=>x.id===p)!.locationId).toBe('shinto');
  });

it.each(['hand','skill','face-up-active'] as const)(
  'offers the pure passive from its actual owned and controlled %s source',placement=>{
    const room=enter();
    const state=match(room).state;
    const card=state.cards.find(c=>c.instanceId===exactSource)!;
    if(placement==='face-up-active') {
      card.zone='attack_area'; card.visibility={scope:'public'};
      state.abilityRuntime!.cardState[exactSource]={active:true,faceDown:false,playedRound:2};
    } else card.zone=placement;
    expect(room.dispatchClientCommand('p2',{type:'deploy_player',locationId:'shinto'}).ok).toBe(true);
    expect(room.getProjection('p1').match!.view.pendingDecision).toMatchObject({
      abilityId:CARMILLA_DEPLOYMENT_ABILITY, sourceCardInstanceId:exactSource,
    });
    expect(room.getProjection('watch').match!.interactionWindows).toEqual([]);
    expect(state.players.find(p=>p.id==='p2')!.locationId).toBeUndefined();
  });

it.each(['generated','temporary','dark','inactive','wrong-controller','wrong-owner'] as const)(
  'does not offer a deployment change from a %s pseudo-source',issue=>{
    const room=enter();
    const state=match(room).state;
    const card=state.cards.find(c=>c.instanceId===exactSource)!;
    const before=mana(room);
    if(issue==='generated')card.generatedBy='other-effect-producer';
    else if(issue==='wrong-controller')card.controllerPlayerId='p3';
    else if(issue==='wrong-owner')card.ownerPlayerId='p3';
    else {
      card.zone='attack_area';
      card.visibility={scope:'public'};
      state.abilityRuntime!.cardState[exactSource]={active:issue!=='inactive',faceDown:issue==='dark',playedRound:2};
      if(issue==='temporary')state.abilityRuntime!.cardState[exactSource]!.temporaryAttack={
        version:1,sourceCardId:'real-carmilla-vampirism',sourceDefinitionId:CARMILLA_S1,
        creatorPlayerId:'p1',abilityId:'fixture.other-creation',createdRound:2,
        basePower:4,attributes:['魔术'],basic:false,
      };
    }
    expect(room.dispatchClientCommand('p2',{type:'deploy_player',locationId:'shinto'}).ok).toBe(true);
    expect(room.getProjection('p1').match!.view.pendingDecision).toBeUndefined();
    expect(match(room).state.players.find(p=>p.id==='p2')!.locationId).toBe('shinto');
    expect(mana(room)).toBe(before);
  });
