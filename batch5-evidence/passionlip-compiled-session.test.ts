import {mkdtempSync,readFileSync,readdirSync,rmdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';

it('candidate pack: actual Passionlip 3 skills, 12 starters, printed values, signed opening',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),tmp=mkdtempSync(join(tmpdir(),'fd-b5-passionlip-'));
 try{
  const packPath=join(root,'batch5-evidence','pack.json');
  const compiled=compilePlaytestContentPack({packPath,workspaceRoot:root,outputDirectory:tmp});
  expect(compiled.summary.blockingIssues).toBe(0);console.info('candidate-summary',compiled.summary);
  const lib=JSON.parse(readFileSync(compiled.outputPaths.library,'utf8'));
  vi.resetModules();vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
  const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
  const config={seed:20261210,persistenceSecret:'passionlip-batch5-opening',persistenceScope:'passionlip-batch5-opening',
    startingServantIds:['servant.meltryllis','servant.passionlip','servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
  let room=restoreMatchSession(createMatchSession(config).serializeSession(),config);const s=room.state;
  const pl=(id:string)=>s.players.find(p=>p.servantCardId==='servant.'+id)!;

  const p=pl('passionlip');expect(p).toBeDefined();const def=JSON.parse(readFileSync(join(root,'batch5-evidence','servant.passionlip.candidate.json'),'utf8'));
  const deck=def.deck.map((c:{cardId:string})=>({'card.cardluck':'basic.luck','card.cardsurveil':'basic.surveil'} as Record<string,string>)[c.cardId]??c.cardId).sort();
  expect(deck).toHaveLength(12);expect([...lib.rules.decks['servant.passionlip']].sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&deck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId.startsWith('servant.passionlip.skill.')).map(c=>c.definitionId).sort()).toEqual(def.cards.slice(0,3).map((c:{id:string})=>c.id).sort());
  for(const [n,fee,value] of [[1,2,3],[2,2,4],[3,3,6]]){
    const c=lib.cards.find((c:{id:string})=>c.id==='servant.passionlip.skill.sc-passionlip-'+n);expect(c).toMatchObject({printedCost:fee,printedValue:value});
  }
  const original=JSON.parse(readFileSync(join(root,'batch5-evidence','passionlip-original-evidence.json'),'utf8'));
  expect(def.deck.map((x:{cardId:string})=>x.cardId).sort()).toEqual([...original.deck].sort()); for(const row of original.cards){const author=def.cards.find((x:{id:string})=>(x as unknown as {name:string}).name===row.name);expect(author.cardFace.cost??null).toBe(row.cost??row.cardFace?.cost??null);expect(author.cardFace.basePower??null).toBe(row.basePower??row.cardFace?.basePower??null);expect(author.printedText).toBe(row.printedText);}
  const {calculateCardPower,dispatchAbilityCommand,getLegalActions}=await import('../packages/rules/src/ability/interpreter');
  const md=(s as typeof s & {modeState:Record<string,unknown>}).modeState;delete md.roundOpening;delete md.matchReveal;delete s.abilityRuntime!.pendingDecision;s.abilityRuntime!.responseWindows=[];s.abilityRuntime!.hostRequests=[];
  s.round.activePhase='battle';s.round.prioritySeat=p.seat;const others=s.players.filter(o=>o.id!==p.id),vic=others[0]!,remote=others[1]!;vic.locationId=p.locationId='shinto';remote.locationId='miyama_town';
  const src=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId.endsWith('sc-passionlip-3'))!;
  const candidates=(pid:string)=>s.cards.filter(c=>c.ownerPlayerId===pid&&/^card.card[qba]/.test(c.definitionId)&&typeof lib.rules.cards[c.definitionId]?.cardFace?.basePower==='number');
  const mine=candidates(p.id)[0]!,vics=candidates(vic.id).slice(0,2),far=candidates(remote.id)[0]!;
  for(const v of [src,mine,...vics,far]){v.zone='attack_area';v.visibility={scope:'public'};s.abilityRuntime!.cardState[v.instanceId]={active:true,faceDown:false,reversed:v===src,playedRound:s.round.roundNumber};}
  for(const v of [vics[0]!,far]){(v as unknown as {powerModifiers:unknown[]}).powerModifiers=[{kind:'add',value:12}];}
  const actor=p.id,cmd=(suffix:string)=>({type:'activate_ability' as const,cardInstanceId:src.instanceId,abilityId:'sc-passionlip-3.'+suffix});
  expect(s.abilityRuntime!.revealedServants).not.toContain(actor);
  const low=calculateCardPower(s,mine.instanceId).value,farPower=calculateCardPower(s,far.instanceId).value;
  expect(dispatchAbilityCommand(s,actor,cmd('cap')).rejection).toBeUndefined();expect(calculateCardPower(s,vics[0]!.instanceId).value).toBe(9);expect(calculateCardPower(s,mine.instanceId).value).toBe(low);
  expect(calculateCardPower(s,far.instanceId).value).toBe(farPower);expect(s.abilityRuntime!.revealedServants).not.toContain(actor);
  expect(dispatchAbilityCommand(s,actor,cmd('reversed')).rejection).toBeUndefined();expect(s.abilityRuntime!.revealedServants).toContain(actor);
  let choices=0;
  while(room.state.abilityRuntime!.pendingDecision){room=restoreMatchSession(room.serializeSession(),config);const st=room.state,d=st.abilityRuntime!.pendingDecision!;
    expect(getLegalActions(st,d.controllerId)).toContainEqual({type:"choose_target",decisionId:d.id,candidates:d.candidates,min:1,max:1});expect(getLegalActions(st,st.players.find(p=>p.id!==d.controllerId)!.id)).toEqual([]);
    const selected=d.controllerId===actor?src.instanceId:d.controllerId===vic.id?vics[1]!.instanceId:far.instanceId;
    expect(d.candidates).toContain(selected);expect(d.candidates.every(id=>st.cards.find(c=>c.instanceId===id)?.controllerPlayerId===d.controllerId)).toBe(true);
    const pick=(ids:string[])=>({type:'choose_target' as const,decisionId:d.id,selectedIds:ids});
    expect(dispatchAbilityCommand(st,d.controllerId,pick([])).ok).toBe(false);expect(dispatchAbilityCommand(st,d.controllerId,pick([selected])).rejection).toBeUndefined();expect(++choices).toBeLessThan(4);
  }
  expect(choices).toBe(3);room=restoreMatchSession(room.serializeSession(),config);expect(calculateCardPower(room.state,mine.instanceId).value).toBe(0);
  expect(calculateCardPower(room.state,vics[0]!.instanceId).value).toBe(0);expect(calculateCardPower(room.state,src.instanceId).value).toBe(6);
  expect(calculateCardPower(room.state,vics[1]!.instanceId).value).toBeGreaterThan(0);expect(calculateCardPower(room.state,far.instanceId).value).toBe(farPower);
 }finally{vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();for(const f of readdirSync(tmp))unlinkSync(join(tmp,f));rmdirSync(tmp);}
});
