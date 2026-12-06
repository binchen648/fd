
import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {executeResolution} from '../packages/rules/src/ability/resolution-dataflow';
import {processAbilityEvent} from '../packages/rules/src/ability/interpreter';
const pilots=['servant.arthur','servant.tristan','servant.vlad','servant.iskandar','servant.cu','servant.chiron','servant.sitonai'];
async function setup() {
 const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
 vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 const m=createMatchSession({seed:20261205,startingServantIds:pilots,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 return {m,restoreMatchSession};
}
it('starts and restores all seven verified pilot choices in the same compiled match',async()=>{
 const {m,restoreMatchSession}=await setup();
 const restored=restoreMatchSession(m.serializeSession());
 for(const id of pilots){
  const p=restored.state.players.find(p=>p.servantCardId===id)!;
  const cards=restored.state.cards.filter(c=>c.ownerPlayerId===p.id);
  expect(cards.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(id+'.'))).toHaveLength(3);
  expect(cards.filter(c=>['deck','hand'].includes(c.zone))).toHaveLength(12);
  const other=restored.state.players.find(q=>q.id!==p.id)!;
  expect(restored.getPlayerView(other.id).players.find(q=>q.id===p.id)?.servantPackage).toBeUndefined();
 }
});
it('blocks typed and native declarations only while Wind King is active, without retracting a reveal',async()=>{
 const {m}=await setup();
 const s=m.state, p=s.players.find(p=>p.servantCardId==='servant.arthur')!, id=p.id;
 const skill=(end:string)=>s.cards.find(c=>c.ownerPlayerId===id&&c.definitionId.endsWith(end))!;
 const sword=skill('.sc-arthur-1'), wind=skill('.sc-arthur-2');
 wind.zone='attack_area';wind.visibility={scope:'public'};
 s.abilityRuntime!.cardState[wind.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const typed=(state:typeof s)=>executeResolution({state,controllerId:id,sourceCardId:sword.instanceId,abilityId:'fixture.typed-reveal',effects:[{type:'reveal_servant_package',id:'reveal'}],resolutionId:'typed-reveal',causationId:'test'});
 expect(typed(s).results[0]).toMatchObject({status:'no_op',payload:{revealedCount:0}});
 const declare=(idSuffix:string)=>processAbilityEvent(m.state,{id:'declare-'+idSuffix,type:'on_use_declared',playerId:id,
    sourceCardId:sword.instanceId,playedCards:[{instanceId:sword.instanceId,controllerId:id,cardType:'servant_skill',faceDown:false}]});
 declare('locked');
 expect(m.state.abilityRuntime!.revealedServants).not.toContain(id);
 expect(m.state.abilityRuntime!.events.some(e=>e.type==='servant_package_revealed'&&e.playerId===id)).toBe(false);
 const other=m.state.players.find(q=>q.id!==id)!;
 expect(m.getPlayerView(other.id).players.find(q=>q.id===id)?.servantPackage).toBeUndefined();
 m.state.abilityRuntime!.cardState[wind.instanceId]!.active=false;
 const open=typed(m.state);
 expect(open.results[0]).toMatchObject({status:'applied',payload:{revealedCount:1}});
 declare('open');
 expect(m.state.abilityRuntime!.revealedServants).toContain(id);
 open.nextState.abilityRuntime!.cardState[wind.instanceId]!.active=true;
 expect(typed(open.nextState).nextState.abilityRuntime!.revealedServants).toContain(id);
});
