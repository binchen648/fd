import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import * as rules from '../packages/rules/src/index';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {arrowScene} from './amor-arrow-scene';
const cfg={persistenceSecret:'amor-winner',persistenceScope:'amor:winner',restorePackKind:'trusted_authoring_fixture' as const};
it('end of round: actual past use and authoritative same-battle winner, no S1 charge, no duplicate after restore',()=>{
 const {s,choose}=arrowScene(true);
 expect(choose('lock_movement').ok).toBe(true);expect(choose('p2').ok).toBe(true);
 const second=s.abilityRuntime!.rulerSealBindings.find(b=>b.boundPlayerId==='p3')!;
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'use_ruler_seal_binding',bindingId:second.id}).ok).toBe(true);
 expect(choose('lock_movement').ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',2);s.round.prioritySeat=1;
 const grant=rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'bind',abilityId:'sc-amor-1.ruler-binding'});
 // With four active seats there is only one player with zero prior bindings; no invented S1 grant.
 if(grant.ok){const pd=s.abilityRuntime!.pendingDecision;if(pd?.candidates.includes('p4')&&pd.candidates.length>=2)choose('p4',pd.candidates.find(x=>x!=='p4')!);}
 const r=s.abilityRuntime!;expect(r.pendingDecision).toBeUndefined();
 s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={};
 s.players.forEach(p=>p.locationId='shinto');s.players[2]!.locationId='miyama_town';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 r.pack.cards['card.cardb6']=lib.rules.cards['card.cardb6'];
 for(const owner of ['p2','p3','p4'])for(const n of [1,2]){
  const id=owner+'b'+n;s.cards.push({instanceId:id,definitionId:'card.cardb6',zone:'attack_area',ownerPlayerId:owner,controllerPlayerId:owner,visibility:{scope:'public'}});
  r.cardState[id]={active:true,faceDown:false,playedRound:2};
 }
 const a=s.cards.find(c=>c.instanceId==='arrow')!;a.zone='attack_area';r.cardState.arrow={active:true,faceDown:false,playedRound:2};
 let m=new MatchSession({...cfg,humanPlayerIds:['p1','p2','p3','p4']});m.state=s;
 rules.initializeActionTurns(s);
 expect(()=>restoreMatchSession(m.serializeSession(),cfg),'before combat').not.toThrow();
 rules.advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 const arm=m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'arrow',abilityId:'sc-amor-2.arm-round-end'});expect(arm.ok,JSON.stringify(arm.rejection)).toBe(true);
 expect(()=>restoreMatchSession(m.serializeSession(),cfg),'after arm').not.toThrow();
 for(let i=0;i<32&&m.state.round.activePhase==='battle'&&!m.state.abilityRuntime!.pendingDecision;i++){
   const res=m.passPriority(m.projectToClientState().priorityPlayerId!);expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
   expect(()=>restoreMatchSession(m.serializeSession(),cfg),'pass '+i+' '+m.state.round.activePhase).not.toThrow();
 }
 const rr=m.state.abilityRuntime!,rs=Object.values(rr.trustedBattleResultSnapshots??{});
 expect(rs.some(b=>b.battleParticipantIds.includes('p1')&&b.winners.includes('p2')&&b.winners.includes('p4')),JSON.stringify(rs)).toBe(true);
 if(!rr.pendingDecision && m.state.round.activePhase!=='round_end')rules.advanceAbilityPhase(m.state,'round_end');
 const d=m.state.abilityRuntime!.pendingDecision!;expect(d?.candidates).toEqual(['p2']);
 const old=structuredClone(m.state.abilityRuntime!.abilityUsage);
 m=restoreMatchSession(m.serializeSession(),cfg);
 const cmd={type:'choose_target' as const,decisionId:d.id,selectedIds:['p2']};
 const go=m.dispatchPlayerAction('p1',cmd);expect(go.ok,JSON.stringify(go.rejection)).toBe(true);
 m=restoreMatchSession(m.serializeSession(),cfg);expect(m.dispatchPlayerAction('p1',cmd).ok).toBe(false);
 expect(m.state.abilityRuntime!.rulerSealBindings.filter(b=>b.abilityId==='sc-amor-2.reward-at-end')).toMatchObject([{issuerPlayerId:'p1',boundPlayerId:'p2',spent:false}]);
 expect(m.state.abilityRuntime!.abilityUsage).toEqual(old);
});
