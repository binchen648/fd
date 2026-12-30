import { expect, it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { initializeActionTurns, skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { pruneProcessedRound } from '../../src/do-incremental-capture';
import { DoProcessedKeyLedger, reconstructDoProcessedKeys } from '../../src/do-processed-key-ledger';
import { getTotalPowerBreakdowns } from '../../src/core/combat-resolver';
import type { AbilityCommand, PendingNativePlayCallbacks } from '../../src/ability/types';

const SCATHACH = 'servant.scathach.skill.sc-scathach-1';
const GILLES_NP = 'servant.gilles.skill.sc-gilles-np';
const GILLES_REVEAL = 'servant.gilles.skill.sc-gilles-1';
const AMAKUSA_COPY = 'master.amakusa.skill.s1a';
const modeAbility = 'sc-scathach-1.choose-mode';
const anchorAbility = 'sc-gilles-np.anchor';

type Session = ReturnType<typeof createPostOpeningSession>;
function restoreSigned(session:Session,auth:Parameters<typeof restoreMatchSession>[1]):Session {
  return restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),auth,true,'parsed_http_json');
}
function send(m: Session, actor: string, command: AbilityCommand) {
  const result = m.dispatchPlayerAction(actor, command);
  expect(result.ok, JSON.stringify({ actor, command, rejection: result.rejection })).toBe(true);
}
function physical(m: Session, owner: string, definitionId: string) {
  const result = m.state.cards.find(c => c.ownerPlayerId === owner && c.definitionId === definitionId);
  expect(result, definitionId).toBeDefined();
  return result!;
}
function choose(m: Session, expectedAbility: string, expectedSource: string, selected: string) {
  const pending = m.state.abilityRuntime!.pendingDecision;
  expect(pending?.controllerId).toBe('p1');
  expect(pending?.context).toMatchObject({ sourceCardId: expectedSource, abilityId: expectedAbility });
  const projected = m.getPlayerView('p1').pendingDecision;
  expect(projected?.id).toBe(pending?.id);
  expect(projected?.candidates).toContain(selected);
  send(m, 'p1', { type: 'choose_target', decisionId: projected!.id, selectedIds: [selected] });
  return projected!.id;
}

