import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { projectCurrentPlayerPowers } from '../../src/core/combat-resolver';
import { cardManaCost } from '../../src/ability/interpreter';
import { describe, expect, it } from 'vitest';
import { createMatchSession, type MatchSession } from '../../src/match-session';
import { loadAuthoringJson } from '../../src/ability/loader';
import { initializeAbilityRuntime, playAbilityCardBatch, calculateCardPower, advanceAbilityPhase, evaluateFormula } from '../../src/ability/interpreter';
import { restoreTrustedAuthoringFixtureSession } from '../trusted-authoring-fixture';

const phaseAbility=(id:string,effects:Record<string,unknown>[])=>({id,kind:'phase_action',printedClause:`printed ${id}`,activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},conditions:[{type:'source_active'}],targets:[],effects,cost:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},limit:{type:'per_round',uses:1,scope:'this_card'},visibility:{},execution:{mode:'automatic'}});
function setup(face:Record<string,unknown>,abilities:ReturnType<typeof phaseAbility>[]=[], zone:unknown='attack_area'){
 const session=createMatchSession({seed:20260907,startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants});const s=session.state;const canonical=s.abilityRuntime!.pack;
 const copy=phaseAbility('copy',[{type:'copy_temporary_attack',target:'attack'}]);
 const raw={schemaVersion:'fd-card-authoring-v1',id:'fixture.copy-capability',name:'copy fixture',class:'Archer',cards:[
  {id:'fixture.copier',name:'copier',cardType:'servant_skill',cardFace:{basePower:0,cost:0,attributes:[]},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities:[{...copy,targets:[{id:'attack',type:'card_instance',scope:{zone,controller:'any',owner:'any'},constraints:[{type:'is_attack'},{type:'played_this_round'},{type:'not_source_card'}],count:{min:1,max:1}}]}]},
  {id:'fixture.original',name:'printed original',cardType:'servant_attack',cardFace:{cost:0,...face},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities}
 ]};
 const loaded=loadAuthoringJson(raw);expect(loaded.report).toEqual([]);
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...canonical,cards:{...canonical.cards,...Object.fromEntries(Object.entries(loaded.cards).map(([id,d])=>[id,{...d,playKind:'attack',destinationZone:'attack_area'}]))}});
 s.round.activePhase='action';s.round.prioritySeat=1;s.players.find(p=>p.id==='p1')!.locationId='shinto';s.players.find(p=>p.id==='p1')!.mana=typeof face.cost==='object'?20:6;
 for(const c of s.cards)if(c.ownerPlayerId==='p1'){if(c.zone==='hand')c.zone='deck';else if(c.zone==='skill')c.zone='removed_from_game';}
 s.cards.push({instanceId:'copy-host',definitionId:'fixture.copier',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}},{instanceId:'original',definitionId:'fixture.original',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 s.abilityRuntime!.cardState['copy-host']={active:true,faceDown:false,playedRound:1};
 expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
 playAbilityCardBatch(session.state,'p1',[{cardInstanceId:'original',faceDown:false}]);
 return session;
}
const activate=(s:MatchSession,id:string,abilityId:string)=>s.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:id,abilityId});
function copyAttack(s:MatchSession){
 expect(activate(s,'copy-host','copy').ok).toBe(true);
 const d=s.getPlayerView('p1').pendingDecision!;expect(d.candidates).toContain('original');
 expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['original']}).ok).toBe(true);
 return s.state.cards.find(c=>c.generatedBy==='copy-host')!.instanceId;
}

