import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { advanceAbilityPhase, calculateCardPower, initializeAbilityRuntime, validKaynethVolumenWindow } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { hasTimedAttackRetention, KAYNETH_RETAIN_ATTACK } from '../../src/ability/timed-attack-retention';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const humanPlayerIds = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const KAYNETH_ASCENSION = 'master.kayneth.skill.ascension';
const TREASURY = 'servant.kinggil.skill.sc-kinggil-2';
const REBELLION = 'servant.mordred.skill.sc-mordred-2';
const FOREST = 'servant.jaguarman.skill.sc-jaguarman-2';
const WFD = 'servant.edison.skill.sc-edison-3';

type Session = ReturnType<typeof createMatchSession>;
function publicAttack(session: Session, instanceId: string, definitionId: string, ownerPlayerId = 'p1') {
  const state = session.state;
  state.cards.push({ instanceId, definitionId, ownerPlayerId, controllerPlayerId: ownerPlayerId,
    zone: 'attack_area', visibility: { scope: 'public' } });
  state.abilityRuntime!.cardState[instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 100 };
}

function setupGrantedRetention(definitionId: string) {
  const session = createMatchSession({ seed: 72, humanPlayerIds, restorePackKind: 'trusted_authoring_fixture' });
  const state = session.state;
  const player = state.players[0]!;
  player.masterCardId = 'master.kayneth';
  player.locationId = 'miyama_town';
  player.mana = 20;
  state.cards = [];
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  state.round.activePhase = 'action';
  state.round.prioritySeat = player.seat;
  state.modeState = { ...state.modeState, closedLocations: [], cardPlayForbids: [],
    actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

  // This is the exact executable clause from the partial ascension archive; the
  // full Kayneth candidate is not admitted to the production pack in this test.
  const { verification: _archiveVerification, ...candidate } = JSON.parse(readFileSync(
    'data/authoring-candidates/master-legacy-ascensions/master.kayneth.ascension.card.json', 'utf8',
  ));
  const loaded = loadAuthoringJson({ schemaVersion: 'fd-card-authoring-v1', id: 'master.kayneth', cards: [candidate] });
  expect(loaded.report).toEqual([]);
  const pack = state.abilityRuntime!.pack;
  delete state.abilityRuntime;
  initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards,
    [KAYNETH_ASCENSION]: { ...loaded.cards[KAYNETH_ASCENSION]!, ownerId: 'master.kayneth' },
  } });
  publicAttack(session, 'target', definitionId);
  state.cards.push(
    { instanceId: 'material', definitionId: 'basic.magecraft.3', ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'provider', definitionId: KAYNETH_ASCENSION, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'skill', visibility: { scope: 'public' } },
  );
  state.abilityRuntime!.cardState.provider = { active: false, faceDown: false, playedRound: 1, playedAtSequence: 90 };
  return session;
}

function send(session: Session, command: Parameters<Session['dispatchPlayerAction']>[1]) {
  const result = session.dispatchPlayerAction('p1', command);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}

describe('a retained physical attack survives expiry of its own temporary bonus', () => {
  it.each([
    { name: 'Treasury acquired attributes', definitionId: TREASURY, suffix: 'discard-attributes', basePower: 3, armedPower: 3 },
    { name: 'Treasury battle multiplier', definitionId: TREASURY, suffix: 'double-current-power', basePower: 3, armedPower: 6 },
    { name: 'Mordred mana-burst power', definitionId: REBELLION, suffix: 'mana-burst', basePower: 1, armedPower: 5 },
  ])('$name', ({ definitionId, suffix, basePower, armedPower }) => {
    const session = setupGrantedRetention(definitionId);
    const state = session.state;
    const physical = () => state.cards.find(card => card.instanceId === 'target')!;
    const attr = () => getEffectiveCardAttributes(state, 'target');
    const baseAttributes = attr();
    const power = () => calculateCardPower(state, 'target').value;
    expect(power()).toBe(basePower);
    if (suffix === 'double-current-power') {
      advanceAbilityPhase(state, 'battle', 1);
      state.round.prioritySeat = 1;
    }
    const abilityId = definitionId + '.' + suffix;
    send(session, { type: 'activate_ability', cardInstanceId: 'target', abilityId,
      ...(suffix === 'mana-burst' ? { variables: { X: 2 } } : {}) });
    expect(power()).toBe(armedPower);
    if (suffix === 'discard-attributes') expect(attr()).toHaveLength(baseAttributes.length + 1);
    expect(state.abilityRuntime!.ongoingEffects).toContainEqual(expect.objectContaining({
      sourceCardId: 'target', abilityId, expiresAtRound: 2, cleanup: 'expire_after_duration',
    }));

    advanceAbilityPhase(state, 'cleanup', 1);
    state.round.prioritySeat = 1;
    const window = state.abilityRuntime!.responseWindows.find(entry =>
      entry.choices.some(choice => choice.abilityId === KAYNETH_RETAIN_ATTACK));
    expect(window).toBeDefined();
    send(session, { type: 'resolve_response', windowId: window!.id, cardInstanceId: 'provider', abilityId: KAYNETH_RETAIN_ATTACK });
    const choice = state.abilityRuntime!.pendingDecision!;
    expect(choice.candidates).toContain('target');
    send(session, { type: 'choose_target', decisionId: choice.id, selectedIds: ['target'] });
    expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
    expect(physical().zone).toBe('attack_area');
    expect(hasTimedAttackRetention(state, physical())).toBe(true);

    advanceAbilityPhase(state, 'round_start', 2);
    expect(state.abilityRuntime!.ongoingEffects.some(effect => effect.sourceCardId === 'target' && effect.abilityId === abilityId)).toBe(false);
    expect(attr()).toEqual(baseAttributes);
    expect(power()).toBe(basePower);
    expect(physical()).toMatchObject({ zone: 'attack_area', visibility: { scope: 'public' } });
    expect(state.abilityRuntime!.cardState.target).toMatchObject({ active: true, faceDown: false, playedAtSequence: 100 });
    expect(hasTimedAttackRetention(state, physical())).toBe(true);
  });
});

