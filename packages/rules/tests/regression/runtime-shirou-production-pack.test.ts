import { createPostOpeningSession, createRandomRosterSession, dispatch, humans, player, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { expect,it } from 'vitest';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';

const master='master.shirou-emiya';
const target='card.derived.master.shirou-emiya.ganjiang-moye';
const seal=master+'.command-spell';
const auth={persistenceSecret:'shirou-production-default-pool',persistenceScope:'shirou-production-default-pool'};
it.each(['event-set.moon_holy_grail','event-set.witch_on_the_holy_night','event-set.midsummer'])('draws Shirou, supplies seal and skill once, restores after two seals (%s)', (eventPoolId)=>{
 const profile=content.masters.filter(m=>m.id===master);
 expect(profile).toHaveLength(1);
 expect(profile[0]?.initialMana).toBe(2);
 expect(content.rules.fallbackCommandSpells[master]).toBeUndefined();
 expect((content.rules.cards as Record<string, { cardType?: string }>)[seal]?.cardType).toBe('command_spell');
 // Eligibility still uses the real production random roster; the seal and VP
 // scenario uses the historical exact seed/seat roster, not today's random pool.
 let drawn=false;
 for(let seed=1;seed<=200;seed++){
  const candidate=createRandomRosterSession({...auth,eventPoolId,seed,humanPlayerIds:['p1']});
  if(candidate.state.players[0]?.masterCardId===master){drawn=true;break;}
 }
 expect(drawn).toBe(true);
 const g=createMatchSession({...auth,eventPoolId,seed:25,preserveRosterOrder:true,humanPlayerIds:['p1'],
   startingMasterIds:[master,'master.alice','master.sieg','master.iliya','master.araya','master.zouken','master.akiha'],
   startingServantIds:['servant.boudica','servant.carmilla','servant.achilles','servant.brynhildr','servant.kinggil','servant.angra','servant.ishtar']});
 expect(g.pairings).toHaveLength(7);
 expect(new Set(g.pairings.map(p=>p.master.id)).size).toBe(7);
 expect(g.state.players[0]?.masterCardId).toBe(master);
 const owner='p1';
 const owned=(session:typeof g,def:string)=>session.state.cards.filter(c=>c.ownerPlayerId===owner&&c.definitionId===def);
 expect(owned(g,target).map(c=>c.zone)).toEqual(['skill']);
 expect(owned(g,seal).map(c=>c.zone)).toEqual(['skill']);
 expect(owned(g,master+'.skill.ascension')).toEqual([]);
 const saved=g.serializeSession();
 expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
 const r=restoreMatchSession(saved,auth);
 expect(r.pairings).toEqual(g.pairings);
 expect(owned(r,target)).toEqual(owned(g,target));
 for(let i=0;i<20;i++){
  expect(r.runUntilHumanInputOrRoundEnd()).toBe('human_input');
  const rt=r.state.abilityRuntime!, d=rt.pendingDecision, w=rt.responseWindows[0];
  if(d) expect(r.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}).ok).toBe(true);
  else if(w) expect(r.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
  else if(r.state.round.activePhase==='action')break;
  else {
   const deploy=r.legalDeploymentActions(owner).find(a=>a.type==='deploy_player');
   const result=deploy?r.dispatchPlayerAction(owner,deploy):r.passPriority(owner);
   expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
 }
 expect(r.state.round.activePhase).toBe('action');
 const move=r.getPlayerView(owner).legalActions.find(a=>a.type==='skip_normal_move');
 if(move)expect(r.dispatchPlayerAction(owner,move).ok).toBe(true);
 const mana=r.state.players[0]!.mana;
 for(let i=0;i<2;i++){
  const action=r.getPlayerView(owner).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='command-spell.gain-mana');
  expect(action).toBeDefined();
  expect(r.dispatchPlayerAction(owner,action!).ok).toBe(true);
 }
 const after=restoreMatchSession(r.serializeSession(),auth);
 expect(after.state.players[0]).toMatchObject({masterCardId:master,mana:mana+8,commandSpells:1});
 expect(owned(after,target)).toHaveLength(1);
 expect(owned(after,seal)).toHaveLength(1);
});


it('requires eight mana and a regular attack batch; the twin swords take no normal slot',()=>{
 const game=createPostOpeningSession({...auth,eventPoolId:'event-set.midsummer',humanPlayerIds:humans,
  startingMasterIds:[master,...referenceSevenMasters.slice(1)]});
 const owner=game.state.players.find(p=>p.masterCardId===master)!.id;
 const s=game.state, p=player(game,owner);
 const source=s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===target)!;
 expect(source.zone).toBe('skill');
 s.round.activePhase='action';s.round.prioritySeat=p.seat;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 for(const current of s.players)current.locationId=current.id===owner?'shinto':'miyama_town';
 player(game,owner).mana=8;
 const ids=['first-basic','second-basic'];
 for(const instanceId of ids)s.cards.push({instanceId,definitionId:'basic.strength.1',zone:'hand',ownerPlayerId:owner,
  controllerPlayerId:owner,visibility:{scope:'owner_only',ownerPlayerId:owner}});
 dispatch(game,owner,{type:'skip_normal_move'});
 const add={type:'stage_attack_card' as const,cardInstanceId:source.instanceId};
 const offered=()=>game.getPlayerView(owner).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===source.instanceId);
 expect(offered()).toBe(false);
 expect(game.dispatchPlayerAction(owner,add).ok).toBe(false);
 dispatch(game,owner,{type:'stage_attack_card',cardInstanceId:ids[0]!});
 player(game,owner).mana=7;
 expect(offered()).toBe(false);
 expect(game.dispatchPlayerAction(owner,add).ok).toBe(false);
 expect(player(game,owner).mana).toBe(7);
 player(game,owner).mana=8;
 expect(offered()).toBe(true);
 dispatch(game,owner,add);
 expect(game.getPlayerView(owner).legalActions.some(a=>a.type==='confirm_staged_attack')).toBe(false);
 dispatch(game,owner,{type:'stage_attack_card',cardInstanceId:ids[1]!});
 const restored=restoreMatchSession(game.serializeSession(),auth);
 dispatch(restored,owner,{type:'confirm_staged_attack'});
 for(const id of [...ids,source.instanceId])expect(restored.state.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
 expect(player(restored,owner).mana).toBe(7);
});
