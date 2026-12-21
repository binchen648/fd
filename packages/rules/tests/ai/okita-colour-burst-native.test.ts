import { expect, it } from 'vitest';
import { HeuristicPolicy } from '../../src/ai/heuristic-policy';
import type { AiDecisionInput } from '../../src/ai/types';
import { createMatchSession } from '../../src/match-session';

const me = 'p7';
const here = 'miyama_town';
const deployment = new Map([
  ['p1',here], ['p2','shinto'], ['p3','shinto'],
  ['p4','magic_workshop'], ['p5','magic_workshop'], ['p6','magic_workshop'], [me,here],
]);

it.each(['gatou','fiore'] as const)('native Okita takes the public colour burst only with a safe refill (%s)', master => {
  const fiore = master === 'fiore';
  const trace: { reason: string; mana: number; seals: number | undefined; canRefill: boolean }[] = [];
  class InspectPolicy extends HeuristicPolicy {
    override decide(input: AiDecisionInput) {
      const choice = super.decide(input);
      if (input.playerId === me && input.view.phase === 'action' && input.view.actionTurn?.movement === 'skipped') {
        const p = input.view.players.find(p => p.id === me)!;
        expect(input.publicDriveLocation).toBe(here);
        trace.push({
          reason: choice.reasonCode,
          mana: p.mana,
          seals: p.commandSpells,
          canRefill: input.view.legalActions.some(a => a.type === 'activate_ability' && a.abilityId === 'command-spell.gain-mana'),
        });
      }
      return choice;
    }
  }
  const game = createMatchSession({
    seed:398,eventPoolId:'event-set.midsummer',humanPlayerIds:[],manualAiSteps:true,
    aiPolicy:new InspectPolicy(),aiSeatConfigs:{},maxActionsPerPlayer:2,preserveRosterOrder:true,
    startingMasterIds:['waver','kayneth','shinji','kiritsugu','maiya','irisviel',master].map(x=>'master.'+x),
    startingServantIds:['kintoki','tomoe','boudica','drake','achilles','iskandar','okita'].map(x=>'servant.'+x),
  });
  const found = () => game.battleHistory.find(b=>b.battlefieldId===here);
  let checked = false;
  // This test measures Okita's response to an actual 25-power threat.
  // Spell out Kintoki's legal prelude so general AI policy tuning cannot move that threshold.
  const rivalPrelude = [
    { type: 'skip_normal_move' },
    { type: 'stage_attack_card', id: 'p1-servant.kintoki.skill.sc-kintoki-1' },
    { type: 'stage_attack_card', id: 'p1-servant.kintoki.skill.sc-kintoki-2' },
    { type: 'confirm_staged_attack' },
    { type: 'play_card', id: 'p1-master.waver.command-spell' },
    { type: 'pass_turn' },
  ] as const;
  let rivalStep = 0;
  for (let i=0; i<110 && !found(); i++) {
    const id = game.getClientProjection(me).priorityPlayerId;
    const view = game.getPlayerView(id);
    expect(view.round).toBe(1);
    // Fixed legal deployment/prelude for this focused battle. All actual
    // decisions in the action and battle phases come from the real policy.
    const place = view.phase==='advance' && view.legalActions.find(a=>a.type==='deploy_player' && a.locationId===deployment.get(id));
    if(place){expect(game.dispatchPlayerAction(id,place).ok).toBe(true);continue;}
    if(view.phase==='preparation'||(view.phase==='advance'&&!view.pendingDecision&&!view.responseWindow&&!view.legalActions.some(a=>a.type==='deploy_player'))){
      expect(game.passPriority(id).ok).toBe(true);continue;
    }
    if (view.phase === 'action' && id === 'p1') {
      const expected = rivalPrelude[rivalStep++];
      expect(expected).toBeDefined();
      if (expected?.type === 'pass_turn') {
        expect(game.passPriority(id).ok).toBe(true);
        continue;
      }
      const command = view.legalActions.find(a => a.type === expected!.type &&
        (!('id' in expected!) || ('cardInstanceId' in a && a.cardInstanceId === expected!.id)) &&
        (!('faceDown' in a) || a.faceDown !== true));
      expect(command, JSON.stringify(expected)).toBeDefined();
      expect(game.dispatchPlayerAction(id, command!).ok).toBe(true);
      continue;
    }
    if(view.phase==='action'&&id===me&&!checked){
      const self=view.players.find(p=>p.id===me)!;
      expect([self.mana,self.commandSpells,view.players.find(p=>p.id==='p1')?.totalPower]).toEqual([6,3,25]);
      expect(view.cards.filter(c=>c.zone==='hand'&&c.ownerPlayerId===me).map(c=>c.definitionId))
        .toEqual(['card.cardq3','basic.luck','card.cardq4']);
      checked=true;
    }
    const step=game.stepAiOnce();
    expect(step.acted,JSON.stringify(step)).toBe(true);
    expect(step.actionType).not.toBe('skip_host_directive');
  }
  expect(checked).toBe(true);
  const battle=found()!;
  expect(battle).toBeDefined();
  const self=game.getPlayerView(me).players.find(p=>p.id===me)!;
  const own=battle.participantBreakdowns.find(p=>p.playerId===me)!;
  const rival=battle.participantBreakdowns.find(p=>p.playerId==='p1')!;
  expect([own.effectivePower,rival.effectivePower]).toEqual([fiore?14:31,25]);
  expect(battle.winnerPlayerIds).toEqual([fiore?'p1':me]);
  expect([self.vp,self.commandSpells]).toEqual([fiore?0:4,fiore?3:2]);
  expect(trace[0]?.canRefill).toBe(true);
  const tactic=trace.filter(r=>r.reason.startsWith('burst.'));
  expect(tactic.map(r=>r.reason)).toEqual(fiore?[]:['burst.reserve','burst.opener','burst.partner','burst.release']);
  if(!fiore){
    expect(self.mana).toBe(2);
    expect(tactic.map(r=>r.mana)).toEqual([6,10,10,2]);
    expect(own.basePower).toBe(16);
    expect(own.modifiers.map(m=>m.value).sort((a,b)=>a-b)).toEqual([1,2,2,2,2,3,3]);
  }
}, 25_000);
