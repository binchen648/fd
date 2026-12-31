import { advanceAbilityPhase, initializeActionTurns, isDeferredAbilityRuntimeProvenanceValidForRestore } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/index';
import { isCivilizationRuinBattlefield, civilizationRuin } from '../../src/ability/altera-tear';
import { ALTERA_TEAR_RELOCATED, hasCurrentAlteraOrbitalEntry, qualifiesAsBattleAttack, validAlteraRelocationHistory, readAlteraPlacementAnchor } from '../../src/ability/battle-attack-eligibility';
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


const auth={persistenceSecret:'fb2-49-persistence-secret:'+'4'.repeat(64),persistenceScope:'fb2-49-persistence-scope:'+'5'.repeat(64)};
const signed=(m:Session)=>restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);
const cardBy=(m:Session,id:string)=>m.state.cards.find(c=>c.instanceId===id)!;
const rows=(m:Session,kind:string,tear:string)=>m.state.abilityRuntime!.events.filter(e=>e.type===kind&&e.cardInstanceId===tear);
const placementCommand=(sword:string)=>({type:'activate_ability' as const,cardInstanceId:sword,abilityId:'sc-altera-1.place-tear'});
function firstPlacement(){
  const m=createPostOpeningSession({...auth,seed:20261230,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.altera','servant.bb','servant.astolfo','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans});
  board(m,1,'p1');const s=m.state;
  for(const p of s.players.filter(p=>p.id==='p1'||p.id==='p2'))p.locationId='miyama_town';
  const sword=physical(m,'p1',ALTERA).instanceId,tear=physical(m,'p1',TEAR).instanceId;
  nativePlay(m,'p1',sword);advanceAbilityPhase(s,'battle',1);drain(m);s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
  send(m,'p1',placementCommand(sword));drain(m);
  expect(cardBy(m,tear).zone).toBe('field');
  expect(s.abilityRuntime!.cardState[tear]).toMatchObject({playedRound:1,boardLocationId:'miyama_town'});
  expect(rows(m,'altera_orbital_strike_entered',tear)).toHaveLength(0);
  expect(rows(m,'card_placed',tear)).toHaveLength(1);
  expect(rows(m,ALTERA_TEAR_RELOCATED,tear)).toHaveLength(0);
  expect(m.dispatchPlayerAction('p1',placementCommand(sword)).ok).toBe(false);
  expect(readAlteraPlacementAnchor(s,cardBy(m,tear))).toMatchObject({placedRound:1,locationId:'miyama_town'});
  expect(validAlteraRelocationHistory(s)).toBe(true);
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
  return {m,sword,tear};
}
function priorRoundTear(closeCase=false){
  let {m,sword,tear}=firstPlacement();
  m=signed(m); // old-format placement history requires no new proof
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();drain(m);
  expect(cardBy(m,tear).zone).toBe('field');
  expect(cardBy(m,sword).zone).toBe('skill');
  board(m,2,'p1');const s=m.state;
  expect(s.players.find(p=>p.id==='p1')!.locationId).toBe('shinto');
  nativePlay(m,'p1',sword);
  let flute:string|undefined;
  if(closeCase){
    s.players.find(p=>p.id==='p3')!.locationId='shinto';
    flute=physical(m,'p3','servant.astolfo.skill.sc-astolfo-1').instanceId;
    nativePlay(m,'p3',flute);
  }
  advanceAbilityPhase(s,'battle',2);drain(m);s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
  expect(s.abilityRuntime!.cardState[tear]).toMatchObject({playedRound:1,boardLocationId:'miyama_town'});
  expect(cardBy(m,tear).zone).toBe('field');
  expect(rows(m,'altera_orbital_strike_entered',tear)).toHaveLength(0);
  return {m,sword,tear,flute};
}
function committedRelocation(closeCase=false){
  const {m,sword,tear,flute}=priorRoundTear(closeCase), command=placementCommand(sword),s=m.state;
  const mana=s.players.find(p=>p.id==='p1')!.mana;
  expect(m.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===sword&&a.abilityId===command.abilityId)).toBe(true);
  send(m,'p1',command);drain(m);
  expect(cardBy(m,tear).zone).toBe('attack_area');
  expect(m.state.abilityRuntime!.cardState[tear]).toMatchObject({playedRound:1,boardLocationId:'shinto'});
  expect(m.state.players.find(p=>p.id==='p1')!.mana).toBe(mana);
  expect(m.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===tear)).toBe(false);
  expect(rows(m,'card_placed',tear)).toHaveLength(1);
  expect(rows(m,ALTERA_TEAR_RELOCATED,tear)).toMatchObject([{playerId:'p1',sourceCardId:sword,roundNumber:2,details:{placedRound:'1',fromLocationId:'miyama_town',locationId:'shinto'}}]);
  expect(rows(m,'altera_orbital_strike_entered',tear)).toMatchObject([{details:{round:'2',locationId:'shinto'}}]);
  expect(m.state.abilityRuntime!.revealedServants).toContain('p1');
  expect(qualifiesAsBattleAttack(m.state,cardBy(m,tear),'shinto',false)).toBe(true);
  expect(qualifiesAsBattleAttack(m.state,cardBy(m,tear),'miyama_town',false)).toBe(false);
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(m.state)).toBe(true);
  expect(validAlteraRelocationHistory(m.state)).toBe(true);
  expect(m.dispatchPlayerAction('p1',command).ok).toBe(false);
  expect(rows(m,'altera_orbital_strike_entered',tear)).toHaveLength(1);
  return {m,sword,tear,flute};
}

