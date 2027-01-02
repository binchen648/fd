import { movePlayer } from '../../src/core/movement';
import { readFileSync } from 'node:fs';
import { expect,it } from 'vitest';
import { advanceAbilityPhase, calculateCardPower, initializeAbilityRuntime } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession } from '../../src/match-session';
import { restoreTrustedAuthoringFixtureSession } from '../trusted-authoring-fixture';

const archive=JSON.parse(readFileSync('data/authoring/masters/master.goredolf.json','utf8'));
const warning='goredolf.warning';
function battle(win: boolean, mode: "battle"|"advance"="battle", ascended=false) {
  // Preserve the actual successful historical roster for this synthetic trusted fixture.
  const room=createMatchSession({seed:20261221,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],preserveRosterOrder:true,
    startingMasterIds:['master.dan','master.chaos','master.caules','master.fou','master.celenike','master.sion','master.rani'],
    startingServantIds:['servant.nero','servant.jeanne','servant.arash','servant.ryouma','servant.lionking','servant.skadi','servant.tomoe']});
  const s=room.state;
  const original=s.abilityRuntime!.pack;
  const loaded=loadAuthoringJson({...archive,cards:[archive.cards[1],archive.cards[2],archive.cards[3]]});
  expect(loaded.report).toEqual([]);
  for(const def of Object.values(loaded.cards)) Object.assign(def,{ownerId:'master.goredolf'});
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,{...original,cards:{...original.cards,...loaded.cards}});
  s.modeState={};
  for (const p of s.players) { p.locationId=['p1','p2'].includes(p.id)?'shinto':'recon'; p.vp=10; }
  s.players[0]!.masterCardId='master.goredolf';
  s.eventPlacements=[];s.currentSituationModifiers=[];
  s.cards = [
    ...['fist-one','fist-two'].map(instanceId=>({instanceId,definitionId:'master.goredolf.deck.fist',ownerPlayerId:'p1',controllerPlayerId:'p1',
      zone:'attack_area' as const,visibility:{scope:'public' as const}})),
    ...Array.from({length:win?0:ascended?5:2},(_,i)=>({instanceId:'high-'+i,definitionId:'card.carda4',ownerPlayerId:'p2',controllerPlayerId:'p2',
      zone:'attack_area' as const,visibility:{scope:'public' as const}})),
  ];
  for (const c of s.cards) s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  s.cards.push({instanceId:'resolve-source',definitionId:'master.goredolf.skill.s2',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'public'}});
  if (ascended) {
    const provider='p1-servant.shakespeare.skill.sc-shakespeare-2';
    s.players[0]!.servantCardId='servant.shakespeare';
    s.cards.push({instanceId:provider,definitionId:'servant.shakespeare.skill.sc-shakespeare-2',ownerPlayerId:'p1',
      controllerPlayerId:'p1',zone:'skill',visibility:{scope:'public'}});
    advanceAbilityPhase(s,'action',1);
    s.round.prioritySeat=1;
    const granted=room.dispatchPlayerAction('p1',{type:'activate_ability',abilityId:'sc-shakespeare-2.role-reversal',cardInstanceId:provider});
    expect(granted.ok,JSON.stringify(granted.rejection)).toBe(true);
  }
  advanceAbilityPhase(s,mode,1);
  s.round.prioritySeat=1;
  return room;
}
it.each([[true,true],[true,false],[false,true]])('settles the physical Fist phase declaration only for a trusted win, win=%s declare=%s',(win,declare)=>{
  let room=battle(win);
  const choice=(cardInstanceId:string)=>room.dispatchPlayerAction('p1',{type:'activate_ability',abilityId:warning,cardInstanceId});
  if(declare) {
    const first=choice('fist-one');
    expect(first.ok,JSON.stringify(first.rejection)).toBe(true);
    expect(choice('fist-two').ok).toBe(false);
  }
  const awards=()=>room.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&
    (e.abilityId===warning||e.sourceAbilityId===warning));
  expect(awards()).toEqual([]);
  room=restoreTrustedAuthoringFixtureSession(room.serializeSession());
  room.state.round.prioritySeat=7;
  const ended=room.passPriority('p7');
  expect(ended.ok,JSON.stringify(ended.rejection)).toBe(true);
  expect(awards().map(e=>e.delta)).toEqual(win&&declare?[4]:[]);
});

const resolve='goredolf.resolve';
it('applies the permanent ascension Fist bonus without declaring Resolve',()=>{
  const room=battle(true,'battle',true);
  expect(calculateCardPower(room.state,'fist-one',0).value).toBe(8);
  expect(room.state.abilityRuntime!.events.some(e=>e.abilityId===resolve)).toBe(false);
});

it('commits Resolve through the advance phase, affects total power and only locks own movement for its round',()=>{
  const room=battle(false,'advance');
  const commit=room.dispatchPlayerAction('p1',{type:'activate_ability',abilityId:resolve,cardInstanceId:'resolve-source'});
  expect(commit.ok,JSON.stringify(commit.rejection)).toBe(true);
  expect(room.state.abilityRuntime!.ongoingEffects.some(o=>o.abilityId===resolve && o.ruleModifiers
    .some(m=>m.definition.rule==='battle.totalPower'&&m.definition.value===2))).toBe(true);
  delete room.state.players[0]!.locationId;
  const target=room.legalDeploymentActions('p1').filter(a=>a.type==='deploy_player');
  expect(target.length).toBeGreaterThan(0);
  expect(target.every(a=>a.locationId!=='magic_workshop')).toBe(true);
  expect(room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'magic_workshop'}).ok).toBe(false);
  room.state.players[0]!.locationId='shinto';
  advanceAbilityPhase(room.state,'action',1);
  const ordinary=movePlayer(room.state,{playerId:'p1',to:'miyama_town',movementKind:'normal'});
  expect(ordinary.reason).toBe('movement_locked');
  const dragged=movePlayer(room.state,{playerId:'p1',to:'miyama_town',movementKind:'effect'});
  expect(dragged.reason).not.toBe('movement_locked');
  room.state.round.roundNumber++;
  expect(movePlayer(room.state,{playerId:'p1',to:'miyama_town',movementKind:'normal'}).reason).not.toBe('movement_locked');
});

