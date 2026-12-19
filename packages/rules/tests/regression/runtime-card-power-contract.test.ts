import {describe,expect,it} from 'vitest';
import {MatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase} from '../../src/ability/interpreter';
import {deriveBattleParticipantsFromState} from '../../src/core/combat-resolver';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';

const auth={persistenceSecret:'card-power-contract-fixture',persistenceScope:'power-contract'};
const field='miyama_town';
const event='event.witch_on_the_holy_night.magic_bullet';
function fixture(second?:string){
  const mates=Object.entries(pack.rules.decks).filter(([id,deck])=>deck.length===12&&id!=='servant.ozymandias').slice(0,6).map(([id])=>id);
  const session=new MatchSession({...auth,seed:17,preserveRosterOrder:true,
    startingMasterIds:['master.kayneth','master.bazett','master.waver','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.ozymandias',...(second?[second,...mates.filter(m=>m!==second).slice(0,5)]:mates)],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  const {state}=session;
  const perform=(id:string,action:Parameters<MatchSession['dispatchPlayerAction']>[1])=>{
    const res=session.dispatchPlayerAction(id,action);expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
  };
  for(let i=0;i<24;i++){
    const r=state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(d)perform(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)perform(w.controllerId,{type:'decline_this_window',windowId:w.id});
    else break;
  }
  const card=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.ozymandias.skill.sc-ozymandias-2')!;
  state.eventPlacements=[];state.currentSituationModifiers=[];
  for(const p of state.players){p.locationId=p.id==='p1'||p.id==='p2'?field:'magic_workshop';p.mana=20;}
  advanceAbilityPhase(state,'action',4);state.round.prioritySeat=1;
  perform('p1',{type:'skip_normal_move'});perform('p1',{type:'stage_attack_card',cardInstanceId:card.instanceId});
  perform('p1',{type:'stage_attack_card',cardInstanceId:'p1-basic.luck-1'});perform('p1',{type:'confirm_staged_attack'});
  state.currentSituationCardId='situation.perfect_flow';
  state.currentSituationModifiers=[{sourceId:'situation.perfect_flow',targetTag:'魔术',condition:'has_attribute',value:2}];
  state.eventPlacements=[{locationId:field,eventCardId:event,visibility:{scope:'public'},
    battleModifiers:[{sourceId:event,targetTag:'魔术',condition:'has_attribute',value:3}]}];
  return {session,id:card.instanceId};
}
const row=(s:MatchSession,id:string,who='p1')=>s.getPlayerView(who).cards.find(c=>c.instanceId===id);
const settled=(s:MatchSession,id:string)=>deriveBattleParticipantsFromState(s.state,field,['p1'])[0]!.attackCards!.find(c=>c.instanceId===id)?.power;
describe('single card power contract',()=>{
  it('shares 4 → 6 → 9 → 18 across actual battle and the visible card; battle updates on the same entity',()=>{
    const {session,id}=fixture();
    expect(settled(session,id)).toBe(18);
    expect(row(session,id)).toMatchObject({currentPower:18,powerBreakdown:[
      {stage:'base',after:4},{stage:'situation',before:4,after:6},{stage:'event',before:6,after:9},
      {stage:'player_card',before:9,after:18}]});
  });
  it('applies an actual battle-stage single-attack adjustment after the earlier on-play multiplier, not to total power',()=>{
    const {session,id}=fixture();
    const {state}=session; advanceAbilityPhase(state,'battle');
    // Isolate a later battle adjustment on the same source so ordering cannot accidentally pass by seat.
    const ongoing=state.abilityRuntime!.ongoingEffects.find(o=>o.sourceCardId===id&&o.abilityId.endsWith('.on-play-double'))!;
    state.abilityRuntime!.ongoingEffects.push({...ongoing,id:'fixture.battle-adjustment',abilityId:'fixture.battle-adjustment',installedPhase:'battle',
      ruleModifiers:[{sourceCardId:id,controllerId:'p1',definition:{id:'fixture.battle-adjustment',rule:'attack.currentPower',
        operation:'add',value:-2,scope:{object:'source_card'}}}]} as typeof ongoing);
    expect(settled(session,id)).toBe(16);
    const visible=row(session,id)!;expect(visible).toMatchObject({currentPower:16,powerBreakdown:[
      {stage:'base',after:4},{stage:'situation',after:6},{stage:'event',after:9},
      {stage:'player_card',after:18},{stage:'battle',before:18,after:16}]});
    const lines=(visible as unknown as {powerBreakdown:{labelZh:string}[]}).powerBreakdown;
    expect(lines[1]!.labelZh).toContain('完美的流动');
    expect(lines[2]!.labelZh).toContain('魔弹');
    expect(lines[3]!.labelZh).toContain('热砂狮身兽');
    expect(lines.every(l=>/[\u3400-\u9fff]/u.test(l.labelZh))).toBe(true);
    expect(row(session,id,'p2')).toEqual(expect.objectContaining({currentPower:16,powerBreakdown:lines}));
  });
  it('does not name a hidden modifier just because a different battlefield has the same public event',()=>{
    const {session,id}=fixture(), hidden=session.state.eventPlacements[0]!;
    hidden.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    session.state.eventPlacements.push({...hidden,locationId:'shinto',visibility:{scope:'public'}});
    for(const who of ['p2','spectator:contract']){
      const actual=row(session,id,who);
      expect(actual).toBeDefined();
      expect(actual?.powerBreakdown).toBeUndefined();
      expect(actual?.currentPower).toBeUndefined();
    }
  });
  it('strips the finished round multiplier before saving the retained source, without waiting for the next round',()=>{
    const {session,id}=fixture();
    // No environmental power here: observe the lifetime of the on-play effect itself.
    session.state.eventPlacements=[];session.state.currentSituationModifiers=[];
    expect(row(session,id)?.currentPower).toBe(8);
    advanceAbilityPhase(session.state,'round_end');
    expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
    const loaded=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),auth);
    for(const s of [session,loaded]){
      expect(s.state.abilityRuntime!.ongoingEffects.filter(o=>o.sourceCardId===id&&o.abilityId.endsWith('.on-play-double'))).toHaveLength(0);
      expect(row(s,id)).toMatchObject({zone:'attack_area',currentPower:4});
    }
  });
  it('retains the actual Sphinx without its on-play multiplier at the next round and across signed restore',()=>{
    const {session,id}=fixture();
    (session as unknown as {startRound(round:number):void}).startRound(5);
    session.state.eventPlacements=[];session.state.currentSituationModifiers=[];
    const loaded=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),auth);
    for(const s of [session,loaded]){
      expect(s.state.abilityRuntime!.ongoingEffects.some(o=>o.sourceCardId===id&&o.abilityId.endsWith('.on-play-double'))).toBe(false);
      expect(row(s,id)).toMatchObject({zone:'attack_area',currentPower:4});
      expect(row(s,id)).toMatchObject({powerBreakdown:[{stage:'base',before:4,after:4}]});
    }
  });
});

