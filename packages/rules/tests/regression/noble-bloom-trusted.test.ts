import { describe, expect, it } from 'vitest';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { WITCH_RANK_EVENT, WITCH_RANK_POWER } from '../../src/ability/event-witch-rank';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { humans, referenceSevenMasters, type Session } from '../acceptance/seven-roster-test-helpers';

const persistence = { persistenceSecret: 'noble-bloom-trusted', persistenceScope: 'noble-bloom-trusted' };

type BloomCase = {
  key: string;
  master?: string;
  servant: string;
  np: string;
  cost: number;
  ability: string;
  reward: number;
  support?: boolean;
  classDefinition?: string;
};

const cases: BloomCase[] = [
  { key: 'altera', servant: 'servant.altera', np: 'servant.altera.skill.sc-altera-1', cost: 10, ability: 'sc-altera-3.noble-bloom', reward: 2, classDefinition: 'servant.altera.skill.sc-altera-3' },
  { key: 'arthur', servant: 'servant.arthur', np: 'servant.arthur.skill.sc-arthur-1', cost: 4, ability: 'sc-arthur-3.noble-bloom', reward: 2, classDefinition: 'servant.arthur.skill.sc-arthur-3' },
  { key: 'artoria-alt', servant: 'servant.artoria-alt', np: 'servant.artoria-alt.skill.sc-artoria-alt-1', cost: 2, ability: 'sc-artoria-alt-3.noble-bloom', reward: 1, classDefinition: 'servant.artoria-alt.skill.sc-artoria-alt-3' },
  { key: 'bedivere', servant: 'servant.bedivere', np: 'servant.bedivere.skill.sc-bedivere-3', cost: 7, ability: 'sc-bedivere-1.noble-bloom', reward: 2, classDefinition: 'servant.bedivere.skill.sc-bedivere-1' },
  { key: 'gawain', servant: 'servant.gawain', np: 'servant.gawain.skill.sc-gawain-2', cost: 9, ability: 'sc-gawain-3.noble-bloom', reward: 2, classDefinition: 'servant.gawain.skill.sc-gawain-3' },
  { key: 'mordred', servant: 'servant.mordred', np: 'servant.mordred.skill.sc-mordred-2', cost: 1, ability: 'sc-mordred-3.noble-bloom', reward: 1, classDefinition: 'servant.mordred.skill.sc-mordred-3' },
  { key: 'saber', servant: 'servant.saber', np: 'servant.saber.skill.sc-saber-np', cost: 8, ability: 'sc-saber-1.noble-bloom', reward: 2, classDefinition: 'servant.saber.skill.sc-saber-1' },
  { key: 'saitou', servant: 'servant.saitou', np: 'servant.saitou.skill.sc-saitou-2', cost: 3, ability: 'sc-saitou-1.noble-bloom', reward: 1, classDefinition: 'servant.saitou.skill.sc-saitou-1' },
  { key: 'sion-support', master: 'master.sion', servant: 'servant.shakespeare', np: 'servant.shakespeare.skill.sc-shakespeare-3', cost: 6, ability: 'sion.new-chaldea.magic-resistance-saber.noble-bloom', reward: 2, support: true },
];

function finishOpening(table: Session) {
  for (let i = 0; i < 40; i++) {
    const state = table.state, r = state.abilityRuntime!, d = r.pendingDecision, w = r.responseWindows[0];
    if (!d && !w) return;
    const cmd = d ? { type: 'choose_target' as const, decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) }
      : { type: 'decline_this_window' as const, windowId: w!.id };
    const result = table.dispatchPlayerAction(d?.controllerId ?? w!.controllerId, cmd);
    expect(result.ok, JSON.stringify({ cmd, rejection: result.rejection })).toBe(true);
  }
}

