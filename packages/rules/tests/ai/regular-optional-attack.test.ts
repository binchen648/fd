import { expect, it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { HeuristicPolicy } from '../../src/ai/heuristic-policy';
import { hasRequiredAdditionalPlayMarker } from '../../src/ability/required-additional-play';
import type { AbilityCommand } from '../../src/ability/types';
import { createPostOpeningSession, finishOpening, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

type Session = ReturnType<typeof createPostOpeningSession>;
const p1='p1', p2='p2';
const confirm = {type:'confirm_staged_attack'} as const;
function create(servant='servant.artoriac') {
  return createPostOpeningSession({seed:72,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.sieg',...referenceSevenMasters.slice(1)],startingServantIds:[servant,...referenceSevenServants.slice(1)]});
}
function hand(s:Session,owner:string,definitions:string[]) {
  // Bounded later-turn fixture with actual opening deck members, no fabricated definitions or cards.
  const pool=s.state.cards.filter(c=>c.ownerPlayerId===owner&&['hand','deck'].includes(c.zone));
  const picked=definitions.map((id,i)=>pool.filter(c=>c.definitionId===id)[definitions.slice(0,i).filter(d=>d===id).length]!);
  expect(picked.every(Boolean)).toBe(true);
  for(const c of pool){c.zone=picked.includes(c)?'hand':'deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
  return picked.map(c=>c.instanceId);
}
function instance(s:Session,id:string){const c=s.state.cards.find(c=>c.ownerPlayerId===p1&&c.definitionId===id)!;expect(c).toBeDefined();return c.instanceId;}
function send(s:Session,who:string,cmd:AbilityCommand){const r=s.dispatchPlayerAction(who,cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);}
function stage(s:Session,who:string,id:string){const cmd={type:'stage_attack_card',cardInstanceId:id} as const;expect(s.getPlayerView(who).legalActions).toContainEqual(cmd);send(s,who,cmd);}
function setupAction(s:Session,round:number,mana:number,rivalCards?:string[]){
  const state=s.state;state.eventPlacements=[];delete state.currentSituationCardId;state.currentSituationModifiers=[];
  Object.assign(state.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{}});
  for(const p of state.players){p.locationId=p.seat<=2?'miyama_town':'shinto';p.mana=10;p.commandSpells=0;}
  state.players[0]!.mana=mana;
  advanceAbilityPhase(state,'action',round);initializeActionTurns(state);
  if(rivalCards){
    // The rival's threat is real paid ordinary play and its public attack projection.
    const cards=hand(s,p2,rivalCards);state.round.startingSeat=2;state.round.prioritySeat=2;
    send(s,p2,{type:'skip_normal_move'});for(const id of cards)stage(s,p2,id);send(s,p2,confirm);
  }
  state.round.prioritySeat=1;send(s,p1,{type:'skip_normal_move'});
}
function aiReady(s:Session){Object.assign(s,{humanPlayerIds:humans.slice(1),aiPolicy:new HeuristicPolicy()});}
function step(s:Session){const result=s.stepAiOnce();expect(result.acted,JSON.stringify(result)).toBe(true);return result;}
function staged(s:Session){return s.getPlayerView(p1).stagedAttacks?.find(row=>row.playerId===p1)?.cards??[];}
function canStage(s:Session,id:string){return s.getPlayerView(p1).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&!a.faceDown);}
function canConfirm(s:Session){expect(s.getPlayerView(p1).legalActions).toContainEqual(confirm);}
function completes(s:Session,count:number){expect(step(s).actionType).toBe('confirm_staged_attack');expect(s.getPlayerView(p1).actionTurn?.regularPlay).toBe('complete');expect(s.getPlayerView(p1).playSummary?.attacksDeclaredThisRound).toBe(count);}

it('keeps the formal basic-only AI candidate classification disjoint from both authored additional kinds',()=>{
  const cards=Object.values(create().state.abilityRuntime!.pack.cards).filter(c=>c.cardType==='basic_attack');
  expect(cards.length).toBeGreaterThan(0);
  expect(cards.filter(c=>c.additionalPlay===true||hasRequiredAdditionalPlayMarker(c)).map(c=>c.id)).toEqual([]);
});

it('chooses a genuinely useful optional third basic attack through the real AI command path',()=>{
  const s=create();const ids=hand(s,p1,['card.carda1','card.cardq1','card.carda4']);setupAction(s,2,11,['card.cardq4','card.cardb1']);
  expect(s.getPlayerView(p1).players.find(p=>p.id===p2)?.totalPower).toBe(7);
  stage(s,p1,ids[0]!);stage(s,p1,ids[1]!);canConfirm(s);expect(canStage(s,ids[2]!)).toBe(true);
  aiReady(s);expect(step(s)).toMatchObject({actionType:'stage_attack_card'});expect(staged(s).map(c=>c.cardInstanceId)).toEqual(ids);
  completes(s,3);expect(s.state.players[0]!.mana).toBe(10);
});

it('confirms two without wasting a third basic attack when the already staged pair wins',()=>{
  const s=create();const ids=hand(s,p1,['card.carda3','card.carda3','card.carda4']);setupAction(s,2,11,['card.cardb1','card.cardq1']);
  expect(s.getPlayerView(p1).players.find(p=>p.id===p2)?.totalPower).toBe(4);
  stage(s,p1,ids[0]!);stage(s,p1,ids[1]!);canConfirm(s);expect(canStage(s,ids[2]!)).toBe(true);
  aiReady(s);completes(s,2);expect(s.state.cards.find(c=>c.instanceId===ids[2])?.zone).toBe('hand');
});

it('keeps a legal optional card when the opponent has not committed a public attack',()=>{
  const s=create();const ids=hand(s,p1,['card.carda1','card.cardq1','card.carda4']);setupAction(s,2,11);
  expect(s.getPlayerView(p1).players.find(p=>p.id===p2)?.totalPower).toBeUndefined();
  stage(s,p1,ids[0]!);stage(s,p1,ids[1]!);canConfirm(s);expect(canStage(s,ids[2]!)).toBe(true);
  aiReady(s);completes(s,2);expect(s.state.cards.find(c=>c.instanceId===ids[2])?.zone).toBe('hand');
});

it('does not change the ordinary two-attack ceiling when the optional entitlement is absent',()=>{
  const s=create();const ids=hand(s,p1,['card.carda1','card.cardq1','card.carda4']);setupAction(s,2,10,['card.cardq4','card.cardb1']);
  stage(s,p1,ids[0]!);stage(s,p1,ids[1]!);canConfirm(s);expect(canStage(s,ids[2]!)).toBe(false);
  aiReady(s);completes(s,2);
});

it('confirms the legal pair rather than attempting an unaffordable or dark optional third',()=>{
  const s=create('servant.atalanta');hand(s,p1,[]);setupAction(s,1,12);
  stage(s,p1,instance(s,'servant.atalanta.skill.sc-atalanta-1'));send(s,p1,confirm);advanceAbilityPhase(s.state,'round_end',1);
  const ids=hand(s,p1,['card.cardq3','card.cardq3','card.cardq3']);setupAction(s,2,11,['card.cardq4','card.cardb1']);
  expect(ids.map(id=>s.getPlayerView(p1).cards.find(c=>c.instanceId===id)?.currentManaCost)).toEqual([4,4,4]);
  stage(s,p1,ids[0]!);stage(s,p1,ids[1]!);canConfirm(s);expect(canStage(s,ids[2]!)).toBe(false);
  aiReady(s);completes(s,2);expect(s.state.players[0]!.mana).toBe(3);
});

it('does not reinterpret a nonbasic additionalPlay offer as the third ordinary card',()=>{
  const s=create('servant.mechaeli');const ids=hand(s,p1,['card.cardq1','card.cardb1']);setupAction(s,2,11,['card.cardb1','card.cardb2']);
  const extra=instance(s,'servant.mechaeli.skill.sc-mechaeli-1');stage(s,p1,ids[0]!);stage(s,p1,ids[1]!);canConfirm(s);expect(canStage(s,extra)).toBe(true);
  aiReady(s);completes(s,2);expect(s.state.cards.find(c=>c.instanceId===extra)?.zone).toBe('skill');
});

it('preserves confirmation of a legally staged required additional card without treating it as ordinary',()=>{
  const s=create('servant.sigurd');const ids=hand(s,p1,['card.cardq1','card.cardq2','card.cardq3']);setupAction(s,2,11,['card.cardq4','card.cardb1']);
  stage(s,p1,ids[0]!);stage(s,p1,ids[1]!);const extra=instance(s,'servant.sigurd.skill.sc-sigurd-3');stage(s,p1,extra);
  expect(staged(s).find(c=>c.cardInstanceId===extra)?.slotKind).toBe('additional');canConfirm(s);expect(canStage(s,ids[2]!)).toBe(true);
  aiReady(s);completes(s,2);expect(s.state.cards.find(c=>c.instanceId===extra)?.zone).toBe('attack_area');
});

it('preserves the confirmed payment variant of the real generated Balmung without guessing its special quote',()=>{
  const s=create();const ids=hand(s,p1,['card.carda1','card.cardq1','card.carda4']);setupAction(s,2,9,['card.cardq4','card.cardb1']);
  s.state.players[0]!.commandSpells=1;
  const dragon=instance(s,'master.sieg.skill.s1a');send(s,p1,{type:'activate_ability',cardInstanceId:dragon,abilityId:'master.sieg.skill.s1a.dragon-command'});
  expect(s.state.players[0]!.mana).toBe(11);
  const sword=instance(s,'master.sieg.skill.s2');stage(s,p1,sword);
  const pending=s.getPlayerView(p1).pendingDecision!;expect(pending.candidates).toContain('paid');send(s,p1,{type:'choose_target',decisionId:pending.id,selectedIds:['paid']});
  stage(s,p1,ids[0]!);canConfirm(s);expect(canStage(s,ids[2]!)).toBe(true);
  expect(staged(s).find(c=>c.cardInstanceId===sword)).toMatchObject({siegBalmungPayment:'paid'});
  aiReady(s);completes(s,2);expect(s.state.players[0]!.mana).toBe(7);
});

it.each([['card.cardb1',7,false],['card.cardb2',8,false],['card.cardb2',8,true]] as const)('plans optional attacks against %s at power %i and confirms once (AI opening %s)',(second,rivalPower,auto)=>{
  const s=create('servant.kinggil');hand(s,p1,[]);setupAction(s,2,12);
  stage(s,p1,instance(s,'servant.kinggil.skill.sc-kinggil-1'));send(s,p1,confirm);advanceAbilityPhase(s.state,'round_end',2);
  setupAction(s,3,12);stage(s,p1,instance(s,'servant.kinggil.skill.sc-kinggil-3'));send(s,p1,confirm);
  advanceAbilityPhase(s.state,'round_end',3);
  // The real nonresidual cleanup retires last round's Cannon; otherwise its
  // 13 power makes already winning the correct reason to decline extra cards.
  s['discardRoundAttackAreaCards']();
  expect(s.state.cards.find(c=>c.instanceId===instance(s,'servant.kinggil.skill.sc-kinggil-3'))?.zone).not.toBe('attack_area');
  s['startRound'](4,s.state,1);finishOpening(s);
  expect(s.state.abilityRuntime!.roundPlayBonuses).toEqual([expect.objectContaining({beneficiaryId:p1,dueRound:4,drawn:true})]);
  expect(s.state.cards.filter(c=>c.ownerPlayerId===p1&&c.zone==='hand')).toHaveLength(5);
  const ids=hand(s,p1,['card.cardb1','card.cardq1','card.cardb2','card.cardq2']);setupAction(s,4,11,['card.cardq4',second]);
  expect(s.getPlayerView(p1).playSummary?.attackAllowance).toBe(4);
  expect(s.getPlayerView(p1).players.find(p=>p.id===p2)?.totalPower).toBe(rivalPower);
  expect(ids.map(id=>s.getPlayerView(p1).cards.find(c=>c.instanceId===id)?.currentPower)).toEqual([2,2,3,3]);
  if(auto) {
    aiReady(s);
    expect(step(s).actionType).toBe('stage_attack_card');
    expect(step(s).actionType).toBe('stage_attack_card');
  } else {
    stage(s,p1,ids[0]!);stage(s,p1,ids[1]!);
    aiReady(s);
  }
  canConfirm(s);
  expect(step(s).actionType).toBe('stage_attack_card');expect(staged(s)).toHaveLength(3);
  expect(step(s).actionType).toBe('stage_attack_card');expect(staged(s)).toHaveLength(4);
  completes(s,4);expect(new Set(s.state.cards.filter(c=>ids.includes(c.instanceId)&&c.zone==='attack_area').map(c=>c.instanceId)).size).toBe(4);
},30000);

it('plans the first two slots with an optional allowance and saves the stronger basic when already winning',()=>{
  const s=create();
  const ids=hand(s,p1,['card.carda3','card.carda3','card.carda4']);
  setupAction(s,2,11,['card.cardb1','card.cardq1']);
  expect(s.getPlayerView(p1).playSummary?.attackAllowance).toBe(3);
  expect(s.getPlayerView(p1).players.find(p=>p.id===p2)?.totalPower).toBe(4);
  expect(ids.every(id=>canStage(s,id))).toBe(true);
  aiReady(s);
  expect(step(s).actionType).toBe('stage_attack_card');
  expect(step(s).actionType).toBe('stage_attack_card');
  expect(staged(s).map(c=>c.cardInstanceId).sort()).toEqual(ids.slice(0,2).sort());
  completes(s,2);
  expect(s.state.cards.find(c=>c.instanceId===ids[2])?.zone).toBe('hand');
});