// The only bounded fixture changes are starting phase/order/resources/locations.
// p2 exposes Gilles's actual native skill package by playing his reveal card;
// p1 acquires the real temporary copy through Amakusa's native target window.
// Neither pending decisions, ability-use markers, nor printed definitions are injected.
function prepare(reverse: boolean) {
  const auth = { persistenceSecret: 'native-play-trigger-queue', persistenceScope: String(reverse) };
  const m = createPostOpeningSession({ ...auth, seed: 20260907,
    startingMasterIds: ['master.amakusa', 'master.maiya', 'master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.gatou', 'master.irisviel'],
    startingServantIds: ['servant.scathach', 'servant.gilles', 'servant.achilles', 'servant.drake', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe'],
    preserveRosterOrder: true, randomizeInitialSeats: false, humanPlayerIds: humans, eventPoolId: 'event-set.midsummer',
  });
  const s = m.state;
  Object.assign(s.round, { activePhase: 'action', prioritySeat: 2, startingSeat: 2 });
  s.eventPlacements = []; s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], terrainAssignments: { shinto: ['p1'] } });
  for (const p of s.players) Object.assign(p, { mana: 25, locationId: p.id === 'p1' || p.id === 'p2' ? 'shinto' : 'magic_workshop' });
  s.map.locations.find(l => l.id === 'shinto')!.terrainBonuses = [3];
  initializeActionTurns(s);
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['amakusa.memberSeat']).toBe(s.players.find(p => p.id === 'p1')!.seat);

  const native = physical(m, 'p2', GILLES_NP);
  const reveal = physical(m, 'p2', GILLES_REVEAL);
  expect(native.zone).toBe('skill');
  send(m, 'p2', { type: 'skip_normal_move' });
  send(m, 'p2', { type: 'stage_attack_card', cardInstanceId: reveal.instanceId, faceDown: false });
  const faceDownBasic = m.getPlayerView('p2').legalActions.find(a => a.type === 'stage_attack_card' && a.faceDown &&
    m.state.cards.some(c => c.instanceId === a.cardInstanceId && c.zone === 'hand' && m.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack'));
  expect(faceDownBasic).toBeDefined();
  send(m, 'p2', faceDownBasic! as AbilityCommand);
  send(m, 'p2', { type: 'confirm_staged_attack' });
  expect(m.state.abilityRuntime!.revealedServants).toContain('p2');
  expect(skillCurrentlyFaceUp(m.state, physical(m, 'p2', GILLES_NP))).toBe(true);
  expect(physical(m, 'p2', GILLES_NP).zone).toBe('skill');
  expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(m.state.abilityRuntime!.responseWindows).toEqual([]);
  expect(m.state.abilityRuntime!.processedEvents.some(id=>id.startsWith('native-play-callback:'))).toBe(false);

  // Bound the next action turn at the leader seat; do not synthesize any copy.
  m.state.round.prioritySeat = m.state.players.find(p => p.id === 'p1')!.seat;
  send(m, 'p1', { type: 'skip_normal_move' });
  const provider = physical(m, 'p1', AMAKUSA_COPY);
  send(m, 'p1', { type: 'activate_ability', cardInstanceId: provider.instanceId, abilityId: 'amakusa.s1a.copy' });
  const copyChoice = m.getPlayerView('p1').pendingDecision!;
  expect(copyChoice.candidates).toContain(native.instanceId);
  send(m, 'p1', { type: 'choose_target', decisionId: copyChoice.id, selectedIds: [native.instanceId] });
  const copied = physical(m, 'p1', GILLES_NP);
  expect(copied).toMatchObject({ zone: 'skill', generatedBy: provider.instanceId, ownerPlayerId: 'p1', controllerPlayerId: 'p1' });
  expect(m.state.abilityRuntime!.events.filter(e => e.type === 'amakusa_public_skill_copied' && e.cardInstanceId === copied.instanceId)).toHaveLength(1);
  const original = physical(m, 'p1', SCATHACH);
  expect(m.state.abilityRuntime!.pack.cards[SCATHACH]!.cardFace.cost).toBe(3);
  expect(m.state.abilityRuntime!.pack.cards[GILLES_NP]!.cardFace.cost).toBe(8);
  const manaBefore = m.state.players.find(p => p.id === 'p1')!.mana;
  expect(manaBefore).toBeGreaterThanOrEqual(11);
  const sequence = reverse ? [copied.instanceId, original.instanceId] : [original.instanceId, copied.instanceId];
  for (const id of sequence) send(m, 'p1', { type: 'stage_attack_card', cardInstanceId: id, faceDown: false });
  send(m, 'p1', { type: 'confirm_staged_attack' });
  expect(m.state.players.find(p => p.id === 'p1')!.mana).toBe(manaBefore - 11);
  expect(m.state.abilityRuntime!.attackPlayFacts?.filter(f => f.playerId === 'p1' && sequence.includes(f.instanceId) && !f.faceDown)).toHaveLength(2);
  expect(m.state.abilityRuntime!.cardState[original.instanceId]?.paidManaOnPlay).toBe(3);
  expect(m.state.abilityRuntime!.cardState[copied.instanceId]?.paidManaOnPlay).toBe(8);
  return { m, auth, modeSource: original.instanceId, anchorSource: copied.instanceId, manaAfter: manaBefore - 11 };
}

it.each([false, true])('retains both mandatory on-play choices through restoration (Gilles first: %s)', reverse => {
  const { m, auth, modeSource, anchorSource, manaAfter } = prepare(reverse);
  const choices = reverse ? [[anchorAbility, anchorSource, 'place'], [modeAbility, modeSource, 'mode_2']] as const
    : [[modeAbility, modeSource, 'mode_2'], [anchorAbility, anchorSource, 'place']] as const;
  const first = m.state.abilityRuntime!.pendingDecision;
  // On the buggy synchronous loop this is already the second source: the first
  // on-play event has been processed but its underlying choice was overwritten.
  expect(first?.context).toMatchObject({ abilityId: choices[0][0], sourceCardId: choices[0][1] });
  let restored = restoreSigned(m, auth);
  expect(restored.state.abilityRuntime!.pendingDecision?.id).toBe(first?.id);
  const firstId = choose(restored, ...choices[0]);
  expect(restored.state.abilityRuntime!.pendingDecision?.context).toMatchObject({ abilityId: choices[1][0], sourceCardId: choices[1][1] });
  restored = restoreSigned(restored, auth);
  const secondId = choose(restored, ...choices[1]);
  expect(secondId).not.toBe(firstId);
  const r = restored.state.abilityRuntime!;
  expect(r.pendingDecision).toBeUndefined();
  expect(r.responseWindows).toEqual([]);
  expect(r.cardState[modeSource]?.values?.['selected-mode']).toBe(2);
  expect(r.cardState[anchorSource]?.boardLocationId).toBe('shinto');
  expect(r.events.filter(e => e.type === 'card_placed' && e.cardInstanceId === anchorSource && e.abilityId === anchorAbility)).toHaveLength(1);
  expect(r.events.filter(e => e.type === 'amakusa_public_skill_used' && e.sourceCardId === anchorSource)).toHaveLength(1);
  expect(r.attackPlayFacts?.filter(f => f.playerId === 'p1' && [modeSource, anchorSource].includes(f.instanceId))).toHaveLength(2);
  expect(restored.state.players.find(p => p.id === 'p1')!.mana).toBe(manaAfter);
  expect(restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: firstId, selectedIds: [choices[0][2]] }).ok).toBe(false);
  expect(restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: secondId, selectedIds: [choices[1][2]] }).ok).toBe(false);
  expect(restoreSigned(restored, auth).state.abilityRuntime!.cardState[modeSource]?.values?.['selected-mode']).toBe(2);
  if(!reverse){
    const proofs=r.processedEvents.filter(k=>k.startsWith('native-play-callback:'));
    expect(proofs).toHaveLength(2); // one real pause, one completion
    expect(proofs.some(k=>k.startsWith('native-play-callback:started:1:'))).toBe(true);
    expect(proofs.some(k=>k.startsWith('native-play-callback:completed:1:'))).toBe(true);
    expect(Object.keys(r.usedAbilities).some(k=>k.startsWith('native-play-callback:'))).toBe(false);
    // The two persistence implementations must prune exactly this round's
    // actual callback receipts and retain unrelated prior/future witnesses.
    const future=proofs.map(k=>k.replace(':1:',':10:'));
    const ids=[...r.processedEvents,...future,'morgan-avalon-seal:keep'];
    const expected=pruneProcessedRound(ids,1);
    expect(expected.filter(k=>k.startsWith('native-play-callback:'))).toEqual(future);
    expect(expected).toContain('morgan-avalon-seal:keep');
    const ledger=new DoProcessedKeyLedger(),candidate=ledger.fork();
    for(const id of ids)candidate.append(id);
    candidate.pruneRound(1);
    expect(candidate.reader.materializeForColdValidation()).toEqual(expected);
    expect(reconstructDoProcessedKeys([candidate.archiveOps()]).read().materializeForColdValidation()).toEqual(expected);
  }
});

