import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {initializeActionTurns,initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
const library=JSON.parse(readFileSync('batch4-evidence/out-angra/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));

it('starts Angra from the compiled isolated roster, creates three Avenger copies, and recovers one without moving the others',async()=>{
 const api=await import('../packages/rules/src/match-session');
 const humanPlayerIds=['p1','p2','p3','p4','p5','p6','p7'];
 const hero='servant.angra';
 const session=api.createMatchSession({seed:20261206,
   startingServantIds:[hero,'servant.enkidu','servant.mordred','servant.atalanta','servant.gil','servant.robin','servant.boudica'],humanPlayerIds});
 const s=session.state,p=s.players.find(p=>p.servantCardId===hero)!;
 const owned=s.cards.filter(c=>c.ownerPlayerId===p.id);
 const deck=owned.filter(c=>['deck','hand'].includes(c.zone));
 expect(deck).toHaveLength(12);
 const skills=owned.filter(c=>c.zone==='skill' && c.definitionId.startsWith(hero+'.skill.'));
 expect(skills).toHaveLength(3);
 const clones=deck.filter(c=>c.definitionId==='card.x-avenger');
 expect(clones).toHaveLength(3);
 expect(new Set(clones.map(c=>c.instanceId)).size).toBe(3);
 const [discarded,...kept]=clones;
 const binding=skills.find(c=>c.definitionId.endsWith('sc-angra-2'))!;
 const companion=deck.find(c=>c.definitionId==='card.cardb1')!;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening;delete mode.matchReveal;
 s.round.activePhase='action';s.round.prioritySeat=p.seat;s.round.startingSeat=p.seat;
 for(const o of s.players){o.mana=8;o.locationId=o.id===p.id?'shinto':'miyama_town';}
 s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const c of deck){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:p.id};}
 discarded!.zone='discard';companion.zone='hand';
 const pack=s.abilityRuntime!.pack;delete s.abilityRuntime;
 initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 const must=(c:Parameters<typeof session.dispatchPlayerAction>[1])=>{
  const a=session.dispatchPlayerAction(p.id,c);expect(a.ok,JSON.stringify(a.rejection)).toBe(true);
 };
 must({type:'skip_normal_move'});
 must({type:'stage_attack_card',cardInstanceId:binding.instanceId});
 must({type:'stage_attack_card',cardInstanceId:companion.instanceId});
 must({type:'confirm_staged_attack'});
 must({type:'activate_ability',cardInstanceId:binding.instanceId,abilityId:'sc-angra-2.eternal-binding'});
 const restored=api.restoreMatchSession(session.serializeSession());
 expect(restored.state.cards.find(c=>c.instanceId===discarded!.instanceId)?.zone).toBe('hand');
 expect(kept.every(x=>restored.state.cards.find(c=>c.instanceId===x.instanceId)?.zone==='deck')).toBe(true);
 expect(restored.state.players.find(o=>o.id===p.id)?.mana).toBeLessThan(8);
});
