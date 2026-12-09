import { describe, expect, it } from 'vitest';
import { initializeAbilityRuntime, resolveEffect } from '../packages/rules/src/ability/interpreter';
import { loadAuthoringJson } from '../packages/rules/src/ability/loader';
import type { EffectContext, RuleNode } from '../packages/rules/src/ability/types';
import { createSkillUseProtection, readSkillUseProtectionDecision, advanceSkillUseProtection } from '../packages/rules/src/ability/skill-use-protection';
import { createMatchSession } from '../packages/rules/src/match-session';

const definitionId = 'fixture.skill-use-protection-source';
const abilityId = 'test-consumers';
const sourceCardId = 'fixture-issued-skill';
const controllerId = 'p1';
const protectorId = 'p2';
const third = 'p3';
const use = { id: 'use-11', round: 3, controllerId, sourceCardId, abilityId };
const reveal = { type: 'reveal_hands', targetRef: 'recipients', bind: 'revealed' };
function create() {
  const m = createMatchSession({seed: 20261207, humanPlayerIds: ['p1','p2','p3','p4','p5','p6','p7']});
  const s = m.state;
  const pack = s.abilityRuntime!.pack;
  const fixtures = loadAuthoringJson({ schemaVersion:'fd-card-authoring-v1', id:'fixture.skill-use-protection', name:'fixture',
    cards: [{ id:definitionId, name:'fixture', cardType:'servant_skill', cardFace:{cost:0, basePower:0, attributes:[]},
      playTiming:{phase:'action',window:'controller_play_card_window'}, abilities:[{ id:abilityId, kind:'phase_action',
        activation:{phase:'action',opens:'controller_action_window'}, targets:[{id:'recipients',type:'player',scope:{subject:'all_opponents'},count:{min:1,max:6}}],
        effects:[reveal], execution:{mode:'automatic',allowedOperations:[]} }] }] });
  expect(fixtures.report).toEqual([]);
  s.round.roundNumber = 3;
  s.cards.push({instanceId:sourceCardId, definitionId, ownerPlayerId:controllerId, controllerPlayerId:controllerId,
    zone:'attack_area',visibility:{scope:'public'}});
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...fixtures.cards}});
  for(const p of s.players) {p.vp=5; p.mana=6; p.commandSpells=3;}
  const prompt = createSkillUseProtection(use,[{protectorId,sourceCardId:'ring'}],new Set());
  const offer = readSkillUseProtectionDecision(prompt,3,6)!;
  const asked = advanceSkillUseProtection(prompt,3,6,{type:'ask',actorId:protectorId,decisionId:offer.id})!.pending;
  const payment = readSkillUseProtectionDecision(asked,3,6)!;
  const protection = advanceSkillUseProtection(asked,3,6,{type:'refuse',actorId:controllerId,decisionId:payment.id})!.pending;
  const ctx: EffectContext = {controllerId,sourceCardId,abilityId,selections:{recipients:[protectorId,third]},
    variables:{},skillUse:use,skillUseProtection:protection};
  return {m,s,ctx, p:(id:string)=>s.players.find(p=>p.id===id)!};
}
const targetEffect = (type:string,amount:number):RuleNode => ({type,targetRef:'recipients',amount});

