import {terrainSlots} from '../packages/rules/src/ability/terrain-state';
import {isCardCloseForbidden} from '../packages/rules/src/ability/card-close-forbid';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

it.each([false,true])('Meltryllis retains its trait and only transforms a distinct later placement; simultaneous=%s',simultaneous=>{
 const raw=JSON.parse(readFileSync(new URL('./servant.meltryllis.candidate.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const basic=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards['card.cardb1'];
 pack.cards[basic.id]=basic;
 const s=createSeededGameState({activeSeats:[1,2]});
 s.cards=[];s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.servantCardId='servant.meltryllis';s.players[0]!.locationId=s.players[1]!.locationId='shinto';
 rules.initializeAbilityRuntime(s,pack);
 for(const [id,def] of [['trait','servant.meltryllis.skill.sc-meltryllis-3'],['target',basic.id]]){
   s.cards.push({instanceId:id,definitionId:def,zone:'attack_area',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'public'}});
   s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 const played=(instanceId:string,cardType:string)=>({instanceId,controllerId:'p1',faceDown:false,cardType});
 rules.processAbilityEvent(s,{id:'meltryllis-place',type:'on_card_played',sourceCardId:'target',playerId:'p1',playedCards:[
   played('target','basic_attack'),...(simultaneous?[played('trait','servant_skill')]:[])
 ]});
 const response=rules.getLegalActions(s,'p1').find(a=>a.type==='resolve_response'&&a.cardInstanceId==='trait');
 expect(!!response).toBe(!simultaneous);
 if(!response)return;
 expect(rules.dispatchAbilityCommand(s,'p1',response).rejection).toBeUndefined();
 const choice=s.abilityRuntime!.pendingDecision!;
 expect(choice.candidates).toEqual(['力量','迅捷','魔术']);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:choice.id,selectedIds:['迅捷','魔术']}).rejection).toBeUndefined();
 expect(rules.getEffectiveCardAttributes(s,'target')).toEqual(['迅捷','魔术']);
 expect(s.cards.find(c=>c.instanceId==='trait')?.zone).toBe('skill');
});

it('does not use the bounded existing private hand window for the different Melt effect',()=>{
 const raw=JSON.parse(readFileSync(new URL('./servant.meltryllis.candidate.json',import.meta.url),'utf8'));
 const ev=JSON.parse(readFileSync(new URL('./meltryllis-original-evidence.json',import.meta.url),'utf8'));
 raw.cards[1].abilities=raw.cards[1].abilities.map((a:{id:string})=>a.id.endsWith('reversed-hand-play')?ev.proposedReversedHandPlay:a);
 expect(rules.loadAuthoringJson(raw).report).toContainEqual(expect.objectContaining({abilityId:'sc-meltryllis-2.reversed-hand-play',path:'interaction.gateway'}));
});

it('keeps the printed Noble Phantasm and reveals only on a committed play',()=>{
 const raw0=JSON.parse(readFileSync(new URL("./servant.meltryllis.candidate.json",import.meta.url),"utf8"));
 const s=createSeededGameState({activeSeats:[1,2]});
 s.players[0]!.locationId=s.players[1]!.locationId="shinto";
 rules.initializeAbilityRuntime(s,rules.loadAuthoringJson(raw0));
 s.round.prioritySeat=1;s.players[0]!.servantCardId='servant.meltryllis';
 s.cards=[];s.round.activePhase='action';s.players[0]!.mana=12;
 const pack=s.abilityRuntime!.pack;
 const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 pack.cards['card.cardb1']=library.rules.cards['card.cardb1'];
 const raw=JSON.parse(readFileSync(new URL('./servant.meltryllis.candidate.json',import.meta.url),'utf8'));
 const npId=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-meltryllis-2')).id;
 expect(pack.cards[npId]!.cardFace).toMatchObject({cost:4,basePower:7});
 s.cards.push({instanceId:'np',definitionId:npId,zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
  {instanceId:'hand',definitionId:'card.cardb1',zone:'hand',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 rules.initializeActionTurns(s);
 const command=(a:Parameters<typeof rules.dispatchAbilityCommand>[2])=>expect(rules.dispatchAbilityCommand(s,'p1',a).rejection).toBeUndefined();
 command({type:'skip_normal_move'});
 command({type:'stage_attack_card',cardInstanceId:'np'});
 command({type:'stage_attack_card',cardInstanceId:'hand'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 command({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
});


function phantasm(reversed=true){
 const raw=JSON.parse(readFileSync(new URL('./servant.meltryllis.candidate.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 for(const id of ['card.cardb1','card.cardb4','card.cardq4'])pack.cards[id]=lib.rules.cards[id];
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.cards=[];s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.servantCardId='servant.meltryllis';s.players[0]!.mana=12;
 s.players[0]!.locationId=s.players[1]!.locationId='shinto';s.players[2]!.locationId='miyama_town';
 rules.initializeAbilityRuntime(s,pack);
 const place=(instanceId:string,definitionId:string,zone:'hand'|'attack_area',owner='p1')=>{
   s.cards.push({instanceId,definitionId,zone,ownerPlayerId:owner,controllerPlayerId:owner,visibility:{scope:'owner_only',ownerPlayerId:owner}});
   if(zone==='attack_area')s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 };
 place('np',raw.cards[1].id,'attack_area');
 s.abilityRuntime!.cardState.np!.reversed=reversed;
 for(const i of [1,2,3,4])place('h'+i,'card.cardb4','hand');
 place('foeHand','card.cardb4','hand','p2');
 place('foe5','card.cardb4','attack_area','p2');
 place('foe2','card.cardb1','attack_area','p2');
 place('foeAgility','card.cardq4','attack_area','p2');
 place('remote','card.cardb4','attack_area','p3');
 place('own','card.cardb4','attack_area');
 rules.initializeActionTurns(s);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).rejection).toBeUndefined();
 return s;
}
const handPlay={type:'activate_ability' as const,cardInstanceId:'np',abilityId:'sc-meltryllis-2.reversed-hand-play'};
const capPower={type:'activate_ability' as const,cardInstanceId:'np',abilityId:'sc-meltryllis-2.strength-cap'};
it('privately pays for up to three own hand cards even if basic power exceeds 3; cap cannot follow',()=>{
 const s=phantasm(false);
 expect(rules.getLegalActions(s,'p1')).not.toContainEqual(handPlay);
 s.abilityRuntime!.cardState.np!.reversed=true;
 expect(rules.dispatchAbilityCommand(s,'p1',handPlay).rejection).toBeUndefined();
 const q=s.abilityRuntime!.pendingDecision!;
 expect(q.candidates).toEqual(['h1','h2','h3','h4']);expect(q.max).toBe(3);
 expect(rules.projectAbilityState(s,'p2').pendingDecision).toBeUndefined();
 const choose=(selectedIds:string[])=>rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:q.id,selectedIds});
 expect(choose(['foeHand']).ok).toBe(false);
 expect(choose(['h1','h2','h3','h4']).ok).toBe(false);
 expect(choose(['h1','h2','h3']).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(12-3*Number(s.abilityRuntime!.pack.cards['card.cardb4']!.cardFace.cost));
 expect(s.cards.filter(c=>c.instanceId.startsWith('h')&&c.zone==='attack_area').map(c=>c.instanceId)).toEqual(['h1','h2','h3']);
 expect(rules.getLegalActions(s,'p1')).not.toContainEqual(handPlay);
 s.round.activePhase='battle';
 expect(rules.getLegalActions(s,'p1')).not.toContainEqual(capPower);
});
it('caps only active local opponents’ Strength cards, does not raise lower power, and shares use in the other direction',()=>{
 const s=phantasm();
 s.round.activePhase='battle';
 expect(rules.calculateCardPower(s,'foe5').value).toBe(5);
 expect(rules.dispatchAbilityCommand(s,'p1',capPower).rejection).toBeUndefined();
 for(const [id,value] of [['foe5',3],['foe2',2],['foeAgility',5],['remote',5],['own',5]] as const)
  expect(rules.calculateCardPower(s,id).value).toBe(value);
 expect(rules.getLegalActions(s,'p1')).not.toContainEqual(capPower);
 s.round.activePhase='action';
 expect(rules.getLegalActions(s,'p1')).not.toContainEqual(handPlay);
 s.round.roundNumber++;
 rules.initializeActionTurns(s);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).rejection).toBeUndefined();
 expect(rules.getLegalActions(s,'p1')).toContainEqual(handPlay);
 expect(rules.calculateCardPower(s,'foe5').value).toBe(5);
});

it('keeps the private selection and shared use across signed restore, and does not partially spend on an unaffordable selection',()=>{
 const config={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'meltryllis-batch5',humanPlayerIds:['p1','p2','p3']} as const;
 const m=new MatchSession({...config,humanPlayerIds:[...config.humanPlayerIds]},false);
 m.state=phantasm();
 const basic=m.state.abilityRuntime!.pack.cards['card.cardb4']!;
 const available=Number(basic.cardFace.cost);
 expect(available).toBeGreaterThan(0);
 m.state.players[0]!.mana=available;
 expect(rules.dispatchAbilityCommand(m.state,'p1',handPlay).rejection).toBeUndefined();
 const restored=restoreMatchSession(m.serializeSession(),config);
 const s=restored.state,q=s.abilityRuntime!.pendingDecision!;
 expect(q.candidates).toContain('h1');
 const choose={type:'choose_target' as const,decisionId:q.id,selectedIds:['h1','h2']};
 expect(rules.dispatchAbilityCommand(s,'p1',choose).ok).toBe(false);
 expect(s.players[0]!.mana).toBe(available);
 expect(s.cards.filter(c=>c.instanceId.startsWith('h')&&c.zone==='hand')).toHaveLength(4);
 expect(rules.dispatchAbilityCommand(s,'p1',{...choose,selectedIds:[]}).rejection).toBeUndefined();
 s.round.activePhase='battle';
 expect(rules.getLegalActions(s,'p1')).not.toContainEqual(capPower);
});
it('rejects a cap specification that changes the authorized ceiling',()=>{
 const raw=JSON.parse(readFileSync(new URL('./servant.meltryllis.candidate.json',import.meta.url),'utf8'));
 const cap=raw.cards[1].abilities.find((a:{id:string})=>a.id.endsWith('strength-cap'));
 cap.ruleModifiers[0].value=4;
 expect(rules.loadAuthoringJson(raw).report).toContainEqual(expect.objectContaining({abilityId:cap.id,path:'ruleModifiers'}));
});

const virusId='servant.meltryllis.skill.sc-meltryllis-1';
const absorb={type:'activate_ability' as const,cardInstanceId:'virus',abilityId:'sc-meltryllis-1.absorb'};
function infectionFixture(reversed:boolean){
 const s=phantasm();
 s.round.activePhase='battle';
 const put=(id:string,definitionId:string,p:string,zone:'skill'|'attack_area'|'hand')=>s.cards.push({
   instanceId:id,definitionId,ownerPlayerId:p,controllerPlayerId:p,zone,visibility:{scope:'owner_only',ownerPlayerId:p}});
 put('virus',virusId,'p1','attack_area');
 s.abilityRuntime!.cardState.virus={active:true,faceDown:false,playedRound:s.round.roundNumber,reversed};
 s.players[1]!.mana=12;
 for(const id of ['skillA','skillB']) put(id,virusId,'p2','skill');
 put('outsideZone','card.cardb1','p2','hand');
 put('remoteSkill',virusId,'p3','skill');
 return s;
}
function turnStart(s:ReturnType<typeof infectionFixture>,playerId:string){
 rules.processAbilityEvent(s,{id:'action-turn-start:'+s.round.roundNumber+':'+playerId,type:'on_controller_action_turn_start',playerId});
}
it.each([false,true])('captures only the engaged opponent, records reversal=%s at declaration and restores the same infection',reversed=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'meltryllis-batch5',humanPlayerIds:['p1','p2','p3']} as const;
 const m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 m.state=infectionFixture(reversed);
 expect(rules.getLegalActions(m.state,'p1')).toContainEqual(absorb);
 expect(rules.dispatchAbilityCommand(m.state,'p1',absorb).rejection).toBeUndefined();
 expect(rules.dispatchAbilityCommand(m.state,'p1',absorb).ok).toBe(false);
 expect(m.state.abilityRuntime!.pendingSkillInfections).toEqual([expect.objectContaining({targetPlayerId:'p2',dueRound:2,reversedAtDeclaration:reversed,processed:false})]);
 m.state.abilityRuntime!.cardState.virus!.reversed=!reversed;
 const resumed=restoreMatchSession(m.serializeSession(),cfg); const s=resumed.state;
 rules.advanceAbilityPhase(s,'action',2); s.round.prioritySeat=3;
 turnStart(s,'p3');
 expect(s.abilityRuntime!.pendingSkillInfections?.[0]?.processed).toBe(false);
 // The original battlefield membership was fixed at declaration.
 s.players[0]!.locationId='miyama_town'; s.round.prioritySeat=2;
 rules.initializeActionTurns(s);
 turnStart(s,'p2');
 const [entry]=s.abilityRuntime!.pendingSkillInfections!;
 expect(entry).toMatchObject({targetPlayerId:'p2',dueRound:2,reversedAtDeclaration:reversed,processed:true});
 expect(['skillA','skillB']).toContain(entry!.affectedCardId);
 const generated=s.cards.filter(c=>c.instanceId.startsWith('melt-infected-copy-'));
 expect(generated).toHaveLength(reversed?1:0);
 if(reversed){
   expect(generated[0]).toMatchObject({instanceId:entry!.copiedCardId,definitionId:virusId,
     generatedBy:'virus',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
   expect(rules.projectAbilityState(s,'p1').cards).toContainEqual(expect.objectContaining({instanceId:entry!.copiedCardId,definitionId:virusId}));
   expect(rules.projectAbilityState(s,'p3').cards.some(c=>c.instanceId===entry!.copiedCardId && c.definitionId===virusId)).toBe(false);
   expect(s.cards.find(c=>c.instanceId===entry!.affectedCardId)).toMatchObject({ownerPlayerId:'p2',zone:'skill'});
 }

 const after=restoreMatchSession(resumed.serializeSession(),cfg).state;
 const random=after.abilityRuntime!.randomState;
 turnStart(after,'p2');
 expect(after.abilityRuntime!.randomState).toBe(random);
 expect(after.abilityRuntime!.pendingSkillInfections).toEqual([entry]);
 expect(JSON.stringify(rules.projectAbilityState(after,'p3'))).not.toContain(entry!.affectedCardId!);
 expect(rules.dispatchAbilityCommand(after,'p2',{type:'skip_normal_move'}).rejection).toBeUndefined();
 const tryPlay=(id:string)=>rules.dispatchAbilityCommand(after,'p2',{type:'stage_attack_card',cardInstanceId:id});
 expect(tryPlay(entry!.affectedCardId!).rejection?.code).toBe('play_forbidden');
 const other=entry!.affectedCardId==='skillA'?'skillB':'skillA';
 expect(tryPlay(other).rejection?.code).not.toBe('play_forbidden');
 expect(tryPlay('outsideZone').rejection).toBeUndefined();
 rules.advanceAbilityPhase(after,'round_start',3);
 expect(after.abilityRuntime!.pendingSkillInfections).toEqual([]);
 expect(after.cards.some(c=>c.instanceId.startsWith('melt-infected-copy-'))).toBe(false);
});
it('does not arm from outside combat, a closed source, or without an actual declaration',()=>{
 const s=infectionFixture(false);
 s.round.activePhase='action'; expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(false);
 s.round.activePhase='battle'; s.abilityRuntime!.cardState.virus!.active=false;
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(false);
 rules.advanceAbilityPhase(s,'action',2); s.round.prioritySeat=2; turnStart(s,'p2');
 expect(s.abilityRuntime!.pendingSkillInfections).toBeUndefined();
});

it('the temporary physical copy uses its original generic effect for Melt, not Benkei’s +3 replacement',()=>{
 const s=infectionFixture(true);
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 const key='servant.fixture.skill.action';
 const pack=rules.loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'servant.fixture',name:'Fixture',
   cards:[{id:key,name:'Fixture action',cardType:'servant_skill',printedText:'行动阶段：获得1点魔力。',
     cardFace:{cost:2,basePower:3,attributes:['力量']},
     playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],
     abilities:[{id:'fixture-mana',kind:'phase_action',printedClause:'行动阶段：获得1点魔力。',
       activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
       effects:[{type:'adjust_mana',amount:1}],execution:{mode:'automatic'}}]}]});
 expect(pack.report).toEqual([]);
 s.abilityRuntime!.pack.cards[key]=pack.cards[key]!;
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=key;
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',2);
 s.round.prioritySeat=2;
 turnStart(s,'p2');
 const id=s.abilityRuntime!.pendingSkillInfections![0]!.copiedCardId!;
 expect(id).toMatch(/^melt-infected-copy-/);
 s.round.prioritySeat=1;
 s.players[0]!.mana=8;
 s.cards.find(c=>c.instanceId==='h1')!.definitionId='card.cardb1';
 const basic=Number(s.abilityRuntime!.pack.cards['card.cardb1']!.cardFace.cost);
 rules.initializeActionTurns(s);
 for(const cmd of [{type:'skip_normal_move'} as const, {type:'stage_attack_card',cardInstanceId:id} as const,
   {type:'stage_attack_card',cardInstanceId:'h1'} as const,{type:'confirm_staged_attack'} as const])
   expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(6-basic);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:id,abilityId:'fixture-mana'}).ok).toBe(true);
 expect(s.players[0]!.mana).toBe(7-basic);
 expect(s.players[1]!.mana).toBe(12);
 expect(s.abilityRuntime!.events.some(e=>e.type==='copied_phase_skill_created')).toBe(false);
});

