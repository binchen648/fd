import { describe, expect, it } from 'vitest';
import { initializeAbilityRuntime, initializeActionTurns, processAbilityEvent } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import type { CardInstance } from '../../src/schema/card';
import { createSeededGameState } from '../../src/tools/seeded-state';

const cardId = 'servant.albion.skill.sc-albion-1', originId = 'servant.melusine.skill.sc-melusine-1';
const print = '星陨-被动：当你进入侦查时，你可以将此牌加入攻击。若如此做，你获得4点魔力与2点战果并移动至除侦查外的任意地点且你于战斗阶段结束后失去8点魔力。';
const options = { humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'] as string[],
  restorePackKind: 'trusted_authoring_fixture', persistenceSecret: 'albion-starfall-native-fixture' } as const;

function setup(mode: 'exact'|'no-origin'|'near-match'|'hand'|'hand-no-origin' = 'exact') {
  const pack = loadAuthoringJson({ schemaVersion: 'fd-card-authoring-v1', id: 'fixture.albion', name: 'Albion Starfall',
    cards: [
      { id: originId, name: 'Fairy Balance', cardType: 'servant_skill', playTiming: { mode: 'ability_only' }, abilities: [] },
      { id: cardId, name: 'Starfall', cardType: 'servant_skill', playTiming: { phase: 'action', window: 'controller_play_card_window' },
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 13, basePower: 3 },
        playRequirements: [{ type: 'skill_zone_mana_at_least', value: 8 }],
        abilities: [{ id: 'sc-albion-1.recon-starfall', kind: 'passive', printedClause: mode === 'near-match' ? print + 'x' : print,
          activation: {}, effects: [], execution: { mode: 'automatic', allowedOperations: [] } }] },
    ] });
  expect(pack.report).toEqual([]);
  const s = createSeededGameState({ activeSeats: [1, 2, 3] });
  s.round.activePhase = 'action';
  s.round.prioritySeat = 1;
  s.players[0]!.servantCardId = 'servant.albion';
  s.players[0]!.locationId = 'magic_workshop';
  s.players[0]!.mana = 10;
  s.players[0]!.vp = 0;
  for (const p of s.players.slice(1)) p.locationId = 'shinto';
  const put = (instanceId: string, definitionId: string, zone: CardInstance['zone']): CardInstance =>
    ({ instanceId, definitionId, zone, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } });
  s.cards = [put('origin',originId,'removed_from_game'),
    { ...put('starfall',cardId,mode.startsWith('hand') ? 'hand' : 'skill'), ...(mode.endsWith('no-origin') ? {} : { generatedBy:'origin' }) }];
  initializeAbilityRuntime(s, pack);
  initializeActionTurns(s);
  const session = new MatchSession(options, false);
  session.state = s;
  return session;
}
const restore = (s: MatchSession) => restoreMatchSession(s.serializeSession(), options);
const owner = (s: MatchSession) => s.state.players[0]!;
const zone = (s: MatchSession) => s.state.cards.find(c => c.instanceId === 'starfall')?.zone;
const enter = (s: MatchSession) => expect(s.dispatchPlayerAction('p1', {type:'normal_move', locationId:'recon'}).ok).toBe(true);
function action<T extends 'resolve_response'|'decline_this_window'|'choose_target'>(s: MatchSession,type:T) {
  const a=s.getPlayerView('p1').legalActions.find(a=>a.type===type);
  expect(a).toBeDefined();
  return a as Extract<NonNullable<typeof a>, {type:T}>;
}

