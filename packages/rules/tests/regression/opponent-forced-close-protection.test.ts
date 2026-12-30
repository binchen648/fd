import { describe, expect, it } from 'vitest';
import { getLegalActions, initializeActionTurns, isProtectedFromOpponentEffects } from '../../src/ability/interpreter';
import { opponentForcedClosePlan } from '../../src/ability/opponent-close-to-one';
import { isCardCloseForbidden } from '../../src/ability/card-close-forbid';
import { exportDoCloseToOneFacts } from '../../src/ability/opponent-close-to-one-authority';
import { restoreMatchSession } from '../../src/match-session';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import type { AbilityCommand } from '../../src/ability/types';
import { createPostOpeningSession, humans, referenceSevenMasters, type Session } from '../acceptance/seven-roster-test-helpers';

const FLUTE = 'servant.astolfo.skill.sc-astolfo-1';
const FLUTE_CLOSE = 'panic-flute-close-to-one';
const SWORD = 'servant.altera.skill.sc-altera-1';
const PROTECT = 'sc-altera-1.attack-protection';
const SPEAR = 'servant.scathach.skill.sc-scathach-2';
const SPEAR_CLOSE = 'sc-scathach-2.piercing-spear-close';
const OATH = 'servant.bedivere.skill.sc-bedivere-2';
const OATH_USE = 'sc-bedivere-2.guardian-oath';
let scopeNumber = 0;

