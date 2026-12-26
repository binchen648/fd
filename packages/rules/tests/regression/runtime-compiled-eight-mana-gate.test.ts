import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import type { CardInstance } from '../../src/schema/card';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { createPostOpeningSession, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const library = JSON.parse(readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8'));
const gated = [
  "servant.amor.skill.sc-amor-2",
  "servant.carmilla.skill.sc-carmilla-2",
  "servant.hassanhf.skill.sc-hassanhf-1",
  "servant.hassanhf.skill.sc-hassanhf-2",
  "servant.kama.skill.sc-kama-2",
  "servant.oberon.skill.sc-oberon-1",
  "servant.sasaki.skill.sc-sasaki-2",
  "servant.siegfried.skill.sc-siegfried-1",
  "servant.okita-alt.skill.sc-okita-alt-2",
  "servant.hassanser.skill.sc-hassanser-3",
  "master.sion.skill.s5",
  "master.sion.skill.s6",
  "master.sion.skill.s7",
  "master.sion.skill.s8",
  "master.sion.skill.s9",
  "master.sion.skill.s10",
  "master.sion.skill.s16",
  "servant.oberon.skill.sc-oberon-2",
  "servant.bedivere.skill.sc-bedivere-3",
  "servant.hijikata.skill.sc-hijikata-3"
] as const;
const alwaysAbilities = ['servant.vlad.skill.sc-vlad-1', 'servant.chiron.skill.sc-chiron-2'] as const;
const bedivere = 'servant.bedivere.skill.sc-bedivere-3';
const pretender = 'servant.oberon.skill.sc-oberon-2';
const noGate = [
  'servant.okita-alt.skill.sc-okita-alt-3',
  'servant.sasaki.skill.sc-sasaki-1',
  'servant.carmilla.skill.sc-carmilla-1',
  'master.sion.skill.s11',
] as const;
function physical(instanceId: string, definitionId: string, zone: CardInstance['zone']): CardInstance {
  return { instanceId, definitionId, zone, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
    visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } };
}
function setup(id: string, mana: number) {
  const s = createSeededGameState({ activeSeats: [1, 2, 3, 4, 5, 6, 7] });
  s.round.activePhase = 'action';
  s.round.prioritySeat = 1;
  for (const p of s.players) p.locationId = 'shinto';
  s.players[0]!.mana = mana;
  if (id.startsWith('servant.')) s.players[0]!.servantCardId = id.split('.skill.')[0]!;
  initialize();
  function initialize() {
    s.cards = [];
    rules.initializeAbilityRuntime(s, library.rules);
    s.cards = [physical('source', id, 'skill'), physical('partner', 'card.cardb1', 'hand')];
    rules.initializeActionTurns(s);
    expect(rules.dispatchAbilityCommand(s, 'p1', { type: 'skip_normal_move' }).ok).toBe(true);
  }
  return s;
}
const stage = { type: 'stage_attack_card' as const, cardInstanceId: 'source', faceDown: false };
type State = ReturnType<typeof setup>;
const tryStage = (s: State) => rules.dispatchAbilityCommand(s, 'p1', stage);
function confirm(s: State) {
  expect(rules.dispatchAbilityCommand(s, 'p1', {
    type: 'stage_attack_card', cardInstanceId: 'partner', faceDown: true,
  }).ok).toBe(true);
  expect(rules.dispatchAbilityCommand(s, 'p1', { type: 'confirm_staged_attack' }).ok).toBe(true);
  expect(s.cards.find(c => c.instanceId === 'source')?.zone).toBe('attack_area');
}

describe('compiled skill-zone gate vs direct addition', () => {
  it.each(gated)('%s rejects ordinary 7 mana, but at 8 pays only printed cost', id => {
    const below = setup(id, 7);
    expect(tryStage(below).ok).toBe(false);
    expect(below.players[0]!.mana).toBe(7);
    expect(below.cards.find(c => c.instanceId === 'source')?.zone).toBe('skill');
    const enough = setup(id, 8);
    expect(tryStage(enough).ok).toBe(true);
    confirm(enough);
    expect(enough.players[0]!.mana).toBe(8 - library.rules.cards[id].cardFace.cost);
  });
  it.each(noGate)('%s keeps its printed low-mana exception', id => {
    const mana = library.rules.cards[id].cardFace.cost as number;
    const s = setup(id, mana);
    expect(tryStage(s).ok).toBe(true);
    confirm(s);
    expect(s.players[0]!.mana).toBe(0);
  });
  it.each(alwaysAbilities)('%s is not an ordinary attack even at 8', id => {
    const s = setup(id, 8);
    expect(rules.classifyCardPlay(library.rules.cards[id]).playKind).toBe('ability_only');
    expect(tryStage(s).ok).toBe(false);
    expect(s.cards.find(c => c.instanceId === 'source')?.zone).toBe('skill');
  });
  it('lets Bedivere directly join at 0 mana without opening the ordinary play inlet', () => {
    const s = setup(bedivere, 0);
    const bedivereId = `p1-${bedivere}`;
    s.cards.find(c => c.instanceId === 'source')!.instanceId = bedivereId;
    expect(rules.dispatchAbilityCommand(s, 'p1', { type: 'stage_attack_card', cardInstanceId: bedivereId, faceDown: false }).ok).toBe(false);
    s.cards.push(physical('top1', 'card.cardb1', 'deck'), physical('top2', 'card.cardb1', 'deck'));
    expect(rules.dispatchAbilityCommand(s, 'p1', { type: 'activate_ability', cardInstanceId: bedivereId,
      abilityId: 'sc-bedivere-3.grip-the-sword' }).ok).toBe(true);
    expect(s.cards.find(c => c.instanceId === bedivereId)?.zone).toBe('attack_area');
    expect(s.players[0]!.mana).toBe(0);
    expect(s.abilityRuntime!.attackPlayFacts?.some(f => f.instanceId === bedivereId) ?? false).toBe(false);
  });
  it('lets Pretender join below eight when the true-name event occurs', () => {
    const below = setup(pretender, 0);
    expect(tryStage(below).ok).toBe(false);
    // Actual native true-name release and a real temple surcharge preserve the
    // zero-balance edge: S1 costs 5+3, the ordinary basic partner costs zero.
    const room = createPostOpeningSession({seed:20260907,preserveRosterOrder:true,humanPlayerIds:humans,
      startingServantIds:['servant.oberon','servant.ozymandias',...referenceSevenServants.slice(2)]});
    const s = room.state;
    s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[]};
    for(const p of s.players)p.locationId='shinto';
    s.players[0]!.mana=8;s.players[1]!.mana=8;
    rules.advanceAbilityPhase(s,'action',2);s.round.prioritySeat=2;rules.initializeActionTurns(s);
    const send=(playerId:string,command:Parameters<typeof room.dispatchPlayerAction>[1])=>{
      const result=room.dispatchPlayerAction(playerId,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    };
    const temple=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.ozymandias.skill.sc-ozymandias-1')!;
    send('p2',{type:'activate_ability',cardInstanceId:temple.instanceId,abilityId:'servant.ozymandias.skill.sc-ozymandias-1.place-temple'});
    s.round.prioritySeat=1;
    const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===pretender)!;
    const np=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.oberon.skill.sc-oberon-1')!;
    const partner=s.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&c.definitionId==='card.cardb1')!;
    partner.zone='hand';partner.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    expect(source.zone).toBe('skill');expect(rules.cardManaCost(s,np.instanceId)).toBe(8);
    send('p1',{type:'skip_normal_move'});
    send('p1',{type:'stage_attack_card',cardInstanceId:np.instanceId,faceDown:false});
    send('p1',{type:'stage_attack_card',cardInstanceId:partner.instanceId,faceDown:false});
    send('p1',{type:'confirm_staged_attack'});
    expect(s.cards.find(c => c.instanceId === source.instanceId)?.zone).toBe('attack_area');
    expect(s.players[0]!.mana).toBe(0);
    expect(s.abilityRuntime!.attackPlayFacts?.some(f => f.instanceId === source.instanceId) ?? false).toBe(false);
  });
});

