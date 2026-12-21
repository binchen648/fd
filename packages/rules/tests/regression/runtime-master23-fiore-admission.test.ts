import {expect,it} from 'vitest';
it('obtains the three baselines and the real ascension, switches Paralysis and uses Neuromechanics only away from the actual deployment',async()=>{
 const runtime=await import('../../src/match-session');
 const {default: content}=await import('../../../../data/generated/fd-playtest-v1.content-library.json');
 const compiled=content.rules as any;
 const chars:any[]=Object.values(compiled.characters);
 const m='master.fiore', poet='servant.shakespeare';
 const mids=[m,...chars.filter(c=>c.kind==='master'&&c.id!==m).slice(0,6).map(c=>c.id)];
 const sids=[poet,...chars.filter(c=>c.kind==='servant'&&c.id!==poet&&compiled.decks[c.id]?.length===12).slice(0,6).map(c=>c.id)];
 let room;for(let off=0;off<7;off++){const r=runtime.createMatchSession({seed:72,startingMasterIds:mids,startingServantIds:[...sids.slice(off),...sids.slice(0,off)],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});if(r.state.players.some(q=>q.masterCardId===m&&q.servantCardId===poet)){room=r;break;}}
 const session=room!; const state=session.state;const owner=state.players.find(p=>p.masterCardId===m)!;
 for(let i=0;i<24;i++){const r=state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];if(!d&&!w)break; const v=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(v.ok,JSON.stringify(v.rejection)).toBe(true);}
 const aid=m+'.skill.ascension';expect(state.cards.some(c=>c.definitionId===aid)).toBe(false);
 state.round.activePhase='action';state.round.prioritySeat=owner.seat;
 const src=state.cards.find(c=>c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2'&&c.ownerPlayerId===owner.id)!;
 const grant=session.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:src.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});expect(grant.ok,JSON.stringify(grant.rejection)).toBe(true);
 const granted=state.cards.find(c=>c.definitionId===aid)!;expect(granted).toMatchObject({generatedBy:src.instanceId,ownerPlayerId:owner.id,zone:'skill'});

 const ids=(k:string)=>state.cards.filter(c=>c.ownerPlayerId===owner.id&&c.definitionId===m+'.skill.'+k);for(const k of ['s2','s3','s4'])expect(ids(k)).toHaveLength(1);expect(ids('s5')).toHaveLength(0);
 state.round.activePhase='advance';state.round.prioritySeat=owner.seat;const sw={type:'activate_ability' as const,abilityId:'fiore.transcend.advance.paralysis',cardInstanceId:ids('s1a')[0]!.instanceId};
 const start=session.dispatchPlayerAction(owner.id,sw);expect(start.ok,JSON.stringify(start.rejection)).toBe(true);expect(ids('s5')).toHaveLength(1);
 expect(session.dispatchPlayerAction(owner.id,sw).ok).toBe(false);delete state.players.find(q=>q.id===owner.id)!.locationId;
 const site=session.legalDeploymentActions(owner.id).find(a=>a.locationId==='miyama_town')!;const dep=session.dispatchPlayerAction(owner.id,{type:'deploy_player',locationId:site.locationId});expect(dep.ok,JSON.stringify(dep.rejection)).toBe(true);
 state.round.activePhase='action';state.round.prioritySeat=owner.seat;state.modeState={...state.modeState,actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{[owner.id]:{movement:'skipped',regularPlay:'pending'}}}};state.players.find(q=>q.id===owner.id)!.mana=20;
 const basics=state.cards.filter(c=>c.ownerPlayerId===owner.id&&c.zone==='hand'&&compiled.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);expect(basics).toHaveLength(2);const n=ids('s5')[0]!;
 for(const c of [...basics,n]){const r=session.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:c.instanceId});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);}
 const res=session.dispatchPlayerAction(owner.id,{type:'confirm_staged_attack'});expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
 const terrain={type:'activate_ability' as const,abilityId:'fiore.neuromechanics.terrain',cardInstanceId:n.instanceId};
 expect(session.dispatchPlayerAction(owner.id,terrain).ok).toBe(false);
 const mover=session.dispatchPlayerAction(owner.id,{type:'activate_ability',abilityId:'fiore.neuromechanics.move',cardInstanceId:n.instanceId});expect(mover.ok,JSON.stringify(mover.rejection)).toBe(true);
 const d=state.abilityRuntime!.pendingDecision;if(d){const l=d.candidates.find(k=>state.map.locations.some(x=>x.id===k&&x.tags.includes('battlefield')));expect(l,d.candidates.join(',')).toBeTruthy();expect(session.dispatchPlayerAction(owner.id,{type:'choose_target',decisionId:d.id,selectedIds:[l!]}).ok).toBe(true);}
 const {currentDeploymentBonus}=await import('../../src/core/terrain-advantage');const before=currentDeploymentBonus(state,owner.id);const z=session.dispatchPlayerAction(owner.id,terrain);expect(z.ok,JSON.stringify(z.rejection)).toBe(true);expect(currentDeploymentBonus(state,owner.id)).toBe(before+2);
 const restored=runtime.restoreMatchSession(session.serializeSession());expect(currentDeploymentBonus(restored.state,owner.id)).toBe(before+2); const repeat=restored.dispatchPlayerAction(owner.id,terrain);expect(repeat.ok).toBe(false);expect(currentDeploymentBonus(restored.state,owner.id)).toBe(before+2);
 const {advanceAbilityPhase}=await import('../../src/index');
 advanceAbilityPhase(restored.state,'round_end');
 advanceAbilityPhase(restored.state,'advance',restored.state.round.roundNumber+1);
 restored.state.round.prioritySeat=owner.seat;
 expect(currentDeploymentBonus(restored.state,owner.id)).toBe(before);
 expect(restored.state.abilityRuntime?.deploymentHistoryThisRound?.byPlayer[owner.id]??[]).toHaveLength(0);
 const nextSwitch=restored.dispatchPlayerAction(owner.id,sw);
 expect(nextSwitch.ok,JSON.stringify(nextSwitch.rejection)).toBe(true);
 const next=restored.state.cards.find(c=>c.definitionId===m+'.skill.s5'&&c.zone==='skill'&&c.ownerPlayerId===owner.id);
 expect(next,JSON.stringify({cards:restored.state.cards.filter(c=>c.definitionId.endsWith(".s5")&&c.ownerPlayerId===owner.id),pending:restored.state.abilityRuntime?.pendingDecision,windows:restored.state.abilityRuntime?.responseWindows})).toBeTruthy();

});
it('uses real Circuit replacement, plays Clever Mind for its original 0 mana and independently pays one for +1 to servant and master skills',async()=>{
 const runtime=await import('../../src/match-session');
 const {default: content}=await import('../../../../data/generated/fd-playtest-v1.content-library.json');
 const compiled=content.rules as any;
 const chars:any[]=Object.values(compiled.characters);
 const m='master.fiore', poet='servant.shakespeare';
 const mids=[m,...chars.filter(c=>c.kind==='master'&&c.id!==m).slice(0,6).map(c=>c.id)];
 const sids=[poet,...chars.filter(c=>c.kind==='servant'&&c.id!==poet&&compiled.decks[c.id]?.length===12).slice(0,6).map(c=>c.id)];
 let room;for(let off=0;off<7;off++){const r=runtime.createMatchSession({seed:72,startingMasterIds:mids,startingServantIds:[...sids.slice(off),...sids.slice(0,off)],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});if(r.state.players.some(q=>q.masterCardId===m&&q.servantCardId===poet)){room=r;break;}}
 const session=room!; const state=session.state;const owner=state.players.find(p=>p.masterCardId===m)!;
 for(let i=0;i<24;i++){const r=state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];if(!d&&!w)break; const v=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(v.ok,JSON.stringify(v.rejection)).toBe(true);}
 const aid=m+'.skill.ascension';expect(state.cards.some(c=>c.definitionId===aid)).toBe(false);
 state.round.activePhase='action';state.round.prioritySeat=owner.seat;
 const src=state.cards.find(c=>c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2'&&c.ownerPlayerId===owner.id)!;
 const grant=session.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:src.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});expect(grant.ok,JSON.stringify(grant.rejection)).toBe(true);
 const granted=state.cards.find(c=>c.definitionId===aid)!;expect(granted).toMatchObject({generatedBy:src.instanceId,ownerPlayerId:owner.id,zone:'skill'});


 const id=(k:string)=>state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===m+'.skill.'+k)!;
 state.round.activePhase='advance';state.round.prioritySeat=owner.seat;
 const sw=session.dispatchPlayerAction(owner.id,{type:'activate_ability',abilityId:'fiore.transcend.advance.circuit',cardInstanceId:id('s1a').instanceId});expect(sw.ok,JSON.stringify(sw.rejection)).toBe(true);
 const clever=id('s7');expect(clever).toBeTruthy();
 state.round.activePhase='action';state.round.prioritySeat=owner.seat;state.modeState={...state.modeState,actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{[owner.id]:{movement:'skipped',regularPlay:'pending'}}}};const me=state.players.find(q=>q.id===owner.id)!;me.mana=20;me.locationId='miyama_town';
 const basics=state.cards.filter(c=>c.ownerPlayerId===owner.id&&c.zone==='hand'&&compiled.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 for(const c of [...basics,clever]){const r=session.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:c.instanceId});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);}
 const conf=session.dispatchPlayerAction(owner.id,{type:'confirm_staged_attack'});expect(conf.ok,JSON.stringify(conf.rejection)).toBe(true);
 const reader=(await import('../../src/index')).calculateCardPower;const servant=state.cards.find(c=>c.ownerPlayerId===owner.id&&compiled.cards[c.definitionId]?.cardType==='servant_skill'&&typeof compiled.cards[c.definitionId]?.cardFace.basePower==='number')!;
 const cards=[clever,servant,basics[0]!],before=cards.map(c=>reader(state,c.instanceId).value),mana=state.players.find(x=>x.id===owner.id)!.mana;
 const use={type:'activate_ability' as const,cardInstanceId:clever.instanceId,abilityId:'fiore.clever-mind.reinforcement'};
 const z=session.dispatchPlayerAction(owner.id,use);expect(z.ok,JSON.stringify(z.rejection)).toBe(true);expect(state.players.find(x=>x.id===owner.id)!.mana).toBe(mana-1);
 expect(cards.map(c=>reader(state,c.instanceId).value)).toEqual([before[0]!+1,before[1]!+1,before[2]]);
 expect(session.dispatchPlayerAction(owner.id,use).ok).toBe(false);
});

