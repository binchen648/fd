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
  const s=createMatchSession({...config,aiPolicy:{decide(i){inputs.push(i);return stock.decide(i);}}});
  expect(s.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  const first=inputs.find(i=>i.view.phase==='advance'&&i.playerId==='p1')!;
  expect(first).toBeDefined();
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