it('the copied Boar reads “Atalanta’s attacks” as Melt’s opening cards, without changing global identity',()=>{
 const s=infectionFixture(true);
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 const archive=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.atalanta.playtest.json',import.meta.url),'utf8'));
 const key='servant.atalanta.skill.sc-atalanta-1';
 const compiled=rules.loadAuthoringJson(archive);
 expect(compiled.report).toEqual([]);
 s.abilityRuntime!.pack.cards[key]=compiled.cards[key]!;
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=key;
 s.players[1]!.servantCardId='servant.atalanta';
 const mode=s as typeof s&{modeState:Record<string,unknown>};
 mode.modeState??={};
 mode.modeState.meltOpeningOrigin={playerId:'p1',cards:{h1:'card.cardb4',own:'card.cardb4'}};
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',2);
 s.round.prioritySeat=2;
 turnStart(s,'p2');
 const id=s.abilityRuntime!.pendingSkillInfections![0]!.copiedCardId!;
 expect(id).toMatch(/^melt-infected-copy-/);
 s.round.prioritySeat=1;
 s.players[0]!.mana=20;
 rules.initializeActionTurns(s);
 for(const cmd of [{type:'skip_normal_move'} as const,{type:'stage_attack_card',cardInstanceId:id} as const,
     {type:'stage_attack_card',cardInstanceId:'h2'} as const,{type:'confirm_staged_attack'} as const])
   expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 expect(s.players[0]!.servantCardId).toBe('servant.meltryllis');
 expect(s.players[1]!.servantCardId).toBe('servant.atalanta');
 expect(s.cards.find(c=>c.instanceId==='skillA')).toMatchObject({definitionId:key,zone:'skill',ownerPlayerId:'p2'});
 const printed=Number(s.abilityRuntime!.pack.cards['card.cardb4']!.cardFace.basePower);
 const ordinary=Number(s.abilityRuntime!.pack.cards['card.cardb4']!.cardFace.cost);
 expect(rules.calculateCardPower(s,'own').value).toBe(printed+4);
 expect(rules.calculateCardPower(s,'h2').value).toBe(printed);
 expect(rules.cardManaCost(s,'h1')).toBe(ordinary+printed);
 expect(rules.cardManaCost(s,'h3')).toBe(ordinary);
 // Identical definition without the authenticated copy binding may not redirect the name.
 delete s.abilityRuntime!.pendingSkillInfections;
 expect(rules.calculateCardPower(s,'own').value).toBe(printed);
 expect(rules.cardManaCost(s,'h1')).toBe(ordinary);
});


it.each([
 ['../data/authoring/servants/servant.morgan.playtest.json','servant.morgan.skill.sc-morgan-3'],
 ['./servant.amakusa.candidate.json','servant.amakusa.skill.sc-amakusa-3'],
])('infects a noncopyable Ruler skill without creating a copy (%s)',(path,key)=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'meltryllis-batch5',humanPlayerIds:['p1','p2','p3']} as const;
 const m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 const s=m.state=infectionFixture(true);
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 const pack=rules.loadAuthoringJson(JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8')));
 expect(pack.report).toEqual([]);
 const printed=pack.cards[key]!;
 expect(printed.abilities.find(rules.isRulerSealBindingSemantic)?.printedClause).toContain('此牌及其效果不可被复制或盗用');
 s.abilityRuntime!.pack.cards[key]=printed;
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=key;
 s.players[1]!.servantCardId=key.split('.skill.')[0]!;
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',2);
 s.round.prioritySeat=2;
 rules.initializeActionTurns(s);
 turnStart(s,'p2');
 const r=s.abilityRuntime!;
 const [row]=r.pendingSkillInfections!;
 expect(row).toMatchObject({affectedCardId:'skillA',reversedAtDeclaration:true,processed:true});
 expect(row!.copiedCardId).toBeUndefined();
 expect(s.cards.find(c=>c.instanceId==='skillA')).toMatchObject({definitionId:key,zone:'skill',ownerPlayerId:'p2'});
 expect(r.events.filter(event=>event.type==='melt_infected_copy_created')).toHaveLength(0);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 expect(restored.state.abilityRuntime!.pendingSkillInfections).toEqual([row]);
 turnStart(restored.state,'p2');
 expect(rules.dispatchAbilityCommand(restored.state,'p2',{type:'skip_normal_move'}).rejection).toBeUndefined();
 expect(rules.dispatchAbilityCommand(restored.state,'p2',{type:'stage_attack_card',cardInstanceId:'skillA'}).rejection?.code).toBe('play_forbidden');
 expect(restored.state.cards.some(c=>c.instanceId.startsWith('melt-infected-copy-'))).toBe(false);

 // A checkpoint with an otherwise matching clone and receipt still cannot restore a noncopyable card.
 const id='melt-infected-copy-999';
 row!.copiedCardId=id;
 s.cards.push({instanceId:id,definitionId:key,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',
   visibility:{scope:'owner_only',ownerPlayerId:'p1'},generatedBy:'virus'});
 r.events.push({type:'melt_infected_copy_created',playerId:'p1',sourceCardId:'virus',
   abilityId:absorb.abilityId,cardInstanceId:id,toZone:'skill',visibility:'p1',
   details:{originalId:'skillA',originalDefinitionId:key,round:'2'}});
 expect(rules.isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(false);
});


