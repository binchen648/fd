import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
const raw=JSON.parse(readFileSync('batch3-evidence/okita-source-bound.json','utf8'));
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const weak='card.x-weak',weakInstance='fixture-weakness';
async function setup(){
 const {createMatchSession}=await import('../packages/rules/src/match-session');
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.nero','servant.atalanta','servant.gil','servant.saber','servant.robin','servant.boudica','servant.shuten'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const d=loadAuthoringJson(raw);
 expect(d.report).toEqual([]);
 const s=m.state,base=s.abilityRuntime!.pack;
 const self=s.players.find(p=>p.servantCardId==='servant.nero')!, foe=s.players.find(p=>p.id!==self.id)!;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening;delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='battle';s.round.prioritySeat=self.seat;
 for (const p of s.players){p.locationId=[self.id,foe.id].includes(p.id)?'shinto':'magic_workshop';p.mana=20;}
 s.cards.push({instanceId:weakInstance,definitionId:weak,ownerPlayerId:self.id,controllerPlayerId:self.id,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:self.id}});
 for(const [id,p,def] of [['my-card',self,'card.cardb4'],['foe-card',foe,'card.cardb2']] as const)
  s.cards.push({instanceId:id,definitionId:def,ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'attack_area',visibility:{scope:'public'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...base,cards:{...base.cards,[weak]:d.cards[weak]!}});initializeActionTurns(s);
 for(const id of ['my-card','foe-card'])s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 return {m,s,self,foe,d};
}
it.each(['fights','withdraws','dark'] as const)('weakness only changes a hand card held by an actual participant (%s)',async kind=>{
 const {m,s,self,foe}=await setup();
 if(kind==='withdraws')self.locationId='magic_workshop';
 if(kind==='dark'){
  s.cards.find(x=>x.instanceId===weakInstance)!.zone='attack_area';
  s.abilityRuntime!.cardState[weakInstance]={active:false,faceDown:true,playedRound:s.round.roundNumber};
 }
 expect(m.getPlayerView(foe.id).exposedIntelByPlayer?.[self.id]).toBeUndefined();
 const settled=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState;
 const result=settled.battleResults.find(b=>b.battlefieldId==='shinto')!;
 expect(result.winnerPlayerIds).toContain(kind==='dark'?self.id:foe.id);
 const z=settled.cards.find(c=>c.instanceId===weakInstance)?.zone;
 expect(z).toBe(kind==='fights'?'discard':kind==='withdraws'?'hand':'attack_area');
 const exposed=settled.abilityRuntime!.cardExposureLedger?.filter(e=>e.instanceId===weakInstance)??[];
 expect(exposed).toHaveLength(kind==='fights'?1:0);
 if(kind==='fights') {
  expect(result.participantBreakdowns?.find(x=>x.playerId===self.id)?.effectivePower).toBe(0);
  expect(resolveBattlefield(settled,{battlefieldId:'shinto'}).nextState).toBe(settled);
  expect(s.cards.find(c=>c.instanceId===weakInstance)?.zone).toBe('hand');
 }
});
it('uses discard instead of removing the hand copy when an actual skill resolves',async()=>{
 const {m,s,self,foe}=await setup();
 s.round.activePhase='action';
 const source=s.cards.find(c=>c.ownerPlayerId===self.id&&c.definitionId==='servant.nero.skill.sc-nero-2')!;
 source.zone='attack_area';source.visibility={scope:'public'};
 s.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const other=s.cards.find(c=>c.ownerPlayerId===self.id&&['deck','hand'].includes(c.zone)&&c.definitionId==='card.cardb3')!;
 other.zone='hand';
 const opened=m.dispatchPlayerAction(self.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-nero-2.primordial-fire'});
 expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
 const d=m.getPlayerView(self.id).pendingDecision!;
 const resolved=m.dispatchPlayerAction(self.id,{type:'choose_target',decisionId:d.id,selectedIds:[]});
 expect(resolved.ok,JSON.stringify(resolved.rejection)).toBe(true);
 expect(s.cards.find(c=>c.instanceId===weakInstance)?.zone).toBe('discard');
 expect(s.cards.find(c=>c.instanceId===other.instanceId)?.zone).toBe('removed_from_game');
 expect(m.getPlayerView(foe.id).exposedIntelByPlayer?.[self.id]?.some(c=>c.instanceId===weakInstance)).toBeFalsy();
});


it('runs the three printed skills on real commands with isolated, non-roster fixtures',async()=>{
 const {m,s,self,foe,d}=await setup();
 for(const c of s.cards)if(c.ownerPlayerId===self.id&&c.zone==='hand') c.zone='deck';
 const ids=Object.keys(d.cards).filter(id=>id.startsWith('servant.okita.skill.'));
 const base=s.abilityRuntime!.pack; delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...d.cards}});
 s.round.activePhase='advance';s.round.prioritySeat=self.seat;
 const cards=ids.map(id=>({instanceId:'fixture-'+id,definitionId:id,ownerPlayerId:self.id,controllerPlayerId:self.id,zone:'skill' as const,visibility:{scope:'owner_only' as const,ownerPlayerId:self.id}}));
 s.cards.push(...cards);
 const [flag,strike,haori]=cards;
 const must=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
   const r=m.dispatchPlayerAction(self.id,cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);return r;
 };
 const hand=s.cards.filter(c=>c.ownerPlayerId===self.id&&c.zone==='deck'&&/^card\.card[bqa]/.test(c.definitionId)).slice(0,3);
 expect(hand).toHaveLength(3);
 for(const c of hand)c.zone='hand';
 must({type:'activate_ability',cardInstanceId:haori!.instanceId,abilityId:'sc-okita-3.oath-haori'});
 expect(m.getPlayerView(foe.id).cards.map(c=>c.instanceId)).toEqual(expect.arrayContaining(hand.map(c=>c.instanceId)));
 const {advanceAbilityPhase,calculateCardPower}=await import('../packages/rules/src/ability/interpreter');
 advanceAbilityPhase(s,'action');
 s.round.prioritySeat=self.seat;initializeActionTurns(s);
 for(const c of hand)s.cards.find(x=>x.instanceId===c.instanceId)!.zone='deck';
 must({type:'skip_normal_move'});
 for(const skill of [flag!,strike!])must({type:'stage_attack_card',cardInstanceId:skill.instanceId});
 must({type:'confirm_staged_attack'});
 for(const c of hand)s.cards.find(x=>x.instanceId===c.instanceId)!.zone='hand';
 for(const c of hand){
  const before=s.cards.filter(x=>x.ownerPlayerId===self.id&&x.zone==='hand').length;
  must({type:'activate_ability',cardInstanceId:flag!.instanceId,abilityId:'sc-okita-1.sincerity-flag'});
  const d=m.getPlayerView(self.id).pendingDecision!;
  expect(m.getPlayerView(foe.id).pendingDecision).toBeUndefined();
  must({type:'choose_target',decisionId:d.id,selectedIds:[c.instanceId]});
  expect(s.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe('attack_area');
  expect(s.cards.filter(x=>x.ownerPlayerId===self.id&&x.zone==='hand')).toHaveLength(before);
 }
 expect(m.dispatchPlayerAction(self.id,{type:'activate_ability',cardInstanceId:flag!.instanceId,abilityId:'sc-okita-1.sincerity-flag'}).ok).toBe(false);
 must({type:'activate_ability',cardInstanceId:strike!.instanceId,abilityId:'sc-okita-2.create-attacks'});
 const generated=s.cards.filter(c=>c.generatedBy===strike!.instanceId);
 expect(generated).toHaveLength(2);
 expect(generated.map(c=>calculateCardPower(s,c.instanceId).value)).toEqual([4,4]);
 const before=s.cards.filter(x=>x.ownerPlayerId===self.id&&x.zone==='hand').length;
 advanceAbilityPhase(s,'battle');
 expect(s.cards.filter(x=>x.ownerPlayerId===self.id&&x.zone==='hand')).toHaveLength(before+1);
 advanceAbilityPhase(s,'round_end');
 expect(s.cards.filter(c=>c.generatedBy===strike!.instanceId)).toHaveLength(0);
});
