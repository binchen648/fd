import {mkdtempSync,readFileSync,readdirSync,rmdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';

it('candidate pack: actual B.B. independent candidate: signed skills, battlefield scoring and Moon opening',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),tmp=mkdtempSync(join(tmpdir(),'fd-b5-bb-'));
 try{
  const packPath=join(root,'batch5-evidence','pack.extra-bb-candidate.json');
  const compiled=compilePlaytestContentPack({packPath,workspaceRoot:root,outputDirectory:tmp});
  expect(compiled.summary.blockingIssues).toBe(0);console.info('candidate-summary',compiled.summary);
  const lib=JSON.parse(readFileSync(compiled.outputPaths.library,'utf8'));expect(compiled.summary.servants).toBe(102);expect(compiled.summary.masters).toBe(7);expect(compiled.summary.events).toBe(20);
  const sheet=lib.servants.find((entry:{id:string})=>entry.id==='servant.bb');expect(sheet.skillCardIds).toHaveLength(3);expect(sheet.startingDeck.size).toBe(12);
  vi.resetModules();vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
  const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
  const config={seed:20261210,persistenceSecret:'bb-batch5-opening',persistenceScope:'bb-batch5-opening',
    startingServantIds:['servant.meltryllis','servant.bb','servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
  let room=restoreMatchSession(createMatchSession(config).serializeSession(),config);const s=room.state;
  const pl=(id:string)=>s.players.find(p=>p.servantCardId==='servant.'+id)!;

  const p=pl('bb');expect(p).toBeDefined();const actor=p.id;
  const md=(s as typeof s & {modeState:Record<string,unknown>}).modeState;delete md.roundOpening;delete md.matchReveal;delete s.abilityRuntime!.pendingDecision;s.abilityRuntime!.responseWindows=[];s.abilityRuntime!.hostRequests=[];p.locationId='shinto';s.round.activePhase='action';s.round.prioritySeat=p.seat;
  const {dispatchAbilityCommand,initializeActionTurns}=await import('../packages/rules/src/index');initializeActionTurns(s);
  const c=s.cards.find(x=>x.ownerPlayerId===actor&&x.definitionId==='servant.bb.skill.ccc')!,b=s.cards.find(x=>x.ownerPlayerId===actor&&x.definitionId==='card.cardb1')!;
  expect(c.zone).toBe('skill');expect(s.cards.filter(x=>x.ownerPlayerId===actor&&x.definitionId==='servant.bb.moon_cancer')).toHaveLength(2);expect(lib.rules.cards[c.definitionId].referencedOptionalLocations).toEqual(['moon_holy_grail']);
  b.zone='hand';b.visibility={scope:'owner_only',ownerPlayerId:actor};p.mana=12;
  let slotRoom=restoreMatchSession(room.serializeSession(),config);
  const slot=slotRoom.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.bb.skill.slot_machine')!;
  const target=slotRoom.state.players.find(p=>p.id!==actor&&slotRoom.state.cards.some(c=>c.ownerPlayerId===p.id&&['card.cardluck','basic.luck','basic.preparation','card.cardpreparation'].includes(c.definitionId)))!;
  const special=slotRoom.state.cards.find(c=>c.ownerPlayerId===target.id&&['card.cardluck','basic.luck','basic.preparation','card.cardpreparation'].includes(c.definitionId))!;
  for(const card of slotRoom.state.cards)if(card.ownerPlayerId===target.id&&card.zone==='hand')card.zone='deck';special.zone='hand';special.visibility={scope:'owner_only',ownerPlayerId:target.id};
  const sg=(cmd:Parameters<typeof dispatchAbilityCommand>[2],who=actor)=>dispatchAbilityCommand(slotRoom.state,who,cmd);
  expect(sg({type:'skip_normal_move'}).ok).toBe(true);expect(sg({type:'stage_attack_card',cardInstanceId:slot.instanceId}).ok).toBe(true);expect(sg({type:'stage_attack_card',cardInstanceId:b.instanceId}).ok).toBe(true);expect(sg({type:'confirm_staged_attack'}).ok).toBe(true);expect(slotRoom.state.players.find(p=>p.id===actor)!.mana).toBe(7);expect(sg({type:'activate_ability',cardInstanceId:slot.instanceId,abilityId:'bb.slot.roll'}).ok).toBe(true);
  expect(sg({type:'choose_target',decisionId:slotRoom.state.abilityRuntime!.pendingDecision!.id,selectedIds:[target.id]}).ok).toBe(true);
  const sid=slotRoom.state.abilityRuntime!.pendingDecision!.id;slotRoom=restoreMatchSession(slotRoom.serializeSession(),config);const pick={type:'choose_target',decisionId:sid,selectedIds:['mana']} as const;
  expect(sg({...pick,selectedIds:['mana']},target.id).ok).toBe(false);expect(sg({...pick,selectedIds:['mana']}).rejection).toBeUndefined();slotRoom=restoreMatchSession(slotRoom.serializeSession(),config);expect(sg({...pick,selectedIds:['mana']}).ok).toBe(false);expect(slotRoom.state.players.find(p=>p.id===actor)!.mana).toBe(8);expect(slotRoom.state.cards.find(c=>c.instanceId===special.instanceId)!.zone).toBe('discard');
  const moonRoom=restoreMatchSession(room.serializeSession(),config);moonRoom.state.locationConfig.enabledLocationIds=moonRoom.state.map.locations.map(l=>l.id);moonRoom.state.players.find(x=>x.id===actor)!.locationId='moon_holy_grail';
  const {calculateCardPower}=await import('../packages/rules/src/ability/interpreter');const basicPower=calculateCardPower(moonRoom.state,b.instanceId).value;
  const mg=(cmd:Parameters<typeof dispatchAbilityCommand>[2])=>dispatchAbilityCommand(moonRoom.state,actor,cmd);
  expect(calculateCardPower(moonRoom.state,c.instanceId).value).toBe(8);
  expect(mg({type:'skip_normal_move'}).rejection).toBeUndefined();expect(mg({type:'stage_attack_card',cardInstanceId:c.instanceId}).rejection).toBeUndefined();expect(calculateCardPower(moonRoom.state,c.instanceId).value).toBe(8);expect(mg({type:'stage_attack_card',cardInstanceId:b.instanceId}).rejection).toBeUndefined();expect(mg({type:'confirm_staged_attack'}).rejection).toBeUndefined();
  const mf=restoreMatchSession(moonRoom.serializeSession(),config);expect(calculateCardPower(mf.state,c.instanceId).value).toBe(13);expect(calculateCardPower(mf.state,b.instanceId).value).toBe(basicPower);
  const go=(cmd:Parameters<typeof dispatchAbilityCommand>[2])=>dispatchAbilityCommand(room.state,actor,cmd);
  // Independent signed fork: entering opens Moon. Leaving retains a real base, not an occupied slot or a total-power bonus.
  let accessRoom=restoreMatchSession(room.serializeSession(),config);
  const acc=accessRoom.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId.endsWith('.access_privilege'))!;
  const use=(suffix:string)=>dispatchAbilityCommand(accessRoom.state,actor,{type:'activate_ability',cardInstanceId:acc.instanceId,abilityId:'bb.access.'+suffix});
  expect(use('enter').rejection).toBeUndefined();expect(dispatchAbilityCommand(accessRoom.state,actor,{type:'choose_target',decisionId:accessRoom.state.abilityRuntime!.pendingDecision!.id,selectedIds:['moon_holy_grail']}).rejection).toBeUndefined();accessRoom=restoreMatchSession(accessRoom.serializeSession(),config);
  const {assignDeploymentTerrain,occupiedTerrainSlots,releaseTerrain}=await import('../packages/rules/src/ability/terrain-state');
  const {currentDeploymentBonus}=await import('../packages/rules/src/core/terrain-advantage');
  const opp=accessRoom.state.players.find(x=>x.id!==actor)!;opp.locationId='shinto';
  assignDeploymentTerrain(accessRoom.state,actor,'moon_holy_grail',[0]);assignDeploymentTerrain(accessRoom.state,opp.id,'shinto',[0]);expect(currentDeploymentBonus(accessRoom.state,actor)).toBe(4);
  expect(use('leave').rejection).toBeUndefined();accessRoom=restoreMatchSession(accessRoom.serializeSession(),config);
  expect(dispatchAbilityCommand(accessRoom.state,actor,{type:'choose_target',decisionId:accessRoom.state.abilityRuntime!.pendingDecision!.id,selectedIds:['shinto']}).rejection).toBeUndefined();accessRoom=restoreMatchSession(accessRoom.serializeSession(),config);
  expect(occupiedTerrainSlots(accessRoom.state,'shinto')[0]).toBe(opp.id);expect(occupiedTerrainSlots(accessRoom.state,'shinto')).not.toContain(actor);expect(currentDeploymentBonus(accessRoom.state,actor)).toBe(4);
  (accessRoom.state as typeof s & {modeState:Record<string,unknown>}).modeState.terrainMultipliers=[{playerId:actor,multiplier:2,expiresAtRound:accessRoom.state.round.roundNumber+1}];expect(currentDeploymentBonus(accessRoom.state,actor)).toBe(8);
  releaseTerrain(accessRoom.state,actor);expect(currentDeploymentBonus(accessRoom.state,actor)).toBe(0);
  expect(s.locationConfig.enabledLocationIds).not.toContain('moon_holy_grail');expect(go({type:'skip_normal_move'}).rejection).toBeUndefined();
  expect(go({type:'stage_attack_card',cardInstanceId:c.instanceId}).rejection).toBeUndefined();expect(s.locationConfig.enabledLocationIds).not.toContain('moon_holy_grail');expect(go({type:'cancel_staged_attack'}).rejection).toBeUndefined();expect(s.locationConfig.enabledLocationIds).not.toContain('moon_holy_grail');
  expect(go({type:'stage_attack_card',cardInstanceId:c.instanceId}).rejection).toBeUndefined();expect(go({type:'stage_attack_card',cardInstanceId:b.instanceId}).rejection).toBeUndefined();expect(go({type:'confirm_staged_attack'}).rejection).toBeUndefined();room=restoreMatchSession(room.serializeSession(),config);
  expect(room.state.players.find(x=>x.id===actor)?.mana).toBe(5);expect(room.state.locationConfig.enabledLocationIds.filter(x=>x==='moon_holy_grail')).toHaveLength(1);
  const {activeMoonMerge,groupedAt}=await import('../packages/rules/src/ability/moon-merge');expect(activeMoonMerge(room.state)?.other).toBe('shinto');
  const opponent=room.state.players.find(x=>x.id!==actor)!;opponent.locationId='moon_holy_grail';expect(groupedAt(room.state,opponent.locationId,'shinto')).toBe(true);
  room.state.eventPlacements=[{locationId:'shinto',eventCardId:'event.waxing_moon_ritual.akasaka',visibility:{scope:'public'},victoryPoints:2},{locationId:'moon_holy_grail',eventCardId:'event.waxing_moon_ritual.ritual',visibility:{scope:'public'},victoryPoints:5}];
  const foeCard=room.state.cards.find(x=>x.ownerPlayerId===opponent.id&&x.definitionId.startsWith('card.card'))!;foeCard.zone='attack_area';foeCard.visibility={scope:'public'};room.state.abilityRuntime!.cardState[foeCard.instanceId]={active:true,faceDown:false,playedRound:room.state.round.roundNumber};
  room.state.round.activePhase='battle';room.state.abilityRuntime!.responseWindows=[];delete room.state.abilityRuntime!.pendingDecision;
  (room as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  const records=room.state.log.filter(x=>x.type==='battle_resolved'&&['battlefield:shinto','battlefield:moon_holy_grail'].includes(x.message));expect(records).toHaveLength(1);
  expect(records[0]!.payload).toMatchObject({winnerPlayerIds:[actor],eventVpPool:7,competitionVpPool:room.state.map.locations.find(l=>l.id==='shinto')!.vpRewardRules!.competition,participantBreakdowns:expect.arrayContaining([expect.objectContaining({playerId:actor}),expect.objectContaining({playerId:opponent.id})])});
  const score=room.state.log.filter(e=>e.type==='battle_scored'&&['scored:shinto','scored:moon_holy_grail'].includes(e.message));expect(score).toHaveLength(1);expect(score[0]!.message).toBe('scored:shinto');expect(room.state.round.activePhase).toBe('round_end');expect(activeMoonMerge(room.state)).toBeUndefined();

 }finally{vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();for(const f of readdirSync(tmp))unlinkSync(join(tmp,f));rmdirSync(tmp);}
},20000);