it.each([[true,2],[false,0]] as const)('only a live Melt copy can settle Gawain’s Bloom in a real battle (%s)',(live,reward)=>{
 const s=infectionFixture(true);
 const pack=rules.loadAuthoringJson(JSON.parse(readFileSync(new URL('./servant.gawain.partial.json',import.meta.url),'utf8')));
 expect(pack.report).toEqual([]);
 const key='servant.gawain.skill.sc-gawain-3', abilityId='sc-gawain-3.noble-bloom';
 s.abilityRuntime!.pack.cards[key]=pack.cards[key]!;
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB'&&c.zone!=='attack_area'||c.instanceId==='virus');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=key;
 s.players[1]!.servantCardId='servant.gawain';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',2);
 s.round.prioritySeat=2;
 turnStart(s,'p2');
 const id=s.abilityRuntime!.pendingSkillInfections![0]!.copiedCardId!;
 expect(id).toMatch(/^melt-infected-copy-/);
 const np='servant.meltryllis.skill.sc-meltryllis-2';
 const copy=s.cards.find(c=>c.instanceId===id)!;
 if (!live) delete s.abilityRuntime!.pendingSkillInfections;
 s.cards=s.cards.filter(c=>!['attack_area','hand'].includes(c.zone));
 s.cards.push({instanceId:'paid-np',definitionId:np,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
   {instanceId:'basic',definitionId:'card.cardb1',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 s.round.prioritySeat=1;
 rules.initializeActionTurns(s);
 for(const cmd of [{type:'skip_normal_move'} as const,{type:'stage_attack_card',cardInstanceId:'paid-np'} as const,
    {type:'stage_attack_card',cardInstanceId:'basic'} as const,{type:'confirm_staged_attack'} as const])
   expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 expect(s.abilityRuntime!.cardState['paid-np']!.paidManaOnPlay).toBe(4);
 s.round.activePhase='battle';
 const battle=rules.stepGameLoop(s).nextState;
 const win=battle.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.cardInstanceId===copy.instanceId && c.abilityId===abilityId));
 if(!reward){
   expect(win).toBeUndefined();
   return;
 }
 const before=battle.players[0]!.vp, foe=battle.players[1]!.vp;
 expect(win).toBeDefined();
 expect(rules.dispatchAbilityCommand(battle,'p1',{type:'resolve_response',windowId:win!.id,cardInstanceId:id,abilityId}).rejection).toBeUndefined();
 expect(battle.players[0]!.vp).toBe(before+reward);
 expect(battle.players[1]!.vp).toBe(foe);
});


it.each(['double','lock','unbound'] as const)('Melt can use the same Enuma rules only from an active recorded copy (%s)',mode=>{
 const s=infectionFixture(true), key='servant.enkidu.skill.sc-enkidu-2';
 const enuma=rules.loadAuthoringJson(JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.enkidu.playtest.json',import.meta.url),'utf8')));
 expect(enuma.report).toEqual([]);
 s.abilityRuntime!.pack.cards[key]=enuma.cards[key]!;
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=key;
 s.players[1]!.servantCardId='servant.enkidu';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',2);
 s.round.prioritySeat=2;
 turnStart(s,'p2');
 const id=s.abilityRuntime!.pendingSkillInfections![0]!.copiedCardId!;
 expect(id).toMatch(/^melt-infected-copy-/);
 if(mode==='unbound') delete s.abilityRuntime!.pendingSkillInfections;
 s.cards=s.cards.filter(c=>c.instanceId!=='h1');
 s.cards.push({instanceId:'pair',definitionId:'card.cardb1',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 s.round.prioritySeat=1;
 s.players[0]!.mana=25;
 rules.initializeActionTurns(s);
 for(const cmd of [{type:'skip_normal_move'} as const,{type:'stage_attack_card',cardInstanceId:id} as const,
    {type:'stage_attack_card',cardInstanceId:'pair'} as const,{type:'confirm_staged_attack'} as const])
    expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 const action={type:'activate_ability' as const,cardInstanceId:id,abilityId:'sc-enkidu-2.enuma-choice'};
 if (mode==='unbound'){
   expect(rules.getLegalActions(s,'p1')).not.toContainEqual(action);
   expect(rules.dispatchAbilityCommand(s,'p1',action).ok).toBe(false);
   return;
 }
 expect(rules.getLegalActions(s,'p1')).toContainEqual(action);
 const before=rules.calculateCardPower(s,'pair').value;
 expect(rules.dispatchAbilityCommand(s,'p1',action).rejection).toBeUndefined();
 const choose=(value:string)=>rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:[value]});
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['double','lock']);
 expect(choose(mode).rejection).toBeUndefined();
 if (mode==='double'){
   expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['pair']);
   expect(choose('pair').rejection).toBeUndefined();
   expect(rules.calculateCardPower(s,'pair').value).toBe(before*2);
 }else{
   expect(rules.calculateCardPower(s,'pair').value).toBe(before);
   expect(s.abilityRuntime!.ongoingEffects).toContainEqual(expect.objectContaining({sourceCardId:id,controllerId:'p1',
     ruleModifiers:[expect.objectContaining({definition:expect.objectContaining({rule:'enkidu_enuma_lock_battlefield',scope:expect.objectContaining({locationId:'shinto'})})})]}));
   for(const [pid,seat] of [['p2',2],['p3',3]] as const){
     const instanceId=pid+'-other-np';
     s.cards.push({instanceId,definitionId:'servant.meltryllis.skill.sc-meltryllis-2',ownerPlayerId:pid,
       controllerPlayerId:pid,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:pid}});
     s.round.prioritySeat=seat;
     s.players[seat-1]!.mana=12;
     expect(rules.dispatchAbilityCommand(s,pid,{type:'skip_normal_move'}).rejection).toBeUndefined();
     const reply=rules.dispatchAbilityCommand(s,pid,{type:'stage_attack_card',cardInstanceId:instanceId});
     if(pid==='p2')expect(reply.rejection?.code).toBe('play_forbidden');
     else expect(reply.rejection).toBeUndefined();
   }
   s.round.prioritySeat=1;
 }
 expect(s.players[0]!.servantCardId).toBe('servant.meltryllis');
 expect(s.cards.find(c=>c.instanceId==='skillA')).toMatchObject({zone:'skill',ownerPlayerId:'p2'});
 expect(rules.dispatchAbilityCommand(s,'p1',action).ok).toBe(false);
 rules.advanceAbilityPhase(s,'action',3);
 expect(s.cards.some(c=>c.instanceId===id)).toBe(false);
 expect(s.abilityRuntime!.ongoingEffects.some(e=>e.sourceCardId===id)).toBe(false);
});


function infectEnkiduSkill(id:string){
 const s=infectionFixture(true);
 const archive=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.enkidu.playtest.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(archive);
 expect(pack.report).toEqual([]);
 s.abilityRuntime!.pack.cards[id]=pack.cards[id]!;
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=id;
 s.players[1]!.servantCardId='servant.enkidu';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).rejection).toBeUndefined();
 return s;
}
function takeInfectedSkillCopy(s:ReturnType<typeof infectEnkiduSkill>){
 rules.advanceAbilityPhase(s,'action',2);
 s.round.prioritySeat=2;
 turnStart(s,'p2');
 const copy=s.abilityRuntime!.pendingSkillInfections![0]!.copiedCardId!;
 expect(copy).toMatch(/^melt-infected-copy-/);
 return copy;
}

it('does not inherit existing stacked basic cards or their face when Melt copies Armament',()=>{
 const key='servant.enkidu.skill.sc-enkidu-1', s=infectEnkiduSkill(key);
 const top='card.cardb4';
 s.cards.push({instanceId:'their-stack',definitionId:top,ownerPlayerId:'p2',controllerPlayerId:'p2',
    zone:'enkidu-stack:skillA',visibility:{scope:'owner_only',ownerPlayerId:'p2'}});
 const copy=takeInfectedSkillCopy(s);
 const originalCost=Number(s.abilityRuntime!.pack.cards[top]!.cardFace.cost);
 expect(rules.cardManaCost(s,'skillA')).toBe(originalCost);
 expect(rules.cardManaCost(s,copy)).toBe(1);
 expect(rules.calculateCardPower(s,copy).value).toBe(2);
 expect(s.cards.filter(c=>c.zone==='enkidu-stack:'+copy)).toEqual([]);
 expect(rules.projectAbilityState(s,'p1').cards.some(c=>c.instanceId==='their-stack')).toBe(false);
 rules.advanceAbilityPhase(s,'action',3);
 expect(s.cards.find(c=>c.instanceId==='their-stack')).toMatchObject({ownerPlayerId:'p2',zone:'enkidu-stack:skillA'});
 expect(s.cards.some(c=>c.instanceId===copy)).toBe(false);
});