it.each([0,1,2])('rejects malformed re-signed native callback group %s', group=>{
    const {m,auth,modeSource}=prepare(false),restored=restoreSigned(m,auth);
    const frameOf=(s:Session)=>s.state.abilityRuntime!.pendingCurseGuardPlayQueue![0] as PendingNativePlayCallbacks;
    expect(frameOf(restored)).toMatchObject({version:2,sealed:true,cursor:2,guardEligible:false});
    expect(frameOf(restored).pairs[1]!.map(e=>e.id)).toEqual(['','']);
    const tampers=[
      (s:Session)=>{frameOf(s).cursor--;},
      (s:Session)=>{const b=frameOf(s).batch;if('kind' in b)throw Error('Expected native payment receipt');b.actualOwnPaidMana++;},
      (s:Session)=>{frameOf(s).pairs[1]![0].sourceCardId=modeSource;},
      (s:Session)=>{frameOf(s).pairs[1]![0].id=frameOf(s).pairs[0]![0].id;},
      (s:Session)=>{s.state.abilityRuntime!.pendingCurseGuardPlayQueue!.push(structuredClone(frameOf(s)));},
      (s:Session)=>{const b=frameOf(s).batch;if('kind' in b)throw Error('Expected native receipt');
        delete (b.playedCards[0] as Partial<(typeof b.playedCards)[number]>).faceDown;},
      (s:Session)=>{const b=frameOf(s).batch;if('kind' in b)throw Error('Expected native receipt');
        b.playedCards[0]!.faceDown=!b.playedCards[0]!.faceDown;},
      (s:Session)=>{delete s.state.abilityRuntime!.pendingCurseGuardPlayQueue;},
      (s:Session)=>{const r=s.state.abilityRuntime!;delete r.pendingCurseGuardPlayQueue;
        for(const k of Object.keys(r.usedAbilities))if(k.startsWith('native-play-callback:'))delete r.usedAbilities[k];},
    ];
    for(const tamper of tampers.slice(group*3,group*3+3)){
      const bad=restoreSigned(m,auth);tamper(bad);
      expect(()=>restoreSigned(bad,auth)).toThrow();
    }
});

