import {it,expect} from 'vitest';
import lib from '../../../../data/generated/fd-playtest-v1.content-library.json';

import {createMatchSession,restoreMatchSession} from '../../src/match-session';

import {projectCurrentPlayerPowers} from '../../src/core/combat-resolver';
it('starts seven real seats with production Caren, binds an opponent, restores the signed total',()=>{
 const rules=lib.rules,roster=Object.values(rules.characters);
 const masters=['master.caren',...roster.filter(x=>x.kind==='master'&&x.id!=='master.caren').slice(0,6).map(x=>x.id)];
 const servants=['servant.medusa',...roster.filter(x=>x.kind==='servant'&&x.id!=='servant.medusa'&&rules.decks[x.id]?.length===12).slice(0,6).map(x=>x.id)];
 const candidates=servants.map((_,i)=>createMatchSession({seed:72,startingMasterIds:masters,startingServantIds:[...servants.slice(i),...servants.slice(0,i)],humanPlayerIds:Array.from({length:7},(_,i)=>'p'+(i+1))}));const room=candidates.find(s=>s.state.players.some(p=>p.masterCardId==='master.caren'&&p.servantCardId==='servant.medusa'))!;
 expect(room.state.players).toHaveLength(7);
 for(let i=0;i<24;i++){const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];if(!d&&!w)break; const x=d?room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):room.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(x.ok,JSON.stringify(x.rejection)).toBe(true);}
 const p=room.state.players.find(x=>x.masterCardId==='master.caren')!, t=room.state.players.find(x=>x.id!==p.id)!;
 const own=(id:string)=>room.state.cards.filter(x=>x.ownerPlayerId===p.id&&x.definitionId==='master.caren.skill.'+id&&x.zone==='skill');
 expect(own('s2')).toHaveLength(1);expect(own('s3')).toHaveLength(0);
 room.state.round.activePhase='action';room.state.round.prioritySeat=p.seat;
 p.mana=12;p.locationId='miyama_town';room.state.eventPlacements=[];room.state.currentSituationModifiers=[];
 room.state.modeState={...room.state.modeState,cardPlayForbids:[],closedLocations:[],actionTurns:{version:1,round:room.state.round.roundNumber,byPlayer:{[p.id]:{movement:'skipped',regularPlay:'pending'}}}};
 const eyes=room.state.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.medusa.skill.sc-medusa-2')!;
 const stage=room.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:eyes.instanceId});expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
 const filler=room.getPlayerView(p.id).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;expect(filler).toBeDefined();expect(room.dispatchPlayerAction(p.id,filler as any).ok).toBe(true);
 const play=room.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'});expect(play.ok,JSON.stringify(play.rejection)).toBe(true);

 expect(room.state.abilityRuntime!.revealedServants).toContain(p.id);
 expect(own('s3')).toHaveLength(1);
 room.state.round.activePhase='action';room.state.round.prioritySeat=p.seat;
 room.state.players.find(x=>x.id===p.id)!.locationId='miyama_town';room.state.players.find(x=>x.id===t.id)!.locationId='miyama_town';
 const source=own('s3')[0]!; const before=projectCurrentPlayerPowers(room.state,[t.id])[t.id]!;
 const use=room.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'caren.s3.bind-opponent'});expect(use.ok,JSON.stringify(use.rejection)).toBe(true);
 const reload=restoreMatchSession(room.serializeSession());const d=reload.state.abilityRuntime!.pendingDecision!;
 const choose=reload.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:[t.id+'::penalty:4']});expect(choose.ok,JSON.stringify(choose.rejection)).toBe(true);
 expect(before).toBe(0);
 expect(reload.state.abilityRuntime!.roundTotalPowerAdjustments.byPlayer[t.id]).toBe(-4);
 expect(projectCurrentPlayerPowers(reload.state,[t.id])[t.id]).toBe(0);
 const restored=restoreMatchSession(reload.serializeSession());expect(restored.state.abilityRuntime!.roundTotalPowerAdjustments.byPlayer[t.id]).toBe(-4);expect(projectCurrentPlayerPowers(restored.state,[t.id])[t.id]).toBe(0);
});
