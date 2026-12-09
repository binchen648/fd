import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAuthoringJson } from '../packages/rules/src/ability/loader';
import { advanceAbilityPhase, calculateCardPower, cardManaCost, initializeAbilityRuntime, initializeActionTurns, processAbilityEvent } from '../packages/rules/src/ability/interpreter';
import { createSeededGameState } from '../packages/rules/src/tools/seeded-state';
import { createMatchSession } from '../packages/rules/src/match-session';
import { restoreTrustedAuthoringFixtureSession } from '../packages/rules/tests/trusted-authoring-fixture';

const ids = ['anastasia', 'andersen', 'avicebron', 'gilles'] as const;
function setup(key: typeof ids[number]) {
  const id = 'servant.' + key;
  const raw = JSON.parse(readFileSync(new URL('./territory-creation/' + id + '.json', import.meta.url), 'utf8'));
  expect(raw.cards).toHaveLength(1);
  const loaded = loadAuthoringJson(raw);
  expect(loaded.report).toEqual([]);
  const definitionId = raw.cards[0].id;
  expect(loaded.cards[definitionId]).toBeDefined();
  const state = createSeededGameState({ activeSeats: [1, 2] });
  state.players[0]!.servantCardId = id;
  state.players[0]!.locationId = 'magic_workshop';
  state.players[0]!.mana = 4;
  state.players[0]!.vp = 1;
  state.cards = [{ instanceId:'territory', definitionId, ownerPlayerId:'p1', controllerPlayerId:'p1', zone:'attack_area', visibility:{scope:'public'} }];
  initializeAbilityRuntime(state, loaded, { seed:20261206 });
  return state;
}

describe('four isolated printed Territory Creation versions', () => {
  it.each(ids)('%s uses X only as mana cost, never printed power', key => {
    const s = setup(key);
    s.abilityRuntime!.cardState.territory = {active:true,faceDown:false,playedRound:1};
    for (const [round, cost] of [[1,14],[6,4],[7,2],[8,0],[9,0],[11,0]]) {
      s.round.roundNumber = round!;
      expect(cardManaCost(s,'territory')).toBe(cost);
      expect(calculateCardPower(s,'territory').value).toBe(2);
    }
  });
  it.each(ids)('%s grants the residual reward only for active self deployment to the workshop', key => {
    const s = setup(key);
    const reward = (id: string, playerId = 'p1', locationId = 'magic_workshop') =>
      processAbilityEvent(s,{id,type:'after_player_deployed_to_location',playerId,locationId});
    s.abilityRuntime!.cardState.territory = {active:false,faceDown:false,playedRound:1};
    reward('inactive');
    s.abilityRuntime!.cardState.territory.active = true;
    reward('other-player','p2');
    reward('other-location','p1','shinto');
    expect(s.players[0]).toMatchObject({mana:4,vp:1});
    reward('own-workshop');
    expect(s.players[0]).toMatchObject({mana:5,vp:3});
  });
});


function native(round: number, key: typeof ids[number]='anastasia') {
  const raw = JSON.parse(readFileSync(new URL('./territory-creation/servant.' + key + '.json', import.meta.url), 'utf8'));
  const loaded = loadAuthoringJson(raw);
  const session = createMatchSession({ seed: 20261206,
    startingServantIds: ['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.kintoki','servant.tomoe'],
    humanPlayerIds: ['p1','p2','p3','p4','p5','p6','p7'] });
  const s = session.state, pack = s.abilityRuntime!.pack;
  // Remove round-opening state before jumping this test fixture to the action phase.
  const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
  delete mode.roundOpening; delete mode.matchReveal;
  s.eventPlacements=[]; s.currentSituationModifiers=[];
  s.round.roundNumber=round; s.round.activePhase='action'; s.round.prioritySeat=1;
  for(const p of s.players) { p.mana=8; p.locationId=p.id==='p1'||p.id==='p2'?'shinto':'miyama_town'; }
  s.players[0]!.servantCardId=raw.id;
  s.cards=s.cards.filter(c => c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
  for(const [instanceId,definitionId,zone] of [['territory',raw.cards[0].id,'skill'],['companion','basic.luck','hand']] as const) {
    s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  }
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards},characters:{...pack.characters,...loaded.characters}});
  initializeActionTurns(s);
  return session;
}
describe('Anastasia Territory Creation through the native seven-seat action path',()=>{
  it.each([[6,4],[9,0]])('round %s confirms ordinary two-card play, pays %s, and restores printed power', (round,paid)=>{
    const session=native(round!);
    const command=(c: Parameters<typeof session.dispatchPlayerAction>[1])=>{
      const r=session.dispatchPlayerAction('p1',c);
      expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
    };
    command({type:'skip_normal_move'});
    command({type:'stage_attack_card',cardInstanceId:'territory'});
    command({type:'stage_attack_card',cardInstanceId:'companion'});
    command({type:'confirm_staged_attack'});
    expect(session.state.players[0]!.mana).toBe(8-paid!);
    expect(calculateCardPower(session.state,'territory').value).toBe(2);
    const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());
    expect(restored.state.players[0]!.mana).toBe(8-paid!);
    expect(restored.state.abilityRuntime!.cardState.territory?.active).toBe(true);
    expect(calculateCardPower(restored.state,'territory').value).toBe(2);
    expect(cardManaCost(restored.state,'territory')).toBe(paid);
  });
  it('never charges mana or plays the card at round 1 with only 8 mana',()=>{
    const session=native(1);
    expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
    const candidates=[{type:'stage_attack_card',cardInstanceId:'territory'},{type:'stage_attack_card',cardInstanceId:'companion'},{type:'confirm_staged_attack'}] as const;
    const outcomes=candidates.map(c=>session.dispatchPlayerAction('p1',c));
    expect(outcomes.some(r=>!r.ok)).toBe(true);
    expect(session.state.players[0]!.mana).toBe(8);
    expect(session.state.cards.find(c=>c.instanceId==='territory')?.zone).toBe('skill');
  });
});

