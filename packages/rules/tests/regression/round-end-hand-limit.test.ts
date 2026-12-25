import { describe, expect, it } from 'vitest';
import { createPostOpeningSession, humans, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';
import { validateRoundEndHandLimitDecision } from '../../src/ability/round-end-hand-limit';
import { orderedRoundPlayers } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';

const auth = { persistenceSecret: 'round-hand-limit-test', persistenceScope: 'round-hand-limit-test' };
function hand(s: Session, id: string) { return s.state.cards.filter(c => c.ownerPlayerId === id && c.zone === 'hand'); }
function setup(counts: Record<string, number>, ai = false, nobunaga = false) {
  const s = createPostOpeningSession({...auth,seed: 72,humanPlayerIds: ai ? [] : humans,preserveRosterOrder:true,...(nobunaga?{startingServantIds:['servant.nobunaga',...referenceSevenServants.slice(1)]}: {})});
  s.state.round.activePhase = 'round_end';
  s.state.round.startingSeat = 2;
  for (const p of s.state.players) {
    const desired = counts[p.id] ?? 3;
    for (const c of hand(s,p.id)) c.zone = 'deck';
    const cards = s.state.cards.filter(c => c.ownerPlayerId === p.id && c.zone === 'deck').slice(0,desired);
    expect(cards).toHaveLength(desired);
    for (const c of cards) {c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:p.id};}
  }
  return s;
}
function finalize(s: Session) { s['finalizeStandardRoundEnd'](); }
function pending(s: Session) { return s.state.abilityRuntime!.pendingDecision!; }
function choose(s: Session, actor: string, selectedIds: string[]) { return s.dispatchPlayerAction(actor,{ type:'choose_target', decisionId:pending(s).id, selectedIds }); }
function settled(s: Session) { return s.logs.some(e => e.type === 'standard_round_end_resolved' && e.round === 1); }