describe('COPY-02: printed canonical attacks use the native interpreter (test-only host)',()=>{
 it('copies printed phase abilities with independent usage, excluding original runtime modifiers',()=>{
  let s=setup({basePower:4,attributes:['力量']},[phaseAbility('boost',[{type:'adjust_mana',amount:1}])]);
  expect(activate(s,'original','boost').ok).toBe(true);
  (s.state.cards.find(c=>c.instanceId==='original') as any).powerModifiers=[{kind:'add',value:100}];
  const pack=structuredClone(s.state.abilityRuntime!.pack);const id=copyAttack(s);
  expect(calculateCardPower(s.state,id).value).toBe(4);
  expect(s.getPlayerView('p2').cards.find(c=>c.instanceId===id)?.temporaryAttack?.printedText).toBe('printed boost');
  expect(activate(s,id,'boost').ok).toBe(true);
  const before=s.getState();expect(activate(s,id,'boost').ok).toBe(false);expect(s.getState()).toEqual(before);
  expect(s.state.abilityRuntime!.pack).toEqual(pack);
  s=restoreTrustedAuthoringFixtureSession(s.serializeSession());expect(calculateCardPower(s.state,id).value).toBe(4);
 });
 it('evaluates copied formula power in the new instance context and projects every printed attribute',()=>{
  let s=setup({basePower:{var:'controller.availableMana'},attributes:['力量','魔术','宝具']});
  s.state.cards.find(c=>c.instanceId==='original')!.controllerPlayerId='p2';
  s.state.players.find(p=>p.id==='p2')!.mana=2;
  const id=copyAttack(s);s.state.players.find(p=>p.id==='p1')!.mana=7;
  expect(calculateCardPower(s.state,id).value).toBe(7);
  expect(calculateCardPower(s.state,'original').value).toBe(2);
  expect(s.getPlayerView('p2').cards.find(c=>c.instanceId===id)?.temporaryAttack).toMatchObject({basePower:7,attributes:['力量','魔术','宝具']});
  s=restoreTrustedAuthoringFixtureSession(s.serializeSession());expect(calculateCardPower(s.state,id).value).toBe(7);
 });
 it('copies an actually played card after it has moved into a declared second target zone',()=>{
  const s=setup({basePower:4,attributes:['力量']},[],['attack_area','discard']);
  s.state.cards.find(c=>c.instanceId==='original')!.zone='discard';
  expect(copyAttack(s)).toBeTruthy();
 });
 it('finishes copied close-source effects before dissolution without losing the continuation',()=>{
  const s=setup({basePower:4,attributes:['力量']},[phaseAbility('close-and-reward',[{type:'close_source_card'},{type:'adjust_mana',amount:5}])]);
  const id=copyAttack(s),before=s.state.players.find(p=>p.id==='p1')!.mana;
  expect(activate(s,id,'close-and-reward').ok).toBe(true);
  expect(s.state.players.find(p=>p.id==='p1')!.mana).toBe(before+5);
  expect(s.state.cards.some(c=>c.instanceId===id)).toBe(false);
 });
});

