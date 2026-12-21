import { advanceAbilityPhase, calculateCardPower, initializeAbilityRuntime } from '../../src/ability/interpreter';
import { restoreTrustedAuthoringFixtureSession } from '../trusted-authoring-fixture';
import { createMatchSession } from '../../src/match-session';
import { loadAuthoringJson } from '../../src/ability/loader';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { executeResolution, normalizeResolutionDataFlowNodes, ownFistDiscardPowerBridgeModifier, validateResolutionDataFlowNodes } from '../../src/ability/resolution-dataflow';

it('fails closed on typed hand-to-discard for the printed second Fist clause', () => {
  const pack = JSON.parse(readFileSync('data/authoring-candidates/master.goredolf.json','utf8'));
  const fist = pack.cards.find((c: {id:string}) => c.id === 'master.goredolf.deck.fist');
  expect(fist.printedText).toContain('\u53cc\u62f3\u51fa\u51fb');
  expect(() => validateResolutionDataFlowNodes([{
    type:'move_card', target:'other_fist', from:'hand', to:'discard', bind:'discarded'
  }], 'effects', {other_fist:'hand'})).toThrow(/supported source-card route|invalid_resolution_node/);
});

it('compiles the exact source-backed Fist modifier without permitting arbitrary hand moves', () => {
  const pack = JSON.parse(readFileSync('data/authoring-candidates/master.goredolf.json','utf8'));
  const fist = pack.cards[2];
  const ability = fist.abilities.find((a: {id:string}) => a.id === 'goredolf.fist.double');
  expect(ownFistDiscardPowerBridgeModifier(ability)).toMatchObject({amount:2,operation:'multiply'});
  expect(() => validateResolutionDataFlowNodes(ability.effects, 'effects', {other_fist:'hand'})).not.toThrow();
  const compiled = loadAuthoringJson({...pack,cards:[{...fist,abilities:[ability]}]});
  expect(compiled.report).toEqual([]);
  const normalized=compiled.cards[fist.id]!.abilities[0]!; expect(ownFistDiscardPowerBridgeModifier(normalized),JSON.stringify(normalized)).toBeDefined();
  ability.targets[0].constraints.pop();
  expect(ownFistDiscardPowerBridgeModifier(ability)).toBeUndefined();
});
it('rechecks the Fist payment at typed commit without touching wrong or already discarded cards', () => {
  const pack = JSON.parse(readFileSync('data/authoring-candidates/master.goredolf.json','utf8'));
  const fist = pack.cards[2];
  const ability = fist.abilities.find((a: {id:string}) => a.id === 'goredolf.fist.double');
  const effects = normalizeResolutionDataFlowNodes(ability.effects, 'effects', {other_fist:'hand'});
  const state = createMatchSession({seed:20261221}).state;
  const [source, payment, wrong] = state.cards.filter(c => c.ownerPlayerId === 'p1').slice(0,3);
  if (!source || !payment || !wrong) throw new Error('test requires three physical instances');
  state.round.activePhase='battle';
  source.definitionId = payment.definitionId = fist.id;
  source.zone='attack_area';
  payment.zone=wrong.zone='hand';
  state.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false};
  const run = (target: string[]) => executeResolution({
    state,controllerId:'p1',sourceCardId:source.instanceId,abilityId:ability.id,effects,
    selections:{other_fist:target}
  });
  expect(() => run([wrong.instanceId])).toThrow(/another owned Fist/);
  expect(() => run([source.instanceId])).toThrow(/another owned Fist/);
  expect(() => run([])).toThrow(/another owned Fist/);
  state.abilityRuntime!.cardState[source.instanceId]!.active=false;
  expect(() => run([payment.instanceId])).toThrow(/another owned Fist/);
  state.abilityRuntime!.cardState[source.instanceId]!.active=true;
  const output=run([payment.instanceId]);
  expect(output.results[0]).toMatchObject({effectType:'move_card',payload:{movedCount:1}});
  expect(output.results).toContainEqual(expect.objectContaining({effectType:'create_modifier',status:'applied'}));
  payment.zone='discard';
  expect(() => run([payment.instanceId])).toThrow(/another owned Fist/);
});
it.each([false,true])('resumes the real phase pending Fist choice with later Second Blade seal=%s', (sealed) => {
  const pack = JSON.parse(readFileSync('data/authoring-candidates/master.goredolf.json','utf8'));
  const fist = pack.cards[2];
  const ability = fist.abilities.find((a: {id:string}) => a.id === 'goredolf.fist.double');
  const session = createMatchSession({seed:20261221,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  const s = session.state;
  const augmented = {...s.abilityRuntime!.pack, cards:{...s.abilityRuntime!.pack.cards,
    ...loadAuthoringJson({...pack,cards:[{...fist,abilities:[ability]}]}).cards}};
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,augmented);
  const me=s.players.find(p=>p.id==='p1')!;
  me.locationId='shinto';
  for (const [id,zone] of [['fist-source','attack_area'],['fist-payment','hand']] as const) {
    s.cards.push({instanceId:id,definitionId:fist.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,
      visibility:zone==='hand'?{scope:'owner_only',ownerPlayerId:'p1'}:{scope:'public'}});
  }
  s.abilityRuntime!.cardState['fist-source']={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const sasaki=s.players.find(p=>p.id==='p2')!;
  sasaki.locationId='shinto';
  sasaki.servantCardId='servant.sasaki';
  const blade='p2-servant.sasaki.skill.sc-sasaki-2';
  s.cards.push({instanceId:blade,definitionId:'servant.sasaki.skill.sc-sasaki-2',ownerPlayerId:'p2',controllerPlayerId:'p2',
    zone:'attack_area',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState[blade]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  let seal: typeof s.abilityRuntime.ongoingEffects | undefined;
  if (sealed) {
    s.round.activePhase='action';
    s.round.prioritySeat=sasaki.seat;
    const used=session.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:blade,
      abilityId:'sc-sasaki-2.same-battlefield-silence'});
    expect(used.ok,JSON.stringify(used.rejection)).toBe(true);
    seal=s.abilityRuntime!.ongoingEffects.filter(o=>o.sourceCardId===blade);
    expect(seal).toHaveLength(1);
    s.abilityRuntime!.ongoingEffects=s.abilityRuntime!.ongoingEffects.filter(o=>o.sourceCardId!==blade);
  }
  advanceAbilityPhase(s,'battle',me.seat);
  s.round.prioritySeat=me.seat;
  const opened=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'fist-source',abilityId:ability.id});
  expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending.candidates).toEqual(['fist-payment']);
  if (seal) s.abilityRuntime!.ongoingEffects.push(...seal);
  const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());
  const choice={type:'choose_target',decisionId:pending.id,selectedIds:['fist-payment']} as const;
  const paid=restored.dispatchPlayerAction('p1',{...choice,selectedIds:[...choice.selectedIds]});
  if (sealed) {
    expect(paid.ok).toBe(false);
    expect(restored.state.cards.find(c=>c.instanceId==='fist-payment')?.zone).toBe('hand');
    expect(calculateCardPower(restored.state,'fist-source').value).toBe(2);
    return;
  }
  expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(restored.state.cards.find(c=>c.instanceId==='fist-payment')?.zone).toBe('discard');
  expect(calculateCardPower(restored.state,'fist-source').value).toBe(4);
  expect(restored.dispatchPlayerAction('p1',{...choice,selectedIds:[...choice.selectedIds]}).ok).toBe(false);
  expect(calculateCardPower(restored.state,'fist-source').value).toBe(4);
});