it('can pay for and use the copied Battle Continuation, without moving Enkidu or changing the legal destinations',()=>{
 const key='servant.enkidu.skill.sc-enkidu-3', s=infectEnkiduSkill(key), copy=takeInfectedSkillCopy(s);
 s.round.prioritySeat=1;
 s.players[0]!.mana=20;
 s.cards=s.cards.filter(c=>c.instanceId!=='h1');
 s.cards.push({instanceId:'pair',definitionId:'card.cardb1',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 rules.initializeActionTurns(s);
 for(const cmd of [{type:'skip_normal_move'} as const,{type:'stage_attack_card',cardInstanceId:copy} as const,
    {type:'stage_attack_card',cardInstanceId:'pair'} as const,{type:'confirm_staged_attack'} as const,
    {type:'activate_ability',cardInstanceId:copy,abilityId:'sc-enkidu-3.battle-continuation'} as const])
   expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 const decision=s.abilityRuntime!.pendingDecision!;
 expect(decision.candidates).toContain('miyama_town');
 expect(decision.candidates).not.toContain('magic_workshop');
 expect(rules.projectAbilityState(s,'p2').pendingDecision?.candidates??[]).toEqual([]);
 const choose=(player:string,dest:string)=>rules.dispatchAbilityCommand(s,player,{type:'choose_target',decisionId:decision.id,selectedIds:[dest]});
 expect(choose('p1','magic_workshop').ok).toBe(false);
 expect(choose('p2','miyama_town').ok).toBe(false);
 expect(choose('p1','miyama_town').rejection).toBeUndefined();
 expect(s.players[0]!.locationId).toBe('miyama_town');
 expect(s.players[1]!.locationId).toBe('shinto');
 expect(s.abilityRuntime!.cardState[copy]!.paidManaOnPlay).toBe(Number(s.abilityRuntime!.pack.cards[key]!.cardFace.cost));
});


it.each([false,true])('can stack and use own basics on copied Armament; expiration is not the discard ability (%s)',consume=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'melt-armament',humanPlayerIds:['p1','p2','p3']} as const;
 const m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 const key='servant.enkidu.skill.sc-enkidu-1', s=m.state=infectEnkiduSkill(key);
 const copy=takeInfectedSkillCopy(s);
 const stack={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-enkidu-1.stack'};
 const discard={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-enkidu-1.discard-top'};
 s.round.prioritySeat=1;
 s.players[0]!.mana=20;
 s.cards=s.cards.filter(c=>!['h1','h2','h3'].includes(c.instanceId));
 const place=(instanceId:string,definitionId:string,ownerPlayerId:string)=>s.cards.push({
   instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone:'hand',
   visibility:{scope:'owner_only',ownerPlayerId},
 });
 place('pair','card.cardb1','p1');
 place('to-stack','card.cardq4','p1');
 place('foreign-basic','card.cardq4','p2');
 rules.initializeActionTurns(s);
 for(const cmd of [{type:'skip_normal_move'} as const,{type:'stage_attack_card',cardInstanceId:copy} as const,
    {type:'stage_attack_card',cardInstanceId:'pair'} as const,{type:'confirm_staged_attack'} as const,stack])
   expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 const pick=s.abilityRuntime!.pendingDecision!;
 expect(pick.candidates).toContain('to-stack');
 expect(pick.candidates).not.toContain('foreign-basic');
 const choose={type:'choose_target' as const,decisionId:pick.id,selectedIds:['to-stack']};
 expect(rules.dispatchAbilityCommand(s,'p2',choose).ok).toBe(false);
 expect(rules.dispatchAbilityCommand(s,'p1',choose).rejection).toBeUndefined();
 const next=restoreMatchSession(m.serializeSession(),cfg).state;
 expect(next.cards.find(c=>c.instanceId==='to-stack')).toMatchObject({zone:'enkidu-stack:'+copy,ownerPlayerId:'p1'});
 expect(rules.cardManaCost(next,copy)).toBe(Number(next.abilityRuntime!.pack.cards['card.cardq4']!.cardFace.cost));
 expect(rules.calculateCardPower(next,copy).value).toBe(Number(next.abilityRuntime!.pack.cards['card.cardq4']!.cardFace.basePower));
 expect(rules.getEffectiveCardAttributes(next,copy)).toEqual(['迅捷']);
 expect(rules.getEffectiveCardAttributes(next,'pair')).toEqual(['力量']);
 expect(rules.projectAbilityState(next,'p2').cards.some(c=>c.instanceId==='to-stack')).toBe(false);
 if(consume){
   expect(rules.dispatchAbilityCommand(next,'p1',discard).rejection).toBeUndefined();
   const p=next.abilityRuntime!.pendingDecision!;
   expect(p.candidates).toEqual(['to-stack']);
   expect(rules.dispatchAbilityCommand(next,'p1',{type:'choose_target',decisionId:p.id,selectedIds:['to-stack']}).rejection).toBeUndefined();
   expect(rules.getEffectiveCardAttributes(next,'pair')).toEqual(['力量','迅捷']);
 }
 rules.advanceAbilityPhase(next,'action',3);
 expect(next.cards.some(c=>c.instanceId===copy)).toBe(false);
 expect(next.cards.filter(c=>c.instanceId==='to-stack')).toEqual([expect.objectContaining({
   zone:'discard',ownerPlayerId:'p1',controllerPlayerId:'p1',
 })]);
 expect(next.cards.find(c=>c.instanceId==='foreign-basic')?.zone).toBe('hand');
 expect(rules.getEffectiveCardAttributes(next,'pair')).toEqual(['力量']);
 expect(next.abilityRuntime!.ongoingEffects.some(e=>e.abilityId===discard.abilityId)).toBe(false);
});

it.each([false,true])('uses the real Wind King copy controller’s reveal state for the paid cost; Melt revealed=%s',revealed=>{
 const s=infectionFixture(true), key='servant.saber.skill.sc-saber-2';
 const archive=JSON.parse(readFileSync(new URL('../batch3-evidence/saber-source-bound.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson({...archive,cards:archive.cards.filter((c:{id:string})=>c.id===key)});
 expect(pack.report).toEqual([]);
 s.abilityRuntime!.pack.cards[key]=pack.cards[key]!;
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB' && c.instanceId!=='h1');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=key;
 s.players[1]!.servantCardId='servant.saber';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 s.abilityRuntime!.revealedServants=s.abilityRuntime!.revealedServants.filter(id=>id!=='p1'&&id!=='p2');
 s.abilityRuntime!.revealedServants.push(revealed?'p1':'p2');
 for(const [instanceId,definitionId,ownerPlayerId,zone] of [
  ['wind-pair','card.cardb1','p1','hand'],
  ['wind-lookalike',key,'p1','skill'],
  ['wind-force','card.cardb4','p2','attack_area'],
  ['wind-remote','card.cardb4','p3','attack_area'],
 ] as const){
  s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
   visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
  if(zone==='attack_area')s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:2};
 }
 const quoted=revealed?4:2, pairCost=rules.cardManaCost(s,'wind-pair');
 expect(rules.cardManaCost(s,'wind-lookalike')).toBe(4);
 expect(rules.cardManaCost(s,copy)).toBe(quoted);
 s.round.prioritySeat=1;
 s.players[0]!.mana=12;
 rules.initializeActionTurns(s);
 for(const cmd of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:copy},
    {type:'stage_attack_card',cardInstanceId:'wind-pair'},{type:'confirm_staged_attack'}] as const)
  expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(12-quoted-pairCost);
 rules.advanceAbilityPhase(s,'battle',2);
 s.round.prioritySeat=1;
 const local=rules.calculateCardPower(s,'wind-force').value;
 const remote=rules.calculateCardPower(s,'wind-remote').value;
 expect(local).toBeGreaterThan(0);
 expect(remote).toBeGreaterThan(0);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:copy,abilityId:'sc-saber-2.invisible-air'}).rejection).toBeUndefined();
 expect(rules.calculateCardPower(s,'wind-force').value).toBe(0);
 expect(rules.calculateCardPower(s,'wind-remote').value).toBe(remote);
 rules.advanceAbilityPhase(s,'action',3);
 expect(s.cards.some(c=>c.instanceId===copy)).toBe(false);
 expect(s.abilityRuntime!.ongoingEffects.some(e=>e.sourceCardId===copy)).toBe(false);
});

it.each([false,true])('a copied Robin Bow pays before revelation and its existing poison survives just one more round (revealed=%s)',revealed=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-robin-copy',humanPlayerIds:['p1','p2','p3']} as const;
 const session=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=session.state=infectionFixture(true);
 const key='servant.robin.skill.sc-robin-3', bow='sc-robin-3.poison';
 const raw=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.robin.playtest.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson({...raw,cards:raw.cards.filter((c:{id:string})=>c.id===key)});
 expect(pack.report).toEqual([]);
 s.abilityRuntime!.pack.cards[key]=pack.cards[key]!;
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB' && c.instanceId!=='h1');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=key;
 s.players[1]!.servantCardId='servant.robin';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 s.abilityRuntime!.revealedServants=s.abilityRuntime!.revealedServants.filter(id=>id!=='p1'&&id!=='p2');
 s.abilityRuntime!.revealedServants.push(revealed?'p1':'p2');
 const play=(playerId:string,seat:number,cardInstanceId:string)=>{
  s.round.prioritySeat=seat;s.players[seat-1]!.mana=12;
  const pair='poison-pair-'+playerId;
  s.cards.push({instanceId:pair,definitionId:'card.cardb1',ownerPlayerId:playerId,controllerPlayerId:playerId,zone:'hand',
   visibility:{scope:'owner_only',ownerPlayerId:playerId}});
  const charge=rules.cardManaCost(s,pair);
  rules.initializeActionTurns(s);
  for(const cmd of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId},
      {type:'stage_attack_card',cardInstanceId:pair},{type:'confirm_staged_attack'}] as const)
   expect(rules.dispatchAbilityCommand(s,playerId,cmd).rejection).toBeUndefined();
  return 12-s.players[seat-1]!.mana-charge;
 };
 const activate=(playerId:string,seat:number,cardInstanceId:string)=>{
  rules.advanceAbilityPhase(s,'battle',s.round.roundNumber);
  s.round.prioritySeat=seat;
  expect(rules.dispatchAbilityCommand(s,playerId,{type:'activate_ability',cardInstanceId,abilityId:bow}).rejection).toBeUndefined();
 };
 const poison=()=>((s as typeof s & {activeStatuses?:{id:string;targetPlayerId:string;expiresAtRound:number;sourceCardId:string}[]}).activeStatuses??[])
   .filter(x=>x.id==='poisoned');
 expect(rules.cardManaCost(s,copy)).toBe(revealed?6:0);
 expect(play('p1',1,copy)).toBe(revealed?6:0);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 if(revealed)s.players[2]!.locationId='shinto';
 const firstTargets=revealed?['p2','p3']:['p2'];
 activate('p1',1,copy);
 expect(poison().map(x=>[x.targetPlayerId,x.expiresAtRound,x.sourceCardId])).toEqual(firstTargets.map(id=>[id,4,copy]));
 expect(s.abilityRuntime!.effectDefeats?.filter(x=>x.abilityId===bow)??[]).toEqual([]);
 rules.advanceAbilityPhase(s,'action',3);
 expect(s.cards.some(c=>c.instanceId===copy)).toBe(false);
 s=restoreMatchSession(session.serializeSession(),cfg).state;
 expect(poison().map(x=>[x.targetPlayerId,x.expiresAtRound])).toEqual(firstTargets.map(id=>[id,4]));
 const broken=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 broken.state=structuredClone(s);
 broken.state.abilityRuntime!.events=broken.state.abilityRuntime!.events.filter(e=>e.type!=='melt_infected_copy_created');
 expect(()=>restoreMatchSession(broken.serializeSession(),cfg)).toThrow();
 if(revealed){
  play('p2',2,'skillA');
  activate('p2',2,'skillA');
  const defeats=s.abilityRuntime!.effectDefeats?.filter(x=>x.sourceCardId==='skillA').flatMap(x=>x.targetPlayerIds);
  expect(defeats).toEqual(['p3']);
 }
 rules.advanceAbilityPhase(s,'action',4);
 expect(poison().some(row=>row.sourceCardId===copy)).toBe(false);
 if(!revealed)expect(poison()).toEqual([]);
});

