import { expect, it } from 'vitest';
import { HeuristicPolicy, type AiDecisionInput } from '../../src/ai';
import { decisionContext } from '../../src/ai/context';
import { attributes, projectedAttackPower } from '../../src/ai/evaluators/deploy';
import { createMatchSession, type MatchSession, type ProjectedVisualEvent } from '../../src/match-session';

const config = {
  seed:73, preserveRosterOrder:true, humanPlayerIds:[] as string[], autoSkipAiHostDirectives:true,
  startingMasterIds:['master.kayneth','master.waver','master.irisviel','master.kiritsugu','master.olga-marie','master.maiya','master.gatou'],
  startingServantIds:['servant.artoriac','servant.drake','servant.artoria-alt','servant.achilles','servant.tomoe','servant.kintoki','servant.ereshkigal'],
};

it('reads production card colors and builds observed public memory in a native seven-seat round',()=>{
  const stock=new HeuristicPolicy();
  const inputs:AiDecisionInput[]=[];
  const choices=new Map<AiDecisionInput,ReturnType<HeuristicPolicy['decide']>['command']>();
  const s=createMatchSession({...config,aiPolicy:{decide(i){
    inputs.push(i);
    const decision=stock.decide(i);
    choices.set(i,decision.command);
    return decision;
  }}});
  expect(s.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  const first=inputs.find(i=>i.view.phase==='advance'&&i.playerId==='p1')!;
  expect(first).toBeDefined();
  const deployments=inputs.filter(i=>i.view.legalActions.some(a=>a.type==='deploy_player'));
  expect(deployments).toHaveLength(7);
  expect(first.view.players.find(p=>p.id===first.playerId)?.servantPackage).toBeUndefined();
  expect(first.ownServant).toMatchObject({id:'servant.artoriac',class:'Caster'});
  expect(decisionContext(first).weights.manaConservation).toBe(1.7);
  expect(decisionContext({...first,config:{...first.config,archetype:'aggressive'}}).weights.manaConservation).toBe(0.5);
  for (const i of deployments) {
    expect(i.ownMaster?.id).toBe(i.view.players.find(p=>p.id===i.playerId)?.masterCardId);
    expect(JSON.stringify(i.matchView)).not.toContain('"ownMaster"');
    expect(i.ownServant?.id).toBe(config.startingServantIds[i.seat-1]);
    expect(JSON.stringify(i.matchView)).not.toContain('"ownServant"');
  }
  expect(deployments.every(i=>i.humanOpponentIds?.length===0)).toBe(true);
  for (const i of deployments) {
    const turn=inputs.find(a=>a.playerId===i.playerId && a.view.phase==='action' && a.laterActionPlayerIds);
    expect(i.laterActionPlayerIds).toBeDefined();
    expect(i.laterActionPlayerIds).toEqual(turn?.laterActionPlayerIds);
  }
  for (const i of deployments.slice(0,3)) {
    expect(choices.get(i)).toMatchObject({locationId:'magic_workshop'});
    const turns=inputs.filter(a=>a.view.phase==='action' && a.playerId===i.playerId);
    expect(turns.some(t=>choices.get(t)?.type==='skip_normal_move')).toBe(true);
    const attacks=turns.map(t=>choices.get(t)).filter(c=>c?.type==='stage_attack_card');
    expect(attacks.length).toBeGreaterThan(0);
    for (const c of attacks) expect(c).toMatchObject({faceDown:true});
  }
  expect(choices.get(deployments[6]!)).toMatchObject({locationId:'shinto'});
  const known=first.view.cards.filter(c=>c.zone==='hand'&&c.controllerPlayerId==='p1');
  expect(known.map(c=>c.definitionId)).toEqual(['card.cardq1','card.carda3','card.carda3']);
  const ctx=decisionContext(first);
  const q=known[0]!;
  const a=known[1]!;
  expect(attributes(q,ctx)).toEqual(['\u8fc5\u6377']);
  expect(attributes(a,ctx)).toEqual(['\u9b54\u672f']);
  expect(first.ownCardFacts?.[q.instanceId]).toMatchObject({basic:true,printedBasePower:2});
  expect(first.ownCardFacts?.[a.instanceId]).toMatchObject({basic:true,printedBasePower:4});
  expect(projectedAttackPower(ctx,q,'shinto')).toBe(4);
  expect(projectedAttackPower(ctx,q,'miyama_town')).toBe(2);
  expect(projectedAttackPower(ctx,a,'shinto')).toBe(4);
  expect(inputs.some(i=>Object.entries(i.memory.knownThreats).some(([id,count])=>id!==i.playerId&&count>0))).toBe(true);

  for(const input of inputs) for(const instanceId of Object.keys(input.ownCardFacts??{})){
    const owner=input.view.cards.find(c=>c.instanceId===instanceId);
    expect(owner&&(owner.controllerPlayerId??owner.ownerPlayerId)).toBe(input.playerId);
    expect(['hand','skill']).toContain(owner?.zone);
  }
  const view=s.getClientProjection('p1');
  expect(view).not.toHaveProperty('ownCardFacts');
  expect(view).not.toHaveProperty('memory');
  expect(view.recentVisualEvents?.some(e=>e.kind==='card_played')).toBe(true);
  expect(view.recentVisualEvents?.every(e=>!('visibility'in e))).toBe(true);
},45000);

it('honors transforms while counting public plays only, not private feedback or other event kinds',()=>{
  const stock=new HeuristicPolicy();
  let captured:AiDecisionInput|undefined;
  const s=createMatchSession({...config,aiPolicy:{decide(i){captured=i;return stock.decide(i);}}});
  // Reach real first-round deployment before adding synthetic visibility stress cases.
  for(let n=0;n<80&&s.state.round.activePhase!=='advance';n++){
    const step=s.stepAiOnce();
    expect(step.acted,JSON.stringify(step)).toBe(true);
  }
  expect(s.state.round.activePhase).toBe('advance');
  const seat=s.state.players.find(p=>p.seat===s.state.round.prioritySeat)!;
  const card=s.state.cards.find(c=>c.controllerPlayerId===seat.id&&c.zone==='hand')!;
  const state=s.state.abilityRuntime!;
  state.cardState[card.instanceId]={...(state.cardState[card.instanceId]??{}),attributeOverrides:['\u529b\u91cf']};
  const harness=s as unknown as {emitVisualEvent(e:Omit<ProjectedVisualEvent,'eventId'|'seq'>):void};
  harness.emitVisualEvent({kind:'card_played',actorPlayerId:'rival-public',visibility:'public'});
  harness.emitVisualEvent({kind:'card_played',actorPlayerId:'rival-private',visibility:'owner_only',cardInstanceId:'secret-card'});
  harness.emitVisualEvent({kind:'ability_activated',actorPlayerId:'rival-ability',visibility:'public'});
  expect(s.stepAiOnce().acted).toBe(true);
  expect(captured?.playerId).toBe(seat.id);
  expect(captured?.memory.knownThreats['rival-public']).toBe(1);
  expect(captured?.memory.knownThreats['rival-private']).toBeUndefined();
  expect(captured?.memory.knownThreats['rival-ability']).toBeUndefined();
  expect(JSON.stringify(captured)).not.toContain('secret-card');
  const projected=captured?.view.cards.find(c=>c.instanceId===card.instanceId)!;
  expect(attributes(projected,decisionContext(captured!))).toEqual(['\u529b\u91cf']);
});

it('projects just the actual human opponents to a bot',()=>{
  const stock=new HeuristicPolicy();
  const inputs:AiDecisionInput[]=[];
  const s=createMatchSession({...config,humanPlayerIds:['p6','p7'],aiPolicy:{decide(i){inputs.push(i);return stock.decide(i);}}});
  for(let step=0;step<20 && !inputs.length;step++) if(!s.stepAiOnce().acted) break;
  expect(inputs[0]?.humanOpponentIds).toEqual(['p6','p7']);
  expect(s.getClientProjection('p1')).not.toHaveProperty('humanOpponentIds');
});

it('derives explainable tactical signals from each production servant without counting penalties',async()=>{
  const {buildTacticalProfile}=await import('../../src/ai/tactical-profile');
  const {rules,servants}= (await import('../../../../data/generated/fd-playtest-v1.content-library.json')).default;
  const profiles=new Map(servants.map(({id})=>{
    const profile=buildTacticalProfile(rules.characters[id],rules.cards);
    expect(profile.id).toBe(id);
    expect(profile.class).toBeTruthy();
    expect(new Set(profile.tags).size).toBe(profile.tags.length);
    return [id,profile] as const;
  }));
  expect(profiles.size).toBe(servants.length);
  expect(profiles.get('servant.artoriac')?.sources.scoring).toContain('sc-artoriac-5.gain-mana-or-vp');
  expect(profiles.get('servant.atalanta')?.sources.scoring).toEqual(['servant.atalanta.skill.sc-atalanta-3.gain-vp']);
  expect(profiles.get('servant.medea')?.tags).toEqual(expect.arrayContaining(['scoring','mana','defeat']));
  expect(profiles.get('servant.hassan')?.tags).toContain('ambush');
  expect(profiles.get('servant.musashi')?.tags).toContain('copy');
  const emiya=profiles.get('servant.emiya')!;
  expect(emiya.sources.handConversion).toEqual(['sc-emiya-1.ubw-build-hand']);
  expect(emiya.sources.extraAttack).toEqual(['sc-emiya-1.ubw-residual']);
  expect(emiya.sources.scoring).toContain('sc-emiya-2.caladbolg-win-vp.settle');
  expect(emiya.sources.draw??[]).not.toContain('sc-emiya-1.ubw-build-hand');
  // Unknown effect shape is not promoted merely by matching the source ID.
  const cardId='servant.emiya.skill.sc-emiya-1';
  const altered=structuredClone(rules.cards[cardId]);
  altered.abilities.find(a=>a.id==='sc-emiya-1.ubw-build-hand')!.effects[0]!.target='different';
  const invalid=buildTacticalProfile(rules.characters['servant.emiya'],{...rules.cards,[cardId]:altered});
  expect(invalid.sources.handConversion??[]).not.toContain('sc-emiya-1.ubw-build-hand');
});

it('profiles production masters without attributing generic seals or independent draws to ordinary draw',async()=>{
  const {buildTacticalProfile}=await import('../../src/ai/tactical-profile');
  const {rules,masters}= (await import('../../../../data/generated/fd-playtest-v1.content-library.json')).default;
  const all=new Map(masters.map(({id})=>[id,buildTacticalProfile(rules.characters[id],rules.cards)] as const));
  expect([...all.keys()].sort()).toEqual(masters.map(m=>m.id).sort());
  expect(all.get('master.leonardo')?.sources.power).toEqual(['leonardo.born-king.one','leonardo.born-king.two']);
  expect([...all.values()].filter(x=>!x.tags.length).map(x=>x.id)).toEqual([]);
  expect(all.get('master.u-olga-marie')?.tags).toEqual(['specialDeck']);
  expect(all.get('master.goredolf')?.tags).toContain('deckSetup');
  expect(all.get('master.kayneth')?.tags).toEqual(expect.arrayContaining(['waiver','forcedDeploy','independentDraw']));
  expect(all.get('master.kayneth')?.tags).not.toContain('draw');
  expect(all.get('master.waver')?.sources.draw).toEqual(['waver.strategic-deployment']);
  expect(all.get('master.iliya')?.tags).toContain('attackDiscount');
  expect(all.get('master.irisviel')?.tags).toContain('handConversion');
  expect(all.get('master.jinako')?.tags).toEqual(['power','handConversion']);
  expect(all.get('master.jinako')?.sources.power).toEqual(['jinako.opening-special-power']);
  expect(all.get('master.jinako')?.sources.handConversion).toEqual(['jinako.basic-conversion']);
  expect(all.get('master.jinako')?.tags).not.toContain('mana');
  expect(all.get('master.jinako')?.tags).not.toContain('draw');
  expect(all.get('master.artoira')?.tags).toEqual(['deckSetup','power']);
  expect(all.get('master.artoira')?.sources).toEqual({deckSetup:['artoira.revised.opening-luck'],power:['artoira.revised.basic-power','artoira.revised.climax-power']});
  expect(all.get('master.gatou')?.tags).toContain('protection');
  expect(all.get('master.rin')?.tags).not.toContain('mana');
  expect(all.get('master.sieg')?.tags).toContain('extraAttack');
  expect(all.get('master.kirei')?.tags).toEqual(['mobility','power']);
  expect(all.get('master.kirei')?.sources).toEqual({mobility:['kirei.supervisor-recon'],power:['kirei.executor-power']});
});

it('describes only exact native Kirei role mechanics without treating private intel or generic seals as tactics',async()=>{
  const {buildTacticalProfile}=await import('../../src/ai/tactical-profile');
  const {rules}=(await import('../../../../data/generated/fd-playtest-v1.content-library.json')).default;
  const supervisor='master.kirei.skill.supervisor', executor='master.kirei.skill.executor';
  const character=rules.characters['master.kirei'];
  const real=buildTacticalProfile(character,rules.cards);
  expect(real.tags).toEqual(['mobility','power']);
  expect(real.sources).toEqual({mobility:['kirei.supervisor-recon'],power:['kirei.executor-power']});
  const altered=(change:(cards:Record<string,import('../../src/ability/types').ExecutableCardDefinition>)=>void)=>{
    const cards={...rules.cards,[supervisor]:structuredClone(rules.cards[supervisor]),[executor]:structuredClone(rules.cards[executor])} as Record<string,import('../../src/ability/types').ExecutableCardDefinition>;
    change(cards);return buildTacticalProfile(character,cards);
  };
  expect(altered(cards=>{cards[supervisor]!.ownerId='master.waver';}).sources).toEqual({power:['kirei.executor-power']});
  expect(altered(cards=>{cards[supervisor]!.abilities.find(a=>a.id==='kirei.supervisor-recon')!.cost[0]!.amount=1;}).sources).toEqual({power:['kirei.executor-power']});
  expect(altered(cards=>{(cards[executor]!.abilities[0]!.effects[0]!.modifier as Record<string,unknown>).operation='set';}).sources).toEqual({mobility:['kirei.supervisor-recon']});
  expect(altered(cards=>{(cards[executor]!.abilities[0]!.effects[0]!.modifier as Record<string,unknown>).amount=3;}).sources).toEqual({mobility:['kirei.supervisor-recon']});
  expect(buildTacticalProfile({...character,id:'master.waver'},rules.cards).tags).toEqual([]);
});

it('describes Julius native forced action deployment without falsely treating mandatory Aging fallback as ordinary draw',async()=>{
 const {buildTacticalProfile}=await import('../../src/ai/tactical-profile');
 const {rules}=(await import('../../../../data/generated/fd-playtest-v1.content-library.json')).default;
 const id='master.julius',source=id+'.skill.s1',character=rules.characters[id];
 expect(buildTacticalProfile(character,rules.cards).sources).toEqual({forcedDeploy:['julius.stealth']});
 const altered={...rules.cards,[source]:structuredClone(rules.cards[source])} as Record<string,import('../../src/ability/types').ExecutableCardDefinition>;
 altered[source]!.ownerId='master.waver';expect(buildTacticalProfile(character,altered).tags).toEqual([]);
});
it('profiles Ashwatthama actual positive power, situation control and terrain-funded attack without promoting lookalikes',async()=>{
 const {buildTacticalProfile}=await import('../../src/ai/tactical-profile');
 const {rules}=(await import('../../../../data/generated/fd-playtest-v1.content-library.json')).default;
 const character=rules.characters['servant.ashwatthama'],s3='servant.ashwatthama.skill.sc-ashwatthama-3';
 const profile=buildTacticalProfile(character,rules.cards);
 expect(profile.sources.power).toEqual(expect.arrayContaining(['sc-ashwatthama-1.anger-incarnate','sc-ashwatthama-3.dust-to-dust']));
 expect(profile.sources.control).toEqual(expect.arrayContaining(['sc-ashwatthama-1.anger-incarnate','sc-ashwatthama-2.time-turn','sc-ashwatthama-3.dust-to-dust']));
 expect(profile.sources.attackDiscount).toEqual([s3]);
 expect(profile.sources.scoring??[]).not.toContain('sc-ashwatthama-1.krishna-curse');
 const changed=structuredClone(rules.cards[s3]);changed.abilities.find(a=>a.id==='sc-ashwatthama-3.dust-to-dust')!.effects[0]!.target='lookalike';
 const invalid=buildTacticalProfile(character,{...rules.cards,[s3]:changed});
 expect(invalid.sources.power??[]).not.toContain('sc-ashwatthama-3.dust-to-dust');
 expect(invalid.sources.attackDiscount??[]).not.toContain(s3);
});