it.each([2,0])('keeps Fiore action-profile post-battle loss and its single receipt at %i mana', async mana=>{
 const {createPostOpeningSession,humans,referenceSevenMasters}=await import('../acceptance/seven-roster-test-helpers');
 const {settleRoundSkillProfileEvent}=await import('../../src/ability/round-skill-profile-capability');
 const master='master.fiore';
 const session=createPostOpeningSession({seed:72,preserveRosterOrder:true,humanPlayerIds:humans,
   startingMasterIds:[master,...referenceSevenMasters.filter(id=>id!==master).slice(0,6)]});
 const state=session.state;
 const owner=state.players.find(p=>p.masterCardId===master)!;
 const card=state.cards.find(c=>c.definitionId===master+'.skill.s1a'&&c.ownerPlayerId===owner.id)!;
 Object.assign(owner,{locationId:'miyama_town',mana});
 Object.assign(state.round,{activePhase:'action',prioritySeat:owner.seat});
 const command={type:'activate_ability' as const,cardInstanceId:card.instanceId,abilityId:'fiore.transcend.action.paralysis'};
 const activated=session.dispatchPlayerAction(owner.id,command);
 expect(activated.ok,JSON.stringify(activated.rejection)).toBe(true);
 expect(state.abilityRuntime!.roundSkillProfiles).toContainEqual(expect.objectContaining({actionPenaltyPending:true}));
 for(let i=0;i<2;i++)settleRoundSkillProfileEvent(state,{type:'after_battle_ended'});
 expect(state.players.find(p=>p.id===owner.id)?.mana).toBe(0);
 const events=state.abilityRuntime!.events.filter(e=>e.type==='round_profile_action_mana_penalty'&&e.sourceCardId===card.instanceId);
 expect(events).toHaveLength(1);
 expect(events[0]).toMatchObject({playerId:owner.id,resource:'mana',before:mana,after:0,delta:mana===0?0:-mana});
});
