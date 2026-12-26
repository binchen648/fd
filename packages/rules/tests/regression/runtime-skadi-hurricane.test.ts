import {describe,expect,it} from 'vitest';
import castle from '../fixtures/b21-skadi.json';
import {createMatchSession,MatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns,projectAbilityState,resolveEffect} from '../../src/ability/interpreter';
import {availableSkadiRunes,claimSkadiRuneUse,hasSkadiRuneUse,skadiRuneUnused} from '../../src/ability/skadi-rune-use';
import {loadAuthoringJson} from '../../src/ability/loader';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {terrainBonusAt} from '../../src/core/terrain-advantage';
import {createSeededGameState} from '../../src/tools/seeded-state';

const S1='servant.skadi.skill.sc-skadi-1', ACTION='sc-skadi-1.staged-rune-choice', S3='servant.skadi.skill.sc-skadi-3';
const PRINT='被动/行动阶段：花费3点魔力，分别选择你本回合打出的2张基础攻击的一种属性，根据其属性组合获得【原初之卢恩】的相应效果。';
const THORN='sc-skadi-1.staged-death-thorn-settle';
const marker='p1-'+S1, castleId='skadi-hurricane-'+S3, rivalId='rival-hidden-attack';
const options={humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3'] as string[],restorePackKind:'trusted_authoring_fixture',persistenceSecret:'skadi-hurricane-native-private'} as const;
const restore=(r:MatchSession)=>restoreMatchSession(r.serializeSession(),options);
const mana=(r:MatchSession)=>r.state.players[0]!.mana;
function setup(noExtra=false, journey=false, requested?:readonly [string,string]){
  const pack=loadAuthoringJson({...castle,cards:[...castle.cards,
    {id:S1,name:'大神的睿智',cardType:'servant_skill',owner:{type:'servant',id:'servant.skadi'},cardFace:{typeLabel:'能力',attributes:[]},playTiming:{mode:'ability_only'},
      abilities:[...[ACTION,'sc-skadi-1.staged-far-journey'].map(id=>({id,sourceEligibility:{kind:'native_skill_or_active'},kind:'phase_action',printedClause:PRINT,activation:{phase:'action',opens:'controller_action_window'},
      conditions:[],targets:[],effects:[],execution:{mode:'automatic',allowedOperations:[]}})),{id:THORN,sourceEligibility:{kind:'native_skill_or_active'},kind:'phase_action',printedClause:'迅捷和特殊属性-死棘 - 战斗阶段：如果与你同一战场的有且仅有一名交战对手，使其【败北】。',activation:{phase:'combat',opens:'controller_combat_action_window'},conditions:[],targets:[{id:'lone_opponent',type:'player',selector:'engaged_opponents_same_battlefield',selection:'all',count:{min:1,max:1}}],effects:[{type:'apply_defeat_status',targetRef:'lone_opponent'}],execution:{mode:'automatic',allowedOperations:[]}}]}]});
  expect(pack.report).toEqual([]);
  pack.cards[S1]={...pack.cards[S1]!,initialZone:'skill',ownerId:'servant.skadi'};
  pack.characters={...pack.characters,'servant.skadi':{id:'servant.skadi',name:'Skadi',class:'Caster',kind:'servant',cardIds:[S1,S3],publicInformation:{}}};
  // Pin a real roster and its assigned Skadi seat; unrelated new starters cannot alter this test's deck.
  const deck=createMatchSession({...options,seed:20261205,startingServantIds:[
    'servant.skadi','servant.artoriac','servant.artoria-alt','servant.achilles','servant.drake','servant.euryale','servant.tomoe',
  ]}).state;
  const owner=deck.players.find(p=>p.servantCardId==='servant.skadi')!.id;
  const outsider=deck.players.find(p=>p.servantCardId==='servant.artoriac')!.id;
  const defs=deck.abilityRuntime!.pack.cards;
  const owned=deck.cards.filter(c=>c.ownerPlayerId===owner&&defs[c.definitionId]?.cardType==='basic_attack'&&c.definitionId!=='basic.preparation');
  const agility=owned.find(c=>getEffectiveCardAttributes(deck,c.instanceId).includes(requested?.[0]??'迅捷'))!;
  const magic=owned.find(c=>c.instanceId!==agility?.instanceId&&getEffectiveCardAttributes(deck,c.instanceId).includes(requested?.[1]??(journey?'迅捷':'魔术')))!;
  expect(agility).toBeDefined(); expect(magic).toBeDefined();
  const hand=owned.find(c=>c.instanceId!==agility.instanceId && c.instanceId!==magic.instanceId)!;
  const rival=deck.cards.find(c=>c.ownerPlayerId===outsider&&defs[c.definitionId]?.cardType==='basic_attack')!;
  const cards=structuredClone([agility,magic,...(!noExtra?[hand]:[]),rival]);
  for(const c of cards){
    pack.cards[c.definitionId]=defs[c.definitionId]!;
    c.ownerPlayerId=c.controllerPlayerId=c.ownerPlayerId===owner?'p1':'p2';
    c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:c.ownerPlayerId};
  }
  cards[cards.length-1]!.instanceId=rivalId;
  const r=new MatchSession(options,false),s=createSeededGameState({activeSeats:[1,2,3]});
  r.state=s;s.round.activePhase='action';s.round.prioritySeat=1;s.players[0]!.servantCardId='servant.skadi';
  s.players[0]!.mana=28;s.players[0]!.locationId='miyama_town';s.players[1]!.locationId='miyama_town';s.players[2]!.locationId='shinto';
  s.cards=[...cards,{instanceId:marker,definitionId:S1,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}}];
  if(!noExtra)s.cards.push({instanceId:castleId,definitionId:S3,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  initializeAbilityRuntime(s,pack);initializeActionTurns(s);
  const ids=[agility.instanceId,magic.instanceId];
  expect(r.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
  return {r,ids,handId:hand.instanceId};
}
function playPair(r:MatchSession,ids:string[],dark=false){
  for(const [i,cardInstanceId] of ids.entries()){
    const a=r.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId,faceDown:dark&&i===0});
    expect(a.ok,JSON.stringify(a.rejection)).toBe(true);
  }
  expect(r.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
}
const launch=(r:MatchSession,actor='p1')=>r.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:marker,abilityId:ACTION});
const pending=(r:MatchSession)=>r.state.abilityRuntime!.pendingDecision!;
const choose=(r:MatchSession,selectedIds:string[],actor='p1',decisionId=pending(r).id)=>r.dispatchPlayerAction(actor,{type:'choose_target',decisionId,selectedIds});
const card=(r:MatchSession,id:string)=>r.state.cards.find(c=>c.instanceId===id)!;

