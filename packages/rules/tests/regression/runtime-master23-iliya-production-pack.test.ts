import { expect, it } from 'vitest';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, calculateCardPower, cardManaCost, initializeActionTurns } from '../../src/ability/interpreter';
import type { GameState } from '../../src/schema/game';

const ILIYA = 'master.iliya';
const SHAKESPEARE = 'servant.shakespeare';
const ASCENSION = ILIYA + '.skill.ascension';
const CUP = 'situation.heavens_cup';
const auth = { persistenceSecret: 'fd-iliya-actual-cup-admission', persistenceScope: 'iliya-local-22-cup' };
const masters = [ILIYA, 'master.sieg', 'master.araya', 'master.amakusa', 'master.bazett', 'master.kiritsugu', 'master.kayneth'];
const servants = [SHAKESPEARE, ...Object.entries(content.rules.decks)
  .filter(([id, deck]) => id !== SHAKESPEARE && deck.length === 12).slice(0, 6).map(([id]) => id)];
type Session = ReturnType<typeof createMatchSession>;
const actor = (session: Session) => session.state.players.find(p => p.masterCardId === ILIYA)!;
const outcome = (session: Session) => session.getClientProjection(actor(session).id).outcome;
function startHeaven(session: Session) {
  (session as unknown as { startRound(round: number, state: GameState, startingSeat: number): void })
    .startRound(11, session.state, 1);
  expect(session.state.currentSituationCardId).toBe(CUP);
}
function fixture(): Session {
  for (let i = 0; i < 7; i++) {
    const session = createMatchSession({ ...auth, seed: 72, startingMasterIds: masters,
      startingServantIds: [...servants.slice(i), ...servants.slice(0, i)],
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'] });
    if (actor(session).servantCardId !== SHAKESPEARE) continue;
    for (let j = 0; j < 35; j++) {
      const r = session.state.abilityRuntime!, d = r.pendingDecision, w = r.responseWindows[0];
      if (!d && !w) break;
      const result = d
        ? session.dispatchPlayerAction(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) })
        : session.dispatchPlayerAction(w!.controllerId, { type: 'decline_this_window', windowId: w!.id });
      expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
    }
    expect(session.state.players.map(p => p.masterCardId).sort()).toEqual([...masters].sort());
    return session;
  }
  throw new Error('No real Iliya/Shakespeare pairing');
}
function activate(session: Session) {
  const s = session.state, p = actor(session);
  s.round.activePhase = 'action';
  s.round.prioritySeat = p.seat;
  p.locationId = 'miyama_town';
  p.mana = 18;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.modeState = { ...s.modeState, cardPlayForbids: [], closedLocations: [],
    actionTurns: { version: 1, round: s.round.roundNumber, byPlayer: { [p.id]: { movement: 'skipped', regularPlay: 'pending' } } } };
  const skill = s.cards.find(c => c.ownerPlayerId === p.id && c.definitionId === SHAKESPEARE + '.skill.sc-shakespeare-2')!;
  const result = session.dispatchPlayerAction(p.id, { type: 'activate_ability', cardInstanceId: skill.instanceId,
    abilityId: 'sc-shakespeare-2.role-reversal' });
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}
it.each(['unlock-first', 'situation-first'])('ends the real seven-seat match with all live players first when %s', order => {
  const session = fixture();
  session.state.players.filter(p => p.id !== actor(session).id).slice(0, 3).forEach(p => { p.status = 'eliminated'; });
  expect(content.masters.filter(m => m.id === ILIYA)).toHaveLength(1);
  const winners = session.state.players.filter(p => p.status === 'active').sort((a,b) => a.seat-b.seat).map(p => p.id);
  if (order === 'unlock-first') {
    activate(session);
    expect(outcome(session)).toBeUndefined();
    startHeaven(session);
  } else {
    startHeaven(session);
    expect(outcome(session)).toBeUndefined();
    activate(session);
  }
  const result = { kind: 'co_winners', reason: 'iliya_heavens_cup', round: 11, winnerPlayerIds: winners };
  for (const p of session.state.players) {
    const view = session.getClientProjection(p.id);
    expect(view.outcome).toEqual(result);
    expect(view.view.legalActions).toEqual([]);
    expect(view.interactionWindows).toEqual([]);
    expect(view.finalRanking.find(row => row.playerId === p.id)?.rank === 1).toBe(winners.includes(p.id));
  }
  expect(session.serializeSession().logs.filter(log => log.type === 'final_scoring')).toHaveLength(1);
  expect(session.dispatchPlayerAction(winners[0]!, { type: 'pass' }).rejection?.code).toBe('match_complete');
  const restored = restoreMatchSession(session.serializeSession(), auth);
  expect(outcome(restored)).toEqual(result);
  expect(restored.runUntilHumanInputOrRoundEnd()).toBe('match_complete');
  expect(restored.serializeSession().logs.filter(log => log.type === 'final_scoring')).toHaveLength(1);
});
it.each(['hidden', 'face-down', 'eliminated', 'discard', 'false-authority', 'unpublished-situation', 'creation-only', 'missing-use', 'incomplete-effects', 'duplicate-effects', 'wrong-grant'])(
  'does not issue a co-win with %s authority', mode => {
    const session = fixture(), s = session.state, pid = actor(session).id;
    if (mode === 'false-authority') {
      const instanceId = 'master-ascension:' + pid + ':' + ASCENSION;
      const generatedBy = s.cards.find(c => c.ownerPlayerId === pid && c.definitionId === SHAKESPEARE + '.skill.sc-shakespeare-2')!.instanceId;
      s.cards.push({ instanceId, definitionId: ASCENSION, ownerPlayerId: pid, controllerPlayerId: pid,
        zone: 'skill', visibility: { scope: 'public' }, generatedBy });
      s.abilityRuntime!.cardState[instanceId] = { active: false, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    } else {
      activate(session);
      const src = s.cards.find(c => c.definitionId === ASCENSION)!;
      if (mode === 'hidden') src.visibility = { scope: 'owner_only', ownerPlayerId: pid };
      if (mode === 'face-down') s.abilityRuntime!.cardState[src.instanceId]!.faceDown = true;
      if (mode === 'eliminated') actor(session).status = 'eliminated';
      if (mode === 'discard') src.zone = 'discard';
      const r=s.abilityRuntime!;
      const complete=(e:typeof r.events[number])=>e.type==='effect_resolved'&&e.sourceCardId===src.instanceId&&e.abilityId==='iliya.third-magic';
      if (mode === 'creation-only') r.events=r.events.filter(e=>!complete(e));
      if (mode === 'missing-use') delete r.abilityUsage[src.instanceId+':iliya.third-magic'];
      if (mode === 'incomplete-effects') {
        const missing=r.events.findIndex(complete);
        expect(missing).toBeGreaterThanOrEqual(0);r.events.splice(missing,1);
      }
      if (mode === 'duplicate-effects') {
        const receipt=r.events.find(complete)!;expect(receipt).toBeDefined();r.events.push({...receipt});
      }
      if (mode === 'wrong-grant') {
        const creation=r.events.find(e=>e.type==='card_created'&&e.cardInstanceId===src.instanceId)!;
        creation.abilityId='forged-unlock';
      }
    }
    if (mode === 'unpublished-situation') s.currentSituationCardId = CUP;
    else startHeaven(session);
    expect(outcome(session)).toBeUndefined();
    expect(session.serializeSession().logs.filter(log => log.type === 'final_scoring')).toHaveLength(0);
  },
);

it('preserves actual completed Third Magic through Shakespeare departure and a signed restore',()=>{
  const session=fixture();activate(session);
  const s=session.state,pid=actor(session).id,src=s.cards.find(c=>c.definitionId===ASCENSION)!;
  expect(s.abilityRuntime!.abilityUsage[src.instanceId+':iliya.third-magic']).toBe(1);
  // Bounded replacement state: the original physical unlock producer has left,
  // but its previously completed native grant and immutable execution history persist.
  actor(session).servantCardId='servant.artoriac';
  s.cards.find(c=>c.instanceId===src.generatedBy)!.zone='removed_from_game';
  const restored=restoreMatchSession(session.serializeSession(),auth);
  startHeaven(restored);
  expect(outcome(restored)).toMatchObject({kind:'co_winners',reason:'iliya_heavens_cup'});
  expect(outcome(restoreMatchSession(restored.serializeSession(),auth))).toEqual(outcome(restored));
});

it.each([true,false])('uses the original Heavenly Garment and the real previous-round elimination (%s same field)', same => {
  const m = fixture(), s = m.state, pid = actor(m).id;
  const receipt = s.abilityRuntime!.events.find(e => e.type === 'mana_adjusted' && e.playerId === pid &&
    e.abilityId === 'iliya.homunculus.initial-mana');
  expect(receipt).toMatchObject({ before:4, after:6 });
  advanceAbilityPhase(s,'preparation',7);
  expect(s.cards.some(c => c.definitionId === ILIYA + '.skill.s4')).toBe(false);
  advanceAbilityPhase(s,'preparation',8);
  const cloth = s.cards.find(c => c.definitionId === ILIYA + '.skill.s4')!;
  expect(cloth).toMatchObject({ zone:'field', visibility:{scope:'public'} });
  expect(s.abilityRuntime!.cardState[cloth.instanceId]?.active).toBe(true);
  actor(m).vp=40;actor(m).locationId='miyama_town';
  const foes=s.players.filter(p=>p.id!==pid);
  for(const [i,foe] of foes.entries()){
    foe.vp=i<3?30-i:0;
    foe.locationId=(i===0 || same && (i===3 || i===4))?'miyama_town':'shinto';
  }
  s.round.activePhase='battle';s.eventPlacements=[];s.currentSituationModifiers=[];s.battleResults=[];
  for(let i=0;i<24&&s.round.activePhase==='battle';i++){
    (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    const rt=s.abilityRuntime!, d=rt.pendingDecision, w=rt.responseWindows[0];
    if(d)expect(m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}).ok).toBe(true);
    else if(w)expect(m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
  }
  expect(s.players.filter(p=>p.status==='eliminated')).toHaveLength(3);
  const before=actor(m).vp;
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect((restored as unknown as {startNextRound():boolean}).startNextRound()).toBe(true);
  expect(restored.state.round.roundNumber).toBe(9);
  expect(actor(restored).vp).toBe(before+(same?2:0));
  advanceAbilityPhase(restored.state,'round_start',9);
  expect(actor(restoreMatchSession(restored.serializeSession(),auth)).vp).toBe(before+(same?2:0));
});

it('only purges own strength and boosts own magic/special basic attacks on an actual ascension', () => {
  const m=fixture(),s=m.state,pid=actor(m).id;
  const attr=(id:string)=>s.abilityRuntime!.pack.cards[id]?.cardFace.attributes??[];
  const zones=['hand','deck','discard'] as const;
  const own=s.cards.filter(c=>c.ownerPlayerId===pid && attr(c.definitionId).includes('\u529b\u91cf')).slice(0,3);
  const foe=s.cards.find(c=>c.ownerPlayerId!==pid && attr(c.definitionId).includes('\u529b\u91cf'))!;
  const basic=(attrName:string)=>s.cards.find(c=>c.ownerPlayerId===pid &&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack' && attr(c.definitionId).includes(attrName))!;
  const bonuses=[basic('\u9b54\u672f'),basic('\u7279\u6b8a')];
  expect(own).toHaveLength(3);
  for(const [i,c] of own.entries()) { c.zone=zones[i]!;c.visibility={scope:'owner_only',ownerPlayerId:pid}; }
  const unaffected=[...bonuses,foe].map(c=>[c.instanceId,c.zone] as const);
  const before=bonuses.map(c=>calculateCardPower(s,c.instanceId).value);
  activate(m);
  for(const c of own)expect(s.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe('removed_from_game');
  for(const [id,zone] of unaffected)expect(s.cards.find(x=>x.instanceId===id)?.zone).toBe(zone);
  for(const [i,c] of bonuses.entries())expect(calculateCardPower(s,c.instanceId).value).toBe(before[i]!+2);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  advanceAbilityPhase(restored.state,'preparation',2);
  for(const [i,c] of bonuses.entries())expect(calculateCardPower(restored.state,c.instanceId).value).toBe(before[i]!+2);
});

it('quotes and really charges one less for Iliya attacks without awarding mana for face-up plays', () => {
  const m=fixture(),s=m.state,p=actor(m);
  p.locationId='miyama_town';p.mana=20;
  advanceAbilityPhase(s,'action');
  initializeActionTurns(s);s.round.prioritySeat=p.seat;
  s.modeState.actionTurns!.byPlayer[p.id]={movement:'skipped',regularPlay:'pending'};
  const basics=s.cards.filter(c=>c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone) &&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack' &&
    Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost)>0).slice(0,2);
  expect(basics).toHaveLength(2);
  const source=s.cards.find(c=>c.ownerPlayerId===p.id && c.definitionId===ILIYA+'.skill.s3')!;
  for(const card of basics){card.zone='hand';card.visibility={scope:'owner_only',ownerPlayerId:p.id};}
  let cost=0;
  for(const card of basics){
    const printed=Number(s.abilityRuntime!.pack.cards[card.definitionId]?.cardFace.cost);
    expect(cardManaCost(s,card.instanceId)).toBe(printed-1);
    cost+=printed-1;
    expect(m.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:card.instanceId}).ok).toBe(true);
  }
  expect(s.cards.find(c=>c.instanceId===source.instanceId)?.visibility.scope).toBe('owner_only');
  expect(m.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'}).ok).toBe(true);
  expect(actor(m).mana).toBe(20-cost);
  expect(s.cards.find(c=>c.instanceId===source.instanceId)?.visibility.scope).toBe('public');
  advanceAbilityPhase(s,'round_end');
  expect(actor(m).mana).toBe(20-cost);
});
