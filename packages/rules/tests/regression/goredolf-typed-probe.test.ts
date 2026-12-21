import { advanceAbilityPhase, calculateCardPower } from '../../src/ability/interpreter';
import { createMatchSession, listPlayableStartingMasterIds, listPlayableStartingServantIds, restoreMatchSession } from '../../src/match-session';
import { loadAuthoringJson } from '../../src/ability/loader';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { executeResolution, normalizeResolutionDataFlowNodes, ownFistDiscardPowerBridgeModifier, validateResolutionDataFlowNodes } from '../../src/ability/resolution-dataflow';

it('fails closed on typed hand-to-discard for the printed second Fist clause', () => {
  const pack = JSON.parse(readFileSync('data/authoring/masters/master.goredolf.json','utf8'));
  const fist = pack.cards.find((c: {id:string}) => c.id === 'master.goredolf.deck.fist');
  expect(fist.printedText).toContain('\u53cc\u62f3\u51fa\u51fb');
  expect(() => validateResolutionDataFlowNodes([{
    type:'move_card', target:'other_fist', from:'hand', to:'discard', bind:'discarded'
  }], 'effects', {other_fist:'hand'})).toThrow(/supported source-card route|invalid_resolution_node/);
});

it('compiles the exact source-backed Fist modifier without permitting arbitrary hand moves', () => {
  const pack = JSON.parse(readFileSync('data/authoring/masters/master.goredolf.json','utf8'));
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
  const pack = JSON.parse(readFileSync('data/authoring/masters/master.goredolf.json','utf8'));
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
  const auth={persistenceSecret:'goredolf-fist-canonical-test',persistenceScope:'goredolf-fist-canonical-test'};
  const masters=['master.goredolf','master.ryuunosuke'];
  const servants=['servant.medea','servant.sasaki'];
  const withPeers=(pool:string[], selected:string[])=>[
    ...selected,...pool.filter(id=>!selected.includes(id) &&
      !['master.alien-god','master.sion','master.kiritsugu'].includes(id)).slice(0,7-selected.length),
  ];
  const session=createMatchSession({...auth,seed:20261221,preserveRosterOrder:true,
    startingMasterIds:withPeers(listPlayableStartingMasterIds(),masters),
    startingServantIds:withPeers(listPlayableStartingServantIds(),servants),
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  const s=session.state;
  expect(s.abilityRuntime!.pendingDecision?.context.abilityId).toBe('goredolf.opening');
  for(let step=0;step<16&&s.abilityRuntime!.pendingDecision;step++){
    const d=s.abilityRuntime!.pendingDecision;
    const opened=session.dispatchPlayerAction(d.controllerId,{
      type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min),
    });
    expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
  }
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();

  // Control just the late-seal timing and strip unrelated battlefield modifiers.
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  s.modeState={...s.modeState,closedLocations:[],currentSituationIsClimax:false};
  const me=s.players.find(p=>p.id==='p1')!, sasaki=s.players.find(p=>p.id==='p2')!;
  expect(me.masterCardId).toBe(masters[0]);
  expect(sasaki.masterCardId).toBe(masters[1]);
  expect(sasaki.servantCardId).toBe(servants[1]);
  me.locationId=sasaki.locationId='shinto';
  const fists=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.goredolf.deck.fist');
  expect(fists).toHaveLength(2);
  const [source,payment]=fists;
  if(!source||!payment) throw new Error('The native opening must produce two physical Fists');
  source.zone='attack_area';
  source.visibility={scope:'public'};
  payment.zone='hand';
  payment.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  s.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const bladeCard=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.sasaki.skill.sc-sasaki-2');
  if(!bladeCard) throw new Error('The native Sasaki seat must have Second Blade');
  const blade=bladeCard.instanceId;
  bladeCard.zone='attack_area';
  bladeCard.visibility={scope:'public'};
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
  const opened=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'goredolf.fist.double'});
  expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending.candidates).toEqual([payment.instanceId]);
  if (seal) s.abilityRuntime!.ongoingEffects.push(...seal);
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),auth);
  for(const viewer of ['p1','p2','spectator']) {
    const windows=restored.getClientProjection(viewer).interactionWindows;
    expect(windows.some(w=>w.id===pending.id)).toBe(viewer==='p1');
    if(viewer!=='p1') expect(JSON.stringify(windows)).not.toContain(payment.instanceId);
  }
  const choice={type:'choose_target',decisionId:pending.id,selectedIds:[payment.instanceId]} as const;
  const paid=restored.dispatchPlayerAction('p1',{...choice,selectedIds:[...choice.selectedIds]});
  if (sealed) {
    expect(paid.ok).toBe(false);
    expect(restored.state.cards.find(c=>c.instanceId===payment.instanceId)?.zone).toBe('hand');
    expect(calculateCardPower(restored.state,source.instanceId).value).toBe(2);
    return;
  }
  expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(restored.state.cards.find(c=>c.instanceId===payment.instanceId)?.zone).toBe('discard');
  expect(calculateCardPower(restored.state,source.instanceId).value).toBe(4);
  expect(restored.dispatchPlayerAction('p1',{...choice,selectedIds:[...choice.selectedIds]}).ok).toBe(false);
  expect(calculateCardPower(restored.state,source.instanceId).value).toBe(4);
});