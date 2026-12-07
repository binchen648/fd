import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {calculateCardPower,cardManaCost,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
const raw=JSON.parse(readFileSync('batch3-evidence/atalanta-source-bound.json','utf8'));
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const ata='servant.atalanta',boar=ata+'.skill.sc-atalanta-1',arrow=ata+'.skill.sc-atalanta-2',ia=ata+'.skill.sc-atalanta-3';
const players=['p1','p2','p3','p4','p5','p6','p7'];
const groups=[
 [ata,'servant.gil','servant.saber','servant.robin','servant.boudica','servant.shuten','servant.nero'],
 ['servant.arthur','servant.sitonai','servant.chiron','servant.tristan','servant.iskandar','servant.vlad','servant.cu'],
];
async function setup(){
 const api=await import('../packages/rules/src/match-session');
 const m=api.createMatchSession({seed:20261205,startingServantIds:groups[0]!,humanPlayerIds:players});
 const s=m.state,p=s.players.find(x=>x.servantCardId===ata)!;
 const foreign=s.cards.find(c=>c.ownerPlayerId!==p.id&&c.definitionId==='card.cardb2'&&['hand','deck'].includes(c.zone))!;
 const opponent=s.players.find(x=>x.id===foreign.ownerPlayerId)!;
 const own=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===foreign.definitionId&&['hand','deck'].includes(c.zone))!;
 const action=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===ia)!;
 const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===boar)!;
 const arrows=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===arrow)!;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening; delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=p.seat;s.round.startingSeat=p.seat;
 p.locationId='shinto';opponent.locationId='shinto';p.mana=25;p.vp=10;
 for(const c of s.cards) if(c.ownerPlayerId===p.id&&c.zone==='hand') c.zone='deck';
 const pack=s.abilityRuntime!.pack;delete s.abilityRuntime;
 initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 const send=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>m.dispatchPlayerAction(p.id,cmd);
 const must=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=send(cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);return r;
 };
 const stage=(c:{instanceId:string})=>must({type:'stage_attack_card',cardInstanceId:c.instanceId});
 must({type:'skip_normal_move'});
 return {m,s,p,opponent,foreign,own,action,source,arrows,mode,send,must,stage,api};
}
it('requires the exact printed residual without loosening other modifier semantics',()=>{
 expect(loadAuthoringJson(raw).report).toEqual([]);
 for(const mutate of [
  (a:any)=>{a.ruleModifiers[1].value=5;},
  (a:any)=>{a.ruleModifiers[1].scope.constraints[0].servantId='servant.gil';},
  (a:any)=>{a.ruleModifiers[2].value={formulaRef:'card.currentManaCost'};},
  (a:any)=>{a.ruleModifiers[0].scope.skillDefinitionIds=['servant.gil.skill.sc-gil-1'];},
 ]){
  const d=structuredClone(raw);
  mutate(d.cards.find((c:{id:string})=>c.id===boar).abilities[1]);
  expect(loadAuthoringJson(d).report.some(x=>x.cardId===boar&&x.status==='unsupported')).toBe(true);
 }
});
it('uses the original physical card, not mutable ownership or a matching definition, and restores the exact effect',async()=>{
 const {m,s,p,opponent,foreign,own,source,arrows,stage,must,api}=await setup();
 const cost=cardManaCost(s,own.instanceId),power=calculateCardPower(s,own.instanceId).value;
 stage(source);stage(arrows);must({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.cardState[source.instanceId]?.paidManaOnPlay).toBe(5);
 expect(calculateCardPower(s,source.instanceId).value).toBe(0);
 const real=s.cards.find(c=>c.instanceId===own.instanceId)!;
 const moved=s.cards.find(c=>c.instanceId===foreign.instanceId)!;
 for(const c of [real,moved]) {
  c.ownerPlayerId=p.id;c.controllerPlayerId=p.id;c.zone='hand';
  c.visibility={scope:'owner_only',ownerPlayerId:p.id};
 }
 expect(cardManaCost(s,real.instanceId)).toBe(cost+power);
 expect(calculateCardPower(s,real.instanceId).value).toBe(power+4);
 expect(cardManaCost(s,moved.instanceId)).toBe(cost);
 expect(calculateCardPower(s,moved.instanceId).value).toBe(power);
 // Returning a genuine card to Atalanta's control does not change its opening origin or printed power.
 real.ownerPlayerId=opponent.id;real.controllerPlayerId=opponent.id;
 expect(calculateCardPower(s,real.instanceId).value).toBe(power);
 real.controllerPlayerId=p.id;
 expect(calculateCardPower(s,real.instanceId).value).toBe(power+4);
 const saved=JSON.parse(JSON.stringify(m.serializeSession()));
 const restored=api.restoreMatchSession(saved);
 expect(cardManaCost(restored.state,real.instanceId)).toBe(cost+power);
 expect(cardManaCost(restored.state,moved.instanceId)).toBe(cost);
 expect(calculateCardPower(restored.state,real.instanceId).value).toBe(power+4);
 const altered=structuredClone(saved);
 altered.state.modeState.atalantaOpeningOrigin.cards[moved.instanceId]=moved.definitionId;
 expect(()=>api.restoreMatchSession(altered)).toThrow();
 const noRecord=structuredClone(saved);delete noRecord.state.modeState.atalantaOpeningOrigin;
 expect(()=>api.restoreMatchSession(noRecord)).toThrow();
 expect(JSON.stringify(restored.getClientProjection(opponent.id))).not.toContain('atalantaOpeningOrigin');
});
it('once the Boar is active, Independent Action cannot be activated, and returns when the residual ends',async()=>{
 const {m,s,p,action,source,stage,must,send}=await setup();
 stage(action);stage(source);must({type:'confirm_staged_attack'});
 const cmd={type:'activate_ability',cardInstanceId:action.instanceId,abilityId:ia+'.gain-vp'} as const;
 expect(m.getPlayerView(p.id).legalActions).not.toContainEqual(expect.objectContaining(cmd));
 expect(send(cmd).ok).toBe(false);
 const prior=s.players.find(x=>x.id===p.id)!.vp;
 // Drive the native state of the physical source to closed; activation must be re-read, not latched.
 s.abilityRuntime!.cardState[source.instanceId]!.active=false;
 expect(m.getPlayerView(p.id).legalActions).toContainEqual(expect.objectContaining(cmd));
 must(cmd);expect(s.players.find(x=>x.id===p.id)!.vp).toBe(prior+3);
});
it('all fourteen compiled candidates pass opening, roster and signed restore across two seven-seat groups',async()=>{
 const api=await import('../packages/rules/src/match-session');
 for(const ids of groups){
  const m=api.createMatchSession({seed:20261205,startingServantIds:ids,humanPlayerIds:players});
  const r=api.restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
  for(const id of ids){
   const p=r.state.players.find(x=>x.servantCardId===id)!;
   const own=r.state.cards.filter(c=>c.ownerPlayerId===p.id);
   expect(own.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(id+'.'))).toHaveLength(3);
   expect(own.filter(c=>c.zone==='deck'||c.zone==='hand')).toHaveLength(12);
   const viewer=players.find(x=>x!==p.id)!;
   expect(r.getPlayerView(viewer).players.find(x=>x.id===p.id)?.servantPackage).toBeUndefined();
  }
 }
});