const MUSASHI_NP = 'servant.musashi.skill.sc-musashi-original-noble-phantasm';
const TENGEN = 'servant.musashi.skill.sc-musashi-tengen';
const TENGEN_REVEAL = 'sc-musashi-tengen.first-release';
const SCATHACH_REVEAL = 'servant.scathach.skill.sc-scathach-2';
const KAGETORA_NP = 'servant.kagetora.skill.sc-kagetora-2';
const KAGETORA_REVEAL = 'servant.kagetora.skill.sc-kagetora-1';
const KAGETORA_PLAY = 'sc-kagetora-2.play-at-most-three';
const LEONIDAS_WARCRY = 'servant.leonidas.skill.sc-leonidas-2';
const BRADAMANTE_RING = 'servant.bradamante.skill.sc-bradamante-2';
const MOLAY_GUARD='servant.molay.skill.sc-molay-3';
const MOLAY_REVEAL='servant.molay.skill.sc-molay-1';

// Actual first-True-Name release and original dark-skill allowance must not be
// bypassed by the new shared queue. Vassal copies are still real physical uses.
function copyBoard(kind: 'tengen' | 'guard' | 'legacy-guard', reverse = false) {
  const auth = { persistenceSecret: 'native-play-event-sequence', persistenceScope: kind + String(reverse) };
  const m = kind === 'tengen'
    ? createPostOpeningSession({ ...auth, seed: 20260907,
        startingMasterIds: ['master.amakusa', 'master.maiya', 'master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.gatou', 'master.irisviel'],
        startingServantIds: ['servant.musashi', 'servant.scathach', 'servant.achilles', 'servant.drake', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe'],
        preserveRosterOrder: true, randomizeInitialSeats: false, humanPlayerIds: humans, eventPoolId: 'event-set.midsummer' })
    : kind==='legacy-guard'
      ? createPostOpeningSession({ ...auth, seed: 20260907,
          startingMasterIds: ['master.amakusa', 'master.maiya', 'master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.gatou', 'master.irisviel'],
          startingServantIds: ['servant.musashi','servant.molay','servant.bradamante','servant.drake','servant.artoria-alt','servant.ereshkigal','servant.tomoe'],
          preserveRosterOrder: true, randomizeInitialSeats: false, humanPlayerIds: humans, eventPoolId: 'event-set.midsummer' })
      : createPostOpeningSession({ ...auth, seed: 20260907,
          startingMasterIds: ['master.amakusa', 'master.maiya', 'master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.gatou', 'master.irisviel'],
          startingServantIds: ['servant.leonidas', 'servant.kagetora', 'servant.bradamante', 'servant.drake', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe'],
          preserveRosterOrder: true, randomizeInitialSeats: false, humanPlayerIds: humans, eventPoolId: 'event-set.midsummer' });
  const s = m.state;
  Object.assign(s.round, { activePhase: 'action', prioritySeat: 2, startingSeat: 2 });
  s.eventPlacements = []; s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], terrainAssignments: { shinto: ['p1'] } });
  for (const p of s.players) Object.assign(p, { mana: 25, locationId: p.id === 'p1' || p.id === 'p2' ? 'shinto' : 'magic_workshop' });
  s.map.locations.find(l => l.id === 'shinto')!.terrainBonuses = [3];
  initializeActionTurns(s);
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['amakusa.memberSeat']).toBe(s.players.find(p => p.id === 'p1')!.seat);
  const copiedDefinition = kind === 'tengen' ? SCATHACH : kind==='legacy-guard'?MOLAY_GUARD:KAGETORA_NP;
  const revealer = physical(m, 'p2', kind === 'tengen' ? SCATHACH_REVEAL : kind==='legacy-guard'?MOLAY_REVEAL:KAGETORA_REVEAL);
  const donorCard = physical(m, 'p2', copiedDefinition);
  send(m, 'p2', { type: 'skip_normal_move' });
  send(m, 'p2', { type: 'stage_attack_card', cardInstanceId: revealer.instanceId, faceDown: false });
  const supplement = m.getPlayerView('p2').legalActions.find(a => a.type === 'stage_attack_card' && a.faceDown &&
    m.state.cards.some(c => c.instanceId === a.cardInstanceId && c.zone === 'hand' && m.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack'));
  expect(supplement).toBeDefined();
  send(m, 'p2', supplement! as AbilityCommand);
  send(m, 'p2', { type: 'confirm_staged_attack' });
  expect(m.state.abilityRuntime!.revealedServants).toContain('p2');
  expect(skillCurrentlyFaceUp(m.state, physical(m, 'p2', copiedDefinition))).toBe(true);
  expect(physical(m, 'p2', copiedDefinition).zone).toBe('skill');
  expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(m.state.abilityRuntime!.responseWindows).toEqual([]);
  expect(m.state.abilityRuntime!.processedEvents.some(id=>id.startsWith('native-play-callback:'))).toBe(false);
  expect(m.state.abilityRuntime!.revealedServants).not.toContain('p1');
  m.state.round.prioritySeat = m.state.players.find(p => p.id === 'p1')!.seat;
  send(m, 'p1', { type: 'skip_normal_move' });
  const provider = physical(m, 'p1', AMAKUSA_COPY);
  send(m, 'p1', { type: 'activate_ability', cardInstanceId: provider.instanceId, abilityId: 'amakusa.s1a.copy' });
  const decision = m.getPlayerView('p1').pendingDecision!;
  expect(decision.candidates).toContain(donorCard.instanceId);
  send(m, 'p1', { type: 'choose_target', decisionId: decision.id, selectedIds: [donorCard.instanceId] });
  const copied = physical(m, 'p1', copiedDefinition);
  expect(copied).toMatchObject({ zone: 'skill', generatedBy: provider.instanceId, ownerPlayerId: 'p1', controllerPlayerId: 'p1' });
  expect(m.state.abilityRuntime!.events.filter(e => e.type === 'amakusa_public_skill_copied' && e.cardInstanceId === copied.instanceId)).toHaveLength(1);
  return { m, auth, copiedId: copied.instanceId };
}

it.each([false, true])('suspends a declaration-triggered Tengen choice before subsequent callbacks without missing +5 (copy first: %s)', reverse => {
  const { m, auth, copiedId } = copyBoard('tengen', reverse);
  const np = physical(m, 'p1', MUSASHI_NP), marker = physical(m, 'p1', TENGEN);
  expect(m.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.tengenFace).toBeUndefined();
  const total = (session: Session) => getTotalPowerBreakdowns(session.state, { playerId: 'p1', totalPower: 0 }).reduce((sum, line) => sum + line.value, 0);
  const mana = m.state.players.find(p => p.id === 'p1')!.mana;
  const powerBefore = total(m);
  const order = reverse ? [copiedId, np.instanceId] : [np.instanceId, copiedId];
  for (const cardInstanceId of order) send(m, 'p1', { type: 'stage_attack_card', cardInstanceId, faceDown: false });
  send(m, 'p1', { type: 'confirm_staged_attack' });
  expect(m.state.players.find(p => p.id === 'p1')!.mana).toBe(mana - 7);
  expect(m.state.abilityRuntime!.cardState[np.instanceId]?.paidManaOnPlay).toBe(4);
  expect(m.state.abilityRuntime!.cardState[copiedId]?.paidManaOnPlay).toBe(3);
  const wishes = reverse
    ? [[modeAbility, copiedId, 'mode_2'], [TENGEN_REVEAL, marker.instanceId, 'yin']] as const
    : [[TENGEN_REVEAL, marker.instanceId, 'yin'], [modeAbility, copiedId, 'mode_2']] as const;
  // No later play event may consume the +5 clause or overwrite a mandatory
  // declaration-choice before its true-name release has finished settling.
  expect(m.state.abilityRuntime!.pendingDecision?.context).toMatchObject({ abilityId: wishes[0][0], sourceCardId: wishes[0][1] });
  expect(total(m)).toBe(powerBefore);
  let restored = restoreSigned(m, auth);
  const firstId = choose(restored, wishes[0][0], wishes[0][1], wishes[0][2]);
  expect(restored.state.abilityRuntime!.pendingDecision?.context).toMatchObject({ abilityId: wishes[1][0], sourceCardId: wishes[1][1] });
  restored = restoreSigned(restored, auth);
  choose(restored, wishes[1][0], wishes[1][1], wishes[1][2]);
  expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(restored.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.tengenFace).toBe(1);
  expect(restored.state.abilityRuntime!.cardState[copiedId]?.values?.['selected-mode']).toBe(2);
  expect(total(restored)).toBe(powerBefore + 5);
  expect(restored.state.abilityRuntime!.attackPlayFacts?.filter(f => f.playerId === 'p1' && order.includes(f.instanceId))).toHaveLength(2);
  expect(restored.state.players.find(p => p.id === 'p1')!.mana).toBe(mana - 7);
  expect(restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: firstId, selectedIds: [wishes[0][2]] }).ok).toBe(false);
  expect(total(restoreSigned(restored, auth))).toBe(powerBefore + 5);
});

