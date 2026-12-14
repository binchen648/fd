import {describe,expect,it} from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {projectCurrentPlayerPowers} from '../../src/core/combat-resolver';

const dan='master.dan';
const humans=['p1','p2','p3','p4','p5','p6','p7'];
const seedMasters=[dan,'master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'];
const create=()=>{
  const s=createMatchSession({seed:72,startingMasterIds:seedMasters,humanPlayerIds:humans});
  for(let i=0;i<40;i++){
    const r=s.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)break;
    const res=d?s.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      s.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
  }
  const p=s.state.players.find(p=>p.masterCardId===dan)!;
  expect(p).toBeDefined();
  s.state.round.activePhase='action';s.state.round.prioritySeat=p.seat;
  p.locationId='miyama_town'; p.mana=0;
  s.state.currentSituationModifiers=[];
  s.state.modeState={...s.state.modeState,closedLocations:[],cardPlayForbids:[],actionTurns:{
    version:1,round:s.state.round.roundNumber,byPlayer:{[p.id]:{movement:'skipped',regularPlay:'pending'}}}};
  const source=s.state.cards.find(c=>c.definitionId===dan+'.command-spell'&&c.ownerPlayerId===p.id)!;
  expect(source).toBeDefined();
  return {s,id:p.id,source:source.instanceId};
};
type Room=ReturnType<typeof createMatchSession>;
const own=(s:Room,id:string)=>s.state.players.find(p=>p.id===id)!;
const load=(s:Room)=>restoreMatchSession(JSON.parse(JSON.stringify(s.serializeSession())));
const activate=(s:Room,id:string,source:string,mode:string)=>{
  const res=s.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:source,abilityId:'command-spell.'+mode});
  expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
};
function settle(s:Room,id:string,win:boolean){
  const r=s.state.abilityRuntime!,peers=s.state.players.filter(p=>p.id!==id);
  for(const p of s.state.players){p.locationId='recon';p.vp=0;}
  for(const p of [own(s,id),peers[0]!])p.locationId='miyama_town';
  for(const p of [peers[1]!,peers[2]!])p.locationId='shinto';
  s.state.round.activePhase='battle';s.state.eventPlacements=[];s.state.currentSituationModifiers=[];
  s.state.modeState={...s.state.modeState,terrainAssignments:{}};
  const attacker=win?id:peers[0]!.id;
  const a=s.state.cards.find(c=>c.ownerPlayerId===attacker&&['deck','hand'].includes(c.zone)&&r.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  a.definitionId='card.cardb5';a.zone='attack_area';a.visibility={scope:'public'};
  r.cardState[a.instanceId]={active:true,faceDown:false,playedRound:s.state.round.roundNumber};
  // Real native battle traversal and result publication; no injected result or moved player between battles.
  (s as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  const fields=s.battleHistory.filter(b=>b.winnerPlayerIds.includes(id)).map(b=>b.battlefieldId);
  expect(fields).toEqual(win?['miyama_town']:[]);
}
describe('Dan formal playtest package',()=>{
  it('registers the master and three source skills in the actual seven-seat runtime with real seal options',()=>{
    expect(library.masters.filter(m=>m.id===dan)).toHaveLength(1);
    const {s,id,source}=create();
    const r=s.state.abilityRuntime!;
    const skills=s.state.cards.filter(c=>c.ownerPlayerId===id&&c.definitionId.startsWith(dan+'.skill.')&&c.zone==='skill');
    expect(skills.map(c=>c.definitionId).sort()).toEqual([dan+'.skill.s1',dan+'.skill.s1a']);
    expect(r.pack.cards[dan+'.skill.ascension']).toBeDefined();
    const mana=own(s,id).mana, seals=own(s,id).commandSpells!;
    activate(s,id,source,'gain-mana');
    expect(own(s,id).mana).toBe(mana+4);expect(own(s,id).commandSpells).toBe(seals-1);
    const other=s.state.players.find(p=>p.id!==id)!;other.locationId='miyama_town';
    activate(s,id,source,'free-move');
    const d=s.getPlayerView(id).pendingDecision!;
    expect(d.candidates).toContain('magic_workshop');
    const restored=load(s);
    const moved=restored.dispatchPlayerAction(id,{type:'choose_target',decisionId:d.id,selectedIds:['magic_workshop']});
    expect(moved.ok,JSON.stringify(moved.rejection)).toBe(true);
    expect(own(restored,id).locationId).toBe('magic_workshop');
    expect(own(restored,id).commandSpells).toBe(seals-2);
    expect(own(restored,id).mana).toBe(mana+4);
  });
  it.each([true,false])('only pays +2 VP on a native battle win (win=%s) after signed restore',win=>{
    const {s,id,source}=create();
    const vp=projectCurrentPlayerPowers(s.state,[id])[id]!;
    const control=load(s), seals=own(s,id).commandSpells!;
    activate(s,id,source,'power-victory');
    expect(own(s,id).commandSpells).toBe(seals-1);
    expect(projectCurrentPlayerPowers(s.state,[id])[id]).toBe(vp+2);
    const paid=load(s);
    settle(paid,id,win);settle(control,id,win);
    expect(own(paid,id).vp-own(control,id).vp).toBe(win?2:0);
    expect(paid.state.abilityRuntime!.events.filter(e=>e.type==='command_spell_victory_reward'&&e.playerId===id))
      .toHaveLength(win?1:0);
  });
});