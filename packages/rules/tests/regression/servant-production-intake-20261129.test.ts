import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { getLegalActions } from '../../src/ability/interpreter';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { initializeAbilityRuntime, loadAuthoringJson } from '../../src/index';
import { stepGameLoop } from '../../src/core/game-loop';
const incoming = ['servant.astolfo', 'servant.barghest', 'servant.billy', 'servant.hassan', 'servant.hokusai', 'servant.ibaraki', 'servant.muramasa', 'servant.oberon', 'servant.ozymandias', 'servant.siegfried', 'servant.sigurd', 'servant.stheno', 'servant.suzuka', 'servant.tesla', 'servant.xiangyu'] as const;
describe('Selective servant production intake on the real seven-seat roster', () => {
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
    expect(manifest.authoringServantFiles).toHaveLength(26);
    for(const id of incoming){
      expect(manifest.authoringServantFiles).toContain(`data/authoring/servants/${id}.json`);
      expect(library.rules.decks[id]).toHaveLength(12);
    }
    for(const id of ['servant.melusine','servant.valkyrie','servant.tezcat','servant.darius']) expect(library.rules.decks).not.toHaveProperty(id);
  });
  it.each(incoming)('%s initializes its exact printed skills/deck, projects and restores through normal production', (id) => {
    const archive=JSON.parse(readFileSync(`data/authoring/servants/${id}.json`,'utf8'));
    expect(archive.openQuestions ?? []).toEqual([]);
    const expectedSkills=archive.cards.filter((card:any)=>card.cardType==='servant_skill').map((card:any)=>card.id).sort();
    expect(expectedSkills).toHaveLength(3);
    const session=createMatchSession({seed:20261129,startingServantIds:referenceSevenServants.map(value=>value==='servant.artoria-alt'?id:value)});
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
