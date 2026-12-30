import { expect, it } from 'vitest';
import generated from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { sha256Hex } from '../../src/ability/portable-sha256';
import type { ExecutableCardPack } from '../../src/ability/executable-card-pack';
import { advanceAbilityPhase, cardManaCost, cloneGameStateSharingPack, collectTriggeredAbilities, dispatchAbilityCommand, getLegalActions, initializeActionTurns, processAbilityEvent } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, dispatch, humans, player, referenceSevenMasters, referenceSevenServants, playPair, choose, type Session } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret:'jaguar-rin-phase-clause', persistenceScope:'jaguar-rin-phase-clause' };
const claw = 'servant.jaguarman.skill.sc-jaguarman-3';
const pull = 'sc-jaguarman-3.pull';
const penalty = 'sc-jaguarman-3.battle-end-vp';
const sword = 'master.rin.skill.ascension';
const gain = 'rin.ascension.gain-spent-mana';
const removal = 'rin.ascension.remove-after-battle';

function room(rin:boolean, adjacent:boolean, legacy=false) {
  const servant = rin ? 'servant.shakespeare' : 'servant.jaguarman';
  const master = rin ? 'master.rin' : referenceSevenMasters[0];
  const m = createPostOpeningSession({...auth, ...(legacy ? {offlineReplaySnapshots:'none' as const} : {}), seed:20261225, preserveRosterOrder:true, humanPlayerIds:humans,
    startingMasterIds:[master,...referenceSevenMasters.filter(id=>id!==master).slice(0,6)],
    startingServantIds:[servant,'servant.sasaki','servant.astolfo',...referenceSevenServants.filter(id=>id!==servant).slice(0,4)]});
  const s=m.state;
  Object.assign(s.round,{roundNumber:3,activePhase:'action',prioritySeat:1,startingSeat:1});
  s.eventPlacements=[]; s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],currentSituationIsClimax:false,terrainAssignments:{}});
  for(const p of s.players){p.locationId=adjacent&&p.id==='p3'?'shinto':'miyama_town';p.mana=20;p.vp=20;}
  initializeActionTurns(s);
  if(rin){
    const provider=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='skill'&&s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension')))!
    const ability=s.abilityRuntime!.pack.cards[provider.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
    dispatch(m,'p1',{type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:ability.id});
  }
  const id=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===(rin?sword:claw))!.instanceId;
  dispatch(m,'p1',{type:'skip_normal_move'});playPair(m,'p1',id);
  expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
  return {m,id};
}
function realBattle(m:Session) {
  m.state.round.activePhase='battle';
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
}
function sourceUsed(m:Session,id:string,abilityId:string){return m.state.abilityRuntime!.usedAbilities[`${id}:${abilityId}`]===m.state.round.roundNumber;}
function activate(m:Session,id:string,abilityId:string){dispatch(m,'p1',{type:'activate_ability',cardInstanceId:id,abilityId});}
function silence(m:Session){
  const s=m.state, c=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.sasaki.skill.sc-sasaki-2')!;
  // Bounded fixture: the real Second Blade is already face-up. Its actual phase declaration writes the silence receipt.
  c.zone='attack_area';c.visibility={scope:'public'};s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  s.round.prioritySeat=2;dispatch(m,'p2',{type:'activate_ability',cardInstanceId:c.instanceId,abilityId:'sc-sasaki-2.same-battlefield-silence'});s.round.prioritySeat=1;
}
function closeSource(m:Session,id:string){
  const source=m.state.cards.find(c=>c.instanceId===id)!;
  source.zone='skill';m.state.abilityRuntime!.cardState[id]!.active=false;
}
function penaltyRows(m:Session,id:string){return m.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.sourceCardId===id&&e.abilityId===penalty);}