describe('round-end ordinary hand limit', () => {
  it.each([0,1,2,3])('does not open a window for %i cards', count => {
    const s=setup({p2:count}); finalize(s); expect(pending(s)).toBeUndefined(); expect(settled(s)).toBe(true);
  });
  it('requires exactly the excess, rejects foreign and duplicated selections, and follows round order', () => {
    const s=setup({p1:4,p2:5}); finalize(s);
    const d=pending(s); expect(d?.controllerId).toBe('p2'); expect(d.min).toBe(2); expect(d.max).toBe(2); expect(settled(s)).toBe(false);
    const [a,b,c]=d.candidates;
    const notHand=s.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='deck')!.instanceId;
    expect(s.dispatchPlayerAction('p2',{type:'pass_turn'}).ok).toBe(false);
    expect(choose(s,'p2',[]).ok).toBe(false);
    expect(choose(s,'p2',[a,notHand]).ok).toBe(false);
    for(const [actor,ids] of [['p2',[a]],['p2',[a,b,c]],['p2',[a,a]],['p1',[a,b]],['p2',[a,hand(s,'p1')[0]!.instanceId]]] as const){
      expect(choose(s,actor,[...ids]).ok).toBe(false); expect(pending(s)).toEqual(d); expect(hand(s,'p2')).toHaveLength(5);
    }
    expect(choose(s,'p2',[a,b]).ok).toBe(true); expect(hand(s,'p2')).toHaveLength(3);
    expect(s.state.cards.filter(c=>[a,b].includes(c.instanceId)).every(c=>c.zone==='discard')).toBe(true);
    expect(s.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:[a,b]}).ok).toBe(false);
    expect(pending(s).controllerId).toBe('p1'); expect(pending(s).min).toBe(1); expect(settled(s)).toBe(false);
    expect(choose(s,'p1',[pending(s).candidates[0]!]).ok).toBe(true); expect(hand(s,'p1')).toHaveLength(3); expect(pending(s)).toBeUndefined(); expect(settled(s)).toBe(true);
  });
  it('restores the authoritative choice and excludes other viewers from its private candidates', () => {
    let s=setup({p2:4}); finalize(s); const d=pending(s);
    expect(s.projectToClientState('p2').view.pendingDecision?.candidates).toEqual(d.candidates);
    for(const viewer of ['p1','spectator:limit']) {
      const projection=s.projectToClientState(viewer);
      expect(projection.view.pendingDecision).toBeUndefined();
      expect(projection.view.legalActions.some(a=>a.type==='choose_target')).toBe(false);
      for(const id of d.candidates) expect(projection.interactionWindows.some(w=>w.candidates?.some(c=>c.id===id))).toBe(false);
    }
    s=restoreMatchSession(JSON.parse(JSON.stringify(s.serializeSession())),auth); expect(pending(s)).toEqual(d);
    expect(choose(s,'p2',[d.candidates[0]!]).ok).toBe(true); expect(settled(s)).toBe(true);
  });
  it.each(['first','last'] as const)('uses Nero’s paid %s declaration for discard order', position => {
    const s=createPostOpeningSession({...auth,seed:20261205,humanPlayerIds:humans,preserveRosterOrder:true,
      startingServantIds:['servant.nero',...referenceSevenServants.slice(1)]});
    const owner=s.state.players.find(p=>p.servantCardId==='servant.nero')!;
    for(let i=0;i<humans.length&&s.state.round.prioritySeat!==owner.seat;i++) s.advanceToNextDecision();
    const source=s.state.cards.find(c=>c.controllerPlayerId===owner.id&&c.definitionId==='servant.nero.skill.sc-nero-3')!;
    expect(s.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-nero-3.emperor-privilege'}).ok).toBe(true);
    expect(choose(s,owner.id,[position]).ok).toBe(true);
    s.state.round.activePhase='round_end';
    s.state.round.startingSeat=2;
    const other=s.state.players.find(p=>p.seat===2)!;
    for(const p of [owner,other]) {
      for(const c of hand(s,p.id)) c.zone='deck';
      const cards=s.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='deck').slice(0,4);
      expect(cards).toHaveLength(4);
      for(const c of cards){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:p.id};}
    }
    const expected=position==='first'?[owner.id,other.id]:[other.id,owner.id];
    expect(orderedRoundPlayers(s.state).filter(p=>[owner.id,other.id].includes(p.id)).map(p=>p.id)).toEqual(expected);
    finalize(s);
    for(const id of expected){expect(pending(s)?.controllerId).toBe(id);expect(choose(s,id,[pending(s).candidates[0]!]).ok).toBe(true);}
    expect(settled(s)).toBe(true);
  });
  it('rejects restored hand-limit decisions stacked with unfinished responses', () => {
    const s=setup({p2:4});finalize(s);
    const r=s.state.abilityRuntime!; const d=pending(s); const order=orderedRoundPlayers(s.state);
    expect(validateRoundEndHandLimitDecision(s.state,d,order)).toBe(true);
    r.responseWindows.push({id:'round-end-conflict-test',kind:'response',opens:'round_end',controllerId:'p1',choices:[],
      event:{id:'round-end-conflict-event',type:'round_end'},passBehavior:'decline_this_window',order:'turn_order'});
    expect(validateRoundEndHandLimitDecision(s.state,d,order)).toBe(false);
    expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(s.serializeSession())),auth)).toThrow();
  });
  it('typed AI completes a mandatory owner choice rather than pausing', () => {
    const s=setup({p2:5},true);finalize(s);
    expect(s.stepAiOnce().acted).toBe(true);
    expect(hand(s,'p2')).toHaveLength(3);
    expect(settled(s)).toBe(true);
  });
  it('stages after actual cleanup and cannot start the next round until the choice settles', () => {
    const s=setup({p2:4});
    s.state.round.activePhase='cleanup';
    s['finishBattleRound']();
    expect(s.state.round.activePhase).toBe('round_end');
    expect(s['startNextRound']()).toBe(false);
    expect(pending(s)?.controllerId).toBe('p2');
    expect(choose(s,'p2',[pending(s).candidates[0]!]).ok).toBe(true);
    expect(s['startNextRound']()).toBe(true);
    expect(s.state.round.roundNumber).toBe(2);
    expect(hand(s,'p2')).toHaveLength(3);
  });
  it('does not count the special hand or independent pool', () => {
    const s=setup({p2:3});
    const pool=s.state.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='deck').slice(0,2);
    pool[0]!.zone='definition_side_hand';pool[1]!.zone='independent_deck';
    finalize(s);expect(pending(s)).toBeUndefined();expect(settled(s)).toBe(true);
  });
  it('returns automatic elimination events produced by the final selection', () => {
    const s=setup({p2:4},false,true);
    s.state.round.roundNumber=8;
    s.state.players.forEach((p,i)=>p.vp=10-i);
    const source=s.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.nobunaga.skill.sc-nobunaga-1')!;
    source.zone='attack_area';source.visibility={scope:'public'};
    s.state.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false,playedRound:8};
    finalize(s);expect(pending(s)?.controllerId).toBe('p2');
    const result=choose(s,'p2',[pending(s).candidates[0]!]);
    expect(result.ok).toBe(true);
    expect(result.events).toContainEqual(expect.objectContaining({type:'source_permanent_power_incremented',sourceCardId:source.instanceId}));
    expect(s.logs.some(e=>e.type==='standard_round_end_resolved'&&e.round===8)).toBe(true);
  });
  it('headless AI discards to the exact limit before ending', () => {
    const s=setup({p1:4,p2:5},true);
    const expected=new Map(['p1','p2'].map(id=>{
      const rank=(c:ReturnType<typeof hand>[number])=>s.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace;
      const choices=hand(s,id).sort((a,b)=>Number(rank(a)?.basePower??0)-Number(rank(b)?.basePower??0)||Number(rank(b)?.cost??0)-Number(rank(a)?.cost??0)||(a.instanceId < b.instanceId ? -1 : a.instanceId > b.instanceId ? 1 : 0));
      return [id,choices.slice(0,choices.length-3).map(c=>c.instanceId)];
    }));
    expect(s.runFullMatch({maxRounds:1})).toBe('round_end');
    for(const ids of expected.values()) expect(s.state.cards.filter(c=>ids.includes(c.instanceId)).every(c=>c.zone==='discard')).toBe(true);
    expect(hand(s,'p1')).toHaveLength(3); expect(hand(s,'p2')).toHaveLength(3); expect(settled(s)).toBe(true);
  });
});