it.each(['win','loss','round10','no-declare'] as const)('only an armed copied Excalibur can turn the real round 11 battle into a Melt match win (%s)',mode=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-saber',humanPlayerIds:['p1','p2','p3']} as const;
 const m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 const s=m.state=infectionFixture(true), round=mode==='round10'?10:11, key='servant.saber.skill.sc-saber-np';
 const archive=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.saber.playtest.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson({...archive,cards:archive.cards.filter((c:{id:string})=>c.id===key)});
 expect(pack.report).toEqual([]);
 s.abilityRuntime!.pack.cards[key]=pack.cards[key]!;
 s.cards=s.cards.filter(c=>['virus','skillA'].includes(c.instanceId));
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=key;
 s.players[1]!.servantCardId='servant.saber';
 delete s.players[2]!.locationId;
 s.round.roundNumber=round-1;s.abilityRuntime!.cardState.virus!.playedRound=round-1;
 s.players[0]!.vp=4;s.players[1]!.vp=22;
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',round);s.round.prioritySeat=2;turnStart(s,'p2');
 const copy=s.abilityRuntime!.pendingSkillInfections![0]!.copiedCardId!;
 expect(copy).toMatch(/^melt-infected-copy-/);
 s.cards.push({instanceId:'exc-pair',definitionId:'card.cardb1',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',
   visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 for(let i=0;i<(mode==='loss'?6:1);i++){
  const instanceId='exc-opp-'+i;
  s.cards.push({instanceId,definitionId:'card.cardb4',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:round};
 }
 s.round.prioritySeat=1;s.players[0]!.mana=12;rules.initializeActionTurns(s);
 const send=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const d=m.dispatchPlayerAction('p1',cmd);expect(d.ok,JSON.stringify(d.rejection)).toBe(true);
 };
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:copy});
 send({type:'stage_attack_card',cardInstanceId:'exc-pair'});send({type:'confirm_staged_attack'});
 rules.advanceAbilityPhase(s,'battle',round);s.round.prioritySeat=1;
 if(mode!=='no-declare')send({type:'activate_ability',cardInstanceId:copy,abilityId:'sc-saber-np.excalibur'});
 (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 expect(m.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([mode==='loss'?'p2':'p1']);
 const view=m.projectToClientState('p1');
 if(mode==='win'){
  expect(view.outcome).toMatchObject({kind:'winner',round:11,winnerPlayerId:'p1',reason:'saber_excalibur'});
  expect(view.finalRanking[0]).toMatchObject({playerId:'p1',rank:1});
  const resumed=restoreMatchSession(m.serializeSession(),cfg);
  expect(resumed.projectToClientState('p2').outcome).toEqual(view.outcome);
 }else expect(view.outcome?.reason).not.toBe('saber_excalibur');
});

it('a copied Altera Sword discounts only Melt’s original skills and actually charges the reduced amount',()=>{
 const s=infectionFixture(true);
 const sword='servant.altera.skill.sc-altera-1', np='servant.meltryllis.skill.sc-meltryllis-2';
 const raw=JSON.parse(readFileSync(new URL('./servant.altera.candidate.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson({...raw,cards:raw.cards.filter((c:{id:string})=>c.id===sword)});
 expect(pack.report).toEqual([]);
 s.abilityRuntime!.pack.cards[sword]=pack.cards[sword]!;
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=sword;
 s.cards.find(c=>c.instanceId==='np')!.zone='skill';
 delete s.abilityRuntime!.cardState.np;
 s.players[1]!.servantCardId='servant.altera';
 const mode=s as typeof s & {modeState:Record<string,unknown>};
 mode.modeState??={};mode.modeState.meltOpeningOrigin={playerId:'p1',cards:{np,virus:virusId,h1:'card.cardb4'}};
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 for(const [instanceId,definitionId,ownerPlayerId] of [['unbound',np,'p1'],['other',np,'p2']])
  s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId}});
 const eventCardId='event.waxing_moon_ritual.akasaka';
 s.eventPlacements=[
  {eventCardId,locationId:'shinto',visibility:{scope:'public'},victoryPoints:3},
  {eventCardId,locationId:'shinto',visibility:{scope:'public'},victoryPoints:2},
  {eventCardId,locationId:'shinto',visibility:{scope:'hidden_until_trigger'},victoryPoints:20},
  {eventCardId,locationId:'miyama_town',visibility:{scope:'public'},victoryPoints:9},
 ];
 s.round.prioritySeat=1;s.players[0]!.mana=12;rules.initializeActionTurns(s);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).rejection).toBeUndefined();
 const cmd={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-altera-1.current-event-discount'};
 expect(rules.cardManaCost(s,'np')).toBe(4);
 expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 expect(rules.cardManaCost(s,'np')).toBe(1);
 expect(rules.cardManaCost(s,'unbound')).toBe(4);
 expect(rules.cardManaCost(s,'other')).toBe(4);
 expect(rules.cardManaCost(s,copy)).toBe(10);
 expect(rules.dispatchAbilityCommand(s,'p1',cmd).ok).toBe(false);
 const basic=Number(s.abilityRuntime!.pack.cards['card.cardb4']!.cardFace.cost);
 expect(rules.cardManaCost(s,'h1')).toBe(basic);
 for(const action of [{type:'stage_attack_card',cardInstanceId:'np'},
   {type:'stage_attack_card',cardInstanceId:'h1'},{type:'confirm_staged_attack'}] as const)
  expect(rules.dispatchAbilityCommand(s,'p1',action).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(12-1-basic);
 rules.advanceAbilityPhase(s,'action',3);
 expect(s.cards.some(c=>c.instanceId===copy)).toBe(false);
 expect(s.abilityRuntime!.ongoingEffects.some(x=>x.sourceCardId===copy)).toBe(false);
});

it('the real Altera Sword copy protects Melt against close and per-card power reduction but cannot touch Altera’s Tear',()=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-altera-ward',humanPlayerIds:['p1','p2','p3']} as const;
 let m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=m.state=infectionFixture(true);
 const sword='servant.altera.skill.sc-altera-1', tear='servant.altera.skill.sc-altera-2';
 const raw=JSON.parse(readFileSync(new URL('./servant.altera.candidate.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 Object.assign(s.abilityRuntime!.pack.cards,pack.cards);
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=sword;
 s.players[1]!.servantCardId='servant.altera';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 s.cards.push({instanceId:'original-tear',definitionId:tear,ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'skill',
   visibility:{scope:'owner_only',ownerPlayerId:'p2'}});
 const def='servant.fixture.skill.melt-ward-debuff';
 const debuff=rules.loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'servant.fixture',name:'Test',cards:[{
   id:def,name:'Test',cardType:'servant_skill',cardFace:{cost:1,basePower:1,attributes:['特殊']},
   playTiming:{phase:'action',window:'controller_play_card_window'},
   abilities:[{id:'debuff',kind:'phase_action',activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
    lifecycle:{duration:'this_round'},ruleModifiers:[{rule:'attack.currentPower',operation:'add',value:-2,scope:{subject:'all_players',object:'attack_card'}}],
    execution:{mode:'automatic'}}]
 }]});
 expect(debuff.report).toEqual([]);
 s.abilityRuntime!.pack.cards[def]=debuff.cards[def]!;
 s.cards.push({instanceId:'debuff',definitionId:def,ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'field',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState.debuff={active:true,faceDown:false,playedRound:2};
 s.round.prioritySeat=1;s.players[0]!.mana=25;rules.initializeActionTurns(s);
 for(const command of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:copy},
    {type:'stage_attack_card',cardInstanceId:'h1'},{type:'confirm_staged_attack'}] as const)
   expect(rules.dispatchAbilityCommand(s,'p1',command).rejection).toBeUndefined();
 expect(isCardCloseForbidden(s,'h1','p2')).toBe(false);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:copy,abilityId:'sc-altera-1.attack-protection'}).rejection).toBeUndefined();
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 expect(isCardCloseForbidden(s,'h1','p2')).toBe(true);
 expect(isCardCloseForbidden(s,'h1','p1')).toBe(true);
 const missingBinding=structuredClone(s);
 delete missingBinding.abilityRuntime!.pendingSkillInfections;
 expect(isCardCloseForbidden(missingBinding,'h1','p2')).toBe(false);
 rules.advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 const place={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-altera-1.place-tear'};
 expect(rules.getLegalActions(s,'p1')).not.toContainEqual(place);
 expect(rules.dispatchAbilityCommand(s,'p1',place).ok).toBe(false);
 expect(s.cards.filter(c=>c.definitionId===tear)).toMatchObject([{instanceId:'original-tear',zone:'skill',ownerPlayerId:'p2'}]);
 s.round.prioritySeat=2;
 const before=rules.calculateCardPower(s,'h1').value;
 const baseline=structuredClone(s);
 baseline.abilityRuntime!.ongoingEffects=[];
 for(const state of [s,baseline])
   expect(rules.dispatchAbilityCommand(state,'p2',{type:'activate_ability',cardInstanceId:'debuff',abilityId:'debuff'}).rejection).toBeUndefined();
 expect(rules.calculateCardPower(s,'h1').value).toBe(before);
 expect(rules.calculateCardPower(baseline,'h1').value).toBe(before-2);
 rules.advanceAbilityPhase(s,'action',3);
 expect(s.abilityRuntime!.ongoingEffects.some(e=>e.sourceCardId===copy)).toBe(false);
});

