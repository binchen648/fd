import { expect, it, vi } from 'vitest';

// WIP only: compile an isolated candidate archive from the source overview.
// No production pack admission or fabricated executable hash. Only the
// overview condition is under test; the ascension and aging are not admitted.
vi.mock('../../../../data/generated/fd-playtest-v1.content-library.json', async () => {
  const { execFileSync } = await import('node:child_process');
  const output = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import { compileLoadedPlaytestPack, loadPlaytestContentPack } from './packages/content/src/playtest-pack-loader.ts';
    import { compileExecutableCardPack } from './packages/rules/src/ability/executable-card-pack.ts';
    import { readFileSync } from 'node:fs';
    const library=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
    const master=JSON.parse(readFileSync('data/packs/fd-playtest-v1/masters/julius-harwey.json','utf8'));
    const source=JSON.parse(readFileSync('data/packs/fd-playtest-v1/cards/masters/julius-harwey.json','utf8'))[0];
    const cardId=master.id+'.skill.s1';
    const clause=source.printedText.split('\\n')[0].split('\\r')[0];
    // Passive marker is test-only until the typed production consumer is proven.
    library.rules.archives.push({schemaVersion:'fd-card-authoring-v1',archiveType:'master_skill_card_archive',
      id:master.id,name:master.name,class:'Master',publicInformation:{type:'master_package',initialMana:4},
      cards:[{id:cardId,name:master.name,cardType:'master_skill',owner:{type:'master',id:master.id},
        printedText:source.printedText,cardFace:{attributes:[]},playTiming:{mode:'ability_only'},playRequirements:[],
        abilities:[{id:'julius.stealth',kind:'passive',printedClause:clause,activation:{trigger:'while_active'},effects:[],execution:{mode:'automatic'}}],
        verification:{implementationStatus:'complete'}}]});
    const previous=JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json','utf8'));
    for(const archive of library.rules.archives)if(archive.id!==master.id && archive.id.startsWith('master.'))
      archive.cards=archive.cards.filter(card=>previous.rules.cards[card.id]);
    const ids=new Set(library.rules.archives.flatMap(a=>a.cards.map(c=>c.id)));
    for(const m of library.masters)m.skillCardIds=m.skillCardIds.filter(id=>ids.has(id));
    process.stdout.write(JSON.stringify({...library,rules:compileExecutableCardPack(library)}));
  `],{encoding:'utf8',maxBuffer:50*1024*1024});
  return {default:JSON.parse(output)};
});
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';
const JULIUS='master.julius_harwey';
it('native candidate cannot deploy at advance; own action entry must offer a real battlefield deployment',()=>{
  const room=createMatchSession({seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:humans,startingMasterIds:[JULIUS,'master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);
  expect(room.state.players[0]!.masterCardId).toBe(JULIUS);
  expect(room.state.cards.some(c=>c.instanceId==='p1-'+JULIUS+'.skill.s1'&&c.zone==='skill')).toBe(true);
  room.state.round.activePhase='advance';
  room.state.round.prioritySeat=room.state.players[0]!.seat;
  expect(room.state.players[0]!.locationId).toBeUndefined();
  expect(room.legalDeploymentActions('p1')).toEqual([]);
  const result=room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'miyama_town'});
  expect(result.ok).toBe(false);
  expect(room.passPriority('p1').ok).toBe(true);
  expect(room.state.players[0]!.locationId).toBeUndefined();
  // Bounded action entry after actual advance pass; the real end-to-end phase
  // transition and any response continuation will be separate checks.
  room.state.round.activePhase='action';
  room.state.round.prioritySeat=room.state.players[0]!.seat;
  const actions=room.legalDeploymentActions('p1');
  expect(actions.some(a=>a.type==='deploy_player'&&a.locationId==='miyama_town')).toBe(true);
  expect(actions.some(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')).toBe(false);
});

it('actual advance passes and owner action deployment open action-start only after native entry',()=>{
  const auth={persistenceSecret:'julius-candidate-wip',persistenceScope:'julius-candidate-wip'};
  let room=createMatchSession({...auth,offlineReplaySnapshots:'none',seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:humans,startingMasterIds:[JULIUS,'master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);
  const current=()=>room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!;
  const send=(actor:string,c:Parameters<typeof room.dispatchPlayerAction>[1])=>{const r=room.dispatchPlayerAction(actor,c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
  for(let i=0;i<60&&room.state.round.activePhase!=='action';i++){
    const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(d){send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
    if(w){send(w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
    if(room.state.round.activePhase==='advance'){
      const player=current(),actions=room.legalDeploymentActions(player.id);
      if(player.id==='p1'){
        expect(actions).toEqual([]);
        expect(room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'miyama_town'}).ok).toBe(false);
      }else if(actions.length){
        const a=actions.find(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop'&&(!a.terrainBid))??actions[0]!;
        if(a.type!=='deploy_player')throw Error('unexpected deploy action');
        send(player.id,{type:'deploy_player',locationId:a.locationId,...(a.terrainBid===undefined?{}:{terrainBid:a.terrainBid})});continue;
      }
    }
    const result=room.passPriority(current().id);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  expect(room.state.round.activePhase).toBe('action');
  // The global action reveal can still be awaiting an authorized response.
  // Entering the phase alone does not grant Julius an executable deployment.
  for(let i=0;i<20;i++){
    const rt=room.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
    if(d||w){
      expect(room.legalDeploymentActions('p1')).toEqual([]);
      expect(room.getPlayerView('p1').legalActions.some(a=>a.type==='deploy_player')).toBe(false);
    }
    if(d)send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
    else break;
  }
  expect(current().id).toBe('p1');
  expect(room.state.players[0]!.locationId).toBeUndefined();
  room=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
  const proof=room.state.abilityRuntime!.events.find(e=>e.type==='julius_advance_deferred'&&e.playerId==='p1')!;
  expect(proof).toBeDefined();
  const clone=(v:typeof proof)=>structuredClone(v);
  room.state.abilityRuntime!.events.push(clone(proof));
  expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth)).toThrow();
  room.state.abilityRuntime!.events.pop();
  const previous=proof.playerId;
  proof.playerId='p2';
  expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth)).toThrow();
  proof.playerId=previous;
  const r=room.state.abilityRuntime!,round=room.state.round.roundNumber,actionKey='action-turn-start:'+round+':p1';
  expect(r.processedEvents).not.toContain(actionKey);
  expect(room.getPlayerView('p1').legalActions.every(a=>a.type==='deploy_player')).toBe(true);
  expect(room.getPlayerView('p2').legalActions.some(a=>a.type==='deploy_player')).toBe(false);
  expect(room.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(false);
  expect(room.passPriority('p1').ok).toBe(false);
  expect(room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'magic_workshop'}).ok).toBe(false);
  send('p1',{type:'deploy_player',locationId:'miyama_town'});
  expect(room.state.players[0]!.locationId).toBe('miyama_town');
  for(let i=0;i<20;i++){
    const rt=room.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
    if(d)send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
    else break;
  }
  expect(room.state.abilityRuntime!.processedEvents.filter(id=>id===actionKey)).toHaveLength(1);
  expect(room.state.abilityRuntime!.processedEvents).toContain('deploy:'+round+':p1');
  expect(room.legalDeploymentActions('p1')).toEqual([]);
  expect(room.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'shinto'}).ok).toBe(false);
});
