import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { hasSakuraCorruptedChalice } from '../../src/ability/sakura-master';
import { HeuristicPolicy } from '../../src/ai/heuristic-policy';

const seats = ['p1','p2','p3','p4','p5','p6','p7'];
const auth = { persistenceSecret: 'sakura-play-budget-test', persistenceScope: 'sakura-play-budget-test' };
const cases = [
  { servant: 'vlad', card: 2, partner: 'card.cardb1', ability: 'sc-vlad-2.kazikli-bey' },
  { servant: 'kagetora', card: 2, partner: 'card.cardb4', ability: undefined },
  { servant: 'okita', card: 1, partner: 'card.cardb4', ability: 'sc-okita-1.sincerity-flag' },
  { servant: 'drake', card: 1, partner: 'card.cardb1', ability: 'sc-drake-1.mount-summon' },
  { servant: 'hijikata', card: 2, partner: 'card.cardb1', ability: 'sc-hijikata-2.fierce-march' },
] as const;

function fixture(row: typeof cases[number], chalice = true, generateBerserkers = false) {
  const room = createMatchSession({ ...auth, seed: 72, preserveRosterOrder: true, humanPlayerIds: seats,
    startingMasterIds: ['master.sakura','master.kayneth','master.bazett','master.kiritsugu','master.shinji','master.gatou','master.irisviel'],
    startingServantIds: ['servant.'+row.servant,'servant.sasaki','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe'] });
  for (let i=0;i<40;i++) {
    const { pendingDecision:d, responseWindows:[w] } = room.state.abilityRuntime!;
    if (!d && !w) break;
    const result = d ? room.dispatchPlayerCommand(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)})
      : room.dispatchPlayerCommand(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  const s=room.state;
  if (generateBerserkers) {
    // Real Harmony violation in R8 keeps S2 and creates two 3/7 tokens.
    s.round.activePhase='action';s.round.roundNumber=8;s.round.prioritySeat=1;
    s.players[0]!.mana=12;s.players[0]!.locationId='miyama_town';
    s.eventPlacements=[];s.currentSituationModifiers=[];
    s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{},
      actionTurns:{version:1,round:8,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
    const pair=['card.cardb1','card.cardq1'].map(id=>s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===id&&['hand','deck'].includes(c.zone))!);
    for(const c of pair) { c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'}; }
    for(const c of pair) {
      const result=room.dispatchPlayerCommand('p1',{type:'stage_attack_card',cardInstanceId:c.instanceId});
      expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    }
    expect(room.dispatchPlayerCommand('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
    const law=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.hijikata.skill.sc-hijikata-3')!;
    if(law.zone==='skill') expect(room.passPriority('p1').ok).toBe(true);
    expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.definitionId==='card.x-berserker')).toHaveLength(2);
  }
  s.round.activePhase='cleanup';s.round.roundNumber=8;
  for (const p of s.players) p.vp=p.id==='p1'?1:5;
  advanceAbilityPhase(s,'round_end',8);
  expect(hasSakuraCorruptedChalice(s,'p1')).toBe(true);
  if (!chalice) s.abilityRuntime!.cardState['p1-master.sakura.skill.s4']!.active=false;
  s.players[0]!.mana=chalice?0:12;
  s.players[0]!.locationId='miyama_town';
  for(const p of s.players.slice(1)) p.locationId=p.id==='p2'?'miyama_town':'shinto';
  s.round.activePhase='action';s.round.roundNumber=9;s.round.prioritySeat=1;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{},
    actionTurns:{version:1,round:9,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'},p2:{movement:'skipped',regularPlay:'complete'}}}};
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.'+row.servant+'.skill.sc-'+row.servant+'-'+row.card)!;
  for(const card of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&
      (!generateBerserkers || c.definitionId!=='card.x-berserker'))) card.zone='deck';
  const partner=s.cards.find(c=>c.ownerPlayerId==='p1'&&(generateBerserkers?c.definitionId==='card.cardb2':c.definitionId===row.partner)&&c.zone==='deck')!;
  const targets=s.cards.filter(c=>c.ownerPlayerId==='p1'&&
    (generateBerserkers?c.definitionId==='card.x-berserker'&&c.zone==='hand':c.definitionId==='basic.surveil'&&c.zone==='deck'));
  if (row.servant==='hijikata' && !generateBerserkers) {
    const additional=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardb4'&&c.zone==='deck')!;
    expect(additional).toBeDefined();
    targets.push(additional);
  }
  expect(targets.length).toBeGreaterThan(0);
  for(const c of [partner,...targets]) { c.zone='hand'; c.visibility={scope:'owner_only',ownerPlayerId:'p1'}; }
  // Make the free optional plays valuable to the AI, rather than insisting
  // that an already certain winner waste all of its hand.
  if (row.servant==='drake') {
    const threat=s.cards.filter(c=>c.ownerPlayerId==='p2'&&['hand','deck'].includes(c.zone)&&
      Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>=3).slice(0,2);
    for(const c of threat) {
      c.zone='attack_area';c.visibility={scope:'public'};
      s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:9};
    }
  }
  for(const c of [source,partner]) {
    const result=room.dispatchPlayerCommand('p1',{type:'stage_attack_card',cardInstanceId:c.instanceId});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  expect(room.dispatchPlayerCommand('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
  if(row.ability) {
    const result=room.dispatchPlayerCommand('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:row.ability});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  return {room,targets};
}

it.each(cases.slice(0,3))('Sakura with $servant: mandatory additional play at zero actual mana advances AI and player window', row=>{
  const {room,targets}=fixture(row);
  const pending=room.getPlayerView('p1').pendingDecision!;
  expect(pending.min).toBe(1);
  expect(pending.candidates).toContain(targets[0]!.instanceId);
  expect(room.getPlayerView('p2').pendingDecision).toBeUndefined();
  expect(pending.playBudget).toMatchObject({mana:0,costs:{[targets[0]!.instanceId]:0}});
  expect(room.state.abilityRuntime!.pack.cards['basic.surveil']!.cardFace.cost).toBe(1);
  const restored=restoreMatchSession(room.serializeSession(),auth);
  expect(restored.getPlayerView('p1').pendingDecision!.playBudget).toEqual(pending.playBudget);
  Object.assign(restored,{humanPlayerIds:seats.slice(1),aiPolicy:new HeuristicPolicy()});
  expect(restored.stepAiOnce()).toMatchObject({acted:true,playerId:'p1',actionType:'choose_target'});
  expect(restored.getPlayerView('p1').pendingDecision?.id).not.toBe(pending.id);
  expect(restored.state.cards.find(c=>c.instanceId===targets[0]!.instanceId)?.zone).toBe('attack_area');
  expect(restored.state.abilityRuntime!.cardState[targets[0]!.instanceId]?.paidManaOnPlay).toBe(0);
  expect(restored.state.players[0]!.mana).toBe(0);
});

it('Sakura with Drake: private optional play quotes zero, including the pre-play public card cost, and AI can select a useful paid-print card',()=>{
  const {room,targets}=fixture(cases[3]);
  const pending=room.getPlayerView('p1').pendingDecision!;
  expect(pending.min).toBe(0);
  expect(pending.playBudget?.mana).toBe(0);
  for(const target of targets) {
    expect(pending.candidates).toContain(target.instanceId);
    expect(pending.playBudget?.costs[target.instanceId]).toBe(0);
    expect(room.getPlayerView('p1').cards.find(c=>c.instanceId===target.instanceId)?.currentManaCost).toBe(0);
  }
  expect(room.getPlayerView('p2').pendingDecision).toBeUndefined();
  Object.assign(room,{humanPlayerIds:seats.slice(1),aiPolicy:new HeuristicPolicy()});
  expect(room.stepAiOnce()).toMatchObject({acted:true,playerId:'p1',actionType:'choose_target'});
  expect(targets.some(target=>room.state.cards.find(c=>c.instanceId===target.instanceId)?.zone==='attack_area')).toBe(true);
  expect(room.state.players[0]!.mana).toBe(0);
});

it('ordinary Sakura before Chalice pays the quoted fixed cost; printed face unchanged',()=>{
  const {room,targets}=fixture(cases[0],false);
  const pending=room.getPlayerView('p1').pendingDecision!;
  const target=targets[0]!.instanceId;
  expect(pending.playBudget?.costs[target]).toBe(1);
  const before=room.state.players[0]!.mana;
  expect(room.dispatchPlayerCommand('p1',{type:'choose_target',decisionId:pending.id,selectedIds:[target]}).ok).toBe(true);
  expect(room.state.players[0]!.mana).toBe(before-1);
  expect(room.state.abilityRuntime!.cardState[target]?.paidManaOnPlay).toBe(1);
});

it('inactive Chalice retains the existing private optional payment-selection path',()=>{
  const {room,targets}=fixture(cases[3],false);
  const view=room.getPlayerView('p1');
  expect(view.pendingDecision!.candidates).toContain(targets[0]!.instanceId);
  // Other controllers may use server-authorized split payments, so an own-mana
  // only projection must not become a new restriction on this interaction.
  expect(view.pendingDecision!.playBudget).toBeUndefined();
  expect(view.cards.find(c=>c.instanceId===targets[0]!.instanceId)?.currentManaCost).toBe(1);
});

it('Sakura with Hijikata: two affordable attacks remain mandatory when the actual aggregate payment is zero',()=>{
  const {room,targets}=fixture(cases[4]);
  const pending=room.getPlayerView('p1').pendingDecision!;
  expect(pending.min).toBe(2);
  for(const target of targets) expect(pending.playBudget?.costs[target.instanceId]).toBe(0);
  const ids=targets.slice(0,2).map(c=>c.instanceId);
  expect(ids).toHaveLength(2);
  expect(room.dispatchPlayerCommand('p1',{type:'choose_target',decisionId:pending.id,selectedIds:ids}).ok).toBe(true);
  for(const id of ids) {
    expect(room.state.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
    expect(room.state.abilityRuntime!.cardState[id]?.paidManaOnPlay).toBe(0);
  }
  expect(room.state.players[0]!.mana).toBe(0);
});

it('Sakura with Hijikata: real Harmony-generated Berserkers pass the discount prefilter at zero mana',()=>{
  const {room,targets}=fixture(cases[4],true,true);
  expect(targets).toHaveLength(2);
  const d=room.getPlayerView('p1').pendingDecision!;
  expect(d.min).toBe(2);
  for(const token of targets) {
    expect(d.candidates).toContain(token.instanceId);
    expect(d.playBudget?.costs[token.instanceId]).toBe(0);
  }
  expect(room.dispatchPlayerCommand('p1',{type:'choose_target',decisionId:d.id,selectedIds:targets.map(c=>c.instanceId)}).ok).toBe(true);
  for(const token of targets) expect(room.state.abilityRuntime!.cardState[token.instanceId]?.paidManaOnPlay).toBe(0);
});