describe('explicit battlefield source-card closure is independent of modifier expiry', () => {
  it.each([
    { name: 'Jaguarman alone', source: FOREST, rival: undefined, closes: false },
    { name: 'Jaguarman in opposed combat', source: FOREST, rival: 'basic.strength.3', closes: true },
    { name: 'Edison against a physical attack', source: WFD, rival: 'basic.strength.3', closes: false },
    { name: 'Edison against a magecraft attack', source: WFD, rival: 'basic.magecraft.3', closes: true },
  ])('$name', ({ source, rival, closes }) => {
    const session = createMatchSession({ seed: 72, humanPlayerIds, preserveRosterOrder: true,
      startingMasterIds: ['master.taiga','master.sion','master.ryuunosuke','master.maiya','master.kiritsugu','master.sieg','master.shinji'],
      startingServantIds: ['servant.morgan','servant.gil','servant.billy','servant.benkei','servant.sitonai','servant.kinggil','servant.shakespeare'] });
    const state = session.state;
    // Create a deterministic terminal fixture, with no unrelated opening responses.
    delete state.modeState!.roundOpening;
    delete state.modeState!.matchReveal;
    state.eventPlacements = [];
    state.currentSituationModifiers = [];
    for (const player of state.players) {
      if (player.id === 'p1' || (rival && player.id === 'p2')) player.locationId = 'miyama_town';
      else delete player.locationId;
    }
    publicAttack(session, 'target', source);
    if (rival) publicAttack(session, 'rival', rival, 'p2');
    state.abilityRuntime!.responseWindows = [];
    state.abilityRuntime!.hostRequests = [];
    delete state.abilityRuntime!.pendingDecision;
    state.round.activePhase = 'battle';

    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(state.cards.find(card => card.instanceId === 'target')?.zone).toBe(closes ? 'skill' : 'attack_area');
    expect(state.abilityRuntime!.cardState.target!.active).toBe(!closes);
  });
});

