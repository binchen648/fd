import {mkdtempSync,readFileSync,readdirSync,rmdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';

it('candidate pack: actual Ushiwakamaru 3 skills, 12 starters, printed values, signed opening',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),tmp=mkdtempSync(join(tmpdir(),'fd-b5-ushiwakamaru-'));
 try{
  const packPath=join(root,'batch5-evidence','pack.json');
  const compiled=compilePlaytestContentPack({packPath,workspaceRoot:root,outputDirectory:tmp});
  expect(compiled.summary.blockingIssues).toBe(0);console.info('candidate-summary',compiled.summary);
  const lib=JSON.parse(readFileSync(compiled.outputPaths.library,'utf8'));
  vi.resetModules();vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
  const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
  const config={seed:20261210,persistenceSecret:'ushiwakamaru-batch5-opening',persistenceScope:'ushiwakamaru-batch5-opening',
    startingServantIds:['servant.meltryllis','servant.ushiwakamaru','servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
  let room=restoreMatchSession(createMatchSession(config).serializeSession(),config);const s=room.state;
  const pl=(id:string)=>s.players.find(p=>p.servantCardId==='servant.'+id)!;

  const p=pl('ushiwakamaru');expect(p).toBeDefined();const def=JSON.parse(readFileSync(join(root,'batch5-evidence','servant.ushiwakamaru.candidate.json'),'utf8'));
  const deck=def.deck.map((c:{cardId:string})=>({'card.cardpreparation':'basic.preparation','card.cardluck':'basic.luck','card.cardsurveil':'basic.surveil'} as Record<string,string>)[c.cardId]??c.cardId).sort();
  expect(deck).toHaveLength(12);expect([...lib.rules.decks['servant.ushiwakamaru']].sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&deck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId.startsWith('servant.ushiwakamaru.skill.')).map(c=>c.definitionId).sort()).toEqual(def.cards.slice(0,3).map((c:{id:string})=>c.id).sort());
  for(const [n,fee,value] of [[1,2,6],[2,3,3],[3,3,0]]){
    const c=lib.cards.find((c:{id:string})=>c.id==='servant.ushiwakamaru.skill.sc-ushiwakamaru-'+n);expect(c).toMatchObject({printedCost:fee,printedValue:value});
  }
  const original=JSON.parse(readFileSync(join(root,'batch5-evidence','ushiwakamaru-original-evidence.json'),'utf8'));
  expect(def.deck.map((x:{cardId:string})=>x.cardId).sort()).toEqual([...original.deck].sort()); for(const row of original.skills){const author=def.cards.find((x:{id:string})=>(x as unknown as {name:string}).name===row.name);expect(author.cardFace.cost??null).toBe(row.cost??row.cardFace?.cost??null);expect(author.cardFace.basePower??null).toBe(row.basePower??row.cardFace?.basePower??null);expect(author.printedText).toBe(row.printedText);}
  const {dispatchAbilityCommand,advanceAbilityPhase,getLegalActions}=await import('../packages/rules/src/index');const md=(s as typeof s & {modeState:Record<string,unknown>}).modeState;delete md.roundOpening;delete md.matchReveal;delete s.abilityRuntime!.pendingDecision;s.abilityRuntime!.responseWindows=[];s.abilityRuntime!.hostRequests=[];
  const actor=p.id,foe=s.players.find(x=>x.id!==actor)!,third=s.players.find(x=>x.id!==actor&&x.id!==foe.id)!;for(const x of s.players)x.locationId='magic_workshop';p.locationId='shinto';foe.locationId='miyama_town';third.locationId='recon';p.mana=15;s.round.activePhase='action';s.round.prioritySeat=p.seat;
  const ships=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId.endsWith('sc-ushiwakamaru-1'))!,castle=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId.endsWith('sc-ushiwakamaru-2'))!;
  for(const c of [ships,castle]){c.zone='attack_area';c.visibility={scope:'public'};s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};}
  const originalId='sc-ushiwakamaru-1.exchange',replay='sc-ushiwakamaru-2.replay',act=(cardInstanceId:string,abilityId:string)=>dispatchAbilityCommand(room.state,actor,{type:'activate_ability',cardInstanceId,abilityId});
  const choose=(value:string)=>dispatchAbilityCommand(room.state,actor,{type:'choose_target',decisionId:room.state.abilityRuntime!.pendingDecision!.id,selectedIds:[value]});
  expect(act(ships.instanceId,originalId).rejection).toBeUndefined();expect(choose(foe.id).ok).toBe(true);
  advanceAbilityPhase(room.state,'battle');room.state.round.prioritySeat=p.seat;expect(act(castle.instanceId,replay).rejection).toBeUndefined();room=restoreMatchSession(room.serializeSession(),config);
  const outer=room.state.abilityRuntime!.pendingDecision!,choice=JSON.stringify([ships.instanceId,originalId]);expect(outer.candidates).toEqual([choice]);
  expect(getLegalActions(room.state,foe.id)).toEqual([]);expect(choose(choice).rejection).toBeUndefined();room=restoreMatchSession(room.serializeSession(),config);
  const inner=room.state.abilityRuntime!.pendingDecision!;expect(inner.context.sourceCardId).toBe(ships.instanceId);expect(inner.context.abilityId).toBe(originalId);
  expect(choose(actor).ok).toBe(false);expect(choose(third.id).rejection).toBeUndefined();room=restoreMatchSession(room.serializeSession(),config);
  expect(room.state.players.find(x=>x.id===actor)?.locationId).toBe('recon');
  expect(room.state.abilityRuntime!.abilityUsage['phase_action:'+s.round.roundNumber+':'+ships.instanceId+':'+originalId]).toBe(1);
  expect(act(castle.instanceId,replay).ok).toBe(false);
 }finally{vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();for(const f of readdirSync(tmp))unlinkSync(join(tmp,f));rmdirSync(tmp);}
});