it.each([[true,true],[true,false],[false,true]])('settles only a proven Resolve battle result, win=%s ascended=%s',(win,ascended)=>{
  let room=battle(win,'advance',ascended);
  const commit=room.dispatchPlayerAction('p1',{type:'activate_ability',abilityId:resolve,cardInstanceId:'resolve-source'});
  expect(commit.ok,JSON.stringify(commit.rejection)).toBe(true);
  advanceAbilityPhase(room.state,'battle',1);
  room=restoreTrustedAuthoringFixtureSession(room.serializeSession());
  room.state.round.prioritySeat=7;
  expect(room.passPriority('p7').ok).toBe(true);
  const receipt=room.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted' &&
    ['goredolf.resolve','goredolf.ascension'].includes(e.abilityId??e.sourceAbilityId??''));
  expect(receipt.every(e=>e.details?.battleResultId)).toBe(true);
  for(const viewer of ['p1','p2','spectator']) {
    const view=room.getClientProjection(viewer).view;
    for(const id of ['p1','p2']) expect(view.players.find(p=>p.id===id)?.vp)
      .toBe(room.state.players.find(p=>p.id===id)?.vp);
  }
  expect(receipt.map(e=>[e.playerId,e.delta])).toEqual(win ? ascended?[['p2',-2]]:[] : [['p1',-2]]);
});
it('does not pay a previously declared warning after its physical source is closed',()=>{
  const room=battle(true);
  const action={type:'activate_ability' as const,abilityId:warning,cardInstanceId:'fist-one'};
  expect(room.dispatchPlayerAction('p1',action).ok).toBe(true);
  room.state.abilityRuntime!.cardState['fist-one']!.active=false;
  room.state.round.prioritySeat=7;
  expect(room.passPriority('p7').ok).toBe(true);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='victory_points_adjusted'&&
    (e.abilityId===warning||e.sourceAbilityId===warning))).toBe(false);
});

it('a formal Second Blade seal blocks warning before it can be declared',()=>{
  const room=battle(true,'advance');
  const s=room.state;
  const blade='p2-servant.sasaki.skill.sc-sasaki-2';
  s.players[1]!.servantCardId='servant.sasaki';
  s.cards.push({instanceId:blade,definitionId:'servant.sasaki.skill.sc-sasaki-2',ownerPlayerId:'p2',controllerPlayerId:'p2',
    zone:'attack_area',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState[blade]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  advanceAbilityPhase(s,'action',s.round.roundNumber);
  s.round.prioritySeat=2;
  expect(room.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:blade,
    abilityId:'sc-sasaki-2.same-battlefield-silence'}).ok).toBe(true);
  advanceAbilityPhase(s,'battle',1);
  s.round.prioritySeat=1;
  expect(room.dispatchPlayerAction('p1',{type:'activate_ability',abilityId:warning,cardInstanceId:'fist-one'}).ok).toBe(false);
  expect(s.abilityRuntime!.events.some(e=>e.type==='goredolf_fist_warning_declared')).toBe(false);
});

it('an ascended Fist win without a Resolve declaration never penalizes losers',()=>{
  const room=battle(true,'battle',true);
  room.state.round.prioritySeat=7;
  expect(room.passPriority('p7').ok).toBe(true);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='victory_points_adjusted'&&
    (e.abilityId==='goredolf.ascension'||e.sourceAbilityId==='goredolf.ascension'))).toBe(false);
});
it.each(['ordinary workshop','field','active workshop','closed workshop','closed source'] as const)(
  'offers and accepts the same physical warning for %s', mode=>{
    const room=battle(true);
    const s=room.state;
    const workshop=mode.includes('workshop');
    if(workshop) for(const p of s.players.slice(0,2)) p.locationId='magic_workshop';
    if(mode==='active workshop'||mode==='closed workshop') {
      const taiga=s.players[1]!;
      taiga.masterCardId='master.taiga';
      const instanceId='formal-taiga-workshop';
      s.cards.push({instanceId,definitionId:'master.taiga.skill.ascension',ownerPlayerId:taiga.id,
        controllerPlayerId:taiga.id,zone:'field',visibility:{scope:'public'}});
      s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
    }
    if(mode==='closed workshop') s.modeState={...s.modeState,closedLocations:['magic_workshop']};
    if(mode==='closed source') s.abilityRuntime!.cardState['fist-one']!.active=false;
    const command={type:'activate_ability' as const,abilityId:warning,cardInstanceId:'fist-one'};
    const eligible=mode==='field'||mode==='active workshop';
    for(const viewer of ['p2','spectator']) {
      expect(room.getClientProjection(viewer).view.legalActions).not.toContainEqual(expect.objectContaining(command));
    }
    const offered=room.getClientProjection('p1').view.legalActions.some(a=>
      a.type===command.type&&a.abilityId===command.abilityId&&a.cardInstanceId===command.cardInstanceId);
    const before=room.serializeSession();
    const result=room.dispatchPlayerAction('p1',command);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(eligible);
    if(!eligible) expect(room.serializeSession().state).toEqual(before.state);
    expect(offered).toBe(eligible);
  });
