import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {compileLoadedPlaytestPack, loadPlaytestContentPack} from '@fd/content';
import {compileExecutableCardPack} from '../../src/ability/executable-card-pack';
import {loadAuthoringJson} from '../../src/ability/loader';
import {advanceAbilityPhase,calculateCardPower,initializeAbilityRuntime,resolveEffect,resolveTargetCandidates} from '../../src/ability/interpreter';
import {createMatchSession} from '../../src/match-session';
import {resolveBattlefield} from '../../src/core/combat-resolver';
import {restoreTrustedAuthoringFixtureSession} from '../trusted-authoring-fixture';
import {executeResolution, isResultBindingProductionBridgeSemantic, normalizeResolutionDataFlowNodes} from '../../src/ability/resolution-dataflow';

const archive=JSON.parse(readFileSync('packages/rules/tests/fixtures/b-billy-61b09b3.json','utf8'));
const sourceDefinition='servant.billy.skill.sc-billy-2';
const billySkill2Archive = {...archive, cards: archive.cards.filter((card: {id: string}) => card.id === sourceDefinition), characters: []};
const abilityId=sourceDefinition+'.activate-luck-and-double-base';
const common={conditions:[],targets:[],cost:[],effects:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}};

function setup(){
  // This fixture replaces the live cards/runtime, but keeps MatchSession's opening replay.
  // Keep the pre-admission participants instead of changing them on roster expansion.
  const session=createMatchSession({ startingMasterIds: referenceSevenMasters,seed:20261118, startingServantIds:[
    'servant.baobhan','servant.molay','servant.robin','servant.ozymandias','servant.arthur','servant.anastasia','servant.boudica',
  ]});
  const state=session.state;
  const input=structuredClone(billySkill2Archive);
  const loaded=loadAuthoringJson(input);
  const canonical=state.abilityRuntime!.pack;
  state.cards=[];state.eventPlacements=[];state.currentSituationModifiers=[];
  for(const p of state.players){p.locationId=p.id==='p1'?'shinto':'miyama_town';p.mana=20;}
  delete state.abilityRuntime;
  initializeAbilityRuntime(state,{...canonical,cards:{...canonical.cards,...loaded.cards}});
  state.round.activePhase='action';state.round.prioritySeat=1;
  if(state.modeState&&typeof state.modeState==='object'){
    delete (state.modeState as Record<string,unknown>).roundOpening;
    delete (state.modeState as Record<string,unknown>).matchReveal;
  }
  state.cards.push({instanceId:'billy',definitionId:sourceDefinition,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
  const played=session.dispatchPlayerAction('p1',{type:'play_card',cardInstanceId:'billy',faceDown:false});
  expect(played.ok,JSON.stringify(played.rejection)).toBe(true);
  expect(state.players.find(p=>p.id==='p1')!.mana).toBe(16);
  return session;
}

function addLuck(session:ReturnType<typeof setup>,id='luck',definitionId='basic.luck',owner='p1',zone='attack_area',faceDown=true,active=false){
  const state=session.state;
  state.cards.push({instanceId:id,definitionId,ownerPlayerId:owner,controllerPlayerId:owner,zone,visibility:{scope:'public'}});
  state.abilityRuntime!.cardState[id]={active,faceDown,playedRound:1};
}

function battle(session:ReturnType<typeof setup>){
  advanceAbilityPhase(session.state,'battle',1);
  session.state.round.prioritySeat=1;
}

function activate(session:ReturnType<typeof setup>,cardId='billy',ability=abilityId){
  return session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:cardId,abilityId:ability});
}

function choose(session:ReturnType<typeof setup>,targetId:string){
  const decision=session.state.abilityRuntime!.pendingDecision;
  if(!decision)return {ok:false as const,rejection:{code:'missing_pending_decision'}};
  return session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:decision.id,selectedIds:[targetId]});
}