function setup(kind: 'altera' | 'bedivere' | 'gatou') {
  const auth = {
    persistenceSecret: 'fb2-49-persistence-secret:' + '3'.repeat(64),
    persistenceScope: 'fb2-49-persistence-scope:' + (++scopeNumber).toString(16).padStart(64, '0'),
  };
  const session = kind === 'altera'
    ? createPostOpeningSession({
      persistenceSecret:auth.persistenceSecret, persistenceScope:auth.persistenceScope, seed: 2026123001, humanPlayerIds: humans, preserveRosterOrder: true,
      startingMasterIds: referenceSevenMasters,
      startingServantIds: ['servant.astolfo','servant.altera','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    })
    : kind==='gatou' ? createPostOpeningSession({
      persistenceSecret:auth.persistenceSecret, persistenceScope:auth.persistenceScope, seed: 2026123003, humanPlayerIds: humans, preserveRosterOrder: true,
      startingMasterIds: ['master.kayneth','master.gatou','master.kiritsugu','master.maiya','master.shinji','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.astolfo','servant.altera','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    })
    : createPostOpeningSession({
      persistenceSecret:auth.persistenceSecret, persistenceScope:auth.persistenceScope, seed: 2026123002, humanPlayerIds: humans, preserveRosterOrder: true,
      startingMasterIds: referenceSevenMasters,
      startingServantIds: ['servant.scathach','servant.bedivere','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    });
  const s = session.state;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.currentSituationCardId = 'situation.turning_point';
  Object.assign(s.modeState!, { closedLocations: [], terrainAssignments: {} });
  refreshDerivedCardPlayForbids(s);
  for (const p of s.players) {
    p.locationId = ['p1','p2'].includes(p.id) ? 'miyama_town' : 'recon';
    p.mana = 12;
    s.abilityRuntime!.manaCaps[p.id] = 12;
  }
  return { session, auth };
}

function phase(session: Session, name: 'advance' | 'action' | 'battle', actor: string) {
  session.state.round.activePhase = name;
  session.state.round.prioritySeat = session.state.players.find(p=>p.id===actor)!.seat;
}

function send(session: Session, player: string, command: AbilityCommand) {
  const r = session.dispatchPlayerAction(player, command);
  expect(r.ok, JSON.stringify({command, rejection:r.rejection})).toBe(true);
}

function source(session: Session, owner: string, definitionId: string) {
  const c = session.state.cards.find(c=>c.ownerPlayerId===owner && c.definitionId===definitionId);
  expect(c).toBeDefined();
  return c!.instanceId;
}

// Fixed, authentic physical basics: use a bounded hand/deck swap if seed did not
// expose a low-cost attack. No generated definition, play fact, paid receipt,
// close-protection modifier, or pending queue is injected.
function ensureAffordableBasics(session: Session, actor: string, count: number) {
  const s = session.state;
  const fits = (c: typeof s.cards[number]) => {
    const def = s.abilityRuntime!.pack.cards[c.definitionId];
    return c.ownerPlayerId===actor && c.controllerPlayerId===actor &&
      def?.cardType==='basic_attack' && typeof def.cardFace.cost==='number' &&
      def.cardFace.cost<=2 && typeof def.cardFace.basePower==='number' && def.cardFace.basePower>0;
  };
  while(s.cards.filter(c=>c.zone==='hand'&&fits(c)).length<count) {
    const candidate=s.cards.find(c=>c.zone==='deck'&&fits(c));
    const swap=s.cards.find(c=>c.zone==='hand'&&c.ownerPlayerId===actor&&!fits(c));
    expect(candidate,'seed contains another affordable printed basic').toBeDefined();
    expect(swap,'bounded hand contains a non-basic replacement').toBeDefined();
    swap!.zone='deck';
    candidate!.zone='hand';
    candidate!.visibility={scope:'owner_only',ownerPlayerId:actor};
  }
}

function playPair(session: Session, actor: string, skill?: string) {
  ensureAffordableBasics(session, actor,skill?1:2);
  phase(session, 'action', actor);
  send(session, actor, { type:'skip_normal_move' });
  if(skill) send(session,actor,{type:'stage_attack_card',cardInstanceId:skill,faceDown:false});
  const basic = () => getLegalActions(session.state,actor).find(a=>a.type==='stage_attack_card' &&
    !a.faceDown && session.state.cards.some(c=>c.instanceId===a.cardInstanceId && c.zone==='hand' &&
      session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'));
  const first=basic(); expect(first).toBeDefined(); send(session,actor,first!);
  if(!skill) { const second=basic(); expect(second).toBeDefined(); send(session,actor,second!); }
  send(session,actor,{type:'confirm_staged_attack'});
}

function activeAttacks(session: Session, actor: string) {
  const s=session.state;
  return s.cards.filter(c=>c.controllerPlayerId===actor && c.zone==='attack_area' &&
    s.abilityRuntime!.cardState[c.instanceId]?.active===true &&
    s.abilityRuntime!.cardState[c.instanceId]?.faceDown===false).map(c=>c.instanceId).sort();
}

// A legal no-target activation may be an atomic no-op, or the client may not
// be offered it. Neither permitted interpretation may leave an impossible
// owner-only, compulsory pending choice; if offered, commit the real command.
function tryProtectedClose(session: Session, sourceId: string, ability: string, auth: Parameters<typeof restoreMatchSession>[1], wholePlayer=false) {
  const before=activeAttacks(session,'p2');
  expect(before).toHaveLength(2);
  if(wholePlayer) expect(isProtectedFromOpponentEffects(session.state,'p2','p1')).toBe(true);
  else for(const id of before) expect(isCardCloseForbidden(session.state,id,'p1'),id).toBe(true);
  const action={type:'activate_ability' as const,cardInstanceId:sourceId,abilityId:ability};
  const offered=session.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===sourceId&&a.abilityId===ability);
  if (ability===FLUTE_CLOSE) {
    expect(offered).toBe(true);
    send(session,'p1',action);
  } else {
    expect(offered).toBe(false);
  }
  expect(session.state.abilityRuntime!.pendingDecision, 'all protected: no impossible mandatory close choice').toBeUndefined();
  expect(session.state.abilityRuntime!.pendingOpponentCloseToOne?.length??0).toBe(0);
  expect(exportDoCloseToOneFacts(session.state)).toBeUndefined();
  expect(activeAttacks(session,'p2')).toEqual(before);
  expect(activeAttacks(restoreMatchSession(session.serializeSession(),auth),'p2')).toEqual(before);
}

describe('native opponent forced close and unified close-forbid authority',()=>{
  it('does not force Astolfo keep-one selection when all Altera attacks are protected by real Sword declaration',()=>{
    const {session,auth}=setup('altera');
    initializeActionTurns(session.state);
    const sword=source(session,'p2',SWORD);
    playPair(session,'p2',sword);
    phase(session,'action','p2');
    send(session,'p2',{type:'activate_ability',cardInstanceId:sword,abilityId:PROTECT});
    const flute=source(session,'p1',FLUTE);
    playPair(session,'p1',flute);
    phase(session,'battle','p1');
    tryProtectedClose(session,flute,FLUTE_CLOSE,auth);
  },15_000);

  it('retains a real unprotected Astolfo queue through signed restore and closes exactly the other attack',()=>{
    const {session,auth}=setup('altera');
    initializeActionTurns(session.state);
    playPair(session,'p2');
    const flute=source(session,'p1',FLUTE);
    playPair(session,'p1',flute);
    phase(session,'battle','p1');
    const attacks=activeAttacks(session,'p2');
    expect(attacks).toHaveLength(2);
    expect(attacks.every(id=>!isCardCloseForbidden(session.state,id,'p1'))).toBe(true);
    send(session,'p1',{type:'activate_ability',cardInstanceId:flute,abilityId:FLUTE_CLOSE});
    expect(exportDoCloseToOneFacts(session.state)).toBeDefined();
    const restored=restoreMatchSession(session.serializeSession(),auth);
    const d=restored.state.abilityRuntime!.pendingDecision!;
    expect(d.candidates.slice().sort()).toEqual(attacks);
    send(restored,'p2',{type:'choose_target',decisionId:d.id,selectedIds:[attacks[0]!]});
    expect(activeAttacks(restored,'p2')).toEqual([attacks[0]]);
    expect(exportDoCloseToOneFacts(restored.state)).toBeUndefined();
  },15_000);

  it('Scathach close-one uses actual initiator and cannot compel protected Bedivere attacks',()=>{
    const {session,auth}=setup('bedivere');
    phase(session,'advance','p2');
    const oath=source(session,'p2',OATH);
    send(session,'p2',{type:'activate_ability',cardInstanceId:oath,abilityId:OATH_USE});
    const payment=session.state.abilityRuntime!.pendingDecision!;
    expect(payment.controllerId).toBe('p2');
    send(session,'p2',{type:'choose_target',decisionId:payment.id,selectedIds:[payment.candidates[0]!]});
    phase(session,'action','p2');
    initializeActionTurns(session.state);
    playPair(session,'p2');
    const spear=source(session,'p1',SPEAR);
    playPair(session,'p1',spear);
    phase(session,'battle','p1');
    tryProtectedClose(session,spear,SPEAR_CLOSE,auth);
  },15_000);
  it('Astolfo must not close any attack of a real Gatou command-seal meditation immunity',()=>{
    const {session,auth}=setup('gatou');
    initializeActionTurns(session.state);
    phase(session,'action','p2');
    const seal=source(session,'p2','master.gatou.command-spell');
    send(session,'p2',{type:'activate_ability',cardInstanceId:seal,abilityId:'command-spell.power-victory'});
    expect(isProtectedFromOpponentEffects(session.state,'p2','p1')).toBe(true);
    playPair(session,'p2');
    const flute=source(session,'p1',FLUTE);
    playPair(session,'p1',flute);
    phase(session,'battle','p1');
    tryProtectedClose(session,flute,FLUTE_CLOSE,auth,true);
  },15_000);
});

describe('opponent forced-close selection plan', () => {
  const attacks=(protectedCount: number, closableCount: number)=>{
    return [...Array.from({length:protectedCount},(_,i)=>({id:'p'+i,protected:true})),
      ...Array.from({length:closableCount},(_,i)=>({id:'c'+i,protected:false}))];
  };
  it('retains protected survivors and closes all closable attacks, even when more than one protected remains',()=>{
    expect(opponentForcedClosePlan(attacks(1,2),false)).toEqual({choiceIds:[],closeImmediatelyIds:['c0','c1']});
    expect(opponentForcedClosePlan(attacks(2,1),false)).toEqual({choiceIds:[],closeImmediatelyIds:['c0']});
    expect(opponentForcedClosePlan(attacks(2,0),false)).toEqual({choiceIds:[],closeImmediatelyIds:[]});
  });
  it('requires a keep selection only if at least two entirely closable attacks remain',()=>{
    expect(opponentForcedClosePlan(attacks(0,2),false)).toEqual({choiceIds:['c0','c1'],closeImmediatelyIds:[]});
    expect(opponentForcedClosePlan(attacks(0,1),false)).toEqual({choiceIds:[],closeImmediatelyIds:[]});
    expect(opponentForcedClosePlan(attacks(0,0),false)).toEqual({choiceIds:[],closeImmediatelyIds:[]});
  });
  it('selects exactly the closable candidates in close-one mode',()=>{
    expect(opponentForcedClosePlan(attacks(1,2),true)).toEqual({choiceIds:['c0','c1'],closeImmediatelyIds:[]});
    expect(opponentForcedClosePlan(attacks(2,0),true)).toEqual({choiceIds:[],closeImmediatelyIds:[]});
  });
});
