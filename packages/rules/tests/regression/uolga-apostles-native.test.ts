import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {compileLoadedPlaytestPack,loadPlaytestContentPack} from '@fd/content';
import {compileExecutableCardPack} from '../../src/ability/executable-card-pack';
import {afterKiritsuguSetup} from '../../src/__tests__/kiritsugu-fixture-opening';
import {createSeededGameState} from '../../src/tools/seeded-state';
import * as rules from '../../src/index';
import {addPhaseSeal} from './phase-gate-fixture';
const master='master.u-olga-marie',card=(short:string)=>master+'.skill.apostle-'+short;
const options={humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3','p4'],restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'uolga-apostle-fixture-local'};
const {library}=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:fileURLToPath(new URL('../../../../',import.meta.url))}));
library.rules.archives=library.rules.archives.filter(a=>a.id!==master);
library.rules.archives.push(JSON.parse(readFileSync(new URL('../../../../data/authoring/masters/master.u-olga-marie.json',import.meta.url),'utf8')));
const pack=compileExecutableCardPack(library);
function setup(short:string){
  const game=afterKiritsuguSetup(rules.createMatchSession(options)),s=createSeededGameState({activeSeats:[1,2,3,4]});
  s.round.activePhase='action';s.round.prioritySeat=1;
  for(const p of s.players.filter(p=>p.status==='active')) {p.locationId=p.id==='p4'?'miyama_town':'shinto';p.vp=10;}
  s.players[0]!.masterCardId=master;
  s.cards=[{instanceId:'src',definitionId:card(short),zone:'attack_area',controllerPlayerId:'p1',ownerPlayerId:'p1',visibility:{scope:'public'}}];
  game.state=s;game.logs=[];game.replay=[];game.replaySnapshots=[];game.battleHistory=[];
  rules.initializeAbilityRuntime(s,pack);rules.initializeActionTurns(s);
  s.abilityRuntime!.cardState.src={active:true,faceDown:false,playedRound:s.round.roundNumber};
  return game;
}
const activate=(game:ReturnType<typeof setup>,abilityId:string,who='p1')=>game.dispatchPlayerAction(who,{type:'activate_ability',cardInstanceId:'src',abilityId});
it.each([false,true])('Douman only penalizes losers of the activated source battle; declared=%s',declared=>{
 const game=setup('douman');if(declared){const x=activate(game,'uolga.douman.terrain');expect(x.ok,JSON.stringify(x.rejection)).toBe(true);}
 const restored=rules.restoreMatchSession(game.serializeSession(),options);
 const s=restored.state;s.round.activePhase='battle';s.round.prioritySeat=4;
 const pass=restored.passPriority('p4');expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
 const proof=Object.values(s.abilityRuntime!.trustedBattleResultSnapshots??{}).find(r=>r.winners.includes('p1') && r.loserIds.includes('p2'));
 expect(proof).toBeDefined();
 expect(s.players.slice(1,4).map(p=>p.vp)).toEqual(declared?[7,7,11]:[10,10,11]);
});
it('Rasputin gates each phase separately; only owner chooses a non-workshop destination',()=>{
 const game=setup('rasputin');
 expect(activate(game,'uolga.rasputin.power').ok).toBe(false);
 expect(activate(game,'uolga.rasputin.move','p2').ok).toBe(false);
 const res=activate(game,'uolga.rasputin.move');expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
 const pending=game.getPlayerView('p1').pendingDecision!;expect(pending).toBeDefined();expect(pending.candidates).not.toContain('magic_workshop');
 expect(pending.candidates).toContain('miyama_town');expect(game.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:['miyama_town']}).ok).toBe(true);
 expect(game.state.players[0]!.locationId).toBe('miyama_town');
 game.state.round.activePhase='battle';game.state.round.prioritySeat=1;
 addPhaseSeal(game.state,'p1');expect(activate(game,'uolga.rasputin.power').ok).toBe(false);
});
import {projectCurrentPlayerPowerBreakdowns} from '../../src/core/combat-resolver';
it('Rasputin gives +2 total once on combat activation, not when merely played',()=>{
 const g=setup('rasputin');g.state.round.activePhase='battle';const total=()=>projectCurrentPlayerPowerBreakdowns(g.state,['p1']).p1!.totalModifier;
 const before=total();expect(activate(g,'uolga.rasputin.power').ok).toBe(true);expect(total()-before).toBe(2);expect(activate(g,'uolga.rasputin.power').ok).toBe(false);
});
it('Muramasa is an additional-only regular attack, not an independent skill declaration',()=>{
 const s=setup('muramasa').state,src=s.cards[0]!;src.zone='skill';s.players[0]!.mana=12;s.modeState={...s.modeState,actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
 const r=s.abilityRuntime!;r.cardState.src!.active=false;
 const ordinary=Object.values(pack.cards).find(c=>c.cardType==='basic_attack' && c.cardFace.basePower===2)!;
 s.cards.push({instanceId:'hand',definitionId:ordinary.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 const cmd=(id:string)=>rules.dispatchAbilityCommand(s,'p1',{type:'stage_attack_card',cardInstanceId:id});
 expect(cmd('src').ok).toBe(false); const first=cmd('hand');expect(first.ok,JSON.stringify(first.rejection)).toBe(true);
 const added=cmd('src');expect(added.ok,JSON.stringify(added.rejection)).toBe(true);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(s.cards.find(c=>c.instanceId==='src')!.zone).toBe('attack_area');
 expect(s.abilityRuntime!.abilityUsage['play:src:uolga.muramasa.single-play']).toBe(1);
});