function host(session:ReturnType<typeof setup>,ability:any,owner='p1'){
  const id='fixture.host.'+ability.id;
  const loaded=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.host',name:'consumer fixture',cards:[{
    id,name:'consumer fixture',cardType:'servant_skill',cardFace:{cost:0,basePower:0,attributes:[]},
    playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],
    abilities:[{...common,kind:'phase_action',printedClause:'consumer fixture',activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},...ability}],
  }]});
  expect(loaded.report).toEqual([]);
  Object.assign(session.state.abilityRuntime!.pack.cards,loaded.cards);
  session.state.cards.push({instanceId:id,definitionId:id,ownerPlayerId:owner,controllerPlayerId:owner,zone:'field',visibility:{scope:'public'}});
  session.state.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
  return id;
}

function activePowerModifier(session:ReturnType<typeof setup>,value:number){
  const id=host(session,{id:'current-plus-'+value,lifecycle:{duration:'this_round'},ruleModifiers:[{
    operation:'add',rule:'attack.currentPower',value,scope:{subject:'controller'},
  }]});
  const result=activate(session,id,'current-plus-'+value);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}

describe('Billy signed base-power activation contract',()=>{
  it('strictly compiles the exact frozen B skill2 source with the main pack',()=> {
    const input = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {
      workspaceRoot: process.cwd(),
    })).library;
    // Neutral companions satisfy the compiler's three-skill roster shape without exercising unrelated Billy abilities.
    const exactSkill = billySkill2Archive.cards[0];
    const companions = [1, 3].map(index => ({
      ...exactSkill, id: `servant.billy.skill.sc-billy-${index}`, name: `Fixture companion ${index}`, abilities: [],
    }));
    input.rules.archives = input.rules.archives.filter(existing => existing.id !== billySkill2Archive.id);
    input.rules.archives.push({...billySkill2Archive, cards: [exactSkill, ...companions],
      deck: archive.deck});
    const compiled = compileExecutableCardPack(input);
    expect(compiled.cards[sourceDefinition]!.abilities.find(a => a.id === abilityId)).toBeDefined();
  });

  it('accepts the exact bridge by its shape and rejects inverted Luck discriminators', () => {
    const ability = loadAuthoringJson(billySkill2Archive).cards[sourceDefinition]!.abilities.find(a => a.id === abilityId)!;
    const inverted = structuredClone(ability);
    const luck = inverted.targets[0]!.constraints?.[2] as {conditions: Array<{type: string}>};
    for (const entry of luck.conditions) entry.type = 'not_card_id';
    expect(isResultBindingProductionBridgeSemantic(inverted)).toBe(false);
    expect(isResultBindingProductionBridgeSemantic({...ability, id: 'fixture.shared-luck', printedClause: 'test fixture'})).toBe(true);
  });

  it('rejects source base doubling when detached from the actual Luck transaction', () => {
    const input = structuredClone(billySkill2Archive);
    const ability = input.cards[0].abilities.find((entry: {id: string}) => entry.id === abilityId);
    const multiplier = ability.effects[1].branches[0].then[0];
    ability.targets = [];
    ability.effects = [multiplier];
    const session = setup();
    expect(loadAuthoringJson(input).report.some(issue => issue.abilityId === abilityId)).toBe(true);
    expect(() => resolveEffect(session.state, {
      controllerId: 'p1', sourceCardId: 'billy', abilityId, variables: {}, selections: {},
    }, multiplier)).toThrow('Unsupported source card multiplier');
  });

  it.each(['basic.luck','card.luck'])('flips a same-zone controlled hidden %s and doubles only this physical source base',definitionId=>{
    const session=setup();addLuck(session,'luck',definitionId);battle(session);
    const opened=activate(session);expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision?.candidates).toContain('luck');
    expect(choose(session,'luck').ok).toBe(true);
    expect(session.state.cards.find(c=>c.instanceId==='luck')!.zone).toBe('attack_area');
    expect(session.state.abilityRuntime!.cardState.luck).toMatchObject({active:true,faceDown:false});
    expect(session.state.abilityRuntime!.ongoingEffects.filter(o=>o.sourceCardId==='billy').flatMap(o=>o.ruleModifiers).map(m=>m.definition)).toContainEqual(expect.objectContaining({rule:'attack.basePower',operation:'multiply',value:2,scope:{object:'source_card'}}));
    expect(calculateCardPower(session.state,'billy').value).toBe(16);
    expect(calculateCardPower(session.state,'luck').value).toBe(4);
  });

  it('doubles printed base before event and current additions in a real battle query',()=>{
    const session=setup();addLuck(session);session.state.players.find(p=>p.id==='p2')!.locationId='shinto';battle(session);
    session.state.currentSituationModifiers=[{sourceId:'event-base',targetTag:'宝具',value:2,condition:'has_attribute'}];
    const opened=activate(session);expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);expect(choose(session,'luck').ok).toBe(true);
    activePowerModifier(session,3);
    expect(calculateCardPower(session.state,'billy',2).value).toBe(21); // Printed 8×2, then event/situation +2 and current +3.
    const battleResult=resolveBattlefield(session.state,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)!.participantBreakdowns.find(p=>p.playerId==='p1')!.effectivePower;
    expect(battleResult).toBe(28); // Billy contributes 21, activated Luck contributes 7 after the controller-wide current-power bonus.
  });

  it.each([
    ['enemy controller','foreign','basic.luck','p2','attack_area',true,false],
    ['wrong zone','wrong-zone','basic.luck','p1','hand',true,false],
    ['faceup','faceup','basic.luck','p1','attack_area',false,false],
    ['already active','active','basic.luck','p1','attack_area',true,true],
    ['non-Luck basic','other-basic','basic.surveil','p1','attack_area',true,false],
  ])('does not offer an ineligible target (%s)',(_case,id,definitionId,owner,zone,faceDown,active)=>{
    const session=setup();addLuck(session,id,definitionId,owner,zone,faceDown,active);battle(session);
    const before=session.getState();
    const result=activate(session);
    expect(result.ok).toBe(false);
    expect(session.getState()).toEqual(before);
  });

  it('revalidates a target that becomes active after the target window opens',()=>{
    const session=setup();addLuck(session);battle(session);const opened=activate(session);expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
    session.state.abilityRuntime!.cardState.luck!.active=true;
    const before=session.getState();
    expect(choose(session,'luck').ok).toBe(false);
    expect(session.getState()).toEqual(before);
    expect(session.state.abilityRuntime!.ongoingEffects.some(o=>o.sourceCardId==='billy')).toBe(false);
  });

  it('keeps legacy current additions outside the base multiplier and base-power filters',()=>{
    const session=setup();addLuck(session);battle(session);expect(activate(session).ok).toBe(true);expect(choose(session,'luck').ok).toBe(true);
    (session.state.cards.find(c=>c.instanceId==='billy') as any).powerModifiers=[{kind:'add',value:3}];
    const filter=host(session,{id:'base-filter',targets:[{id:'attacks',type:'card_instance',scope:{zone:'attack_area',owner:'controller',controller:'self'},count:{min:0,max:3},constraints:[{type:'base_power_at_most',value:16}]}]});
    const target=session.state.abilityRuntime!.pack.cards[filter]!.abilities.find(a=>a.id==='base-filter')!.targets[0]!;
    expect(resolveTargetCandidates(session.state,'p1',filter,target)).toContain('billy');
    expect(calculateCardPower(session.state,'billy').value).toBe(19);
  });

  it('preserves omitted-rule typed source additions as current card power',()=>{
    const session=setup();
    const result=executeResolution({state:session.state,controllerId:'p1',sourceCardId:'billy',abilityId,
      effects:[{id:'legacy-current-add',type:'create_modifier',modifier:{type:'power_bonus',operation:'add',duration:'this_round',scope:{subject:'source_card'},amount:2}}]});
    Object.assign(session.state,result.nextState);
    expect(calculateCardPower(session.state,'billy').value).toBe(10);
  });

  it('keeps the typed move/activation transaction unchanged when a later typed effect fails',()=>{
    const session=setup();addLuck(session);battle(session);
    const before=session.getState();
    expect(()=>executeResolution({state:session.state,controllerId:'p1',sourceCardId:'billy',abilityId,
      selections:{hidden_luck:['luck']},effects:[
        {id:'activate-luck',type:'move_card',target:'hidden_luck',from:'attack_area',to:'attack_area',activate:true,bind:'activated_luck'},
        {id:'forced-failure',type:'fail_invariant',message:'transaction rollback probe'},
      ]})).toThrow(/transaction rollback probe/);
    expect(session.getState()).toEqual(before);
  });

  it('rejects an owned target whose control changed before the primitive executes',()=>{
    const session=setup();addLuck(session);battle(session);
    session.state.cards.find(c=>c.instanceId==='luck')!.controllerPlayerId='p2';
    const before=session.getState();
    expect(()=>executeResolution({state:session.state,controllerId:'p1',sourceCardId:'billy',abilityId,
      selections:{hidden_luck:['luck']},effects:[
        {id:'activate-luck',type:'move_card',target:'hidden_luck',from:'attack_area',to:'attack_area',activate:true,bind:'activated_luck'},
      ]})).toThrow(/not controlled/);
    expect(session.getState()).toEqual(before);
  });

  it('clears only this physical source multiplier when the source is closed',()=>{
    const session=setup();addLuck(session);battle(session);expect(activate(session).ok).toBe(true);expect(choose(session,'luck').ok).toBe(true);
    const closed=executeResolution({state:session.state,controllerId:'p1',sourceCardId:'billy',abilityId,
      effects:[{id:'close-billy',type:'close_source_card',bind:'closed'}]});
    Object.assign(session.state,closed.nextState);
    expect(session.state.cards.find(c=>c.instanceId==='billy')!.zone).toBe('skill');
    expect(calculateCardPower(session.state,'billy').value).toBe(8);
    expect(session.state.abilityRuntime!.ongoingEffects.some(o=>o.sourceCardId==='billy'&&o.ruleModifiers.some(m=>m.definition.rule==='attack.basePower'))).toBe(false);
  });

  it('does not refresh use on phase reentry or trusted restore and expires at the next round boundary',()=>{
    const session=setup();addLuck(session);battle(session);const opened=activate(session);expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);expect(choose(session,'luck').ok).toBe(true);
    const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());
    advanceAbilityPhase(restored.state,'action',1);advanceAbilityPhase(restored.state,'battle',1);
    const before=restored.getState();expect(activate(restored).ok).toBe(false);expect(restored.getState()).toEqual(before);
    advanceAbilityPhase(restored.state,'round_end',1);
    expect(calculateCardPower(restored.state,'billy').value).toBe(16);
    advanceAbilityPhase(restored.state,'round_start',2);
    expect(calculateCardPower(restored.state,'billy').value).toBe(8);
  });

  it('keeps the overlay on its exact physical source and leaves Query reads pure',()=>{
    const session=setup();addLuck(session);battle(session);const opened=activate(session);expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);expect(choose(session,'luck').ok).toBe(true);
    session.state.cards.push({instanceId:'same-definition-other-instance',definitionId:sourceDefinition,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
    session.state.abilityRuntime!.cardState['same-definition-other-instance']={active:true,faceDown:false,playedRound:1};
    const before=session.getState();
    expect(calculateCardPower(session.state,'same-definition-other-instance').value).toBe(8);
    session.getPlayerView('p1');
    expect(session.getState()).toEqual(before);
  });
});

describe('selected-card source zone compatibility', () => {
  it.each(['add-first-golden-impact', 'add-second-golden-impact'])('preserves the registered structured source for %s', effectId => {
    const archive = JSON.parse(readFileSync('data/authoring/servants/servant.kintoki.json', 'utf8'));
    const card = archive.cards.find((entry: {id: string}) => entry.id === 'servant.kintoki.skill.sc-kintoki-3');
    const ability = card.abilities.find((entry: {id: string}) => entry.id === 'sc-kintoki-3.golden-eater');
    const effect = ability.effects.find((entry: {id: string}) => entry.id === effectId);
    expect(effect).toBeDefined();
    expect(normalizeResolutionDataFlowNodes([effect])).toEqual([expect.objectContaining({
      id: effectId, type: 'move_card', from: 'removed_from_game', to: 'skill',
    })]);
  });
});