function setup(c: BloomCase, options: { opponent?: { servant: string; np: string }; remote?: { np: string }; phantom?: boolean } = {}) {
  const masters = c.master ? [c.master, ...referenceSevenMasters.slice(1)] : referenceSevenMasters;
  const opponentServant = options.opponent?.servant ?? (c.key === 'sion-support' ? 'servant.medusa' : 'servant.iskandar');
  const otherServants = ['servant.artoria-alt', 'servant.medusa', 'servant.iskandar', 'servant.kintoki', 'servant.tomoe', 'servant.achilles', 'servant.ereshkigal', 'servant.drake']
    .filter(id => id !== c.servant && id !== opponentServant);
  const table: Session = createMatchSession({
    ...persistence,
    seed: 7331,
    humanPlayerIds: humans,
    startingMasterIds: masters,
    ...(options.phantom || c.support ? {preserveRosterOrder:true} : {}),
    startingServantIds: [c.servant, opponentServant, ...otherServants].slice(0, 7),
  });
  finishOpening(table);
  const state = table.state;
  const actor = state.players.find(p => p.servantCardId === c.servant)!;
  const rival = state.players.find(p => p.servantCardId === opponentServant)!;
  const outside = state.players.find(p => p.servantCardId === 'servant.medusa' && p.id !== rival.id && p.id !== actor.id)
    ?? state.players.find(p => p.id !== actor.id && p.id !== rival.id)!;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  if (state.modeState) state.modeState.cardPlayForbids = [];
  for (const p of state.players) {
    p.mana = 50;
    p.locationId = p.id === actor.id || p.id === rival.id ? 'miyama_town' : p.id === outside.id ? 'shinto' : 'magic_workshop';
  }
  const send = (who: string, cmd: Record<string, unknown>) => {
    const result = table.dispatchPlayerAction(who, cmd as never);
    expect(result.ok, JSON.stringify({ cmd, rejection: result.rejection })).toBe(true);
  };
  let classSource: string;
  if (c.support) {
    const sionCore = state.cards.find(card => card.ownerPlayerId === actor.id && card.definitionId === 'master.sion.skill.s1')!;
    state.round.activePhase = 'preparation';
    state.round.prioritySeat = actor.seat;
    send(actor.id, { type: 'activate_ability', cardInstanceId: sionCore.instanceId, abilityId: 'sion.s1.train-library' });
    send(actor.id, { type: 'activate_ability', cardInstanceId: sionCore.instanceId, abilityId: 'sion.s1.release-cafeteria' });
    send(actor.id, { type: 'activate_ability', cardInstanceId: sionCore.instanceId, abilityId: 'sion.s1.release-gym' });
    advanceAbilityPhase(state, 'action', 1);
    state.round.prioritySeat = actor.seat;
    const unlockSource = state.cards.find(card => card.ownerPlayerId === actor.id && card.zone === 'skill'
      && state.abilityRuntime!.pack.cards[card.definitionId]?.abilities.some(a => a.effects.some(e => e.type === 'unlock_controller_master_ascension')))!;
    const unlockAbility = state.abilityRuntime!.pack.cards[unlockSource.definitionId]!.abilities.find(a => a.effects.some(e => e.type === 'unlock_controller_master_ascension'))!;
    send(actor.id, { type: 'activate_ability', cardInstanceId: unlockSource.instanceId, abilityId: unlockAbility.id });
    const support = state.cards.find(card => card.ownerPlayerId === actor.id && card.definitionId === 'master.sion.skill.new-chaldea.magic-resistance-saber' && card.zone === 'skill')!;
    expect(support).toBeDefined();
    classSource = support.instanceId;
  } else {
    classSource = state.cards.find(card => card.ownerPlayerId === actor.id && card.definitionId === c.classDefinition)!.instanceId;
  }
  const stage = (who: string, definition: string) => {
    const src = state.cards.find(card => card.ownerPlayerId === who && card.definitionId === definition)!;
    expect(src, definition).toBeDefined();
    state.round.prioritySeat = state.players.find(p => p.id === who)!.seat;
    send(who, { type: 'skip_normal_move' });
    if (c.support && who === actor.id) {
      const handCards = table.getPlayerView(who).legalActions.filter(a =>
        a.type === 'stage_attack_card' && a.cardInstanceId !== src.instanceId
        && a.faceDown && state.cards.some(card => card.instanceId === a.cardInstanceId && card.zone === 'hand'));
      expect(handCards.length).toBeGreaterThanOrEqual(2);
      send(who, { type: 'stage_attack_card', cardInstanceId: handCards[0]!.cardInstanceId, faceDown: true });
      send(who, { type: 'stage_attack_card', cardInstanceId: handCards[1]!.cardInstanceId, faceDown: false });
      send(who, { type: 'stage_attack_card', cardInstanceId: src.instanceId, faceDown: false });
      send(who, { type: 'confirm_staged_attack' });
      return;
    }
    send(who, { type: 'stage_attack_card', cardInstanceId: src.instanceId, faceDown: false });
    const legal = table.getPlayerView(who).legalActions.filter(a => a.type === 'stage_attack_card');
    const supplement = legal.find(a => a.faceDown && a.cardInstanceId !== src.instanceId && state.cards.some(c => c.instanceId === a.cardInstanceId && c.zone === 'hand'))
      ?? legal.find(a => a.faceDown && a.cardInstanceId !== src.instanceId)
      ?? legal.find(a => a.cardInstanceId !== src.instanceId && !a.faceDown);
    expect(supplement, JSON.stringify(legal)).toBeDefined();
    send(who, { type: 'stage_attack_card', cardInstanceId: supplement!.cardInstanceId, faceDown: !!supplement!.faceDown });
    send(who, { type: 'confirm_staged_attack' });
  };
  if(options.phantom) {
    advanceAbilityPhase(state,'advance',1);
    state.round.prioritySeat=state.players.find(p=>p.id===actor.id)!.seat;
    const source=state.cards.find(card=>card.ownerPlayerId===actor.id&&card.definitionId==='master.alice.skill.s1')!;
    send(actor.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'alice.s1.deploy'});
    const d=state.abilityRuntime!.pendingDecision!;
    expect(d.candidates).toContain('shinto');
    send(actor.id,{type:'choose_target',decisionId:d.id,selectedIds:['shinto']});
  }
  if (!c.support) advanceAbilityPhase(state, 'action', 1);
  stage(actor.id, c.np);
  if (options.opponent) stage(rival.id, options.opponent.np);
  if (options.remote) stage(outside.id, options.remote.np);
  return { table, state, actorId: actor.id, rivalId: rival.id, outsideId: outside.id, classSource, send };
}

