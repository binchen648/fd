import { expect, it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase, calculateCardPower, initializeActionTurns, unmodifiedPrintedAttackRank, classifyCardPlay, isDeferredAbilityRuntimeProvenanceValidForRestore } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { projectCurrentPlayerPowerBreakdowns, resolveBattlefield } from '../../src/core/combat-resolver';
import { hasCurrentAlteraOrbitalEntry, qualifiesAsBattleAttack } from '../../src/ability/battle-attack-eligibility';
import type { AbilityCommand } from '../../src/ability/types';

const HOWL = 'event.witch_on_the_holy_night.howl_at_moon';
const ALTERA = 'servant.altera.skill.sc-altera-1';
const TEAR = 'servant.altera.skill.sc-altera-2';
const GIL = 'servant.gil.skill.sc-gil-np';
type Session = ReturnType<typeof createPostOpeningSession>;
function send(m: Session, actor: string, command: AbilityCommand) {
  expect(m.dispatchPlayerAction(actor, command).ok, JSON.stringify({ actor, command })).toBe(true);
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

function placeHowl(m:Session) {
  const s=m.state; if(!s.eventDeck.includes(HOWL))s.eventDeck.unshift(HOWL);
  const token=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(r=>r.eventCardId===HOWL)!;
  expect(token).toBeDefined();
  moveEventRuleCandidates(s,s.abilityRuntime!.pack,[token.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
}
function setupOrbital() {
  const m=createPostOpeningSession({seed:20261230,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.altera','servant.gil','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans});
  board(m,1,'p1'); const s=m.state,r=s.abilityRuntime!;
  const sword=physical(m,'p1',ALTERA).instanceId, tear=physical(m,'p1',TEAR).instanceId;
  expect(classifyCardPlay(r.pack.cards[TEAR]).playKind).toBe('ability_only');
  nativePlay(m,'p1',sword);
  s.round.activePhase='battle';s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
  send(m,'p1',{type:'activate_ability',cardInstanceId:sword,abilityId:'sc-altera-1.place-tear'});
  drain(m);
  expect(s.cards.find(c=>c.instanceId===tear)?.zone).toBe('field');
  s.cards.find(c=>c.instanceId===sword)!.zone='skill'; s.abilityRuntime!.cardState[sword]!.active=false;
  expect(projectCurrentPlayerPowerBreakdowns(s,['p1','p2']).p1!.basePower).toBe(0);
  board(m,2,'p2'); return {m,s,tear};
}
it.each([['low', undefined, 4],['tie',GIL,15]] as const)('real placed Tear ranks against %s legal play',(_name,otherDef,printed)=>{
  const {m,s,tear}=setupOrbital();
  const chosen=s.cards.find(c=>c.ownerPlayerId==='p2' && ['deck','hand'].includes(c.zone) && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack' && s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower===printed);
  expect(otherDef===GIL||!!chosen, JSON.stringify(s.cards.filter(c=>c.ownerPlayerId==='p2'&&['deck','hand'].includes(c.zone)).map(c=>[c.definitionId,s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower]))).toBe(true);
  const other=otherDef===GIL?physical(m,'p2',otherDef).instanceId:drawFixture(m,'p2',chosen!.definitionId);
  nativePlay(m,'p2',other);
  placeHowl(m);
  expect(calculateCardPower(s,other,0,'shinto').value).toBe(printed*2); // not yet entered
  advanceAbilityPhase(s,'battle',2); drain(m);
  expect(s.cards.find(c=>c.instanceId===tear)?.zone).toBe('attack_area');
  expect(s.abilityRuntime!.events.filter(e=>e.type==='altera_orbital_strike_entered'&&e.cardInstanceId===tear&&e.details?.round==='2')).toHaveLength(1);
  expect([calculateCardPower(s,tear,0,'shinto').value,calculateCardPower(s,other,0,'shinto').value]).toEqual([30,printed===15?30:printed]);
  expect(unmodifiedPrintedAttackRank(s,s.cards.find(c=>c.instanceId===tear)!)).toBe(15);
  const battle=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)!;
  expect(battle.participantBreakdowns.find(p=>p.playerId==='p1')!.basePower).toBe(30);
  const tearPhysical=s.cards.find(c=>c.instanceId===tear)!;
  const face=s.abilityRuntime!.cardState[tear]!;
  expect(qualifiesAsBattleAttack(s,tearPhysical,'shinto',false)).toBe(true);
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
  expect(qualifiesAsBattleAttack(s,tearPhysical,'miyama_town',false)).toBe(false);
  face.faceDown=true;
  expect(qualifiesAsBattleAttack(s,tearPhysical,'shinto',false)).toBe(false);
  face.faceDown=false;
  face.active=false;
  expect(hasCurrentAlteraOrbitalEntry(s,tearPhysical,'shinto')).toBe(true);
  expect(qualifiesAsBattleAttack(s,tearPhysical,'shinto',false)).toBe(false);
  face.active=true;
  const witness=s.abilityRuntime!.events.find(e=>e.type==='altera_orbital_strike_entered'&&e.cardInstanceId===tear)!;
  witness.sourceCardId='wrong-source';
  expect(hasCurrentAlteraOrbitalEntry(s,tearPhysical,'shinto')).toBe(false);
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(false);
  expect(qualifiesAsBattleAttack(s,tearPhysical,'shinto',false)).toBe(false);
  expect(calculateCardPower(s,other,0,'shinto').value).toBe(printed*2);
});