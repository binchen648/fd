import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadAuthoringJson } from '../../src/ability/loader';
import { initializeAbilityRuntime, processAbilityEvent, projectAbilityState } from '../../src/ability/interpreter';
import { createMatchSession } from '../../src/match-session';
import { restoreTrustedAuthoringFixtureSession } from '../trusted-authoring-fixture';

const archive=JSON.parse(readFileSync('data/authoring/masters/master.goredolf.json','utf8'));
const openingId='master.goredolf.skill.s1';
const fistId='master.goredolf.deck.fist';
function opening(ranks: number[]) {
  const session=createMatchSession({seed:20261221,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],preserveRosterOrder:true,startingMasterIds:['master.maiya','master.darnic','master.celenike','master.sieg','master.araya','master.amakusa','master.kiritsugu'],startingServantIds:['servant.scathach','servant.helena','servant.kinggil','servant.anastasia','servant.frank','servant.medusa','servant.boudica']});
  const s=session.state;
  const canonical=s.abilityRuntime!.pack;
  const source=archive.cards.find((card: {id:string})=>card.id===openingId);
  const loaded=loadAuthoringJson({...archive,cards:[source,archive.cards[2]]});
  const attacks = ranks.map((rank)=>Object.values(canonical.cards)
    .find(c=>c.cardType==='basic_attack'&&c.cardFace.basePower===rank)!.id);
  s.round.roundNumber=1;s.round.activePhase='round_start';
  s.players.find(p=>p.id==='p1')!.masterCardId='master.goredolf';
  s.cards=[
    {instanceId:'goredolf-opening',definitionId:openingId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'public'}},
    ...attacks.map((definitionId,i)=>({instanceId:'deck-'+i,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',
      zone:'deck' as const,visibility:{scope:'owner_only' as const,ownerPlayerId:'p1'}})),
  ];
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,{...canonical,cards:{...canonical.cards,...loaded.cards}});
  processAbilityEvent(s,{id:'match-session-game-start',type:'game_start'});
  return session;
}
function replaced(s: ReturnType<typeof opening>['state']) {
  return s.cards.filter(c=>c.definitionId===fistId).map(c=>c.instanceId).sort();
}

it('replaces the sole highest and sole second without a choice or rebuilding the deck',()=>{
  const session=opening([5,2,4,3]);
  expect(replaced(session.state)).toEqual(['deck-0','deck-2']);
  expect(session.state.cards.map(c=>c.instanceId)).toEqual(['goredolf-opening','deck-0','deck-1','deck-2','deck-3']);
  expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
});
it.each([[5,4,4,2],[5,5,5,2]])('provides owner-only boundary selection %s and restores it without repeat payment',(...ranks)=>{
  const session=opening(ranks);
  const pending=session.state.abilityRuntime!.pendingDecision!;
  const allTied=ranks[0]===ranks[1];
  expect(pending.candidates).toEqual(allTied?['deck-0','deck-1','deck-2']:['deck-1','deck-2']);
  expect(pending.min).toBe(allTied?2:1);
  expect(pending.max).toBe(pending.min);
  expect(projectAbilityState(session.state,'p1').pendingDecision?.candidates).toEqual(pending.candidates);
  for(const actor of ['p2','spectator']) expect(projectAbilityState(session.state,actor).pendingDecision).toBeUndefined();
  const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());
  expect(restored.dispatchPlayerAction('p2',{type:'choose_target',decisionId:pending.id,selectedIds:['deck-2']}).ok).toBe(false);
  const submit=(selectedIds:string[])=>restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds});
  expect(submit(allTied?['deck-0','deck-3']:['deck-3']).ok).toBe(false);
  expect(replaced(restored.state)).toEqual([]);
  const picked=allTied?['deck-0','deck-2']:['deck-2'];
  const result=submit(picked);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(replaced(restored.state)).toEqual(['deck-0','deck-2']);
  expect(submit(picked).ok).toBe(false);
  expect(replaced(restored.state)).toEqual(['deck-0','deck-2']);
});
