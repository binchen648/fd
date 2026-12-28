import { expect,it } from 'vitest';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createPostOpeningSession,humans } from '../acceptance/seven-roster-test-helpers';
import { cardBattleEnvironment } from '../../src/core/combat-resolver';
import { grantMana,loseMana } from '../../src/core/rule-overrides';
import type { GameState } from '../../src/schema/game';

it('committed next-round situation obligation suppresses only positive situation mana and effective power',()=>{
  const room=createPostOpeningSession({seed:73,humanPlayerIds:humans,preserveRosterOrder:true});
  const s=room.state;
  // Bounded shared-consumer fixture: represent an already established fact. Native
  // source acceptance and authenticated recovery are separately exercised below.
  const mode=(s as GameState&{modeState:Record<string,unknown>}).modeState;
  mode.nextRoundSituationBenefitSuppressions=[{round:1,sourceCardId:'source',sourceDefinitionId:'definition',abilityId:'ability',controllerId:'p1',targetPlayerIds:['p2'],battlefieldId:'miyama_town'}];
  for(const p of s.players){p.locationId='miyama_town';p.mana=2;}
  s.eventPlacements=[];s.currentSituationModifiers=[{sourceId:'situation.furious',targetTag:'力量',value:2},{sourceId:'situation.test-negative',targetTag:'力量',value:-1}];
  s.round.roundNumber=1;
  expect(grantMana(s,'p2',2,{source:'situation'}).actualAmount).toBe(2);
  s.round.roundNumber=2;
  expect(grantMana(s,'p2',2,{source:'situation'}).actualAmount).toBe(0);
  expect(grantMana(s,'p2',2,{source:'event'}).actualAmount).toBe(2);
  expect(grantMana(s,'p2',1,{source:'generic'}).actualAmount).toBe(1);
  expect(grantMana(s,'p3',2,{source:'situation'}).actualAmount).toBe(2);
  const before=s.players.find(p=>p.id==='p2')!.mana;
  loseMana(s,'p2',1);expect(s.players.find(p=>p.id==='p2')!.mana).toBe(before-1);
  const attack=(id:string)=>s.cards.find(c=>c.ownerPlayerId===id&&c.zone==='hand')!.instanceId;
  const rows=(id:string)=>cardBattleEnvironment(s,'miyama_town',id,attack(id),['力量']).rows.filter(x=>x.source==='situation').map(x=>x.value);
  expect(rows('p2')).toEqual([-1]);expect(rows('p3')).toEqual([2,-1]);
  // The public existing reversal transforms environmental contributions first.
  mode.reversedModifierLocations=[{locationId:'miyama_town'}];
  expect(rows('p2')).toEqual([-2]);expect(rows('p3')).toEqual([-2,1]);
  s.round.roundNumber=3;
  expect(grantMana(s,'p2',2,{source:'situation'}).actualAmount).toBe(2);
});

it('the Soul Crush authored opcode is native to the exact Seventh Scripture capability',()=>{
  const ability={id:'ciel.soul-crush',kind:'phase_action',printedClause:'粉碎灵魂-战斗阶段：你的交战对手若未控制【幸运】，其下回合无法从局势牌获得魔力和威力加成。',
    activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},conditions:[],targets:[],cost:[],
    effects:[{type:'suppress_situation_benefits_next_round'}],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},
    limit:{type:'per_round',uses:1,scope:'this_card'},visibility:{},execution:{mode:'automatic',allowedOperations:[]}};
  const raw={schemaVersion:'fd-card-authoring-v1',id:'master.ciel',cards:[{id:'master.ciel.skill.s3',name:'第七圣典',cardType:'master_skill',
    owner:{type:'master',id:'master.ciel'},printedText:ability.printedClause,cardFace:{basePower:7,cost:3,attributes:['力量']},
    playTiming:{phase:'action',window:'controller_play_card_window',role:'regular_attack'},playRequirements:[],abilities:[ability]}]};
  expect(loadAuthoringJson(raw).report).toEqual([]);
  for(const change of [
    (a:typeof raw)=>{a.cards[0]!.id='master.ciel.skill.fake';},
    (a:typeof raw)=>{a.cards[0]!.abilities[0]!.id='ciel.ascension.granted-soul-crush';},
    (a:typeof raw)=>{Object.assign(a.cards[0]!.abilities[0]!.effects[0]!,{roundsAfterCurrent:2});},
    (a:typeof raw)=>{a.cards[0]!.abilities[0]!.activation.phase='action';},
  ]){const bad=structuredClone(raw);change(bad);expect(loadAuthoringJson(bad).report.some(x=>x.status==='unsupported')).toBe(true);}
});