it('keeps printed round-end consumers alive through native cleanup, then dissolves the copy',()=>{
 const end={...phaseAbility('end',[{type:'adjust_mana',amount:2}]),kind:'forced_trigger',activation:{trigger:'round_end',requiresSourceState:'active'}} as any;
 let s=setup({basePower:4,attributes:['力量']},[end]);const id=copyAttack(s),before=s.state.players.find(p=>p.id==='p1')!.mana;
 s.state.round.activePhase='cleanup';expect(s.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 expect(s.state.players.find(p=>p.id==='p1')!.mana).toBe(before+2);
 expect(s.state.cards.some(c=>c.instanceId===id)).toBe(false);
 s=restoreTrustedAuthoringFixtureSession(s.serializeSession());expect(s.state.cards.some(c=>c.instanceId===id)).toBe(false);
});
it('does not simulate a play event when creating a printed copy',()=>{
 const onPlay={...phaseAbility('play',[{type:'adjust_mana',amount:2}]),kind:'forced_trigger',activation:{trigger:'on_card_played',requiresSourceState:'active'}} as any;
 const s=setup({basePower:4,attributes:['力量']},[onPlay]);const before=s.state.players.find(p=>p.id==='p1')!.mana;
 const factCount=s.state.abilityRuntime!.attackPlayFacts!.length;copyAttack(s);
 expect(s.state.players.find(p=>p.id==='p1')!.mana).toBe(before);
 expect(s.state.abilityRuntime!.attackPlayFacts).toHaveLength(factCount);
});
it('retains copies until all printed optional round-end responses are resolved',()=>{
 const end={...phaseAbility('end-choice',[{type:'adjust_mana',amount:1}]),kind:'optional_trigger',activation:{trigger:'round_end',requiresSourceState:'active'},responseWindow:{opens:'round_end',order:'turn_order',passBehavior:'decline_this_window'}} as any;
 const s=setup({basePower:4,attributes:['力量']},[end]);const id=copyAttack(s);
 advanceAbilityPhase(s.state,'round_end');
 expect(s.getPlayerView('p1').responseWindow).toBeDefined();
 for(let i=0;i<3&&s.getPlayerView('p1').responseWindow;i++){
  const window=s.getPlayerView('p1').responseWindow!;expect(s.dispatchPlayerAction('p1',{type:'decline_this_window',windowId:window.id}).ok).toBe(true);
 }
 expect(s.state.cards.some(c=>c.instanceId===id)).toBe(false);
});

it('resumes a copied close-source effect across a private target window and authenticated restore',()=>{
 const ability={...phaseAbility('close-select',[{type:'close_source_card'},{type:'adjust_victory_points',targetRef:'victim',amount:2},{type:'adjust_mana',amount:{op:'count_cards',zone:'skill',owner:'controller',constraints:[{type:'has_card_id',cardId:'fixture.original'}]}}]),targets:[{id:'victim',type:'player',selector:'all_opponents',count:{min:1,max:1}}]} as any;
 let s=setup({basePower:4,attributes:['力量']},[ability]);const id=copyAttack(s);
 expect(activate(s,id,'close-select').ok).toBe(true);
 expect(s.getPlayerView('p1').pendingDecision).toBeDefined();
 expect(s.getPlayerView('p1').cards.some(c=>c.instanceId===id)).toBe(false);
 expect(evaluateFormula({op:'count_cards',zone:'skill',owner:'controller',constraints:[{type:'has_card_id',cardId:'fixture.original'}]},s.state,'p1','original').value).toBe(0);
 s=restoreTrustedAuthoringFixtureSession(s.serializeSession());
 const d=s.getPlayerView('p1').pendingDecision!,before=s.state.players.find(p=>p.id==='p2')!.vp,manaBefore=s.state.players.find(p=>p.id==='p1')!.mana;
 expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).ok).toBe(true);
 expect(s.state.players.find(p=>p.id==='p2')!.vp).toBe(before+2);
 expect(s.state.players.find(p=>p.id==='p1')!.mana).toBe(manaBefore);
 expect(s.state.cards.some(c=>c.instanceId===id)).toBe(false);
 const done=s.getState();expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).ok).toBe(false);expect(s.getState()).toEqual(done);
});

it('restores a copied close-source branch after payment changes its already evaluated condition',()=>{
 const ability={...phaseAbility('branch-close',[{type:'branch',branches:[{if:{type:'gt',left:{var:'controller.availableMana'},right:11},then:[{type:'close_source_card'},{type:'pay_mana',amount:1},{type:'adjust_victory_points',targetRef:'victim',amount:2}]}]}]),targets:[{id:'victim',type:'player',selector:'all_opponents',count:{min:1,max:1}}]} as any;
 let s=setup({basePower:4,attributes:['力量']},[ability]);const id=copyAttack(s);s.state.players.find(p=>p.id==='p1')!.mana=12;
 expect(activate(s,id,'branch-close').ok).toBe(true);expect(s.state.players.find(p=>p.id==='p1')!.mana).toBe(11);
 const snapshot=s.serializeSession(),tampered=structuredClone(snapshot);
 tampered.state.abilityRuntime!.pendingDecision!.context.branchTrace![0]!.selectedIndex=-1;
 expect(()=>restoreTrustedAuthoringFixtureSession(tampered)).toThrow();
 s=restoreTrustedAuthoringFixtureSession(snapshot);
 const d=s.getPlayerView('p1').pendingDecision!,before=s.state.players.find(p=>p.id==='p2')!.vp;
 expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).ok).toBe(true);
 expect(s.state.players.find(p=>p.id==='p2')!.vp).toBe(before+2);expect(s.state.players.find(p=>p.id==='p1')!.mana).toBe(11);
 expect(s.state.cards.some(c=>c.instanceId===id)).toBe(false);
});

