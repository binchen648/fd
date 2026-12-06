import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,advanceAbilityPhase,cardManaCost,calculateCardPower} from '../packages/rules/src/ability/interpreter';
const archive=JSON.parse(readFileSync('batch3-evidence/typed-pilots/servant.chiron.json','utf8'));
const id='servant.chiron.skill.sc-chiron-3', abilityId='sc-chiron-3.add-to-attack';
function setup(mana=8,tax=0){
 const source=archive.cards.find((c:{id:string})=>c.id===id);
 const loaded=loadAuthoringJson({...archive,cards:[source]});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=p.id==='p1'?mana:10;p.locationId='shinto';}
 s.cards.push({instanceId:'chiron-s3',definitionId:id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 if(tax){
  const aura={...loaded.cards[id]!,id:'fixture.mana.aura',abilities:[{...loaded.cards[id]!.abilities[0]!,kind:'passive' as const,activation:{trigger:'while_active'},effects:[],ruleModifiers:[{rule:'card.manaCost',operation:'add',value:tax,scope:{subject:'all_players',location:'source_location',zone:['skill']}}]}]};
  m.state.abilityRuntime!.pack.cards[aura.id]=aura;
  m.state.cards.push({instanceId:'tax',definitionId:aura.id,ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'field',visibility:{scope:'public'}});
  m.state.abilityRuntime!.cardState.tax={active:true,faceDown:false,playedRound:0};
 }
 return m;
}
const find=(m:ReturnType<typeof setup>,p='p1')=>m.getPlayerView(p).legalActions.find(a=>'abilityId' in a&&a.abilityId===abilityId);
it('uses the combat skill through Session, pays eight and adds the physical source face-up',()=>{
 const m=setup();
 expect(find(m)).toBeUndefined();
 expect(JSON.stringify(m.getPlayerView('p2'))).not.toContain(id);
 advanceAbilityPhase(m.state,'battle');
 const a=find(m);
 expect(a).toBeDefined();
 expect(find(m,'p2')).toBeUndefined();
 const result=m.dispatchPlayerAction('p1',a!);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(m.state.players[0]!.mana).toBe(0);
 expect(m.state.cards.find(c=>c.instanceId==='chiron-s3')).toMatchObject({zone:'attack_area',visibility:{scope:'public'}});
 expect(m.state.abilityRuntime!.cardState['chiron-s3']).toMatchObject({active:true,faceDown:false,playedRound:0});
 expect(calculateCardPower(m.state,'chiron-s3').value).toBe(7);
 expect(m.state.abilityRuntime!.revealedServants).toContain('p1');
 expect(m.state.abilityRuntime!.attackPlayFacts?.some(row=>row.instanceId==='chiron-s3')??false).toBe(false);
 expect(JSON.stringify(m.getPlayerView('p2'))).toContain(id);
 expect(find(m)).toBeUndefined();
});
it('does not expose the skill or open its combat command with insufficient mana',()=>{
 const m=setup(7);
 advanceAbilityPhase(m.state,'battle');
 expect(find(m)).toBeUndefined();
 expect(JSON.stringify(m.getPlayerView('p2'))).not.toContain(id);
 expect(m.state.players[0]!.mana).toBe(7);
});

it('quotes and charges an existing skill-zone cost aura, revalidating a stale command',()=>{
 const m=setup(10,2);
 advanceAbilityPhase(m.state,'battle');
 expect(cardManaCost(m.state,'chiron-s3')).toBe(10);
 const a=find(m)!;expect(a).toBeDefined();
 m.state.players[0]!.mana=9;
 expect(find(m)).toBeUndefined();
 expect(m.dispatchPlayerAction('p1',a).ok).toBe(false);
 expect(m.state.players[0]!.mana).toBe(9);
 expect(m.state.cards.find(c=>c.instanceId==='chiron-s3')!.zone).toBe('skill');
 m.state.players[0]!.mana=10;
 expect(m.dispatchPlayerAction('p1',find(m)!).ok).toBe(true);
 expect(m.state.players[0]!.mana).toBe(0);
});
it.each(['face','effect','nested'] as const)('rejects a source-cost formula outside a direct ability payment (%s)',path=>{
 const source=structuredClone(archive.cards.find((c:{id:string})=>c.id===id));
 const ref={formulaRef:'card.currentManaCost'}, a=source.abilities[1];
 if(path==='face')source.cardFace.cost=ref;
 if(path==='effect')a.effects.push({type:'pay_mana',amount:ref});
 if(path==='nested')a.cost[0].amount={formula:ref};
 const loaded=loadAuthoringJson({...archive,cards:[source]});
 expect(loaded.report.some(item=>item.reason.includes('direct amount of an ability pay_mana'))).toBe(true);
});