it.each([true,false])('copied Triple Blade needs two distinct face-up Agility cards and a real infection binding (%s)',bound=>{
 const s=infectionFixture(true), key='servant.sasaki.skill.sc-sasaki-3';
 const raw=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.sasaki.playtest.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson({...raw,cards:raw.cards.filter((c:{id:string})=>c.id===key)});
 expect(pack.report).toEqual([]);
 s.abilityRuntime!.pack.cards[key]=pack.cards[key]!;
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=key;
 s.players[1]!.servantCardId='servant.sasaki';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 if(!bound)delete s.abilityRuntime!.pendingSkillInfections;
 for(const instanceId of ['agility1','agility2'])
  s.cards.push({instanceId,definitionId:'card.cardq4',zone:'hand',ownerPlayerId:'p1',controllerPlayerId:'p1',
   visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 s.round.prioritySeat=1;s.players[0]!.mana=25;rules.initializeActionTurns(s);
 s.abilityRuntime!.revealedServants=s.abilityRuntime!.revealedServants.filter(id=>id!=='p1');
 const dispatch=(cmd:Parameters<typeof rules.dispatchAbilityCommand>[2])=>rules.dispatchAbilityCommand(s,'p1',cmd);
 const stage=(cardInstanceId:string,faceDown=false)=>dispatch({type:'stage_attack_card',cardInstanceId,...(faceDown?{faceDown}:{})});
 expect(dispatch({type:'skip_normal_move'}).ok).toBe(true);
 expect(stage(copy).ok).toBe(false);
 expect(stage('agility1').ok).toBe(true);
 expect(stage(copy).ok).toBe(false);
 expect(stage('agility2').ok).toBe(true);
 expect(stage(copy,true).ok).toBe(false);
 const total=rules.cardManaCost(s,'agility1')+rules.cardManaCost(s,'agility2')+rules.cardManaCost(s,copy);
 expect(stage(copy).ok).toBe(bound);
 if(!bound)return;
 expect(dispatch({type:'confirm_staged_attack'}).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(25-total);
 expect(s.cards.find(c=>c.instanceId===copy)?.zone).toBe('attack_area');
 expect(rules.calculateCardPower(s,copy).value).toBe(3);
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 expect(s.abilityRuntime!.ongoingEffects.some(e=>e.sourceCardId===copy)).toBe(false);
});

it.each([[13,9,4,false],[9,2,2,true]] as const)('copied Shuten attack uses the opening %s count, not current deck size %s',(opening,left,removed,defeat)=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-shuten',humanPlayerIds:['p1','p2','p3']} as const;
 const session=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=session.state=infectionFixture(true);
 const id='servant.shuten.skill.sc-shuten-3', abilityId='sc-shuten-3.bone-collector';
 const raw=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.shuten.playtest.json',import.meta.url),'utf8'));
 const loaded=rules.loadAuthoringJson({...raw,cards:raw.cards.filter((c:{id:string})=>c.id===id)});
 expect(loaded.report).toEqual([]);
 const oldPack=s.abilityRuntime!.pack;
 oldPack.cards[id]=loaded.cards[id]!;
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=id;
 s.players[1]!.servantCardId='servant.shuten';
 for(const p of s.players)for(let j=0;j<(p.id==='p2'?opening:1);j++)
  s.cards.push({instanceId:p.id+'-test-deck-'+j,definitionId:'card.cardb4',ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'deck',
   visibility:{scope:'owner_only',ownerPlayerId:p.id}});
 delete s.abilityRuntime;rules.initializeAbilityRuntime(s,oldPack);
 s.abilityRuntime!.cardState.virus={active:true,faceDown:false,playedRound:1,reversed:true};
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 for(const c of s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='deck').slice(left)){
  c.zone='discard';c.visibility={scope:'public'};
 }
 const copy=takeInfectedSkillCopy(s);
 s.round.prioritySeat=1;s.players[0]!.mana=12;rules.initializeActionTurns(s);
 for(const action of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:copy},
   {type:'stage_attack_card',cardInstanceId:'h1'},{type:'confirm_staged_attack'}] as const)
  expect(rules.dispatchAbilityCommand(s,'p1',action).rejection).toBeUndefined();
 rules.advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:copy,abilityId}).rejection).toBeUndefined();
 s=restoreMatchSession(session.serializeSession(),cfg).state;
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual(['p2']);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p3']}).ok).toBe(false);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).rejection).toBeUndefined();
 expect(s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='removed_from_game').map(c=>c.instanceId))
   .toEqual(Array.from({length:removed},(_,i)=>'p2-test-deck-'+i));
 expect(s.cards.find(c=>c.instanceId==='p3-test-deck-0')?.zone).toBe('deck');
 expect(s.abilityRuntime!.effectDefeats?.some(x=>x.sourceCardId===copy&&x.targetPlayerIds.includes('p2'))??false).toBe(defeat);
});

it.each([
 ['shuten','servant.shuten.skill.sc-shuten-1','sc-shuten-1.place-banquet'],
 ['nero','servant.nero.skill.sc-nero-3','sc-nero-3.emperor-privilege'],
])('a %s preparation-only skill is not made available before infection or after the preparation window', (owner,id,abilityId)=>{
 const s=infectionFixture(true);
 const raw=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.'+owner+'.playtest.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson({...raw,cards:raw.cards.filter((c:{id:string})=>c.id===id)});
 expect(pack.report).toEqual([]);
 const def=pack.cards[id]!;
 expect(def.abilities.some(a=>a.id===abilityId&&a.activation.phase==='preparation')).toBe(true);
 s.abilityRuntime!.pack.cards[id]=def;
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=id;
 s.players[1]!.servantCardId='servant.'+owner;
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 rules.advanceAbilityPhase(s,'preparation',2);s.round.prioritySeat=2;
 const early=structuredClone(s);
 turnStart(early,'p2');
 expect(early.abilityRuntime!.pendingSkillInfections![0]!.processed).toBe(false);
 expect(s.cards.some(c=>c.instanceId.startsWith('melt-infected-copy-'))).toBe(false);
 const copy=takeInfectedSkillCopy(s);
 s.round.prioritySeat=1;
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:copy,abilityId}).ok).toBe(false);
 rules.advanceAbilityPhase(s,'preparation',3);
 expect(s.cards.some(c=>c.instanceId===copy)).toBe(false);
});

it.each(['own-loss','other-loss','stale-loss','no-binding'] as const)('the copied Eternal Binding checks the controller’s own immediately prior loss (%s)',mode=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-angra',humanPlayerIds:['p1','p2','p3']} as const;
 const session=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=session.state=infectionFixture(true);
 const key='servant.angra.skill.sc-angra-2', avenger='card.x-avenger';
 const raw=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.angra.playtest.json',import.meta.url),'utf8'));
 const p=rules.loadAuthoringJson({...raw,cards:raw.cards.filter((c:{id:string})=>c.id===key)});
 expect(p.report).toEqual([]);
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 Object.assign(s.abilityRuntime!.pack.cards,{[key]:p.cards[key]!,[avenger]:lib.rules.cards[avenger]});
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=key;
 s.players[1]!.servantCardId='servant.angra';
 s.round.roundNumber=2;s.abilityRuntime!.cardState.virus!.playedRound=2;
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',3);s.round.prioritySeat=2;turnStart(s,'p2');
 const copy=s.abilityRuntime!.pendingSkillInfections![0]!.copiedCardId!;
 expect(copy).toMatch(/^melt-infected-copy-/);
 for(const [instanceId,definitionId,ownerPlayerId,zone] of [
  ['my-avenger',avenger,'p1','discard'],['my-avenger-2',avenger,'p1','discard'],
  ['their-avenger',avenger,'p2','discard'],['extra','card.cardb1','p1','discard'],
  ['deck-avenger',avenger,'p1','deck'],
 ] as const)s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
  visibility:zone==='discard'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 const phaseId='battle-phase:'+(mode==='stale-loss'?1:2), battleId=phaseId+':battle:shinto:1',resultId=battleId+':result';
 const loser=mode==='other-loss'?'p2':'p1', winner=loser==='p2'?'p1':'p2';
 s.abilityRuntime!.trustedBattleResultSnapshots={[resultId]:{battlePhaseResolutionId:phaseId,battleId,resultId,
  battlefieldId:'shinto',battleParticipantIds:['p1','p2'],winners:[winner],loserIds:[loser]}};
 s.abilityRuntime!.processedEvents.push(resultId);
 s.round.prioritySeat=1;s.players[0]!.mana=12;rules.initializeActionTurns(s);
 for(const action of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:copy},
   {type:'stage_attack_card',cardInstanceId:'h1'},{type:'confirm_staged_attack'}] as const)
  expect(rules.dispatchAbilityCommand(s,'p1',action).rejection).toBeUndefined();
 const mana=s.players[0]!.mana;
 s=restoreMatchSession(session.serializeSession(),cfg).state;
 if(mode==='no-binding')delete s.abilityRuntime!.pendingSkillInfections;
 const used=rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:copy,abilityId:'sc-angra-2.eternal-binding'});
 expect(used.ok,JSON.stringify(used.rejection)).toBe(mode!=='no-binding');
 const zone=mode==='own-loss'?'attack_area':mode==='no-binding'?'discard':'hand';
 const where=(id:string)=>s.cards.find(c=>c.instanceId===id)?.zone;
 expect([where('my-avenger'),where('my-avenger-2'),where('their-avenger'),where('extra'),where('deck-avenger')])
  .toEqual([zone,zone,'discard','discard','deck']);
 expect(s.players[0]!.mana).toBe(mana);
 expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId==='my-avenger')??false).toBe(false);
 if(mode==='own-loss')expect(s.abilityRuntime!.cardState['my-avenger']).toMatchObject({active:true,paidManaOnPlay:0});
});

it.each([true,false])('a copied Torture Technique activates the chosen dark slot and borrows control only for a basic (%s)',basic=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-carmilla',humanPlayerIds:['p1','p2','p3']} as const;
 const m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=m.state=infectionFixture(true);
 const id='servant.carmilla.skill.sc-carmilla-2', abilityId=id+'.activate-opponent-dark-attack';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 s.abilityRuntime!.pack.cards[id]=lib.rules.cards[id];
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=id;
 s.players[1]!.servantCardId='servant.carmilla';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 const darkNonBasic='fixture.melt-torture.nonbasic';
 s.abilityRuntime!.pack.cards[darkNonBasic]={...s.abilityRuntime!.pack.cards['card.cardb4']!,id:darkNonBasic,cardType:'servant_attack'};
 for(const [instanceId,definitionId,ownerPlayerId] of [['torture-target',basic?'card.cardb4':darkNonBasic,'p2'],['torture-pair','card.cardb1','p2']])
  s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId}});
 const play=(pid:string,seat:number,first:string,second:string,dark=false)=>{
  s.round.prioritySeat=seat;s.players[seat-1]!.mana=12;
  for(const cmd of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:first,faceDown:dark},
     {type:'stage_attack_card',cardInstanceId:second},{type:'confirm_staged_attack'}] as const)
   expect(rules.dispatchAbilityCommand(s,pid,cmd).rejection).toBeUndefined();
 };
 rules.initializeActionTurns(s);
 play('p1',1,copy,'h1');
 play('p2',2,'torture-target','torture-pair',true);
 rules.advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 const cmd={type:'activate_ability' as const,cardInstanceId:copy,abilityId};
 const unbound=structuredClone(s);
 delete unbound.abilityRuntime!.pendingSkillInfections;
 expect(rules.dispatchAbilityCommand(unbound,'p1',cmd).ok).toBe(false);
 expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 const slot='hidden-field-'+s.cards.findIndex(c=>c.instanceId==='torture-target');
 expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual([slot]);
 expect(JSON.stringify(rules.projectAbilityState(s,'p1'))).not.toContain('torture-target');
 s=restoreMatchSession(m.serializeSession(),cfg).state;
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:[slot]}).ok).toBe(true);
 const target=()=>s.cards.find(c=>c.instanceId==='torture-target')!;
 expect(target()).toMatchObject({ownerPlayerId:'p2',controllerPlayerId:basic?'p1':'p2',visibility:{scope:'public'}});
 expect(s.abilityRuntime!.cardState['torture-target']).toMatchObject({faceDown:false,active:true});
 rules.advanceAbilityPhase(s,'round_end',2);
 expect(target()).toMatchObject({ownerPlayerId:'p2',controllerPlayerId:'p2'});
 rules.advanceAbilityPhase(s,'action',3);
 expect(s.cards.some(c=>c.instanceId===copy)).toBe(false);
});