it('records a later preselected branch and retains the printed tail after its target window',()=>{
 const ability={...phaseAbility('two-branches',[{type:'branch',branches:[{if:{type:'gt',left:{var:'controller.availableMana'},right:5},then:[{type:'pay_mana',amount:1}]}]},{type:'branch',branches:[{if:{type:'gt',left:{var:'controller.availableMana'},right:4},then:[{type:'adjust_victory_points',targetRef:'victim',amount:2}]}]},{type:'adjust_mana',amount:1}]),targets:[{id:'victim',type:'player',selector:'all_opponents',count:{min:1,max:1}}]} as any;
 let s=setup({basePower:4,attributes:['力量']},[ability]);const id=copyAttack(s);expect(activate(s,id,'two-branches').ok).toBe(true);
 expect(s.state.players.find(p=>p.id==='p1')!.mana).toBe(5);
 s=restoreTrustedAuthoringFixtureSession(s.serializeSession());const d=s.getPlayerView('p1').pendingDecision!,before=s.state.players.find(p=>p.id==='p2')!.vp;
 expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).ok).toBe(true);
 expect(s.state.players.find(p=>p.id==='p2')!.vp).toBe(before+2);expect(s.state.players.find(p=>p.id==='p1')!.mana).toBe(6);
});

it('continues the printed effect sequence when a branch has no matching arm',()=>{
 const a=phaseAbility('false-branch',[{type:'branch',branches:[{if:{type:'gt',left:{var:'controller.availableMana'},right:100},then:[{type:'adjust_mana',amount:2}]}]},{type:'adjust_mana',amount:1}]);
 const s=setup({basePower:4,attributes:['力量']},[a]),id=copyAttack(s),before=s.state.players.find(p=>p.id==='p1')!.mana;
 expect(activate(s,id,'false-branch').ok).toBe(true);expect(s.state.players.find(p=>p.id==='p1')!.mana).toBe(before+1);
});

it('uses the same authenticated branch continuation for the ordinary original card',()=>{
 const a={...phaseAbility('ordinary-branch',[{type:'branch',branches:[{if:{type:'gt',left:{var:'controller.availableMana'},right:11},then:[{type:'close_source_card'},{type:'pay_mana',amount:1},{type:'adjust_victory_points',targetRef:'victim',amount:2}]}]}]),targets:[{id:'victim',type:'player',selector:'all_opponents',count:{min:1,max:1}}]} as any;
 let s=setup({basePower:4,attributes:['力量']},[a]);s.state.players.find(p=>p.id==='p1')!.mana=12;
 expect(activate(s,'original','ordinary-branch').ok).toBe(true);s=restoreTrustedAuthoringFixtureSession(s.serializeSession());
 const d=s.getPlayerView('p1').pendingDecision!,before=s.state.players.find(p=>p.id==='p2')!.vp;
 expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).ok).toBe(true);
 expect(s.state.players.find(p=>p.id==='p2')!.vp).toBe(before+2);expect(s.state.players.find(p=>p.id==='p1')!.mana).toBe(11);
});

