import { describe, expect, it } from 'vitest';
import { dispatchAbilityCommand, getLegalActions, initializeAbilityRuntime, loadAuthoringJson, playAbilityCardBatch } from '../../src/index';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { GameState } from '../../src/schema/game';
import { getTotalPowerBreakdowns } from '../../src/core/combat-resolver';

const skill = (n: number) => 'servant.sasaki.skill.sc-sasaki-' + n;
const agility = '\u8fc5\u6377';
const strength = '\u529b\u91cf';
const timing = { phase: 'action', window: 'controller_play_card_window' };
const append = { id: 'sc-sasaki-3.triple-blade', kind: 'passive', activation: { trigger:'while_active' },
  printedClause: "你可于打出2张迅捷攻击时追加打出此牌。\n燕返·若【一之太刀】和【二之太刀】同时位于战场时，则【真名解放】并合计威力+3。",
  effects: [{ type:'append_only_rule' }], execution: { mode:'automatic' } };
function setup(options: { strength?: boolean; kit?: boolean; malformed?: boolean; foreign?: boolean } = {}): GameState {
  const state = createSeededGameState({activeSeats:[1,2]});
  state.players[0]!.servantCardId = 'servant.sasaki';
  state.players[0]!.mana = 15;
  state.players.forEach(player => { player.locationId = 'miyama_town'; });
  state.round.activePhase = 'action';
  state.round.prioritySeat = 1;
  const pack=loadAuthoringJson({
    schemaVersion:'fd-card-authoring-v1', id:'servant.sasaki', name:'Sasaki',
    cards:[
      ...[1,2,3].map((n)=>({id:skill(n), name:'Sasaki '+n, cardType:'servant_skill', playTiming:timing,
        cardFace:{typeLabel:agility,attributes:[agility],cost:[5,3,2][n-1],basePower:[7,5,3][n-1]},
        abilities:n!==3?[]:[options.malformed ? {...append,id:'fixture.generic-append'} : append]})),
      ...[agility,strength].map((a,i)=>({id:'fixture.companion.'+i,name:'Companion '+i,cardType:'basic_attack',
        playTiming:timing,cardFace:{typeLabel:a,attributes:[a],cost:1,basePower:2},abilities:[]})),
    ],
  });
  expect(pack.report).toEqual([]);
  function instance(id:string, definitionId:string, zone:'skill'|'hand', owner='p1') {
    return {instanceId:id,definitionId,zone,ownerPlayerId:owner,controllerPlayerId:owner,visibility:{scope:'owner_only' as const, ownerPlayerId:owner}};
  }
  state.cards = [instance('s3',skill(3),'skill'),
    instance('a',options.kit?skill(1):'fixture.companion.0', options.kit?'skill':'hand'),
    instance('b',options.kit?skill(2):'fixture.companion.'+(options.strength?1:0), options.kit?'skill':'hand', options.foreign?'p2':'p1')];
  initializeAbilityRuntime(state,pack,{seed:12});
  return state;
}
const stage = (s: GameState, id: string, faceDown=false) =>
  dispatchAbilityCommand(s,'p1',{type:'stage_attack_card',cardInstanceId:id,faceDown});
const canStage = (s: GameState, id: string) =>
  getLegalActions(s,'p1').some(action=>action.type==='stage_attack_card' && action.cardInstanceId===id && !action.faceDown);
const asChoices = (...ids:string[]) => ids.map(cardInstanceId=>({cardInstanceId}));
describe('Sasaki S3 source-exact regular append', () => {
  it('offers S3 only after two staged face-up Agility attacks and charges all three atomically', () => {
    const s=setup();
    expect(canStage(s,'s3')).toBe(false);
    expect(stage(s,'a').ok).toBe(true);
    expect(canStage(s,'s3')).toBe(false);
    expect(stage(s,'b').ok).toBe(true);
    expect(canStage(s,'s3')).toBe(true);
    expect(stage(s,'s3').ok).toBe(true);
    expect(dispatchAbilityCommand(s,'p1',{type:'confirm_staged_attack'}).ok).toBe(true);
    expect(s.players[0]!.mana).toBe(11);
    expect(s.cards.map(c=>c.zone)).toEqual(['attack_area','attack_area','attack_area']);
    expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
    expect(s.abilityRuntime!.ongoingEffects).toHaveLength(0);
  });
  it.each(['alone','one','wrong_attribute','hidden','duplicate','foreign','generic_marker'] as const)(
    'rejects invalid direct server batches without paying or activating: %s', (kind) => {
      const s=setup({strength:kind==='wrong_attribute', malformed:kind==='generic_marker', foreign:kind==='foreign'});
      const choices=kind==='alone'?asChoices('s3'):kind==='one'?asChoices('a','s3'):kind==='duplicate'?asChoices('a','a','s3')
        :kind==='hidden'?[{cardInstanceId:'a',faceDown:true},...asChoices('b','s3')]:asChoices('a','b','s3');
      const before=JSON.stringify(s);
      expect(()=>playAbilityCardBatch(s,'p1',choices)).toThrow();
      expect(JSON.stringify(s)).toBe(before);
    });
  it('revalidates stale staged qualifiers at confirmation, before payment', () => {
    const s=setup();
    expect(stage(s,'a').ok).toBe(true);
    expect(stage(s,'b').ok).toBe(true);
    expect(stage(s,'s3').ok).toBe(true);
    s.cards.find(c=>c.instanceId==='b')!.definitionId='fixture.companion.1';
    expect(getLegalActions(s,'p1').some(a=>a.type==='confirm_staged_attack')).toBe(false);
    expect(dispatchAbilityCommand(s,'p1',{type:'confirm_staged_attack'}).ok).toBe(false);
    expect(s.players[0]!.mana).toBe(15);
  });
  it('reveals only when both exact blades are active after commitment and adds +3 to controller total power', () => {
    const s=setup({kit:true});
    playAbilityCardBatch(s,'p1',asChoices('a','b','s3'));
    expect(s.players[0]!.mana).toBe(5);
    expect(s.abilityRuntime!.revealedServants).toContain('p1');
    expect(s.abilityRuntime!.revealedServants).not.toContain('p2');
    expect(getTotalPowerBreakdowns(s,{playerId:'p1',totalPower:15})).toEqual([expect.objectContaining({label:'s3.total_power',value:3})]);
    expect(getTotalPowerBreakdowns(s,{playerId:'p2',totalPower:10})).toHaveLength(0);
    expect(s.abilityRuntime!.ongoingEffects).toEqual([expect.objectContaining({sourceCardId:'s3',controllerId:'p1',ruleModifiers:[
      expect.objectContaining({definition:expect.objectContaining({rule:'battle.totalPower',value:3,scope:{subject:'controller'}})}),
    ]})]);
  });
});
