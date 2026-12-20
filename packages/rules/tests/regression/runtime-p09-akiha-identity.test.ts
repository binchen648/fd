import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import type { MatchSession } from '../../src/match-session';
import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';

const id='master.akiha',red=id+'.skill.s2';
const auth={persistenceSecret:'p09-akiha-identity',persistenceScope:'p09:akiha'};
type Fact={source?:{id?:string;abilityId?:string};playerId?:string;audience?:string;change?:{kind?:string;identity?:string}};

it.each([14,15,18])('P09 treats bloodlust %s as identity only after a genuine transformation', (stacks)=>{
  const m=createMatchSession({...auth,seed:17,preserveRosterOrder:true,
    startingMasterIds:[id,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.artoriac','servant.morgan','servant.drake','servant.achilles','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  for(let n=0;n<28;n++){
    const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
    if(!d&&!w)break;
    const out=m.dispatchPlayerAction(d?.controllerId??w!.controllerId,d?
      {type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}:
      {type:'decline_this_window',windowId:w!.id});
    expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
  }
  const s=m.state;
  const player=s.players.find(p=>p.masterCardId===id)!;
  const issuer=s.players.find(p=>p.servantCardId==='servant.morgan')!;
  const other=s.players.find(p=>p.id!==player.id&&p.id!==issuer.id)!;
  expect(player.id).toBe('p1');
  const source=s.cards.find(c=>c.ownerPlayerId===player.id&&c.definitionId===red)!;
  s.round.activePhase='action';s.round.prioritySeat=issuer.seat;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){p.locationId='magic_workshop';p.mana=12;p.vp=10;}
  player.locationId=other.locationId='shinto';
  seedPaidRulerPlay(s,issuer.id,'servant.morgan.skill.sc-morgan-3');
  const option=m.getPlayerView(issuer.id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='sc-morgan-3.ruler-binding');
  expect(option).toBeDefined();
  const grant=m.dispatchPlayerAction(issuer.id,option!);
  expect(grant.ok,JSON.stringify(grant.rejection)).toBe(true);
  const decision=s.abilityRuntime!.pendingDecision!;
  const update=m.dispatchPlayerAction(issuer.id,{type:'choose_target',decisionId:decision.id,selectedIds:[player.id,other.id]});
  expect(update.ok,JSON.stringify(update.rejection)).toBe(true);
  const rt=s.abilityRuntime!;
  const binding=rt.rulerSealBindings.find(b=>b.boundPlayerId===player.id)!;
  expect(binding).toBeDefined();
  ((rt.structuredPlayerFlagsByPlayer??={})[player.id]??={})['akiha.bloodlust']=stacks;
  const viewers=[player.id,other.id,'spectator:p09'];
  const facts=(room:MatchSession,viewer:string)=>room.projectToClientState(viewer).logs.flatMap(log=>(log.payload?.automaticFacts??[]) as Fact[])
    .filter(f=>f.change?.kind==='identity'&&f.source?.id===source.instanceId);
  for(const viewer of viewers)expect(facts(m,viewer)).toHaveLength(0);

  s.round.activePhase='battle';s.round.prioritySeat=s.round.startingSeat;
  for(let n=0;n<30&&m.state.round.activePhase==='battle';n++){
    const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
    const result=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      w?m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):
      m.passPriority(m.projectToClientState().priorityPlayerId!);
    if(!result.ok&&result.rejection?.code==='battle_settling'){m.advanceToNextDecision();continue;}
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  expect(s.round.activePhase).toBe('round_end');
  const transformed=stacks===18;
  expect(s.abilityRuntime!.events.filter(e=>e.type==='akiha_red_vermilion_transformed'&&e.playerId===player.id)).toHaveLength(transformed?1:0);
  expect(s.abilityRuntime!.rulerSealBindings.some(b=>b.id===binding.id)).toBe(!transformed);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  for(const room of [m,restored])for(const viewer of viewers){
    expect(facts(room,viewer)).toMatchObject(transformed?[{playerId:player.id,audience:'public',
      source:{id:source.instanceId,abilityId:'akiha.s2.transform'},change:{kind:'identity',identity:'red_vermilion'}}]:[]);
    if(viewer.startsWith('spectator:'))expect(JSON.stringify(room.projectToClientState(viewer))).not.toContain(binding.id);
  }
});
