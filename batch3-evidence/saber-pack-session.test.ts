import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const pids=['p1','p2','p3','p4','p5','p6','p7'];
const groups=[
 ['servant.saber','servant.robin','servant.boudica','servant.shuten','servant.nero','servant.arthur','servant.sitonai'],
 ['servant.saber','servant.chiron','servant.tristan','servant.iskandar','servant.vlad','servant.cu','servant.shuten'],
];
it('opens and restores both seven-seat combinations covering the twelve compiled candidates',async()=>{
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 for(const ids of groups){
  const m=createMatchSession({seed:20261205,humanPlayerIds:pids,startingServantIds:ids});
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
  for(const id of ids){
   const player=restored.state.players.find(p=>p.servantCardId===id)!;
   expect(player).toBeDefined();
   const cards=restored.state.cards.filter(c=>c.ownerPlayerId===player.id);
   expect(cards.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(id+'.'))).toHaveLength(3);
   expect(cards.filter(c=>c.zone==='hand'||c.zone==='deck')).toHaveLength(12);
  }
  const s=restored.state.players.find(p=>p.servantCardId==='servant.saber')!;
  const opponent=pids.find(x=>x!==s.id)!;
  expect(restored.getPlayerView(opponent).players.find(p=>p.id===s.id)?.servantPackage).toBeUndefined();
 }
});

it('tests Saber Magic Resistance and paid Noble Bloom on the compiled card definitions',async()=>{
 const {createMatchSession}=await import('../packages/rules/src/match-session');
 const {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns,calculateCardPower}=await import('../packages/rules/src/ability/interpreter');
 const m=createMatchSession({seed:20261205,humanPlayerIds:pids,startingServantIds:groups[0]!});
 const s=m.state,pack=s.abilityRuntime!.pack;
 const actor=s.players.find(p=>p.servantCardId==='servant.saber')!;
 const opponent=s.players.find(p=>p.id!==actor.id)!;
 const s1=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='servant.saber.skill.sc-saber-1')!;
 const np=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='servant.saber.skill.sc-saber-np')!;
 const flags=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete flags.roundOpening;delete flags.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=actor.seat;
 for(const p of s.players){p.mana=18;p.vp=8;if([actor.id,opponent.id].includes(p.id))p.locationId='shinto';else delete p.locationId;}
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 s.cards.push({instanceId:'hostile-magic',definitionId:'card.carda2',ownerPlayerId:opponent.id,controllerPlayerId:opponent.id,
  zone:'attack_area',visibility:{scope:'public'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 s.abilityRuntime!.cardState['hostile-magic']={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const send=(action:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction(actor.id,action);expect(r.ok,JSON.stringify({action,rejection:r.rejection})).toBe(true);
 };
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:s1.instanceId});
 send({type:'stage_attack_card',cardInstanceId:np.instanceId});send({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.cardState[np.instanceId]?.paidManaOnPlay).toBe(8);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=actor.seat;
 expect(calculateCardPower(s,'hostile-magic').value).toBeGreaterThan(0);
 send({type:'activate_ability',cardInstanceId:s1.instanceId,abilityId:'sc-saber-1.magic-resistance'});
 expect(calculateCardPower(s,'hostile-magic').value).toBe(0);
 (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 expect(m.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toContain(actor.id);
 const vp=()=>s.players.find(p=>p.id===actor.id)!.vp;
 const before=vp();
 for(const key of ['sc-saber-1.noble-bloom','sc-saber-1.noble-bloom-extra-vp']){
  const action=m.getPlayerView(actor.id).legalActions.find(a=>a.type==='resolve_response'&&a.abilityId===key);
  expect(action).toBeDefined();
  if(action?.type!=='resolve_response')throw new Error('Missing Noble Bloom response');
  send(action);
 }
 expect(vp()).toBe(before+2);
});