it.each(['undeclared','pull','choose-none','no-target','closed-before','silenced-before','previous-round'] as const)('Jaguarman same action clause: %s',mode=>{
  let {m,id}=room(false,['pull','choose-none','previous-round'].includes(mode));
  if(mode==='closed-before')closeSource(m,id);
  if(mode==='silenced-before')silence(m);
  const expected=['pull','choose-none','no-target'].includes(mode);
  if(expected||mode==='previous-round'){
    expect(m.getPlayerView('p1').legalActions).toContainEqual({type:'activate_ability',cardInstanceId:id,abilityId:pull});
    activate(m,id,pull);
    const d=m.state.abilityRuntime!.pendingDecision!;
    expect(d.min).toBe(0);
    if(mode==='no-target'){
      expect(d.candidates).toEqual([]);
      expect(m.getPlayerView('p1').legalActions.some(action=>action.type==='choose_target'&&action.decisionId===d.id&&action.min===0&&action.candidates.length===0)).toBe(true);
    }
    else expect(d.candidates).toContain('p3');
    m=restoreMatchSession(m.serializeSession(),auth);
    expect(()=>advanceAbilityPhase(m.state,'battle')).toThrow();
    const before=structuredClone(m.state);
    expect(m.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(false);
    expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p1']}).ok).toBe(false);
    expect(m.state).toEqual(before);
    choose(m,'p1',mode==='pull'?['p3']:[]);
    expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(false);
    expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(player(m,'p3').locationId).toBe(mode==='pull'||mode==='no-target'?'miyama_town':'shinto');
    expect(sourceUsed(m,id,pull)).toBe(true);
    // The unpulled seat enters the common field later in its own action turn; this bounded
    // battle fixture avoids an unrelated single-player event selection before terminal scoring.
    if(mode!=='pull'&&mode!=='no-target')player(m,'p3').locationId='miyama_town';
    if(mode==='previous-round')m.state.round.roundNumber++;
  }else if(mode!=='undeclared'){
    const command={type:'activate_ability',cardInstanceId:id,abilityId:pull} as const;
    expect(m.getPlayerView('p1').legalActions).not.toContainEqual(command);
    expect(m.dispatchPlayerAction('p1',command).ok).toBe(false);
  }
  expect(sourceUsed(m,id,pull)).toBe(expected);
  if(mode!=='previous-round')m=restoreMatchSession(m.serializeSession(),auth);
  realBattle(m);
  const rows=penaltyRows(m,id);
  if(expected)expect(rows).toContainEqual(expect.objectContaining({playerId:'p2',delta:-2}));
  else expect(rows).toEqual([]);
});

it.each(['undeclared','declared','closed-before','silenced-before','previous-round'] as const)('Rin same action clause: %s',mode=>{
  let {m,id}=room(true,false);
  if(mode==='closed-before')closeSource(m,id);
  if(mode==='silenced-before')silence(m);
  const expected=mode==='declared';
  if(expected||mode==='previous-round'){
    const p=player(m,'p1');p.mana=4;
    m.state.abilityRuntime!.manaSpentThisRound={p1:2,p2:3};
    activate(m,id,gain);
    expect(player(m,'p1').mana).toBe(9);
    expect(sourceUsed(m,id,gain)).toBe(true);
    if(mode==='previous-round')m.state.round.roundNumber++;
  }else if(mode!=='undeclared'){
    const command={type:'activate_ability',cardInstanceId:id,abilityId:gain} as const;
    expect(m.getPlayerView('p1').legalActions).not.toContainEqual(command);
    expect(m.dispatchPlayerAction('p1',command).ok).toBe(false);
  }
  expect(sourceUsed(m,id,gain)).toBe(expected);
  if(mode!=='previous-round')m=restoreMatchSession(m.serializeSession(),auth);
  realBattle(m);
  expect(m.state.abilityRuntime!.events.some(e=>e.type==='source_card_removed_from_game'&&e.sourceCardId===id&&e.abilityId===removal)).toBe(expected);
  expect(m.state.cards.find(c=>c.instanceId===id)?.zone==='removed_from_game').toBe(expected);
});

it('Jaguarman cannot declare this clause from the workshop even if the attack was played',()=>{
  const {m,id}=room(false,false);
  player(m,'p1').locationId='magic_workshop';
  const command={type:'activate_ability',cardInstanceId:id,abilityId:pull} as const;
  expect(m.getPlayerView('p1').legalActions).not.toContainEqual(command);
  const before=structuredClone(m.state);
  expect(m.dispatchPlayerAction('p1',command).ok).toBe(false);
  expect(m.state).toEqual(before);
  expect(sourceUsed(m,id,pull)).toBe(false);
});
function actualAstolfoClose(m:Session,id:string){
  const s=m.state, c=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='servant.astolfo.skill.sc-astolfo-3')!;
  // Same bounded already-played source fixture as the existing Second Blade test;
  // the controller actually declares the close, chooses the card and pays the fee.
  c.zone='attack_area';c.visibility={scope:'public'};s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  s.round.activePhase='battle';s.round.prioritySeat=3;
  dispatch(m,'p3',{type:'activate_ability',cardInstanceId:c.instanceId,abilityId:'servant.astolfo.skill.sc-astolfo-3.casseur-de-logistille'});
  expect(m.state.abilityRuntime!.pendingDecision?.candidates).toContain(id);
  choose(m,'p3',[id]);
  for(let i=0;i<12&&m.state.abilityRuntime!.pendingDecision;i++){
    const d=m.state.abilityRuntime!.pendingDecision!;
    const selected=d.candidates.includes('pay_alone')?'pay_alone':d.candidates.includes('decline')?'decline':d.candidates[0];
    expect(selected).toBeDefined();choose(m,d.controllerId,[selected!]);
  }
  expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
  expect(m.state.abilityRuntime!.cardState[id]?.active).toBe(false);
}

