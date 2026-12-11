import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'amor-transfer-proof',persistenceScope:'amor:transfer'};
const mks=(eliminated:string,ordinary=false)=>{
 const m=createMatchSession({...cfg,seed:20261206,startingServantIds:['servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki','servant.gil','servant.saber'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack;
 const pack=rules.loadAuthoringJson(JSON.parse(readFileSync(new URL('./servant.amor.candidate.json',import.meta.url),'utf8')));
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 for(const p of s.players)p.locationId='magic_workshop';
 s.players[0]!.servantCardId='servant.kagetora';s.players[0]!.mana=15;s.players[0]!.locationId='shinto';
 s.players[1]!.locationId='miyama_town';s.players[2]!.locationId='miyama_town';s.players[3]!.servantCardId='servant.amor';
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,owner:string,zone:'hand'|'skill'|'attack_area')=>s.cards.push({
  instanceId,definitionId,zone,ownerPlayerId:owner,controllerPlayerId:owner,visibility:{scope:'public'}});
 add('kage','servant.kagetora.skill.sc-kagetora-1','p1','skill');add('pair','card.cardb2','p1','hand');
 add('p2-b','card.cardb2','p2','attack_area');add('amor','servant.amor.skill.sc-amor-3','p4','skill');
 delete s.abilityRuntime;rules.initializeAbilityRuntime(s,{...base,cards:{...base.cards,...pack.cards},characters:{...base.characters,...pack.characters}});
 rules.initializeActionTurns(s);s.abilityRuntime!.cardState['p2-b']={active:true,faceDown:false,playedRound:1};
 const ok=(id:string,c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction(id,c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true)};
 if(ordinary){
  s.round.prioritySeat=4;add('amor-s1','servant.amor.skill.sc-amor-1','p4','attack_area');
  s.abilityRuntime!.cardState['amor-s1']={active:true,faceDown:false,playedRound:1};
  ok('p4',{type:'activate_ability',cardInstanceId:'amor-s1',abilityId:'sc-amor-1.ruler-binding'});
  ok('p4',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['p2','p3']});s.round.prioritySeat=1;
 }
 ok('p1',{type:'skip_normal_move'});for(const id of ['kage','pair'])ok('p1',{type:'stage_attack_card',cardInstanceId:id});ok('p1',{type:'confirm_staged_attack'});
 rules.advanceAbilityPhase(s,'battle');for(let i=0;i<28&&s.round.activePhase==='battle'&&!s.abilityRuntime!.pendingDecision;i++)expect(m.passPriority(m.projectToClientState().priorityPlayerId!).ok).toBe(true);
 ok('p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['p3']});
 const c=s.cards.find(c=>c.instanceId==='amor')!;c.zone='attack_area';s.abilityRuntime!.cardState.amor={active:true,faceDown:false,playedRound:1};
 s.players.find(p=>p.id===eliminated)!.status='eliminated';
 rules.processAbilityEvent(s,{id:'any-player-eliminated:1:'+eliminated,type:'on_any_player_defeated_or_eliminated',playerId:eliminated});
 return m;
};
it('holder eliminated: the unspent seal disappears with no Caren choice or count; no skill moves',()=>{
 const m=mks('p3'),r=m.state.abilityRuntime!;
 expect(r.rulerSealBindings).toEqual([]);expect(r.pendingDecision).toBeUndefined();
 expect(rules.projectAbilityState(m.state,'p4').players.find(p=>p.id==='p3')?.tokens?.some(t=>t.id==='ruler.seal')??false).toBe(false);
 expect(rules.getLegalActions(m.state,'p3').some(a=>a.type==='use_ruler_seal_binding')).toBe(false);
 expect(m.state.cards.filter(c=>c.definitionId==='servant.kagetora.extra.ruler-seal').map(c=>c.ownerPlayerId)).toEqual(['p3']);
 expect(restoreMatchSession(m.serializeSession(),cfg).state.abilityRuntime!.rulerSealBindings).toEqual([]);
});
it.each(['p3','p5'])('Kagetora eliminated: keeps holder and provenance, redirects only the target to %s',target=>{
 let m=mks('p1');const r=m.state.abilityRuntime!,d=r.pendingDecision!;
 expect(d?.controllerId).toBe('p4');expect(d.candidates).toContain(target);
 expect(m.dispatchPlayerAction('p4',{type:'choose_target',decisionId:d.id,selectedIds:[target]}).ok).toBe(true);
 const b=m.state.abilityRuntime!.rulerSealBindings[0]!;
 expect(b).toMatchObject({issuerPlayerId:'p3',boundPlayerId:target,originalBoundPlayerId:'p1',sourceCardId:'kage',spent:false});
 expect(m.state.cards.filter(c=>c.definitionId==='servant.kagetora.extra.ruler-seal').map(c=>c.ownerPlayerId)).toEqual(['p3']);
 rules.advanceAbilityPhase(m.state,'action',2);m.state.round.prioritySeat=3;rules.initializeActionTurns(m.state);
 m=restoreMatchSession(m.serializeSession(),cfg);
 const cmd={type:'use_ruler_seal_binding' as const,bindingId:b.id};
 expect(m.dispatchPlayerAction('p4',cmd).ok).toBe(false);
 expect(m.dispatchPlayerAction('p3',cmd).ok).toBe(target!=='p3');
 if(target==='p3')return;
 m=restoreMatchSession(m.serializeSession(),cfg);
 const offer=m.state.abilityRuntime!.pendingDecision!;
 expect(m.dispatchPlayerAction('p3',{type:'choose_target',decisionId:offer.id,selectedIds:['free_play_reward']}).ok).toBe(true);
 m=restoreMatchSession(m.serializeSession(),cfg);
 const reply=m.dispatchPlayerAction(target,{type:'choose_target',decisionId:m.state.abilityRuntime!.pendingDecision!.id,selectedIds:[]});expect(reply.ok,JSON.stringify(reply.rejection)).toBe(true);
 expect(m.dispatchPlayerAction('p3',cmd).ok).toBe(false);
}, 15000); // This case signs and restores multiple real seven-seat snapshots.


it('ordinary seal follows the eliminated bound player, not its issuer; beneficiary cannot command the issuer',()=>{
 let m=mks('p3',true);m=restoreMatchSession(m.serializeSession(),cfg);const d=m.state.abilityRuntime!.pendingDecision!;
 expect(d.controllerId).toBe('p4');expect(m.dispatchPlayerAction('p4',{type:'choose_target',decisionId:d.id,selectedIds:['p5']}).ok).toBe(true);
 const b=m.state.abilityRuntime!.rulerSealBindings.find(b=>b.originalBoundPlayerId==='p3')!;
 expect(b).toMatchObject({issuerPlayerId:'p4',boundPlayerId:'p5',spent:false});
 rules.advanceAbilityPhase(m.state,'action',2);rules.initializeActionTurns(m.state);
 m=restoreMatchSession(m.serializeSession(),cfg);const cmd={type:'use_ruler_seal_binding' as const,bindingId:b.id};
 m.state.round.prioritySeat=5;expect(m.dispatchPlayerAction('p5',cmd).ok).toBe(false);
 m.state.round.prioritySeat=4;expect(m.dispatchPlayerAction('p4',cmd).ok).toBe(true);
});
