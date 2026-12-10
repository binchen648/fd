
import {readFileSync,mkdtempSync,unlinkSync,rmdirSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';

it.each(['altera','danzou'] as const)('uses verified compiled opening cards for a copied skill and signed restore (%s)',async hero=>{
 const workspaceRoot=fileURLToPath(new URL('../',import.meta.url));
 const file=join(workspaceRoot,'batch5-evidence','pack.json');
 const tmp=mkdtempSync(join(tmpdir(),'fd-b5-live-melt-'));
 try{
  const compiled=compilePlaytestContentPack({packPath:file,workspaceRoot,outputDirectory:tmp});
  expect(compiled.summary).toMatchObject({blockingIssues:0}); // Roster totals are enforced in the admission preflight.
  const library=JSON.parse(readFileSync(compiled.outputPaths.library,'utf8'));
  vi.resetModules();
  vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
  const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
  const {advanceAbilityPhase,cardManaCost,initializeActionTurns,dispatchAbilityCommand,processAbilityEvent}=await import('../packages/rules/src/ability/interpreter');
  const opponentDefinition='servant.'+hero;
  const config={seed:20261209,persistenceSecret:'batch5-compiled-melt',persistenceScope:'batch5-compiled-melt',
   startingServantIds:['servant.meltryllis',opponentDefinition,'servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
  let room=createMatchSession(config);
  const ids=['servant.meltryllis',opponentDefinition];
  expect(room.state.players.filter(p=>ids.includes(p.servantCardId??''))).toHaveLength(2);
  room=restoreMatchSession(room.serializeSession(),config);
  const s=room.state, [melt,altera]=ids.map(id=>s.players.find(p=>p.servantCardId===id)!);
  const [virus,np,sword]=[
   melt.id+'-servant.meltryllis.skill.sc-meltryllis-1',
   melt.id+'-servant.meltryllis.skill.sc-meltryllis-2',
   altera.id+(hero==='altera'?'-servant.altera.skill.sc-altera-1':'-servant.danzou.skill.sc-danzou-2'),
  ];
  const opening=(s as typeof s & {modeState:Record<string,any>}).modeState;
  expect(opening.meltOpeningOrigin.playerId).toBe(melt.id);
  expect(Object.keys(opening.meltOpeningOrigin.cards)).toHaveLength(15);
  expect(opening.meltOpeningOrigin.cards[np]).toBe('servant.meltryllis.skill.sc-meltryllis-2');
  delete opening.roundOpening;delete opening.matchReveal;
  for(const p of s.players)if(p.id!==melt.id&&p.id!==altera.id)delete p.locationId;
  melt.locationId=altera.locationId='shinto';
  const other=s.players.find(p=>p.servantCardId==='servant.achilles')!;
  const tomoe=s.players.find(p=>p.servantCardId==='servant.tomoe')!;
  if(hero==='danzou')other.locationId=tomoe.locationId='shinto';
  const get=(id:string)=>s.cards.find(c=>c.instanceId===id)!;
  get(virus).zone='attack_area';get(virus).visibility={scope:'public'};
  s.abilityRuntime!.cardState[virus]={active:true,faceDown:false,playedRound:1,reversed:true};
  // The opening has already been round-tripped above; seed only the combat entry state.
  delete s.abilityRuntime!.pendingDecision;
  s.abilityRuntime!.responseWindows=[];
  s.abilityRuntime!.hostRequests=[];
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=melt.seat;
  const {isMeltAbsorb}=await import('../packages/rules/src/ability/loader');
  const absorb=s.abilityRuntime!.pack.cards[get(virus).definitionId]!.abilities.find(a=>a.id==='sc-meltryllis-1.absorb')!;
  expect(absorb).toBeDefined();
  expect(isMeltAbsorb(absorb,get(virus).definitionId),JSON.stringify(absorb)).toBe(true);
  const send=(state:typeof s,playerId:string,action:Parameters<typeof dispatchAbilityCommand>[2])=>{
   const result=dispatchAbilityCommand(state,playerId,action);
   expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  send(s,melt.id,{type:'activate_ability',cardInstanceId:virus,abilityId:'sc-meltryllis-1.absorb'});
  advanceAbilityPhase(s,'action',2);
  s.round.prioritySeat=altera.seat;
  const alternatives=s.cards.filter(c=>c.ownerPlayerId===altera.id&&c.instanceId!==sword&&c.zone==='skill');
  for(const c of alternatives)c.zone='removed_from_game';
  processAbilityEvent(s,{id:'action-turn-start:2:'+altera.id,type:'on_controller_action_turn_start',playerId:altera.id});
  for(const c of alternatives)c.zone='skill';
  const copy=s.abilityRuntime!.pendingSkillInfections!.find(e=>e.targetPlayerId===altera.id)!.copiedCardId!;
  expect(s.cards.find(c=>c.instanceId===copy)).toMatchObject({definitionId:get(sword).definitionId,ownerPlayerId:melt.id,zone:'skill'});
  if(hero==='danzou'){
   s.round.prioritySeat=other.seat;
   const otherAttack=other.id+'-servant.achilles.skill.sc-achilles-2';
   const otherAlternatives=s.cards.filter(c=>c.ownerPlayerId===other.id&&c.zone==='skill'&&c.instanceId!==otherAttack);
   for(const c of otherAlternatives)c.zone='removed_from_game';
   processAbilityEvent(s,{id:'action-turn-start:2:'+other.id,type:'on_controller_action_turn_start',playerId:other.id});
   for(const c of otherAlternatives)c.zone='skill';
   const otherCopy=s.abilityRuntime!.pendingSkillInfections!.find(e=>e.targetPlayerId===other.id)!.copiedCardId!;
   expect(get(otherCopy)).toMatchObject({definitionId:get(otherAttack).definitionId,ownerPlayerId:melt.id,zone:'skill'});
   s.round.prioritySeat=tomoe.seat;
   const tomoeAttack=tomoe.id+'-servant.tomoe.skill.sc-tomoe-2';
   const tomoeAlternatives=s.cards.filter(c=>c.ownerPlayerId===tomoe.id&&c.zone==='skill'&&c.instanceId!==tomoeAttack);
   for(const c of tomoeAlternatives)c.zone='removed_from_game';
   processAbilityEvent(s,{id:'action-turn-start:2:'+tomoe.id,type:'on_controller_action_turn_start',playerId:tomoe.id});
   for(const c of tomoeAlternatives)c.zone='skill';
   const tomoeCopy=s.abilityRuntime!.pendingSkillInfections!.find(x=>x.targetPlayerId===tomoe.id)!.copiedCardId!;
   expect(get(tomoeCopy)).toMatchObject({definitionId:get(tomoeAttack).definitionId,ownerPlayerId:melt.id,zone:'skill'});
   const id=melt.id;
   const skill3=id+'-servant.meltryllis.skill.sc-meltryllis-3';
   const basic=s.cards.find(c=>c.ownerPlayerId===id&&['hand','deck'].includes(c.zone)&&
     s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&cardManaCost(s,c.instanceId)===0)!;
   expect(basic).toBeDefined();
   basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:id};
   s.players.find(p=>p.id===id)!.mana=9;
   s.abilityRuntime!.revealedServants=[];
   s.round.prioritySeat=melt.seat;initializeActionTurns(s);
   send(s,id,{type:'skip_normal_move'});
   send(s,id,{type:'stage_attack_card',cardInstanceId:copy});
   send(s,id,{type:'stage_attack_card',cardInstanceId:basic.instanceId});
   send(s,id,{type:'confirm_staged_attack'});
   expect(s.players.find(p=>p.id===id)!.mana).toBe(7);
   expect(s.abilityRuntime!.revealedServants).not.toContain(id);
   const activate={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-danzou-2.overclock'};
   const fake=structuredClone(s);delete fake.abilityRuntime!.pendingSkillInfections;
   expect(dispatchAbilityCommand(fake,id,activate).ok).toBe(false);
   const revealed=structuredClone(s);revealed.abilityRuntime!.revealedServants.push(id);
   expect(dispatchAbilityCommand(revealed,id,activate).ok).toBe(false);
   const invasion=structuredClone(s);
   invasion.cards.push({...get(skill3),instanceId:'counterfeit-melt-opening'});
   invasion.cards.push({...get(otherCopy),instanceId:'counterfeit-melt-infection'});
   send(invasion,id,activate);
   expect(invasion.abilityRuntime!.pendingDecision?.candidates).not.toContain('counterfeit-melt-opening');
   expect(invasion.abilityRuntime!.pendingDecision?.candidates).not.toContain('counterfeit-melt-infection');
   expect(dispatchAbilityCommand(s,id,{type:'play_card',cardInstanceId:np}).ok).toBe(false);
   const count=s.abilityRuntime!.playCounters!.attacksDeclaredByPlayer[id];
   send(s,id,activate);
   expect(s.abilityRuntime!.revealedServants).toEqual([id]);
   const resumed=restoreMatchSession(room.serializeSession(),config), r=resumed.state;
   const pending=resumed.getPlayerView(id).pendingDecision!;
   expect(pending.max).toBe(4);
   expect(pending.candidates.slice().sort()).toEqual([np,skill3,otherCopy,tomoeCopy].sort());
   expect(pending.playBudget).toEqual({mana:7,costs:{[np]:4,[skill3]:2,[otherCopy]:3,[tomoeCopy]:3}});
   expect(resumed.getPlayerView(altera.id).pendingDecision).toBeUndefined();
   const choose=(selectedIds:string[])=>({type:'choose_target' as const,decisionId:pending.id,selectedIds});
   expect(dispatchAbilityCommand(r,id,choose([copy])).ok).toBe(false);
   const stale=structuredClone(r);
   stale.abilityRuntime!.pendingSkillInfections!.find(e=>e.copiedCardId===otherCopy)!.dueRound=1;
   expect(dispatchAbilityCommand(stale,id,choose([otherCopy])).ok).toBe(false);
   expect(dispatchAbilityCommand(r,id,choose([np,skill3,otherCopy])).ok).toBe(false);
   expect(r.players.find(p=>p.id===id)?.mana).toBe(7);
   expect(dispatchAbilityCommand(r,id,choose([sword])).ok).toBe(false);
   expect(dispatchAbilityCommand(r,id,choose([basic.instanceId])).ok).toBe(false);
   const notEnough=structuredClone(r);notEnough.players.find(p=>p.id===id)!.mana=5;
   expect(dispatchAbilityCommand(notEnough,id,choose([np,skill3])).ok).toBe(false);
   send(r,id,choose([np,otherCopy]));
   expect(r.players.find(p=>p.id===id)?.mana).toBe(0);
   expect(r.abilityRuntime!.cardState[np]?.paidManaOnPlay).toBe(4);
   expect(r.abilityRuntime!.cardState[otherCopy]?.paidManaOnPlay).toBe(3);
   expect(r.cards.find(c=>c.instanceId===otherCopy)?.zone).toBe('attack_area');
   expect(r.cards.find(c=>c.instanceId===otherAttack)?.zone).toBe('skill');
   expect(r.abilityRuntime!.playCounters!.attacksDeclaredByPlayer[id]).toBe(count);
   expect(dispatchAbilityCommand(r,id,activate).ok).toBe(false);
   return;
  }
  // The opening reveal was skipped above. Supply one actual opening basic for the ordinary two-card play.
  const openingBasic=s.cards.find(c=>c.ownerPlayerId===melt.id && ['hand','deck'].includes(c.zone) && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack');
  expect(openingBasic).toBeDefined();openingBasic!.zone='hand';
  s.eventPlacements=[{eventCardId:'event.waxing_moon_ritual.akasaka',locationId:'shinto',visibility:{scope:'public'},victoryPoints:3}];
  s.round.prioritySeat=melt.seat;s.players.find(p=>p.id===melt.id)!.mana=12;
  initializeActionTurns(s);
  send(s,melt.id,{type:'skip_normal_move'});
  expect(cardManaCost(s,np)).toBe(4);
  const activate={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-altera-1.current-event-discount'};
  send(s,melt.id,activate);
  expect(cardManaCost(s,np)).toBe(1);
  const resumed=restoreMatchSession(room.serializeSession(),config), r=resumed.state;
  expect(cardManaCost(r,np)).toBe(1);
  expect(dispatchAbilityCommand(r,melt.id,activate).ok).toBe(false);
  const basic=r.cards.find(c=>c.ownerPlayerId===melt.id && c.zone==='hand' && r.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  expect(basic).toBeDefined();
  const basicCost=cardManaCost(r,basic.instanceId);
  send(r,melt.id,{type:'stage_attack_card',cardInstanceId:np});
  send(r,melt.id,{type:'stage_attack_card',cardInstanceId:basic.instanceId});
  send(r,melt.id,{type:'confirm_staged_attack'});
  expect(r.players.find(p=>p.id===melt.id)?.mana).toBe(12-1-basicCost);
  expect(r.abilityRuntime!.cardState[np]?.paidManaOnPlay).toBe(1);
  advanceAbilityPhase(r,'action',3);
  expect(r.cards.some(c=>c.instanceId===copy)).toBe(false);
 }finally{
  vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');
  for(const name of readdirSync(tmp))unlinkSync(join(tmp,name));
  rmdirSync(tmp);
 }
},15000);