describe('Albion exact Starfall', () => {
  it('accepts only the owner and a non-recon location; changes nothing until selection; retains signed continuation', () => {
    let s=setup(); enter(s);
    expect([owner(s).mana,owner(s).vp,zone(s)]).toEqual([5,0,'skill']);
    expect(s.getPlayerView('p2').legalActions).toEqual([]);
    s=restore(s);
    const response=action(s,'resolve_response');
    expect(s.dispatchPlayerAction('p2',response).ok).toBe(false);
    expect(s.dispatchPlayerAction('p1',response).ok).toBe(true);
    s=restore(s);
    const choice=action(s,'choose_target');
    expect(choice.candidates).not.toContain('recon');
    expect(choice.candidates).toContain('magic_workshop');
    const before=s.getState();
    expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:choice.decisionId,selectedIds:['recon']}).ok).toBe(false);
    expect(s.getState()).toEqual(before);
    expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:choice.decisionId,selectedIds:['magic_workshop']}).ok).toBe(true);
    expect([owner(s).mana,owner(s).vp,owner(s).locationId,zone(s)]).toEqual([9,2,'magic_workshop','attack_area']);
    expect(s.state.abilityRuntime!.cardState.starfall).toMatchObject({active:true,paidManaOnPlay:0});
    expect(s.state.abilityRuntime!.attackPlayFacts?.map(f=>f.instanceId) ?? []).not.toContain('starfall');
    expect(s.state.abilityRuntime!.events.some(e=>e.type==='on_card_played' && e.sourceCardId==='starfall')).toBe(false);
    expect(s.getPlayerView('p1').legalActions.some(a=>a.type==='complete_empty_regular_play')).toBe(true);

    // The terminal hook accepts only a trusted whole-phase terminal, not a single battle.
    s=restore(s);
    s.state.round.activePhase='battle';
    s.state.cards.find(c=>c.instanceId==='starfall')!.zone='discard';
    s.state.abilityRuntime!.cardState.starfall!.active=false;
    processAbilityEvent(s.state,{id:'single-fight',type:'after_battle_ended'});
    expect(owner(s).mana).toBe(9);
    const phaseId='battle-phase:'+s.state.round.roundNumber;
    const terminal={id:phaseId+':after_battle_ended',type:'after_battle_ended',battlePhaseResolutionId:phaseId,resultIds:[],battleOutcomes:[]};
    s.state.abilityRuntime!.pendingBattleTerminalEvent=terminal;
    processAbilityEvent(s.state,terminal);
    expect(owner(s).mana).toBe(1);
    processAbilityEvent(s.state,terminal);
    expect(owner(s).mana).toBe(1);
  });

  it('settles on the real MatchSession phase producer after signed recovery with no active source', () => {
    let s=setup(); enter(s);
    expect(s.dispatchPlayerAction('p1',action(s,'resolve_response')).ok).toBe(true);
    const pick=action(s,'choose_target');
    expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pick.decisionId,selectedIds:['magic_workshop']}).ok).toBe(true);
    const physical=s.state.cards.find(c=>c.instanceId==='starfall')!;
    physical.zone='discard';
    physical.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    s.state.abilityRuntime!.cardState.starfall!.active=false;
    s.state.round.activePhase='battle';
    s.state.round.prioritySeat=3;
    s=restore(s);
    const prior=s.serializeSession();
    const finish=(room:MatchSession)=>{
      const round=room.state.round.roundNumber;
      room.advanceToNextDecision();
      expect(room.state.round.activePhase).toBe('round_end');
      expect(room.state.abilityRuntime!.processedEvents).toContain('battle-phase:'+round+':after_battle_ended');
      expect(room.state.abilityRuntime!.events.filter(e=>e.type==='albion_starfall_mana_lost_after_battle_phase')).toHaveLength(1);
      expect(owner(room).mana).toBe(1);
    };
    finish(s);
    const completed=restore(s);
    completed.advanceToNextDecision();
    expect(owner(completed).mana).toBe(1);
    finish(restoreMatchSession(prior,options));
  });

  it('can decline from the ordinary response or leave the optional target empty', () => {
    for (const mode of ['window','target'] as const) {
      let s=setup(); enter(s);
      if (mode==='window') expect(s.dispatchPlayerAction('p1',action(s,'decline_this_window')).ok).toBe(true);
      else {
        expect(s.dispatchPlayerAction('p1',action(s,'resolve_response')).ok).toBe(true);
        s=restore(s);
        expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:action(s,'choose_target').decisionId,selectedIds:[]}).ok).toBe(true);
      }
      expect([owner(s).mana,owner(s).vp,owner(s).locationId,zone(s)]).toEqual([5,0,'recon','skill']);
      expect(s.state.abilityRuntime!.abilityUsage['albion-starfall-debt:'+s.state.round.roundNumber+':starfall']).toBeUndefined();
    }
  });

  it('uses an actual replacement-owned card in hand, and rejects a hand copy with no replacement origin', () => {
    let s=setup('hand'); enter(s); s=restore(s);
    expect(zone(s)).toBe('hand');
    expect(s.dispatchPlayerAction('p1',action(s,'resolve_response')).ok).toBe(true);
    s=restore(s);
    const pick=action(s,'choose_target');
    expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pick.decisionId,selectedIds:['magic_workshop']}).ok).toBe(true);
    expect([zone(s),owner(s).mana,owner(s).vp]).toEqual(['attack_area',9,2]);
    expect(s.state.abilityRuntime!.events).toContainEqual(expect.objectContaining({type:'source_card_added_to_attack_area',fromZone:'hand'}));
    const copy=setup('hand-no-origin'); enter(copy);
    expect(copy.getPlayerView('p1').legalActions.some(a=>a.type==='resolve_response')).toBe(false);
    expect(zone(copy)).toBe('hand');
  });

  it('counts two distinct recon entries across native Nursery restart and settles both at the genuine terminal once', () => {
    let s=setup(); owner(s).mana=28; enter(s);
    expect(s.dispatchPlayerAction('p1',action(s,'resolve_response')).ok).toBe(true);
    const pick=action(s,'choose_target');
    expect(s.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pick.decisionId,selectedIds:['magic_workshop']}).ok).toBe(true);
    const nurseryId='servant.nursery.skill.sc-nursery-1';
    const loaded=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.nursery',name:'Nursery native restart',
      cards:[{id:nurseryId,name:'Nursery S1',cardType:'servant_skill',
        playTiming:{phase:'action',window:'controller_play_card_window'},
        cardFace:{typeLabel:'Magic',attributes:['Magic'],cost:5,basePower:2},
        abilities:[{id:nurseryId+'.restart-round-on-defeat',kind:'forced_trigger',
          activation:{trigger:'before_controller_loses_battle',requiresSourceState:'active'},
          lifecycle:{duration:'while_active',starts:'immediate',cleanup:'remain_active'},
          effects:[{type:'restart_round_from_preparation'}],
          limit:{type:'per_game',uses:1,scope:'this_card'},
          execution:{mode:'automatic'},visibility:{revealTiming:'on_use_declared'}}]}]});
    expect(loaded.report).toEqual([]);
    const r=s.state.abilityRuntime!;
    Object.assign(r.pack.cards,loaded.cards);
    const round=s.state.round.roundNumber;
    s.state.cards.push({instanceId:'nursery',definitionId:nurseryId,zone:'attack_area',ownerPlayerId:'p2',controllerPlayerId:'p2',visibility:{scope:'public'}});
    r.cardState.nursery={active:true,faceDown:false,playedRound:round};
    r.usedAbilities['ephemeral-ordinary-usage']=round;
    s.state.round.activePhase='battle';
    processAbilityEvent(s.state,{id:'before-lose:'+round+':miyama_town:p2',type:'before_controller_loses_battle',playerId:'p2',battlefieldId:'miyama_town'});
    expect(s.state.round).toMatchObject({roundNumber:round,activePhase:'preparation'});
    expect(s.state.abilityRuntime!.events).toContainEqual(expect.objectContaining({type:'round_restarted_from_preparation',playerId:'p2'}));
    expect(s.state.abilityRuntime!.usedAbilities['ephemeral-ordinary-usage']).toBeUndefined();
    expect(s.state.abilityRuntime!.abilityUsage['albion-starfall-debt:'+s.state.round.roundNumber+':starfall']).toBe(1);
    expect([zone(s),owner(s).mana]).toEqual(['skill',23]);
    s=restore(s);
    const seenFirst=s.state.abilityRuntime!.processedEvents.filter(id=>id.startsWith('enter-location'));
    s.state.round.activePhase='action';
    s.state.round.prioritySeat=1;
    owner(s).locationId='magic_workshop';
    initializeActionTurns(s.state);
    enter(s);
    const second=action(s,'resolve_response');
    expect(s.state.abilityRuntime!.processedEvents.filter(id=>id.startsWith('enter-location')).length).toBeGreaterThan(seenFirst.length);
    expect(s.dispatchPlayerAction('p1',second).ok).toBe(true);
    s=restore(s);
    const pickAgain=action(s,'choose_target');
    const choice={type:'choose_target' as const,decisionId:pickAgain.decisionId,selectedIds:['magic_workshop']};
    expect(s.dispatchPlayerAction('p1',choice).ok).toBe(true);
    expect(s.dispatchPlayerAction('p1',choice).ok).toBe(false);
    expect(s.dispatchPlayerAction('p1',second).ok).toBe(false);
    expect(s.state.abilityRuntime!.abilityUsage['albion-starfall-debt:'+round+':starfall']).toBe(2);
    expect(owner(s).mana).toBe(18);
    s=restore(s);
    s.state.round.activePhase='battle';
    s.state.round.prioritySeat=3;
    s.advanceToNextDecision();
    expect(s.state.round.activePhase).toBe('round_end');
    expect(s.state.abilityRuntime!.processedEvents).toContain('battle-phase:'+round+':after_battle_ended');
    expect(s.state.abilityRuntime!.abilityUsage['albion-starfall-debt:'+s.state.round.roundNumber+':starfall']).toBeUndefined();
    expect(owner(s).mana).toBe(2);
    s=restore(s);
    s.advanceToNextDecision();
    expect(owner(s).mana).toBe(2);
    expect(s.state.abilityRuntime!.events.filter(e=>e.type==='albion_starfall_mana_lost_after_battle_phase')).toHaveLength(1);
  });

  it.each(['no-origin','near-match'] as const)('does not open for %s', mode => {
    const s=setup(mode); enter(s);
    expect(s.getPlayerView('p1').legalActions.some(a=>a.type==='resolve_response')).toBe(false);
    expect([owner(s).mana,owner(s).vp,zone(s)]).toEqual([5,0,'skill']);
  });
});
