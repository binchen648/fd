import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,announceEventPlacementReveal,calculateCardPower,dispatchAbilityCommand,getLegalActions,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {getTotalPowerBreakdowns,resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import type {CardInstance} from '../packages/rules/src/schema/card';

const raw=JSON.parse(readFileSync(new URL('./servant.saitou.partial.json',import.meta.url),'utf8'));
const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
const run=(id:string,abilityId:string)=>({type:'activate_ability' as const,cardInstanceId:id,abilityId});
function physical(instanceId:string,definitionId:string,zone:CardInstance['zone'],id='p1'):CardInstance{
 return {instanceId,definitionId,zone,ownerPlayerId:id,controllerPlayerId:id,
   visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:id}};
}
function setup(input=raw){
 const pack=loadAuthoringJson(input);
 expect(pack.report).toEqual([]);
 for (const id of ['card.carda2','card.cardb3']) pack.cards[id]=library.rules.cards[id];
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='advance';s.round.prioritySeat=1;
 for(const p of s.players.slice(0,3)){p.locationId='shinto';p.mana=10;}
 s.players[0]!.servantCardId='servant.saitou';
 initializeAbilityRuntime(s,pack);
 return s;
}

it('uses the existing Saber resistance only on same-field magecraft attacks',()=>{
 const s=setup();
 s.round.activePhase='battle';
 const source=physical('class',raw.cards[0].id,'attack_area');
 s.cards=[source,physical('mage','card.carda2','attack_area','p2'),physical('strength','card.cardb3','attack_area','p2'),
   physical('own','card.carda2','attack_area'),physical('remote','card.carda2','attack_area','p3')];
 s.players[2]!.locationId='miyama_town';
 for(const c of s.cards) s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const cmd=run('class','sc-saitou-1.magic-resistance'), mana=s.players[0]!.mana;
 expect(calculateCardPower(s,'mage').value).toBe(3);
 expect(dispatchAbilityCommand(s,'p1',cmd).ok).toBe(true);
 expect(s.players[0]!.mana).toBe(mana);
 for(const [id,power] of [['mage',0],['strength',4],['own',3],['remote',3]] as const) expect(calculateCardPower(s,id).value).toBe(power);
});
it('keeps the printed Noble Phantasm and reveals only on a committed play',()=>{
 const s=setup();
 s.round.prioritySeat=1;s.players[0]!.servantCardId='servant.saitou';
 s.cards=[];s.round.activePhase='action';s.players[0]!.mana=12;
 const pack=s.abilityRuntime!.pack;
 const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 pack.cards['card.cardb1']=library.rules.cards['card.cardb1'];
 const raw=JSON.parse(readFileSync(new URL('./servant.saitou.partial.json',import.meta.url),'utf8'));
 const npId=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-saitou-2')).id;
 expect(pack.cards[npId]!.cardFace).toMatchObject({cost:3,basePower:0});
 s.cards.push({instanceId:'np',definitionId:npId,zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
  {instanceId:'hand',definitionId:'card.cardb1',zone:'hand',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 initializeActionTurns(s);
 const command=(a:Parameters<typeof dispatchAbilityCommand>[2])=>expect(dispatchAbilityCommand(s,'p1',a).rejection).toBeUndefined();
 command({type:'skip_normal_move'});
 command({type:'stage_attack_card',cardInstanceId:'np'});
 command({type:'stage_attack_card',cardInstanceId:'hand'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 command({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
});


function flagRevealProbe(){
 const input=structuredClone(raw);
 const flag=input.cards.find((c:{id:string})=>c.id.endsWith('sc-saitou-2'));
 const ability={
  id:'sc-saitou-2.probe-draw-reveal',kind:'phase_action',
  activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
  targets:[{id:'self',type:'player',selector:'controller',selection:'all',count:{min:1,max:1}}],
  effects:[{type:'draw_cards',count:2},{type:'reveal_hands',targetRef:'self',bind:'shown'}],
  execution:{mode:'automatic'},
 };
 flag.abilities.push(ability);
 return {input,ability,flag};
}

it('Flag of Sincerity probe: draws before the existing public hand snapshot, and never reveals an opponent hand',()=>{
 const {input,flag,ability}=flagRevealProbe();
 const s=setup(input);
 s.cards=[physical('flag',flag.id,'attack_area'),physical('prev','card.cardb3','hand'),
  physical('drawn-1','card.cardb3','deck'),physical('drawn-2','card.carda2','deck'),physical('not-drawn','card.cardb3','deck'),
  physical('opponent','card.cardb3','hand','p2')];
 s.abilityRuntime!.cardState.flag={active:true,faceDown:false,playedRound:s.round.roundNumber};
 advanceAbilityPhase(s,'action',s.round.roundNumber);
 initializeActionTurns(s);
 expect(dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).ok).toBe(true);
 expect(dispatchAbilityCommand(s,'p1',run('flag',ability.id)).ok).toBe(true);
 const event=s.abilityRuntime!.events.find(e=>e.type==='hands_revealed'&&e.abilityId===ability.id);
 expect(event).toBeDefined();
 const shown=JSON.parse(event!.details!.cards!) as Array<{cardId:string}>;
 expect(shown.map(c=>c.cardId).sort()).toEqual(['drawn-1','drawn-2','prev']);
 expect(s.cards.find(c=>c.instanceId==='not-drawn')?.zone).toBe('deck');
});

it('Flag of Sincerity cannot use the original single-card reveal-play contract for mandatory free batch play',()=>{
 const {input,ability}=flagRevealProbe();
 ability.targets.push({id:'revealed-basics',type:'card_instance',targetsFromBinding:'shown',
  scope:{zone:'hand',owner:'any',controller:'any'},count:{min:0,max:12}} as unknown as typeof ability.targets[number]);
 ability.effects.push({type:'play_revealed_card',target:'revealed-basics',binding:'shown'} as unknown as typeof ability.effects[number]);
 const report=loadAuthoringJson(input).report;
 expect(report.some(issue=>JSON.stringify(issue).includes('optional single bound hand target'))).toBe(true);
});

it.each([[2,5,9,0],[4,4,9,2],[3,1,9,1]] as const)('compares actual NP costs only in the fight (%s/%s; remote %s)',(own,opposing,remote,earned)=>{
 const s=setup();
 s.round.activePhase='battle';s.players[2]!.locationId='miyama_town';
 const np=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-saitou-2')).id;
 const classId=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-saitou-1')).id;
 s.cards=[physical('class',classId,'skill'),physical('own',np,'attack_area'),physical('foe',np,'attack_area','p2'),physical('far',np,'attack_area','p3')];
 for(const [id,playerId,cost] of [['own','p1',own],['foe','p2',opposing],['far','p3',remote]] as const){
  s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber,paidManaOnPlay:cost};
  (s.abilityRuntime!.attackPlayFacts??=[]).push({instanceId:id,definitionId:np,playerId,round:s.round.roundNumber,faceDown:false} as any);
 }
 const battlePhaseResolutionId='battle-phase:'+s.round.roundNumber,battleId=battlePhaseResolutionId+':battle:shinto:1';
 const resultId=battleId+':result',fields={resultId,battleId,battlePhaseResolutionId,battlefieldId:'shinto',locationId:'shinto',battleParticipantIds:['p1','p2']};
 s.abilityRuntime!.pendingBattleTerminalEvent={id:battlePhaseResolutionId+':after_battle_ended',type:'after_battle_ended',battlePhaseResolutionId,resultIds:[resultId],
   battleOutcomes:[{battlefieldId:'shinto',participantPlayerIds:['p1','p2'],winnerPlayerIds:['p1']}]};
 const before=s.players[0]!.vp;
 processAbilityEvent(s,{id:resultId,type:'after_battle_result_determined',...fields,battleResult:{winners:['p1'],loserIds:['p2']}});
 const choice=s.abilityRuntime!.responseWindows[0];
 if(earned) {
   expect(choice?.choices).toContainEqual(expect.objectContaining({abilityId:'sc-saitou-1.noble-bloom'}));
   expect(dispatchAbilityCommand(s,'p1',{type:'resolve_response',windowId:choice!.id,cardInstanceId:'class',abilityId:'sc-saitou-1.noble-bloom'}).rejection).toBeUndefined();
 } else expect(choice).toBeUndefined();
 expect(s.players[0]!.vp).toBe(before+earned);
});

it('Flag uses frozen revealed hand for free plays and closes earlier matching basics, never the opponent or magic',()=>{
 const s=setup();s.cards=[physical('flag',raw.cards[1].id,'attack_area'),physical('old','card.cardb3','hand'),physical('new','card.cardb3','deck'),physical('mage','card.carda2','deck'),physical('earlier','card.cardb3','attack_area'),physical('opp','card.cardb3','attack_area','p2')];
 for(const id of ['flag','earlier','opp'])s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
 s.players[0]!.mana=0;advanceAbilityPhase(s,'action');initializeActionTurns(s);expect(dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).ok).toBe(true);
 const go=dispatchAbilityCommand(s,'p1',run('flag','sc-saitou-2.flag'));expect(go.ok,JSON.stringify(go.rejection)).toBe(true);
 for(const id of ['old','new'])expect(s.abilityRuntime!.cardState[id]).toMatchObject({paidManaOnPlay:0,active:false});
 expect(s.abilityRuntime!.cardState.earlier!.active).toBe(false);expect(s.abilityRuntime!.cardState.opp!.active).toBe(true);
 expect(s.cards.find(c=>c.instanceId==='mage')!.zone).toBe('hand');expect(s.players[0]!.mana).toBe(0);
});
it.each([['quick','q',0],['strength','b',3]] as const)('unmatched %s uses active basic definitions, not power, and charges once', (mode,prefix,fee)=>{
 const s=setup(),r=s.abilityRuntime!,cmd=run('unseen','sc-saitou-3.'+mode);
 s.round.activePhase='battle';s.cards=[physical('unseen',raw.cards[2].id,'skill')];
 for(const [i,o,n] of [['mine','p1',1],['same','p2',1],['other','p2',2],['different','p3',2]] as const){
   const def='card.card'+prefix+n;r.pack.cards[def]=library.rules.cards[def];s.cards.push(physical(i,def,'attack_area',o));
   r.cardState[i]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 (s.cards.find(c=>c.instanceId==='same') as any).powerModifiers=[{kind:'add',value:2}];
 (s.cards.find(c=>c.instanceId==='different') as any).powerModifiers=[{kind:'add',value:-1}];
 expect(calculateCardPower(s,'same').value).toBe(4);expect(calculateCardPower(s,'different').value).toBe(2);
 const mana=s.players[0].mana;expect(dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();expect(s.players[0].mana).toBe(mana-fee);
 expect(['mine','same','other','different'].map(id=>calculateCardPower(s,id).value)).toEqual([2,4,3,0]);
 expect(dispatchAbilityCommand(s,'p1',cmd).ok).toBe(false);expect(s.players[0].mana).toBe(mana-fee);
});