describe('authentic deployment and restore for the four Territory Creation copies',()=>{
 it.each(ids)('%s keeps the real paid attack active and rewards only its real owner Workshop deployment',key=>{
   const before=native(6,key);
   const execute=(m:typeof before,pid:string,c:Parameters<typeof m.dispatchPlayerAction>[1])=>{
     const r=m.dispatchPlayerAction(pid,c);
     expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
   };
   execute(before,'p1',{type:'skip_normal_move'});
   execute(before,'p1',{type:'stage_attack_card',cardInstanceId:'territory'});
   execute(before,'p1',{type:'stage_attack_card',cardInstanceId:'companion'});
   execute(before,'p1',{type:'confirm_staged_attack'});
   expect(before.state.players[0]!.mana).toBe(4);
   expect(calculateCardPower(before.state,'territory').value).toBe(2);
   advanceAbilityPhase(before.state,'round_end',6);
   advanceAbilityPhase(before.state,'advance',7);
   before.state.players.forEach(p=>{delete p.locationId;});
   before.state.round.prioritySeat=1;
   const snapshot=before.serializeSession();
   const abilityId=before.state.abilityRuntime!.pack.cards[before.state.cards.find(c=>c.instanceId==='territory')!.definitionId]!.abilities
      .find(a=>a.activation.trigger==='after_player_deployed_to_location')!.id;
   const receipts=(m:typeof before)=>m.state.abilityRuntime!.events.filter(e=>e.abilityId===abilityId&&e.sourceCardId==='territory');
   const other=restoreTrustedAuthoringFixtureSession(snapshot);
   execute(other,'p1',{type:'deploy_player',locationId:'shinto'});
   expect(receipts(other)).toHaveLength(0);
   other.state.round.prioritySeat=2;
   const prior={mana:other.state.players[0]!.mana,vp:other.state.players[0]!.vp};
   execute(other,'p2',{type:'deploy_player',locationId:'magic_workshop'});
   expect(other.state.players[0]).toMatchObject(prior);
   expect(receipts(other)).toHaveLength(0);
   const inactive=restoreTrustedAuthoringFixtureSession(snapshot);
   inactive.state.abilityRuntime!.cardState.territory!.active=false;
   execute(inactive,'p1',{type:'deploy_player',locationId:'magic_workshop'});
   expect(receipts(inactive)).toHaveLength(0);
   const m=restoreTrustedAuthoringFixtureSession(snapshot);
   expect(m.state.abilityRuntime!.cardState.territory).toMatchObject({active:true,faceDown:false});
   execute(m,'p1',{type:'deploy_player',locationId:'magic_workshop'});
   expect(m.state.abilityRuntime!.processedEvents.filter(id=>id==='deploy-location:7:p1')).toHaveLength(1);
   expect(m.state.players[0]!.mana-inactive.state.players[0]!.mana).toBe(1);
   expect(m.state.players[0]!.vp-inactive.state.players[0]!.vp).toBe(2);
   const restored=restoreTrustedAuthoringFixtureSession(m.serializeSession());
   expect(restored.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'magic_workshop'}).ok).toBe(false);
   expect(receipts(restored)).toEqual(receipts(m));
   expect(restored.state.players[0]).toMatchObject({mana:m.state.players[0]!.mana,vp:m.state.players[0]!.vp});
 });
});