it.each([false,true])('real Astolfo closure cancels Claw but retains Sword obligation across signed restore (Rin=%s)',rin=>{
  let {m,id}=room(rin,false);
  activate(m,id,rin?gain:pull);
  if(!rin)choose(m,'p1',[]);
  expect(sourceUsed(m,id,rin?gain:pull)).toBe(true);
  actualAstolfoClose(m,id);
  m=restoreMatchSession(m.serializeSession(),auth);
  realBattle(m);
  if(rin){
    expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe('removed_from_game');
    expect(m.state.abilityRuntime!.events.filter(e=>e.type==='source_card_removed_from_game'&&e.sourceCardId===id&&e.abilityId===removal)).toHaveLength(1);
  }else{
    expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
    expect(penaltyRows(m,id)).toEqual([]);
  }
  expect(m.state.abilityRuntime!.cardState[id]?.active).toBe(false);
});
it.each([false,true])('later Second Blade does not erase the committed action (Rin=%s)',rin=>{
  const {m,id}=room(rin,false);
  activate(m,id,rin?gain:pull);
  if(!rin)choose(m,'p1',[]);
  silence(m);
  realBattle(m);
  if(rin)expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe('removed_from_game');
  else expect(penaltyRows(m,id)).toContainEqual(expect.objectContaining({playerId:'p2',delta:-2}));
});

it.each([false,true])('a different controller cannot appropriate a closed declaration (Rin=%s)',rin=>{
  const {m,id}=room(rin,false);
  activate(m,id,rin?gain:pull);
  if(!rin)choose(m,'p1',[]);
  actualAstolfoClose(m,id);
  // Bounded negative fixture: ownership has not changed, but the old phase ledger
  // is now attached to a different controller. It cannot prove that controller used it.
  m.state.cards.find(c=>c.instanceId===id)!.controllerPlayerId='p2';
  realBattle(m);
  expect(penaltyRows(m,id)).toEqual([]);
  expect(m.state.abilityRuntime!.events.some(e=>e.type==='source_card_removed_from_game'&&e.sourceCardId===id&&e.abilityId===removal)).toBe(false);
});

it.each([false,true])('native declared terminal never starts from outside_game (Rin=%s)',rin=>{
  const {m,id}=room(rin,false);
  activate(m,id,rin?gain:pull);
  if(!rin)choose(m,'p1',[]);
  actualAstolfoClose(m,id);
  m.state.cards.find(c=>c.instanceId===id)!.zone='outside_game';
  realBattle(m);
  expect(penaltyRows(m,id)).toEqual([]);
  expect(m.state.abilityRuntime!.events.some(e=>e.type==='source_card_removed_from_game'&&e.sourceCardId===id&&e.abilityId===removal)).toBe(false);
});