function nobleBloomAward(state: Session['state'], classSource: string): number {
  return state.abilityRuntime!.events
    .filter(e => e.sourceCardId === classSource && (e.type === 'victory_points_adjusted' || e.resource === 'victory_points'))
    .reduce((sum, e) => sum + Number(e.delta ?? 0), 0);
}

function activateAndResolve(c: BloomCase, options: Parameters<typeof setup>[1] = {}) {
  const ctx = setup(c, options);
  advanceAbilityPhase(ctx.state, 'battle', 1);
  ctx.state.round.prioritySeat = ctx.state.players.find(p => p.id === ctx.actorId)!.seat;
  const before = ctx.state.players.find(p => p.id === ctx.actorId)!.vp;
  const action = ctx.table.getPlayerView(ctx.actorId).legalActions.find(a =>
    a.type === 'activate_ability' && a.cardInstanceId === ctx.classSource && a.abilityId === c.ability);
  const expected=options.opponent ? 0 : c.reward;
  if(expected) {
    expect(action, JSON.stringify(ctx.table.getPlayerView(ctx.actorId).legalActions)).toBeDefined();
    ctx.send(ctx.actorId, action as never);
    expect(ctx.table.state.players.find(p=>p.id===ctx.actorId)!.vp).toBe(before+expected);
  } else {
    expect(action).toBeUndefined();
    const rejection=ctx.table.dispatchPlayerAction(ctx.actorId,{type:'activate_ability',cardInstanceId:ctx.classSource,abilityId:c.ability});
    expect(rejection.ok).toBe(false);
    expect(ctx.table.state.players.find(p=>p.id===ctx.actorId)!.vp).toBe(before);
  }
  expect(nobleBloomAward(ctx.table.state, ctx.classSource)).toBe(expected);
  expect(ctx.table.getPlayerView(ctx.actorId).legalActions.some(a =>
    a.type === 'activate_ability' && a.cardInstanceId === ctx.classSource && a.abilityId === c.ability)).toBe(false);
  const restored = restoreMatchSession(ctx.table.serializeSession(), persistence);
  expect(nobleBloomAward(restored.state,ctx.classSource)).toBe(expected);
  expect(restored.dispatchPlayerAction(ctx.actorId,{type:'activate_ability',cardInstanceId:ctx.classSource,abilityId:c.ability}).ok).toBe(false);
  (restored as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  return { ...ctx, restored, before };
}

describe('Noble Bloom immediate combat activation and trusted battle result', () => {
  it.each(cases)('$key awards immediately in combat and never again after the trusted battle result', (c) => {
    const { state, actorId, restored, classSource } = activateAndResolve(c);
    if (c.support) {
      expect(state.abilityRuntime!.noblePhantasmCostsThisRound[actorId]).toEqual([expect.objectContaining({ cost: c.cost })]);
    }
    expect(nobleBloomAward(restored.state, classSource)).toBe(c.reward);
    expect(restored.state.abilityRuntime!.responseWindows.filter(w => w.choices.some(choice =>
      choice.cardInstanceId === classSource && choice.abilityId.startsWith(c.ability)))).toEqual([]);
  });

  it('does not award without a combat declaration', () => {
    const c = cases[1]!;
    const { table, state, classSource } = setup(c);
    advanceAbilityPhase(state, 'battle', 1);
    (table as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(nobleBloomAward(state, classSource)).toBe(0);
  });

  it('does not score when an opponent played a higher-cost Noble Phantasm in the same battle', () => {
    const c = cases[1]!; // Arthur cost 4
    const { restored, classSource } = activateAndResolve(c, { opponent: { servant: 'servant.iskandar', np: 'servant.iskandar.skill.sc-iskandar-np' } });
    expect(nobleBloomAward(restored.state, classSource)).toBe(0);
  });

  it('does not score for Sion 对魔力 when an opponent has a higher-cost Noble Phantasm', () => {
    const c = cases[8]!; // Sion support, own Shakespeare NP cost 6 vs opponent Medusa NP cost 9
    const { state, actorId, rivalId, restored, classSource } = activateAndResolve(c, { opponent: { servant: 'servant.medusa', np: 'servant.medusa.skill.sc-medusa-np' } });
    expect(state.abilityRuntime!.noblePhantasmCostsThisRound[actorId]).toEqual([expect.objectContaining({ cost: 6 })]);
    expect(state.abilityRuntime!.noblePhantasmCostsThisRound[rivalId]).toEqual([expect.objectContaining({ cost: 9 })]);
    expect(nobleBloomAward(restored.state, classSource)).toBe(0);
  });

  it('ignores a remote high-cost Noble Phantasm outside the trusted battle participants', () => {
    const c = cases[1]!; // Arthur cost 4; remote Medusa cost 9 is at shinto
    const { restored, classSource } = activateAndResolve(c, { remote: { np: 'servant.medusa.skill.sc-medusa-np' } });
    expect(nobleBloomAward(restored.state, classSource)).toBe(2);
  });

  it('clears the round-scoped noble phantasm ledger at the next round and never scores from a stale ledger alone', () => {
    const c = cases[1]!;
    const { state, actorId } = setup(c);
    state.abilityRuntime!.noblePhantasmCostsThisRound[actorId] = [{ cardId: 'stale-np', cost: 9 }];
    advanceAbilityPhase(state, 'preparation', 2);
    expect(state.abilityRuntime!.noblePhantasmCostsThisRound).toEqual({});
  });
});

// Official events read current VP during combat and freeze only the final result.
it.each([WITCH_RANK_EVENT,'event.moon_holy_grail.goddess_transformation'])('recalculates %s after a real Noble Bloom award',eventId=>{
  const c=cases[6]!; const ctx=setup(c);
  const {table,actorId,rivalId,classSource}=ctx;
  const state=table.state;
  for(const p of state.players){
    p.vp=p.id===actorId?1:p.id===rivalId?2:10;
    // Keep mana below the cap to observe the one-time opening grant.
    p.mana=4;
  }
  state.eventDeck.unshift(eventId);
  const pack=state.abilityRuntime!.pack;
  const entry=listEventRuleCandidates(state,pack,['event_deck']).find(e=>e.eventCardId===eventId)!;
  expect(entry).toBeDefined();
  moveEventRuleCandidates(state,pack,[entry.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'});
  const manaBefore=state.players.find(p=>p.id===actorId)!.mana;
  advanceAbilityPhase(state,'battle',1);
  state.round.prioritySeat=state.players.find(p=>p.id===actorId)!.seat;
  const witch=eventId===WITCH_RANK_EVENT;
  const modifiers=(t:Session)=>t.getPlayerView(actorId).battlePowerBreakdownsByPlayer![actorId]!.modifiers;
  const power=(t:Session)=>modifiers(t).filter(m=>witch?m.label===WITCH_RANK_POWER:m.source==='event'&&m.label.startsWith(eventId+'.')).reduce((sum,m)=>sum+m.value,0);
  const terrain=(t:Session)=>modifiers(t).filter(m=>m.label.endsWith('.base_terrain_bonus')).reduce((sum,m)=>sum+m.value,0);
  expect(power(table)).toBe(witch?3:9);
  if(witch) expect(terrain(table)).toBe(3);
  const manaAfterStart=table.state.players.find(p=>p.id===actorId)!.mana;
  if(witch)expect(manaAfterStart).toBe(manaBefore+3);
  ctx.send(actorId,{type:'activate_ability',cardInstanceId:classSource,abilityId:c.ability});
  expect(nobleBloomAward(table.state,classSource)).toBe(2);
  expect(power(table)).toBe(witch?2:7);
  if(witch)expect(terrain(table)).toBe(2);
  expect(table.state.players.find(p=>p.id===actorId)!.mana).toBe(manaAfterStart);
  const restored=restoreMatchSession(table.serializeSession(),persistence);
  expect(power(restored)).toBe(witch?2:7);
  expect(restored.state.players.find(p=>p.id===actorId)!.mana).toBe(manaAfterStart);
  const final=resolveBattlefield(restored.state,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1)!;
  expect(final.participantBreakdowns.find(p=>p.playerId===actorId)!.modifiers.filter(m=>witch?m.label===WITCH_RANK_POWER:m.label.startsWith(eventId+'.')).reduce((sum,m)=>sum+m.value,0)).toBe(witch?2:7);
});

it.each([false,true])('Alice resolves one qualifying battlefield, including a phantom-only result (%s)',phantomOnly=>{
  const c={...cases[1]!,master:'master.alice'};
  const ctx=setup(c,{phantom:true,...(phantomOnly?{opponent:{servant:'servant.iskandar',np:'servant.iskandar.skill.sc-iskandar-np'}}:{})});
  const {table,actorId,classSource}=ctx;
  advanceAbilityPhase(table.state,'battle',1);
  table.state.round.prioritySeat=table.state.players.find(p=>p.id===actorId)!.seat;
  const command={type:'activate_ability' as const,cardInstanceId:classSource,abilityId:c.ability};
  expect(table.getPlayerView(actorId).legalActions).toContainEqual(expect.objectContaining(command));
  ctx.send(actorId,command);
  if(phantomOnly) {
    expect(table.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(nobleBloomAward(table.state,classSource)).toBe(2);
  } else {
    const d=table.state.abilityRuntime!.pendingDecision!;
    expect(d.target.id).toBe('alice_ability_battlefield');
    expect(d.candidates).toEqual(['miyama_town','shinto']);
    expect(nobleBloomAward(table.state,classSource)).toBe(0);
    const restored=restoreMatchSession(table.serializeSession(),persistence);
    const choose={type:'choose_target' as const,decisionId:d.id,selectedIds:['shinto']};
    expect(restored.dispatchPlayerAction(actorId,choose).ok).toBe(true);
    expect(nobleBloomAward(restored.state,classSource)).toBe(2);
    expect(restored.dispatchPlayerAction(actorId,command).ok).toBe(false);
    expect(nobleBloomAward(restored.state,classSource)).toBe(2);
  }
});
