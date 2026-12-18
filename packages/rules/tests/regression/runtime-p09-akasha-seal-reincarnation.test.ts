import { expect, it } from 'vitest';
import { createPostOpeningSession, dispatch, humans } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { akashaHasVessel } from '../../src/ability/akasha-vessel-base';
import { restoreMatchSession } from '../../src/match-session';

const auth={persistenceSecret:'p09-akasha-seal-test',persistenceScope:'p09-akasha-seal'};

it.each([true,false])('counts actual ordinary-seal victory VP toward the next reincarnation: %s', paid=>{
  // CHM master-akasha/01–03: all VP earned as the current vessel; Roa doubles that count only on reincarnation.
  const table=createPostOpeningSession({...auth,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.akasha','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.saber','servant.kintoki','servant.achilles','servant.drake','servant.ereshkigal','servant.tomoe','servant.artoria-alt']});
  const s=table.state;
  const actor=s.players.find(p=>p.masterCardId==='master.akasha')!.id;
  const rival=s.players.find(p=>p.servantCardId==='servant.kintoki')!.id;
  const seal=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.akasha.command-spell')!.instanceId;
  const player=(id:string)=>s.players.find(p=>p.id===id)!;
  const action=(round:number)=>{
    s.eventPlacements=[];s.currentSituationModifiers=[];
    s.modeState={...s.modeState,terrainAssignments:{},closedLocations:[],cardPlayForbids:[]};
    for(const p of s.players){
      p.mana=12;
      p.locationId=p.id===actor||p.id===rival?'miyama_town':'magic_workshop';
    }
    advanceAbilityPhase(s,'action',round);
  };
  const pair=(who:string,ids:readonly [string,string],darkSecond:boolean)=>{
    const cards:string[]=[];
    for(const id of ids){
      const c=s.cards.find(c=>c.ownerPlayerId===who&&c.definitionId===id&&
        ['hand','deck','discard'].includes(c.zone)&&!cards.includes(c.instanceId))!;
      expect(c,id).toBeDefined();
      c.zone='hand';
      c.visibility={scope:'owner_only',ownerPlayerId:who};
      cards.push(c.instanceId);
    }
    s.round.prioritySeat=player(who).seat;
    dispatch(table,who,{type:'skip_normal_move'});
    dispatch(table,who,{type:'stage_attack_card',cardInstanceId:cards[0]!});
    dispatch(table,who,{type:'stage_attack_card',cardInstanceId:cards[1]!,...(darkSecond?{faceDown:true}:{})});
    dispatch(table,who,{type:'confirm_staged_attack'});
  };
  const battle=()=>{
    advanceAbilityPhase(s,'battle',s.round.roundNumber);
    (table as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  };
  expect(akashaHasVessel(s,actor,1)).toBe(true);
  action(1);
  s.round.prioritySeat=player(actor).seat;
  if(paid) for(let i=0;i<2;i++) dispatch(table,actor,{type:'activate_ability',cardInstanceId:seal,abilityId:'command-spell.power-victory'});
  pair(actor,['card.cardb2','card.cardb1'],true);
  pair(rival,[paid?'card.cardb5':'card.cardb2','card.cardq2'],true);
  battle();
  const receipts=s.abilityRuntime!.events.filter(e=>e.type==='command_spell_victory_reward'&&e.playerId===actor);
  expect(receipts).toHaveLength(paid?2:0);
  for(const receipt of receipts) expect(receipt).toMatchObject({delta:2,resource:'victory_points',sourceCardId:seal});
  expect(player(actor).vp).toBe(paid?7:3);
  action(2);
  pair(actor,['card.cardb1','card.carda1'],true);
  pair(rival,['card.cardb5','card.cardb5'],false);
  battle();
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[actor]?.['akasha.vessel-cycle:pendingRound']).toBe(3);
  const saved=restoreMatchSession(table.serializeSession(),auth);
  advanceAbilityPhase(saved.state,'round_start',3);
  expect(akashaHasVessel(saved.state,actor,paid?3:2)).toBe(true);
});