describe('Skadi exact staged Hurricane replay',()=>{
  it.each(['hand dark','skill face-up'] as const)('native effect plays an owned %s attack without ordinary quota or duplicate payment',route=>{
    let {r,ids,handId}=setup();
    expect(launch(r).ok).toBe(false);
    playPair(r,ids);
    const initial=mana(r);
    const beforeCount=r.state.abilityRuntime!.playCounters!.attacksDeclaredByPlayer.p1;
    expect(launch(r,'p2').ok).toBe(false);
    const old=r.getState();
    expect(r.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:marker,abilityId:'sc-skadi-1.staged-far-journey'}).ok).toBe(false);
    expect(r.getState()).toEqual(old);
    expect(launch(r).ok).toBe(true);
    r=restore(r);
    const input=pending(r).id;
    const before=r.getState();
    expect(choose(r,[ids[0]!,ids[0]!]).ok).toBe(false);
    expect(choose(r,ids,'p2').ok).toBe(false);
    expect(r.getState()).toEqual(before);
    expect(choose(r,[...ids].reverse()).ok).toBe(true);
    expect(mana(r)).toBe(initial-3);
    r=restore(r);
    expect(hasSkadiRuneUse(r.state.abilityRuntime!.abilityUsage,r.state.round.roundNumber,'p1','hurricane')).toBe(true);
    expect(skadiRuneUnused(r.state.abilityRuntime!.abilityUsage,r.state.round.roundNumber,'p1')).toBe(false);
    expect(pending(r).candidates).toEqual(expect.arrayContaining([handId,castleId]));
    expect(pending(r).candidates).not.toContain(rivalId);
    expect(pending(r).candidates).not.toContain(marker);
    expect(choose(r,ids,'p1',input).ok).toBe(false);
    expect(choose(r,[rivalId]).ok).toBe(false);
    for(const viewer of ['p2','p3','spectator']){
      const view=projectAbilityState(r.state,viewer);
      expect(view.pendingDecision).toBeUndefined();
      expect(JSON.stringify(view)).not.toContain(handId);
      expect(JSON.stringify(view)).not.toContain(castleId);
    }
    const isHand=route==='hand dark', target=isHand?handId:castleId;
    expect(choose(r,[target]).ok).toBe(true);
    r=restore(r);
    const face=pending(r);
    expect(face.candidates).toEqual(isHand?['明置','暗置']:['明置']);
    if(!isHand)expect(choose(r,['暗置']).ok).toBe(false);
    expect(mana(r)).toBe(initial-3);
    const final=choose(r,[isHand?'暗置':'明置']);
    expect(final.ok,JSON.stringify(final.rejection)).toBe(true);
    expect(choose(r,['明置'],'p1',face.id).ok).toBe(false);
    r=restore(r);
    expect(card(r,target).zone).toBe('attack_area');
    expect(card(r,target).ownerPlayerId).toBe('p1');
    expect(mana(r)).toBe(initial-3-(isHand?0:10));
    expect(r.state.abilityRuntime!.cardState[target]).toMatchObject({faceDown:isHand,active:!isHand,paidManaOnPlay:isHand?0:10});
    expect(r.state.abilityRuntime!.playCounters!.attacksDeclaredByPlayer.p1).toBe(beforeCount);
    expect(launch(r).ok).toBe(false);
    // Even another exact physical source cannot create a second S1 surface in this same round.
    r.state.cards.push({...card(r,marker),instanceId:'duplicate-wisdom-source'});
    expect(r.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'duplicate-wisdom-source',abilityId:ACTION}).ok).toBe(false);
    if(isHand)expect(JSON.stringify(projectAbilityState(r.state,'p2'))).not.toContain(target);
  });
  it('uses the same paid S1 action for Far Journey and restores the engaged native movement without double payment',()=>{
    let {r,ids}=setup(true,true);
    r.state.ruleOverrides={...r.state.ruleOverrides,engagedPlayerIds:['p1','p2']};
    playPair(r,ids);
    const initial=mana(r);
    expect(launch(r).ok).toBe(true);
    r=restore(r);
    const pairId=pending(r).id;
    expect(choose(r,ids).ok).toBe(true);
    expect(mana(r)).toBe(initial-3);
    r=restore(r);
    const route=pending(r);
    expect(route.target.id).toBe('skadi_rune_destination');
    expect(route.candidates).toContain('magic_workshop');
    expect(route.candidates).not.toContain('miyama_town');
    expect(hasSkadiRuneUse(r.state.abilityRuntime!.abilityUsage,r.state.round.roundNumber,'p1','far-journey')).toBe(true);
    expect(hasSkadiRuneUse(r.state.abilityRuntime!.abilityUsage,r.state.round.roundNumber,'p1','hurricane')).toBe(false);
    expect(projectAbilityState(r.state,'p2').pendingDecision).toBeUndefined();
    expect(choose(r,ids,'p1',pairId).ok).toBe(false);
    expect(choose(r,['miyama_town']).ok).toBe(false);
    expect(choose(r,['magic_workshop'],'p2').ok).toBe(false);
    expect(choose(r,['magic_workshop']).ok).toBe(true);
    r=restore(r);
    expect(r.state.players[0]!.locationId).toBe('magic_workshop');
    expect(mana(r)).toBe(initial-3);
    expect(launch(r).ok).toBe(false);
  });

  it.each([
    ['冰冻','魔术','魔术','freeze'],['秘仪','魔术','特殊','mystic'],['启明','特殊','特殊','enlightenment'],
  ] as const)('resolves printed %s through the same paid S1 action and signed game state',(_label,first,second,rune)=>{
    let {r,ids}=setup(true,false,[first,second]);
    playPair(r,ids);
    const initial=mana(r);
    r.state.players[1]!.mana=1;
    const remote=r.state.players[2]!.mana;
    const vp=r.state.players[0]!.vp;
    const ownTerrain=terrainBonusAt(r.state,'miyama_town','p1',0);
    const otherTerrain=terrainBonusAt(r.state,'miyama_town','p2',0);
    expect(launch(r).ok).toBe(true);
    r=restore(r);
    expect(choose(r,ids).ok).toBe(true);
    r=restore(r);
    expect(pending(r)).toBeUndefined();
    expect(mana(r)).toBe(initial-3);
    expect(launch(r).ok).toBe(false);
    if(rune==='freeze'){
      expect(r.state.players[1]!.mana).toBe(0);
      expect(r.state.players[2]!.mana).toBe(remote);
    } else if(rune==='mystic'){
      expect(ownTerrain).toBeGreaterThan(0);
      expect(terrainBonusAt(r.state,'miyama_town','p1',0)).toBe(ownTerrain! * 3);
      expect(terrainBonusAt(r.state,'miyama_town','p2',0)).toBe(otherTerrain);
      advanceAbilityPhase(r.state,'action',r.state.round.roundNumber+1);
      expect(terrainBonusAt(r.state,'miyama_town','p1',0)).toBe(ownTerrain);
    } else expect(r.state.players[0]!.vp).toBe(vp+4);
  });

  it('stages Death Thorn during action, settles once at combat priority only with exactly one engaged opponent',()=>{
    let {r,ids}=setup(true,false,['迅捷','特殊']);
    const thorn=(r:MatchSession,actor='p1')=>r.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:marker,abilityId:THORN});
    playPair(r,ids);
    const initial=mana(r);
    expect(thorn(r).ok).toBe(false);
    expect(launch(r).ok).toBe(true);
    expect(choose(r,ids).ok).toBe(true);
    expect(r.state.abilityRuntime!.effectDefeats??[]).toEqual([]);
    expect(mana(r)).toBe(initial-3);
    expect(thorn(r).ok).toBe(false);
    r=restore(r);
    advanceAbilityPhase(r.state,'battle');
    r.state.players[2]!.locationId='miyama_town';
    expect(thorn(r).ok).toBe(false);
    r.state.players[2]!.locationId='shinto';
    expect(thorn(r,'p2').ok).toBe(false);
    expect(thorn(r).ok).toBe(true);
    expect(mana(r)).toBe(initial-3);
    r=restore(r);
    expect(r.state.abilityRuntime!.effectDefeats?.flatMap(e=>e.targetPlayerIds)).toEqual(['p2']);
    expect(r.state.players[1]!.status).toBe('active');
    expect(thorn(r).ok).toBe(false);
    r.state.cards.push({...card(r,marker),instanceId:'duplicate-thorn-source'});
    expect(r.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'duplicate-thorn-source',abilityId:THORN}).ok).toBe(false);
  });

  it('selects a genuinely played then closed basic and keeps the private choice out of opponent projections',()=>{
    let {r,ids}=setup(true,true);
    playPair(r,ids);
    const before=mana(r);
    const closed=ids[0]!;
    resolveEffect(r.state,{controllerId:'p1',sourceCardId:marker,abilityId:ACTION,variables:{},selections:{}},
      {type:'close_cards',selection:'all',cardIds:[card(r,closed).definitionId]});
    expect(r.state.abilityRuntime!.cardState[closed]).toMatchObject({active:false,faceDown:true});
    expect(r.state.abilityRuntime!.events.some(e=>e.type==='attack_closed'&&e.sourceCardId===closed)).toBe(true);
    expect(launch(r).ok).toBe(true);
    expect(pending(r).candidates).toEqual(expect.arrayContaining(ids));
    r=restore(r);
    for(const actor of ['p2','spectator']){
      const view=projectAbilityState(r.state,actor);
      expect(view.pendingDecision).toBeUndefined();
      expect(view.cards.find(c=>c.instanceId===closed)).toBeUndefined();
    }
    expect(choose(r,ids).ok).toBe(true);
    expect(hasSkadiRuneUse(r.state.abilityRuntime!.abilityUsage,r.state.round.roundNumber,'p1','far-journey')).toBe(true);
    expect(mana(r)).toBe(before-3);
  });

  it('computes the rune from current attributes rather than the attributes of the original play',()=>{
    let {r,ids}=setup(true,true);
    playPair(r,ids);
    const before=mana(r);
    const target=ids[0]!;
    expect(getEffectiveCardAttributes(r.state,target)).toContain('迅捷');
    // Exercise the persisted state seam used by a native attribute transform, not a rewrite of play history.
    r.state.abilityRuntime!.cardState[target]!.attributeOverrides=['魔术'];
    r.state.abilityRuntime!.cardState[ids[1]!]!.attributeOverrides=['魔术'];
    r.state.players[1]!.mana=2;
    r=restore(r);
    expect(getEffectiveCardAttributes(r.state,target)).toEqual(['魔术']);
    expect(launch(r).ok).toBe(true);
    expect(choose(r,ids).ok).toBe(true);
    expect(hasSkadiRuneUse(r.state.abilityRuntime!.abilityUsage,r.state.round.roundNumber,'p1','freeze')).toBe(true);
    expect(r.state.players[1]!.mana).toBe(0);
    expect(mana(r)).toBe(before-3);
  });

  it('requires a real mixed face-up pair, sufficient Mana and a playable card before any rune spend',()=>{
    {
      const {r,ids}=setup();
      playPair(r,ids,true);
      expect(launch(r).ok).toBe(false);
    }
    for(const noExtra of [true,false]){
      const {r,ids}=setup(noExtra);
      playPair(r,ids);
      if(!noExtra)r.state.players[0]!.mana=2;
      const before=r.getState();
      expect(launch(r).ok).toBe(false);
      expect(r.getState()).toEqual(before);
    }
  });
});