const kaynethAuth={persistenceSecret:'formal-kayneth-fluid-test',persistenceScope:'formal-kayneth-fluid-test'};
const KAYNETH_DRAW='kayneth.ascension.reveal-volumen';
function startFormalFluid(checkSasakiGate = false) {
 const room=createMatchSession({...kaynethAuth,seed:72,preserveRosterOrder:true,humanPlayerIds,
  startingMasterIds:['master.kayneth','master.bazett','master.kiritsugu','master.shinji','master.maiya','master.gatou','master.irisviel'],
  startingServantIds:['servant.shakespeare',checkSasakiGate?'servant.sasaki':'servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 const s=room.state;
 for(let i=0;i<50;i++){
  const {pendingDecision:d,responseWindows:[w]}=s.abilityRuntime!;
  if(!d&&!w)break;
  const out=d?room.dispatchPlayerCommand(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
    room.dispatchPlayerCommand(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
 }
 for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'magic_workshop';p.mana=12;}
 s.eventPlacements=[]; s.currentSituationModifiers=[];
 s.round.activePhase='action'; s.round.prioritySeat=1;
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],
  actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
 const provider=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 const unlock={type:'activate_ability' as const,cardInstanceId:provider.instanceId,abilityId:'sc-shakespeare-2.role-reversal'};
 if(checkSasakiGate){
  const hasOffer=()=>room.getClientProjection('p1').view.legalActions.some(a=>a.type==='activate_ability'&&
    a.cardInstanceId===provider.instanceId&&a.abilityId===unlock.abilityId);
  expect(hasOffer()).toBe(true);
  expect(room.dispatchPlayerCommand('p2',unlock).ok).toBe(false); // Only the physical source controller.
  s.round.activePhase='battle';
  expect(hasOffer()).toBe(false);
  expect(room.dispatchPlayerCommand('p1',unlock).ok).toBe(false); // Printed action-only.
  s.round.activePhase='action';
  const blade=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.sasaki.skill.sc-sasaki-2')!;
  expect(blade).toBeDefined(); // Exact formal physical card.
  blade.zone='attack_area';blade.visibility={scope:'public'};
  s.abilityRuntime!.cardState[blade.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  s.round.prioritySeat=2;
  const seal=room.dispatchPlayerCommand('p2',{type:'activate_ability',cardInstanceId:blade.instanceId,
   abilityId:'sc-sasaki-2.same-battlefield-silence'});
  expect(seal.ok,JSON.stringify(seal.rejection)).toBe(true);
  s.round.prioritySeat=1;
  expect(hasOffer()).toBe(false);
  expect(room.dispatchPlayerCommand('p1',unlock).ok).toBe(false);
  expect(s.cards.some(c=>c.ownerPlayerId==='p1'&&c.definitionId===KAYNETH_ASCENSION)).toBe(false);
  s.players.find(p=>p.id==='p2')!.locationId='shinto';
  expect(hasOffer()).toBe(true);
 }
 send(room,unlock);
 const asc=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===KAYNETH_ASCENSION)!;
 expect(asc).toBeDefined();
 return {room,asc};
}

it('opens formal Fluid Mechanics after Shakespeare and keeps each chosen attack through only the next round',()=>{
 const {room,asc}=startFormalFluid(true), s=room.state;
 const hand=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 expect(hand).toHaveLength(2);
 for(const c of hand) send(room,{type:'stage_attack_card',faceDown:false,cardInstanceId:c.instanceId});
 send(room,{type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'cleanup',s.round.roundNumber);s.round.prioritySeat=1;
 const w=s.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.abilityId===KAYNETH_RETAIN_ATTACK))!;
 expect(w).toBeDefined();
 expect(room.getClientProjection('spectator:fluid').view.responseWindow).toBeUndefined();
 const keep={type:'resolve_response' as const,windowId:w.id,cardInstanceId:asc.instanceId,abilityId:KAYNETH_RETAIN_ATTACK};
 expect(room.dispatchPlayerCommand('p2',keep).ok).toBe(false);
 expect(room.dispatchPlayerCommand('p1',{...keep,windowId:'stale-cleanup-window'}).ok).toBe(false);
 send(room,keep);
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual(expect.arrayContaining(hand.map(c=>c.instanceId)));
 send(room,{type:'choose_target',decisionId:d.id,selectedIds:hand.map(c=>c.instanceId)});
 expect(room.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 const restored=restoreMatchSession(room.serializeSession(),kaynethAuth);
 for(const c of hand) expect(restored.state.cards.find(next=>next.instanceId===c.instanceId)?.zone).toBe('attack_area');
 const round=restored.state.round.roundNumber;
 advanceAbilityPhase(restored.state,'round_start',round+1);
 for(const c of hand) expect(hasTimedAttackRetention(restored.state,restored.state.cards.find(next=>next.instanceId===c.instanceId)!)).toBe(true);
 advanceAbilityPhase(restored.state,'cleanup',round+1);restored.state.round.prioritySeat=1;
 expect(restored.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 for(const c of hand) expect(restored.state.cards.find(next=>next.instanceId===c.instanceId)?.zone).toBe('discard');
},25_000);

it('only a real servant-deck Volumen draw offers owner confirmation; signed restore and confirmation reveal once',()=>{
 const {room,asc}=startFormalFluid(),s=room.state;
 const alchemist=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.kayneth.skill.alchemist')!;
 send(room,{type:'activate_ability',cardInstanceId:alchemist.instanceId,abilityId:'alchemist.draw-volumen'});
 const drawn=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.definitionId.startsWith('master.kayneth.deck.volumen'))!;
 expect(drawn).toBeDefined();
 const window=(m:Session)=>m.state.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.abilityId===KAYNETH_DRAW));
 expect(window(room)).toBeUndefined(); // Independent Kayneth stock is not the servant deck.
 // Controlled future-round checkpoint: the same legal physical card has been recycled into the servant deck.
 const originalIndex=s.cards.findIndex(c=>c.instanceId===drawn.instanceId);
 s.cards.splice(originalIndex,1);
 drawn.zone='deck';
 drawn.visibility={scope:'hidden_until_trigger'};
 s.cards.unshift(drawn);
 s.round.activePhase='preparation';s.round.prioritySeat=1;
 const hand=(m:Session)=>m.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand');
 (room as unknown as {drawToHandLimit(state: Session['state'],playerId:string,limit:number):boolean})
  .drawToHandLimit(s,'p1',hand(room).length+1);
 expect(hand(room).some(c=>c.instanceId===drawn.instanceId)).toBe(true);
 const offer=window(room)!;
 expect(offer).toBeDefined();
 const restored=restoreMatchSession(room.serializeSession(),kaynethAuth);
 expect(window(restored)?.id).toBe(offer.id);
 const action={type:'resolve_response' as const,windowId:offer.id,cardInstanceId:asc.instanceId,abilityId:KAYNETH_DRAW};
 for(const viewer of ['p2','spectator:fluid']){
  expect(restored.getClientProjection(viewer).view.responseWindow).toBeUndefined();
  expect(JSON.stringify(restored.getClientProjection(viewer).view.exposedIntelByPlayer)).not.toContain(drawn.instanceId);
 }
 expect(restored.dispatchPlayerCommand('p2',action).ok).toBe(false);
 const before=hand(restored).length;
 send(restored,action);
 expect(hand(restored)).toHaveLength(before+1);
 for(const viewer of ['p1','p2','spectator:fluid'])
  expect(restored.getClientProjection(viewer).view.exposedIntelByPlayer?.p1).toContainEqual(expect.objectContaining({instanceId:drawn.instanceId,scope:'public'}));
 expect(restored.dispatchPlayerCommand('p1',action).ok).toBe(false);
},25_000);


it('resumes a real next-round opening after a declined Volumen, without reveal or a repeated initial draw',()=>{
 const {room}=startFormalFluid(),s=room.state;
 const alchemist=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.kayneth.skill.alchemist')!;
 send(room,{type:'activate_ability',cardInstanceId:alchemist.instanceId,abilityId:'alchemist.draw-volumen'});
 const volumen=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.definitionId.startsWith('master.kayneth.deck.volumen'))!;
 const index=s.cards.indexOf(volumen);
 s.cards.splice(index,1);volumen.zone='deck';volumen.visibility={scope:'hidden_until_trigger'};s.cards.unshift(volumen);
 const held=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand');
 for(const excess of held.slice(2)) {excess.zone='discard';excess.visibility={scope:'public'};}
 const round=s.round.roundNumber+1;
 delete s.modeState!.roundOpening;delete s.modeState!.actionTurns;delete s.modeState!.preparationUpkeepRound;
 (room as unknown as {startRound(r:number,state:Session['state'],seat:number):void}).startRound(round,s,1);
 const offer=s.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.abilityId===KAYNETH_DRAW))!;
 expect(offer).toBeDefined();
 expect(s.modeState!.roundOpening).toMatchObject({nextEvent:0,drawCursor:1});
 expect(validKaynethVolumenWindow(s,offer,true,1)).toBe(true);
 expect(validKaynethVolumenWindow(s,{...offer,controllerId:'p2'},false,1)).toBe(false);
 expect(validKaynethVolumenWindow(s,offer,false,2)).toBe(false);
 expect(validKaynethVolumenWindow(s,{...offer,event:{...offer.event,sourceCardId:'unrelated-card'}},false,1)).toBe(false);
 expect(room.getClientProjection('p1').view.legalActions.some(a=>a.type==='resolve_response'&&a.windowId===offer.id)).toBe(true);
 expect(room.getClientProjection('p2').view.responseWindow).toBeUndefined();
 const restored=restoreMatchSession(room.serializeSession(),kaynethAuth);
 expect(restored.state.modeState!.roundOpening).toMatchObject({nextEvent:0,drawCursor:1});
 send(restored,{type:'decline_this_window',windowId:offer.id});
 expect(restored.state.modeState!.roundOpening).not.toMatchObject({drawCursor:1});
 expect(restored.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')).toHaveLength(3);
 expect(restored.getClientProjection('p2').view.exposedIntelByPlayer?.p1??[]).not.toContainEqual(expect.objectContaining({instanceId:volumen.instanceId}));
 expect(restored.dispatchPlayerCommand('p1',{type:'decline_this_window',windowId:offer.id}).ok).toBe(false);
},25_000);
