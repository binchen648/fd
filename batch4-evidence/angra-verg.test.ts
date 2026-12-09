import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {calculateCardPower,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';

const raw=JSON.parse(readFileSync(new URL('./angra-verg.partial.json',import.meta.url),'utf8'));
const card=raw.cards[0];
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-angra-verg-test-only',persistenceScope:'batch4:angra-verg'};
const activate={type:'activate_ability',cardInstanceId:'verg',abilityId:'sc-angra-1.arm-for-battle-end'} as const;
function setup(mana:number,opponents:number){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening;delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=1;
 s.players.forEach((p,i)=>{p.mana=mana;p.locationId=i<=opponents?'shinto':'miyama_town'});
 s.players[0]!.servantCardId=raw.id;
 const loaded=loadAuthoringJson(raw);
 expect(loaded.report).toEqual([]);
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 for(const [instanceId,definitionId,zone] of [['verg',card.id,'skill'],['companion','basic.luck','hand']] as const){
  s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 }
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 const command=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>m.dispatchPlayerAction('p1',c);
 const must=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=command(c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true)};
 must({type:'skip_normal_move'});
 return {m,s,command,must};
}
function standardPair(must:ReturnType<typeof setup>['must']){
 must({type:'stage_attack_card',cardInstanceId:'verg'});
 must({type:'stage_attack_card',cardInstanceId:'companion'});
 must({type:'confirm_staged_attack'});
}

it('reveals on real face-up play and records the action declaration on the physical copy across restore',()=>{
 const {m,s,must}=setup(8,1);
 standardPair(must);
 expect(s.players[0]!.mana).toBe(6);
 expect(calculateCardPower(s,'verg').value).toBe(4);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(s.abilityRuntime!.cardState.verg.values?.angraArmedRound).toBeUndefined();
 must(activate);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 expect(restored.state.abilityRuntime!.cardState.verg.values?.angraArmedRound).toBe(restored.state.round.roundNumber);
 expect(restored.dispatchPlayerAction('p1',activate).ok).toBe(false);
});
it('staging does not reveal or arm the unplayed skill',()=>{
 const {s,must,command}=setup(8,1);
 must({type:'stage_attack_card',cardInstanceId:'verg'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 expect(command(activate).ok).toBe(false);
 expect(s.abilityRuntime!.cardState.verg?.values?.angraArmedRound).toBeUndefined();
});
