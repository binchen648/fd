
import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
const lib=JSON.parse(readFileSync('batch4-evidence/out-brynhildr/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const hero='servant.brynhildr', bond='sc-brynhildr-2.lover-bond';
const cfg={persistenceSecret:'b4-bryn-test-only',persistenceScope:'b4:bryn-executable'};
const seats=Array.from({length:7},(_,i)=>'p'+(i+1));
async function setup() {
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 const api=await import('../packages/rules/src/ability/interpreter');
 const {getEffectiveCardAttributes}=await import('../packages/rules/src/ability/card-instance-state');
 const m=createMatchSession({...cfg,seed:20261208,humanPlayerIds:seats,startingServantIds:[hero,'servant.diarmuid','servant.anastasia','servant.jaguarman','servant.angra','servant.enkidu','servant.gil']});
 const s=m.state,p=s.players.find(q=>q.servantCardId===hero)!;
 const [lover,rival,other,...rest]=s.players.filter(q=>q.id!==p.id);
 const cards=s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill'&&c.definitionId.startsWith(hero+'.')).sort((a,b)=>a.definitionId.localeCompare(b.definitionId));
 expect(cards).toHaveLength(3);
 expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&['deck','hand'].includes(c.zone)).map(c=>c.definitionId).sort()).toEqual(
   ['card.cardb1','card.cardb1','card.cardb2','card.cardq1','card.cardq2','card.cardq3','card.cardq4','card.carda2','card.carda3','card.carda4','basic.luck','basic.surveil'].sort());
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:3,activePhase:'advance',prioritySeat:p.seat,startingSeat:p.seat};
 for(const q of s.players){delete q.locationId;q.mana=20;}
 const pack=s.abilityRuntime!.pack;delete s.abilityRuntime;api.initializeAbilityRuntime(s,pack);
 const save=(session=m)=>restoreMatchSession(session.serializeSession(),cfg);
 const act=(command:Parameters<typeof m.dispatchPlayerAction>[1],session=m,expected=true,who=p.id)=>{
  const result=session.dispatchPlayerAction(who,command);
  expect(result.ok,JSON.stringify({command,rejection:result.rejection})).toBe(expected);
 };
 const open=(session=m,expected=true)=>act({type:'activate_ability',cardInstanceId:cards[1]!.instanceId,abilityId:bond},session,expected);
 const choose=(ids:string[],session=m,expected=true,who=p.id)=>act({type:'choose_target',decisionId:session.state.abilityRuntime!.pendingDecision!.id,selectedIds:ids},session,expected,who);
 const terminal=async (session:typeof m,winnerRows:string[][])=>{
  const {stageBattleTerminalEvent,flushBattleTerminalEvent}=await import('../packages/rules/src/ability/battle-terminal');
  const state=session.state,round=state.round.roundNumber, phaseId='battle-phase:'+round;
  const fields=['shinto','miyama_town'];
  stageBattleTerminalEvent(state,{battlePhaseResolutionId:phaseId,battleIds:[],resultIds:[],scoringReceiptIds:[],battleParticipantIds:seats,
   battleOutcomes:winnerRows.map((winnerPlayerIds,i)=>({battlefieldId:fields[i]!,winnerPlayerIds,participantPlayerIds:winnerPlayerIds}))});
  const event=flushBattleTerminalEvent(state)!;
  api.processAbilityEvent(state,event);
  return event;
 };
 return {m,s,p,lover:lover!,rival:rival!,other:other!,rest,cards,api,save,act,open,choose,terminal,getEffectiveCardAttributes};
}
it('binds and replaces through the native optional target prompt and charges only a real replacement',async()=>{
 const {m,s,p,lover,rival,save,open,choose,api}=await setup();
 const seals=(s:typeof m.state)=>(s.players.find(x=>x.id===p.id)! as typeof p&{commandSpells:number});
 seals(s).commandSpells=1;
 open();
 const session=save();
 expect(session.getPlayerView(p.id).pendingDecision?.candidates).toContain(lover.id);
 expect(session.getPlayerView(lover.id).pendingDecision).toBeUndefined();
 choose([p.id],session,false);
 choose([lover.id],session,false,lover.id);
 choose([lover.id],session);
 expect(seals(session.state).commandSpells).toBe(1);
 open(session,false);
 api.advanceAbilityPhase(session.state,'advance',4);
 seals(session.state).commandSpells=0;open(session,false);
 seals(session.state).commandSpells=1;
 open(session);choose([],session);
 expect(seals(session.state).commandSpells).toBe(1);
 open(session);choose([rival.id],session);
 expect(seals(session.state).commandSpells).toBe(0);
});
it.each(['both_forward','both_reverse','same','lover','self','neither'] as const)('settles exactly one round bonus: %s',async variant=>{
 const {m,s,p,lover,rival,open,choose,save,terminal,api}=await setup();
 open();choose([lover.id]);
 for(const q of s.players) q.locationId=q.id===lover.id?'miyama_town':'shinto';
 api.advanceAbilityPhase(s,'battle');
 const session=save();
 const me=p.id,x=lover.id,r=rival.id;
 const rows={both_forward:[[me],[x]],both_reverse:[[x],[me]],same:[[x,me],[r]],lover:[[x],[r]],self:[[me],[r]],neither:[[r],[]]}[variant];
 const meVp=()=>session.state.players.find(q=>q.id===me)!.vp, before=meVp();
 await terminal(session,rows);
 expect(meVp()-before).toBe(['both_forward','both_reverse','same'].includes(variant)?3:variant==='lover'?1:0);

});
it('latches printed power/cost and attributes after separation and clears them at round end',async()=>{
 const {m,s,p,lover,cards,api,open,choose,save,getEffectiveCardAttributes}=await setup();
 const source=cards[2]!.instanceId;
 const place=(state:typeof m.state,id:string,loc:'shinto'|'miyama_town')=>{state.players.find(q=>q.id===id)!.locationId=loc;};
 place(s,p.id,'shinto');place(s,lover.id,'miyama_town');
 open();choose([lover.id]);
 expect(api.cardManaCost(s,source)).toBe(4);
 place(s,lover.id,'shinto');
 api.processAbilityEvent(s,{type:'after_player_deployed_to_location',id:'deploy-test',playerId:lover.id,locationId:'shinto'});
 place(s,lover.id,'miyama_town');
 const copied=save();
 const snap=copied.state;
 expect(api.cardManaCost(snap,source)).toBe(8);
 expect(getEffectiveCardAttributes(snap,source)).toEqual(['宝具','力量']);
 expect(api.calculateCardPower(snap,source).value).toBe(18);
 api.advanceAbilityPhase(snap,'round_end');
 expect(api.cardManaCost(snap,source)).toBe(4);
 expect(getEffectiveCardAttributes(snap,source)).toEqual(['迅捷','宝具']);
 expect(api.calculateCardPower(snap,source).value).toBe(9);
});

