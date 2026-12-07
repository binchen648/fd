import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const pids=['p1','p2','p3','p4','p5','p6','p7'];
const groups=[
 ['servant.robin','servant.boudica','servant.shuten','servant.nero','servant.arthur','servant.sitonai','servant.chiron'],
 ['servant.robin','servant.tristan','servant.iskandar','servant.vlad','servant.cu','servant.boudica','servant.shuten'],
];
it('opens and restores both seven-seat combinations of the eleven-candidate compiled pack',async()=>{
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 for(const ids of groups){
  const m=createMatchSession({seed:20261205,humanPlayerIds:pids,startingServantIds:ids});
  const s=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
  for(const id of ids){
   const player=s.state.players.find(p=>p.servantCardId===id)!;
   expect(player).toBeDefined();
   const cards=s.state.cards.filter(c=>c.ownerPlayerId===player.id);
   expect(cards.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(id+'.'))).toHaveLength(3);
   expect(cards.filter(c=>c.zone==='hand'||c.zone==='deck')).toHaveLength(12);
  }
  const r=s.state.players.find(p=>p.servantCardId==='servant.robin')!;
  expect(s.getPlayerView(pids.find(x=>x!==r.id)!).players.find(p=>p.id===r.id)?.servantPackage).toBeUndefined();
 }
});
async function stance(choice:'move'|'terrain', declare=true):Promise<number> {
 const {createMatchSession}=await import('../packages/rules/src/match-session');
 const {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns}=await import('../packages/rules/src/ability/interpreter');
 const {terrainBonusAt}=await import('../packages/rules/src/core/terrain-advantage');
 const m=createMatchSession({seed:20261205,humanPlayerIds:pids,startingServantIds:groups[0]!});
 const s=m.state, pack=s.abilityRuntime!.pack;
 const actor=s.players.find(p=>p.servantCardId==='servant.robin')!;
 const opponent=s.players.find(p=>p.id!==actor.id)!;
 const flags=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete flags.roundOpening;delete flags.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=actor.seat;
 const location=s.map.locations.find(l=>l.tags.includes('battlefield')&&l.terrainBonuses?.some(value=>value>0))!;
 const terrainSlot=location.terrainBonuses!.findIndex(x=>x>0);
 for(const p of s.players){p.mana=6;p.vp=10;if(p.id===actor.id||p.id===opponent.id) p.locationId=location.id; else delete p.locationId;}
 const id='servant.robin.skill.sc-robin-2', skill=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId===id)!;
 expect(skill).toBeDefined();
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 s.cards.push({instanceId:'helper',definitionId:'basic.strength.5',ownerPlayerId:actor.id,controllerPlayerId:actor.id,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:actor.id}},
  {instanceId:'enemy',definitionId:'basic.strength.3',ownerPlayerId:opponent.id,controllerPlayerId:opponent.id,zone:'attack_area',visibility:{scope:'public'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 s.abilityRuntime!.cardState.enemy={active:true,faceDown:false,playedRound:s.round.roundNumber};
 s.abilityRuntime!.revealedServants.push(actor.id);
 const send=(action:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction(actor.id,action);expect(r.ok,JSON.stringify({action,rejection:r.rejection})).toBe(true);
 };
 const activate=(id:string)=>({type:'activate_ability',cardInstanceId:skill.instanceId,abilityId:id} as const);
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:skill.instanceId});send({type:'stage_attack_card',cardInstanceId:'helper'});
 send({type:'confirm_staged_attack'});
 expect(s.players.find(p=>p.id===actor.id)!.mana).toBe(4);
 expect(s.abilityRuntime!.revealedServants).not.toContain(actor.id);
 let view=m.getPlayerView(actor.id).pendingDecision!;
 expect(view.candidates.slice().sort()).toEqual(['move','terrain']);
 expect(m.getPlayerView(opponent.id).pendingDecision).toBeUndefined();
 send({type:'choose_target',decisionId:view.id,selectedIds:[choice]});
 const before=terrainBonusAt(s,location.id,actor.id,terrainSlot)!;
 send(activate('sc-robin-2.action'));
 if(choice==='move'){
  view=m.getPlayerView(actor.id).pendingDecision!;
  const other=view.candidates.find(c=>c!==location.id)!;
  expect(other).toBeDefined();
  expect(m.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:view.id,selectedIds:['invalid-location']}).ok).toBe(false);
  send({type:'choose_target',decisionId:view.id,selectedIds:[other]});
  expect(s.players.find(p=>p.id===actor.id)!.locationId).toBe(other);
 }else{
  expect(m.getPlayerView(actor.id).pendingDecision).toBeUndefined();
  expect(before).toBeGreaterThan(0);
  expect(terrainBonusAt(s,location.id,actor.id,terrainSlot)).toBe(before*2);
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=actor.seat;
  if(declare) send(activate('sc-robin-2.declare'));
  (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  expect(m.battleHistory.find(b=>b.battlefieldId===location.id)?.winnerPlayerIds).toContain(actor.id);
  const events=s.abilityRuntime!.events.filter(e=>e.abilityId?.startsWith('sc-robin-2.win-'));
  if(declare) expect(events).toContainEqual(expect.objectContaining({type:'effect_resolved',playerId:actor.id}));
  else expect(events).toEqual([]);
 }
 return s.players.find(p=>p.id===actor.id)!.vp;
}
it('plays No Face May King under 8 mana, privately chooses move and follows an arrow',async()=>{await stance('move');});
it('doubles terrain and gains precisely two extra VP only after declaring and winning',async()=>{
 const control=await stance('terrain',false);
 expect(await stance('terrain',true)).toBe(control+2);
});