describe('Skadi shared published rune table and usage authority',()=>{
  it.each([
    ['迅捷','迅捷','far-journey'],['迅捷','魔术','hurricane'],['迅捷','特殊','death-thorn'],
    ['魔术','魔术','freeze'],['魔术','特殊','mystic'],['特殊','特殊','enlightenment'],
  ])('routes distinct %s/%s regardless of order without authorizing a second branch', (a,b,rune)=>{
    const facts=new Map([['one',[a]],['two',[b]]]);
    expect(availableSkadiRunes(facts,['one','two'])).toEqual([rune]);
    expect(availableSkadiRunes(facts,['two','one'])).toEqual([rune]);
    expect(availableSkadiRunes(facts,['one','one'])).toEqual([]);
    expect(availableSkadiRunes(facts,['one','missing'])).toEqual([]);
    const usage={};
    const selected=availableSkadiRunes(facts,['one','two'])[0]!;
    expect(claimSkadiRuneUse(usage,1,'p1',selected)).toBe(true);
    expect(hasSkadiRuneUse(usage,1,'p1',selected)).toBe(true);
    expect(claimSkadiRuneUse(usage,1,'p1','hurricane')).toBe(false);
    expect(claimSkadiRuneUse(usage,1,'p2','hurricane')).toBe(true);
    expect(claimSkadiRuneUse(usage,2,'p1','hurricane')).toBe(true);
  });

  it('projects clear Chinese titles and option descriptions across Skadi rune and face prompts',()=>{
    const {r,ids}=setup();
    playPair(r,ids);
    // Grant an extra attribute to the first card so skadi_rune_branch offers both 飓风 and 冰冻.
    r.state.abilityRuntime!.cardState[ids[0]!]!.attributeOverrides=['迅捷','魔术'];
    expect(launch(r).ok).toBe(true);
    const pairWin=r.projectToClientState('p1').interactionWindows[0]!;
    expect(pairWin.title).toContain('大神的睿智');
    expect(pairWin.title).toContain('基础攻击');
    expect(choose(r,ids).ok).toBe(true);
    const branchWin=r.projectToClientState('p1').interactionWindows[0]!;
    expect(branchWin.title).toContain('原初之卢恩');
    expect(branchWin.candidates.map(c=>c.label)).toEqual([
      '飓风 · 打出一张攻击',
      '永冻（冰冻）· 同地点其他玩家失去 2 点魔力',
    ]);
    expect(choose(r,['飓风']).ok).toBe(true);
    const cardWin=r.projectToClientState('p1').interactionWindows[0]!;
    expect(cardWin.title).toContain('原初之卢恩·飓风');
    const cardToPlay=cardWin.candidates[0]!.id;
    expect(choose(r,[cardToPlay]).ok).toBe(true);
    const faceWin=r.projectToClientState('p1').interactionWindows[0]!;
    expect(faceWin.title).toContain('打出方式');
    expect(faceWin.candidates).toEqual([
      {id:'明置',label:'明置打出',kind:'option'},
      {id:'暗置',label:'暗置打出',kind:'option'},
    ]);
    expect(choose(r,['明置']).ok).toBe(true);
    expect(r.projectToClientState('p1').interactionWindows).toEqual([]);
  });
});
