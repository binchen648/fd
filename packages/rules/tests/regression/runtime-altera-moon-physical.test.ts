import { advanceAbilityPhase, initializeActionTurns, isDeferredAbilityRuntimeProvenanceValidForRestore, processAbilityEvent } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/index';
import { activeMoonMerge } from '../../src/ability/moon-merge';
import { isCivilizationRuinBattlefield, civilizationRuin } from '../../src/ability/altera-tear';
import { deriveGroupedBattleParticipantsFromState } from '../../src/core/combat-resolver';
import { expect, it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import type { AbilityCommand } from '../../src/ability/types';

const ALTERA = 'servant.altera.skill.sc-altera-1';
const TEAR = 'servant.altera.skill.sc-altera-2';
type Session = ReturnType<typeof createPostOpeningSession>;
function send(m: Session, actor: string, command: AbilityCommand) {
  const outcome=m.dispatchPlayerAction(actor,command);expect(outcome.ok,JSON.stringify({actor,command,rejection:outcome.rejection})).toBe(true);
}
function physical(m: Session, owner: string, definitionId: string) {
  const source = m.state.cards.find(c => c.ownerPlayerId === owner && c.definitionId === definitionId && ['skill', 'hand', 'deck'].includes(c.zone));
  expect(source, definitionId).toBeDefined();
  return source!;
}
function drawFixture(m: Session, owner: string, definitionId: string) {
  // Bound the already-dealt physical card's draw location, not its definition,
  // runtime effects, printed value, or formal play facts.
  const c = physical(m, owner, definitionId);
  expect(['hand', 'deck']).toContain(c.zone);
  c.zone = 'hand'; c.visibility = { scope: 'owner_only', ownerPlayerId: owner };
  return c.instanceId;
}
function drain(m: Session) {
  for (let i = 0; i < 30; i++) {
    const r = m.state.abilityRuntime!, d = r.pendingDecision, w = r.responseWindows[0];
    if (d) send(m, d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) });
    else if (w) {
      send(m, w.controllerId, { type: 'decline_this_window', windowId: w.id });
    } else return;
  }
  throw Error('unsettled native interaction');
}
function board(m: Session, round: number, actor: string) {
  const s = m.state;
  advanceAbilityPhase(s, 'action', round);
  s.round.prioritySeat = s.players.find(p => p.id === actor)!.seat;
  s.eventPlacements = []; s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], terrainAssignments: {} });
  for (const p of s.players) Object.assign(p, { mana: 25, locationId: p.id === 'p1' || p.id === 'p2' ? 'shinto' : 'magic_workshop' });
  initializeActionTurns(s);
  drain(m);
}
function nativePlay(m: Session, actor: string, source: string, skipMove = true) {
  const s=m.state;
  s.round.prioritySeat = s.players.find(p => p.id === actor)!.seat;
  const supplement=s.cards.find(c=>c.ownerPlayerId===actor && c.instanceId!==source && ['hand','deck'].includes(c.zone) && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack');
  expect(supplement).toBeDefined();
  supplement!.zone='hand'; supplement!.visibility={scope:'owner_only',ownerPlayerId:actor};
  if(skipMove)send(m, actor, { type: 'skip_normal_move' });
  send(m, actor, { type: 'stage_attack_card', cardInstanceId: source, faceDown: false });
  const dark = m.getPlayerView(actor).legalActions.find(a => a.type === 'stage_attack_card' && a.faceDown &&
    a.cardInstanceId===supplement!.instanceId);
  expect(dark).toBeDefined();
  send(m, actor, dark! as AbilityCommand);
  send(m, actor, { type: 'confirm_staged_attack' });
  drain(m);
  expect(s.abilityRuntime!.attackPlayFacts?.filter(f => f.instanceId === source && f.playerId === actor &&
    f.round === s.round.roundNumber && !f.faceDown)).toHaveLength(1);
}

function moveWithSpell(m: Session, actor: string, destination: string) {
  const s=m.state; s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
  const source=s.cards.find(c=>c.controllerPlayerId===actor&&c.definitionId.endsWith('.command-spell'))!;
  send(m,actor,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'command-spell.free-move'});
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.candidates,JSON.stringify({events:s.eventPlacements,loc:s.players.map(p=>[p.id,p.locationId]),closed:s.modeState?.closedLocations})).toContain(destination);
  send(m,actor,{type:'choose_target',decisionId:d.id,selectedIds:[destination]});
  expect(s.players.find(p=>p.id===actor)!.locationId).toBe(destination);
}