function ensureKagetoraCandidate(m:Session):string {
  // Ensure the forced <=3-basic-power play has a real original hand candidate.
  const eligible = (c: Session['state']['cards'][number]) => {
    const d=m.state.abilityRuntime!.pack.cards[c.definitionId];
    return c.ownerPlayerId==='p1'&&c.controllerPlayerId==='p1'&&d?.cardType==='basic_attack'&&typeof d.cardFace.basePower==='number'&&d.cardFace.basePower<=3;
  };
  let basic = m.state.cards.find(c => eligible(c) && c.zone === 'hand');
  if (!basic) {
    // Bounded availability fixture only, no synthetic card instance or play receipt.
    basic = m.state.cards.find(c => eligible(c) && c.zone === 'deck');
    expect(basic).toBeDefined(); basic!.zone = 'hand';
  }
  return basic!.instanceId;
}

it('resumes a nested selected-card play before the later guarded dark sibling, without stale runtime or double use', () => {
  const { m, auth, copiedId } = copyBoard('guard');
  const warcry = physical(m, 'p1', LEONIDAS_WARCRY), ring = physical(m, 'p3', BRADAMANTE_RING);
  expect(ring.zone).toBe('skill');
  expect(m.state.abilityRuntime!.revealedServants).not.toContain('p1');
  const basicId=ensureKagetoraCandidate(m);
  send(m, 'p1', { type: 'stage_attack_card', cardInstanceId: copiedId, faceDown: false });
  const dark = m.getPlayerView('p1').legalActions.find(a => a.type === 'stage_attack_card' && a.cardInstanceId === warcry.instanceId && a.faceDown);
  expect(dark).toBeDefined(); // Legal from Leonidas's actual S3 passive.
  send(m, 'p1', dark! as AbilityCommand);
  const mana = m.state.players.find(p => p.id === 'p1')!.mana;
  send(m, 'p1', { type: 'confirm_staged_attack' });
  expect(m.state.players.find(p => p.id === 'p1')!.mana).toBe(mana - 6);
  expect(m.state.abilityRuntime!.pendingDecision?.context).toMatchObject({ abilityId: KAGETORA_PLAY, sourceCardId: copiedId });
  expect(m.getPlayerView('p1').pendingDecision?.candidates).toContain(basicId);
  expect(m.state.abilityRuntime!.pendingCurseGuardResume).toBeUndefined(); // Dark sibling has not begun yet.
  let restored = restoreSigned(m, auth);
  choose(restored, KAGETORA_PLAY, copiedId, basicId);
  const guard = restored.state.abilityRuntime!.pendingDecision;
  expect(guard?.controllerId).toBe('p3');
  expect(guard?.skillUseGuard?.use.sourceCardId).toBe(warcry.instanceId);
  const guardId = guard!.id;
  const guardFrame=restored.state.abilityRuntime!.pendingCurseGuardPlayQueue![0] as PendingNativePlayCallbacks;
  expect(guardFrame.guardUseId).toBe(guard!.skillUseGuard!.use.id);
  for(const tamper of [
    (bad:Session)=>{delete bad.state.abilityRuntime!.pendingDecision;},
    (bad:Session)=>{(bad.state.abilityRuntime!.pendingCurseGuardPlayQueue![0] as PendingNativePlayCallbacks).guardUseId='skill-use-999999';},
  ]){
    const bad=restoreSigned(restored,auth);tamper(bad);
    expect(()=>restoreSigned(bad,auth)).toThrow();
  }
  restored = restoreSigned(restored, auth);
  expect(restored.getPlayerView('p3').pendingDecision?.candidates).toContain('pass');
  send(restored, 'p3', { type: 'choose_target', decisionId: guardId, selectedIds: ['pass'] });
  const r = restored.state.abilityRuntime!;
  expect(r.pendingDecision).toBeUndefined();
  expect(r.responseWindows).toEqual([]);
  expect(r.pendingCurseGuardResume).toBeUndefined();
  expect(r.pendingCurseGuardPlayQueue).toBeUndefined();
  expect(r.cardState[warcry.instanceId]).toMatchObject({ active: false, faceDown: true, paidManaOnPlay: 0 });
  expect(r.revealedServants).not.toContain('p1');
  expect(r.attackPlayFacts?.filter(f => f.playerId === 'p1' && [copiedId, warcry.instanceId, basicId].includes(f.instanceId))).toHaveLength(3);
  expect(r.events.filter(e => e.type === 'amakusa_public_skill_used' && e.sourceCardId === copiedId)).toHaveLength(1);
  expect(restored.state.players.find(p => p.id === 'p1')!.mana).toBe(mana - 6 - (r.cardState[basicId]?.paidManaOnPlay ?? NaN));
  expect(restored.dispatchPlayerAction('p3', { type: 'choose_target', decisionId: guardId, selectedIds: ['pass'] }).ok).toBe(false);
  expect(restoreSigned(restored, auth).state.abilityRuntime!.cardState[warcry.instanceId]?.faceDown).toBe(true);
});
it('accepts a signed old guard pair queue without reconstructing or repaying the original batch',()=>{
  const {m,auth,copiedId}=copyBoard('guard',true);
  const warcry=physical(m,'p1',LEONIDAS_WARCRY),basicId=ensureKagetoraCandidate(m);
  send(m,'p1',{type:'stage_attack_card',cardInstanceId:warcry.instanceId,faceDown:true});
  send(m,'p1',{type:'stage_attack_card',cardInstanceId:copiedId,faceDown:false});
  const before=m.state.players.find(p=>p.id==='p1')!.mana;
  send(m,'p1',{type:'confirm_staged_attack'});
  const r=m.state.abilityRuntime!,guard=r.pendingDecision!;
  expect(guard.controllerId).toBe('p3');
  expect(guard.skillUseGuard?.use.sourceCardId).toBe(warcry.instanceId);
  expect(m.state.players.find(p=>p.id==='p1')!.mana).toBe(before-6);
  const frame=r.pendingCurseGuardPlayQueue![0] as PendingNativePlayCallbacks;
  expect(frame).toMatchObject({version:2,cursor:0,guardEligible:true});
  expect(frame.pairs[0]![0].sourceCardId).toBe(warcry.instanceId);
  // Exactly the previous signed representation: while the first use is being
  // guarded, its pair lives in pendingDecision.context; sibling pairs remain.
  r.pendingCurseGuardPlayQueue=frame.pairs.slice(1);
  for(const key of Object.keys(r.usedAbilities))if(key.startsWith('native-play-callback:'))delete r.usedAbilities[key];
  r.processedEvents=r.processedEvents.filter(key=>!key.startsWith('native-play-callback:'));
  const restored=restoreSigned(m,auth);
  send(restored,'p3',{type:'choose_target',decisionId:guard.id,selectedIds:['pass']});
  expect(restored.state.abilityRuntime!.pendingDecision?.context).toMatchObject({abilityId:KAGETORA_PLAY,sourceCardId:copiedId});
  choose(restored,KAGETORA_PLAY,copiedId,basicId);
  expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(restored.state.abilityRuntime!.pendingCurseGuardPlayQueue).toBeUndefined();
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_public_skill_used'&&e.sourceCardId===copiedId)).toHaveLength(1);
  expect(restored.state.abilityRuntime!.attackPlayFacts?.filter(f=>f.instanceId===copiedId)).toHaveLength(1);
  expect(restored.state.players.find(p=>p.id==='p1')!.mana).toBeLessThanOrEqual(before-6);
  expect(restoreSigned(restored,auth).state.abilityRuntime!.pendingCurseGuardPlayQueue).toBeUndefined();
});
it('migrates an old admitted unexecuted sibling at its declaration boundary without creating a payment receipt',()=>{
  const {m,auth,copiedId}=copyBoard('legacy-guard');
  const np=physical(m,'p1',MUSASHI_NP),marker=physical(m,'p1',TENGEN);
  const power=(session:Session)=>getTotalPowerBreakdowns(session.state,{playerId:'p1',totalPower:0}).reduce((n,line)=>n+line.value,0);
  const before=power(m),mana=m.state.players.find(p=>p.id==='p1')!.mana;
  for(const cardInstanceId of [copiedId,np.instanceId])send(m,'p1',{type:'stage_attack_card',cardInstanceId,faceDown:false});
  send(m,'p1',{type:'confirm_staged_attack'});
  const r=m.state.abilityRuntime!,d=r.pendingDecision!,frame=r.pendingCurseGuardPlayQueue![0] as PendingNativePlayCallbacks;
  expect(d.skillUseGuard?.use.sourceCardId).toBe(copiedId);
  expect(frame.pairs[1]![0].sourceCardId).toBe(np.instanceId);
  expect(m.state.players.find(p=>p.id==='p1')!.mana).toBe(mana-9);
  // Compatibility fixture matching the genuine old signed snapshot captured
  // separately from the original SHA. No fabricated cards, effects or payment.
  r.pendingCurseGuardPlayQueue=frame.pairs.slice(1);
  for(const k of Object.keys(r.usedAbilities))if(k.startsWith('native-play-callback:'))delete r.usedAbilities[k];
  r.processedEvents=r.processedEvents.filter(k=>!k.startsWith('native-play-callback:'));
  let resumed=restoreSigned(m,auth);
  send(resumed,'p3',{type:'choose_target',decisionId:d.id,selectedIds:['pass']});
  expect(resumed.state.abilityRuntime!.pendingDecision?.context).toMatchObject({abilityId:TENGEN_REVEAL,sourceCardId:marker.instanceId});
  expect(power(resumed)).toBe(before);
  const legacy=resumed.state.abilityRuntime!.pendingCurseGuardPlayQueue![0] as PendingNativePlayCallbacks;
  expect(legacy).toMatchObject({version:2,cursor:1,batch:{kind:'legacy_pair',actorId:'p1',round:1}});
  expect(Object.keys(legacy.batch).sort()).toEqual(['actorId','id','kind','round']);
  expect(resumed.state.abilityRuntime!.pendingAfterPlayBatches).toBeUndefined();
  resumed=restoreSigned(resumed,auth);
  choose(resumed,TENGEN_REVEAL,marker.instanceId,'yin');
  expect(power(resumed)).toBe(before+5);
  expect(resumed.state.players.find(p=>p.id==='p1')!.mana).toBe(mana-9);
  expect(resumed.state.abilityRuntime!.attackPlayFacts?.filter(f=>[copiedId,np.instanceId].includes(f.instanceId))).toHaveLength(2);
  expect(resumed.state.abilityRuntime!.pendingCurseGuardPlayQueue).toBeUndefined();
});