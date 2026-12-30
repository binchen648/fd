import { expect, it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { cardManaCost, initializeActionTurns } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { situationById } from '../../src/core/match-situations';

const ILIYA = 'master.iliya';
const MEDUSA = 'servant.medusa';
const KITSY = 'event.witch_on_the_holy_night.kitsy_land';
const RIDE = MEDUSA + '.skill.sc-medusa-1';
const DASH = 'basic.surveil';
const REMOTE = 'basic.preparation';

function fixture(illya: boolean, mana: number, ids: string[], field = 'miyama_town' as const) {
  const master = illya ? ILIYA : 'master.kayneth';
  const m = illya
    ? createPostOpeningSession({
        seed: 72, preserveRosterOrder: true, randomizeInitialSeats: false,
        humanPlayerIds: humans,
        startingMasterIds: ['master.iliya', 'master.sieg', 'master.araya', 'master.amakusa', 'master.bazett', 'master.kiritsugu', 'master.gatou'],
        startingServantIds: ['servant.medusa', 'servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe'],
      })
    : createPostOpeningSession({
        seed: 72, preserveRosterOrder: true, randomizeInitialSeats: false,
        humanPlayerIds: humans,
        startingMasterIds: ['master.kayneth', 'master.sieg', 'master.araya', 'master.amakusa', 'master.bazett', 'master.kiritsugu', 'master.gatou'],
        startingServantIds: ['servant.medusa', 'servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe'],
      });
  const s = m.state, p = s.players[0]!, r = s.abilityRuntime!;
  expect(p).toMatchObject({masterCardId: master, servantCardId: MEDUSA});
  for (const other of s.players) other.locationId = other.id === p.id ? field : 'shinto';
  p.mana = mana;
  s.round.activePhase = 'action';
  s.round.startingSeat = p.seat;
  s.round.prioritySeat = p.seat;
  s.eventPlacements = [{ eventCardId: KITSY, locationId: 'miyama_town', visibility: { scope: 'public' }, ruleInstanceId: 'kitsy-printed-cost' }];
  const situation = situationById.get('situation.calm_before_storm')!;
  s.currentSituationCardId = situation.id;
  s.currentSituationModifiers = situation.battleModifiers;
  delete s.currentSituationColorToken;
  s.modeState = {...s.modeState, closedLocations: []};
  refreshDerivedCardPlayForbids(s);
  // Stock only actual deck instances, never substitute definitions or grant fake cost discounts.
  const physical = ids.map(id => {
    const c = s.cards.find(c => c.definitionId === id && c.ownerPlayerId === p.id && ['hand','deck'].includes(c.zone))!;
    expect(c, id).toBeDefined();
    return c;
  });
  expect(new Set(physical.map(c=>c.instanceId)).size).toBe(ids.length);
  for (const c of s.cards.filter(c=>c.ownerPlayerId===p.id && c.zone==='hand')) c.zone='deck';
  for (const c of physical) {
    c.zone='hand'; c.visibility={scope:'owner_only',ownerPlayerId:p.id};
  }
  initializeActionTurns(s);
  const run = (action: Parameters<typeof m.dispatchPlayerAction>[1]) => {
    const result=m.dispatchPlayerAction(p.id,action);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    return result;
  };
  run({ type:'skip_normal_move' });
  const legal = () => m.getPlayerView(p.id).legalActions;
  const faceup = (id:string) => legal().some(a=>a.type==='stage_attack_card' && a.cardInstanceId===id && !a.faceDown);
  const stage = (id:string, faceDown=false) => run({type:'stage_attack_card',cardInstanceId:id,faceDown});
  return {m,s,p,r,physical,run,faceup,stage};
}

it.each([true,false])('allows physically printed one-mana Dash/Remote under Kitsy with actual Iliya discount=%s, and forbids printed zero', illya=>{
  const f=fixture(illya,illya?0:2,[DASH,REMOTE,'card.cardb1']), {s,m,p,r}=f;
  const [dash,remote,zero]=f.physical;
  for (const c of [dash!,remote!]) {
    expect(r.pack.cards[c.definitionId]?.cardFace.cost).toBe(1);
    expect(cardManaCost(s,c.instanceId)).toBe(illya?0:1);
  }
  expect(r.pack.cards[zero!.definitionId]?.cardFace.cost).toBe(0);
  expect(f.faceup(zero!.instanceId)).toBe(false);
  const snapshot=m.getState();
  expect(m.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:zero!.instanceId}).ok).toBe(false);
  expect(m.getState()).toEqual(snapshot);
  expect(f.faceup(dash!.instanceId)).toBe(true);
  expect(f.faceup(remote!.instanceId)).toBe(true);
  const before=s.players.find(p0=>p0.id===p.id)!.mana;
  f.stage(dash!.instanceId); f.stage(remote!.instanceId);
  f.run({type:'confirm_staged_attack'});
  for (const c of [dash!,remote!]) {
    expect(s.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe('attack_area');
    expect(s.abilityRuntime!.cardState[c.instanceId]).toMatchObject({active:true,faceDown:false,paidManaOnPlay:illya?0:1});
  }
  expect(s.players.find(p0=>p0.id===p.id)!.mana).toBe(before-(illya?0:2));
  expect(s.cards.find(c=>c.instanceId===zero!.instanceId)?.zone).toBe('hand');
  expect(m.projectToClientState(p.id).recentVisualEvents?.some(e=>e.kind==='hand_all_dark_fallback')).toBeFalsy();
});

it('admits discounted printed-one native riding additions after the normal pair; excludes printed-zero mount candidates',()=>{
  const f=fixture(true,18,[DASH,REMOTE,'card.cardb1','card.cardb2']),{s,m,p}=f;
  const [dash,remote,zero,companion]=f.physical;
  const riding=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===RIDE)!;
  expect(riding.zone).toBe('skill');
  // Use the actual riding card alongside a legal face-down hand attack, leaving
  // both discounted one-mana native cards for the independent addition.
  f.stage(riding.instanceId);
  f.stage(companion!.instanceId,true);
  f.run({type:'confirm_staged_attack'});
  expect(s.abilityRuntime!.cardState[riding.instanceId]).toMatchObject({active:true,paidManaOnPlay:2});
  expect(m.getPlayerView(p.id).pendingDecision).toBeUndefined();
  const before=s.players.find(p0=>p0.id===p.id)!.mana;
  f.run({type:'activate_ability',cardInstanceId:riding.instanceId,abilityId:'sc-medusa-1.summon-mount'});
  const decision=m.getPlayerView(p.id).pendingDecision!;
  expect(decision.candidates).toEqual(expect.arrayContaining([dash!.instanceId,remote!.instanceId]));
  expect(decision.candidates).not.toContain(zero!.instanceId);
  expect(m.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:decision.id,selectedIds:[zero!.instanceId]}).ok).toBe(false);
  expect(m.getPlayerView(p.id).pendingDecision?.id).toBe(decision.id);
  f.run({type:'choose_target',decisionId:decision.id,selectedIds:[dash!.instanceId,remote!.instanceId]});
  for (const c of [dash!,remote!]) {
    expect(s.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe('attack_area');
    expect(s.abilityRuntime!.cardState[c.instanceId]).toMatchObject({active:true,faceDown:false,paidManaOnPlay:0});
  }
  expect(s.players.find(p0=>p0.id===p.id)!.mana).toBe(before);
  expect(s.cards.find(c=>c.instanceId===zero!.instanceId)?.zone).toBe('hand');
});
