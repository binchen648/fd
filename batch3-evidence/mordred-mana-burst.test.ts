import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {calculateCardPower,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {createMatchSession} from '../packages/rules/src/match-session';
const archive=JSON.parse(readFileSync('batch3-evidence/sources/servant.mordred.json','utf8'));
const id='servant.mordred.skill.sc-mordred-2',abilityId=id+'.mana-burst';
const card=archive.cards.find((c:{id:string})=>c.id===id);
function setup(mana=20){
 // Deliberately isolate payment and power; the original full card still blocks on the printed refund.
 const d=loadAuthoringJson({...archive,cards:[{...card,abilities:card.abilities.filter((a:{id:string})=>a.id!==id+'.unpreventable-loss-refund')}]});
 expect(d.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;delete mode.roundOpening;delete mode.matchReveal;
 s.round.activePhase='action';s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
 const p=s.players.find(x=>x.id==='p1')!;p.mana=mana;p.locationId='shinto';
 for(const c of s.cards)if(c.ownerPlayerId==='p1'&&c.zone==='hand')c.zone='deck';
 s.cards.push({instanceId:'mordred-burst',definitionId:id,ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:p.id}});
 s.cards.push({instanceId:'paired-mordred',definitionId:'card.cardb2',ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:p.id}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...base,cards:{...base.cards,...d.cards}});initializeActionTurns(s);
 const must=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction('p1',cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);
 };
 must({type:'skip_normal_move'});must({type:'stage_attack_card',cardInstanceId:'mordred-burst'});must({type:'stage_attack_card',cardInstanceId:'paired-mordred'});must({type:'confirm_staged_attack'});
 const activate=(X:number,who='p1')=>m.dispatchPlayerAction(who,{type:'activate_ability',cardInstanceId:'mordred-burst',abilityId,variables:{X}});
 return {m,s,activate};
}
it.each([0,5,10])('charges exact X and adds double power (%s)',x=>{
 const {m,s,activate}=setup();
 const mana=s.players[0]!.mana, power=calculateCardPower(s,'mordred-burst').value;
 const before=m.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
 expect(before).toMatchObject({variableCosts:[{name:'X',min:0,max:10}]});
 const result=activate(x);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(s.players[0]!.mana).toBe(mana-x);
 expect(calculateCardPower(s,'mordred-burst').value).toBe(power+2*x);
 expect(s.abilityRuntime!.cardState['mordred-burst']?.values?.['burst-paid']).toBe(x);
 expect(activate(0).ok).toBe(false);
});
it.each([[20,-1],[20,2.5],[20,11],[8,9]])('rejects an invalid or unaffordable X without consuming the ability (%s / %s)',(start,x)=>{
 const {m,s,activate}=setup(start);
 const prior=s.players[0]!.mana,power=calculateCardPower(s,'mordred-burst').value;
 expect(m.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===abilityId))
  .toMatchObject({variableCosts:[{name:'X',min:0,max:Math.min(prior,10)}]});
 expect(activate(x).ok).toBe(false);expect(activate(1,'p2').ok).toBe(false);
 expect(s.players[0]!.mana).toBe(prior);expect(calculateCardPower(s,'mordred-burst').value).toBe(power);
 expect(activate(1).ok).toBe(true);
});
