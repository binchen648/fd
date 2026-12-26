import { describe, expect, it } from 'vitest';
import {
  isCardVisibleInProjectedCards, projectExposedIntelForViewer, projectResolutionChainForViewer,
} from '../../src/ability/audience-projection-reads';
import type {
  AbilityRuntime, AbilityPlayerView, CardExposureLedgerEntry, InternalResolutionChainState,
} from '../../src/ability/types';
import type { GameState } from '../../src/schema/game';

const visible = (instanceId: string, definitionId?: string): AbilityPlayerView['cards'][number] => ({
  instanceId, ...(definitionId === undefined ? {} : { definitionId }),
  ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area',
});

describe('audience projection read contracts', () => {
  it('recognizes an actual visible face only in the already filtered card DTOs', () => {
    const cards = [visible('trigger', 'public-def'), visible('hidden-field-1')];
    expect(isCardVisibleInProjectedCards(cards, 'trigger')).toBe(true);
    expect(isCardVisibleInProjectedCards(cards, 'hidden-field-1')).toBe(false);
    expect(isCardVisibleInProjectedCards(cards, 'raw-hidden-card')).toBe(false);
    expect(isCardVisibleInProjectedCards(cards, undefined)).toBe(false);
  });

  it('preserves distinct action/response identity, actor-only windows and private decision redaction', () => {
    const chain: InternalResolutionChainState = {
      chainId:'chain', nextNodeSeq:4, resolvingNodeId:'reply', nodes:[
        { nodeId:'trigger-node', kind:'action', status:'resolved', actorPlayerId:'p1',
          sourceCardInstanceId:'trigger', abilityId:'public-action', abilityCategory:'skill' },
        { nodeId:'reply', parentNodeId:'trigger-node', kind:'response', status:'waiting', actorPlayerId:'p2',
          sourceCardInstanceId:'trigger', responseCardInstanceId:'private-response', abilityId:'secret-ability',
          abilityCategory:'noble_phantasm', windowId:'secret-window',
          targetCardInstanceIds:['trigger','private-target'], affectedLocationIds:['shinto'] },
        { nodeId:'decision', parentNodeId:'reply', kind:'decision', status:'resolved', actorPlayerId:'p2',
          privateToActor:true, effectOutcome:'applied', sourceCardInstanceId:'private-response',
          abilityId:'secret-choice', targetCardInstanceIds:['private-target'],
          affectedLocationIds:['shinto'], negatedByNodeId:'trigger-node', decisionId:'private-decision' },
      ],
    };
    const original = structuredClone(chain);
    const shared = [visible('trigger','public-def'),visible('hidden-field-1'),visible('hidden-field-2')];
    const owner = projectResolutionChainForViewer([...shared,visible('private-response','secret-card-def'),
      visible('private-target','target-def')],chain,'p2')!;
    expect(owner.currentResolvingCardId).toBe('private-response');
    expect(owner.nodes[1]).toMatchObject({
      sourceCardInstanceId:'trigger', responseCardInstanceId:'private-response',
      abilityId:'secret-ability', abilityCategory:'noble_phantasm', windowId:'secret-window',
      targetCardInstanceIds:['trigger','private-target'],
    });
    expect(owner.nodes[2]).toMatchObject({ status:'resolved', actorPlayerId:'p2',
      effectOutcome:'applied', targetCardInstanceIds:['private-target'] });
    for (const audience of ['p1','p3','spectator:1']) {
      const projected=projectResolutionChainForViewer(shared,chain,audience)!;
      expect(projected.currentResolvingCardId).toBe('trigger');
      expect(projected.nodes[1]).toEqual({
        nodeId:'reply',parentNodeId:'trigger-node',kind:'response',status:'waiting',
        actorPlayerId:'p2',sourceCardInstanceId:'trigger',targetCardInstanceIds:['trigger'],
        affectedLocationIds:['shinto'],
      });
      expect(projected.nodes[2]).toEqual({
        nodeId:'decision',parentNodeId:'reply',kind:'decision',status:'waiting',
      });
      expect(JSON.stringify(projected)).not.toMatch(/private-response|private-target|secret-ability|secret-window|secret-choice|private-decision/);
    }
    const notWaiting={...chain,nodes:chain.nodes.map(n=>n.nodeId==='reply'?{...n,status:'resolved' as const}:n)};
    expect(projectResolutionChainForViewer([...shared,visible('private-response','secret-card-def')],notWaiting,'p2')!.nodes[1]).not.toHaveProperty('windowId');
    expect(projectResolutionChainForViewer(shared,{...chain,closed:true},'p2')).toBeUndefined();
    expect(projectResolutionChainForViewer(shared,{...chain,nodes:[]},'p2')).toBeUndefined();
    expect(projectResolutionChainForViewer(shared,undefined,'p2')).toBeUndefined();
    expect(chain).toEqual(original);
  });

  it('projects historical intel by recorded audience, without granting a current private face or leaking viewer IDs', () => {
    const ledger: CardExposureLedgerEntry[] = [
      { instanceId:'published',definitionId:'historical-public-face',ownerPlayerId:'p1',scope:'public',
        viewerIds:[],ownerNotified:true,firstExposedRound:2 },
      { instanceId:'secret',definitionId:'historical-secret-face',ownerPlayerId:'p1',scope:'private_viewers',
        viewerIds:['p1','p2','spectator:1','outside-session'],ownerNotified:false,firstExposedRound:3 },
      { instanceId:'noticed',definitionId:'historical-notified-face',ownerPlayerId:'p1',scope:'private_viewers',
        viewerIds:['p2'],ownerNotified:true,firstExposedRound:3 },
    ];
    const state = {
      players:[{id:'p1'},{id:'p2'},{id:'p3'}],
      cards:[{instanceId:'published',definitionId:'unrelated-later-private-face',zone:'hand'}],
    } as unknown as GameState;
    const runtime = { cardExposureLedger:ledger } as AbilityRuntime;
    const original=structuredClone(ledger);
    const read = (s:GameState) => { expect(s).toBe(state); return runtime; };
    const ids=(viewer:string)=>projectExposedIntelForViewer(state,viewer,read)!.p1!.map(x=>x.instanceId);
    expect(ids('p1')).toEqual(['published','noticed']);
    expect(ids('p2')).toEqual(['published','secret','noticed']);
    for (const audience of ['p3','spectator:1','outside-session']) expect(ids(audience)).toEqual(['published']);
    expect(projectExposedIntelForViewer(state,'p2',read)!.p1![0]).toEqual({
      instanceId:'published',definitionId:'historical-public-face',ownerPlayerId:'p1',scope:'public',firstExposedRound:2,
    });
    expect(JSON.stringify(projectExposedIntelForViewer(state,'p2',read))).not.toMatch(/viewerIds|ownerNotified|unrelated-later-private-face/);
    expect(ledger).toEqual(original);
  });

  it('retains the existing runtime read exactly once and propagates its failure unchanged', () => {
    const state={players:[]} as unknown as GameState;
    let calls=0;
    expect(projectExposedIntelForViewer(state,'p1',s=>{expect(s).toBe(state);calls++;return {} as AbilityRuntime;})).toBeUndefined();
    expect(calls).toBe(1);
    const rejection=new Error('existing runtime getter rejection');
    expect(()=>projectExposedIntelForViewer(state,'p1',()=>{throw rejection;})).toThrow(rejection);
  });
});
