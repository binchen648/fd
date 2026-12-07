import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {isCardCloseForbidden} from '../packages/rules/src/ability/card-close-forbid';
const sasakiS1Id = 'servant.sasaki.skill.sc-sasaki-1';

function makeSasakiArchive() {
  return {
    schemaVersion: 'fd-card-authoring-v1',
    id: 'fixture.sasaki-s1',
    cards: [
      {
        id: sasakiS1Id,
        name: '一之太刀',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.sasaki' },
        cardFace: { cost: 5, basePower: 7, attributes: ['迅捷'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        abilities: [
          {
            id: 'sc-sasaki-1.combat-exchange',
            kind: 'phase_action',
            printedClause: '战斗阶段：关闭此牌，然后从手牌打出一张力量基础攻击。若如此，获得2点魔力且关闭一名交战玩家至多一张基础攻击。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            targets: [
              {
                id: 'hand_strength_basic',
                type: 'card_instance',
                scope: { owner: 'controller', zone: 'hand' },
                constraints: [
                  { type: 'not', condition: { type: 'not_card_type', cardType: 'basic_attack' } },
                  { type: 'has_attribute', attribute: '力量' },
                ],
                count: { min: 1, max: 1 },
              },
              {
                id: 'engaged_basic',
                type: 'card_instance',
                scope: { controller: 'engaged_opponents_same_battlefield', owner: 'any', zone: 'attack_area' },
                constraints: [
                  { type: 'not', condition: { type: 'not_card_type', cardType: 'basic_attack' } },
                ],
                count: { min: 0, max: 1 },
              },
            ],
            effects: [
              { type: 'close_source_card' },
              { type: 'play_selected_cards', target: 'hand_strength_basic' },
              { type: 'adjust_mana', owner: 'controller', amount: 2 },
              { type: 'close_cards', target: 'engaged_basic' },
            ],
            execution: { mode: 'automatic' },
          },
        ],
      },
      {
        id: 'basic.strength.cost2',
        name: '力量攻击',
        cardType: 'basic_attack',
        cardFace: { cost: 2, basePower: 4, attributes: ['力量'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        abilities: [],
      },
      {
        id: 'basic.agility.cost1',
        name: '迅捷攻击',
        cardType: 'basic_attack',
        cardFace: { cost: 1, basePower: 3, attributes: ['迅捷'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        abilities: [],
      },
    ],
  };
}

const wheelId='servant.boudica.skill.sc-boudica-1';
const pids=['p1','p2','p3','p4','p5','p6','p7'];
const compiled=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:compiled}));
async function deps(){
 return {...await import('../packages/rules/src/match-session'),...await import('../packages/rules/src/ability/interpreter'),
         ...await import('../packages/rules/src/ability/loader')};
}
it.each([
 ['servant.boudica','servant.shuten','servant.nero','servant.arthur','servant.sitonai','servant.chiron','servant.cu'],
 ['servant.boudica','servant.tristan','servant.iskandar','servant.vlad','servant.shuten','servant.nero','servant.arthur'],
])('starts and restores a compiled pilot with Boudica and six peers: %j',async (...ids)=>{
 const {createMatchSession,restoreMatchSession}=await deps();
 const m=createMatchSession({seed:20261205,startingServantIds:ids,humanPlayerIds:pids});
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 for(const id of ids){
  const p=restored.state.players.find(player=>player.servantCardId===id)!;
  expect(p).toBeDefined();
  const cards=restored.state.cards.filter(c=>c.ownerPlayerId===p.id);
  expect(cards.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(id+'.'))).toHaveLength(3);
  expect(cards.filter(c=>['deck','hand'].includes(c.zone))).toHaveLength(12);
 }
 const b=restored.state.players.find(p=>p.servantCardId==='servant.boudica')!;
 expect(restored.getPlayerView(pids.find(id=>id!==b.id)!).players.find(p=>p.id===b.id)?.servantPackage).toBeUndefined();
});

it.each(['active','closed','face-down'] as const)('rejects opposing close only while Boudica Wheel is actually active (%s)',async mode=>{
 const {createMatchSession,loadAuthoringJson,initializeAbilityRuntime,initializeActionTurns}=await deps();
 const restorePackKind='trusted_authoring_fixture' as const;
 let m=createMatchSession({seed:20261205,restorePackKind,humanPlayerIds:pids,
  startingServantIds:['servant.shuten','servant.boudica','servant.nero','servant.arthur','servant.sitonai','servant.chiron','servant.cu']});
 let state=m.state;
 const pack=state.abilityRuntime!.pack;
 const loaded=loadAuthoringJson(makeSasakiArchive());expect(loaded.report).toEqual([]);
 for(const p of state.players){
  p.mana=20;
  if(p.id==='p1'||p.id==='p2')p.locationId='miyama_town'; else delete p.locationId;
 }
 state.round={...state.round,roundNumber:1,activePhase:'action',prioritySeat:1};
 const flags=(state as unknown as {modeState?:Record<string,unknown>}).modeState;delete flags?.roundOpening;delete flags?.matchReveal;state.eventPlacements=[];state.currentSituationModifiers=[];
 state.cards=[];
 const add=(instanceId:string,definitionId:string,ownerPlayerId:string,zone:'skill'|'hand'|'attack_area')=>state.cards.push(
  {instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 add('sasaki',sasakiS1Id,'p1','attack_area');add('sasaki-strength','basic.strength.cost2','p1','hand');
 add('wheel',wheelId,'p2','skill');add('guarded','basic.strength.3','p2','hand');
 delete state.abilityRuntime;initializeAbilityRuntime(state,{...pack,cards:{...pack.cards,...loaded.cards}});
 // Inject Sasaki's already-active source; Boudica and the protected attack are actually paid and played.
 state.abilityRuntime!.cardState.sasaki={active:true,faceDown:false,playedRound:1};
 initializeActionTurns(state);
 for(const [p,first,second,seat] of [['p2','wheel','guarded',2]] as const){
  state.round.prioritySeat=seat;
  for(const action of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:first},
    {type:'stage_attack_card',cardInstanceId:second},{type:'confirm_staged_attack'}] as const){
    const result=m.dispatchPlayerAction(p,action);expect(result.ok,JSON.stringify({p,action,rejection:result.rejection,round:state.round,legal:m.getPlayerView(p).legalActions})).toBe(true);
  }
 }
 state.round.activePhase='battle';state.round.prioritySeat=1;
 if(mode==='closed')state.abilityRuntime!.cardState.wheel!.active=false;
 if(mode==='face-down')state.abilityRuntime!.cardState.wheel!.faceDown=true;

 expect(isCardCloseForbidden(state,'guarded','p1')).toBe(mode==='active');
 expect(isCardCloseForbidden(state,'guarded','p2')).toBe(false);
 expect(isCardCloseForbidden(state,'guarded')).toBe(false);
 expect(isCardCloseForbidden(state,'sasaki','p2')).toBe(false);
 const send=(action:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction('p1',action);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 };
 send({type:'activate_ability',cardInstanceId:'sasaki',abilityId:'sc-sasaki-1.combat-exchange'});
 send({type:'choose_target',decisionId:m.getPlayerView('p1').pendingDecision!.id,selectedIds:['sasaki-strength']});
 expect(state.abilityRuntime!.cardState.sasaki?.active).toBe(false);
 const pending=m.getPlayerView('p1').pendingDecision;
 if(mode==='active'){
  expect(pending?.candidates??[]).not.toContain('guarded');
  expect(state.abilityRuntime!.cardState.guarded?.active).toBe(true);
 }else{
  expect(pending?.candidates).toContain('guarded');
  send({type:'choose_target',decisionId:pending!.id,selectedIds:['guarded']});
  expect(state.abilityRuntime!.cardState.guarded?.active).toBe(false);
 }
});
