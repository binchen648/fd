import { expect,it } from 'vitest';
import { loadAuthoringJson } from '../packages/rules/src/ability/loader';
import { supportsBattlefieldPlacement } from '../packages/rules/src/ability/battlefield-placement';
import { initializeAbilityRuntime,initializeActionTurns } from '../packages/rules/src/ability/interpreter';
import { createMatchSession } from '../packages/rules/src/match-session';

const owner='servant.gilles',id=owner+'.skill.sc-gilles-np';
const reveal={id:'sc-gilles-np.reveal',kind:'declaration_reveal',
 activation:{trigger:'on_use_declared',requiresSourceState:'active'},
 effects:[{type:'reveal_information',subject:'controller.servant',scope:'servant_package'}],execution:{mode:'automatic'}};
const place={type:'move_card',target:'this_card',to:{zone:'field',owner:'controller'},
 placement:{kind:'battlefield_effect',location:'controller.location',effectsFrom:'card_definition',emitPlayEvents:false}};
const close={type:'close_source_card'};
function loadFixture(abilities:unknown[]){
 return loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',archiveType:'servant_skill_card_archive',id:owner,name:'吉尔·德·雷',class:'Caster',
  cards:[{id,name:'螺湮城教本',cardType:'servant_skill',owner:{type:'servant',id:owner},
  cardFace:{typeLabel:'力量/宝具',attributes:['力量','宝具'],cost:8,basePower:8},
  playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[{type:'skill_zone_mana_at_least',value:8}],
  abilities}]});
}
const onPlay={id:'fixture.gilles-sea.place',kind:'forced_trigger',
 activation:{trigger:'on_card_played',requiresSourceState:'active'},effects:[place],execution:{mode:'automatic'}};

it('the proven reveal field marks a normally paid face-up Sea Demon play without pretending to implement its remaining text',()=>{
 const loaded=loadFixture([reveal]);expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players[0]!.servantCardId=owner;s.players[0]!.mana=12;s.players[0]!.locationId='shinto';
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['hand','skill','field','attack_area'].includes(c.zone));
 s.cards.push({instanceId:'sea',definitionId:id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
 {instanceId:'pair',definitionId:'basic.luck',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards},characters:{...pack.characters,...loaded.characters}});
 initializeActionTurns(s);
 const act=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction('p1',c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 act({type:'skip_normal_move'});act({type:'stage_attack_card',cardInstanceId:'sea'});act({type:'stage_attack_card',cardInstanceId:'pair'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 act({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(s.abilityRuntime!.cardState.sea?.paidManaOnPlay).toBe(8);
});

it('the existing placement gateway does not qualify a Sea Demon played-to-place / same-battle loss lifecycle',()=>{
 const card={cardType:'servant_skill',abilities:[reveal,onPlay,
  {id:'fixture.gilles-sea.loss',kind:'forced_trigger',activation:{trigger:'after_controller_loses_battle',requiresSourceState:'active'},
   effects:[close],execution:{mode:'automatic'}}]};
 expect(supportsBattlefieldPlacement(card)).toBe(false);
 // A phase action used by the existing anchor template is not the card's mandatory on-play decision.
 const phasePlacement={...onPlay,kind:'phase_action',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'}};
 expect(supportsBattlefieldPlacement({...card,abilities:[reveal,phasePlacement,card.abilities[2]]})).toBe(false);
});
