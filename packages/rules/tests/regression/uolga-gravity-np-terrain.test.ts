import {it,expect} from 'vitest';
import {doumanTerrainActivated} from '../../src/ability/uolga-apostle-terrain';
import {createSeededGameState} from '../../src/tools/seeded-state';
it('NP Douman on-play terrain is its own live provenance, not the basic apostle declaration',()=>{
 const s=createSeededGameState({activeSeats:[1,2]});const round=s.round.roundNumber;
 s.cards=[{instanceId:'np',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',definitionId:'master.u-olga-marie.skill.np-douman',visibility:{scope:'public'}}];
 s.modeState={...s.modeState,terrainMultipliers:[{sourceCardId:'np',abilityId:'uolga.np-douman.terrain',playerId:'p1',multiplier:3,expiresAtRound:round+1}]};
 expect(doumanTerrainActivated(s,'np','p1')).toBe(true);
 expect(doumanTerrainActivated(s,'np','p2')).toBe(false);
 s.round.roundNumber++;expect(doumanTerrainActivated(s,'np','p1')).toBe(false);
});
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {compileLoadedPlaytestPack,loadPlaytestContentPack} from '@fd/content';
import {compileExecutableCardPack} from '../../src/ability/executable-card-pack';
import {afterKiritsuguSetup} from '../../src/__tests__/kiritsugu-fixture-opening';
import * as rules from '../../src/index';
import {calculateCardPower} from '../../src/ability/interpreter';
import {resolveBattlefield} from '../../src/core/combat-resolver';
import {applyBattleScoring} from '../../src/core/scoring-resolver';
const master='master.u-olga-marie',options={humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3','p4'],restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'uolga-upgrade-local'};
const {library}=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:fileURLToPath(new URL('../../../../',import.meta.url))}));
library.rules.archives=library.rules.archives.filter(a=>a.id!==master);
library.rules.archives.push(JSON.parse(readFileSync(new URL('../../../../data/authoring/masters/master.u-olga-marie.json',import.meta.url),'utf8')));
const pack=compileExecutableCardPack(library);
function game(name:string){
 const g=afterKiritsuguSetup(rules.createMatchSession(options)),s=createSeededGameState({activeSeats:[1,2,3,4]});
 s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players.filter(p=>p.status==='active')){p.locationId=p.id==='p4'?'miyama_town':'shinto';p.vp=10;p.mana=12;}
 s.players[0]!.masterCardId=master;
 s.cards=[{instanceId:'src',definitionId:master+'.skill.np-'+name,zone:'attack_area',controllerPlayerId:'p1',ownerPlayerId:'p1',visibility:{scope:'public'}}];
 g.state=s;g.logs=[];g.replay=[];g.replaySnapshots=[];g.battleHistory=[];rules.initializeAbilityRuntime(s,pack);rules.initializeActionTurns(s);
 s.abilityRuntime!.cardState.src={active:true,faceDown:false,playedRound:s.round.roundNumber};return g;
}
function activate(g:ReturnType<typeof game>,name:string){return g.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'src',abilityId:'uolga.np-'+name+'.action'});}
it.each([0,2,3,4])('Muramasa pays six and removes only available top three cards (deck size %s)',count=>{
 const g=game('muramasa'),s=g.state,p=s.players[0]!,face=Object.values(pack.cards).find(c=>c.cardType==='basic_attack'&&c.cardFace.basePower===2)!;
 for(let i=0;i<count;i++)s.cards.push({instanceId:'private-uolga-deck-'+i,definitionId:face.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'deck',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 const before=calculateCardPower(s,'src').value,mana=p.mana; const result=activate(g,'muramasa');expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(g.state.players[0]!.mana).toBe(mana-6);expect(calculateCardPower(g.state,'src').value).toBe(before+2*Math.min(count,3));
 expect(g.state.cards.filter(c=>c.zone==='removed_from_game').map(c=>c.instanceId)).toEqual(Array.from({length:Math.min(count,3)},(_,i)=>'private-uolga-deck-'+i));
 for(const c of g.state.cards.filter(c=>c.zone==='removed_from_game'))expect(c.visibility).toEqual({scope:'owner_only',ownerPlayerId:'p1'});
 for(const id of ['p2','spectator:gravity']) expect(JSON.stringify(g.getClientProjection(id))).not.toContain('private-uolga-deck-');
 if(count)expect(JSON.stringify(g.getClientProjection('p1'))).toContain('private-uolga-deck-');
 expect(activate(g,'muramasa').ok).toBe(false);
});
it('Rasputin suppresses the paid round event share, not competition or fallback field rewards',()=>{
 const g=game('rasputin'),r=activate(g,'rasputin');expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 const control=game('rasputin');
 for(const has of [false,true]){
  const rewards=[g,control].map(run=>{
   const s=structuredClone(run.state);s.round.activePhase='battle';s.eventPlacements=has?[{eventCardId:'event',locationId:'shinto',visibility:{scope:'public'},victoryPoints:4}]:[];
   const resolved=resolveBattlefield(s,{battlefieldId:'shinto',participants:[{playerId:'p1',totalPower:8,attackTags:[]},{playerId:'p2',totalPower:8,attackTags:[]}]}).nextState;
   const b=resolved.battleResults[0]!;expect(b.winnerPlayerIds).toEqual(['p1','p2']);
   const after=applyBattleScoring(resolved).nextState;return [after.players[0]!.vp,after.players[1]!.vp,b.competitionVpPool];});
  expect(rewards[0]![2]).toBe(rewards[1]![2]);expect([0,1].map(i=>rewards[1]![i]!-rewards[0]![i]!)).toEqual(has?[2,2]:[0,0]);}
});

it('Douman after payment only steals from eligible opponents at the same location, once after battle',()=>{
 const g=game('douman');g.state.players[1]!.vp=40;const r=activate(g,'douman');expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 const control=game('douman');control.state.players[1]!.vp=40;
 for(const run of [g,control]){run.state.round.activePhase='battle';run.state.round.prioritySeat=4;const p=run.passPriority('p4');expect(p.ok,JSON.stringify(p.rejection)).toBe(true);}
 expect(g.state.players.slice(0,4).map((p,i)=>p.vp-control.state.players[i]!.vp)).toEqual([1,-1,0,0]);
});
function play(name:string,append=false){
 const g=game(name),s=g.state;
 s.cards[0]!.zone='skill';s.abilityRuntime!.cardState.src!.active=false;
 s.modeState={...s.modeState,actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
 const command=(cardInstanceId:string)=>g.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId});
 if(append){expect(command('src').ok).toBe(false);const base=Object.values(pack.cards).find(c=>c.cardType==='basic_attack'&&c.cardFace.basePower===2)!;
 s.cards.push({instanceId:'hand',definitionId:base.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 expect(command('hand').ok).toBe(true);}
 const staged=command('src');expect(staged.ok,JSON.stringify(staged.rejection)).toBe(true);
 const confirmed=g.dispatchPlayerAction('p1',{type:'confirm_staged_attack'});expect(confirmed.ok,JSON.stringify(confirmed.rejection)).toBe(true);return g;
}
it('Muramasa cannot be played by itself, but can be added to the ordinary hand attack',()=>{expect(play('muramasa',true).state.cards.find(c=>c.instanceId==='src')!.zone).toBe('attack_area');});
it('Douman triples terrain on play without an action-phase declaration',()=>{
 const g=play('douman');expect(doumanTerrainActivated(g.state,'src','p1')).toBe(true);
 const baseline=g.state.players[1]!.vp;g.state.round.activePhase='battle';g.state.round.prioritySeat=4;
 const r=g.passPriority('p4');expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 expect(g.state.players[1]!.vp).toBe(baseline-3);expect(g.state.players[3]!.vp).toBeGreaterThanOrEqual(10);
});
it.each([false,true])('Rasputin on-play move is optional, never to workshop (accepted=%s)',accepted=>{
 const g=play('rasputin'),win=g.state.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.abilityId==='uolga.np-rasputin.move'));expect(win).toBeDefined();
 if(!accepted){expect(g.dispatchPlayerAction('p1',{type:'decline_this_window',windowId:win!.id}).ok).toBe(true);expect(g.state.players[0]!.locationId).toBe('shinto');return;}
 const resumed=rules.restoreMatchSession(g.serializeSession(),options);
 const a=resumed.dispatchPlayerAction('p1',{type:'resolve_response',windowId:win!.id,cardInstanceId:'src',abilityId:'uolga.np-rasputin.move'});
 expect(a.ok,JSON.stringify(a.rejection)).toBe(true);const p=resumed.getPlayerView('p1').pendingDecision!;
 expect(p.candidates).not.toContain('magic_workshop');expect(p.candidates).toContain('miyama_town');
 expect(resumed.dispatchPlayerAction('p1',{type:'choose_target',decisionId:p.id,selectedIds:['miyama_town']}).ok).toBe(true);
 expect(resumed.state.players[0]!.locationId).toBe('miyama_town');
});

it('climax Last Laugh keeps its independent +2; a protected co-winner receives the real ordinary event award',()=>{
 const g=game('rasputin');g.state.modeState={...g.state.modeState,currentSituationIsClimax:true,masterDirectives:[{controllerId:'p2',directive:'spend_command_spell',round:g.state.round.roundNumber}]};
 g.state.cards.push({instanceId:'seeker',definitionId:'master.gatou.skill.seeker',controllerPlayerId:'p2',ownerPlayerId:'p2',zone:'skill',visibility:{scope:'public'}});
 const r=activate(g,'rasputin');expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 const s=g.state;s.round.activePhase='battle';
 s.eventPlacements=[{eventCardId:'event.moon_holy_grail.last_laugh',ruleInstanceId:'last-laugh-public',locationId:'shinto',visibility:{scope:'public'},victoryPoints:4}];
 const resolved=resolveBattlefield(s,{battlefieldId:'shinto',participants:[{playerId:'p1',totalPower:8},{playerId:'p2',totalPower:8}]}).nextState;
 const b=resolved.battleResults[0]!;expect(b.winnerPlayerIds).toEqual(['p1','p2']);expect(b.vpReward).toBe(1); // independent +2 divided between winners
 expect(b.vpAdjustments).toContainEqual({playerId:'p2',source:'battle_vp',label:'shinto.vp',delta:2});
 const commits:number[]=[];applyBattleScoring(resolved,undefined,undefined,(_,id,reason,before,after)=>{
  if(id==='p2'&&reason.label==='shinto.vp')commits.push(after-before);
 });expect(commits.reduce((a,b)=>a+b,0)).toBe(3);
});
