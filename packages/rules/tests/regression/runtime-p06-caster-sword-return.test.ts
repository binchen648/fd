import { expect, it } from 'vitest';
import { createPostOpeningSession, dispatch, humans, playPair } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';

const auth={persistenceSecret:'p06-caster-sword-test',persistenceScope:'p06-caster-sword'};
const swordId='servant.artoriac.skill.sc-artoriac-1';
const masterId='master.fiore.skill.s5';

it('Sword of Selection can return an actual current basic or dark attack, but not a face-up Master Skill',()=>{
  // Original card: apps/client/public/assets/fd/real/production-servants/servant.artoriac.skill.sc-artoriac-1.png.
  // Current-round non-skill card or face-down attack, not every non-servant-skill card.
  const table=createPostOpeningSession({...auth,seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:['master.fiore','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie']});
  const s=table.state;
  const owner=s.players.find(p=>p.servantCardId==='servant.artoriac')!;
  expect(owner.masterCardId).toBe('master.fiore');
  const actor=owner.id;
  const foe=s.players.find(p=>p.id!==actor)!.id;
  const sword=s.cards.find(c=>c.definitionId===swordId&&c.ownerPlayerId===actor)!.instanceId;
  expect(s.abilityRuntime!.pack.cards[masterId]?.cardType).toBe('master_skill');
  s.eventPlacements=[]; s.currentSituationModifiers=[];
  const start=(round:number)=>{
    for(const p of s.players){
      p.mana=12;
      p.locationId=p.id===actor?'miyama_town':'magic_workshop';
    }
    advanceAbilityPhase(s,'action',round);
    s.round.prioritySeat=owner.seat;
    dispatch(table,actor,{type:'skip_normal_move'});
  };
  start(1);
  playPair(table,actor,sword);
  advanceAbilityPhase(s,'round_end',1);
  advanceAbilityPhase(s,'advance',2);
  s.round.prioritySeat=owner.seat;
  const profile=s.cards.find(c=>c.definitionId==='master.fiore.skill.s1a'&&c.ownerPlayerId===actor)!;
  dispatch(table,actor,{type:'activate_ability',cardInstanceId:profile.instanceId,abilityId:'fiore.transcend.advance.paralysis'});
  const master=s.cards.find(c=>c.definitionId===masterId&&c.ownerPlayerId===actor&&c.zone==='skill')!.instanceId;
  start(2);
  expect(s.abilityRuntime!.cardState[sword]?.active).toBe(true);
  const basics=s.cards.filter(c=>c.ownerPlayerId===actor&&['deck','hand'].includes(c.zone)&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').sort((a,b)=>Number(b.zone==='hand')-Number(a.zone==='hand')).slice(0,2);
  expect(basics).toHaveLength(2);
  for(const c of basics){
    c.zone='hand';
    c.visibility={scope:'owner_only',ownerPlayerId:actor};
  }
  const [basic,dark]=basics.map(c=>c.instanceId) as [string,string];
  dispatch(table,actor,{type:'stage_attack_card',cardInstanceId:basic});
  dispatch(table,actor,{type:'stage_attack_card',cardInstanceId:dark,faceDown:true});
  dispatch(table,actor,{type:'stage_attack_card',cardInstanceId:master});
  dispatch(table,actor,{type:'confirm_staged_attack'});
  expect(s.abilityRuntime!.attackPlayFacts).toEqual(expect.arrayContaining([
    expect.objectContaining({instanceId:basic,round:2,faceDown:false}),
    expect.objectContaining({instanceId:dark,round:2,faceDown:true}),
    expect.objectContaining({instanceId:master,round:2,faceDown:false}),
  ]));
  expect(s.cards.find(c=>c.instanceId===master)?.zone).toBe('attack_area');
  advanceAbilityPhase(s,'battle',2);
  s.round.prioritySeat=owner.seat;
  dispatch(table,actor,{type:'activate_ability',cardInstanceId:sword,abilityId:'sc-artoriac-1.return-current-round-attack'});

  const restore=()=>restoreMatchSession(table.serializeSession(),auth);
  const restored=restore();
  const choice=restored.getPlayerView(actor).pendingDecision!;
  expect(choice.candidates).toEqual(expect.arrayContaining([basic,dark]));
  expect.soft(choice.candidates).not.toContain(master);
  for(const viewer of [foe,'spectator']){
    expect(restored.projectToClientState(viewer).pendingDecision).toBeUndefined();
    expect(JSON.stringify(restored.projectToClientState(viewer))).not.toContain(dark);
  }
  const command=(card:string)=>({type:'choose_target' as const,decisionId:choice.id,selectedIds:[card]});
  expect.soft(restored.dispatchPlayerAction(actor,command(master)).ok).toBe(false);
  expect.soft(restored.state.cards.find(c=>c.instanceId===master)?.zone).toBe('attack_area');
  for(const legal of [basic,dark]){
    const fork=restore();
    expect(fork.dispatchPlayerAction(actor,command(legal)).ok).toBe(true);
    expect(fork.state.cards.find(c=>c.instanceId===legal)?.zone).toBe('hand');
  }
});