it.each(['飓风','死棘'] as const)('a real copied Skadi Wisdom uses the Melt attack history and resolves %s only once',route=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-skadi',humanPlayerIds:['p1','p2','p3']} as const;
 let m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=m.state=infectionFixture(true);
 const id='servant.skadi.skill.sc-skadi-1';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 Object.assign(s.abilityRuntime!.pack.cards,{[id]:lib.rules.cards[id],'card.carda2':lib.rules.cards['card.carda2'],'basic.luck':lib.rules.cards['basic.luck']});
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=id;
 s.players[1]!.servantCardId='servant.skadi';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 for(const [instanceId,definitionId,ownerPlayerId] of [['pair-agility','card.cardq4','p1'],['pair-other',route==='飓风'?'card.carda2':'basic.luck','p1'],['their-hand','card.carda2','p2']])
  s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId}});
 s.round.prioritySeat=1;s.players[0]!.mana=12;rules.initializeActionTurns(s);
 const action={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-skadi-1.staged-rune-choice'};
 const dispatch=(cmd:Parameters<typeof rules.dispatchAbilityCommand>[2])=>rules.dispatchAbilityCommand(s,'p1',cmd);
 expect(dispatch(action).ok).toBe(false);
 const pair=['pair-agility','pair-other'];
 for(const cmd of [{type:'skip_normal_move'},...pair.map(cardInstanceId=>({type:'stage_attack_card' as const,cardInstanceId})),{type:'confirm_staged_attack'}] as const)
  expect(dispatch(cmd).rejection).toBeUndefined();
 const unbound=structuredClone(s);
 delete unbound.abilityRuntime!.pendingSkillInfections;
 expect(rules.dispatchAbilityCommand(unbound,'p1',action).ok).toBe(false);
 const mana=s.players[0]!.mana;
 expect(dispatch(action).rejection).toBeUndefined();
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 const choose=(selectedIds:string[])=>dispatch({type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
 expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(pair);
 expect(choose(['pair-agility','pair-agility']).ok).toBe(false);
 expect(choose(pair).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(mana-3);
 if(route==='飓风'){
  m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
  expect(s.abilityRuntime!.pendingDecision!.target.id).toBe('skadi_hurricane_attack_to_play');
  expect(s.abilityRuntime!.pendingDecision!.candidates).not.toContain('their-hand');
  const basic=rules.cardManaCost(s,'h1');
  expect(choose(['h1']).ok).toBe(true);
  expect(choose(['明置']).ok).toBe(true);
  expect(s.players[0]!.mana).toBe(mana-3-basic);
  expect(s.cards.find(c=>c.instanceId==='h1')?.zone).toBe('attack_area');
 }else{
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  rules.advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
  const thorn={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-skadi-1.staged-death-thorn-settle'};
  const two=structuredClone(s);two.players[2]!.locationId='shinto';
  expect(rules.dispatchAbilityCommand(two,'p1',thorn).ok).toBe(false);
  expect(dispatch(thorn).rejection).toBeUndefined();
  expect(s.abilityRuntime!.effectDefeats?.some(x=>x.sourceCardId===copy&&x.targetPlayerIds.includes('p2'))).toBe(true);
  expect(dispatch(thorn).ok).toBe(false);
 }
 expect(dispatch(action).ok).toBe(false);
 rules.advanceAbilityPhase(s,'action',3);
 expect(s.cards.some(c=>c.instanceId===copy)).toBe(false);
});

it.each(['miyama_town:0:1','magic_workshop'] as const)('a copied Bellerophon reveals Melt and moves only her to %s without duplicate play charge',dest=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-medusa',humanPlayerIds:['p1','p2','p3']} as const;
 let m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=m.state=infectionFixture(true);
 const id='servant.medusa.skill.sc-medusa-np';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 for(const def of [id,'servant.medusa.skill.sc-medusa-2'])s.abilityRuntime!.pack.cards[def]=lib.rules.cards[def];
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');s.cards.find(c=>c.instanceId==='skillA')!.definitionId=id;
 s.players[1]!.servantCardId='servant.medusa';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 const setup=s as typeof s & {modeState:Record<string,unknown>};
 setup.modeState??={};setup.modeState.terrainStateVersion=1;
 setup.modeState.terrainAssignments={shinto:['p1','p2'],miyama_town:['p3',null]};
 s.round.prioritySeat=1;s.players[0]!.mana=12;rules.initializeActionTurns(s);
 s.abilityRuntime!.revealedServants=[];
 const dispatch=(cmd:Parameters<typeof rules.dispatchAbilityCommand>[2])=>rules.dispatchAbilityCommand(s,'p1',cmd);
 const activate={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-medusa-np.bellerophon-two-terrain'};
 expect(dispatch(activate).ok).toBe(false);
 const pairCost=rules.cardManaCost(s,'h1');
 for(const cmd of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:copy},
  {type:'stage_attack_card',cardInstanceId:'h1'},{type:'confirm_staged_attack'}] as const)
  expect(dispatch(cmd).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(12-9-pairCost);
 expect(s.abilityRuntime!.revealedServants).toEqual(['p1']);
 const unbound=structuredClone(s);delete unbound.abilityRuntime!.pendingSkillInfections;
 expect(rules.dispatchAbilityCommand(unbound,'p1',activate).ok).toBe(false);
 expect(dispatch(activate).rejection).toBeUndefined();
 const pending=s.abilityRuntime!.pendingDecision!;
 const beforeShinto=terrainSlots(s,'shinto'),beforeMiyama=terrainSlots(s,'miyama_town');
 expect(pending.candidates).toContain(dest);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 expect(dispatch({type:'choose_target',decisionId:pending.id,selectedIds:['miyama_town:0:0']}).ok).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 expect(dispatch({type:'choose_target',decisionId:pending.id,selectedIds:[dest]}).rejection).toBeUndefined();
 expect(s.players.slice(0,3).map(p=>p.locationId)).toEqual([dest.split(':')[0],'shinto','miyama_town']);
 const manaAfter=s.players[0]!.mana;
 expect(manaAfter).toBe(12-9-pairCost);
 expect(terrainSlots(s,'shinto')).toEqual(beforeShinto.map(owner=>owner==='p1'?null:owner));
 expect(terrainSlots(s,'miyama_town')).toEqual(dest==='magic_workshop'?beforeMiyama:beforeMiyama.map((owner,i)=>i<=1?'p1':owner));
 expect(dispatch(activate).ok).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 expect(s.players[0]!.locationId).toBe(dest.split(':')[0]);
 expect(s.players[0]!.mana).toBe(manaAfter);
});

it.each(['not-armed','defeat','special-left'] as const)('a copied Mystic Eyes reveals only Melt and preserves the original pre-battle rules (%s)',mode=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-eyes',humanPlayerIds:['p1','p2','p3']} as const;
 let m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=m.state=infectionFixture(true);
 const id='servant.medusa.skill.sc-medusa-2';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 s.abilityRuntime!.pack.cards[id]=lib.rules.cards[id];
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=id;
 s.players[1]!.servantCardId='servant.medusa';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 s.round.prioritySeat=1;s.players[0]!.mana=12;rules.initializeActionTurns(s);
 s.abilityRuntime!.revealedServants=[];
 const dispatch=(cmd:Parameters<typeof rules.dispatchAbilityCommand>[2])=>rules.dispatchAbilityCommand(s,'p1',cmd);
 const activate={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-medusa-2.petrifying-mystic-eyes'};
 const pairCost=rules.cardManaCost(s,'h1');
 expect(dispatch(activate).ok).toBe(false);
 for(const action of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:copy},
   {type:'stage_attack_card',cardInstanceId:'h1'},{type:'confirm_staged_attack'}] as const)
  expect(dispatch(action).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(12-4-pairCost);
 expect(s.abilityRuntime!.revealedServants).toEqual(['p1']);
 const unbound=structuredClone(s);delete unbound.abilityRuntime!.pendingSkillInfections;
 expect(rules.dispatchAbilityCommand(unbound,'p1',activate).ok).toBe(false);
 if(mode!=='not-armed'){
   expect(dispatch(activate).rejection).toBeUndefined();
   expect(dispatch(activate).ok).toBe(false);
 }
 if(mode==='special-left'){
   const specialId='probe.melt-eyes.special';
   const basic=s.abilityRuntime!.pack.cards['card.cardb4']!;
   s.abilityRuntime!.pack.cards[specialId]={...basic,id:specialId,cardFace:{...basic.cardFace,attributes:['特殊'],typeLabel:'特殊'}};
   s.cards.find(c=>c.instanceId==='foeHand')!.definitionId=specialId;
   s.round.prioritySeat=2;
   rules.initializeActionTurns(s);
   for(const action of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:'foeHand'},
     {type:'stage_attack_card',cardInstanceId:'outsideZone'},{type:'confirm_staged_attack'}] as const)
     expect(rules.dispatchAbilityCommand(s,'p2',action).rejection).toBeUndefined();
   expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId==='foeHand'&&!f.faceDown)).toBe(true);
   s.cards.find(c=>c.instanceId==='foeHand')!.zone='discard';
 }
 expect(s.abilityRuntime!.pendingPreBattleDefeats??[]).toEqual([]);
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 rules.advanceAbilityPhase(s,'battle',2);
 const entries=s.abilityRuntime!.pendingPreBattleDefeats??[];
 if(mode!=='defeat'){expect(entries).toEqual([]);return;}
 expect(entries).toEqual([expect.objectContaining({sourceCardId:copy,controllerId:'p1',targetPlayerIds:['p2'],battlefieldId:'shinto'})]);
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 const result=rules.resolveBattlefield(s,{battlefieldId:'shinto'}).nextState;
 expect(result.battleResults.at(-1)?.excludedPlayerIds).toEqual(['p2']);
 expect(result.abilityRuntime!.pendingPreBattleDefeats).toEqual([]);
});

