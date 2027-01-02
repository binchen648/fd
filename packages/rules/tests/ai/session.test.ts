import { expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { createAiPublicMemory, HeuristicPolicy } from '../../src/ai';

it('dispatches deterministic decisions through the real seven-seat projection, deployment and attack paths', () => {
  const seed = 20260904;
  const humanPlayerIds = Array.from({length:7}, (_, index) => 'p' + (index + 1));
  // Preserve the observed successful seven-seat path from PR #1094, including Julius's real deferred deployment.
  const session = createMatchSession({ seed, humanPlayerIds, preserveRosterOrder:true,
    startingMasterIds:['master.akasha','master.rin','master.arcueid','master.julius','master.taiga','master.araya','master.jinako'],
    startingServantIds:['servant.carmilla','servant.meltryllis','servant.gawain','servant.hijikata','servant.donquixote','servant.passionlip','servant.romulus'] });
  const policy = new HeuristicPolicy();
  const kinds: string[] = [];
  const deploymentPhases = new Map<string, string>();
  for (let step = 0; step < 54; step++) {
    const reason = session.runUntilHumanInputOrRoundEnd();
    expect(reason).toBe('human_input');
    let playerId = session.getClientProjection('p1').priorityPlayerId;
    let matchView = session.getClientProjection(playerId);
    if (matchView.view.waitingLabel) {
      const controller = humanPlayerIds.find(id => {
        const v = session.getPlayerView(id);
        return v.pendingDecision || v.responseWindow;
      });
      expect(controller).toBeDefined();
      playerId = controller!;
      matchView = session.getClientProjection(playerId);
    }
    const view = matchView.view;
    const seat = view.players.find(p => p.id === playerId)!.seat;
    const config = {difficulty:'standard' as const};
    const i = {view, matchView, seed, seat, playerId, config, memory:createAiPublicMemory(matchView)};
    const a = policy.decide(i);
    expect(new HeuristicPolicy().decide(i)).toEqual(a);
    const { command } = a;
    const { roundNumber, activePhase } = session.state.round;
    const result = command.type === 'pass_turn'
      ? session.passPriority(playerId) : session.dispatchPlayerAction(playerId, command);
    expect(result.ok, JSON.stringify({playerId, step, command, rejection:result.rejection})).toBe(true);
    kinds.push(command.type);
    expect(roundNumber).toBe(1);
    if (command.type === 'deploy_player') {
      expect(deploymentPhases.has(playerId)).toBe(false);
      deploymentPhases.set(playerId, activePhase);
    }
    // Deferred deployments (e.g. Julius) may occur after another seat's first attack.
    if (kinds.includes('confirm_staged_attack') && deploymentPhases.size === humanPlayerIds.length) break;
  }
  expect(kinds.filter(k => k === 'deploy_player')).toHaveLength(7);
  expect([...deploymentPhases.keys()].sort()).toEqual(humanPlayerIds);
  const events = session.state.abilityRuntime!.events;
  const deferredDeployments = events.filter(e => e.type === 'julius_advance_deferred' && e.roundNumber === 1);
  expect(deferredDeployments.map(e => e.playerId)).toEqual(['p4']);
  for (const deferred of deferredDeployments) {
    expect(deploymentPhases.get(deferred.playerId!)).toBe('action');
    const completed = events.filter(e => e.type === 'julius_deferred_deployed' && e.roundNumber === 1 && e.playerId === deferred.playerId);
    expect(completed).toHaveLength(1);
    expect(completed[0].details?.phase).toBe('action');
  }
  expect(kinds).toContain('stage_attack_card');
  expect(kinds).toContain('confirm_staged_attack');
});

it('does not treat three real Irisviel command-seal uses as repeated unchanged state', () => {
  const seed = 20260904;
  const humanPlayerIds = ['p1','p2','p3','p4','p5','p6','p7'];
  // Exact production lineup observed in the failed Reines-admission CI seed, independent of future catalog growth.
  const session = createMatchSession({ seed, humanPlayerIds, preserveRosterOrder:true,
    startingMasterIds:['master.shirou-emiya','master.goredolf','master.fiore','master.irisviel','master.sion','master.celenike','master.caules'],
    startingServantIds:['servant.carmilla','servant.meltryllis','servant.gawain','servant.hijikata','servant.donquixote','servant.passionlip','servant.romulus'] });
  const policy = new HeuristicPolicy();
  const balances: number[] = [];
  for(let step=0;step<54;step++) {
    expect(session.runUntilHumanInputOrRoundEnd()).toBe('human_input');
    if(balances.length===3) break;
    let playerId=session.getClientProjection('p1').priorityPlayerId;
    let matchView=session.getClientProjection(playerId);
    if(matchView.view.waitingLabel){
      const controller=humanPlayerIds.find(id=>{const v=session.getPlayerView(id);return v.pendingDecision||v.responseWindow;});
      expect(controller).toBeDefined();playerId=controller!;matchView=session.getClientProjection(playerId);
    }
    const view=matchView.view,seat=view.players.find(p=>p.id===playerId)!.seat;
    const decision=policy.decide({view,matchView,seed,seat,playerId,config:{difficulty:'standard'},memory:createAiPublicMemory(matchView)});
    const sealAction=playerId==='p4'&&session.state.round.activePhase==='advance'
      ? view.legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='command-spell.power-victory'):undefined;
    const command=sealAction??decision.command;
    const result=command.type==='pass_turn'?session.passPriority(playerId):session.dispatchPlayerAction(playerId,command);
    expect(result.ok,JSON.stringify({playerId,step,command,rejection:result.rejection})).toBe(true);
    if(sealAction)balances.push(Number((session.state.players.find(p=>p.id===playerId) as {commandSpells?:number}).commandSpells));
  }
  expect(balances).toEqual([2,1,0]);
  const receipts=session.state.abilityRuntime!.events.filter(e=>e.type==='command_seals_adjusted'&&e.playerId==='p4'&&e.sourceAbilityId==='command-spell.power-victory');
  expect(receipts.map(e=>[e.before,e.after,e.delta])).toEqual([[3,2,-1],[2,1,-1],[1,0,-1]]);
  expect(session.getPlayerView('p4').legalActions.some(a=>a.type==='activate_ability'&&a.abilityId==='command-spell.power-victory')).toBe(false);
});

it('still detects an unchanged human prompt when no command or resource progress occurs', () => {
  const session=createMatchSession({seed:20260904,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],preserveRosterOrder:true,
    startingMasterIds:['master.shirou-emiya','master.goredolf','master.fiore','master.irisviel','master.sion','master.celenike','master.caules'],
    startingServantIds:['servant.carmilla','servant.meltryllis','servant.gawain','servant.hijikata','servant.donquixote','servant.passionlip','servant.romulus']});
  for(let n=0;n<3;n++)expect(session.runUntilHumanInputOrRoundEnd()).toBe('human_input');
  expect(session.runUntilHumanInputOrRoundEnd()).toBe('state_loop');
});