it('compares the same final single-card power in ability rules as in the battlefield result',async()=>{
  const {calculateCardPower}=await import('../../src/ability/interpreter');
  const {session,id}=fixture();
  expect(calculateCardPower(session.state,id).value).toBe(settled(session,id));
  expect(calculateCardPower(session.state,id,0).value).toBe(8);
});

it('classifies native Muramasa battle gains written to roundPowerBonus as combat, not a player-card bonus',()=>{
  const {session}=fixture('servant.muramasa'),s=session.state;
  s.currentSituationModifiers=[];s.eventPlacements=[];
  const id=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.muramasa.skill.sc-muramasa-2')!.instanceId;
  const c=s.cards.find(x=>x.instanceId===id)!;c.zone='attack_area';c.visibility={scope:'public'};
  const rt=s.abilityRuntime!;rt.cardState[id]={...rt.cardState[id]!,active:true,faceDown:false,playedRound:4};
  advanceAbilityPhase(s,'battle');
  s.abilityRuntime!.cardState[id]!.roundPowerBonus={round:s.round.roundNumber,amount:2,sourceAbilityId:'servant.muramasa.skill.sc-muramasa-2.tameshigiri'};
  const lines=row(session,id,'p2')?.powerBreakdown??[];
  expect(lines[lines.length-1]).toMatchObject({stage:'battle',before:3,after:5});
});