it.each([false,true])('prior physical Tear relocates to Shinto, joins once, restores and replaces only its actual event (closed=%s)',closed=>{
  let {m,sword,tear,flute}=committedRelocation(closed);
  m=signed(m); // new relocation and attack history survive actual signed restore
  expect(hasCurrentAlteraOrbitalEntry(m.state,cardBy(m,tear),'shinto')).toBe(true);
  if(closed){
    m.state.round.prioritySeat=m.state.players.find(p=>p.id==='p3')!.seat;
    send(m,'p3',{type:'activate_ability',cardInstanceId:flute!,abilityId:'panic-flute-close-to-one'});
    const d=m.state.abilityRuntime!.pendingDecision!;
    expect(d.controllerId).toBe('p1');expect(d.candidates).toEqual(expect.arrayContaining([sword,tear]));
    send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[sword]});drain(m);
    expect(cardBy(m,tear).zone).toBe('skill');
    expect(m.state.abilityRuntime!.cardState[tear]!.active).toBe(false);
    m.state.round.prioritySeat=m.state.players.find(p=>p.id==='p1')!.seat;
    expect(m.dispatchPlayerAction('p1',placementCommand(sword)).ok).toBe(false);
    m=signed(m);expect(hasCurrentAlteraOrbitalEntry(m.state,cardBy(m,tear),'shinto')).toBe(true);
  }
  const s=m.state;
  const original=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).slice(0,2);
  expect(original).toHaveLength(2);
  moveEventRuleCandidates(s,s.abilityRuntime!.pack,[original[0]!.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'});
  const fresh=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(e=>e.eventCardId===original[1]!.eventCardId);
  expect(fresh).toBeDefined();
  moveEventRuleCandidates(s,s.abilityRuntime!.pack,[fresh!.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  expect(s.eventPlacements.find(e=>e.locationId==='shinto')?.eventCardId).toBe(original[1]!.eventCardId);
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();drain(m);
  expect(cardBy(m,tear).zone).toBe('removed_from_game');
  expect(isCivilizationRuinBattlefield(m.state,'shinto')).toBe(true);
  expect(isCivilizationRuinBattlefield(m.state,'miyama_town')).toBe(false);
  const installs=m.state.abilityRuntime!.events.filter(e=>e.type==='altera_civilization_ruin_installed'&&e.sourceCardId===tear);
  expect(installs).toHaveLength(1);expect(installs[0]!.details?.locationId).toBe('shinto');
  expect(civilizationRuin(installs[0]!.details!.eventCardId)).toBeDefined();
  m=signed(m);
  expect(rows(m,'altera_orbital_strike_entered',tear)).toHaveLength(1);
  expect(m.state.abilityRuntime!.events.filter(e=>e.type==='altera_civilization_ruin_installed'&&e.sourceCardId===tear)).toHaveLength(1);
  expect(cardBy(m,tear).zone).toBe('removed_from_game');
  board(m,3,'p1');nativePlay(m,'p1',sword);advanceAbilityPhase(m.state,'battle',3);drain(m);
  m.state.round.prioritySeat=m.state.players.find(p=>p.id==='p1')!.seat;
  expect(m.dispatchPlayerAction('p1',placementCommand(sword)).ok).toBe(false);
});

it('rejects wrong controller and closed or unproven Tear without mutation',()=>{
  const {m,sword,tear}=priorRoundTear(),r=m.state.abilityRuntime!,command=placementCommand(sword);
  const before=JSON.stringify(r.events);
  expect(m.dispatchPlayerAction('p2',command).ok).toBe(false);
  r.cardState[tear]!.active=false;
  expect(m.dispatchPlayerAction('p1',command).ok).toBe(false);
  r.cardState[tear]!.active=true;
  const source=r.cardState[sword]!;source.faceDown=true;
  expect(m.dispatchPlayerAction('p1',command).ok).toBe(false);
  source.faceDown=false;
  const placed=rows(m,'card_placed',tear)[0]!;placed.details!.locationId='shinto';
  expect(m.dispatchPlayerAction('p1',command).ok).toBe(false);
  placed.details!.locationId='miyama_town';
  expect(JSON.stringify(m.state.abilityRuntime!.events)).toBe(before);
  expect(cardBy(m,tear).zone).toBe('field');
});

it.each([0,1,2,3,4])('rejects signed malformed relocation-history variants (%s)',group=>{
  const {m,tear}=committedRelocation();
  const variants:((bad:Session)=>void)[]=[
    bad=>{rows(bad,ALTERA_TEAR_RELOCATED,tear)[0]!.details!.fromLocationId='shinto';},
    bad=>{rows(bad,ALTERA_TEAR_RELOCATED,tear)[0]!.details!.placedRound='2';},
    bad=>{rows(bad,ALTERA_TEAR_RELOCATED,tear)[0]!.sourceCardId='forged-source';},
    bad=>{rows(bad,ALTERA_TEAR_RELOCATED,tear)[0]!.roundNumber=3;},
    bad=>{bad.state.abilityRuntime!.events.push(structuredClone(rows(bad,ALTERA_TEAR_RELOCATED,tear)[0]!));},
    bad=>{bad.state.abilityRuntime!.processedEvents=bad.state.abilityRuntime!.processedEvents.filter(e=>!e.startsWith('altera-tear-relocation-proof:'));},
    bad=>{bad.state.abilityRuntime!.events=bad.state.abilityRuntime!.events.filter(e=>!(e.type==='card_placed'&&e.cardInstanceId===tear));},
    bad=>{bad.state.abilityRuntime!.cardState[tear]!.playedRound=2;},
    bad=>{
      // Alter both sides of the migration proof, but leave the actual committed
      // S1 physical ordinal and attack-play fact untouched.
      const r=bad.state.abilityRuntime!,row=rows(bad,ALTERA_TEAR_RELOCATED,tear)[0]!;
      const prefix='altera-tear-relocation-proof:',old=r.processedEvents.find(key=>key.startsWith(prefix))!;
      const payload:unknown[]=JSON.parse(old.slice(prefix.length));
      const actual=Number(row.details!.playSequence),forged=actual>1?actual-1:actual+1;
      expect(forged).toBeGreaterThanOrEqual(1);expect(forged).toBeLessThanOrEqual(r.sequence);
      expect(r.cardState[row.sourceCardId!]!.playedAtSequence).toBe(actual);
      payload[payload.length-1]=String(forged);row.details!.playSequence=String(forged);
      r.processedEvents=r.processedEvents.map(key=>key===old?prefix+JSON.stringify(payload):key);
    },
  ];
  for(const tamper of variants.slice(group*2,group*2+2)){
    const bad=signed(m);tamper(bad);
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(bad.state)).toBe(false);
    expect(()=>signed(bad)).toThrow();
  }
});