it.each([false,true])('real placed Moon Tear survives C.C.C. grouping and replaces only its physical event (closed=%s)',closed=>{
  let m=createPostOpeningSession({seed:20261230,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.altera','servant.bb','servant.astolfo','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans});
  board(m,1,'p2');const s=m.state,r=s.abilityRuntime!;
  // Use an actual non-movement-lock event as the top of the ordinary deck.
  const safe='event.witch_on_the_holy_night.clock_tower';
  expect(s.eventDeck).toContain(safe);s.eventDeck=s.eventDeck.filter(id=>id!==safe);s.eventDeck.unshift(safe);
  const bb1=physical(m,'p2','servant.bb.skill.sc-bb-1').instanceId;
  send(m,'p2',{type:'activate_ability',cardInstanceId:bb1,abilityId:'sc-bb-1.move-to-moon'});
  const enable=s.abilityRuntime!.pendingDecision!;
  expect(enable.candidates).toContain('moon_holy_grail');
  send(m,'p2',{type:'choose_target',decisionId:enable.id,selectedIds:['moon_holy_grail']});
  drain(m);
  expect(s.locationConfig!.enabledLocationIds).toContain('moon_holy_grail');
  moveWithSpell(m,'p1','moon_holy_grail');
  const sword=physical(m,'p1',ALTERA).instanceId, tear=physical(m,'p1',TEAR).instanceId;
  nativePlay(m,'p1',sword);
  advanceAbilityPhase(s,'battle',1);drain(m);
  s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
  send(m,'p1',{type:'activate_ability',cardInstanceId:sword,abilityId:'sc-altera-1.place-tear'});
  drain(m);
  expect(s.cards.find(c=>c.instanceId===tear)?.zone).toBe('field');
  expect(s.abilityRuntime!.cardState[tear]!.boardLocationId).toBe('moon_holy_grail');
  // Establish the next-round action boundary, retaining physical Moon placement.
  s.cards.find(c=>c.instanceId===sword)!.zone='skill';s.abilityRuntime!.cardState[sword]!.active=false;
  advanceAbilityPhase(s,'advance',2);drain(m);
  for(const p of s.players)p.mana=25;
  // Normal round-end clears prior physical deployment before next advance.
  for(const p of s.players.filter(p=>p.id==='p1'||p.id==='p2'))delete p.locationId;
  Object.assign(s.modeState!,{terrainAssignments:{}});
  s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
  send(m,'p1',{type:'deploy_player',locationId:'moon_holy_grail',terrainBid:0});
  s.round.prioritySeat=s.players.find(p=>p.id==='p2')!.seat;
  send(m,'p2',{type:'deploy_player',locationId:'shinto',terrainBid:0});
  expect(s.players.find(p=>p.id==='p2')!.locationId).toBe('shinto');
  if (closed) {
    const opponent=s.players.find(p=>p.id==='p3')!;delete opponent.locationId;
    s.round.prioritySeat=opponent.seat;
    send(m,'p3',{type:'deploy_player',locationId:'moon_holy_grail',terrainBid:0});
  }
  advanceAbilityPhase(s,'action',2);initializeActionTurns(s);drain(m);
  const token=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(e=>e.eventCardId==='event.witch_on_the_holy_night.blue_magic');
  expect(token).toBeDefined();
  moveEventRuleCandidates(s,s.abilityRuntime!.pack,[token!.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  expect(s.eventPlacements.some(e=>e.locationId==='shinto'&&e.eventCardId==='event.witch_on_the_holy_night.blue_magic')).toBe(true);
  expect(s.eventPlacements.some(e=>e.locationId==='moon_holy_grail')).toBe(true);
  const ccc=physical(m,'p2','servant.bb.skill.sc-bb-3').instanceId;
  nativePlay(m,'p2',ccc);
    const flute=physical(m,'p3','servant.astolfo.skill.sc-astolfo-1').instanceId;
  let kept='';let keptPower=0;
  if(closed){
    nativePlay(m,'p3',flute);
    const basic=m.state.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&
      m.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
    kept=drawFixture(m,'p1',basic.definitionId);
    keptPower=Number(s.abilityRuntime!.pack.cards[basic.definitionId]!.cardFace.basePower);
    nativePlay(m,'p1',kept);
  }
  expect(activeMoonMerge(s)?.other).toBe('shinto');
  expect(s.players.find(p=>p.id==='p1')!.locationId).toBe('moon_holy_grail');
  advanceAbilityPhase(s,'battle',2);drain(m);
  expect(s.cards.find(c=>c.instanceId===tear)?.zone).toBe('attack_area');
  expect(s.abilityRuntime!.events.filter(e=>e.type==='altera_orbital_strike_entered'&&e.cardInstanceId===tear&&e.details?.round==='2'&&e.details?.locationId==='moon_holy_grail')).toHaveLength(1);
  const participants=deriveGroupedBattleParticipantsFromState(s,'shinto');
  expect(participants.map(p=>p.playerId)).toEqual(expect.arrayContaining(['p1','p2']));
  expect(participants.find(p=>p.playerId==='p1')!.totalPower).toBeGreaterThanOrEqual(15);
  // The actual entry is anchored to Moon, not the grouped main-field ID.
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
  const wrong=structuredClone(s);
  wrong.abilityRuntime!.events.find(e=>e.type==='altera_orbital_strike_entered'&&e.cardInstanceId===tear)!.details!.locationId='shinto';
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(wrong)).toBe(false);
  if(closed){
    s.round.prioritySeat=s.players.find(p=>p.id==='p3')!.seat;
    send(m,'p3',{type:'activate_ability',cardInstanceId:flute,abilityId:'panic-flute-close-to-one'});
    const decision=s.abilityRuntime!.pendingDecision!;
    expect(decision.controllerId).toBe('p1');expect(decision.candidates).toEqual(expect.arrayContaining([kept,tear]));
    send(m,'p1',{type:'choose_target',decisionId:decision.id,selectedIds:[kept]});drain(m);
    expect(s.cards.find(c=>c.instanceId===tear)?.zone).toBe('skill');
    expect(s.abilityRuntime!.cardState[tear]!.active).toBe(false);
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
    const wrongClosed=structuredClone(s);
    wrongClosed.abilityRuntime!.events.find(e=>e.type==='altera_orbital_strike_entered'&&e.cardInstanceId===tear)!.details!.locationId='shinto';
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(wrongClosed)).toBe(false);
    m=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),{restorePackKind:'production_executable'});
    expect(m.state.cards.find(c=>c.instanceId===tear)?.zone).toBe('skill');
  }
  const originalShinto=m.state.eventPlacements.filter(e=>e.locationId==='shinto').map(e=>e.eventCardId);
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();drain(m);
  // Round-end retires battleResults; the actual committed public battle log retains this result.
  const result=[...m.state.log].reverse().find(l=>l.type==='battle_resolved'&&l.message==='battlefield:shinto')!;
  if(closed){
    expect(result.payload).toMatchObject({eventVpPool:5,competitionVpPool:6,
      participantBreakdowns:expect.arrayContaining([expect.objectContaining({playerId:'p1',basePower:keptPower})])});
    expect(result.payload?.winnerPlayerId).not.toBe('p1');
  } else {
    expect(result.payload).toMatchObject({winnerPlayerId:'p1',eventVpPool:5,competitionVpPool:6,
      participantBreakdowns:expect.arrayContaining([
        expect.objectContaining({playerId:'p1',basePower:15,effectivePower:19}),
        expect.objectContaining({playerId:'p2',basePower:8,effectivePower:13}),
      ])});
    expect([...m.state.log].reverse().find(l=>l.type==='battle_scored'&&l.message==='scored:shinto')?.payload).toMatchObject({
      scoringBreakdown:[expect.objectContaining({playerId:'p1',vpDelta:11})]});
  }
  expect(m.state.cards.find(c=>c.instanceId===tear)?.zone).toBe('removed_from_game');
  expect(isCivilizationRuinBattlefield(m.state,'moon_holy_grail')).toBe(true);
  expect(isCivilizationRuinBattlefield(m.state,'shinto')).toBe(false);
  const installs=m.state.abilityRuntime!.events.filter(e=>e.type==='altera_civilization_ruin_installed'&&e.sourceCardId===tear);
  expect(installs).toHaveLength(1);
  expect(installs[0]!.details?.locationId).toBe('moon_holy_grail');
  expect(civilizationRuin(installs[0]!.details!.eventCardId)).toBeDefined();
  // Normal round cleanup retires all event placements, including ruins to their dedicated pile.
  // The public replacement receipt proves the original main-field event was not replaced.
  const rows=m.projectToClientState('spectator:journal').logs.filter(l=>l.type==='public_board_change')
    .flatMap(l=>l.payload?.tableJournal as Array<Record<string,unknown>>??[]);
  expect(rows.filter(row=>row.actor==='p1'&&row.change==='event_removed')).toEqual([
    expect.objectContaining({locationId:'moon_holy_grail'})]);
  expect(rows.filter(row=>row.actor==='p1'&&row.change==='event_placed')).toEqual([
    expect.objectContaining({locationId:'moon_holy_grail',eventName:expect.any(String)})]);
  expect(originalShinto).toEqual(['event.witch_on_the_holy_night.blue_magic']);
  expect(m.state.eventDiscardPile?.some(e=>e.eventCardId===originalShinto[0])||m.state.eventDeck.includes(originalShinto[0]!)).toBe(true);
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),{restorePackKind:'production_executable'});
  expect(restored.state.cards.find(c=>c.instanceId===tear)?.zone).toBe('removed_from_game');
  expect(isCivilizationRuinBattlefield(restored.state,'moon_holy_grail')).toBe(true);
  expect(isCivilizationRuinBattlefield(restored.state,'shinto')).toBe(false);
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='altera_civilization_ruin_installed'&&e.sourceCardId===tear)).toEqual(installs);
  const phaseId='battle-phase:2';
  processAbilityEvent(restored.state,{id:phaseId+':after_battle_ended',type:'after_battle_ended',battlePhaseResolutionId:phaseId});
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='altera_civilization_ruin_installed'&&e.sourceCardId===tear)).toEqual(installs);
});