it.each(['higher','equal','pass'] as const)('copies Ishtar’s paid departure and compares against the real battlefield winner (%s)',mode=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-ishtar',humanPlayerIds:['p1','p2','p3']} as const;
 let m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=m.state=infectionFixture(true);
 const id='servant.ishtar.skill.sc-ishtar-2';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 s.abilityRuntime!.pack.cards[id]=lib.rules.cards[id];
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=id;
 s.players[1]!.servantCardId='servant.ishtar';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 s.cards=s.cards.filter(c=>!['np','virus','own','foe5','foe2','foeAgility'].includes(c.instanceId)||c.instanceId==='virus');
 s.cards.find(c=>c.instanceId==='virus')!.zone='skill';
 s.players[0]!.mana=16;s.round.prioritySeat=1;rules.initializeActionTurns(s);
 s.abilityRuntime!.revealedServants=[];
 const dispatch=(cmd:Parameters<typeof rules.dispatchAbilityCommand>[2])=>rules.dispatchAbilityCommand(s,'p1',cmd);
 const activate={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-ishtar-2.claim-victory'};
 const pairCost=rules.cardManaCost(s,'h1');
 expect(dispatch(activate).ok).toBe(false);
 for(const action of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:copy},
   {type:'stage_attack_card',cardInstanceId:'h1'},{type:'confirm_staged_attack'}] as const)
  expect(dispatch(action).rejection).toBeUndefined();
 expect(s.players[0]).toMatchObject({status:'active',mana:16-9-pairCost});
 expect(s.players.slice(0,3).map(p=>p.locationId)).toEqual([undefined,'shinto','miyama_town']);
 expect(s.abilityRuntime!.revealedServants).toEqual(['p1']);
 const own=rules.calculateCardPower(s,copy).value+rules.calculateCardPower(s,'h1').value;
 const other=s.cards.find(c=>c.instanceId==='remote')!;
 other.visibility={scope:'public'};
 s.abilityRuntime!.cardState.remote={active:true,faceDown:false,playedRound:2,permanentPowerBonus:own-5-(mode==='equal'?0:1)};
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 rules.advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 const unbound=structuredClone(s);delete unbound.abilityRuntime!.pendingSkillInfections;
 expect(rules.dispatchAbilityCommand(unbound,'p1',activate).ok).toBe(false);
 expect(dispatch(activate).rejection).toBeUndefined();
 const pending=s.abilityRuntime!.pendingDecision!;
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 const choose=(selectedIds:string[])=>dispatch({type:'choose_target',decisionId:pending.id,selectedIds});
 expect(choose(['magic_workshop']).ok).toBe(false);
 expect(choose(mode==='pass'?[]:['miyama_town']).rejection).toBeUndefined();
 if(mode!=='pass')expect(dispatch(activate).ok).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 const origin=rules.resolveBattlefield(s,{battlefieldId:'shinto'}).nextState;
 const result=rules.resolveBattlefield(origin,{battlefieldId:'miyama_town'}).nextState;
 const win=result.battleResults.at(-1);
 expect(win?.winnerPlayerIds).toEqual([mode==='higher'?'p1':'p3']);
 expect(origin.battleResults.at(-1)?.participantBreakdowns.map(x=>x.playerId)).not.toContain('p1');
 rules.advanceAbilityPhase(result,'action',3);
 expect(result.cards.some(c=>c.instanceId===copy)).toBe(false);
});

it('lets only the authoritative Crown copy name Melt’s own Specials Luck and pay for a real action during combat',async()=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-crown',humanPlayerIds:['p1','p2','p3']} as const;
 let m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=m.state=infectionFixture(true);
 const id='servant.ishtar.skill.sc-ishtar-1';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 for(const key of [id,'basic.luck','basic.surveil'])s.abilityRuntime!.pack.cards[key]=lib.rules.cards[key];
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=id;
 s.players[1]!.servantCardId='servant.ishtar';
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 const {hasCrownLuck}=await import('../packages/rules/src/ability/andersen-story');
 const {immuneToEffectDefeat}=await import('../packages/rules/src/ability/effect-defeat');
 const put=(key:string,definitionId:string,owner:string,zone:'hand'|'attack_area')=>{
   s.cards.push({instanceId:key,definitionId,zone,ownerPlayerId:owner,controllerPlayerId:owner,
      visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:owner}});
   if(zone==='attack_area')s.abilityRuntime!.cardState[key]={active:true,faceDown:false,playedRound:2};
 };
 put('melt-crown-spent','basic.luck','p1','attack_area');
 put('melt-crown-pay','basic.surveil','p1','hand');
 put('other-luck','basic.luck','p3','attack_area');
 expect(hasCrownLuck(s,'melt-crown-pay')).toBe(true);
 expect(hasCrownLuck(s,'h1')).toBe(false);
 expect(hasCrownLuck(s,'other-luck')).toBe(false);
 const unbound=structuredClone(s);delete unbound.abilityRuntime!.pendingSkillInfections;
 expect(hasCrownLuck(unbound,'melt-crown-pay')).toBe(false);
 s.abilityRuntime!.revealedServants=[];
 rules.advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;s.players[0]!.mana=12;
 expect(immuneToEffectDefeat(s,'p1','shinto')).toBe(true);
 const dispatch=(cmd:Parameters<typeof rules.dispatchAbilityCommand>[2])=>rules.dispatchAbilityCommand(s,'p1',cmd);
 const activate={type:'activate_ability' as const,cardInstanceId:copy,abilityId:'sc-ishtar-1.exchange-luck'};
 const choose=(ids:string[])=>dispatch({type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:ids});
 expect(dispatch(activate).rejection).toBeUndefined();
 expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(['melt-crown-spent']);
 expect(choose(['other-luck']).ok).toBe(false);
 expect(choose(['melt-crown-spent']).rejection).toBeUndefined();
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 const cost=rules.cardManaCost(s,'melt-crown-pay');
 expect(choose(['h1']).ok).toBe(false);
 expect(choose(['melt-crown-pay']).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(12-cost);
 expect(s.abilityRuntime!.revealedServants).toEqual(['p1']);
 expect(s.abilityRuntime!.cardState['melt-crown-spent']?.active).toBe(false);
 expect(s.abilityRuntime!.cardState['other-luck']?.active).toBe(true);
 expect(s.abilityRuntime!.pendingDecision?.context.abilityId).toBe('basic.surveil.battle-dash');
 m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
 const dest=s.abilityRuntime!.pendingDecision!.candidates[0]!;
 expect(choose([dest]).rejection).toBeUndefined();
 expect(s.players[0]!.locationId).toBe(dest);
 expect(s.players[0]!.mana).toBe(12-cost);
 expect(dispatch(activate).ok).toBe(false);
 rules.advanceAbilityPhase(s,'action',3);
 expect(s.cards.some(c=>c.instanceId===copy)).toBe(false);
 expect(hasCrownLuck(s,'melt-crown-pay')).toBe(false);
});

it.each(['mordred','angra'] as const)('settles an authenticated copied %s skill with the original consumer and signed restore',hero=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'batch5-melt-'+hero,humanPlayerIds:['p1','p2','p3']} as const;
 let m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);
 let s=m.state=infectionFixture(true);
 const id='servant.'+hero+'.skill.sc-'+hero+'-1';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 for(const key of [id,'basic.surveil','card.x-avenger'])s.abilityRuntime!.pack.cards[key]=lib.rules.cards[key];
 s.cards=s.cards.filter(c=>c.instanceId!=='skillB');
 s.cards.find(c=>c.instanceId==='skillA')!.definitionId=id;
 s.players[1]!.servantCardId='servant.'+hero;
 expect(rules.dispatchAbilityCommand(s,'p1',absorb).ok).toBe(true);
 const copy=takeInfectedSkillCopy(s);
 s.round.prioritySeat=1;s.players[0]!.mana=12;rules.initializeActionTurns(s);
 s.abilityRuntime!.revealedServants=[];
 const dispatch=(cmd:Parameters<typeof rules.dispatchAbilityCommand>[2])=>rules.dispatchAbilityCommand(s,'p1',cmd);
 const choose=(selectedIds:string[])=>dispatch({type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
 const put=(instanceId:string,definitionId:string,owner='p1',zone:'hand'|'attack_area'='hand')=>{
   s.cards.push({instanceId,definitionId,zone,ownerPlayerId:owner,controllerPlayerId:owner,
      visibility:zone==='hand'?{scope:'owner_only',ownerPlayerId:owner}:{scope:'public'}});
   if(zone==='attack_area')s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:2,permanentPowerBonus:20};
 };
 for(const action of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:copy},
   {type:'stage_attack_card',cardInstanceId:'h1'},{type:'confirm_staged_attack'}] as const)
  expect(dispatch(action).rejection).toBeUndefined();
 if(hero==='mordred'){
   put('helm-dash','basic.surveil');
   rules.advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
   const activate={type:'activate_ability' as const,cardInstanceId:copy,abilityId:id+'.close-and-play'};
   const fake=structuredClone(s);delete fake.abilityRuntime!.pendingSkillInfections;
   expect(rules.dispatchAbilityCommand(fake,'p1',activate).ok).toBe(false);
   expect(dispatch(activate).rejection).toBeUndefined();
   expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
   m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
   const cost=rules.cardManaCost(s,'helm-dash'), mana=s.players[0]!.mana;
   expect(choose(['foeHand']).ok).toBe(false);
   expect(choose(['helm-dash']).rejection).toBeUndefined();
   expect(s.abilityRuntime!.cardState[copy]?.active).toBe(false);
   expect(s.abilityRuntime!.cardState['helm-dash']?.paidManaOnPlay).toBe(cost);
   expect(s.players[0]!.mana).toBe(mana-cost);
   const d=s.abilityRuntime!.pendingDecision!;
   expect(d.context.abilityId).toBe('basic.surveil.battle-dash');
   m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
   expect(choose([d.candidates[0]!]).rejection).toBeUndefined();
   expect(s.players[0]!.locationId).toBe(d.candidates[0]);
   expect(s.players[0]!.mana).toBe(mana-cost);
   expect(dispatch(activate).ok).toBe(false);
 }else{
   expect(s.abilityRuntime!.revealedServants).toEqual(['p1']);
   expect(dispatch({type:'activate_ability',cardInstanceId:copy,abilityId:'sc-angra-1.arm-for-battle-end'}).rejection).toBeUndefined();
   put('melt-avenger','card.x-avenger');
   put('angra-opponent-attack','card.cardb4','p2','attack_area');
   s.players[1]!.vp=10;
   rules.advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
   for(let n=0;n<25&&!m.state.abilityRuntime!.pendingDecision&&m.state.round.activePhase==='battle';n++){
     const result=m.passPriority(m.projectToClientState().priorityPlayerId);
     expect(result.rejection).toBeUndefined();
   }
   s=m.state;
   const d=s.abilityRuntime!.pendingDecision!;
   expect(d.target.id).toBe('angra-verg-winner');
   expect(d.candidates).toEqual(['p2']);
   expect(s.cards.find(c=>c.instanceId==='melt-avenger')?.zone).toBe('discard');
   expect(rules.validAngraVergState(s)).toBe(true);
   m=restoreMatchSession(m.serializeSession(),cfg);s=m.state;
   const [vp,victim]=s.players.slice(0,2).map(p=>p.vp);
   expect(choose(['p3']).ok).toBe(false);
   expect(choose(['p2']).rejection).toBeUndefined();
   expect(s.players[0]!.vp).toBe(vp!+2);
   expect(s.players[1]!.vp).toBe(victim!-2);
   expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 }
});