it('quotes the maximum printed round-X cost on the copy without charging it', () => {
 const session = setup({ basePower: 4, attributes: ['魔术'], cost: { formula: {
  op: 'add', args: [16, { op: 'multiply', args: [-2, { var: 'round.number' }] }],
 } } });
 const original = session.state.abilityRuntime!.pack.cards['fixture.original']!;
 expect(original.cardFace.cost).toBeDefined();
 const mana = session.state.players[0]!.mana;
 const copy = copyAttack(session);
 expect(cardManaCost(session.state, copy)).toBe(16);
 expect(session.state.players[0]!.mana).toBe(mana);
 expect(session.getPlayerView('p1').cards.find(card => card.instanceId === copy)?.temporaryAttack?.cost).toBe(16);
});

it('applies current situation and event attribute bonuses to the generated attack face', () => {
 const session = setup({ basePower: 4, attributes: ['魔术'] });
 const copy = copyAttack(session);
 const baseline = projectCurrentPlayerPowers(session.state, ['p1']).p1!;
 session.state.currentSituationModifiers = [{ sourceId: 'fixture-situation', targetTag: '魔术', value: 3 }];
 session.state.eventPlacements = [{ locationId: 'shinto', eventCardId: 'fixture-event',
  visibility: { scope: 'public' }, battleModifiers: [{ sourceId: 'fixture-event', targetTag: '魔术', value: 2 }] }];
 expect(session.getPlayerView('p1').cards.find(card => card.instanceId === copy)?.temporaryAttack?.basePower).toBe(4);
 expect(projectCurrentPlayerPowers(session.state, ['p1']).p1).toBe(baseline + 10);
});

it('settles a created attack with its own attribute, then clears it at round end', () => {
 const create = phaseAbility('generate', [{
  type: 'create_temporary_attack', count: 1, basePower: 4, attribute: '魔术', basic: false,
 }]);
 const session = setup({ basePower: 1, attributes: ['力量'] }, [create]);
 const baseline = projectCurrentPlayerPowers(session.state, ['p1']).p1!;
 session.state.currentSituationModifiers = [{ sourceId: 'fixture-situation', targetTag: '魔术', value: 3 }];
 expect(activate(session, 'original', 'generate').ok).toBe(true);
 const card = session.state.cards.find(card => card.generatedBy === 'original')!;
 expect(card).toBeDefined();
 expect(projectCurrentPlayerPowers(session.state, ['p1']).p1).toBe(baseline + 7);
 expect(session.getPlayerView('p1').cards.find(entry => entry.instanceId === card.instanceId)?.temporaryAttack)
  .toMatchObject({ basePower: 4, cost: 0, attributes: ['魔术'], basic: false });
 const restored = restoreTrustedAuthoringFixtureSession(session.serializeSession());
 expect(projectCurrentPlayerPowers(restored.state, ['p1']).p1).toBe(baseline + 7);
 advanceAbilityPhase(restored.state, 'round_end');
 expect(restored.state.cards.some(entry => entry.instanceId === card.instanceId)).toBe(false);
});

it('consumes a printed base-power reference on the original and the copy',()=>{
 const reference={formulaRef:'cardFace.basePower'};
 const s=setup({basePower:4,attributes:['力量']},[phaseAbility('base-ref',[
  {type:'create_modifier',modifier:{type:'power_bonus',operation:'add',target:'this_card',amount:reference}}
 ])]);
 const id=copyAttack(s);
 expect(evaluateFormula(reference,s.state,'p1','original').value).toBe(4);
 expect(evaluateFormula(reference,s.state,'p1',id).value).toBe(4);
 expect(activate(s,id,'base-ref').ok).toBe(true);
 expect(calculateCardPower(s.state,id).value).toBe(8);
 expect(calculateCardPower(s.state,'original').value).toBe(4);
});

