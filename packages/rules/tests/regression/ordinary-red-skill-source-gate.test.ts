import { describe, expect, it } from 'vitest';
import {
  advanceAbilityPhase, collectTriggeredAbilities, getLegalActions, initializeActionTurns, processAbilityEvent,
} from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { definitionResourceBindingRuntimeValidForRestore } from '../../src/ability/definition-resource-binding-capability';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { applyBattleScoring } from '../../src/core/scoring-resolver';
import type { AbilityEvent } from '../../src/ability/types';
import {
  createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants, type Session,
} from '../acceptance/seven-roster-test-helpers';

let nextScope=0;
const contexts=new WeakMap<Session,{persistenceSecret:string;persistenceScope:string}>();
function restore(session:Session) {
  const auth=contexts.get(session)!;
  const restored=restoreMatchSession(session.serializeSession(),auth);
  contexts.set(restored,auth);
  return restored;
}
const flute = 'servant.astolfo.skill.sc-astolfo-1';
const fluteAbility = 'panic-flute-close-to-one';
const release = 'servant.astolfo.skill.sc-astolfo-3';
function setup(masters = ['master.kayneth', ...referenceSevenMasters.slice(1)], servants = ['servant.astolfo', ...referenceSevenServants.slice(1)]) {
  const auth = { persistenceSecret:'fb2-49-persistence-secret:' + '1'.repeat(64),
    persistenceScope:'fb2-49-persistence-scope:' + (++nextScope).toString(16).padStart(64,'0') };
  const session = createPostOpeningSession({ ...auth, seed: 2026122601, humanPlayerIds: humans,
    preserveRosterOrder: true, startingMasterIds: masters, startingServantIds: servants });
  contexts.set(session,auth);
  const s = session.state;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.currentSituationCardId='situation.turning_point';
  Object.assign(s.modeState!, { closedLocations: [], terrainAssignments: {} });
  refreshDerivedCardPlayForbids(s);
  for (const p of s.players) {
    p.locationId = ['p1','p2'].includes(p.id) ? 'miyama_town' : 'recon';
    p.mana = 12;
    s.abilityRuntime!.manaCaps[p.id] = 12;
  }
  setPhase(session,'action','p1');
  initializeActionTurns(s);
  return session;
}
function setPhase(session: Session, phase: 'action'|'battle', who: string) {
  const s=session.state;
  s.round.activePhase = phase;
  s.round.prioritySeat = s.players.find(p=>p.id===who)!.seat;
}
const sourceId = (session:Session, definitionId:string, owner='p1') =>
  session.state.cards.find(c=>c.ownerPlayerId===owner && c.definitionId===definitionId)!.instanceId;
function send(session:Session, actor:string, action: Parameters<Session['dispatchPlayerAction']>[1]) {
  const result=session.dispatchPlayerAction(actor,action);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}