const cardIds=Object.keys(pack.rules.cards).sort();
const batches=Array.from({length:Math.ceil(cardIds.length/32)},(_,i)=>cardIds.slice(i*32,(i+1)*32));
describe('formal catalog: public current-power contract, not a playability simulation',()=>{
  for(const [batch,ids] of batches.entries()) it('checks catalog partition '+(batch+1),async()=>{
    const {calculateCardPower,classifyCardPlay}=await import('../../src/ability/interpreter');
    const {session,id}=fixture(),s=session.state,rt=s.abilityRuntime!;
    rt.ongoingEffects=[];
    (rt.firstActivationRoundByCard??={})[id]=s.round.roundNumber;
    const physical=s.cards.find(c=>c.instanceId===id)!;
    // Nonzero stored values exercise the formulas, without pretending that their source abilities were played.
    Object.assign(rt.cardState[id]!,{values:{'chaos.beast999-power':7,first_activation_round:4,memory:6,removed_event_power:3}});
    for(const definitionId of ids){
      const d=rt.pack.cards[definitionId];expect(d,definitionId).toBeDefined();
      if(classifyCardPlay(d).playKind!=='attack') continue;
      physical.definitionId=definitionId;
      const read=calculateCardPower(s,id).value;
      const actual=settled(session,id);
      expect(actual,definitionId).toBe(read);
      const visible=row(session,id,'p2');
      expect(visible?.currentPower,definitionId).toBe(read);
      const steps=visible?.powerBreakdown??[];
      expect(steps[steps.length-1]?.after,definitionId).toBe(read);
      expect(steps.every((line,i)=>!i||steps[i-1]!.after===line.before),definitionId).toBe(true);
      const order=['base','situation','event','player_card','battle'];
      expect(steps.every((line,i)=>!i||order.indexOf(steps[i-1]!.stage)<=order.indexOf(line.stage)),definitionId).toBe(true);
    }
  });
});

describe('authoritative battle subtotal and active-event projection',()=>{
  it('freezes typed zero and contribution groups into the settled row and keeps them live before settlement',async()=>{
    const {session}=fixture(); const s=session.state, p=s.players.find(x=>x.id==='p1')!;
    advanceAbilityPhase(s,'battle'); s.eventPlacements=[];s.currentSituationModifiers=[];
    const {projectCurrentPlayerPowerBreakdowns,resolveBattlefield}=await import('../../src/core/combat-resolver');
    const live=projectCurrentPlayerPowerBreakdowns(s,[p.id])[p.id]!;
    expect(live).toMatchObject({terrainBonus:0,abilityModifier:0,otherModifier:0,totalModifier:0});
    s.currentSituationModifiers=[{sourceId:'situation.perfect_flow',targetTag:'魔术',condition:'has_attribute',value:2}];
    const result=resolveBattlefield(s,{battlefieldId:field,revealHiddenEvents:true,participants:[
      {playerId:p.id,totalPower:4,terrainSlotIndex:0,attackTags:['魔术'],externalSkillEffects:[{
        sourceCardDefinitionId:'public.fixture',ownerPlayerId:p.id,skillId:'fixture.skill',
        combatModifiers:[{sourceId:'fixture.skill',targetTag:'魔术',value:-1}]}]},
      {playerId:'p2',totalPower:1,attackTags:[]}]});
    const battle=result.nextState.battleResults.at(-1)!;
    session.battleHistory.push(battle);
    const r=session.projectToClientState('p2').battleBreakdowns.at(-1)!.participantBreakdowns.find(x=>x.playerId===p.id)!;
    expect(battle.participantBreakdowns.find(x=>x.playerId===p.id)).not.toHaveProperty('abilityModifier');
    const terrain=s.map.locations.find(l=>l.id===field)!.terrainBonuses![0]!;
    expect(r).toMatchObject({basePower:4,abilityModifier:-1,terrainBonus:terrain,otherModifier:2,
      totalModifier:terrain+1,effectivePower:5+terrain});
  });
  it('links only an actually applied event adjustment to its public physical field',()=>{
    const {session,id}=fixture();
    for(const who of ['p1','p2','spectator:contract']){
      const visible=row(session,id,who)!;
      expect(visible.powerBreakdown?.find(step=>step.stage==='event')).toMatchObject({
        before:6,after:9,eventSource:{definitionId:event,placementLocationId:field,battlefieldId:field,name:'魔弹'}
      });
    }
  });
});