it('restores a generated attack after its copied producer closes',()=>{
 let s=setup({basePower:4,attributes:['力量']},[phaseAbility('spawn-and-close',[
  {type:'create_temporary_attack',count:1,basePower:3,attribute:'魔术',basic:false},{type:'close_source_card'}
 ])]);
 const source=copyAttack(s);
 expect(activate(s,source,'spawn-and-close').ok).toBe(true);
 const generated=s.state.cards.find(c=>c.generatedBy===source)!;
 expect(generated).toBeDefined();
 expect(s.state.cards.some(c=>c.instanceId===source)).toBe(false);
 s=restoreTrustedAuthoringFixtureSession(s.serializeSession());
 expect(calculateCardPower(s.state,generated.instanceId).value).toBe(3);
});

it('keeps a settled controller-wide printed attack bonus after the copy closes and restores',()=>{
 let s=setup({basePower:4,attributes:['力量']},[phaseAbility('boost-and-close',[
  {type:'create_modifier',modifier:{type:'power_bonus',operation:'add',amount:2,scope:{subject:'controller'},duration:'this_round'}},
  {type:'close_source_card'}
 ])]);
 const source=copyAttack(s);
 expect(activate(s,source,'boost-and-close').ok).toBe(true);
 expect(s.state.cards.some(c=>c.instanceId===source)).toBe(false);
 expect(calculateCardPower(s.state,'original').value).toBe(6);
 s=restoreTrustedAuthoringFixtureSession(s.serializeSession());
 expect(calculateCardPower(s.state,'original').value).toBe(6);
});

it('restores an applied defeat after the temporary producer is gone',()=>{
 const ability={...phaseAbility('defeat-and-close',[
  {type:'apply_defeat_status',targetRef:'victim'},{type:'close_source_card'}
 ]),targets:[{id:'victim',type:'player',selector:'all_opponents',count:{min:1,max:1}}]};
 let s=setup({basePower:4,attributes:['力量']},[ability]);
 s.state.players.find(p=>p.id==='p2')!.locationId='shinto';
 const source=copyAttack(s);
 expect(activate(s,source,'defeat-and-close').ok).toBe(true);
 const decision=s.getPlayerView('p1').pendingDecision!;
 expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:decision.id,selectedIds:['p2']}).ok).toBe(true);
 expect(s.state.cards.some(c=>c.instanceId===source)).toBe(false);
 s=restoreTrustedAuthoringFixtureSession(s.serializeSession());
 expect(s.state.abilityRuntime!.effectDefeats).toEqual([
  expect.objectContaining({sourceCardId:source,targetPlayerIds:['p2']})
 ]);
});

it('restores a temporary attack produced by the printed creates list',()=>{
 const ability={...phaseAbility('creates-attack',[]),creates:[
  {type:'create_temporary_attack',count:1,basePower:3,attribute:'魔术',basic:false}
 ]};
 let s=setup({basePower:4,attributes:['力量']},[ability]);
 const source=copyAttack(s);
 expect(activate(s,source,'creates-attack').ok).toBe(true);
 const child=s.state.cards.find(c=>c.generatedBy===source)!;
 expect(child).toBeDefined();
 s=restoreTrustedAuthoringFixtureSession(s.serializeSession());
 expect(calculateCardPower(s.state,child.instanceId).value).toBe(3);
});

it('keeps a settled independent battle total after its copied source closes and restores',()=>{
 let s=setup({basePower:4,attributes:['力量']},[phaseAbility('total-and-close',[
  {type:'create_modifier',modifier:{type:'power_bonus',operation:'add',amount:2,
    scope:{subject:'controller'},duration:'this_round',aggregate:'total'}},
  {type:'close_source_card'}
 ])]);
 const before=projectCurrentPlayerPowers(s.state,['p1']).p1!;
 const source=copyAttack(s);
 expect(activate(s,source,'total-and-close').ok).toBe(true);
 expect(s.state.cards.some(c=>c.instanceId===source)).toBe(false);
 expect(projectCurrentPlayerPowers(s.state,['p1']).p1).toBe(before+2);
 s=restoreTrustedAuthoringFixtureSession(s.serializeSession());
 expect(projectCurrentPlayerPowers(s.state,['p1']).p1).toBe(before+2);
});
