import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadAuthoringJson } from '../packages/rules/src/ability/loader';
import { initializeAbilityRuntime, initializeActionTurns, projectAbilityState } from '../packages/rules/src/ability/interpreter';
import { createMatchSession } from '../packages/rules/src/match-session';

const inventory = JSON.parse(readFileSync(new URL('./source-deck-inventory.json', import.meta.url), 'utf8'));
const common = JSON.parse(readFileSync(new URL('./verified-common-skills/servant.emiya-alt.json', import.meta.url), 'utf8'));
const seats = ['p1','p2','p3','p4','p5','p6','p7'];

function setup(discardCount: number) {
  const printedCard = inventory.rows.find((row: { id: string }) => row.id === common.id).skillsReferenceOnly
    .find((card: { id: string }) => card.id === 'servant.emiya-alt.skill.sc-emiya-alt-3');
  expect(printedCard.name).toBe('干将·莫邪');
  const probe = {
    id: 'fixture.emiya-alt.projection-additional-only', name: 'Projection timing probe',
    cardType: 'servant_skill', owner: { type: 'servant', id: common.id },
    cardFace: { typeLabel: printedCard.typeLabel, attributes: ['宝具'], cost: printedCard.cost, basePower: printedCard.basePower },
    playTiming: { phase: 'action', window: 'controller_play_card_window' },
    additionalPlay: true, abilities: [],
  };
  const loaded = loadAuthoringJson({ ...common, cards: [...common.cards, probe] });
  expect(loaded.report).toEqual([]);
  const m = createMatchSession({ seed: 20261207, humanPlayerIds: seats });
  const s = m.state, pack = s.abilityRuntime!.pack;
  s.modeState = {}; s.eventPlacements = []; s.currentSituationModifiers = [];
  s.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  s.players.forEach((p,i) => { p.mana = 8; p.locationId = i < 2 ? 'shinto' : 'miyama_town'; });
  s.players[0]!.servantCardId = common.id;
  s.cards = s.cards.filter(c => c.ownerPlayerId !== 'p1' || !['hand','skill','field','attack_area','discard'].includes(c.zone));
  const row = (instanceId: string, definitionId: string, zone: 'hand' | 'skill' | 'discard') => ({
    instanceId, definitionId, zone, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
    visibility: { scope: 'owner_only' as const, ownerPlayerId: 'p1' },
  });
  s.cards.push(row('projection', probe.id, 'skill'), row('regular-one','basic.luck','hand'), row('regular-two','card.carda1','hand'));
  for (let i = 0; i < discardCount; i++) s.cards.push(row('price-'+i,'basic.luck','discard'));
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,{ ...pack, cards: { ...pack.cards, ...loaded.cards }, characters: { ...pack.characters, ...loaded.characters } });
  initializeActionTurns(s);
  return { m, s };
}

it.each([0, 2])('shows bare additionalPlay does not enforce or pay the two-card discard cost (%i discarded)', discardCount => {
  const {m,s} = setup(discardCount);
  const act = (action: Parameters<typeof m.dispatchPlayerAction>[1]) => {
    const result = m.dispatchPlayerAction('p1', action);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  };
  act({type:'skip_normal_move'});
  for (const cardInstanceId of ['regular-one','regular-two','projection']) act({type:'stage_attack_card',cardInstanceId});
  act({type:'confirm_staged_attack'});
  expect(s.abilityRuntime!.cardState.projection?.active).toBe(true);
  expect(s.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'discard').map(c=>c.instanceId).sort())
    .toEqual(Array.from({length:discardCount},(_,i)=>'price-'+i));
});

it('keeps the discard identity private before an explicit reveal', () => {
  const {s} = setup(2);
  expect(projectAbilityState(s,'p1').cards.find(c=>c.instanceId==='price-0')?.definitionId).toBe('basic.luck');
  expect(projectAbilityState(s,'p2').cards.find(c=>c.instanceId==='price-0')?.definitionId).toBeUndefined();
});