it('plays the compiled Arrow card, copies an actual own attack through a private decision, and removes the copy at round end',async()=>{
 const {m,s,p,opponent,own,arrows,stage,must}=await setup();
 const c=s.cards.find(x=>x.instanceId===own.instanceId)!;c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:p.id};
 stage(arrows);stage(c);must({type:'confirm_staged_attack'});
 (s as unknown as {modeState:Record<string,unknown>}).modeState.terrainAssignments={shinto:[p.id]};
 must({type:'activate_ability',cardInstanceId:arrows.instanceId,abilityId:'sc-atalanta-2.copy'});
 const d=m.getPlayerView(p.id).pendingDecision!;
 expect(d.candidates).toEqual([c.instanceId]);
 expect(m.getPlayerView(opponent.id).pendingDecision).toBeUndefined();
 must({type:'choose_target',decisionId:d.id,selectedIds:[c.instanceId]});
 const copy=s.cards.find(x=>x.generatedBy===arrows.instanceId)!;
 expect(copy).toBeDefined();
 expect(calculateCardPower(s,copy.instanceId).value).toBe(calculateCardPower(s,c.instanceId).value);
 const {advanceAbilityPhase}=await import('../packages/rules/src/ability/interpreter');
 advanceAbilityPhase(s,'round_end');
 expect(s.cards.some(x=>x.instanceId===copy.instanceId)).toBe(false);
});
it('runs printed Independent Action through a native lost battle and still charges five VP under prevention',async()=>{
 const {m,s,p,opponent,own,action,stage,must}=await setup();
 const c=s.cards.find(x=>x.instanceId===own.instanceId)!;c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:p.id};
 stage(action);stage(c);must({type:'confirm_staged_attack'});
 must({type:'activate_ability',cardInstanceId:action.instanceId,abilityId:ia+'.gain-vp'});
 expect(s.players.find(x=>x.id===p.id)!.vp).toBe(13);
 for(const x of s.players) if(![p.id,opponent.id].includes(x.id))x.locationId='magic_workshop';
 // More active printed attacks than Atalanta; no mocked battle result.
 const attacks=s.cards.filter(x=>x.ownerPlayerId===opponent.id&&['hand','deck'].includes(x.zone)&&/^card\.card[bqa][1-5]$/.test(x.definitionId)).slice(0,5);
 expect(attacks.length).toBeGreaterThan(2);
 for(const attack of attacks){
  attack.zone='attack_area';attack.visibility={scope:'public'};
  s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 const {advanceAbilityPhase}=await import('../packages/rules/src/ability/interpreter');
 advanceAbilityPhase(s,'battle');
 s.abilityRuntime!.preventEffects=true;
 (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 expect(m.battleHistory.some(x=>x.battlefieldId==='shinto'&&x.winnerPlayerIds.includes(opponent.id))).toBe(true);
 expect(s.players.find(x=>x.id===p.id)!.vp).toBe(8);
 expect(s.abilityRuntime!.events.filter(x=>x.type==='effect_resolved'&&x.abilityId===ia+'.loss-penalty')).toHaveLength(1);
});
