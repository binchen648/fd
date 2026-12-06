import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const mordred='servant.mordred',helm=mordred+'.skill.sc-mordred-1',np=mordred+'.skill.sc-mordred-2';
const humans=['p1','p2','p3','p4','p5','p6','p7'];
const groups=[
 [mordred,'servant.nero','servant.atalanta','servant.gil','servant.saber','servant.robin','servant.boudica'],
 ['servant.shuten','servant.arthur','servant.sitonai','servant.chiron','servant.tristan','servant.iskandar','servant.vlad'],
 ['servant.okita','servant.nero','servant.atalanta','servant.gil','servant.saber','servant.robin','servant.cu'],
];
it('opens and restores all 16 compiled candidates in legal seven-seat groups',async()=>{
 const api=await import('../packages/rules/src/match-session');
 expect(new Set(groups.flat()).size).toBe(16);
 for(const group of groups){
  const m=api.createMatchSession({seed:20261205,startingServantIds:group,humanPlayerIds:humans});
  const restored=api.restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
  for(const id of group){
   const p=restored.state.players.find(player=>player.servantCardId===id)!;
   const cards=restored.state.cards.filter(c=>c.ownerPlayerId===p.id);
   expect(cards.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(id+'.'))).toHaveLength(3);
   expect(cards.filter(c=>['hand','deck'].includes(c.zone))).toHaveLength(12);
  }
 }
});
it('restores both private helm steps and pays the selected burst once',async()=>{
 const api=await import('../packages/rules/src/match-session');
 let m=api.createMatchSession({seed:20261205,startingServantIds:groups[0]!,humanPlayerIds:humans});
 const s=m.state, p=s.players.find(x=>x.servantCardId===mordred)!,opp=s.players.find(x=>x.id!==p.id)!;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;delete mode.roundOpening;delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=p.seat;s.round.startingSeat=p.seat;
 for(const x of s.players){x.mana=12;x.vp=10;x.locationId=[p.id,opp.id].includes(x.id)?'shinto':'magic_workshop';}
 const pack=s.abilityRuntime!.pack;delete s.abilityRuntime;initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 for(const c of s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand')) c.zone='deck';
 const h=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===helm)!;
 const n=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===np)!;
 const other=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===mordred+'.skill.sc-mordred-3')!;
 const must=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction(p.id,cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);
 };
 const resume=()=>api.restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 const mana=()=>m.state.players.find(x=>x.id===p.id)!.mana;
 must({type:'skip_normal_move'});
 for(const c of [h,other])must({type:'stage_attack_card',cardInstanceId:c.instanceId});
 must({type:'confirm_staged_attack'});
 m.state.players.find(x=>x.id===p.id)!.mana=10;
 advanceAbilityPhase(s,'battle');
 must({type:'activate_ability',cardInstanceId:h.instanceId,abilityId:helm+'.close-and-play'});
 m=resume();
 expect(m.getPlayerView(opp.id).pendingDecision).toBeUndefined();
 let d=m.getPlayerView(p.id).pendingDecision!;
 expect(d).toBeDefined();
 must({type:'choose_target',decisionId:d.id,selectedIds:[n.instanceId]});
 m=resume();
 expect(m.getPlayerView(opp.id).pendingDecision).toBeUndefined();
 d=m.getPlayerView(p.id).pendingDecision!;
 expect(d).toBeDefined();
 const before=mana();
 must({type:'choose_target',decisionId:d.id,selectedIds:['mordred-helm-x:3']});
 expect(mana()).toBe(before-4);
 m=resume();
 expect(mana()).toBe(before-4);
 expect(m.state.cards.find(c=>c.instanceId===h.instanceId)?.zone).toBe('skill');
 expect(m.state.abilityRuntime!.cardState[n.instanceId]?.values?.['burst-paid']).toBe(3);
 expect(m.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:['mordred-helm-x:3']}).ok).toBe(false);
});