it.each([false,true])('retired Claw has no delayed penalty and an already removed Sword does not move again (Rin=%s)',rin=>{
  const {m,id}=room(rin,false);
  activate(m,id,rin?gain:pull);
  if(!rin)choose(m,'p1',[]);
  actualAstolfoClose(m,id);
  // Bounded removal fixture: another legitimate terminal effect has already
  // retired the physical card. The Sword's own move must not fire a second receipt.
  m.state.cards.find(c=>c.instanceId===id)!.zone='removed_from_game';
  realBattle(m);
  const rows=penaltyRows(m,id);
  if(rin)expect(m.state.abilityRuntime!.events.some(e=>e.type==='source_card_removed_from_game'&&e.sourceCardId===id&&e.abilityId===removal)).toBe(false);
  else expect(rows).toEqual([]);
  processAbilityEvent(m.state,{id:'battle-phase:3:after_battle_ended',type:'after_battle_ended',battlePhaseResolutionId:'battle-phase:3'});
  expect(penaltyRows(m,id)).toEqual(rows);
  expect(m.state.abilityRuntime!.events.some(e=>e.type==='source_card_removed_from_game'&&e.sourceCardId===id&&e.abilityId===removal)).toBe(false);
});
// Reconstruct the historical executable payload by reversing just the two
// authored condition additions. Recompute its identity normally, not by
// weakening verification or registering a test-only restore pack kind.
function legacyPack(m:Session, malformed=false) {
  const p=structuredClone(m.state.abilityRuntime!.pack) as ExecutableCardPack;
  for(const [id,ability] of [[claw,penalty],[sword,removal]]){
    const terminal=p.cards[id]!.abilities.find(a=>a.id===ability)!;
    terminal.conditions=[];
    if(malformed)terminal.execution.allowedOperations.push('skip-ability');
  }
  const canonical=(value:unknown):unknown=>Array.isArray(value)?value.map(canonical):
    value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)])):value;
  const {pack,dictionaries,masters,servants,cards,eventSets}=generated;
  p.definitionHash=sha256Hex(JSON.stringify(canonical({schemaVersion:p.schemaVersion,pack,
    presentation:{dictionaries,masters,servants,cards,eventSets},cards:p.cards,
    ...(p.eventRules&&Object.keys(p.eventRules).length?{eventRules:p.eventRules}:{}),
    ...(p.eventCatalog&&Object.keys(p.eventCatalog).length?{eventCatalog:p.eventCatalog}:{}),
    characters:p.characters,decks:p.decks,fallbackCommandSpells:p.fallbackCommandSpells})));
  p.contentIdentity.definitionHash=p.definitionHash;
  m.state.abilityRuntime!.pack=p;
  return p;
}
it.each([false,true].flatMap(rin=>['undeclared','declared','closed','malformed'].map(mode=>({rin,mode}))))('authenticated legacy terminal preserves embedded definition ($rin, $mode)',({rin,mode})=>{
  let {m,id}=room(rin,!rin,true);
  if(mode!=='undeclared'){
    activate(m,id,rin?gain:pull);
    if(!rin)choose(m,'p1',['p3']);
    if(mode==='closed')actualAstolfoClose(m,id);
  }else if(!rin)player(m,'p3').locationId='miyama_town';
  const embedded=legacyPack(m,mode==='malformed');
  expect(embedded.definitionHash).not.toBe(generated.rules.definitionHash);
  // This deliberately replaced pack must not inherit a current opening witness.
  expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow(/Invalid MatchSession state container/);
  // Reconstruct only this explicit historical pre-membership save; never rebind its witness.
  delete m.state.abilityRuntime!.openingDeckMembership;
  const snapshot=m.serializeSession();
  m=restoreMatchSession(snapshot,auth);
  expect(m.state.abilityRuntime!.pack).toEqual(embedded);
  expect(m.state.abilityRuntime!.openingDeckMembership).toBeUndefined();
  realBattle(m);
  const expected=mode==='declared'||(rin&&mode==='closed');
  if(rin)expect(m.state.abilityRuntime!.events.filter(e=>e.type==='source_card_removed_from_game'&&e.sourceCardId===id&&e.abilityId===removal)).toHaveLength(expected?1:0);
  else expect(penaltyRows(m,id).some(e=>e.playerId==='p2'&&e.delta===-2)).toBe(expected);
  expect(m.state.abilityRuntime!.pack).toEqual(embedded);
  const rows=m.state.abilityRuntime!.events.filter(e=>e.sourceCardId===id&&(e.abilityId===penalty||e.abilityId===removal));
  processAbilityEvent(m.state,{id:'battle-phase:3:after_battle_ended',type:'after_battle_ended',battlePhaseResolutionId:'battle-phase:3'});
  expect(m.state.abilityRuntime!.events.filter(e=>e.sourceCardId===id&&(e.abilityId===penalty||e.abilityId===removal))).toEqual(rows);
});