it.each(['early','late'] as const)('enforces Robin Independent Action priority and actual VP changes (%s)',async mode=>{
 const {createMatchSession}=await import('../packages/rules/src/match-session');
 const {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns}=await import('../packages/rules/src/ability/interpreter');
 const m=createMatchSession({seed:20261205,humanPlayerIds:pids,startingServantIds:groups[0]!});
 const s=m.state, pack=s.abilityRuntime!.pack, actor=s.players.find(p=>p.servantCardId==='servant.robin')!;
 const opponent=s.players.find(p=>p.id!==actor.id)!;
 const id='servant.robin.skill.sc-robin-1', skill=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId===id)!;
 expect(skill).toBeDefined();
 const flags=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete flags.roundOpening;delete flags.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=actor.seat;
 s.round.startingSeat=mode==='early'?actor.seat:actor.seat%7+1;
 for(const p of s.players){p.mana=20;p.vp=10;if([actor.id,opponent.id].includes(p.id))p.locationId='shinto';else delete p.locationId;}
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,ownerPlayerId:string,zone:'hand'|'attack_area')=>s.cards.push(
  {instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:zone==='hand'?{scope:'owner_only',ownerPlayerId}:{scope:'public'}});
 add('pair','basic.strength.3',actor.id,'hand');
 for(let i=0;i<3;i++)add('opp-'+i,'basic.strength.5',opponent.id,'attack_area');
 delete s.abilityRuntime;initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 for(let i=0;i<3;i++)s.abilityRuntime!.cardState['opp-'+i]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const stage={type:'stage_attack_card',cardInstanceId:skill.instanceId} as const;
 const send=(action:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction(actor.id,action);expect(r.ok,JSON.stringify({action,rejection:r.rejection})).toBe(true);};
 send({type:'skip_normal_move'});
 if(mode==='late'){
  expect(m.dispatchPlayerAction(actor.id,stage).ok).toBe(false);
  return;
 }
 send(stage);send({type:'stage_attack_card',cardInstanceId:'pair'});send({type:'confirm_staged_attack'});
 const vp=()=>s.players.find(p=>p.id===actor.id)!.vp;
 send({type:'activate_ability',cardInstanceId:skill.instanceId,abilityId:id+'.gain-vp'});
 expect(vp()).toBe(13);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=actor.seat;
 (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 expect(m.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([opponent.id]);
 expect(vp()).toBe(8);
});