describe('actual immediate effect consumers with a settled protection context',()=>{
  it('leaves the chosen recipients untouched in selection but removes only the protector from results',()=>{
    const {s,ctx,p}=create();
    resolveEffect(s,ctx,{...targetEffect('adjust_victory_points',-2),bind:'actual'});
    expect([p(controllerId).vp,p(protectorId).vp,p(third).vp]).toEqual([5,5,3]);
    expect(ctx.bindings?.actual?.affectedPlayerIds).toEqual([third]);
    expect(ctx.selections.recipients).toEqual([protectorId,third]);
  });
  it('does not transfer the protector’s VP to the skill user',()=>{
    const {s,ctx,p}=create();
    resolveEffect(s,ctx,{type:'steal_vp',target:'recipients',amount:2,bind:'actual'});
    expect([p(controllerId).vp,p(protectorId).vp,p(third).vp]).toEqual([7,5,3]);
    expect(ctx.bindings?.actual?.affectedPlayerIds).toEqual([third]);
  });
  it('does not extend to an otherwise identical later use, even by the same opponent',()=>{
    const {s,ctx,p}=create();
    resolveEffect(s,{...ctx,skillUse:{...use,id:'another-use'}},targetEffect('adjust_mana',-2));
    expect([p(controllerId).mana,p(protectorId).mana,p(third).mana]).toEqual([6,4,4]);
  });
  it('keeps a wholly protected mana loss from falling back to the skill user',()=>{
    const {s,ctx,p}=create();
    resolveEffect(s,{...ctx,selections:{recipients:[protectorId]}},targetEffect('adjust_mana',-2));
    expect([p(controllerId).mana,p(protectorId).mana,p(third).mana]).toEqual([6,6,6]);
  });
  it('preserves protection over a continued effect without granting opponents a broad exemption',()=>{
    const {s,ctx,p}=create();
    const continued = structuredClone(ctx);
    resolveEffect(s,continued,targetEffect('adjust_command_seals',-1));
    expect([p(controllerId).commandSpells,p(protectorId).commandSpells,p(third).commandSpells]).toEqual([3,3,2]);
    resolveEffect(s,{...ctx,skillUse:{...use,sourceCardId:'another-source'}},targetEffect('adjust_command_seals',-1));
    expect([p(protectorId).commandSpells,p(third).commandSpells]).toEqual([2,1]);
  });
  it('does not reveal a protected hand or leak it into the native result binding',()=>{
    const {s,ctx}=create();
    const face = Object.keys(s.abilityRuntime!.pack.cards).find(id=>id.startsWith('basic.'))!;
    for(const id of [protectorId,third]) s.cards.push({instanceId:'test-hand-'+id,definitionId:face,ownerPlayerId:id,controllerPlayerId:id,
      zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:id}});
    resolveEffect(s,ctx,reveal);
    expect(ctx.bindings?.revealed?.affectedPlayerIds).toEqual([third]);
    expect(ctx.bindings?.revealed?.revealedCards?.map(c=>c.cardId)).not.toContain('test-hand-'+protectorId);
    expect(s.abilityRuntime!.cardExposureLedger?.find(c=>c.instanceId==='test-hand-'+third)).toMatchObject({ scope:'private_viewers',viewerIds:[controllerId] });
    expect(s.abilityRuntime!.cardExposureLedger?.find(c=>c.instanceId==='test-hand-'+protectorId)).toBeUndefined();
  });
  it('does not draw for the protected recipient of the same skill',()=>{
    const {s,ctx}=create();
    const face = Object.keys(s.abilityRuntime!.pack.cards).find(id=>id.startsWith('basic.'))!;
    for(const id of [protectorId,third]) s.cards.unshift({instanceId:'test-deck-'+id,definitionId:face,ownerPlayerId:id,controllerPlayerId:id,
      zone:'deck',visibility:{scope:'owner_only',ownerPlayerId:id}});
    resolveEffect(s,ctx,{type:'draw_cards',targetRef:'recipients',count:1});
    expect(s.cards.find(c=>c.instanceId==='test-deck-'+protectorId)?.zone).toBe('deck');
    expect(s.cards.find(c=>c.instanceId==='test-deck-'+third)?.zone).toBe('hand');
  });
});

it('does not expose a protected same-zone target and binds an actual legal flip only once',()=>{
 const {s,ctx}=create();
 const face=Object.keys(s.abilityRuntime!.pack.cards).find(id=>id.startsWith('basic.'))!;
 const ids=[protectorId,third].map(ownerPlayerId=>{
  const instanceId='b4-dark-'+ownerPlayerId;
  s.cards.push({instanceId,definitionId:face,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone:'attack_area',visibility:{scope:'owner_only',ownerPlayerId}});
  s.abilityRuntime!.cardState[instanceId]={faceDown:true,active:false,playedRound:3};
  return instanceId;
 });
 ctx.selections.attacks=ids;
 const flip={type:'move_card',target:'attacks',to:{zone:'attack_area'},face:'face_up',bind:'changed',resultVar:'moved'};
 resolveEffect(s,ctx,flip);
 expect(s.abilityRuntime!.cardState[ids[0]!]!.faceDown).toBe(true);
 expect(s.abilityRuntime!.cardState[ids[1]!]!.faceDown).toBe(false);
 expect(s.cards.find(c=>c.instanceId===ids[0])!.visibility.scope).toBe('owner_only');
 expect(ctx.bindings?.changed).toMatchObject({affectedCardIds:[ids[1]],affectedCount:1});
 expect(ctx.variables.moved).toBe(0);
 resolveEffect(s,ctx,flip);
 expect(ctx.bindings?.changed?.affectedCardIds).toBeUndefined();
 expect(ctx.bindings?.changed?.affectedCount).toBe(0);
});