it.each([false,true].flatMap(rin=>[false,true].map(declared=>({rin,declared}))))(
  'formal play, paid close, signed terminal and next-round obligation contract ($rin, $declared)',
  ({rin,declared})=>{
    let {m,id}=room(rin,false);
    const round=m.state.round.roundNumber;
    const declaration=rin?gain:pull, terminal=rin?removal:penalty;
    const declarationCommand={type:'activate_ability',cardInstanceId:id,abilityId:declaration} as const;
    expect(m.getPlayerView('p1').legalActions).toContainEqual(declarationCommand);
    if(declared) {
      activate(m,id,declaration);
      if(!rin)choose(m,'p1',[]);
    }
    const declarationUses=()=>m.state.abilityRuntime!.abilityUsage[
      `phase_action:${round}:${id}:${declaration}`]??0;
    expect(sourceUsed(m,id,declaration)).toBe(declared);
    // Death Claw's existing terminal gate consumes both ledgers; the Sword's
    // native declaration consumes usedAbilities instead. Preserve the exact
    // recorded count across restore without inventing a second Sword ledger.
    const phaseUsesAtDeclaration=declarationUses();
    if(!rin)expect(phaseUsesAtDeclaration).toBe(declared?1:0);
    const sourcePlay=m.state.abilityRuntime!.attackPlayFacts!.find(f=>f.instanceId===id&&f.round===round);
    expect(sourcePlay).toMatchObject({instanceId:id,definitionId:rin?sword:claw,playerId:'p1',round,faceDown:false});

    // Unlike the bounded already-played close-source fixture above, Astolfo
    // also pays and plays a real two-card batch in this test.
    const closer=m.state.cards.find(c=>c.ownerPlayerId==='p3'&&
      c.definitionId==='servant.astolfo.skill.sc-astolfo-3')!;
    m.state.round.prioritySeat=3;
    dispatch(m,'p3',{type:'skip_normal_move'});
    playPair(m,'p3',closer.instanceId);
    const closerPlay=m.state.abilityRuntime!.attackPlayFacts!.find(f=>f.instanceId===closer.instanceId&&f.round===round);
    expect(closerPlay).toMatchObject({instanceId:closer.instanceId,definitionId:closer.definitionId,playerId:'p3',round,faceDown:false});

    advanceAbilityPhase(m.state,'battle');
    m.state.round.prioritySeat=3;
    const closeAbility='servant.astolfo.skill.sc-astolfo-3.casseur-de-logistille';
    const closeCommand={type:'activate_ability',cardInstanceId:closer.instanceId,abilityId:closeAbility} as const;
    expect(m.getPlayerView('p3').legalActions).toContainEqual(closeCommand);
    // The actual shared quote is the selected target's cost: the Death Claw
    // costs 5 here; the Jeweled Sword costs 0 and must not incur a charge.
    const fee=cardManaCost(m.state,id);
    expect(fee).toBe(rin?0:5);
    const payerBeforeClose=player(m,'p3').mana;
    const spentBeforeClose=m.state.abilityRuntime!.manaSpentThisRound?.p3??0;
    dispatch(m,'p3',closeCommand);
    expect(m.state.abilityRuntime!.pendingDecision?.candidates).toContain(id);
    choose(m,'p3',[id]);
    for(let i=0;i<12&&m.state.abilityRuntime!.pendingDecision;i++){
      const d=m.state.abilityRuntime!.pendingDecision!;
      const selected=d.candidates.includes('pay_alone')?'pay_alone':d.candidates.includes('decline')?'decline':d.candidates[0];
      expect(selected).toBeDefined();choose(m,d.controllerId,[selected!]);
    }
    expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(payerBeforeClose-player(m,'p3').mana).toBe(fee);
    expect((m.state.abilityRuntime!.manaSpentThisRound?.p3??0)-spentBeforeClose).toBe(fee);
    expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
    expect(m.state.abilityRuntime!.cardState[id]?.active).toBe(false);
    expect(sourceUsed(m,id,declaration)).toBe(declared);

    // Query and submit from an isolated action-window branch; the live battle
    // remains unchanged. Even an unspent phase ability cannot start anew on
    // the closed source. Only the Sword's already incurred lifecycle debt
    // remains available; the delayed Claw penalty requires its live attack.
    const closedBranch=cloneGameStateSharingPack(m.state);
    Object.assign(closedBranch.round,{activePhase:'action',prioritySeat:1});
    expect(getLegalActions(closedBranch,'p1')).not.toContainEqual(declarationCommand);
    const beforeRejectedDeclaration=structuredClone(closedBranch);
    expect(dispatchAbilityCommand(closedBranch,'p1',declarationCommand).ok).toBe(false);
    expect(closedBranch).toEqual(beforeRejectedDeclaration);

    const terminalEvent={id:`battle-phase:${round}:after_battle_ended`,type:'after_battle_ended',
      battlePhaseResolutionId:`battle-phase:${round}`} as const;
    const rows=()=>m.state.abilityRuntime!.events.filter(e=>e.abilityId===terminal&&e.sourceCardId===id&&
      e.type===(rin?'source_card_removed_from_game':'victory_points_adjusted'));
    // The phase declaration is not a license to settle in an arbitrary query
    // before the actual authoritative battle terminal.
    expect(collectTriggeredAbilities(m.state,terminalEvent).some(a=>a.cardInstanceId===id&&a.abilityId===terminal)).toBe(false);
    expect(rows()).toHaveLength(0);
    const beforeTerminal=m.serializeSession();
    expect(beforeTerminal.deferredRuntimeStateSeal).toBeDefined();
    m=restoreMatchSession(beforeTerminal,auth);
    expect(sourceUsed(m,id,declaration)).toBe(declared);
    expect(declarationUses()).toBe(phaseUsesAtDeclaration);
    expect(m.state.abilityRuntime!.attackPlayFacts).toContainEqual(sourcePlay);
    expect(m.state.abilityRuntime!.attackPlayFacts).toContainEqual(closerPlay);
    realBattle(m);
    expect(sourceUsed(m,id,terminal)).toBe(rin&&declared);
    expect(rows()).toHaveLength(rin&&declared?1:0);
    const settledRows=structuredClone(rows());
    const settledZone=rin&&declared?'removed_from_game':'skill';
    expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe(settledZone);
    const afterTerminal=m.serializeSession();
    expect(afterTerminal.deferredRuntimeStateSeal).toBeDefined();
    m=restoreMatchSession(afterTerminal,auth);
    expect(rows()).toEqual(settledRows);
    processAbilityEvent(m.state,terminalEvent);
    expect(rows()).toEqual(settledRows);

    // Handle only ordinary hand-limit cleanup if it is required; no unrelated
    // decisions are silently passed or replayed. Use the actual Session round
    // advancement rather than manually incrementing roundNumber.
    for(let i=0;i<7&&m.state.abilityRuntime!.pendingDecision?.roundEndHandLimit;i++){
      const d=m.state.abilityRuntime!.pendingDecision!;
      choose(m,d.controllerId,d.candidates.slice(0,d.min));
    }
    expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
    m.runUntilHumanInputOrStop();
    expect(m.state.round.roundNumber).toBe(round+1);
    expect(sourceUsed(m,id,declaration)).toBe(false);
    expect(sourceUsed(m,id,terminal)).toBe(false);
    expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe(settledZone);
    expect(rows()).toEqual(settledRows);
  },
);


it.each(['face-down','discard'] as const)('ordinary Claw penalty cannot start after bounded current-source loss: %s',loss=>{
  const {m,id}=room(false,false);
  activate(m,id,pull);choose(m,'p1',[]);
  expect(sourceUsed(m,id,pull)).toBe(true);
  // Isolate the physical current-source gate after a real play and action.
  // These are bounded negative snapshots, not asserted native flip commands.
  const src=m.state.cards.find(c=>c.instanceId===id)!;
  if(loss==='face-down')m.state.abilityRuntime!.cardState[id]!.faceDown=true;
  else{src.zone='discard';m.state.abilityRuntime!.cardState[id]!.active=false;}
  realBattle(m);
  expect(penaltyRows(m,id)).toEqual([]);
  expect(sourceUsed(m,id,penalty)).toBe(false);
});