function play(session:Session, actor:string, source?:string) {
  setPhase(session,'action',actor);
  send(session,actor,{type:'skip_normal_move'});
  if(source) send(session,actor,{type:'stage_attack_card',cardInstanceId:source,faceDown:false});
  const available=()=>getLegalActions(session.state,actor).find(a=>a.type==='stage_attack_card' &&
    !a.faceDown && session.state.cards.some(c=>c.instanceId===a.cardInstanceId && c.zone==='hand' &&
      session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'));
  const first=available();
  expect(first).toBeDefined(); send(session,actor,first!);
  if(!source) {const second=available();expect(second).toBeDefined();send(session,actor,second!);}
  send(session,actor,{type:'confirm_staged_attack'});
}
const cleanup=(session:Session)=>(session as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
function hasFlute(session:Session,id:string) {
  return session.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===id&&a.abilityId===fluteAbility);
}
function forbidFlute(session:Session,id:string) {
  setPhase(session,'battle','p1');
  expect(hasFlute(session,id)).toBe(false);
  const before=structuredClone(session.state);
  const rejected=session.dispatchPlayerAction('p1',{type:'activate_ability', cardInstanceId:id,abilityId:fluteAbility});
  expect(rejected.ok).toBe(false);
  expect(session.state).toEqual(before);
}
describe('ordinary playable red-skill ability source eligibility',()=>{
  it('does not make the ordinary flute usable just because the owner reveals the true name',()=>{
    const m=setup(), id=sourceId(m,flute);
    play(m,'p2');
    forbidFlute(m,id);
    play(m,'p1',sourceId(m,release));
    expect(m.state.abilityRuntime!.revealedServants).toContain('p1');
    forbidFlute(m,id);
  });
  it('accepts a real flute play, but rejects this physical source after real cleanup, both fresh and restored',()=>{
    const m=setup(), id=sourceId(m,flute);
    play(m,'p2'); play(m,'p1',id);
    setPhase(m,'battle','p1');
    expect(hasFlute(m,id)).toBe(true);
    expect(hasFlute(restore(m),id)).toBe(true);
    cleanup(m);
    expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
    expect(m.state.abilityRuntime!.cardState[id]).toMatchObject({active:false,faceDown:false,playedRound:m.state.round.roundNumber});
    forbidFlute(m,id);
    // The stored physical face remains public after a return and after a later round.
    advanceAbilityPhase(m.state,'action',m.state.round.roundNumber+1);
    initializeActionTurns(m.state);
    (m as unknown as {drawToHandLimit(state:typeof m.state,id:string):boolean}).drawToHandLimit(m.state,'p2');
    play(m,'p2');
    forbidFlute(m,id);
    const restored=restore(m);
    forbidFlute(restored,id);
  }, 15_000);
  it('actually opens the active flute effect after a signed restore and preserves the established opponent choice',()=>{
    const m=setup(),id=sourceId(m,flute);
    play(m,'p2');play(m,'p1',id);
    setPhase(m,'battle','p1');
    const active=restore(m);
    expect(hasFlute(active,id)).toBe(true);
    send(active,'p1',{type:'activate_ability',cardInstanceId:id,abilityId:fluteAbility});
    expect(active.state.abilityRuntime!.pendingOpponentCloseToOne?.length).toBeGreaterThan(0);
    const pending=restore(active);
    const d=pending.state.abilityRuntime!.pendingDecision!;
    expect(d.controllerId).toBe('p2');
    send(pending,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    expect(pending.state.abilityRuntime!.pendingOpponentCloseToOne?.length??0).toBe(0);
  }, 15_000);
  it('rejects inactive Caren winner rewards and settles an actual played ascension after a signed restore, preserving its historical shroud grant',()=>{
    const m=setup(['master.caren',...referenceSevenMasters.slice(1)],['servant.shakespeare',...referenceSevenServants.slice(1)]);
    send(m,'p1',{type:'activate_ability',cardInstanceId:sourceId(m,'servant.shakespeare.skill.sc-shakespeare-2'),abilityId:'sc-shakespeare-2.role-reversal'});
    const id=sourceId(m,'master.caren.skill.ascension');
    const shroud=m.state.cards.find(c=>c.definitionId==='master.caren.skill.s3')!;
    expect(shroud).toMatchObject({zone:'skill',generatedBy:id});
    const ability='caren.ascension.love-mark';
    const event:AbilityEvent={id:'source-gate:unplayed',type:'after_battle_result_determined',
      battlefieldId:'miyama_town',battleParticipantIds:['p1','p2'],battleResult:{winners:['p2'],loserIds:['p1']}};
    setPhase(m,'battle','p1');
    expect(collectTriggeredAbilities(m.state,event)).not.toContainEqual({cardInstanceId:id,abilityId:ability,controllerId:'p1'});
    play(m,'p2'); play(m,'p1',id);
    setPhase(m,'battle','p1');
    const restored=restore(m);
    const s=restored.state;
    expect(definitionResourceBindingRuntimeValidForRestore(s)).toBe(true);
    // A separately restored, legitimately played copy is returned by actual
    // round cleanup. Historical provision remains, but no new reward may fire.
    const returned=restore(m);
    cleanup(returned);
    expect(returned.state.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
    const returnedAfterRestore=restore(returned);
    expect(definitionResourceBindingRuntimeValidForRestore(returnedAfterRestore.state)).toBe(true);
    expect(returnedAfterRestore.state.cards.some(c=>c.instanceId===shroud.instanceId)).toBe(true);
    expect(collectTriggeredAbilities(returnedAfterRestore.state,event)).not.toContainEqual({
      cardInstanceId:id,abilityId:ability,controllerId:'p1',
    });
    for (const forged of ['producer','receipt','play','shroud']) {
      const copy=structuredClone(s),r=copy.abilityRuntime!;
      if(forged==='producer') delete copy.cards.find(c=>c.instanceId===id)!.generatedBy;
      if(forged==='receipt') r.events=r.events.filter(e=>!(e.type==='card_created' && e.cardInstanceId===id));
      if(forged==='play') r.attackPlayFacts=r.attackPlayFacts?.filter(e=>e.instanceId!==id);
      if(forged==='shroud') copy.cards=copy.cards.filter(c=>c.instanceId!==shroud.instanceId);
      expect(definitionResourceBindingRuntimeValidForRestore(copy),forged).toBe(false);
    }
    // Real resolver/scorer determines the opponent's victory, no fixture
    // contributor row is passed to it. The bonus is not part of base scoring.
    s.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p2=20;
    Object.assign(s,resolveBattlefield(s,{battlefieldId:'miyama_town'}).nextState);
    const battle=s.battleResults.at(-1)!;
    expect(battle.winnerPlayerIds).toEqual(['p2']);
    Object.assign(s,applyBattleScoring(s).nextState);
    const before=s.players.find(p=>p.id==='p2')!.vp;
    const battlePhaseResolutionId='battle-phase:'+s.round.roundNumber;
    const battleId=battlePhaseResolutionId+':battle:miyama_town:1',resultId=battleId+':result';
    const actual:AbilityEvent={...event,id:resultId,resultId,battlePhaseResolutionId,battleId,
      battleParticipantPowers:Object.fromEntries(battle.participantBreakdowns!.map(p=>[p.playerId,p.effectivePower])),
      battleParticipantIds:battle.participantBreakdowns!.map(p=>p.playerId),
      battleResult:{winners:battle.winnerPlayerIds,loserIds:['p1']}};
    expect(collectTriggeredAbilities(s,actual)).toContainEqual({cardInstanceId:id,abilityId:ability,controllerId:'p1'});
    const eventStart=s.abilityRuntime!.events.length;
    const carenBefore={vp:s.players.find(p=>p.id==='p1')!.vp,mana:s.players.find(p=>p.id==='p1')!.mana};
    processAbilityEvent(s,actual);
    // The same real Caren also holds her innate VP conversion. The authored
    // Love Mark grants 3, then that rule prevents 2 and awards them to Caren.
    expect(s.abilityRuntime!.events.slice(eventStart)).toContainEqual(expect.objectContaining({
      sourceCardId:id,abilityId:ability,playerId:'p2',delta:3,details:expect.objectContaining({vpVisibleDelta:'1'}),
    }));
    expect(s.players.find(p=>p.id==='p2')!.vp-before).toBe(1);
    expect(s.players.find(p=>p.id==='p1')!.vp-carenBefore.vp).toBe(2);
    expect(carenBefore.mana-s.players.find(p=>p.id==='p1')!.mana).toBe(2);
    cleanup(restored);
    expect(collectTriggeredAbilities(s,{...actual,id:'source-gate:closed'})).not.toContainEqual({cardInstanceId:id,abilityId:ability,controllerId:'p1'});
    expect(s.cards.some(c=>c.instanceId===shroud.instanceId)).toBe(true);
  }, 15_000);
  it.each(['display-only','face-up-closed','dark-history','prior-round'] as const)('Sion real New Chaldea provision: %s',mode=>{
    const m=setup(['master.sion',...referenceSevenMasters.slice(1)],['servant.shakespeare',...referenceSevenServants.slice(1)]);
    const s=m.state;
    const unlock=sourceId(m,'servant.shakespeare.skill.sc-shakespeare-2');
    // Same bounded opening-cover fixture as the existing production admission
    // regression; the actual ascension display and all provision writes below
    // still run through the formal Shakespeare dispatch.
    for(const [schoolId,cs] of Object.entries(s.abilityRuntime!.cardState)) {
      if(cs.trainingCover?.coveredInstanceId===unlock) {
        delete cs.trainingCover;
        const school=s.cards.find(c=>c.instanceId===schoolId);
        if(school) school.zone='removed_from_game';
      }
    }
    send(m,'p1',{type:'activate_ability',cardInstanceId:unlock,abilityId:'sc-shakespeare-2.role-reversal'});
    const id=sourceId(m,'master.sion.skill.new-chaldea.independent-action');
    const ability='sion.new-chaldea.independent-action.2';
    expect(s.cards.find(c=>c.instanceId===id)).toMatchObject({zone:'skill',visibility:{scope:'public'}});
    expect(s.abilityRuntime!.cardState[id]).toMatchObject({active:false,faceDown:false,playedRound:s.round.roundNumber});
    expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===id)??false).toBe(false);
    if(mode!=='display-only') {
      play(m,'p1',id);
      cleanup(m);
      expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
      const fact=s.abilityRuntime!.attackPlayFacts!.find(f=>f.instanceId===id)!;
      expect(fact).toMatchObject({round:s.round.roundNumber,playerId:'p1',faceDown:false});
      if(mode==='dark-history') {
        // Bounded history-negative fixture: the printed independent attack
        // cannot legally be played dark; a later display must not rewrite its
        // established original play information.
        fact.faceDown=true;
      } else if(mode==='prior-round') {
        advanceAbilityPhase(s,'battle',s.round.roundNumber+1);
      }
    }
    // Process the normal fact-producing battle-result event through the rules
    // engine; the source is not used by a new manual ability here.
    setPhase(m,'battle','p1');
    s.players.find(p=>p.id==='p1')!.vp=20;
    const battlePhaseResolutionId='battle-phase:'+s.round.roundNumber;
    const battleId=battlePhaseResolutionId+':battle:miyama_town:1', resultId=battleId+':result';
    const event:AbilityEvent={id:resultId,resultId,battleId,battlePhaseResolutionId,
      type:'after_battle_result_determined',battlefieldId:'miyama_town',
      battleParticipantIds:['p1','p2'],battleResult:{winners:['p2'],loserIds:['p1']}};
    const from=s.abilityRuntime!.events.length;
    processAbilityEvent(s,event);
    const entries=s.abilityRuntime!.events.slice(from).filter(e=>e.sourceCardId===id&&e.abilityId===ability&&e.resource==='victory_points');
    if(mode==='face-up-closed') {
      expect(entries).toContainEqual(expect.objectContaining({playerId:'p1',delta:-5,unpreventable:true}));
      expect(s.players.find(p=>p.id==='p1')!.vp).toBe(15);
    } else {
      expect(entries).toEqual([]);
      expect(s.players.find(p=>p.id==='p1')!.vp).toBe(20);
    }
  }, 15_000);
  it('rejects a new flute use after retirement rather than treating its publicly known face as active',()=>{
    const m=setup(),id=sourceId(m,flute);
    play(m,'p2');play(m,'p1',id);
    const physical=m.state.cards.find(c=>c.instanceId===id)!;
    physical.zone='removed_from_game';
    m.state.abilityRuntime!.cardState[id]!.active=false;
    forbidFlute(m,id);
  });
});
