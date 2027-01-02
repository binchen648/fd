import { liveRoundTotalPowerAdjustment } from '../../src/ability/outer-god-life';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { getLegalActions } from '../../src/ability/interpreter';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { dispatchAbilityCommand, initializeAbilityRuntime, loadAuthoringJson, processAbilityEvent } from '../../src/index';
import { stepGameLoop } from '../../src/core/game-loop';
const incoming = ['servant.astolfo', 'servant.barghest', 'servant.billy', 'servant.hassan', 'servant.hokusai', 'servant.ibaraki', 'servant.muramasa', 'servant.oberon', 'servant.ozymandias', 'servant.siegfried', 'servant.sigurd', 'servant.stheno', 'servant.suzuka', 'servant.tesla', 'servant.xiangyu'] as const;
// Exact observed pre-Tohno seats. Each approved printed-deck scenario names all seven servants
// explicitly (no invocation can derive a roster from the growing production catalog).
const printedDeckMasters = ['master.sieg','master.rin','master.ryuunosuke','master.kayneth','master.rani','master.iliya','master.caren'] as const;
const printedDeckOtherServants = ['servant.kintoki','servant.tomoe','servant.achilles','servant.drake','servant.ereshkigal','servant.artoriac'] as const;
function createPrintedDeckSession(id: typeof incoming[number]) {
  switch (id) {
    case 'servant.astolfo': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.astolfo']});
    case 'servant.barghest': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.barghest']});
    case 'servant.billy': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.billy']});
    case 'servant.hassan': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.hassan']});
    case 'servant.hokusai': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.hokusai']});
    case 'servant.ibaraki': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.ibaraki']});
    case 'servant.muramasa': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.muramasa']});
    case 'servant.oberon': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.oberon']});
    case 'servant.ozymandias': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.ozymandias']});
    case 'servant.siegfried': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.siegfried']});
    case 'servant.sigurd': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.sigurd']});
    case 'servant.stheno': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.stheno']});
    case 'servant.suzuka': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.suzuka']});
    case 'servant.tesla': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.tesla']});
    case 'servant.xiangyu': return createMatchSession({seed:20261129,preserveRosterOrder:true,startingMasterIds:printedDeckMasters,startingServantIds:[...printedDeckOtherServants,'servant.xiangyu']});
    default: throw new Error('Unknown printed deck scenario: '+id);
  }
}
describe('Selective servant production intake on the real seven-seat roster', () => {
  it.each([false, true])('Hokusai production deck life grants power once per recipient and returns to its servant (self=%s)', (self) => {
    const session = createMatchSession({ seed: 20261129, startingServantIds: [...referenceSevenServants] });
    const state = session.state;
    const recipient = self ? 'p1' : 'p2';
    state.players[0]!.servantCardId = self ? 'servant.hokusai' : 'servant.artoriac';
    state.players[1]!.servantCardId = self ? 'servant.artoriac' : 'servant.hokusai';
    state.players[0]!.locationId = 'miyama_town';
    state.players[0]!.mana = 10;
    state.cards = [
      { instanceId: 'life', definitionId: 'servant.hokusai.skill.sc-hokusai-4', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'atk', definitionId: 'basic.strength.2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    initializeAbilityRuntime(state, structuredClone(library.rules) as any);
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'life' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'atk' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);

    expect(state.cards.find(c => c.instanceId === 'life')).toMatchObject({ zone: 'attack_area', visibility: { scope: 'public' } });
    expect(state.abilityRuntime!.cardState.life).toMatchObject({ active: true, faceDown: false });
    expect(['p1','p2','p3'].map(id => liveRoundTotalPowerAdjustment(state, id))).toEqual(self ? [6,0,0] : [6,6,0]);
    expect(state.abilityRuntime!.pendingSourceCardReturns).toEqual([expect.objectContaining({ sourceCardId: 'life', recipientPlayerId: recipient })]);
    const terminal = { id: 'production-life-terminal', type: 'after_battle_ended', battlePhaseResolutionId: 'production-life-phase', battleIds: ['b1'], resultIds: ['r1'], scoringReceiptIds: ['s1'], battleParticipantIds: ['p1', 'p2'], battleOutcomes: [{ battlefieldId: 'miyama_town', winnerPlayerIds: ['p1'] }] } as const;
    processAbilityEvent(state, terminal);
    expect(state.cards.find(c => c.instanceId === 'life')).toMatchObject({ ownerPlayerId: recipient, controllerPlayerId: recipient, zone: 'discard' });
    const after = structuredClone(state);
    processAbilityEvent(state, terminal);
    expect(state).toEqual(after);
  });
  it.each([false, true])('Siegfried armor uses the production pre-entry engagement guard (engaged=%s)', (engaged) => {
    const archive=JSON.parse(readFileSync('data/authoring/servants/servant.siegfried.json','utf8'));
    const state=createSeededGameState({activeSeats:[1,2,3]});
    state.round.activePhase='action';
    state.players[0]!.locationId='miyama_town';
    state.players[1]!.locationId='magic_workshop';
    state.players[1]!.mana=5;
    state.players[2]!.locationId=engaged?'miyama_town':'shinto';
    state.cards=[{instanceId:'armor',definitionId:'servant.siegfried.skill.sc-siegfried-2',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'field',visibility:{scope:'public'}}];
    initializeAbilityRuntime(state,loadAuthoringJson(archive));
    state.abilityRuntime!.revealedServants=['p1'];
    state.abilityRuntime!.cardState.armor={active:true,faceDown:false,playedRound:state.round.roundNumber};
    const result=stepGameLoop(state,{action:{type:'move',playerId:'p2',to:'miyama_town',movementKind:'normal'}});
    expect(result.nextState.players[1]!.locationId).toBe('miyama_town');
    expect(result.nextState.abilityRuntime!.cardState.armor?.active).toBe(!engaged);
  });
  it('registers each approved incoming servant in the production pack and generated pool', () => {
    const manifest=JSON.parse(readFileSync('data/packs/fd-playtest-v1/pack.json','utf8'));
    // Check this intake's membership, not later releases' total roster size.
    expect(new Set(manifest.authoringServantFiles).size).toBe(manifest.authoringServantFiles.length);
    for(const id of incoming){
      expect(manifest.authoringServantFiles).toContain(`data/authoring/servants/${id}.json`);
      expect(library.rules.decks[id]).toHaveLength(12);
    }
    expect(manifest.authoringServantFiles).toContain('data/authoring/servants/servant.tezcat.playtest.json');
    expect(library.rules.decks['servant.tezcat']).toHaveLength(12);
    expect(manifest.authoringServantFiles).toContain('data/authoring/servants/servant.valkyrie.playtest.json');
    expect(library.rules.decks['servant.valkyrie']).toHaveLength(12);
    expect(manifest.authoringServantFiles).toContain('data/authoring/servants/servant.hijikata.playtest.json');
    expect(library.rules.decks['servant.hijikata']).toHaveLength(12);
    expect(manifest.authoringServantFiles).toContain('data/authoring/servants/servant.morgan.playtest.json');
    expect(library.rules.decks['servant.morgan']).toHaveLength(12);
    expect(manifest.authoringServantFiles).toContain('data/authoring/servants/servant.nitocris.playtest.json');
    expect(library.rules.decks['servant.nitocris']).toHaveLength(12);
  });
  it('restores the production Shuten roster with its original deck-size records', () => {
    const roster = referenceSevenServants.map(id => id === 'servant.artoria-alt' ? 'servant.shuten' : id);
    const session = createMatchSession({ seed: 20261129, startingServantIds: roster });
    expect(session.state.players.some(player => player.servantCardId === 'servant.shuten')).toBe(true);
    const deckSizes = Object.fromEntries(session.state.players.map(player => [player.id, 12]));
    expect(session.state.abilityRuntime?.shutenStartingDeckSizes).toEqual(deckSizes);
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    expect(restored.state.abilityRuntime?.shutenStartingDeckSizes).toEqual(deckSizes);
  });
  it('does not record starting deck sizes when Shuten is not selected', () => {
    const session = createMatchSession({ seed: 20261129, startingServantIds: referenceSevenServants });
    expect(session.state.abilityRuntime?.shutenStartingDeckSizes).toBeUndefined();
    expect(restoreMatchSession(session.serializeSession()).state.abilityRuntime?.shutenStartingDeckSizes).toBeUndefined();
  });
  it.each(incoming)('%s initializes its exact printed skills/deck, projects and restores through normal production', (id) => {
    const archive=JSON.parse(readFileSync(`data/authoring/servants/${id}.json`,'utf8'));
    expect(archive.openQuestions ?? []).toEqual([]);
    const expectedSkills=archive.cards.filter((card:any)=>card.cardType==='servant_skill').map((card:any)=>card.id).sort();
    expect(expectedSkills).toHaveLength(3);
    // Preserve the observed successful pre-Tohno seven-seat pairing: this oracle checks the printed deck,
    // not a different master's native opening replacements.
    const session=createPrintedDeckSession(id);
    expect(session.state.players).toHaveLength(7);
    expect(new Set(session.state.players.map(player=>player.servantCardId)).size).toBe(7);
    const owner=session.state.players.find(player=>player.servantCardId===id)!;
    expect(owner).toBeDefined();
    const cards=session.state.cards.filter(card=>card.ownerPlayerId===owner.id);
    expect(cards.filter(card=>card.zone==='skill' && card.definitionId.startsWith(`${id}.skill.`)).map(card=>card.definitionId).sort()).toEqual(expectedSkills);
    expect(cards.filter(card=>['hand','deck'].includes(card.zone)).map(card=>card.definitionId).sort()).toEqual([...library.rules.decks[id]!].sort());
    expect(()=>session.projectToClientState(owner.id)).not.toThrow();
    const checkpoint=session.serializeSession();
    const restored=restoreMatchSession(checkpoint);
    expect(restored.state.players.find(player=>player.id===owner.id)?.servantCardId).toBe(id);
    expect(restored.state.cards).toEqual(session.state.cards);
    expect(getLegalActions(restored.state, owner.id)).toEqual(getLegalActions(session.state, owner.id));
  });
});
