import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { loadAuthoringJson } from '../../src/ability/loader';
import { amakusaOriginalLocked } from '../../src/ability/amakusa-linked-copy';

const MASTER='master.amakusa';
const S1A=MASTER+'.skill.s1a', S2=MASTER+'.skill.s2';
const load=()=>JSON.parse(readFileSync('data/authoring/masters/master.amakusa.playtest.json','utf8'));
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});

it('validates the exact frozen three-card shape and rejects authoring changed to permit free recruitment',()=>{
  const a=load(), c=a.cards.find((x:{id:string})=>x.id===S2);
  expect(loadAuthoringJson(a).report).toEqual([]);
  c.abilities[0].effects[0].baseCommandSealCost=0;
  expect(loadAuthoringJson(a).report.some(i=>i.abilityId==='amakusa.s2.vassalize')).toBe(true);
});

it('opens from seven real seats, schedules using pre-payment seals, and commits only an actually used physical copy',async()=>{
  const l=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  l.rules.archives=l.rules.archives.filter(x=>x.id!==MASTER);
  l.rules.archives.push(load());
  const pack=compileExecutableCardPack(l);
  vi.resetModules();vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...l,rules:pack}}));
  const rt=await import('../../src/match-session');
  const chars=Object.values(pack.characters);
  const mids=[MASTER,...chars.filter(x=>x.kind==='master'&&x.id!==MASTER).slice(0,6).map(x=>x.id)];
  const sids=['servant.shakespeare',...chars.filter(x=>x.kind==='servant'&&x.id!=='servant.shakespeare'&&pack.decks[x.id]?.length===12).slice(0,6).map(x=>x.id)];
  const auth={persistenceSecret:'only-test-amakusa-linked-copy',persistenceScope:'amakusa-linked-copy-test'};
  const session=rt.createMatchSession({...auth,seed:72,startingMasterIds:mids,startingServantIds:sids,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  for(let i=0;i<24;i++){
    const s=session.state,d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
    if(!d&&!w)break;
    const result=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  const s=session.state,m=s.players.find(p=>p.masterCardId===MASTER)!;
  const seats=[...s.players].sort((a,b)=>a.seat-b.seat);
  const servant=seats[(seats.findIndex(x=>x.id===m.id)+1)%7]!;
  const recruit=seats[(seats.findIndex(x=>x.id===m.id)+2)%7]!;
  const flags=(id:string)=>s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[id]??{};
  const expectVassalMark=(expected:boolean, projectedSession=session)=> {
    for (const viewer of [servant.id,m.id,recruit.id,'spectator:copy-test']) {
      const view=projectedSession.getPlayerView(viewer);
      const marks=(id:string)=>view.players.find(p=>p.id===id)?.tokens?.map(t=>t.id) ?? [];
      expect(marks(m.id)).toContain('amakusa.role.leader');
      const projectedLeader=view.players.find(p=>p.id===m.id)?.tokens?.find(t=>t.id==='amakusa.role.leader');
      expect(projectedLeader?.relatedPlayerIds).toEqual(expected ? [servant.id] : []);
      expect(marks(servant.id).includes('amakusa.role.vassal')).toBe(expected);
      expect(marks(recruit.id)).not.toContain('amakusa.role.vassal');
    }
  };
  expect(flags(m.id)['amakusa.leaderSeat']).toBe(m.seat);
  expect(flags(servant.id)['amakusa.memberSeat']).toBe(m.seat);
  expect(flags(servant.id)['amakusa.everMember']).toBe(1);
  s.round.activePhase='action';s.round.prioritySeat=m.seat;
  m.locationId='miyama_town';m.mana=18;s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[m.id]:{movement:'skipped',regularPlay:'pending'}}}};
  Object.assign(m,{commandSpells:3});Object.assign(recruit,{commandSpells:2});
  const cardS2=s.cards.find(c=>c.ownerPlayerId===m.id&&c.definitionId===S2)!;
  const open=session.dispatchPlayerAction(m.id,{type:'activate_ability',cardInstanceId:cardS2.instanceId,abilityId:'amakusa.s2.vassalize'});
  expect(open.ok,JSON.stringify(open.rejection)).toBe(true);
  let d=s.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain(recruit.id);
  expect(d.candidates).not.toContain(servant.id);
  expect(session.dispatchPlayerAction(m.id,{type:'choose_target',decisionId:d.id,selectedIds:[recruit.id]}).ok).toBe(true);
  expect((s.players.find(p=>p.id===m.id) as {commandSpells?:number}).commandSpells).toBe(1);
  expect(flags(recruit.id)['amakusa.pendingRound']).toBe(s.round.roundNumber+1);
  expect(flags(recruit.id)['amakusa.memberSeat']).toBeUndefined();

  const cardS1a=s.cards.find(c=>c.ownerPlayerId===m.id&&c.definitionId===S1A)!;
  const ability={type:'activate_ability' as const,cardInstanceId:cardS1a.instanceId,abilityId:'amakusa.s1a.copy'};
  const originals=s.cards.filter(c=>c.ownerPlayerId===servant.id&&c.zone==='skill'&&pack.cards[c.definitionId]?.cardType==='servant_skill'&&
    pack.cards[c.definitionId]?.playTiming.mode!=='ability_only'&&
    Number(pack.cards[c.definitionId]?.cardFace.cost)>0);
  const source=originals[0]!;
  expect(source).toBeDefined();
  expect(session.dispatchPlayerAction(m.id,ability).ok).toBe(false);
  expectVassalMark(true);
  // Fixture opens the physical card, not the character's true name.
  source.visibility={scope:'public'};
  expect(session.dispatchPlayerAction(m.id,ability).ok).toBe(true);
  d=s.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toEqual([source.instanceId]);
  expect(session.dispatchPlayerAction(m.id,{type:'choose_target',decisionId:d.id,selectedIds:[source.instanceId]}).ok).toBe(true);
  const copy=s.cards.find(c=>c.generatedBy===cardS1a.instanceId&&c.definitionId===source.definitionId)!;
  expect(copy.zone).toBe('skill');
  expectVassalMark(true);
  expect(amakusaOriginalLocked(s,source.instanceId,servant.id)).toBe(false);
  expect(rt.restoreMatchSession(session.serializeSession(),auth).state.cards.some(c=>c.instanceId===copy.instanceId)).toBe(true);
  const forged=session.serializeSession();
  forged.state.cards.find(c=>c.instanceId===copy.instanceId)!.generatedBy='bad-origin';
  expect(()=>rt.restoreMatchSession(forged,auth)).toThrow();
  const otherId=source.instanceId+':same-definition-negative';
  s.cards.push({...s.cards.find(c=>c.instanceId===source.instanceId)!,instanceId:otherId,visibility:{scope:'owner_only',ownerPlayerId:servant.id}});
  const stage={type:'stage_attack_card' as const,cardInstanceId:copy.instanceId};
  const mana=s.players.find(p=>p.id===m.id)!.mana;
  const command=(action:Parameters<typeof session.dispatchPlayerAction>[1])=>{
    const r=session.dispatchPlayerAction(m.id,action);
    expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  };
  s.players.find(p=>p.id===m.id)!.mana=0;
  expect(session.dispatchPlayerAction(m.id,stage).ok).toBe(false);
  expect(amakusaOriginalLocked(s,source.instanceId,servant.id)).toBe(false);
  s.players.find(p=>p.id===m.id)!.mana=mana;
  command(stage);
  expect(amakusaOriginalLocked(s,source.instanceId,servant.id)).toBe(false);
  command({type:'cancel_staged_attack'});
  expectVassalMark(true);
  expect(amakusaOriginalLocked(s,source.instanceId,servant.id)).toBe(false);
  expect(s.players.find(p=>p.id===m.id)!.mana).toBe(mana);
  command(stage);
  const base=s.cards.find(c=>c.ownerPlayerId===m.id&&pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  base.zone='hand';
  command({type:'stage_attack_card',cardInstanceId:base.instanceId});
  command({type:'confirm_staged_attack'});
  const cp=s.abilityRuntime!.cardState[copy.instanceId];
  expect(cp?.paidManaOnPlay).toBeGreaterThan(0);
  expect(amakusaOriginalLocked(s,source.instanceId,servant.id)).toBe(true);
  expect(amakusaOriginalLocked(s,otherId,servant.id)).toBe(false);
  expect(flags(servant.id)['amakusa.memberSeat']).toBeUndefined();
  expectVassalMark(false);
  expect(flags(servant.id)['amakusa.everMember']).toBe(1);

  // Restore the real signed post-use session, then use the canonical phase transition
  // from the same settled state to isolate the round-end and next-round boundaries.
  const restored=rt.restoreMatchSession(session.serializeSession(),auth);
  expectVassalMark(false,restored);
  expect(amakusaOriginalLocked(restored.state,source.instanceId,servant.id)).toBe(true);
  restored.state.round.prioritySeat=servant.seat;
  restored.state.players.find(p=>p.id===servant.id)!.mana=18;
  restored.state.modeState.actionTurns={version:1,round:restored.state.round.roundNumber,byPlayer:{[servant.id]:{movement:'skipped',regularPlay:'pending'}}};
  const tryStage=(cardInstanceId:string)=>restored.dispatchPlayerAction(servant.id,{type:'stage_attack_card',cardInstanceId});
  expect(tryStage(source.instanceId).ok).toBe(false);
  const unaffected=tryStage(otherId);
  expect(unaffected.ok,JSON.stringify(unaffected.rejection)).toBe(true);
  const {advanceAbilityPhase}=await import('../../src/ability/interpreter');
  advanceAbilityPhase(s,'round_end');
  expect(amakusaOriginalLocked(s,source.instanceId,servant.id)).toBe(false);
  expect(s.cards.find(c=>c.instanceId===copy.instanceId)?.zone).toBe('removed_from_game');
  advanceAbilityPhase(s,'round_start',s.round.roundNumber+1);
  expect(amakusaOriginalLocked(s,source.instanceId,servant.id)).toBe(false);
  expect(s.cards.find(c=>c.instanceId===copy.instanceId)?.zone).toBe('removed_from_game');
  expect(flags(recruit.id)['amakusa.memberSeat']).toBe(m.seat);
  expect(flags(recruit.id)['amakusa.pendingRound']).toBeUndefined();
  expect(flags(servant.id)['amakusa.everMember']).toBe(1);
});