it('uses the real MatchSession battlefield results for the cross-field award',async()=>{
 const {m,s,p,lover,open,choose,save,api}=await setup();
 open();choose([lover.id]);
 const add=(id:string,name:string,power:number)=>{
  s.cards.push({instanceId:name,definitionId:'card.cardb4',ownerPlayerId:id,controllerPlayerId:id,zone:'attack_area',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState[name]={active:true,faceDown:false,playedRound:3,permanentPowerBonus:power-5};
 };
 for(const q of s.players) {
   q.locationId=q.id===p.id||q.id!==lover.id&&q.seat%2===0?'shinto':'miyama_town';
   add(q.id,'bryn-actual-'+q.id,q.id===p.id||q.id===lover.id?35:5);
 }
 api.advanceAbilityPhase(s,'battle');
 const session=save();
 for(let i=0;i<16 && session.state.round.roundNumber===3 && session.state.round.activePhase==='battle';i++) {
   const who=session.projectToClientState().priorityPlayerId;
   const result=session.passPriority(who);
   expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 const wins=Object.values(session.state.abilityRuntime!.trustedBattleResultSnapshots??{});
 expect(wins.find(w=>w.winners.includes(p.id))?.battlefieldId).toBe('shinto');
 expect(wins.find(w=>w.winners.includes(lover.id))?.battlefieldId).toBe('miyama_town');
 expect(session.state.abilityRuntime!.processedEvents).toContain('battle-phase:3:after_battle_ended');
 const effect=session.state.abilityRuntime!.events.find(e=>e.abilityId===bond&&e.playerId===p.id);
 expect(effect).toBeDefined();
 const restored=save(session);
 expect(restored.state.players.find(q=>q.id===p.id)!.vp).toBe(session.state.players.find(q=>q.id===p.id)!.vp);
});

it('charges 8 on a real staged Noble Phantasm play and retains native true-name release',async()=>{
 const {m,s,p,lover,cards,api,open,choose,act}=await setup();
 const id=p.id, np=cards[2]!.instanceId;
 open();choose([lover.id]);
 for(const q of s.players) q.locationId='shinto';
 api.advanceAbilityPhase(s,'action');
 s.round.prioritySeat=p.seat;
 api.initializeActionTurns(s);
 act({type:'skip_normal_move'});
 const hand='bryn-np-test-baseline';
 s.cards.push({instanceId:hand,definitionId:'card.cardb4',ownerPlayerId:id,controllerPlayerId:id,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:id}});
 const mana=()=>s.players.find(q=>q.id===id)!.mana;
 const before=mana(), expected=8+api.cardManaCost(s,hand);
 act({type:'stage_attack_card',cardInstanceId:np});
 act({type:'stage_attack_card',cardInstanceId:hand});
 act({type:'confirm_staged_attack'});
 expect(mana()).toBe(before-expected);
 expect(s.abilityRuntime!.revealedServants).toContain(id);
});
